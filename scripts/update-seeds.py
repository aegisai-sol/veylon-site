#!/usr/bin/env python3
"""Dynamic Veylon mainnet seed registry updater (stdlib only).

Probes known and discovered nodes, keeps only healthy veylon-mainnet nodes,
and rewrites network.json / seeds-mainnet.json only when the live set changes.
"""
import argparse, ipaddress, json, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse

CHAIN_ID = "veylon-mainnet"
GENESIS = "0bdad840f6befb54224aca819f593ec5482bd8fbdac0d4fef73a1099122d4cc0"
TIMEOUT = 8
MAX_NODES = 64
FALLBACK = [
    "https://veylon.fthelper.app",
    "https://veylon-gcp.fthelper.app",
    "https://veylon-archive.fthelper.app",
    "http://34.170.11.113:9545",
]
URL_RE = re.compile(r"(?:https?|wss?)://[A-Za-z0-9.\-\[\]:]+(?:/[A-Za-z0-9._~/\-]*)?")


def get_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "veylon-seed-updater/1"})
    with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
        return json.loads(r.read(4_000_000).decode("utf-8"))


def public_host(host):
    if not host or host == "localhost" or host.endswith(".local") or host.endswith(".internal"):
        return False
    try:
        ip = ipaddress.ip_address(host.strip("[]"))
        return ip.version == 4 and ip.is_global
    except ValueError:
        return "." in host and re.fullmatch(r"[A-Za-z0-9.\-]+", host) is not None


def base_of(url):
    """Map any advertised URL to its HTTP(S) API base, or None if unusable."""
    try:
        u = urlparse(url)
    except ValueError:
        return None
    scheme = {"https": "https", "wss": "https", "http": "http", "ws": "http"}.get(u.scheme)
    if not scheme or not public_host(u.hostname):
        return None
    try:
        port = u.port
    except ValueError:
        return None
    is_ip = re.fullmatch(r"[0-9.]+", u.hostname or "") is not None
    if scheme == "http" and not is_ip:
        return None  # plain http only for direct public IPs
    netloc = u.hostname + (f":{port}" if port else "")
    return f"{scheme}://{netloc}"


def urls_in(obj):
    out = []
    if isinstance(obj, str):
        for m in URL_RE.findall(obj):
            # relay://id@wss://host -> regex already extracts the inner wss URL
            out.append(m)
    elif isinstance(obj, dict):
        for v in obj.values():
            out += urls_in(v)
    elif isinstance(obj, list):
        for v in obj:
            out += urls_in(v)
    return out


def probe(base):
    try:
        s = get_json(base + "/api/status")
    except Exception as e:
        return base, None, [], str(e)[:80]
    if s.get("chain_id") != CHAIN_ID or s.get("genesis_hash") != GENESIS:
        return base, None, [], "wrong chain or genesis"
    found = []
    try:
        found = urls_in(get_json(base + "/api/peers"))
    except Exception:
        pass
    return base, s, found, "ok"


def num(v):
    try:
        return int(v)
    except (TypeError, ValueError):
        return 0


def p2p_url(base):
    return ("wss" if base.startswith("https") else "ws") + "://" + base.split("://", 1)[1] + "/p2p/ws"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--network", default="network.json")
    ap.add_argument("--seeds", default="seeds-mainnet.json")
    a = ap.parse_args()
    net = json.load(open(a.network, encoding="utf-8"))
    seeds = json.load(open(a.seeds, encoding="utf-8"))
    mn = net["mainnet"]

    cand = set()
    for u in FALLBACK + mn.get("endpoints", []) + mn.get("seeds", []) + seeds.get("endpoints", []) + seeds.get("peers", []) + seeds.get("direct_p2p", []):
        b = base_of(u)
        if b:
            cand.add(b)
    healthy, tried = {}, set()
    while True:
        todo = sorted(cand - tried)[: MAX_NODES - len(tried)]
        if not todo:
            break
        tried.update(todo)
        with ThreadPoolExecutor(8) as ex:
            for base, st, found, why in ex.map(probe, todo):
                print(f"{base}: {why}" + (f" height={st.get('height')} peers={st.get('peers')}" if st else ""), file=sys.stderr)
                if st:
                    healthy[base] = st
                    for f in found:
                        b = base_of(f)
                        if b:
                            cand.add(b)

    def key(b):
        st = healthy[b]
        return (-num(st.get("chain_work")), -num(st.get("height")), b)

    https_live = sorted([b for b in healthy if b.startswith("https://")], key=key)
    direct_live = sorted([b for b in healthy if b.startswith("http://")], key=key)
    if not https_live:
        print("SAFETY: no healthy HTTPS node; keeping existing lists", file=sys.stderr)
        https_live = [b for b in mn.get("endpoints", []) if b.startswith("https://")] or FALLBACK[:3]
    direct = [p2p_url(b) for b in direct_live] or [u for u in seeds.get("direct_p2p", []) if u.startswith("ws://")] or ["ws://34.170.11.113:9545/p2p/ws"]
    wss = [p2p_url(b) for b in https_live]

    net_seeds = []
    for b in https_live:
        net_seeds += [b, p2p_url(b)]
    new_net = dict(net); new_net["mainnet"] = dict(mn)
    new_net["mainnet"]["endpoints"] = https_live
    new_net["mainnet"]["seeds"] = net_seeds
    new_net["mainnet"]["direct_p2p"] = direct
    new_seeds = dict(seeds)
    new_seeds["endpoints"] = https_live
    new_seeds["peers"] = net_seeds + direct
    new_seeds["direct_p2p"] = direct

    changed_net = new_net != net
    changed_seeds = new_seeds != seeds
    if changed_net or changed_seeds:
        stamp = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        new_net["mainnet"]["seeds_updated_utc"] = stamp
        new_seeds["updated_utc"] = stamp
    print(json.dumps({"endpoints": https_live, "direct_p2p": direct, "changed": changed_net or changed_seeds}, indent=1))
    if a.dry_run or not (changed_net or changed_seeds):
        return
    with open(a.network, "w", encoding="utf-8") as f:
        json.dump(new_net, f, indent=2, ensure_ascii=True); f.write("\n")
    with open(a.seeds, "w", encoding="utf-8") as f:
        json.dump(new_seeds, f, indent=2, ensure_ascii=True); f.write("\n")


if __name__ == "__main__":
    main()
