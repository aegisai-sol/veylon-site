// Veylon Mainnet Explorer: search first, then live blocks, transactions and the network view. Reads ONLY from
// Veylon mainnet nodes (site.js checks the genesis hash) and never falls back to testnet. Every number shown
// comes from a node's API; nothing is invented.
'use strict';
(() => {
const $ = id => document.getElementById(id);
const POLL_MS = 4000, HEAVY_MS = 12000;
const X = {s: null, blocks: [], cache: new Map(), peers: null, sup: null, rol: [], tok: [], orph: null, seeds: [], seedsAt: 0, heavyAt: 0,
  lastOk: 0, lastErr: null, errCount: 0, tipSeen: null, newTip: false, pc: 0, ep: null, state: null, cfg: null, busy: false, viz: null, seq: 0, view: null, txKey: ''};
window.__xp = X;

// ---------- formatting ----------
const esc = s => veyEsc(s == null ? '' : s);
const num = n => (Number(n) || 0).toLocaleString('en-US');
const amt = (v, d = 6) => (Number(v || 0) / 1e9).toLocaleString('en-US', {maximumFractionDigits: d}) + ' VEY';
const secs = ms => (Date.now() - ms) / 1000;
function age(s) { s = Math.max(0, Math.round(s)); return s < 90 ? s + ' s' : s < 5400 ? Math.round(s / 60) + ' min' : s < 172800 ? Math.round(s / 3600) + ' h' : Math.round(s / 86400) + ' d'; }
const ago = ms => age(secs(ms)) + ' ago';
function utc(ms) { return new Date(ms).toISOString().replace('T', ' ').slice(0, 19) + ' UTC'; }
function rate(h) { h = Number(h) || 0; const u = ['H/s', 'kH/s', 'MH/s', 'GH/s', 'TH/s']; let i = 0; while (h >= 1000 && i < u.length - 1) { h /= 1000; i++; } return (i ? h.toFixed(h < 10 ? 2 : 1) : Math.round(h)) + ' ' + u[i]; }
const short = (h, a = 10, b = 6) => { h = String(h || ''); return h.length > a + b + 1 ? h.slice(0, a) + '…' + h.slice(-b) : h; };
const link = (q, text) => '<a class="num" href="?q=' + encodeURIComponent(q) + '" data-q="' + esc(q) + '">' + esc(text) + '</a>';
const copy = v => ' <button type="button" class="xcopy" data-copy="' + esc(v) + '">Copy</button>';
const target = () => ((X.s && (X.s.target_block_ms || X.s.block_time_ms)) || 10000) / 1000;
const KIND = {coinbase: 'Mining reward', transfer: 'Transfer', shielded: 'Shielded', unshield: 'Unshield', token_create: 'New token', token_transfer: 'Token transfer',
  domain_register: '.vey registration', handle_claim: 'New short name', handle_update: 'Short name change', key_migrate: 'Key upgrade', stake: 'Stake', unstake: 'Unstake', withdraw: 'Withdraw', evidence: 'Evidence', register_validator: 'Validator registration',
  gov_propose: 'Governance proposal', gov_vote: 'Governance vote', unjail: 'Unjail', l2_commit: 'Rollup update', evm_deploy: 'Contract deploy', evm_call: 'Contract call',
  bridge_deposit: 'Bridge deposit', bridge_withdraw: 'Bridge withdraw', bridge_release: 'Bridge release', bridge_forced_exit: 'Bridge forced exit', htlc_create: 'Swap lock (HTLC)', htlc_claim: 'Swap claim (HTLC)', htlc_refund: 'Swap refund (HTLC)'};
const kindName = k => KIND[k] || String(k || 'transaction').replace(/_/g, ' ');
const kindClass = k => k === 'shielded' || k === 'unshield' ? 'sh' : k === 'coinbase' ? 'cb' : k === 'transfer' || k === 'token_transfer' ? 'tr' : 'ot';
const chip = (k, n) => '<span class="chip ' + kindClass(k) + '">' + (n > 1 ? n + ' × ' : '') + esc(kindName(k)) + '</span>';
function userChips(kinds) { const c = {}; (kinds || []).filter(k => k !== 'coinbase').forEach(k => c[k] = (c[k] || 0) + 1); return Object.keys(c).map(k => chip(k, c[k])).join('') || '<span class="mut small">reward only</span>'; }
function tokenAmt(id, v, symbol) {
  const t = X.tok.find(q => q.id === id);
  return t ? (Number(v) / 10 ** t.decimals).toLocaleString('en-US', {maximumFractionDigits: Math.min(8, t.decimals)}) + ' ' + t.symbol : num(v) + ' ' + (symbol ? symbol + ' units' : 'token units');
}
function txAmount(t) {
  switch (t.kind) {
    case 'shielded': return '<span class="mut">hidden</span>';
    case 'transfer': return esc(amt(t.amount));
    case 'coinbase': case 'unshield': case 'unstake': case 'withdraw': return esc(amt(t.public_amount));
    case 'stake': return esc(amt(t.public_stake_amount));
    case 'token_transfer': return esc(tokenAmt(t.token, t.amount));
    case 'token_create': return esc(t.symbol || 'token');
    case 'domain_register': return esc(amt(t.price));
    default: return '<span class="mut">&ndash;</span>';
  }
}

// ---------- seeds and public nodes ----------
function seedName(u) { return /railway/i.test(u) ? 'Railway' : /onrender/i.test(u) ? 'Render' : veyShort(u); }
function endpointLabel(u) {
  if (!u) return 'none';
  if (/^http:\/\/(127\.0\.0\.1|localhost)/.test(u)) return 'your own node (' + veyShort(u) + ')';
  if (/railway|onrender/.test(u)) return seedName(u) + ' seed';
  if (u === location.origin) return 'this node (' + veyShort(u) + ')';
  return veyShort(u);
}
async function loadCfg() { if (!X.cfg) X.cfg = await veyCfg(); return X.cfg; }
// probe the public mainnet seeds (liveness + height), checking chain id and genesis hash
async function probeSeeds() {
  const cfg = await loadCfg(), want = cfg.mainnet.mainnet_genesis_hash;
  X.seeds = await Promise.all((cfg.mainnet.endpoints || []).map(async u => {
    try { const r = await fetch(u + '/api/status', {signal: AbortSignal.timeout(6000), cache: 'no-store'}); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json();
      if (j.chain_id !== 'veylon-mainnet' || (want && j.genesis_hash !== want)) throw new Error('wrong network');
      return {url: u, name: seedName(u), up: true, height: j.height};
    } catch (e) { return {url: u, name: seedName(u), up: false}; }
  }));
  X.seedsAt = Date.now();
}
// every announced public address, checked from this browser
const PRIVATE_HOST = /^(localhost$|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[)/;
async function probeNodes() {
  if (VEY.testchain) { $('nodes').innerHTML = ''; const h = document.querySelector('.xhint'); if (h) h.textContent = 'Local test chain: nothing here has value.'; return; }
  const cfg = await loadCfg(), want = cfg.mainnet.mainnet_genesis_hash, seeds = cfg.mainnet.endpoints || [];
  const hosts = new Set();
  const add = u => { try { const x = new URL(String(u).replace(/^ws/, 'http')); if (x.protocol === 'https:' && !PRIVATE_HOST.test(x.hostname)) hosts.add(x.host); } catch (e) {} };
  seeds.forEach(add);
  await Promise.all(seeds.map(async u => { try { const r = await fetch(u + '/p2p/peers', {signal: AbortSignal.timeout(6000), cache: 'no-store'}); ((await r.json()).peers || []).forEach(add); } catch (e) {} }));
  const found = await Promise.all([...hosts].slice(0, 40).map(async host => {
    try { const j = await (await fetch('https://' + host + '/p2p/pow/status', {signal: AbortSignal.timeout(6000), cache: 'no-store'})).json(); return !want || j.genesis_hash === want ? {host, height: j.height} : null; } catch (e) { return null; }
  }));
  const up = found.filter(Boolean).sort((a, b) => b.height - a.height);
  $('nodes').innerHTML = up.length ? '<tr><th>Node</th><th>Height</th><th>Invite link</th></tr>' + up.map(n => '<tr><td>' + esc(n.host) + '</td><td class="num">#' + num(n.height) + '</td><td><code>' + esc('veylon://peer/wss://' + n.host + '/p2p/ws') + '</code></td></tr>').join('') : '<tr><td class="mut">No public node answered just now.</td></tr>';
}

// ---------- status banner: green / yellow / red ----------
function setBanner(cls, title, detail, chips) {
  const b = $('xstat'); b.className = 'xstat ' + cls; $('xs-title').textContent = title; $('xs-detail').textContent = detail;
  $('xs-chips').innerHTML = (chips || []).map(([k, v]) => '<span>' + esc(k) + ' <b>' + esc(v) + '</b></span>').join('');
  b.dataset.state = cls === 'g' ? 'synced' : cls === 'y' ? 'waiting' : 'disconnected';
}
function evalState() {
  const s = X.s;
  if (!s) {
    const off = navigator.onLine === false;
    if (!off && !X.errCount && !X.lastOk) return {cls: 'y', title: 'Connecting…', detail: 'Contacting the Veylon Mainnet seeds.', chips: [], pill: 'connecting'};
    const why = off ? 'No internet connection detected on this device' : 'Mainnet seeds are unreachable from this browser' + (X.lastErr ? ' (' + X.lastErr + ')' : '');
    return {cls: 'r', title: 'Disconnected', detail: why + '. Retrying every ' + POLL_MS / 1000 + ' s.', chips: [['Attempts failed', X.errCount]], pill: 'offline'};
  }
  const cfg = X.cfg, ep = X.ep, seedMax = Math.max(0, ...X.seeds.filter(q => q.up).map(q => q.height || 0));
  const lastB = X.blocks[0], tgt = target();
  const chips = [['Source', endpointLabel(ep)]];
  const launchMs = s.launch_time_ms || (cfg && cfg.mainnet.launch_time_ms);
  if (launchMs && Date.now() < launchMs) return {cls: 'y', title: 'Waiting: Mainnet starts soon', detail: 'Mainnet genesis is at ' + utc(launchMs) + '.', chips, pill: 'waiting'};
  // the node's own view of the network (nodes 2.3.0 and newer)
  const h = s.health;
  if (h && (h.state !== 'synced' || h.stale_tip)) {
    const titles = {isolated: 'Node isolated from the network', syncing: 'Syncing to a heavier chain', forked: 'Node is on a forked chain', synced: 'Stale tip'};
    chips.push(['Best peer', '#' + num(h.best_peer_height)], ['Last peer contact', h.seconds_since_peer == null ? 'never' : h.seconds_since_peer + ' s ago']);
    return {cls: h.state === 'syncing' || h.state === 'synced' ? 'y' : 'r', title: titles[h.state] || h.state, detail: (h.warning || '') + ' Confirmations shown by this node may be unreliable.', chips, pill: h.state === 'synced' ? 'stale' : h.state};
  }
  if (seedMax - s.height >= 3) return {cls: 'y', title: 'Syncing', detail: 'This node is at block #' + num(s.height) + ', the network is at #' + num(seedMax) + '.', chips, pill: 'syncing'};
  if (s.height === 0) return {cls: 'y', title: 'Waiting for block #1', detail: 'Connected and in agreement with the network. No miner has found block #1 yet.', chips, pill: 'waiting'};
  if (lastB && secs(lastB.timestamp_ms) > Math.max(300, tgt * 20)) return {cls: 'y', title: 'No new block for ' + age(secs(lastB.timestamp_ms)), detail: 'Connected and at the network tip, but no miner has produced a block recently.', chips, pill: 'waiting'};
  return {cls: 'g', title: 'Connected and in sync', detail: 'Updated ' + (X.lastOk ? age(secs(X.lastOk)) : '0 s') + ' ago.', chips, pill: 'live'};
}
function renderStatus() {
  const e = evalState(); X.state = e; setBanner(e.cls, e.title, e.detail, e.chips);
  const np = $('np'); np.className = 'pill ' + (e.cls === 'g' ? 'live' : e.cls === 'y' ? 'warn' : 'bad'); np.textContent = e.pill;
  const vb = $('vz-badge'); vb.className = 'vz-badge' + (e.cls === 'g' ? ' live' : ''); vb.textContent = !X.s ? e.title : X.s.height === 0 ? 'Waiting for block #1' : e.cls === 'g' ? 'Live: block #' + num(X.s.height) : e.title;
  $('seeds').innerHTML = X.seeds.map(q => '<span class="seed ' + (q.up ? 'up' : 'down') + '"><i></i>' + esc(q.name) + ' seed: ' + (q.up ? 'online, block #' + num(q.height) : 'not reachable') + '</span>').join('');
}

// ---------- live numbers ----------
function setK(id, v) { const e = $(id); if (e.textContent !== String(v)) { const first = e.textContent === '–'; e.textContent = v; if (!first) { e.classList.add('tick'); setTimeout(() => e.classList.remove('tick'), 700); } } }
function avgBlockTime() { const t = X.blocks.map(b => b.timestamp_ms); return t.length > 1 ? (Math.max(...t) - Math.min(...t)) / (t.length - 1) / 1000 : 0; }
function renderKpis() {
  const s = X.s; if (!s) { ['k-h', 'k-age', 'k-avg', 'k-peers', 'k-hr', 'k-mp', 'k-mined', 'k-sh'].forEach(id => $(id).textContent = '–'); return; }
  const avg = avgBlockTime();
  setK('k-h', '#' + num(s.height));
  setK('k-avg', avg ? avg.toFixed(1) + ' s' : '–'); $('k-avg-l').textContent = 'Block time (goal ' + target() + ' s)';
  setK('k-peers', num(X.pc));
  setK('k-hr', rate((s.network_hashrate || {}).cpu || 0));
  setK('k-mp', num(s.mempool));
  setK('k-mined', amt(s.mined_total, 2));
  setK('k-sh', amt(s.shielded_pool, 2));
  tickAges();
}
function tickAges() {
  if (X.blocks.length) $('k-age').textContent = ago(X.blocks[0].timestamp_ms);
  document.querySelectorAll('[data-ts]').forEach(td => { td.textContent = ago(Number(td.dataset.ts)); });
}

// ---------- latest blocks and transactions ----------
function renderBlocks() {
  const bl = X.blocks;
  $('blocks').innerHTML = bl.length ? '<tr><th>Block</th><th>Age</th><th>Transactions</th><th>Reward</th><th class="adv">Hash</th></tr>' + bl.slice(0, 10).map((b, i) =>
    '<tr class="' + (X.newTip && i === 0 ? 'new' : '') + '"><td>' + link(String(b.height), '#' + num(b.height)) + '</td><td data-ts="' + Number(b.timestamp_ms) + '">' + esc(ago(b.timestamp_ms)) + '</td><td>' + userChips(b.tx_kinds) + '</td><td class="num">' + esc(amt(b.coinbase_total, 3)) + '</td><td class="adv k small">' + esc(short(b.hash, 10, 4)) + '</td></tr>').join('')
    : '<tr><td class="mut">No mined blocks yet. The chain is at genesis and is waiting for the first miner.</td></tr>';
}
// Transaction details come from the newest blocks (and any recent block that holds user transactions).
async function loadTxs() {
  const want = X.blocks.filter((b, i) => i < 8 || (b.tx_kinds || []).some(k => k !== 'coinbase')).slice(0, 14);
  await Promise.all(want.filter(b => !X.cache.has(b.hash)).map(async b => { try { X.cache.set(b.hash, await veyApi('/api/block/' + b.hash)); } catch (e) {} }));
  while (X.cache.size > 120) X.cache.delete(X.cache.keys().next().value);
  const rows = [];
  for (const b of want) { const d = X.cache.get(b.hash); if (d) for (const t of d.txs || []) rows.push({t, h: b.height, ts: b.timestamp_ms}); }
  // user transactions are never hidden behind mining rewards
  const user = rows.filter(r => r.t.kind !== 'coinbase').slice(0, 10);
  const list = user.concat(rows.filter(r => r.t.kind === 'coinbase').slice(0, 10 - user.length)).sort((a, b) => b.h - a.h);
  if (!list.length) { if (!X.blocks.length) { X.txKey = ''; $('txs').innerHTML = '<tr><td class="mut">No transactions yet.</td></tr>'; } return; }
  const key = list.map(r => r.t.hash).join() + '|' + X.tok.length;
  if (key === X.txKey) return;
  X.txKey = key;
  $('txs').innerHTML = '<tr><th>Transaction</th><th>Type</th><th>Amount</th><th>Age</th></tr>' + list.map(r =>
    '<tr><td>' + link(r.t.hash, short(r.t.hash, matchMedia('(max-width:640px)').matches ? 4 : 8, 4)) + '</td><td>' + chip(r.t.kind) + '</td><td class="num">' + txAmount(r.t) + '</td><td data-ts="' + Number(r.ts) + '">' + esc(ago(r.ts)) + '</td></tr>').join('');
}

// ---------- network view and advanced details ----------
const DEP_INFO = {'v2-example-rules': 'Version-2 example rule-set (upgrade mechanism)', 'alg-slh-dsa-shake-128s': 'SLH-DSA-SHAKE-128s hash-based signature algorithm', 'alg-hybrid-mldsa65-slhdsa128s': 'Hybrid ML-DSA-65 + SLH-DSA-128s signatures', 'sunset-mldsa65': 'Sunset path for ML-DSA-65-only keys'};
function renderNetwork() {
  const s = X.s, sup = X.sup, cfg = X.cfg; if (!s) return;
  const tgt = target(), avg = avgBlockTime(), hr = (s.network_hashrate || {}).cpu || 0, premine = sup ? sup.premine : 0;
  const orph = X.orph;
  $('orph-s').hidden = !(orph && orph.count);
  if (orph && orph.count) $('orph').innerHTML = '<p class="mut">' + num(orph.count) + ' block(s) known to this node: ' + esc(orph.reason) + '.</p><table><tr><th>Height</th><th>When</th><th>Hash</th></tr>' + orph.blocks.map(b => '<tr><td class="num">#' + num(b.orphan_height) + '</td><td>' + esc(ago(b.timestamp_ms)) + '</td><td class="k">' + esc(short(b.orphan_hash, 16, 4)) + '</td></tr>').join('') + '</table>';
  const deps = Object.values(s.deployments || {}).map(d => '<tr><th>' + esc(d.name) + '</th><td>' + esc(d.status) + ' <span class="mut">(since height ' + num(d.since_height) + ')</span>' + (DEP_INFO[d.name] ? '<br><span class="mut">' + esc(DEP_INFO[d.name]) + '</span>' : '') + '</td></tr>').join('');
  const gh = s.genesis_hash || '', ghOk = cfg && gh === cfg.mainnet.mainnet_genesis_hash;
  const row = (k, v) => '<tr><th>' + k + '</th><td>' + v + '</td></tr>';
  const sb = sup && sup.breakdown ? sup.breakdown.map(([k, v]) => row(esc(k.replace(/_/g, ' ')), esc(veyFmt(v)))).join('') : '';
  const l2c = X.rol.reduce((a, r) => a + (r.commits || 0), 0);
  const open = [...document.querySelectorAll('#adv details')].map(d => d.open);
  $('adv').innerHTML =
    '<details><summary>Consensus &amp; mining</summary><table>' + row('Consensus', esc(String(s.consensus || '').toUpperCase()) + ' &middot; <span class="k">' + esc((s.algorithms || ['qv-ram-v1']).join(', ')) + '</span>') + row('Mining algorithm', esc(s.pow || '')) + row('Difficulty', 'CPU ' + num((s.difficulty || {}).cpu) + ' &middot; GPU ' + num((s.difficulty || {}).gpu)) + row('Hashrate', 'CPU ' + rate(hr) + ' &middot; GPU ' + rate((s.network_hashrate || {}).gpu)) + row('Block time', tgt + ' s goal' + (avg ? ', ' + avg.toFixed(1) + ' s over the last ' + X.blocks.length + ' blocks' : '')) + row('Reorgs seen', num(s.reorgs) + ' (max depth ' + num(s.max_reorg_seen) + ')') + row('Next block reward', esc(veyFmt(s.next_subsidy))) + '</table></details>' +
    '<details><summary>Post-quantum stack</summary><table>' + row('Signatures', 'ML-DSA-65') + row('Note encryption', 'ML-KEM-768') + row('Hashing', 'BLAKE3') + row('Public transport', 'wss:// (classical TLS at the seed edge); pq:// exists for direct peer links') + '</table></details>' +
    '<details><summary>Proof system</summary><table>' + row('Proof system', '<span class="k">' + esc(s.proof_system) + '</span> <span class="pill warn">not zero-knowledge &middot; unaudited</span>') + row('What this means', 'Winterfell STARK v2 proof-of-execution is in consensus. It is not zero-knowledge and has not been externally audited. A v3-zk prover exists in code but is not in consensus.') + row('Shielded transactions', s.shielded_enabled ? 'enabled' : 'disabled') + row('Shielded pool', esc(veyFmt(s.shielded_pool)) + ' &middot; ' + num(s.notes) + ' notes &middot; ' + num(s.nullifiers) + ' nullifiers') + '</table></details>' +
    '<details><summary>Upgrades</summary><table>' + (deps || row('Deployments', 'none')) + '</table></details>' +
    '<details><summary>Genesis and node</summary><table>' + row('Genesis hash', (ghOk ? '<span class="pill live">matches pinned mainnet</span>' : '<span class="pill bad">mismatch</span>') + '<br><span class="k small">' + esc(gh) + '</span>') + row('Genesis time', esc(utc(s.genesis_time_ms))) + row('Chain id', esc(s.chain_id)) + row('Node version', esc(s.version) + ' &middot; ' + esc(s.node) + ' &middot; up ' + age(s.uptime_s)) + row('Tip hash', '<span class="k small">' + esc(s.tip) + '</span>') + '</table></details>' +
    '<details><summary>Mempool, Layer 2 &amp; modules</summary><table>' + row('Mempool', num(s.mempool) + ' tx (+ ' + num(s.mempool_future) + ' future)') + row('Rollups', num(X.rol.length) + ' &middot; ' + num(l2c) + ' L2 commits') + row('Tokens', num(X.tok.length)) + row('EVM / bridges', (s.evm_enabled ? 'EVM on' : 'EVM off') + ' &middot; ' + (s.bridges_enabled ? 'bridges flag on, ' + num(s.bridge_committees) + ' relayer committees (deposits and withdrawals are rejected until a committee exists)' : 'bridges off')) + '</table></details>' +
    '<details><summary>Supply</summary><table>' + row('Premine', num(premine) + ' VEY') + row('Supply check', sup ? (sup.invariant_ok ? 'OK' : 'MISMATCH') : 'n/a') + sb + '</table></details>' +
    '<details><summary>Network and endpoint</summary><table>' + row('Reading from', '<span class="k">' + esc(X.ep) + '</span>') + row('P2P', num(s.p2p_inbound) + ' inbound &middot; ' + num(s.p2p_outbound) + ' outbound &middot; ' + num(s.p2p_known) + ' known') + row('Node P2P address', '<span class="k small">' + esc(s.p2p || '') + '</span>') + '</table></details>';
  document.querySelectorAll('#adv details').forEach((d, i) => { d.open = open.length ? !!open[i] : i === 0; });
  $('tokens').innerHTML = X.tok.length ? '<table><tr><th>Symbol</th><th>Name</th><th>Supply</th></tr>' + X.tok.map(t => '<tr><td><b>' + esc(t.symbol) + '</b></td><td>' + esc(t.name) + '</td><td class="num">' + num(t.supply / 10 ** t.decimals) + '</td></tr>').join('') + '</table>' : '<p class="mut small">No tokens on mainnet yet.</p>';
  $('rollups').innerHTML = X.rol.length ? '<table><tr><th>Rollup</th><th>L2 height</th><th>Commits</th></tr>' + X.rol.map(r => '<tr><td>#' + esc(r.rollup) + '</td><td class="num">' + num(r.l2_height) + '</td><td class="num">' + num(r.commits) + '</td></tr>').join('') + '</table>' : '<p class="mut small">No L2 / L3 rollup has anchored a state root yet.</p>';
  $('viz-l').textContent = X.pc + ' peers · ' + rate(hr) + ' · mempool ' + s.mempool;
}
function feedViz() {
  if (!X.viz || !X.s) return; const s = X.s, pl = (X.peers && X.peers.peers) || [];
  X.viz.update({height: s.height, blocks: X.blocks, hashrate: (s.network_hashrate || {}).cpu || 0, mempool: s.mempool || 0, l2: X.rol.length, tokens: X.tok.length, wait: s.height === 0,
    peerTotal: X.pc, peers: pl.map(p => ({id: p.node_id || p.addr, name: p.name || p.addr, up: p.up, inbound: p.inbound, height: p.height, age: p.last_seen_ms})),
    seeds: X.seeds.map(q => ({name: q.name, up: q.up, height: q.height, active: q.url === X.ep}))});
}

// ---------- polling ----------
async function refresh() {
  if (X.busy) return; X.busy = true;
  try {
    await loadCfg();
    if (Date.now() - X.seedsAt > HEAVY_MS) { X.seedsAt = Date.now(); probeSeeds().then(() => X.s && renderStatus()).catch(() => {}); }
    const s = await veyApi('/api/status'); X.ep = VEY.endpoint;
    const tipChanged = s.tip !== X.tipSeen, due = Date.now() - X.heavyAt > HEAVY_MS;
    if (tipChanged || due || (!X.blocks.length && s.height > 0)) {
      const [bl, peers, tok, rol, sup, orph] = await Promise.all([veyApi('/api/blocks/latest?limit=30'), veyApi('/api/peers').catch(() => null), veyApi('/api/tokens').catch(() => []),
        veyApi('/api/rollups').catch(() => []), veyApi('/api/supply').catch(() => null), veyApi('/api/orphans?limit=10').catch(() => null)]);
      X.blocks = bl; X.peers = peers; X.tok = tok; X.rol = rol; X.sup = sup; X.orph = orph; X.heavyAt = Date.now();
    }
    X.newTip = tipChanged && X.tipSeen !== null; X.tipSeen = s.tip; X.s = s; X.pc = X.peers ? (X.peers.outbound || 0) + (X.peers.inbound || 0) : (s.peers || 0);
    X.lastOk = Date.now(); X.errCount = 0; X.lastErr = null; $('off').hidden = true;
    renderStatus(); renderKpis(); if (tipChanged || due) { renderBlocks(); renderNetwork(); } feedViz();
    loadTxs().catch(() => {});
    if (X.newTip) followView();
  } catch (e) {
    X.errCount++; X.lastErr = String(e.message || e).slice(0, 140); VEY.endpoint = null; X.ep = null; X.s = null; X.tipSeen = null;
    renderStatus(); renderKpis(); $('off').hidden = false; $('off').textContent = 'Not connected to a Veylon Mainnet node: ' + X.lastErr + '. This page only reads Mainnet and never falls back to testnet. You can choose a node under "Node connection" at the bottom.';
  } finally { X.busy = false; }
}

// ---------- search ----------
// vey1 address = "vey1" + hex(version 00 | owner tag 32 | account id 32 | encryption key 1184 | checksum 4)
const ADDRESS_RE = /^vey100[0-9a-f]{2504}$/;
const validName = s => /^[a-z0-9-]{3,32}$/.test(s) && !s.startsWith('-') && !s.endsWith('-') && s.slice(2, 4) !== '--';
function parseQuery(raw) {
  const q = String(raw || '').trim(); if (!q) return null;
  let m;
  if ((m = q.match(/^#?(\d{1,12})$/))) return {type: 'block', id: m[1]};
  if (/^(0x)?[0-9a-f]{64}$/i.test(q)) return {type: 'hash', id: q.replace(/^0x/i, '').toLowerCase()};
  if (/^veyt1[0-9a-f]+$/i.test(q)) return {type: 'testnet'};
  if (/^vey1@/i.test(q)) return {type: 'handle', id: q.toLowerCase()}; // a short name, not an address or an e-mail
  if (/^vey1/i.test(q)) { const a = q.toLowerCase(); return ADDRESS_RE.test(a) ? {type: 'account', id: a.slice(70, 134), address: a} : {type: 'badaddr'}; }
  const d = q.toLowerCase();
  if (/\.vey$/.test(d)) return {type: 'domain', id: d.slice(0, -4)};
  if (/^[0-9a-f]{16,63}$/.test(d)) return {type: 'partial'};
  if (/^[a-z0-9-]{3,32}$/.test(d)) return {type: 'domain', id: d};
  return {type: 'unknown'};
}
const notFound = e => /not found|unknown tx|not registered/i.test((e && e.message) || '');
const head = (title, extra) => '<div class="xd-head"><h2>' + title + '</h2>' + (extra || '') + '<button type="button" class="btn sec xclose" data-close>Close</button></div>';
const kv = rows => '<table class="xkv">' + rows.filter(Boolean).map(([k, v]) => '<tr><th>' + esc(k) + '</th><td>' + v + '</td></tr>').join('') + '</table>';
const raw = d => '<details class="adv xraw"><summary class="small mut">Raw data (JSON)</summary><pre>' + esc(JSON.stringify(d, null, 1)) + '</pre></details>';
const msg = (title, text) => head(esc(title)) + '<p class="notice">' + text + '</p>';
const warnBox = w => w ? '<p class="notice err">' + esc(w) + '</p>' : '';
async function tipHeight() { if (X.s) return X.s.height; const s = await veyApi('/api/status'); return s.height; }
async function loadTokens() { if (!X.tok.length) X.tok = await veyApi('/api/tokens').catch(() => []); }

async function blockView(id) {
  const d = await veyApi('/api/block/' + id), tip = Math.max(d.height, await tipHeight()), conf = tip - d.height + 1;
  const nav = '<span class="xnav">' + (d.height > 1 ? link(String(d.height - 1), '← Previous') : '') + (d.height < tip ? link(String(d.height + 1), 'Next →') : '') + '</span>';
  const txs = d.txs || [];
  if (txs.some(t => t.kind === 'token_transfer')) await loadTokens();
  X.view = {kind: 'block', height: d.height};
  return head('Block <span class="num">#' + num(d.height) + '</span>', nav) + kv([
    ['Time', esc(utc(d.timestamp_ms)) + ' <span class="mut">(' + esc(ago(d.timestamp_ms)) + ')</span>'],
    ['Confirmations', '<span class="num" id="d-conf">' + num(conf) + '</span>'],
    ['Reward', '<span class="num">' + esc(amt(d.coinbase_total)) + '</span>'],
    ['Hash', '<span class="k">' + esc(d.hash) + '</span>' + copy(d.hash)],
    ['Previous block', d.height > 1 ? link(d.parent, short(d.parent, 16, 8)) : '<span class="k">' + esc(short(d.parent, 16, 8)) + '</span>'],
    ['Mined with', esc(d.algo)],
    ['Difficulty', '<span class="num">' + num(d.difficulty) + '</span>'],
    ['Size', '<span class="num">' + num(d.size_bytes) + ' bytes</span>']
  ]) + '<h3 class="xsub">' + num(txs.length) + ' transaction' + (txs.length === 1 ? '' : 's') + '</h3><div class="tscroll"><table><tr><th>Transaction</th><th>Type</th><th>Amount</th><th>Fee</th></tr>' +
    txs.map(t => '<tr><td>' + link(t.hash, short(t.hash)) + '</td><td>' + chip(t.kind) + '</td><td class="num">' + txAmount(t) + '</td><td class="num">' + (t.fee != null ? esc(amt(t.fee)) : '&ndash;') + '</td></tr>').join('') + '</table></div>' + raw(d);
}
async function txView(hash) {
  const d = await veyApi('/api/tx/' + hash), done = d.status === 'committed';
  const blk = done ? await veyApi('/api/block/' + d.height).catch(() => null) : null;
  if (d.kind === 'token_transfer') await loadTokens();
  const acc = a => link(a, short(a, 16, 8)) + copy(a);
  const from = d.from_account || d.from || d.account_id, to = d.to_account || (d.kind === 'token_transfer' ? d.to : null);
  X.view = {kind: 'tx', raw: hash, pending: !done, height: d.height};
  return head('Transaction', '<span class="pill ' + (done ? 'live' : 'warn') + '">' + (done ? 'confirmed' : 'pending') + '</span>') +
    (d.kind === 'shielded' ? '<p class="notice ok">Shielded transaction: amounts, sender and receiver are hidden by design.</p>' : '') + kv([
      ['Type', chip(d.kind)],
      ['Hash', '<span class="k">' + esc(d.hash) + '</span>' + copy(d.hash)],
      done ? ['Block', link(String(d.height), '#' + num(d.height))] : ['Block', '<span class="mut">waiting to be mined</span>'],
      done ? ['Confirmations', '<span class="num" id="d-conf">' + num(d.confirmations) + '</span>'] : null,
      blk ? ['Time', esc(utc(blk.timestamp_ms)) + ' <span class="mut">(' + esc(ago(blk.timestamp_ms)) + ')</span>'] : null,
      from ? ['From', acc(from)] : null,
      to ? ['To', acc(to)] : null,
      d.handle ? ['Short name', link(d.handle, d.handle)] : null,
      d.kind === 'shielded' ? null : ['Amount', '<span class="num">' + txAmount(d) + '</span>'],
      d.fee != null ? ['Fee', '<span class="num">' + esc(amt(d.fee)) + '</span>'] : null,
      d.domain ? ['Name', link(d.domain, d.domain) + ' for ' + num(d.terms) + ' term(s), ' + esc(amt(d.burned)) + ' burned'] : null,
      d.nonce != null && d.kind !== 'coinbase' ? ['Account sequence', '<span class="num">' + num(d.nonce) + '</span>'] : null,
      d.proof_system ? ['Proof', '<span class="k">' + esc(d.proof_system) + '</span> &middot; ' + num(d.proof_bytes) + ' bytes<br><span class="mut small">' + esc(d.proof_note || '') + '</span>'] : null,
      d.nullifiers ? ['Notes', num(d.nullifiers.length) + ' spent &middot; ' + num((d.commitments || []).length) + ' created'] : null,
      ['Size', '<span class="num">' + num(d.size_bytes) + ' bytes</span>']
    ]) + raw(d);
}
async function accountView(id, address) {
  const d = await veyApi('/api/account/' + id);
  const tokens = d.tokens || [], unb = d.unbonding || [], del = d.delegations || [];
  if (tokens.length) await loadTokens();
  X.view = {kind: 'account', raw: id, address};
  return head('Account', '<span class="pill ' + (d.exists || tokens.length ? 'live' : '') + '">' + (d.exists || tokens.length ? 'active' : 'no activity yet') + '</span>') + kv([
    d.handle ? ['Short name', link(d.handle, d.handle) + copy(d.handle)] : null,
    ['Account id', '<span class="k">' + esc(d.account_id) + '</span>' + copy(d.account_id)],
    address ? ['From address', '<span class="k">' + esc(short(address, 16, 8)) + '</span> <span class="mut small">(the address checksum is not checked here)</span>'] : null,
    ['Public balance', '<span class="num">' + esc(amt(d.available)) + '</span>'],
    d.withdrawable ? ['Withdrawable', '<span class="num">' + esc(amt(d.withdrawable)) + '</span>'] : null,
    d.vesting_total ? ['Vesting', '<span class="num">' + esc(amt(d.vesting_total)) + '</span> (' + esc(amt(d.vesting_unlocked)) + ' unlocked)'] : null,
    ['Public transactions sent', '<span class="num">' + num(d.nonce) + '</span>'],
    del.length ? ['Staked', del.map(([v, a]) => 'validator ' + num(v) + ': ' + esc(amt(a))).join('<br>')] : null,
    unb.length ? ['Unbonding', unb.map(([v, a]) => 'validator ' + num(v) + ': ' + esc(amt(a))).join('<br>')] : null,
    tokens.length ? ['Tokens', tokens.map(([tid, sym, bal]) => esc(tokenAmt(tid, bal, sym))).join('<br>')] : null
  ]) + '<p class="small mut">Shielded (private) balances are never shown. Nodes do not keep a per-account history yet.</p>' + raw(d);
}
async function domainView(label) {
  const full = label + '.vey';
  try {
    const d = await veyApi('/api/domain/' + encodeURIComponent(label));
    const left = d.expires_at_height - d.height, days = Math.max(0, Math.round(left * target() / 86400));
    X.view = {kind: 'domain'};
    return head('<span class="num">' + esc(full) + '</span>', '<span class="pill ' + (d.active ? 'live' : 'warn') + '">' + (d.active ? 'registered' : 'expired') + '</span>') + warnBox(d.phishing_warning) + kv([
      ['Owner account', link(d.owner, short(d.owner, 16, 8)) + copy(d.owner)],
      ['Registered in block', link(String(d.registered_height), '#' + num(d.registered_height))],
      ['Expires at block', '<span class="num">#' + num(d.expires_at_height) + '</span>' + (d.active ? ' <span class="mut">(in about ' + num(days) + ' days)</span>' : '')],
      ['Renewals', '<span class="num">' + num(d.renewals) + '</span>'],
      ['Total paid', esc(amt(d.total_paid)) + ' <span class="mut">(' + esc(amt(d.total_burned)) + ' burned)</span>']
    ]) + raw(d);
  } catch (e) {
    if (!notFound(e)) throw e;
    const p = await veyApi('/api/domain-price/' + encodeURIComponent(label));
    const days = Math.round(p.term_blocks * target() / 86400);
    X.view = {kind: 'domain'};
    return head('<span class="num">' + esc(full) + '</span>', '<span class="pill live">available</span>') + warnBox(p.phishing_warning) +
      '<p>Nobody has registered this name. Price: <b class="num">' + esc(amt(p.price)) + '</b> for one term of ' + num(p.term_blocks) + ' blocks (about ' + num(days) + ' days at ' + target() + ' s blocks); ' + esc(amt(p.burned)) + ' of it is burned.</p>' +
      '<p class="row"><a class="btn" href="wallet/#domains">Register in the wallet</a></p>';
  }
}
async function handleView(name) {
  X.view = {kind: 'handle'};
  try {
    const d = await veyApi('/api/handle/' + encodeURIComponent(name));
    return head('<span class="num">' + esc(d.name) + '</span>', '<span class="pill ' + (d.active ? 'live' : 'warn') + '">' + (d.active ? 'Veylon short name' : 'turned off') + '</span>') + kv([
      ['Safety code', '<span class="k">' + esc(d.fingerprint) + '</span>'],
      ['Owner account', link(d.owner, short(d.owner, 16, 8)) + copy(d.owner)],
      ['Registered in block', link(String(d.claimed_height), '#' + num(d.claimed_height))],
      d.updated_height !== d.claimed_height ? ['Last changed in block', link(String(d.updated_height), '#' + num(d.updated_height))] : null
    ]) + '<p class="small mut">This page shows what the node answers. A Veylon wallet checks the owner\u2019s signature itself before it pays.</p>' + raw(d);
  } catch (e) {
    if (!/no wallet|not found|404|check digit|typo|handle/i.test((e && e.message) || '')) throw e;
    return msg('No such short name', esc(e.message || 'Nobody has registered this name.') + ' Short names switch on at block 10,080.');
  }
}
async function buildView(p) {
  if (p.type === 'handle') return handleView(p.id);
  if (p.type === 'testnet') return msg('Testnet address', 'This address starts with <code>veyt1</code>, so it belongs to the test network. This explorer reads Veylon Mainnet only.');
  if (p.type === 'badaddr') return msg('Not a complete address', 'A mainnet address starts with <code>vey1</code> and is 2,510 characters long. Paste all of it, or use the 64-character account id.');
  if (p.type === 'partial') return msg('Only part of a hash', 'Paste the full 64-character hash. To look up a name, add <code>.vey</code> to it.');
  if (p.type === 'unknown') return msg('Search not understood', 'Try a block number (for example <code>1000</code>), a 64-character block or transaction hash, an account id, a <code>vey1</code> address or a name like <code>alice.vey</code>.');
  if (p.type === 'block') {
    try { return await blockView(p.id); } catch (e) {
      if (!notFound(e)) throw e;
      const tip = await tipHeight();
      return msg('Block #' + num(p.id) + ' not found', Number(p.id) > tip ? 'It has not been mined yet. The newest block is ' + link(String(tip), '#' + num(tip)) + '.' : 'This node does not have that block.');
    }
  }
  if (p.type === 'account') return accountView(p.id, p.address);
  if (p.type === 'domain') {
    if (!validName(p.id)) return msg('Not a valid .vey name', 'A name is 3 to 32 characters (a to z, 0 to 9 and hyphens) and does not start or end with a hyphen.');
    return domainView(p.id);
  }
  // a 64-character value: block, then transaction, then account
  try { return await blockView(p.id); } catch (e) { if (!notFound(e)) throw e; }
  try { return await txView(p.id); } catch (e) { if (!notFound(e)) throw e; }
  return '<p class="notice">No block or transaction has this hash (transaction search covers the last 5,000 blocks). Here it is as an account id:</p>' + await accountView(p.id);
}
async function go(text, opts = {}) {
  const {push = true, quiet = false} = opts;
  const p = parseQuery(text);
  if (!p) return closeDetail(push);
  const seq = ++X.seq, box = $('detail');
  if (push) history.pushState(null, '', '?q=' + encodeURIComponent(p.address ? p.id : String(text).trim()));
  if (!quiet) {
    X.view = null; $('detail-s').hidden = false; box.innerHTML = '<p class="mut">Searching&hellip;</p>';
    $('detail-s').scrollIntoView({behavior: VEY_RM ? 'auto' : 'smooth', block: 'start'});
  }
  let html;
  try { html = await buildView(p); }
  catch (e) { if (quiet) return; html = head('Could not search') + '<p class="notice err">' + esc(e.message || e) + '</p>'; }
  if (seq !== X.seq) return;
  box.innerHTML = html;
  if (!quiet) { box.classList.remove('fade'); void box.offsetWidth; box.classList.add('fade'); }
}
function closeDetail(push) {
  X.seq++; X.view = null; $('detail-s').hidden = true; $('detail').innerHTML = '';
  if (push && location.search) history.pushState(null, '', location.pathname);
  $('q').value = '';
}
// a new block: keep the open result current
function followView() {
  const v = X.view; if (!v || !X.s) return;
  if (v.kind === 'tx' && v.pending) go(v.raw, {push: false, quiet: true});
  else if (v.kind === 'account') go(v.address || v.raw, {push: false, quiet: true});
  else if ((v.kind === 'block' || v.kind === 'tx') && v.height && $('d-conf')) $('d-conf').textContent = num(Math.max(1, X.s.height - v.height + 1));
}

// ---------- wiring ----------
$('sf').addEventListener('submit', e => { e.preventDefault(); const q = $('q').value.trim(); $('q').blur(); if (q) go(q); });
document.addEventListener('click', e => {
  if (e.target.closest('[data-close]')) return closeDetail(true);
  const a = e.target.closest('a[data-q]');
  if (!a || e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault(); $('q').value = a.dataset.q; go(a.dataset.q);
});
addEventListener('popstate', () => { const q = new URLSearchParams(location.search).get('q') || ''; $('q').value = q; go(q, {push: false}); });
$('vz-reset').onclick = () => X.viz && X.viz.reset();
addEventListener('online', () => refresh()); addEventListener('offline', () => { X.s = null; renderStatus(); renderKpis(); });
try { X.viz = VeyViz.create($('viz'), $('vizwrap'), $('vz-tip'), {reducedMotion: VEY_RM}); window.__viz = X.viz; } catch (e) { console.error('3D scene failed: ' + e.message); $('viz-l').textContent = '3D view unavailable in this browser.'; }
renderStatus(); refresh(); setInterval(() => { if (!document.hidden) refresh(); }, POLL_MS);
setInterval(() => { if (!document.hidden && X.s) { tickAges(); renderStatus(); } }, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
probeNodes().catch(() => {}); setInterval(() => { if (!document.hidden) probeNodes().catch(() => {}); }, 60000);
const q0 = new URLSearchParams(location.search).get('q');
if (q0) { $('q').value = q0; go(q0, {push: false}); }
})();
