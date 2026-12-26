#!/usr/bin/env python3
"""Dynamic Veylon mainnet seed registry updater with ML-DSA-65 signing & PQ envelope.

Probes known and discovered nodes, keeps only healthy veylon-mainnet nodes,
sanitizes public plaintext files (no raw server IPs or internal node names),
seals the full peer table into encrypted + ML-DSA-65-signed seeds.pq.json,
and attaches real FIPS 204 ML-DSA-65 signatures to network.json and seeds-mainnet.json.
"""
import argparse
import ipaddress
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse

CHAIN_ID = "veylon-mainnet"
GENESIS = "0bdad840f6befb54224aca819f593ec5482bd8fbdac0d4fef73a1099122d4cc0"
TIMEOUT = 8
MAX_NODES = 64
FALLBACK_HTTPS = [
    "https://veylon.fthelper.app",
    "https://veylon-gcp.fthelper.app",
    "https://veylon-laptop.fthelper.app",
    "https://veylon-archive.fthelper.app",
]
URL_RE = re.compile(r"(?:https?|wss?)://[A-Za-z0-9.\-\[\]:]+(?:/[A-Za-z0-9._~/\-]*)?")
IPV4_RE = re.compile(r"^[0-9.]+$")


def get_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "veylon-seed-updater/2"})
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
        u = urlparse(url.strip())
    except ValueError:
        return None
    scheme = {"https": "https", "wss": "https", "http": "http", "ws": "http"}.get(u.scheme)
    if not scheme or not public_host(u.hostname):
        return None
    try:
        port = u.port
    except ValueError:
        return None
    is_ip = IPV4_RE.fullmatch(u.hostname or "") is not None
    if scheme == "http" and not is_ip:
        return None  # plain http only for direct public IPs
    netloc = u.hostname + (f":{port}" if port else "")
    return f"{scheme}://{netloc}"


def urls_in(obj):
    out = []
    if isinstance(obj, str):
        out.extend(URL_RE.findall(obj))
    elif isinstance(obj, dict):
        for v in obj.values():
            out.extend(urls_in(v))
    elif isinstance(obj, list):
        for v in obj:
            out.extend(urls_in(v))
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


def canonical_json_bytes(obj):
    clean = {k: v for k, v in obj.items() if k != "pq_signature"}
    return json.dumps(clean, sort_keys=True, separators=(",", ":"), ensure_ascii=True).encode("utf-8")


def find_signer(explicit):
    if explicit:
        return explicit
    candidates = [
        os.path.join("tools", "seed-signer", "target", "release", "veylon-seed-signer"),
        shutil.which("veylon-seed-signer") or "",
    ]
    for c in candidates:
        if c and os.path.isfile(c) and os.access(c, os.X_OK):
            return c
    raise SystemExit("error: veylon-seed-signer binary not found; build tools/seed-signer first")


def run_signer(signer, args):
    p = subprocess.run([signer] + args, capture_output=True, text=True)
    if p.returncode != 0:
        raise RuntimeError(f"veylon-seed-signer {' '.join(args)} failed: {p.stderr.strip()}")
    return p.stdout


def sign_object(signer, obj):
    canon = canonical_json_bytes(obj)
    with tempfile.NamedTemporaryFile(mode="wb", suffix=".json", delete=False) as tf:
        tf.write(canon)
        tmp_path = tf.name
    try:
        out = run_signer(signer, ["sign", "--key-env", "VEYLON_SEED_SIGNING_KEY", "--input", tmp_path])
        sig = json.loads(out)
    finally:
        os.unlink(tmp_path)
    signed = {k: v for k, v in obj.items() if k != "pq_signature"}
    signed["pq_signature"] = sig
    return signed


def verify_json_file(signer, pubkey, path):
    if not os.path.isfile(path):
        return False
    p = subprocess.run(
        [signer, "verify-json", "--pubkey", pubkey, "--input", path],
        capture_output=True,
        text=True,
    )
    return p.returncode == 0


def unseal_previous(signer, pubkey, pq_path):
    if not os.path.isfile(pq_path) or not os.environ.get("VEYLON_SEED_ENVELOPE_KEY"):
        return None
    try:
        out = run_signer(
            signer,
            [
                "unseal",
                "--pubkey",
                pubkey,
                "--envelope-key-env",
                "VEYLON_SEED_ENVELOPE_KEY",
                "--input",
                pq_path,
            ],
        )
        return json.loads(out)
    except Exception as e:
        print(f"WARN: could not unseal existing {pq_path}: {e}", file=sys.stderr)
        return None


def strip_volatile_net(obj):
    out = json.loads(json.dumps(obj))
    out.pop("pq_signature", None)
    if isinstance(out.get("mainnet"), dict):
        out["mainnet"].pop("seeds_updated_utc", None)
    return out


