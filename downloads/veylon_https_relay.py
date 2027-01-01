#!/usr/bin/env python3
"""Veylon HTTPS relay: sync a node from behind a proxy or firewall.

The node already syncs over plain HTTPS (`--bootnode https://<seed>`), but it
does not use HTTPS_PROXY / HTTP_PROXY. This relay does: it listens on 127.0.0.1
and forwards the node's peer-to-peer HTTP requests (/p2p/...) to a public seed
through the system proxy. Request and response bodies are not modified.

Some proxies cut off replies (Python then raises IncompleteRead). The relay
retries such a request through curl (built into Windows 10+, macOS and most
Linux systems) and keeps using curl once it worked. Force it with --curl.

Usage:
  python veylon_https_relay.py [--seed URL] [--port 9700]
  veylon-node init --network mainnet --yes --dir DIR --bootnode http://127.0.0.1:9700

The node still verifies every block itself, so the relay is not trusted for
chain validity. Standard library only.
"""
import argparse
import json
import os
import shutil
import subprocess
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SEED = "https://qv-main-seed-production.up.railway.app"
GENESIS = "0bdad840f6befb54224aca819f593ec5482bd8fbdac0d4fef73a1099122d4cc0"
MAX_BODY = 8 * 1024 * 1024
ATTEMPTS = 4  # every /p2p request is safe to repeat (blocks and hellos are de-duplicated)


def log(*a):
    print(time.strftime("%H:%M:%SZ", time.gmtime()), *a, flush=True)


def via_curl(curl, url, method, data, headers, timeout):
    """One request through curl. Returns (status, body); raises when the reply is incomplete."""
    env = dict(os.environ)
    proxy = urllib.request.getproxies().get("https")  # includes the Windows system proxy
    if proxy:
        env.setdefault("HTTPS_PROXY", proxy)
    cmd = [curl, "-sS", "--max-time", str(timeout), "-X", method, "-H", "Expect:", "-w", "%{http_code}"]
    for k, v in headers.items():
        cmd += ["-H", f"{k}: {v}"]
    if data is not None:
        cmd += ["--data-binary", "@-"]
    r = subprocess.run(cmd + [url], input=data, capture_output=True, env=env, timeout=timeout + 10)
    if r.returncode != 0 or len(r.stdout) < 3:
        raise OSError(f"curl exit {r.returncode}")
    return int(r.stdout[-3:]), r.stdout[:-3]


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
        url = self.server.seed + self.path
        headers = {k: self.headers[k] for k in ("Content-Type", "Accept") if self.headers.get(k)}
        # a batch of 100 blocks can take a while to verify on a small seed; hellos and reads
        # are cut short so a retry still reaches the node before it gives up
        slow = self.command == "POST" and self.path.startswith("/p2p/pow/block")
        timeout = 120 if slow else 8
        for attempt in range(1, ATTEMPTS + 1):
            curl = self.server.curl
            use_curl = curl and (self.server.prefer_curl or attempt % 2 == 0)
            try:
                if use_curl:
                    code, body = via_curl(curl, url, self.command, data, headers, timeout)
                    if not self.server.prefer_curl:
                        log("curl gets through, using it from now on")
                        self.server.prefer_curl = True
                else:
                    req = urllib.request.Request(url, data=data, method=self.command, headers=headers)
                    with urllib.request.urlopen(req, timeout=timeout) as r:
                        code, body = r.status, r.read()
                break
            except urllib.error.HTTPError as e:
                code, body = e.code, e.read()
                break
            except Exception as e:  # cut-off reply (IncompleteRead), reset, timeout, DNS
                log("seed unreachable:", self.command, self.path, type(e).__name__, "via curl" if use_curl else "", f"(attempt {attempt}/{ATTEMPTS})")
                if attempt == ATTEMPTS:  # the node tries again on its next round
                    return self.reply(502, b"{}")
                time.sleep(0.5 * attempt)
        log(self.command, self.path, code, len(body), "bytes via HTTPS")
        self.reply(code, body)

    do_GET = do_POST = handle_any


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--seed", default=SEED)
    ap.add_argument("--port", type=int, default=9700)
    ap.add_argument("--curl", action="store_true", help="always go through curl")
    a = ap.parse_args()
    if not a.seed.startswith(("https://", "http://127.0.0.1:")):  # plain http only for local tests
        ap.error("--seed must start with https://")
    srv = ThreadingHTTPServer(("127.0.0.1", a.port), Relay)
    srv.seed = a.seed.rstrip("/")
    srv.curl = shutil.which("curl")
    srv.prefer_curl = bool(a.curl and srv.curl)
    log(f"relay http://127.0.0.1:{a.port} -> {srv.seed}")
    srv.serve_forever()


if __name__ == "__main__":
    main()
