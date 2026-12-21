#!/usr/bin/env python3
"""The second network layer for private test runs (Phase 2.13): runs one command with no way off this machine.

tools/sim/no-public.js (the first layer) works inside each Node process and its browsers. This one does not depend on it at all:
another language, another process, and the kernel's own isolation. tools/sim/run-suite.js runs every suite through it by default.

  python3 tools/sim/netjail.py [--mode auto|ns|env] [--log <file.jsonl>] -- <command> [args...]
  python3 tools/sim/netjail.py --probe [--mode ...]      (says which mode works here, runs nothing, exit 0 if it does)

Modes:
  ns   A Linux network namespace of its own (unshare CLONE_NEWNET; unprivileged: with a user namespace): the command and everything
       it starts (Node, the in-process game server, Chromium, Python) see only a loopback interface. No route leaves the machine,
       DNS fails, and the sandbox's own egress proxy (a 127.0.0.1 port in the parent namespace) is not reachable either. Loopback
       works as usual inside, so local game servers and test pages still connect; each namespace has its own loopback, so ports
       never clash with other runs. One more interface, rhjail0 (a veth pair with both ends inside, 10.213.13.1/32, the default route
       into it, iptables REJECT on it where iptables works), is there only because Chromium's WebRTC finds no candidates without a
       non-loopback interface and a default route (see add_host_iface; --no-iface leaves it out). Before the command starts, the
       jail confirms the isolation, with controlled destinations only: interfaces only lo/rhjail0/rhjail0p, no route except into
       rhjail0, ip_forward 0, a TCP connect to 198.51.100.1 (RFC 5737 TEST-NET-2) does not connect, 'netjail-probe.invalid' does not
       resolve, loopback works. If any of that fails, nothing runs (exit 3).
  env  No namespace (other systems, or where namespaces are not allowed): only the proxy settings below. Programs that honour
       proxy variables (Chromium on Linux, curl, Python urllib, npm) are refused; Node's own net/http/fetch/WebSocket ignore them
       and are covered by no-public.js alone.
  auto ns where it works, else env (the mode used is printed and logged).
In both modes every proxy variable (HTTP_PROXY, HTTPS_PROXY, ALL_PROXY, lower case, npm/yarn/global-agent/Java copies) is pointed at
a refusing proxy run by this jail on 127.0.0.1 (inside the namespace in ns mode): it answers every request 403 and every CONNECT 403,
and logs each one (--log, JSON lines: {"kind":"refused","host":...}). NO_PROXY is loopback only.
The command's exit code is passed on. On exit the jail prints one line: "netjail: mode <m>, <n> request(s) refused by the jail's
proxy". If the jail is killed, the command is killed too (PR_SET_PDEATHSIG).
"""
import ctypes, errno, json, os, re, signal, socket, struct, subprocess, sys, threading, time, fcntl
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

CLONE_NEWNET, CLONE_NEWUSER = 0x40000000, 0x10000000
LOOPBACK_ONLY = 'localhost,127.0.0.1,::1'


def die(msg, code=3):
    print('netjail: ' + msg, file=sys.stderr, flush=True)
    sys.exit(code)


def unshare(flags):
    if hasattr(os, 'unshare'):
        os.unshare(flags)
        return
    libc = ctypes.CDLL(None, use_errno=True)
    if libc.unshare(flags) != 0:
        e = ctypes.get_errno()
        raise OSError(e, os.strerror(e))


def lo_up():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        ifr = struct.pack('16sH14s', b'lo', 0, b'\0' * 14)
        flags = struct.unpack('16sH', fcntl.ioctl(s, 0x8913, ifr)[:18])[1]   # SIOCGIFFLAGS
        if not flags & 1:
            fcntl.ioctl(s, 0x8914, struct.pack('16sH14s', b'lo', flags | 1, b'\0' * 14))   # SIOCSIFFLAGS, IFF_UP
    finally:
        s.close()


IFACE, PEER, IFACE_ADDR = 'rhjail0', 'rhjail0p', '10.213.13.1'
# The controlled outside address for the checks: RFC 5737 TEST-NET-2, reserved for documentation. (Not TEST-NET-1 192.0.2.0/24 or
# TEST-NET-3 203.0.113.0/24: this sandbox itself uses those for its gateway and its DNS server.)
PROBE_IP = '198.51.100.1'
STATE = {'iface': None}