def strip_volatile_seeds(obj):
    out = json.loads(json.dumps(obj))
    out.pop("pq_signature", None)
    out.pop("updated_utc", None)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--network", default="network.json")
    ap.add_argument("--seeds", default="seeds-mainnet.json")
    ap.add_argument("--pq-seeds", default="seeds.pq.json")
    ap.add_argument("--pubkey-file", default=os.path.join("scripts", "seed-pubkey.txt"))
    ap.add_argument("--signer", default="")
    a = ap.parse_args()

    signer = find_signer(a.signer)
    pubkey = open(a.pubkey_file, encoding="utf-8").read().strip()
    net = json.load(open(a.network, encoding="utf-8"))
    seeds = json.load(open(a.seeds, encoding="utf-8"))
    mn = net["mainnet"]

    prev_pq = unseal_previous(signer, pubkey, a.pq_seeds)
    prev_direct = list(prev_pq.get("direct_p2p", [])) if isinstance(prev_pq, dict) else []
    env_direct = [u.strip() for u in os.environ.get("VEYLON_DIRECT_SEEDS", "").split(",") if u.strip()]

    cand = set()
    seed_inputs = (
        FALLBACK_HTTPS
        + mn.get("endpoints", [])
        + mn.get("seeds", [])
        + seeds.get("endpoints", [])
        + seeds.get("peers", [])
        + prev_direct
        + env_direct
    )
    for u in seed_inputs:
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
                label = "direct-p2p" if base.startswith("http://") else base
                print(
                    f"{label}: {why}" + (f" height={st.get('height')} peers={st.get('peers')}" if st else ""),
                    file=sys.stderr,
                )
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
        https_live = [b for b in mn.get("endpoints", []) if b.startswith("https://")] or FALLBACK_HTTPS[:2]

    direct_p2p = [p2p_url(b) for b in direct_live]
    if not direct_p2p and prev_direct:
        direct_p2p = [u for u in prev_direct if u.startswith("ws://")]

    # Sanitized public lists: HTTPS/WSS only, NO raw server IPs, NO internal node names.
    net_seeds = []
    for b in https_live:
        net_seeds += [b, p2p_url(b)]

    new_net = {k: v for k, v in net.items() if k != "pq_signature"}
    new_mn = dict(mn)
    new_mn.pop("direct_p2p", None)
    new_mn["endpoints"] = https_live
    new_mn["seeds"] = net_seeds
    new_mn["pq_seed_envelope"] = os.path.basename(a.pq_seeds)
    new_mn["seed_signing_pubkey"] = "scripts/seed-pubkey.txt"
    new_net["mainnet"] = new_mn

    new_seeds = {k: v for k, v in seeds.items() if k != "pq_signature"}
    new_seeds.pop("direct_p2p", None)
    new_seeds["endpoints"] = https_live
    new_seeds["peers"] = net_seeds
    new_seeds["pq_seed_envelope"] = os.path.basename(a.pq_seeds)
    new_seeds["seed_signing_pubkey"] = "scripts/seed-pubkey.txt"

    prev_pq_endpoints = [n.get("rpc") for n in (prev_pq or {}).get("nodes", [])] if isinstance(prev_pq, dict) else []
    changed_net = strip_volatile_net(new_net) != strip_volatile_net(net)
    changed_seeds = strip_volatile_seeds(new_seeds) != strip_volatile_seeds(seeds)
    changed_pq = (prev_pq is None) or (prev_pq_endpoints != https_live) or (sorted(prev_direct) != sorted(direct_p2p))
    sigs_valid = (
        verify_json_file(signer, pubkey, a.network)
        and verify_json_file(signer, pubkey, a.seeds)
        and verify_json_file(signer, pubkey, a.pq_seeds)
    )
    needs_write = a.force or changed_net or changed_seeds or changed_pq or not sigs_valid

    summary = {
        "endpoints_count": len(https_live),
        "direct_p2p_count": len(direct_p2p),
        "changed": needs_write,
        "sigs_valid_before": sigs_valid,
    }
    print(json.dumps(summary, indent=1))

    if a.dry_run or not needs_write:
        return

    if not os.environ.get("VEYLON_SEED_SIGNING_KEY") or not os.environ.get("VEYLON_SEED_ENVELOPE_KEY"):
        raise SystemExit("error: VEYLON_SEED_SIGNING_KEY and VEYLON_SEED_ENVELOPE_KEY must be set to sign/seal")

    stamp = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    new_net["mainnet"]["seeds_updated_utc"] = stamp
    new_seeds["updated_utc"] = stamp

    signed_net = sign_object(signer, new_net)
    signed_seeds = sign_object(signer, new_seeds)

    with open(a.network, "w", encoding="utf-8") as f:
        json.dump(signed_net, f, indent=2, ensure_ascii=True)
        f.write("\n")
    with open(a.seeds, "w", encoding="utf-8") as f:
        json.dump(signed_seeds, f, indent=2, ensure_ascii=True)
        f.write("\n")

    # Build full peer table with neutral IDs (node-01, node-02, ...) and seal into seeds.pq.json.
    pq_nodes = []
    for idx, b in enumerate(https_live, start=1):
        st = healthy.get(b, {})
        pq_nodes.append({
            "id": f"node-{idx:02d}",
            "role": "seed",
            "rpc": b,
            "p2p": p2p_url(b),
            "height": num(st.get("height")),
            "peers": num(st.get("peers")),
        })
    pq_payload = {
        "version": 1,
        "network": CHAIN_ID,
        "genesis_hash": GENESIS,
        "updated_utc": stamp,
        "nodes": pq_nodes,
        "direct_p2p": direct_p2p,
    }
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", suffix=".json", delete=False) as tf:
        json.dump(pq_payload, tf, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
        tmp_pq = tf.name
    try:
        run_signer(
            signer,
            [
                "seal",
                "--key-env",
                "VEYLON_SEED_SIGNING_KEY",
                "--envelope-key-env",
                "VEYLON_SEED_ENVELOPE_KEY",
                "--input",
                tmp_pq,
                "--output",
                a.pq_seeds,
            ],
        )
    finally:
        os.unlink(tmp_pq)

    # Mandatory cryptographic verification of all 3 artifacts before exit.
    for path in (a.network, a.seeds, a.pq_seeds):
        out = run_signer(signer, ["verify-json", "--pubkey", pubkey, "--input", path])
        print(f"VERIFIED {path}: {out.strip()}", file=sys.stderr)


if __name__ == "__main__":
    main()
