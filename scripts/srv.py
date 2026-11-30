#!/usr/bin/env python3
"""Serves ./ (probe.js) on 127.0.0.1:8777 and stores `POST /save?name=<n>` bodies as results/<n>.json (CORS open, no cache)."""
import http.server, os, re
ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.getcwd(), 'results')
os.makedirs(OUT, exist_ok=True)

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def end_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Access-Control-Allow-Headers', '*')
        self.send_header('Cache-Control', 'no-store'); super().end_headers()
    def do_OPTIONS(self): self.send_response(204); self.end_headers()
    def do_POST(self):
        name = re.sub(r'[^A-Za-z0-9_.-]', '_', self.path.split('name=')[-1])
        body = self.rfile.read(int(self.headers.get('Content-Length', 0)))
        open(os.path.join(OUT, name + '.json'), 'wb').write(body)
        self.send_response(200); self.end_headers(); self.wfile.write(b'ok')
    def log_message(self, *a): pass

http.server.ThreadingHTTPServer(('127.0.0.1', 8777), H).serve_forever()
