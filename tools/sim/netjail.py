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
       never clash with other runs. Before the command starts, the jail confirms the isolation with controlled destinations only:
       the interfaces are just 'lo', a TCP connect to 192.0.2.1 (RFC 5737 TEST-NET-1) fails at once, 'netjail-probe.invalid' does
       not resolve. If any of that fails, nothing runs (exit 3).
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


def enter_ns():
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
    return None


def confirm_isolation():
    """Controlled destinations only (never a real host): returns a list of problems, empty when isolated."""
    bad = []
    names = sorted(n for _, n in socket.if_nameindex())
    if names != ['lo']:
        bad.append('interfaces %s (expected only lo)' % names)
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.settimeout(3)
    try:
        s.connect(('192.0.2.1', 80))   # RFC 5737 TEST-NET-1: never a real host
        bad.append('a TCP connect to 192.0.2.1 succeeded')
    except OSError as e:
        if e.errno not in (errno.ENETUNREACH, errno.EHOSTUNREACH, errno.EACCES, errno.EPERM):
            bad.append('a TCP connect to 192.0.2.1 failed with %s, not "network unreachable"' % (e.errno and errno.errorcode.get(e.errno) or e))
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
    mode, log, probe, cmd = 'auto', None, False, None
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == '--': cmd = argv[i + 1:]; break
        elif a == '--mode': mode = argv[i + 1]; i += 1
        elif a == '--log': log = argv[i + 1]; i += 1
        elif a == '--probe': probe = True
        else: die('unknown argument ' + a, 2)
        i += 1
    if mode not in ('auto', 'ns', 'env'): die('--mode is auto, ns or env', 2)
    if not probe and not cmd: die('usage: netjail.py [--mode auto|ns|env] [--log file] -- <command> ...', 2)
    why = None
    if mode in ('auto', 'ns'):
        why = enter_ns()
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
    what = (' (loopback only, isolation confirmed: only lo, 192.0.2.1 unreachable, .invalid unresolved)' if got == 'ns' else
            ' (NO namespace: %s; proxy variables only, Node itself not covered by this layer)' % (why or 'env mode asked for'))
    print('netjail: mode %s%s; proxy variables -> %s (refuses everything); NO_PROXY %s' % (got, what, proxy, LOOPBACK_ONLY), flush=True)
    if log:
        with open(log, 'a') as f:
            f.write(json.dumps({'kind': 'netjail', 'mode': got, 'nsUnavailable': why, 'proxy': proxy, 'pid': os.getpid()}) + '\n')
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