def _rta(t, data):
    n = 4 + len(data)
    return struct.pack('=HH', n, t) + data + b'\0' * ((4 - n % 4) % 4)


def _netlink(msgtype, body):
    s = socket.socket(socket.AF_NETLINK, socket.SOCK_RAW, 0)
    try:
        s.bind((0, 0))
        s.send(struct.pack('=IHHII', 16 + len(body), msgtype, 0x1 | 0x4 | 0x400 | 0x200, 1, 0) + body)   # REQUEST|ACK|CREATE|EXCL
        r = s.recv(65536)
        if struct.unpack('=IHHII', r[:16])[1] == 2:   # NLMSG_ERROR (0: the ACK)
            e = -struct.unpack('=i', r[16:20])[0]
            if e: raise OSError(e, os.strerror(e))
    finally:
        s.close()


def set_up(name):
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        ifr = struct.pack('16sH14s', name.encode(), 0, b'\0' * 14)
        flags = struct.unpack('16sH', fcntl.ioctl(s, 0x8913, ifr)[:18])[1]
        fcntl.ioctl(s, 0x8914, struct.pack('16sH14s', name.encode(), flags | 1, b'\0' * 14))
    finally:
        s.close()


def add_host_iface():
    """A veth pair with BOTH ends inside the namespace, one address on one end (/32) and the default route pointing into it, so the
    namespace looks "online" to programs that need that, chiefly Chromium's WebRTC (with only a loopback, or with no default route,
    Chromium gathers no ICE candidates at all and two pages of a phone-to-phone test cannot connect: measured here, 2026-12-21).
    It leads nowhere: what goes into rhjail0 comes out of rhjail0p, in this same namespace, which forwards nothing (ip_forward 0 in
    a new namespace). So that such packets fail at once rather than time out, an iptables REJECT on rhjail0 is added where iptables
    works (multicast exempt: Chromium's mDNS for its own candidates); without it they are dropped silently (slower, still isolated)."""
    ifinfo = struct.pack('=BBHiII', 0, 0, 0, 0, 0, 0)
    peer = _rta(1, ifinfo + _rta(3, PEER.encode() + b'\0'))   # VETH_INFO_PEER
    _netlink(16, ifinfo + _rta(3, IFACE.encode() + b'\0') + _rta(18, _rta(1, b'veth') + _rta(2, peer)))   # RTM_NEWLINK
    set_up(IFACE); set_up(PEER)
    a, idx = socket.inet_aton(IFACE_ADDR), socket.if_nametoindex(IFACE)
    _netlink(20, struct.pack('=BBBBI', socket.AF_INET, 32, 0, 0, idx) + _rta(2, a) + _rta(1, a))   # RTM_NEWADDR
    # RTM_NEWROUTE: default, main table, scope link, unicast, out of rhjail0 (no gateway)
    _netlink(24, struct.pack('=BBBBBBBBI', socket.AF_INET, 0, 0, 0, 254, 3, 253, 1, 0) + _rta(4, struct.pack('=I', idx)))
    for ipt in ('iptables', 'iptables-legacy'):
        try:
            r = subprocess.run([ipt, '-w', '-A', 'OUTPUT', '-o', IFACE, '!', '-d', '224.0.0.0/4', '-j', 'REJECT', '--reject-with', 'icmp-net-unreachable'],
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=10)
            if r.returncode == 0:
                return ipt + ' REJECT'
        except (OSError, subprocess.SubprocessError):
            pass
    return 'no iptables: dropped silently'


def enter_ns(iface=True):
    """A new network namespace; as root directly, else inside a new user namespace (uid mapped to itself)."""
    if not sys.platform.startswith('linux'):
        return 'not Linux'
    try:
        unshare(CLONE_NEWNET)
    except OSError as e:
        if e.errno not in (errno.EPERM, errno.EINVAL, errno.ENOSPC):
            return 'unshare: %s' % e
        uid, gid = os.getuid(), os.getgid()
        try:
            unshare(CLONE_NEWUSER | CLONE_NEWNET)
            with open('/proc/self/setgroups', 'w') as f: f.write('deny')
            with open('/proc/self/uid_map', 'w') as f: f.write('%d %d 1' % (uid, uid))
            with open('/proc/self/gid_map', 'w') as f: f.write('%d %d 1' % (gid, gid))
        except OSError as e2:
            return 'unshare: %s; with a user namespace: %s' % (e, e2)
    try:
        lo_up()
    except OSError as e:
        return 'loopback up: %s' % e
    if iface:
        try:
            STATE['iface'] = add_host_iface()
        except OSError as e:
            return 'the in-namespace interface %s: %s' % (IFACE, e)
    return None


