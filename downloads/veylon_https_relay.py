#!/usr/bin/env python3
"""Veylon HTTPS relay: sync a v2.0.0 node from behind a proxy or firewall.

The node already syncs over plain HTTPS (`--bootnode https://<seed>`), but it
does not use HTTPS_PROXY / HTTP_PROXY. This relay does: it listens on 127.0.0.1
and forwards the node's peer-to-peer HTTP requests (/p2p/...) to a public seed
through the system proxy. Request and response bodies are not modified.

Usage:
  python veylon_https_relay.py [--seed URL] [--port 9700]
  veylon-node init --network mainnet --yes --dir DIR --bootnode http://127.0.0.1:9700

The node still verifies every block itself, so the relay is not trusted for
chain validity. Standard library only.
"""
import argparse
import json
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SEED = "https://qv-main-seed-production.up.railway.app"
GENESIS = "0bdad840f6befb54224aca819f593ec5482bd8fbdac0d4fef73a1099122d4cc0"
MAX_BODY = 8 * 1024 * 1024


def log(*a):
    print(time.strftime("%H:%M:%SZ", time.gmtime()), *a, flush=True)


class Relay(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def reply(self, code, body):
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def handle_any(self):
        port = self.server.server_port
        # Only the local node may use the relay (blocks DNS-rebinding from a browser).
        if self.headers.get("Host") not in (f"127.0.0.1:{port}", f"localhost:{port}"):
            return self.reply(403, b"{}")
        if self.headers.get("Upgrade"):
            log("refused websocket upgrade", self.path)
            return self.reply(403, b"{}")
        if self.path == "/seeds.json":
            doc = {"network": "veylon-mainnet", "genesis_hash": GENESIS,
                   "peers": [f"http://127.0.0.1:{port}"]}
            return self.reply(200, json.dumps(doc).encode())
        if not self.path.startswith("/p2p/"):
            return self.reply(404, b"{}")
        n = int(self.headers.get("Content-Length") or 0)
        if n > MAX_BODY:
            return self.reply(413, b"{}")
        data = self.rfile.read(n) if n else None
        req = urllib.request.Request(self.server.seed + self.path, data=data, method=self.command)
        for k in ("Content-Type", "Accept"):
            if self.headers.get(k):
                req.add_header(k, self.headers[k])
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                code, body = r.status, r.read()
        except urllib.error.HTTPError as e:
            code, body = e.code, e.read()
        except Exception as e:  # seed or network unreachable: the node retries by itself
            log("seed unreachable:", self.command, self.path, type(e).__name__)
            return self.reply(502, b"{}")
        log(self.command, self.path, code, len(body), "bytes via HTTPS")
        self.reply(code, body)

    do_GET = do_POST = handle_any


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--seed", default=SEED)
    ap.add_argument("--port", type=int, default=9700)
    a = ap.parse_args()
    if not a.seed.startswith("https://"):
        ap.error("--seed must start with https://")
    srv = ThreadingHTTPServer(("127.0.0.1", a.port), Relay)
    srv.seed = a.seed.rstrip("/")
    log(f"relay http://127.0.0.1:{a.port} -> {srv.seed}")
    srv.serve_forever()


if __name__ == "__main__":
    main()
