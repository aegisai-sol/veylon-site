/* Veylon Universal Live Protocol Transparency Strip (v3.0.3.3)
 * Strict CSP, zero inline handlers, 100% live node data (zero fabricated numbers).
 * Includes Eye-Friendly Testnet Mode theme sync + Testnet-only 1-click Free tVEY Faucet.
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

  function applyNetworkTheme(net) {
    const clean = net === "testnet" ? "testnet" : "mainnet";
    document.documentElement.setAttribute("data-network", clean);
    ensureTestnetRibbon();
  }

  function ensureTestnetRibbon() {
    if (document.getElementById("vey-testnet-ribbon")) return;
    const bar = document.createElement("div");
    bar.id = "vey-testnet-ribbon";
    bar.className = "vey-testnet-ribbon";
    bar.setAttribute("role", "status");
    bar.innerHTML =
      '<span class="vey-testnet-ribbon-dot"></span>' +
      '<span>TESTNET MODE · Free Test tVEY · No Real Value</span>' +
      '<button type="button" id="vey-ribbon-to-mainnet">Switch to Mainnet</button>';
    if (document.body) {
      document.body.insertBefore(bar, document.body.firstChild);
    }
    const btn = bar.querySelector("#vey-ribbon-to-mainnet");
    if (btn) {
      btn.addEventListener("click", () => {
        setSavedNet("mainnet");
        applyNetworkTheme("mainnet");
        window.dispatchEvent(new CustomEvent("veylon:network", { detail: { network: "mainnet" } }));
      });
    }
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

  async function claimTestnetFaucet(address) {
    const base = DEFAULT_ENDPOINTS.testnet[0];
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    const r = await fetch(base + "/api/testnet/faucet", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address: String(address || "").trim() }),
      signal: ctrl.signal,
      cache: "no-store"
    });
    clearTimeout(t);
    const j = await r.json().catch(() => ({ ok: false, error: "Invalid node response" }));
    return { status: r.status, body: j };
  }

  function injectStyles() {
    if (document.getElementById("vey-transparency-css")) return;
    const style = document.createElement("style");
    style.id = "vey-transparency-css";
    style.textContent = `
.vt-strip{margin:18px auto 22px;max-width:1180px;padding:16px 18px;border-radius:18px;background:linear-gradient(145deg,rgba(22,16,46,.86),rgba(11,14,30,.92));border:1px solid rgba(139,92,246,.28);box-shadow:0 12px 34px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.06);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);color:#eef2ff;font-family:Inter,system-ui,-apple-system,sans-serif;transition:border-color .22s ease,background .22s ease}
html[data-network="testnet"] .vt-strip{background:linear-gradient(145deg,rgba(24,22,14,.88),rgba(10,22,18,.94));border-color:rgba(245,158,11,.36)}
.vt-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.vt-title{display:flex;align-items:center;gap:10px;font-size:14px;font-weight:700;letter-spacing:.01em}
.vt-dot{width:9px;height:9px;border-radius:50%;background:#22d3ee;box-shadow:0 0 10px #22d3ee;display:inline-block}
html[data-network="testnet"] .vt-dot{background:#10b981;box-shadow:0 0 10px #10b981}
.vt-dot.warn{background:#f59e0b;box-shadow:0 0 10px #f59e0b}
.vt-badge{font-size:11px;font-weight:600;padding:3px 9px;border-radius:999px;background:rgba(34,211,238,.12);color:#67e8f9;border:1px solid rgba(34,211,238,.28)}
html[data-network="testnet"] .vt-badge{background:rgba(245,158,11,.15);color:#fde68a;border-color:rgba(245,158,11,.36)}
.vt-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.vt-seg{display:inline-flex;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);border-radius:999px;padding:2px}
.vt-seg button{border:0;background:transparent;color:#cbd5e1;font-size:12px;font-weight:600;padding:5px 12px;border-radius:999px;cursor:pointer;transition:all .16s ease}
.vt-seg button.active{background:linear-gradient(135deg,#7c3aed,#06b6d4);color:#fff;box-shadow:0 2px 10px rgba(124,58,237,.35)}
html[data-network="testnet"] .vt-seg button.active{background:linear-gradient(135deg,#d97706,#10b981);color:#fff;box-shadow:0 2px 10px rgba(217,119,6,.35)}
.vt-btn{border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:#e2e8f0;font-size:12px;font-weight:600;padding:5px 11px;border-radius:999px;cursor:pointer}
.vt-btn:hover{background:rgba(255,255,255,.11)}
.vt-faucet-btn{display:none;border:1px solid rgba(16,185,129,.45);background:linear-gradient(135deg,rgba(245,158,11,.22),rgba(16,185,129,.22));color:#fef3c7;font-size:12px;font-weight:700;padding:5px 12px;border-radius:999px;cursor:pointer}
.vt-faucet-btn.show{display:inline-flex;align-items:center;gap:6px}
.vt-faucet-btn:hover{filter:brightness(1.12)}
.vt-faucet-bar{display:none;margin:0 0 12px;padding:11px 13px;border-radius:13px;background:rgba(16,185,129,.08);border:1px solid rgba(245,158,11,.3);gap:8px;flex-wrap:wrap;align-items:center}
.vt-faucet-bar.open{display:flex}
.vt-faucet-bar input{flex:1 1 220px;min-width:180px;padding:7px 11px;border-radius:10px;border:1px solid rgba(245,158,11,.35);background:rgba(7,17,14,.85);color:#f4fdf9;font:12.5px ui-monospace,SFMono-Regular,Menlo,monospace}
.vt-faucet-msg{flex:1 0 100%;font-size:12px;color:#a7f3d0;margin-top:2px}
.vt-faucet-msg.err{color:#fca5a5}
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
html[data-network="testnet"] .vt-mono{color:#6ee7b7}
.vt-pool-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.vt-chip{font-size:11px;padding:3px 8px;border-radius:8px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.09);color:#cbd5e1}
`;
    document.head.appendChild(style);
  }

  function renderStrip(mount) {
    injectStyles();
    let activeNet = mount.dataset.net || getSavedNet();
    let techOpen = false;
    let faucetOpen = false;
    applyNetworkTheme(activeNet);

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
            <button type="button" class="vt-faucet-btn" data-vt="faucet-toggle">Get Free Test tVEY</button>
            <button type="button" class="vt-btn" data-vt="tech-toggle">Technical Details</button>
            <button type="button" class="vt-btn" data-vt="refresh">Refresh</button>
          </div>
        </div>
        <div class="vt-faucet-bar" data-vt="faucet-bar">
          <input type="text" data-vt="faucet-addr" placeholder="Enter your Testnet address (vey1...)" autocomplete="off" spellcheck="false">
          <button type="button" class="vt-btn" data-vt="faucet-claim">Claim 25 tVEY</button>
          <div class="vt-faucet-msg" data-vt="faucet-msg">Testnet-only faucet (25 tVEY per 10 min · strictly disabled on Mainnet · zero real value).</div>
        </div>
        <div class="vt-grid">
          <div class="vt-card">
            <div class="vt-label">Locked Genesis</div>
            <div class="vt-val" data-vt="height">--</div>
            <div class="vt-sub" data-vt="genesis">0 premine · 0 dev fee</div>
          </div>
          <div class="vt-card">
            <div class="vt-label">Mined Supply</div>
            <div class="vt-val" data-vt="supply">--</div>
            <div class="vt-sub" data-vt="peers">Fair PoW · 0% inflation</div>
          </div>
          <div class="vt-card">
            <div class="vt-label">Protocol Treasury</div>
            <div class="vt-val" data-vt="treasury">--</div>
            <div class="vt-sub">60% nodes · 40% treasury · 0% burn</div>
          </div>
          <div class="vt-card">
            <div class="vt-label">OmniPay Liquidity Pool</div>
            <div class="vt-val" data-vt="pool">--</div>
            <div class="vt-sub" data-vt="pool-sub">Live on-node asset reserves</div>
          </div>
          <div class="vt-card">
            <div class="vt-label">VeyOracle Price</div>
            <div class="vt-val" data-vt="oracle">--</div>
            <div class="vt-sub" data-vt="oracle-sub">Organic P2P VWAP / TWAP</div>
          </div>
        </div>
        <div class="vt-tech" data-vt="tech">
          <div class="vt-tech-grid">
            <div><div class="vt-label">Genesis Hash</div><div class="vt-mono" data-vt="genesis-full">--</div></div>
            <div><div class="vt-label">Public Treasury Address</div><div class="vt-mono" data-vt="treasury-addr">--</div></div>
            <div><div class="vt-label">Active Node &amp; Reward Mode</div><div class="vt-mono" data-vt="node-meta">--</div></div>
            <div><div class="vt-label">OmniPayPool Reserves</div><div class="vt-pool-chips" data-vt="pool-chips"></div></div>
          </div>
        </div>
      </section>
    `;

    const q = (k) => mount.querySelector('[data-vt="' + k + '"]');
    const netBtns = mount.querySelectorAll("[data-vt-net]");

    function syncNetButtons() {
      netBtns.forEach((b) => b.classList.toggle("active", b.dataset.vtNet === activeNet));
      const isTest = activeNet === "testnet";
      const fBtn = q("faucet-toggle");
      const fBar = q("faucet-bar");
      if (fBtn) fBtn.classList.toggle("show", isTest);
      if (!isTest) {
        faucetOpen = false;
        if (fBar) fBar.classList.remove("open");
      }
      applyNetworkTheme(activeNet);
    }

    async function load() {
      syncNetButtons();
      q("net-badge").textContent = activeNet === "testnet" ? "Testnet · Loading..." : "Mainnet · Loading...";
      try {
        const { data, base } = await fetchTransparency(activeNet);
        const sym = activeNet === "testnet" ? "tVEY" : "VEY";
        q("dot").classList.remove("warn");
        q("net-badge").textContent = (data.network || activeNet) + " · Live";
        q("height").textContent = "Block #" + fmtInt(data.height);
        q("genesis").textContent = "Genesis " + shortHash(data.genesis_hash) + " · 0 premine";
        q("supply").textContent = fmtNum(data.circulating_supply_vey, 2) + " " + sym;
        q("peers").textContent = fmtInt(data.active_peers) + " active peers · Holo " + (data.holography_enabled ? "ON" : "OFF");

        const tr = data.treasury || {};
        q("treasury").textContent = fmtNum(tr.balance_vey, 4) + " " + sym;

        const pool = data.liquidity_pool || {};
        const nonZero = Object.entries(pool).filter(([, v]) => typeof v === "number" && v > 0);
        q("pool").textContent = nonZero.length === 0 ? "0.00 (Open)" : nonZero.length + " Active Assets";
        q("pool-sub").textContent = nonZero.length === 0
          ? "Honest 0 until real deposits/trades"
          : nonZero.slice(0, 3).map(([k, v]) => k + ": " + fmtNum(v, 2)).join(" · ");

        const orc = data.oracle || {};
        if (orc.status === "live" && typeof orc.vwap_usd === "number") {
          q("oracle").textContent = "$" + fmtNum(orc.vwap_usd, 4);
          q("oracle-sub").textContent = fmtInt(orc.trades_24h) + " trades (24h) · Floor " + (typeof orc.pool_floor_usd === "number" ? "$" + fmtNum(orc.pool_floor_usd, 4) : "Open");
        } else {
          q("oracle").textContent = "Price Discovery Open";
          q("oracle-sub").textContent = "0 executed trades yet · organic P2P pricing";
        }

        q("genesis-full").textContent = data.genesis_hash || "--";
        q("treasury-addr").textContent = tr.address || "--";
        q("node-meta").textContent = base + " · v" + (data.node_version || "3.0.3.3") + " · " + (tr.reward_mode || "public_protocol_treasury");

        const chips = q("pool-chips");
        chips.innerHTML = "";
        Object.entries(pool).forEach(([k, v]) => {
          const el = document.createElement("span");
          el.className = "vt-chip";
          el.textContent = k + ": " + fmtNum(Number(v) || 0, 4);
          chips.appendChild(el);
        });
      } catch (err) {
        q("dot").classList.add("warn");
        q("net-badge").textContent = (activeNet === "testnet" ? "Testnet" : "Mainnet") + " · Offline";
        q("height").textContent = "Node unreachable";
        q("oracle").textContent = "--";
      }
    }

    netBtns.forEach((b) => {
      b.addEventListener("click", () => {
        activeNet = b.dataset.vtNet === "testnet" ? "testnet" : "mainnet";
        setSavedNet(activeNet);
        load();
        window.dispatchEvent(new CustomEvent("veylon:network", { detail: { network: activeNet } }));
      });
    });

    q("faucet-toggle").addEventListener("click", () => {
      if (activeNet !== "testnet") return;
      faucetOpen = !faucetOpen;
      q("faucet-bar").classList.toggle("open", faucetOpen);
      const inp = q("faucet-addr");
      if (faucetOpen && inp && !inp.value) {
        try {
          const saved = localStorage.getItem("veylon.last.addr") || "";
          if (saved.startsWith("vey1")) inp.value = saved;
        } catch (_) {}
      }
    });

    q("faucet-claim").addEventListener("click", async () => {
      const inp = q("faucet-addr");
      const msg = q("faucet-msg");
      const btn = q("faucet-claim");
      const addr = (inp ? inp.value : "").trim();
      if (!addr.startsWith("vey1") || addr.length < 8) {
        msg.className = "vt-faucet-msg err";
        msg.textContent = "Please enter a valid Veylon address starting with vey1...";
        return;
      }
      try { localStorage.setItem("veylon.last.addr", addr); } catch (_) {}
      btn.disabled = true;
      msg.className = "vt-faucet-msg";
      msg.textContent = "Requesting 25 free test tVEY from veylon-testnet-v3...";
      try {
        const res = await claimTestnetFaucet(addr);
        if (res.status === 200 && res.body && res.body.ok) {
          msg.className = "vt-faucet-msg";
          msg.textContent = "Granted " + res.body.amount_tvey + " tVEY to " + addr + " (Grant ID: " + res.body.grant_id + " · Total received: " + res.body.total_received_tvey + " tVEY).";
        } else {
          msg.className = "vt-faucet-msg err";
          msg.textContent = (res.body && res.body.error) || ("Faucet returned HTTP " + res.status);
        }
      } catch (e) {
        msg.className = "vt-faucet-msg err";
        msg.textContent = "Testnet faucet node unreachable: " + (e && e.message ? e.message : "network error");
      } finally {
        btn.disabled = false;
      }
    });

    q("tech-toggle").addEventListener("click", () => {
      techOpen = !techOpen;
      q("tech").classList.toggle("open", techOpen);
      q("tech-toggle").textContent = techOpen ? "Hide Details" : "Technical Details";
    });

    q("refresh").addEventListener("click", load);

    window.addEventListener("veylon:network", (ev) => {
      const next = ev && ev.detail && ev.detail.network;
      if ((next === "mainnet" || next === "testnet") && next !== activeNet) {
        activeNet = next;
        setSavedNet(activeNet);
        load();
      }
    });

    load();
  }

  function boot() {
    applyNetworkTheme(getSavedNet());
    document.querySelectorAll("#vey-transparency-mount, [data-vey-transparency]").forEach(renderStrip);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  window.VeylonTransparency = {
    getNetwork: getSavedNet,
    setNetwork: function (net) {
      const clean = net === "testnet" ? "testnet" : "mainnet";
      setSavedNet(clean);
      applyNetworkTheme(clean);
      window.dispatchEvent(new CustomEvent("veylon:network", { detail: { network: clean } }));
    }
  };
})();
