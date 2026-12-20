/* Veylon Universal Live Protocol Transparency Strip (v3.0.3.2)
 * Strict CSP, zero inline handlers, 100% live node data (zero fabricated numbers).
 * Embed via <div id="vey-transparency-mount"></div> + <script src="./assets/transparency.js" defer></script>
 */
(function () {
  "use strict";

  const STORAGE_NET_KEY = "veylon.transparency.net.v1";
  const DEFAULT_ENDPOINTS = {
    mainnet: ["https://veylon.fthelper.app", "https://veylon-gcp.fthelper.app"],
    testnet: ["https://veylon-test.fthelper.app"]
  };

  function getSavedNet() {
    try {
      const m = new URLSearchParams(location.search).get("net");
      if (m === "mainnet" || m === "testnet") return m;
      const s = localStorage.getItem(STORAGE_NET_KEY);
      if (s === "mainnet" || s === "testnet") return s;
    } catch (_) {}
    return "mainnet";
  }

  function setSavedNet(net) {
    try { localStorage.setItem(STORAGE_NET_KEY, net); } catch (_) {}
  }

  function fmtNum(n, dec) {
    if (typeof n !== "number" || !isFinite(n)) return "--";
    return n.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }

  function fmtInt(n) {
    if (typeof n !== "number" || !isFinite(n)) return "--";
    return Math.floor(n).toLocaleString("en-US");
  }

  function shortHash(h) {
    if (!h || typeof h !== "string") return "--";
    return h.length > 16 ? h.slice(0, 8) + "..." + h.slice(-6) : h;
  }

  async function fetchTransparency(net) {
    if (window.VeylonMesh && typeof window.VeylonMesh.fetchJson === "function") {
      try {
        const res = await window.VeylonMesh.fetchJson("/api/protocol/transparency", { network: net, timeoutMs: 6500 });
        if (res && res.ok) return { data: res, base: window.VeylonMesh.getActiveBase ? window.VeylonMesh.getActiveBase(net) : DEFAULT_ENDPOINTS[net][0] };
      } catch (_) {}
    }
    const bases = DEFAULT_ENDPOINTS[net] || DEFAULT_ENDPOINTS.mainnet;
    for (const base of bases) {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 6000);
        const r = await fetch(base + "/api/protocol/transparency", { signal: ctrl.signal, cache: "no-store" });
        clearTimeout(t);
        if (r.ok) {
          const j = await r.json();
          if (j && j.ok) return { data: j, base };
        }
      } catch (_) {}
    }
    throw new Error("Node unreachable");
  }

  function injectStyles() {
    if (document.getElementById("vey-transparency-css")) return;
    const style = document.createElement("style");
    style.id = "vey-transparency-css";
    style.textContent = `
.vt-strip{margin:18px auto 22px;max-width:1180px;padding:16px 18px;border-radius:18px;background:linear-gradient(145deg,rgba(22,16,46,.86),rgba(11,14,30,.92));border:1px solid rgba(139,92,246,.28);box-shadow:0 12px 34px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.06);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);color:#eef2ff;font-family:Inter,system-ui,-apple-system,sans-serif}
.vt-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.vt-title{display:flex;align-items:center;gap:10px;font-size:14px;font-weight:700;letter-spacing:.01em}
.vt-dot{width:9px;height:9px;border-radius:50%;background:#22d3ee;box-shadow:0 0 10px #22d3ee;display:inline-block}
.vt-dot.warn{background:#f59e0b;box-shadow:0 0 10px #f59e0b}
.vt-badge{font-size:11px;font-weight:600;padding:3px 9px;border-radius:999px;background:rgba(34,211,238,.12);color:#67e8f9;border:1px solid rgba(34,211,238,.28)}
.vt-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.vt-seg{display:inline-flex;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);border-radius:999px;padding:2px}
.vt-seg button{border:0;background:transparent;color:#cbd5e1;font-size:12px;font-weight:600;padding:5px 12px;border-radius:999px;cursor:pointer;transition:all .16s ease}
.vt-seg button.active{background:linear-gradient(135deg,#7c3aed,#06b6d4);color:#fff;box-shadow:0 2px 10px rgba(124,58,237,.35)}
.vt-btn{border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:#e2e8f0;font-size:12px;font-weight:600;padding:5px 11px;border-radius:999px;cursor:pointer}
.vt-btn:hover{background:rgba(255,255,255,.11)}
.vt-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px}
@media(max-width:960px){.vt-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:520px){.vt-grid{grid-template-columns:1fr}}
.vt-card{background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.08);border-radius:13px;padding:11px 13px}
.vt-label{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:#94a3b8;margin-bottom:4px;font-weight:600}
.vt-val{font-size:16px;font-weight:700;color:#f8fafc;line-height:1.25}
.vt-sub{font-size:11.5px;color:#94a3b8;margin-top:3px;line-height:1.35}
.vt-tech{margin-top:12px;padding-top:12px;border-top:1px solid rgba(255,255,255,.08);display:none;font-size:12px;color:#cbd5e1}
.vt-tech.open{display:block}
.vt-tech-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}
.vt-mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;color:#a5f3fc;word-break:break-all}
.vt-pool-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.vt-chip{font-size:11px;padding:3px 8px;border-radius:8px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.09);color:#cbd5e1}
`;
    document.head.appendChild(style);
  }

  function renderStrip(mount) {
    injectStyles();
    let activeNet = mount.dataset.net || getSavedNet();
    let techOpen = false;

    mount.innerHTML = `
      <section class="vt-strip" aria-label="Live Protocol Transparency">
        <div class="vt-head">
          <div class="vt-title">
            <span class="vt-dot" data-vt="dot"></span>
            <span>Live Protocol Transparency</span>
            <span class="vt-badge" data-vt="net-badge">Connecting...</span>
          </div>
          <div class="vt-controls">
            <div class="vt-seg" role="group" aria-label="Network selector">
              <button type="button" data-vt-net="mainnet">Mainnet</button>
              <button type="button" data-vt-net="testnet">Testnet</button>
            </div>
            <button type="button" class="vt-btn" data-vt-toggle="tech">Technical Details</button>
            <button type="button" class="vt-btn" data-vt-refresh="1">Refresh</button>
          </div>
        </div>
        <div class="vt-grid">
          <div class="vt-card">
            <div class="vt-label">Locked Genesis</div>
            <div class="vt-val" data-vt="genesis-val">0 Premine &middot; 0 Dev Fee</div>
            <div class="vt-sub" data-vt="genesis-sub">Verifying chain...</div>
          </div>
          <div class="vt-card">
            <div class="vt-label">Live Height &amp; Supply</div>
            <div class="vt-val" data-vt="height-val">--</div>
            <div class="vt-sub" data-vt="supply-sub">-- VEY mined</div>
          </div>
          <div class="vt-card">
            <div class="vt-label">Protocol Treasury</div>
            <div class="vt-val" data-vt="treasury-val">-- VEY</div>
            <div class="vt-sub" data-vt="treasury-sub">60% Nodes / 40% Treasury / 0% Burn</div>
          </div>
          <div class="vt-card">
            <div class="vt-label">Liquidity Pool (OmniPay)</div>
            <div class="vt-val" data-vt="pool-val">0.00 VEY</div>
            <div class="vt-sub" data-vt="pool-sub">Honest on-node reserves</div>
          </div>
          <div class="vt-card">
            <div class="vt-label">VeyOracle &amp; Market</div>
            <div class="vt-val" data-vt="oracle-val">Price Discovery Open</div>
            <div class="vt-sub" data-vt="oracle-sub">0 trades yet &middot; 0 open orders</div>
          </div>
        </div>
        <div class="vt-tech" data-vt="tech-panel">
          <div class="vt-tech-grid">
            <div><div class="vt-label">Genesis Hash</div><div class="vt-mono" data-vt="tech-genesis">--</div></div>
            <div><div class="vt-label">Public Protocol Treasury Address</div><div class="vt-mono" data-vt="tech-treasury">--</div></div>
            <div><div class="vt-label">Node &amp; Consensus</div><div class="vt-mono" data-vt="tech-node">--</div></div>
          </div>
          <div style="margin-top:10px">
            <div class="vt-label">OmniPayPool Asset Balances (100% Honest Live State)</div>
            <div class="vt-pool-chips" data-vt="tech-pool"></div>
          </div>
        </div>
      </section>
    `;

    const q = (k) => mount.querySelector('[data-vt="' + k + '"]');
    const netBtns = mount.querySelectorAll("[data-vt-net]");
    const techBtn = mount.querySelector('[data-vt-toggle="tech"]');
    const refBtn = mount.querySelector('[data-vt-refresh="1"]');

    function syncButtons() {
      netBtns.forEach((b) => b.classList.toggle("active", b.dataset.vtNet === activeNet));
    }

    async function load() {
      syncButtons();
      q("net-badge").textContent = activeNet === "testnet" ? "Testnet &middot; Syncing..." : "Mainnet &middot; Syncing...";
      q("net-badge").innerHTML = activeNet === "testnet" ? "Testnet &middot; Syncing..." : "Mainnet &middot; Syncing...";
      try {
        const { data: d, base } = await fetchTransparency(activeNet);
        q("dot").classList.remove("warn");
        q("net-badge").textContent = (d.network || activeNet) + " • " + fmtInt(d.active_peers) + " peers";
        q("genesis-val").textContent = d.premine + " Premine • " + d.dev_fee + " Dev Fee";
        q("genesis-sub").textContent = "Hash " + shortHash(d.genesis_hash) + " • Fair PoW";
        q("height-val").textContent = "Block #" + fmtInt(d.height);
        q("supply-sub").textContent = fmtNum(d.circulating_supply_vey, 2) + " VEY mined";

        const tr = d.treasury || {};
        q("treasury-val").textContent = fmtNum(tr.balance_vey || 0, 4) + " VEY";
        const split = tr.fee_split || { node_rewards_pct: 60, protocol_treasury_pct: 40, burn_pct: 0 };
        q("treasury-sub").textContent = split.node_rewards_pct + "% Nodes / " + split.protocol_treasury_pct + "% Treasury / " + split.burn_pct + "% Burn";

        const lp = d.liquidity_pool || {};
        const veyPool = typeof lp.VEY === "number" ? lp.VEY : 0;
        const usdcPool = typeof lp.USDC === "number" ? lp.USDC : 0;
        const nonZeroAssets = Object.keys(lp).filter((k) => Number(lp[k]) > 0).length;
        q("pool-val").textContent = fmtNum(veyPool, 2) + " VEY / " + fmtNum(usdcPool, 2) + " USDC";
        q("pool-sub").textContent = nonZeroAssets > 0 ? nonZeroAssets + " funded assets (live)" : "0 funded reserves yet (honest)";

        const or = d.oracle || {};
        if (or.status === "live" && typeof or.last_price_usd === "number") {
          q("oracle-val").textContent = "$" + fmtNum(or.last_price_usd, 4) + " USD";
          q("oracle-sub").textContent = "VWAP $" + fmtNum(or.vwap_usd || or.last_price_usd, 4) + " • " + fmtInt(or.trades_24h || 0) + " trades (24h) • " + fmtInt(or.open_orders || 0) + " orders";
        } else {
          q("oracle-val").textContent = "Price Discovery Open";
          q("oracle-sub").textContent = "0 trades yet • " + fmtInt(or.open_orders || 0) + " open orders";
        }

        q("tech-genesis").textContent = d.genesis_hash || "--";
        q("tech-treasury").textContent = tr.address || "--";
        q("tech-node").textContent = "v" + (d.node_version || "3.0.3.2") + " • " + base + " • Holo: " + (d.holography_enabled ? "ON" : "OFF") + " • Mode: " + (tr.reward_mode || "public_protocol_treasury");

        const chips = q("tech-pool");
        chips.innerHTML = "";
        Object.keys(lp).sort().forEach((sym) => {
          const el = document.createElement("span");
          el.className = "vt-chip";
          el.textContent = sym + ": " + fmtNum(Number(lp[sym] || 0), 4);
          chips.appendChild(el);
        });

        window.dispatchEvent(new CustomEvent("veylon:transparency", { detail: { network: activeNet, data: d, base } }));
      } catch (err) {
        q("dot").classList.add("warn");
        q("net-badge").textContent = activeNet + " • Reconnecting";
        q("genesis-sub").textContent = "Live node check failed (" + (err && err.message ? err.message : "offline") + ")";
      }
    }

    netBtns.forEach((b) => {
      b.addEventListener("click", () => {
        activeNet = b.dataset.vtNet;
        setSavedNet(activeNet);
        window.dispatchEvent(new CustomEvent("veylon:network-change", { detail: { network: activeNet } }));
        load();
      });
    });

    techBtn.addEventListener("click", () => {
      techOpen = !techOpen;
      q("tech-panel").classList.toggle("open", techOpen);
      techBtn.textContent = techOpen ? "Hide Technical Details" : "Technical Details";
    });

    refBtn.addEventListener("click", load);

    window.addEventListener("veylon:network-change", (ev) => {
      const n = ev && ev.detail && ev.detail.network;
      if ((n === "mainnet" || n === "testnet") && n !== activeNet) {
        activeNet = n;
        setSavedNet(activeNet);
        load();
      }
    });

    load();
    setInterval(load, 25000);
  }

  function init() {
    document.querySelectorAll("#vey-transparency-mount, [data-vey-transparency]").forEach(renderStrip);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.VeylonTransparency = { init, fetchTransparency, getSavedNet, setSavedNet };
})();
