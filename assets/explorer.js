// Veylon Mainnet Explorer data layer (QL-39). Reads ONLY from Veylon mainnet nodes (genesis hash is verified by site.js);
// never falls back to testnet. Every number shown comes from the node API; nothing is invented.
'use strict';
const $ = id => document.getElementById(id);
const SHIELDED = new Set(['shielded', 'unshield']), TRANSPARENT = new Set(['transfer', 'token_transfer']), COINBASE = new Set(['coinbase']);
const POLL_MS = 4000, HEAVY_MS = 12000;
const X = {s: null, blocks: [], peers: null, sup: null, rol: [], tok: [], seeds: [], lastOk: 0, lastErr: null, errCount: 0, tipSeen: null, viz: null, heavyAt: 0, seedsAt: 0, cfg: null, busy: false, ep: null};
const esc = s => veyEsc(s == null ? '' : s);
const num = n => (Number(n) || 0).toLocaleString('en-US');
function ago(ms) { const s = Math.max(0, Math.round((Date.now() - ms) / 1000)); return s < 60 ? s + ' s ago' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 172800 ? Math.round(s / 3600) + ' h ago' : Math.round(s / 86400) + ' d ago'; }
function dur(s) { s = Math.round(s); return s < 60 ? s + ' s' : s < 3600 ? Math.round(s / 60) + ' min' : Math.round(s / 3600) + ' h'; }
function utc(ms) { return new Date(ms).toISOString().replace('T', ' ').slice(0, 19) + ' UTC'; }
function rate(h) { h = Number(h) || 0; const u = ['H/s', 'kH/s', 'MH/s', 'GH/s', 'TH/s']; let i = 0; while (h >= 1000 && i < u.length - 1) { h /= 1000; i++; } return (i ? h.toFixed(h < 10 ? 2 : 1) : Math.round(h)) + ' ' + u[i]; }
function seedName(u) { return /railway/i.test(u) ? 'Railway' : /onrender/i.test(u) ? 'Render' : veyShort(u); }
function endpointLabel(u) {
  if (!u) return 'none';
  if (/^http:\/\/(127\.0\.0\.1|localhost)/.test(u)) return 'your own node (' + veyShort(u) + ')';
  if (/railway|onrender/.test(u)) return seedName(u) + ' seed';
  if (u === location.origin) return 'this node (' + veyShort(u) + ')';
  return veyShort(u);
}
async function loadCfg() { if (!X.cfg) X.cfg = await veyCfg(); return X.cfg; }
// ---- probe both public mainnet seeds (liveness + height), validating chain id and genesis hash ----
async function probeSeeds() {
  const cfg = await loadCfg(), want = cfg.mainnet.mainnet_genesis_hash;
  X.seeds = await Promise.all((cfg.mainnet.endpoints || []).map(async u => {
    const t0 = performance.now();
    try { const r = await fetch(u + '/api/status', {signal: AbortSignal.timeout(6000), cache: 'no-store'}); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json();
      if (j.chain_id !== 'veylon-mainnet' || (want && j.genesis_hash !== want)) throw new Error('wrong network');
      return {url: u, name: seedName(u), up: true, height: j.height, peers: j.peers, ms: Math.round(performance.now() - t0)};
    } catch (e) { return {url: u, name: seedName(u), up: false, err: e.message}; }
  }));
  X.seedsAt = Date.now();
}
// ---- active public nodes: every announced address, checked from this browser ----
const PRIVATE_HOST = /^(localhost$|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[)/;
async function probeNodes() {
  const cfg = await loadCfg(), want = cfg.mainnet.mainnet_genesis_hash, seeds = cfg.mainnet.endpoints || [];
  const hosts = new Set();
  const add = u => { try { const x = new URL(String(u).replace(/^ws/, 'http')); if (x.protocol === 'https:' && !PRIVATE_HOST.test(x.hostname)) hosts.add(x.host); } catch (e) {} };
  seeds.forEach(add);
  await Promise.all(seeds.map(async u => { try { const r = await fetch(u + '/p2p/peers', {signal: AbortSignal.timeout(6000), cache: 'no-store'}); ((await r.json()).peers || []).forEach(add); } catch (e) {} }));
  const found = await Promise.all([...hosts].slice(0, 40).map(async host => {
    try { const j = await (await fetch('https://' + host + '/p2p/pow/status', {signal: AbortSignal.timeout(6000), cache: 'no-store'})).json(); return !want || j.genesis_hash === want ? {host, height: j.height} : null; } catch (e) { return null; }
  }));
  const up = found.filter(Boolean).sort((a, b) => b.height - a.height);
  $('nodes').innerHTML = up.length ? '<tr><th>Node</th><th>Height</th><th>Invite link</th></tr>' + up.map(n => '<tr><td>' + esc(n.host) + '</td><td>#' + num(n.height) + '</td><td><code>' + esc('veylon://peer/wss://' + n.host + '/p2p/ws') + '</code></td></tr>').join('') : '<tr><td class="mut">No public node answered just now.</td></tr>';
}
probeNodes().catch(() => {}); setInterval(() => probeNodes().catch(() => {}), 60000);
// ---- status banner: green / yellow / red ----
function setBanner(cls, title, detail, chips) {
  const b = $('xstat'); b.className = 'xstat ' + cls; $('xs-title').textContent = title; $('xs-detail').textContent = detail;
  $('xs-chips').innerHTML = (chips || []).map(([k, v]) => '<span>' + esc(k) + ' <b>' + esc(v) + '</b></span>').join('');
  b.dataset.state = cls === 'g' ? 'synced' : cls === 'y' ? 'waiting' : 'disconnected';
}
function evalState() {
  const s = X.s;
  if (!s) {
    const off = navigator.onLine === false;
    const why = off ? 'No internet connection detected on this device' : 'Mainnet seeds are unreachable from this browser' + (X.lastErr ? ' (' + X.lastErr + ')' : '');
    return {cls: 'r', title: 'Disconnected', detail: why + ' \u2014 retrying automatically every ' + POLL_MS / 1000 + ' s...', chips: [['Attempts failed', X.errCount]], pill: 'offline'};
  }
  const cfg = X.cfg, ep = X.ep, seedMax = Math.max(0, ...X.seeds.filter(q => q.up).map(q => q.height || 0));
  const lastB = X.blocks[0], tgt = (s.target_block_ms || s.block_time_ms || 10000) / 1000;
  const chips = [['Height', '#' + num(s.height)], ['Peers', num(X.pc)], ['Source', endpointLabel(ep)]];
  const launchMs = s.launch_time_ms || (cfg && cfg.mainnet.launch_time_ms);
  if (launchMs && Date.now() < launchMs) return {cls: 'y', title: 'Waiting \u2014 Mainnet starts soon', detail: 'Connected to ' + endpointLabel(ep) + '. Mainnet genesis is at ' + utc(launchMs) + '.', chips, pill: 'waiting'};
  // the node's own view of the network (nodes 2.3.0 and newer)
  const h = s.health;
  if (h && (h.state !== 'synced' || h.stale_tip)) {
    const titles = {isolated: 'Node isolated from the network', syncing: 'Syncing to a heavier chain', forked: 'Node is on a forked chain', synced: 'Stale tip'};
    chips.push(['Best peer', '#' + num(h.best_peer_height)], ['Last peer contact', h.seconds_since_peer == null ? 'never' : h.seconds_since_peer + ' s ago'], ['Local work', h.local_work], ['Best peer work', h.best_peer_work]);
    return {cls: h.state === 'syncing' || h.state === 'synced' ? 'y' : 'r', title: titles[h.state] || h.state, detail: (h.warning || '') + ' Confirmations shown by this node may be unreliable.', chips, pill: h.state === 'synced' ? 'stale' : h.state};
  }
  if (seedMax - s.height >= 3) return {cls: 'y', title: 'Syncing', detail: 'Connected to ' + endpointLabel(ep) + ', downloading blocks: this node is at #' + num(s.height) + ', the network is at #' + num(seedMax) + '.', chips, pill: 'syncing'};
  if (s.height === 0) return {cls: 'y', title: 'Waiting \u2014 Genesis ready, waiting for Block #1', detail: 'Connected to ' + endpointLabel(ep) + ' and in agreement with the network. No miner has found Block #1 yet.', chips, pill: 'waiting'};
  const age = lastB ? (Date.now() - lastB.timestamp_ms) / 1000 : 0;
  if (lastB && age > Math.max(300, tgt * 20)) return {cls: 'y', title: 'Waiting \u2014 no new block for ' + dur(age), detail: 'Connected to ' + endpointLabel(ep) + ' and at the network tip, but no miner has produced a block recently.', chips, pill: 'waiting'};
  return {cls: 'g', title: 'Connection Active & Synced', detail: 'Live from ' + endpointLabel(ep) + '. Updated ' + (X.lastOk ? Math.max(0, Math.round((Date.now() - X.lastOk) / 1000)) : 0) + ' s ago.', chips, pill: 'live'};
}
function renderStatus() {
  const e = evalState(); X.state = e; setBanner(e.cls, e.title, e.detail, e.chips);
  const np = $('np'); if (np) { np.className = 'pill ' + (e.cls === 'g' ? 'live' : e.cls === 'y' ? 'warn' : 'bad'); np.textContent = e.pill; }
  const vb = $('vz-badge'); if (vb) { vb.className = 'vz-badge' + (e.cls === 'g' ? ' live' : ''); vb.textContent = !X.s ? 'Disconnected \u2014 retrying' : X.s.height === 0 ? 'Genesis Ready \u2014 Waiting for Block #1' : e.cls === 'g' ? 'Live \u2014 block #' + num(X.s.height) : e.title; }
  $('seeds').innerHTML = X.seeds.map(q => '<span class="seed ' + (q.up ? 'up' : 'down') + '"><i></i>' + esc(q.name) + ' seed: ' + (q.up ? 'online, height #' + num(q.height) : 'not reachable') + '</span>').join('') + (X.lastOk ? '<span class="seed">Last refresh ' + Math.max(0, Math.round((Date.now() - X.lastOk) / 1000)) + ' s ago</span>' : '');
}
// ---- cards ----
function card(title, big, sub, why, cls, wide) { return '<div class="xc' + (wide ? ' wide' : '') + '"><h4>' + esc(title) + '</h4><div class="big ' + (cls || '') + '">' + big + '</div>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '<div class="why">' + why + '</div></div>'; }
function chipsFor(kinds) { const c = {}; kinds.forEach(k => c[k] = (c[k] || 0) + 1); return Object.keys(c).map(k => '<span class="chip ' + (SHIELDED.has(k) ? 'sh' : COINBASE.has(k) ? 'cb' : TRANSPARENT.has(k) ? 'tr' : 'ot') + '">' + c[k] + ' ' + esc(k.replace(/_/g, ' ')) + '</span>').join('') || '<span class="mut small">empty</span>'; }
const DEP_INFO = {'v2-example-rules': 'Version-2 example rule-set (upgrade mechanism)', 'alg-slh-dsa-shake-128s': 'SLH-DSA-SHAKE-128s hash-based signature algorithm', 'alg-hybrid-mldsa65-slhdsa128s': 'Hybrid ML-DSA-65 + SLH-DSA-128s signatures', 'sunset-mldsa65': 'Sunset path for ML-DSA-65-only keys'};
function render() {
  const s = X.s, bl = X.blocks, sup = X.sup, cfg = X.cfg; if (!s) return;
  const kinds = bl.flatMap(b => b.tx_kinds || []);
  const sh = kinds.filter(k => SHIELDED.has(k)).length, tr = kinds.filter(k => TRANSPARENT.has(k)).length, cb = kinds.filter(k => COINBASE.has(k)).length, ot = kinds.length - sh - tr - cb;
  const tgt = (s.target_block_ms || s.block_time_ms || 10000) / 1000, last = bl[0], st = X.state || {};
  const ts = bl.map(b => b.timestamp_ms).sort((a, b) => a - b), avg = ts.length > 1 ? (ts[ts.length - 1] - ts[0]) / (ts.length - 1) / 1000 : 0;
  const hr = (s.network_hashrate || {}).cpu || 0, premine = sup ? sup.premine : 0, mined = s.mined_total || 0, cap = cfg && cfg.mainnet.params ? cfg.mainnet.params.cap_vey : 1e9;
  const statusBig = st.cls === 'g' ? 'Mainnet Live' : s.height === 0 && st.cls === 'y' ? 'Waiting for Block #1' : st.cls === 'y' ? (st.pill === 'syncing' ? 'Syncing' : 'Waiting') : 'Offline';
  const cards =
    card('Network Status', statusBig, 'Reading from ' + esc(endpointLabel(X.ep)), 'Whether this page is connected to the live Veylon Mainnet and is up to date.', st.cls) +
    card('Current Block Height', '#' + num(s.height), last ? 'Last block ' + esc(ago(last.timestamp_ms)) + ' <span class="mut">(' + esc(utc(last.timestamp_ms)) + ')</span>' : s.height === 0 ? 'Genesis block only. Started ' + esc(utc(s.genesis_time_ms)) : 'Block details loading', 'The number of blocks in the chain. Each new block confirms new transactions.') +
    card('Connected Peers', num(X.pc), num(X.peers ? X.peers.known_addresses : 0) + ' known P2P nodes', 'Other nodes this node talks to directly. More peers means a healthier, more decentralized network.') +
    card('Mining Speed (Hashrate)', rate(hr), 'Target block time: ' + tgt + ' s' + (avg ? ' &middot; recent average ' + avg.toFixed(1) + ' s' : ''), hr ? 'Total computing power of all miners (CPU, QV-RAM).' : 'Total computing power of all miners. Zero means no miner has reported work yet.') +
    card('Privacy & Transactions', num(kinds.length - cb) + ' user tx', '<span class="chip sh">' + sh + ' shielded</span><span class="chip tr">' + tr + ' transparent</span><span class="chip cb">' + cb + ' coinbase</span>' + (ot ? '<span class="chip ot">' + ot + ' other</span>' : ''), 'Counted over the last ' + bl.length + ' blocks; ' + num(s.mempool) + ' waiting to be mined. Shielded transactions use a STARK v2 proof system that is non-ZK (proof of execution, not zero-knowledge) and not externally audited, so do not rely on it for strong privacy yet.', '', true) +
    card('Supply & Fair Launch', num(premine) + ' VEY premine', '100% mined &middot; ' + esc(veyFmt(mined)) + ' mined so far of ' + num(cap) + ' VEY max', 'No premine, no dev fee, no token sale. Every VEY is created by mining blocks.', '', true);
  $('cards').innerHTML = cards;
  // blocks table
  $('blocks').innerHTML = bl.length ? '<tr><th>Block</th><th>When</th><th>Transactions</th><th>Size</th><th class="adv">Hash</th></tr>' + bl.slice(0, 20).map((b, i) => '<tr class="' + (X.newTip && i === 0 ? 'new' : '') + '"><td><a href="#" data-b="' + b.height + '">#' + num(b.height) + '</a></td><td>' + esc(ago(b.timestamp_ms)) + '</td><td>' + chipsFor(b.tx_kinds || []) + '</td><td>' + (b.size_bytes / 1024).toFixed(1) + ' KB</td><td class="adv k small">' + esc(b.hash.slice(0, 20)) + '&hellip;</td></tr>').join('') : '<tr><td class="mut">No mined blocks yet. The chain is at genesis (height 0) and is waiting for the first miner to find Block #1.</td></tr>';
  // orphaned blocks: shown only when the node reports some
  const orph = X.orph, os = $('orph-s');
  if (os) {
    os.style.display = orph && orph.count ? '' : 'none';
    if (orph && orph.count) $('orph').innerHTML = '<p class="mut">' + num(orph.count) + ' block(s) known to this node: ' + esc(orph.reason) + '.</p><table><tr><th>Height</th><th>When</th><th>Hash</th></tr>' + orph.blocks.map(b => '<tr><td>#' + num(b.orphan_height) + '</td><td>' + esc(ago(b.timestamp_ms)) + '</td><td>' + esc(String(b.orphan_hash).slice(0, 16)) + '&hellip;</td></tr>').join('') + '</table>';
  }
  // advanced
  const deps = Object.values(s.deployments || {}).map(d => '<tr><th>' + esc(d.name) + '</th><td>' + esc(d.status) + ' <span class="mut">(reported by node; since height ' + num(d.since_height) + ')</span>' + (DEP_INFO[d.name] ? '<br><span class="mut">' + esc(DEP_INFO[d.name]) + '</span>' : '') + '</td></tr>').join('');
  const gh = s.genesis_hash || '', ghOk = cfg && gh === cfg.mainnet.mainnet_genesis_hash;
  const row = (k, v) => '<tr><th>' + k + '</th><td>' + v + '</td></tr>';
  const sb = sup && sup.breakdown ? sup.breakdown.map(([k, v]) => row(esc(k.replace(/_/g, ' ')), esc(veyFmt(v)))).join('') : '';
  const l2c = X.rol.reduce((a, r) => a + (r.commits || 0), 0);
  $('adv').innerHTML =
    '<details open><summary>Consensus &amp; mining</summary><table>' + row('Consensus', esc(s.consensus).toUpperCase() + ' &middot; <span class="k">' + esc((s.algorithms || ['qv-ram-v1']).join(', ')) + '</span>') + row('Mining algorithm', esc(s.pow || '')) + row('Difficulty', 'CPU ' + num((s.difficulty || {}).cpu) + ' &middot; GPU ' + num((s.difficulty || {}).gpu)) + row('Hashrate', 'CPU ' + rate(hr) + ' &middot; GPU ' + rate((s.network_hashrate || {}).gpu)) + row('Block time', tgt + ' s target (from node)' + (avg ? ', ' + avg.toFixed(1) + ' s recent average' : '')) + row('Reorgs seen', num(s.reorgs) + ' (max depth ' + num(s.max_reorg_seen) + ')') + row('Next block reward', esc(veyFmt(s.next_subsidy))) + '</table></details>' +
    '<details><summary>Post-quantum stack</summary><table>' + row('Signatures', 'ML-DSA-65') + row('Note encryption', 'ML-KEM-768') + row('Hashing', 'BLAKE3') + row('Public transport', 'wss:// (classical TLS at the seed edge); pq:// exists for direct peer links') + '</table></details>' +
    '<details><summary>Proof system</summary><table>' + row('Proof system', '<span class="k">' + esc(s.proof_system) + '</span> <span class="pill warn">non-ZK &middot; unaudited</span>') + row('What this means', 'Winterfell STARK v2 proof-of-execution is in consensus. It is not zero-knowledge and has not been externally audited. A v3-zk prover exists in code but is not in consensus.') + row('Shielded transactions', s.shielded_enabled ? 'enabled' : 'disabled') + row('Shielded pool', esc(veyFmt(s.shielded_pool)) + ' &middot; ' + num(s.notes) + ' notes &middot; ' + num(s.nullifiers) + ' nullifiers') + '</table></details>' +
    '<details><summary>Crypto-agility deployments</summary><table>' + (deps || row('Deployments', 'none')) + '</table></details>' +
    '<details><summary>Genesis</summary><table>' + row('Genesis hash', '<span class="k">' + esc(gh.slice(0, 8)) + '&hellip;' + esc(gh.slice(-4)) + '</span> ' + (ghOk ? '<span class="pill live">matches pinned mainnet</span>' : '<span class="pill bad">mismatch</span>') + '<br><span class="k small">' + esc(gh) + '</span>') + row('Genesis time', esc(utc(s.genesis_time_ms))) + row('Chain id', esc(s.chain_id)) + row('Node version', esc(s.version) + ' &middot; ' + esc(s.node) + ' &middot; up ' + dur(s.uptime_s)) + row('Tip hash', '<span class="k small">' + esc(s.tip) + '</span>') + '</table></details>' +
    '<details><summary>Mempool, Layer 2 &amp; modules</summary><table>' + row('Mempool', num(s.mempool) + ' tx (+ ' + num(s.mempool_future) + ' future)') + row('Rollups', num(X.rol.length) + ' &middot; ' + num(l2c) + ' L2 commits') + row('Tokens', num(X.tok.length)) + row('EVM / bridges', (s.evm_enabled ? 'EVM on' : 'EVM off') + ' &middot; ' + (s.bridges_enabled ? 'bridges flag on, ' + num(s.bridge_committees) + ' relayer committees (deposits/withdrawals are rejected until a committee exists)' : 'bridges off')) + '</table></details>' +
    '<details><summary>Supply breakdown</summary><table>' + row('Premine', num(premine) + ' VEY') + row('Supply invariant', sup ? (sup.invariant_ok ? 'OK' : 'MISMATCH') : 'n/a') + sb + '</table></details>' +
    '<details><summary>Network &amp; endpoint</summary><table>' + row('Reading from', '<span class="k">' + esc(X.ep) + '</span>') + row('P2P', num(s.p2p_inbound) + ' inbound &middot; ' + num(s.p2p_outbound) + ' outbound &middot; ' + num(s.p2p_known) + ' known') + row('Node P2P address', '<span class="k small">' + esc(s.p2p || '') + '</span>') + '</table></details>';
  $('tokens').innerHTML = X.tok.length ? '<table><tr><th>Symbol</th><th>Name</th><th>Supply</th></tr>' + X.tok.map(t => '<tr><td><b>' + esc(t.symbol) + '</b></td><td>' + esc(t.name) + '</td><td>' + num(t.supply / 10 ** t.decimals) + '</td></tr>').join('') + '</table>' : '<p class="mut small">No tokens on mainnet yet.</p>';
  $('rollups').innerHTML = X.rol.length ? '<table><tr><th>Rollup</th><th>L2 height</th><th>Commits</th></tr>' + X.rol.map(r => '<tr><td>#' + esc(r.rollup) + '</td><td>' + num(r.l2_height) + '</td><td>' + num(r.commits) + '</td></tr>').join('') + '</table>' : '<p class="mut small">No L2 / L3 rollup has anchored a state root yet.</p>';
  const pl = X.peers && X.peers.peers || [];
  $('viz-l').textContent = 'height ' + s.height + ' \u00b7 ' + X.pc + ' peers \u00b7 ' + rate(hr) + ' \u00b7 mempool ' + s.mempool + (s.height === 0 ? ' \u00b7 waiting for block #1' : '');
}
function feedViz() {
  if (!X.viz || !X.s) return; const s = X.s, pl = (X.peers && X.peers.peers) || [];
  X.viz.update({height: s.height, blocks: X.blocks, hashrate: (s.network_hashrate || {}).cpu || 0, mempool: s.mempool || 0, l2: X.rol.length, tokens: X.tok.length, wait: s.height === 0,
    peerTotal: X.pc, peers: pl.map(p => ({id: p.node_id || p.addr, name: p.name || p.addr, up: p.up, inbound: p.inbound, height: p.height, age: p.last_seen_ms})),
    seeds: X.seeds.map(q => ({name: q.name, up: q.up, height: q.height, active: q.url === X.ep}))});
}
// ---- polling ----
async function refresh() {
  if (X.busy) return; X.busy = true;
  try {
    await loadCfg();
    if (!X.seedsAt || Date.now() - X.seedsAt > HEAVY_MS) await probeSeeds();
    const s = await veyApi('/api/status'); X.ep = VEY.endpoint;
    // Only re-fetch heavy data when the tip changed or every HEAVY_MS.
    const tipChanged = s.tip !== X.tipSeen, due = Date.now() - X.heavyAt > HEAVY_MS;
    if (tipChanged || due || !X.blocks.length && s.height > 0) {
      const [bl, peers, tok, rol, sup] = await Promise.all([veyApi('/api/blocks/latest?limit=30'), veyApi('/api/peers').catch(() => null), veyApi('/api/tokens').catch(() => []), veyApi('/api/rollups').catch(() => []), veyApi('/api/supply').catch(() => null)]);
      // side blocks (nodes 2.3.0 and newer)
      X.orph = await veyApi('/api/orphans?limit=10').catch(() => null);
      X.blocks = bl; X.peers = peers; X.tok = tok; X.rol = rol; X.sup = sup; X.heavyAt = Date.now();
    }
    X.newTip = tipChanged && X.tipSeen !== null; X.tipSeen = s.tip; X.s = s; X.pc = X.peers ? (X.peers.outbound || 0) + (X.peers.inbound || 0) : (s.peers || 0);
    X.lastOk = Date.now(); X.errCount = 0; X.lastErr = null; $('off').style.display = 'none';
    renderStatus(); render(); feedViz();
  } catch (e) {
    X.errCount++; X.lastErr = String(e.message || e).slice(0, 140); VEY.endpoint = null; X.ep = null; X.s = null;
    renderStatus(); $('off').style.display = ''; $('off').textContent = 'Not connected to a Veylon Mainnet node: ' + X.lastErr + '. No data is shown rather than made-up numbers. This page only reads Mainnet and never falls back to testnet. You can also choose a node under "Node connection" in the footer.';
    $('cards').innerHTML = '<div class="xc wide"><h4>Waiting for node data</h4><div class="sub">Retrying automatically.</div></div>';
  } finally { X.busy = false; }
}
// ---- detail view (search) ----
function row2(k, v, cls) { return '<tr><th style="width:38%">' + k + '</th><td class="' + (cls || '') + '">' + v + '</td></tr>'; }
async function show(kind, id) {
  $('detail-s').style.display = ''; $('detail').innerHTML = '<p class="mut">Loading&hellip;</p>'; $('detail-s').scrollIntoView({behavior: VEY_RM ? 'auto' : 'smooth'});
  try {
    const d = await veyApi(kind === 'block' ? '/api/block/' + id : kind === 'tx' ? '/api/tx/' + id : '/api/account/' + id); let h = '';
    if (kind === 'block') h = '<h3>Block #' + num(d.height) + '</h3><table>' + row2('Hash', esc(d.hash), 'k') + row2('Parent block', esc(d.parent), 'k') + row2('Time', esc(utc(d.timestamp_ms)) + ' (' + esc(ago(d.timestamp_ms)) + ')') + row2('Transactions', esc(d.tx_count) + ' ' + chipsFor(d.tx_kinds || [])) + row2('Mining algorithm', esc(d.algo)) + row2('Difficulty', num(d.difficulty)) + '</table>';
    else if (kind === 'tx') h = '<h3>Transaction</h3><table>' + row2('Status', esc(d.status)) + row2('In block', d.height != null ? '#' + num(d.height) : '&ndash;') + row2('Confirmations', num(d.confirmations || 0)) + row2('Kind', esc(d.kind || '')) + '</table>';
    else h = '<h3>Account</h3><p class="mut small">Transparent account view. Shielded balances are not shown here.</p>';
    $('detail').innerHTML = h + '<details class="adv" style="margin-top:12px" open><summary class="small mut">Raw JSON</summary><pre>' + esc(JSON.stringify(d, null, 1)) + '</pre></details>';
  } catch (e) { $('detail').innerHTML = '<p class="notice err">Not found: ' + esc(e.message) + '</p>'; }
}
$('qb').onclick = () => { const v = $('q').value.trim(); if (!v) return; if (/^\d+$/.test(v)) return show('block', v); if (/^[0-9a-f]{64}$/i.test(v)) { veyApi('/api/block/' + v).then(() => show('block', v)).catch(() => veyApi('/api/tx/' + v).then(() => show('tx', v)).catch(() => show('account', v))); } else show('account', v); };
$('q').onkeydown = e => { if (e.key === 'Enter') $('qb').click(); };
document.addEventListener('click', e => { const a = e.target.closest('[data-b]'); if (a) { e.preventDefault(); show('block', a.dataset.b); } });
$('vz-reset').onclick = () => X.viz && X.viz.reset();
addEventListener('online', () => refresh()); addEventListener('offline', () => { X.s = null; renderStatus(); });
try { X.viz = VeyViz.create($('viz'), $('vizwrap'), $('vz-tip'), {reducedMotion: VEY_RM}); window.__viz = X.viz; } catch (e) { console.error('3D scene failed: ' + e.message); $('viz-l').textContent = '3D view unavailable in this browser.'; }
window.__xp = X;
renderStatus(); refresh(); setInterval(refresh, POLL_MS); setInterval(() => { if (X.s) renderStatus(); }, 1000);
