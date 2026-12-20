#!/usr/bin/env python3
"""Red Horizon diagnostics, the fallback local web server (if PowerShell's cannot start): Python's own http.server, on
http://127.0.0.1:<free port>/ (this PC only), serving the "game" folder next to this "launcher" folder. No directory listings.
  py -3 launcher\\serve.py   (or: python launcher/serve.py [port] [--no-browser] [--log=<file>])
--log=<file>: one line per request (time, method, path, status, conditional or not), the same format as serve.ps1 -Log, used by
tools/windows-diag/cache-probe.js to show which requests reach the server on a warm load."""
import functools, http.server, os, socket, sys, threading, time, webbrowser

root = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'game'))
args = [a for a in sys.argv[1:] if not a.startswith('--')]
logf = next((open(a[6:], 'a', buffering=1) for a in sys.argv[1:] if a.startswith('--log=')), None)
logl = threading.Lock()
port = int(args[0]) if args else 0
if not port:
    s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()

class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = dict(http.server.SimpleHTTPRequestHandler.extensions_map, **{
        '.webp': 'image/webp', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm',
        '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.html': 'text/html; charset=utf-8', '.txt': 'text/plain; charset=utf-8'})
    def list_directory(self, path):   # never list a folder
        self.send_error(404, 'Not found'); return None
    def end_headers(self):
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Cross-Origin-Opener-Policy', 'same-origin')
        self.send_header('Cross-Origin-Embedder-Policy', 'credentialless')
        self.send_header('Cache-Control', 'no-cache' if self.path.split('?')[0].endswith(('/', '.html')) else 'max-age=3600')
        super().end_headers()
    def log_message(self, *a): pass
    def log_request(self, code='-', size='-'):   # (--log only: time, method, path with query, status, If-Modified-Since sent or not)
        if not logf: return
        with logl: logf.write('%d %s %s %s %s\n' % (int(time.time() * 1000), self.command, self.path, getattr(code, 'value', code), 'cond' if self.headers.get('If-Modified-Since') or self.headers.get('If-None-Match') else 'plain'))

srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(H, directory=root))
url = f'http://127.0.0.1:{port}/'
print(f'\n  Red Horizon diagnostics is running at {url}\n  Keep this window open while you test. Close it to stop.\n', flush=True)
if '--no-browser' not in sys.argv: threading.Timer(0.5, lambda: webbrowser.open(url)).start()
try: srv.serve_forever()
except KeyboardInterrupt: pass