def confirm_isolation():
    """Controlled destinations only (never a real host): returns a list of problems, empty when isolated."""
    bad = []
    names = sorted(n for _, n in socket.if_nameindex())
    if not set(names) <= {'lo', IFACE, PEER} or 'lo' not in names:
        bad.append('interfaces %s (expected lo, and %s/%s inside the namespace only)' % (names, IFACE, PEER))
    # Routes: none out of the namespace. The only default route allowed is the one into rhjail0 (no gateway), and nothing forwards.
    try:
        with open('/proc/net/route') as fh:
            rows = [l.split() for l in fh.read().splitlines()[1:] if l.strip()]
    except OSError as e:
        rows = []; bad.append('cannot read /proc/net/route: %s' % e)
    for r in rows:
        if r[0] != IFACE or r[2] != '00000000':
            bad.append('a route other than into %s: %s' % (IFACE, ' '.join(r[:8])))
    try:
        with open('/proc/sys/net/ipv4/ip_forward') as fh:
            if fh.read().strip() != '0': bad.append('ip_forward is on in the namespace')
    except OSError as e:
        bad.append('cannot read ip_forward: %s' % e)
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.settimeout(3)
    t0 = time.time()
    try:
        s.connect((PROBE_IP, 80))
        bad.append('a TCP connect to %s succeeded' % PROBE_IP)
    except socket.timeout:
        STATE['probe'] = 'timed out (dropped)'
    except OSError as e:
        STATE['probe'] = '%s in %d ms' % (errno.errorcode.get(e.errno, e), (time.time() - t0) * 1000)
    finally:
        s.close()
    try:
        socket.getaddrinfo('netjail-probe.invalid', 80)   # RFC 6761: never resolves anywhere
        bad.append('netjail-probe.invalid resolved')
    except socket.gaierror:
        pass
    # The loopback works (a listener and a connect, here in this namespace).
    srv = socket.socket(); srv.bind(('127.0.0.1', 0)); srv.listen(1)
    c = socket.socket(); c.settimeout(3)
    try:
        c.connect(srv.getsockname())
    except OSError as e:
        bad.append('loopback connect failed: %s' % e)
    finally:
        c.close(); srv.close()
    return bad


class Refuser(BaseHTTPRequestHandler):
    log_file = None
    count = 0
    lock = threading.Lock()

    def note(self, host, what):
        with Refuser.lock:
            Refuser.count += 1
            if Refuser.log_file:
                try:
                    with open(Refuser.log_file, 'a') as f:
                        f.write(json.dumps({'kind': 'refused', 'where': 'netjail proxy', 'host': host, 'what': what[:160],
                                            'at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'pid': os.getpid()}) + '\n')
                except OSError:
                    pass

    def refuse(self):
        host = self.path.split('/')[2] if '://' in self.path else self.path
        self.note(host.rsplit(':', 1)[0] if host.count(':') == 1 else host, self.command + ' ' + self.path)
        self.send_response(403)
        self.send_header('X-Netjail', 'refused')
        self.send_header('Content-Length', '0')
        self.send_header('Connection', 'close')
        self.end_headers()

    do_GET = do_POST = do_PUT = do_DELETE = do_HEAD = do_OPTIONS = do_PATCH = do_CONNECT = refuse

    def log_message(self, *a):
        pass


def start_proxy():
    srv = ThreadingHTTPServer(('127.0.0.1', 0), Refuser)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return 'http://127.0.0.1:%d' % srv.server_address[1]


def jail_env(proxy, mode):
    env = dict(os.environ)
    old = [env.get(k) for k in ('HTTPS_PROXY', 'https_proxy', 'HTTP_PROXY', 'http_proxy', 'ALL_PROXY', 'all_proxy') if env.get(k)]
    old_hp, newhp = set(), proxy.split('://', 1)[1]
    newport = newhp.rsplit(':', 1)[1]
    for v in old:
        hp = v.split('://', 1)[-1].rstrip('/').split('@')[-1]
        if hp: old_hp.add(hp)
    for k in list(env):
        kl = k.lower()
        if 'no_proxy' in kl or 'noproxy' in kl or kl.endswith('nonproxyhosts'):
            env[k] = LOOPBACK_ONLY
        elif kl.endswith('proxy') and ('://' in env[k] or ':' in env[k]):   # (a URL or host:port; not a flag such as ELECTRON_GET_USE_PROXY=1)
            env[k] = proxy
        else:
            # The old proxy's address anywhere else: "host:port", and the port where it stands alone (JAVA_TOOL_OPTIONS
            # -Dhttps.proxyPort=..., CLOUDSDK_PROXY_PORT).
            for hp in old_hp:
                port = hp.rsplit(':', 1)[-1]
                if hp in env[k]:
                    env[k] = env[k].replace(hp, newhp)
                if port.isdigit():
                    env[k] = re.sub(r'([Pp]roxy[Pp]ort=)' + port + r'\b', r'\g<1>' + newport, env[k])
                    if kl.endswith('proxy_port') and env[k].strip() == port:
                        env[k] = newport
    for k in ('HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'all_proxy'):
        env[k] = proxy
    for k in ('NO_PROXY', 'no_proxy'):
        env[k] = LOOPBACK_ONLY
    env['NETJAIL'] = mode
    env['NETJAIL_PROXY'] = proxy
    if Refuser.log_file:
        env['NETJAIL_LOG'] = Refuser.log_file
    return env


def pdeathsig():
    try:
        ctypes.CDLL(None).prctl(1, signal.SIGKILL)   # PR_SET_PDEATHSIG
    except Exception:
        pass


def main(argv):
    mode, log, probe, cmd, iface = 'auto', None, False, None, True
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == '--': cmd = argv[i + 1:]; break
        elif a == '--mode': mode = argv[i + 1]; i += 1
        elif a == '--log': log = argv[i + 1]; i += 1
        elif a == '--probe': probe = True
        elif a == '--no-iface': iface = False
        else: die('unknown argument ' + a, 2)
        i += 1
    if mode not in ('auto', 'ns', 'env'): die('--mode is auto, ns or env', 2)
    if not probe and not cmd: die('usage: netjail.py [--mode auto|ns|env] [--log file] -- <command> ...', 2)
    why = None
    if mode in ('auto', 'ns'):
        why = enter_ns(iface)
        if why is None:
            bad = confirm_isolation()
            if bad: die('the namespace is NOT isolated, nothing run: ' + '; '.join(bad))
            got = 'ns'
        elif mode == 'ns':
            die('no network namespace here (%s); nothing run' % why)
        else:
            got = 'env'
    else:
        got = 'env'
    if probe:
        print(json.dumps({'mode': got, 'nsUnavailable': why}))
        return 0
    Refuser.log_file = log
    proxy = start_proxy()
    env = jail_env(proxy, got)
    what = (' (no route out, isolation confirmed: interfaces %s, routes only into %s (%s), ip_forward 0, %s:80 %s, .invalid unresolved)' % (','.join(sorted(n for _, n in socket.if_nameindex())), IFACE, STATE['iface'] or 'none', PROBE_IP, STATE.get('probe')) if got == 'ns' else
            ' (NO namespace: %s; proxy variables only, Node itself not covered by this layer)' % (why or 'env mode asked for'))
    print('netjail: mode %s%s; proxy variables -> %s (refuses everything); NO_PROXY %s' % (got, what, proxy, LOOPBACK_ONLY), flush=True)
    if log:
        with open(log, 'a') as f:
            f.write(json.dumps({'kind': 'netjail', 'mode': got, 'nsUnavailable': why, 'proxy': proxy, 'iface': STATE['iface'], 'probe': STATE.get('probe'), 'pid': os.getpid()}) + '\n')
    try:
        ch = subprocess.Popen(cmd, env=env, preexec_fn=pdeathsig)
    except OSError as e:
        die('could not start %s: %s' % (cmd[0], e), 127)
    def fwd(sig, _):
        try: ch.send_signal(sig)
        except Exception: pass
    for s in (signal.SIGTERM, signal.SIGINT, signal.SIGHUP):
        signal.signal(s, fwd)
    rc = ch.wait()
    print('netjail: mode %s, %d request(s) refused by the jail\'s proxy' % (got, Refuser.count), flush=True)
    return rc if rc >= 0 else 128 - rc


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
