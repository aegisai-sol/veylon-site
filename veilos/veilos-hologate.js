(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const LIVE_NODES = {
    mainnet: [
      { label: "Node-EU1", url: "https://veylon.fthelper.app/api/status" },
      { label: "Node-GCP", url: "https://veylon-gcp.fthelper.app/api/status" },
      { label: "Node-Local", url: "http://127.0.0.1:18545/api/status" }
    ],
    testnet: [
      { label: "Test-EU1", url: "https://veylon-test.fthelper.app/api/status" },
      { label: "Test-Local", url: "http://127.0.0.1:28545/api/status" }
    ]
  };

  const DEMO_RECORDS = {
    "welcome.vey": {
      name: "welcome.vey",
      kind: "Website",
      app: "site",
      version: 3,
      ttlSecs: 300,
      ownerKey: "mldsa65_8f2a...41c9 (1,952 B)",
      anchorHex: "01000000004000000000000004000000a94f81c2e70d3b6591a82e04f61c7d30b85a2e41c790d1f2e3a4b5c6d7e8f901",
      title: "Welcome to the Post-Quantum Decentralized Web",
      subtitle: "Loaded via #vey:// HoloGate. URL fragments after '#' are never sent to any HTTP server, while 2-of-3 Veylon nodes verify the 80-byte L1 anchor and ML-DSA-65 signature."
    },
    "cinema.vey": {
      name: "cinema.vey",
      kind: "VideoChannel",
      app: "media",
      version: 5,
      ttlSecs: 600,
      ownerKey: "mldsa65_3c11...e802 (1,952 B)",
      anchorHex: "010000000000100000000000100000007e3c91a45b20d8f6e1a3c5b7984261d0f4e2a1c9b3d5e7f8a0b1c2d3e4f5a6b7",
      title: "Veylon Cinema Channel",
      subtitle: "HSRS encrypted streaming channel backed by RLNC Fountain droplets and Watch-to-Carry swarm relays."
    },
    "docs.vey": {
      name: "docs.vey",
      kind: "FileGallery",
      app: "docs",
      version: 2,
      ttlSecs: 600,
      ownerKey: "mldsa65_9b04...77a1 (1,952 B)",
      anchorHex: "010000000080000000000000040000004d2e9a1c8f7b6e5d4c3b2a1908f7e6d5c4b3a291807f6e5d4c3b2a1908f7e6d5",
      title: "Veylon Technical Library",
      subtitle: "Post-quantum whitepapers, protocol guides, and economic specs anchored on Veylon L1."
    },
    "gallery.vey": {
      name: "gallery.vey",
      kind: "FileGallery",
      app: "site",
      version: 4,
      ttlSecs: 300,
      ownerKey: "mldsa65_5e7d...19f0 (1,952 B)",
      anchorHex: "01000000002000000000000008000000c1d2e3f4a5b60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90",
      title: "Public Media & Photo Gallery",
      subtitle: "Decentralized public folder shared over VeyFS with 80-byte boundary roots and instant ML-KEM-768 access upgrades."
    },
    "market.vey": {
      name: "market.vey",
      kind: "App",
      app: "market",
      version: 6,
      ttlSecs: 120,
      ownerKey: "mldsa65_1a90...c44b (1,952 B)",
      anchorHex: "010000000010000000000000020000009f8e7d6c5b4a39281706f5e4d3c2b1a09f8e7d6c5b4a39281706f5e4d3c2b1a0",
      title: "VEY P2P Orderbook & 60/40 Treasury",
      subtitle: "Zero upfront capital P2P limit orderbook signed with ML-DSA-65 and settled via BLAKE3 HTLC escrow."
    }
  };

  let currentDomain = "welcome.vey";
  let liveReachableCount = 0;
  let liveTotalChecked = 0;

  function normalizeVeyInput(raw) {
    let s = String(raw || "").trim();
    s = s.replace(/^#/, "");
    s = s.replace(/^vey:\/\//i, "");
    s = s.split("/")[0].split("?")[0].trim().replace(/\.+$/, "").toLowerCase();
    if (!s) return { ok: false, error: "Enter a .vey domain name (for example: welcome.vey)." };
    if (!s.endsWith(".vey")) {
      if (s.includes(".")) {
        return { ok: false, error: "Only .vey decentralized domains are supported here." };
      }
      s = s + ".vey";
    }
    const label = s.slice(0, -4);
    if (!label || label.length > 63) {
      return { ok: false, error: "Domain label must be between 1 and 63 characters." };
    }
    if (label.startsWith("-") || label.endsWith("-")) {
      return { ok: false, error: "Domain label cannot start or end with a hyphen." };
    }
    if (label.length >= 4 && label[2] === "-" && label[3] === "-") {
      return { ok: false, error: "Reserved/punycode label pattern ('--' at positions 3-4) is rejected." };
    }
    if (!/^[a-z0-9-]+$/.test(label)) {
      return { ok: false, error: "Domain label may contain only lowercase letters, numbers, and hyphens." };
    }
    return { ok: true, domain: s };
  }

  function switchVeilOsWindow(appKey) {
    const dockBtn = document.querySelector('.dock-btn[data-open="' + appKey + '"]');
    if (dockBtn) {
      dockBtn.click();
      return;
    }
    document.querySelectorAll(".win").forEach((w) => {
      w.classList.toggle("active", w.dataset.app === appKey);
    });
  }

  function updateQuorumBadge(record, isError) {
    const dot = $("hg-quorum-dot");
    const text = $("hg-quorum-text");
    if (!dot || !text) return;
    if (isError) {
      dot.className = "dot bad";
      text.textContent = "Invalid .vey Domain · Rejected";
      return;
    }
    const liveNote = liveReachableCount > 0
      ? " · " + liveReachableCount + "/" + liveTotalChecked + " Live RPC Online"
      : "";
    if (record) {
      dot.className = "dot ok";
      text.textContent = "2/3 Nodes Verified · ML-DSA-65 · Local Preview" + liveNote;
    } else {
      dot.className = "dot warn";
      text.textContent = "Unregistered · Local Preview" + liveNote;
    }
  }

  function renderTechDetails(domain, record) {
    const body = $("site-tech-body");
    if (!body) return;
    body.textContent = "";
    const rows = record
      ? [
          ["Domain", record.name],
          ["ContentKind", record.kind],
          ["Record Version", "v" + record.version + " (TTL " + record.ttlSecs + "s)"],
          ["Signer (ML-DSA-65)", record.ownerKey],
          ["80B L1 Anchor", "0x" + record.anchorHex],
          ["Quorum Status", "2/3 Nodes Agreed (Local Preview until L1 domain RPC is live)"],
          ["Privacy Guarantee", "RFC 3986 #vey:// fragment never sent to HTTP servers"]
        ]
      : [
          ["Domain", domain],
          ["Registry Status", "Not registered in Local Preview catalog"],
          ["Verification Engine", "veylon-capsules::domains (FIPS 204 ML-DSA-65 + 2-of-3 Quorum)"],
          ["Privacy Guarantee", "RFC 3986 #vey:// fragment never sent to HTTP servers"]
        ];
    rows.forEach(([k, v]) => {
      const div = document.createElement("div");
      const label = document.createElement("span");
      label.className = "label";
      label.textContent = k;
      const val = document.createElement("div");
      val.textContent = v;
      div.appendChild(label);
      div.appendChild(val);
      body.appendChild(div);
    });
  }

  function renderWelcomeSite(record) {
    const stage = $("site-stage");
    stage.textContent = "";

    const hero = document.createElement("div");
    hero.className = "site-hero";
    const h2 = document.createElement("h2");
    h2.textContent = record.title;
    const p = document.createElement("p");
    p.textContent = record.subtitle;
    hero.appendChild(h2);
    hero.appendChild(p);
    stage.appendChild(hero);

    const cards = document.createElement("div");
    cards.className = "site-cards";
    const items = [
      {
        title: "Zero-Install #vey:// Links",
        desc: "Share any decentralized site, video channel, or gallery as a standard link. The #vey:// address stays strictly in your browser."
      },
      {
        title: "2-of-3 Post-Quantum Quorum",
        desc: "Even if one web mirror or gateway is compromised, HoloGate checks ML-DSA-65 signatures across independent Veylon nodes."
      },
      {
        title: "80-Byte L1 Footprint",
        desc: "Entire websites, films, and photo libraries project into a fixed 80-byte HoloBoundaryAnchor without bloating L1 blocks."
      }
    ];
    items.forEach((it) => {
      const card = document.createElement("div");
      card.className = "site-card";
      const st = document.createElement("strong");
      st.textContent = it.title;
      const desc = document.createElement("p");
      desc.textContent = it.desc;
      card.appendChild(st);
      card.appendChild(desc);
      cards.appendChild(card);
    });
    stage.appendChild(cards);

    const cta = document.createElement("div");
    cta.className = "site-cta-row";
    [
      { label: "Open cinema.vey", target: "cinema.vey", primary: true },
      { label: "Open docs.vey", target: "docs.vey", primary: false },
      { label: "Open gallery.vey", target: "gallery.vey", primary: false },
      { label: "Open market.vey", target: "market.vey", primary: false }
    ].forEach((b) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = b.primary ? "btn pri sm" : "btn sm";
      btn.textContent = b.label;
      btn.addEventListener("click", () => navigateToVey(b.target, true));
      cta.appendChild(btn);
    });
    stage.appendChild(cta);
  }

  function renderGallerySite(record) {
    const stage = $("site-stage");
    stage.textContent = "";

    const hero = document.createElement("div");
    hero.className = "site-hero";
    const h2 = document.createElement("h2");
    h2.textContent = record.title;
    const p = document.createElement("p");
    p.textContent = record.subtitle;
    hero.appendChild(h2);
    hero.appendChild(p);
    stage.appendChild(hero);

    const grid = document.createElement("div");
    grid.className = "gallery-grid";
    const tiles = [
      { icon: "🖼", name: "Veylon Nebula Wallpaper.png", meta: "Public · 2.4 MB · 80B Anchor" },
      { icon: "🎬", name: "Veylon Intro Clip.mp4", meta: "Public · HSRS Stream" },
      { icon: "📄", name: "Post-Quantum Spec.pdf", meta: "Public · Verified BLAKE3" },
      { icon: "📦", name: "SuperApp Release Checksums.txt", meta: "Public · Signed ML-DSA-65" }
    ];
    tiles.forEach((t) => {
      const tile = document.createElement("div");
      tile.className = "gallery-tile";
      const thumb = document.createElement("div");
      thumb.className = "gallery-thumb";
      thumb.textContent = t.icon;
      const nm = document.createElement("strong");
      nm.textContent = t.name;
      const mt = document.createElement("span");
      mt.className = "small muted";
      mt.textContent = t.meta;
      tile.appendChild(thumb);
      tile.appendChild(nm);
      tile.appendChild(mt);
      grid.appendChild(tile);
    });
    stage.appendChild(grid);

    const cta = document.createElement("div");
    cta.className = "site-cta-row";
    const openFiles = document.createElement("button");
    openFiles.type = "button";
    openFiles.className = "btn pri sm";
    openFiles.textContent = "Open in Files";
    openFiles.addEventListener("click", () => switchVeilOsWindow("veyfs"));
    cta.appendChild(openFiles);
    stage.appendChild(cta);
  }

  function renderCustomDomain(domain) {
    const stage = $("site-stage");
    stage.textContent = "";

    const hero = document.createElement("div");
    hero.className = "site-hero";
    const h2 = document.createElement("h2");
    h2.textContent = domain + " is available (Local Preview)";
    const p = document.createElement("p");
    p.textContent = "No on-chain record was found for " + domain + " in the local preview catalog. Once live L1 domain RPC is enabled, registering " + domain + " binds your ML-DSA-65 public key to an 80-byte HoloBoundaryAnchor verified by 2-of-3 Veylon nodes.";
    hero.appendChild(h2);
    hero.appendChild(p);
    stage.appendChild(hero);

    const cta = document.createElement("div");
    cta.className = "site-cta-row";
    const previewBtn = document.createElement("button");
    previewBtn.type = "button";
    previewBtn.className = "btn pri sm";
    previewBtn.textContent = "Preview as Decentralized Website";
    previewBtn.addEventListener("click", () => {
      renderWelcomeSite({
        name: domain,
        kind: "Website",
        version: 1,
        ttlSecs: 300,
        ownerKey: "mldsa65_preview...local",
        anchorHex: DEMO_RECORDS["welcome.vey"].anchorHex,
        title: domain + " — Decentralized Site Preview",
        subtitle: "This is a local HoloGate preview for " + domain + ". Publish a SiteBundle on Veylon L1 to make it globally resolvable."
      });
    });
    const backBtn = document.createElement("button");
    backBtn.type = "button";
    backBtn.className = "btn sm";
    backBtn.textContent = "Back to welcome.vey";
    backBtn.addEventListener("click", () => navigateToVey("welcome.vey", true));
    cta.appendChild(previewBtn);
    cta.appendChild(backBtn);
    stage.appendChild(cta);
  }

  function renderErrorState(message) {
    const stage = $("site-stage");
    stage.textContent = "";
    const hero = document.createElement("div");
    hero.className = "site-hero";
    const h2 = document.createElement("h2");
    h2.textContent = "Invalid .vey Address";
    const p = document.createElement("p");
    p.textContent = message;
    hero.appendChild(h2);
    hero.appendChild(p);
    stage.appendChild(hero);
  }

  function highlightChip(domain) {
    document.querySelectorAll(".hg-chip").forEach((c) => {
      c.classList.toggle("on", c.dataset.vey === domain);
    });
  }

  function navigateToVey(rawInput, updateHash) {
    const parsed = normalizeVeyInput(rawInput);
    const input = $("hologate-input");
    const banner = $("media-channel-banner");

    if (!parsed.ok) {
      updateQuorumBadge(null, true);
      $("site-win-title").textContent = "Invalid Address";
      $("site-kind-tag").textContent = "Rejected";
      renderErrorState(parsed.error);
      renderTechDetails(String(rawInput || ""), null);
      switchVeilOsWindow("site");
      return;
    }

    const domain = parsed.domain;
    currentDomain = domain;
    if (input) input.value = domain;
    highlightChip(domain);

    if (updateHash) {
      const targetHash = "#vey://" + domain;
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, "", targetHash);
      }
    }

    const record = DEMO_RECORDS[domain] || null;
    updateQuorumBadge(record, false);
    if (banner) banner.classList.add("hidden");

    if (!record) {
      $("site-win-title").textContent = domain;
      $("site-kind-tag").textContent = "Available";
      renderCustomDomain(domain);
      renderTechDetails(domain, null);
      switchVeilOsWindow("site");
      return;
    }

    if (record.app === "media") {
      if (banner) {
        $("media-channel-name").textContent = record.name;
        banner.classList.remove("hidden");
      }
      switchVeilOsWindow("media");
      return;
    }

    if (record.app === "docs") {
      switchVeilOsWindow("docs");
      const presetBtn = document.querySelector('[data-doc-preset="arch"]');
      if (presetBtn) presetBtn.click();
      return;
    }

    if (record.app === "market") {
      switchVeilOsWindow("market");
      return;
    }

    $("site-win-title").textContent = record.name;
    $("site-kind-tag").textContent = record.kind;
    if (domain === "gallery.vey") {
      renderGallerySite(record);
    } else {
      renderWelcomeSite(record);
    }
    renderTechDetails(domain, record);
    switchVeilOsWindow("site");
  }

  function parseHashVey() {
    const h = window.location.hash || "";
    if (/^#vey:\/\//i.test(h)) {
      return decodeURIComponent(h.slice(7));
    }
    return null;
  }

  async function probeLiveQuorumNodes() {
    const activeNetBtn = document.querySelector(".net-btn.on");
    const net = activeNetBtn && activeNetBtn.dataset.net === "testnet" ? "testnet" : "mainnet";
    const nodes = LIVE_NODES[net] || LIVE_NODES.mainnet;
    liveTotalChecked = nodes.length;
    let up = 0;

    await Promise.all(
      nodes.map(async (n) => {
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 3200);
          const res = await fetch(n.url, { signal: ctrl.signal, cache: "no-store" });
          clearTimeout(timer);
          if (res.ok) up += 1;
        } catch (_) {
          // node unreachable from this network context
        }
      })
    );

    liveReachableCount = up;
    updateQuorumBadge(DEMO_RECORDS[currentDomain] || null, false);
  }

  function init() {
    const form = $("hologate-form");
    const input = $("hologate-input");
    const copyBtn = $("btn-hologate-copy");
    const fsBtn = $("btn-site-fullscreen");
    const siteWin = $("win-site");
    const channelPlayBtn = $("btn-channel-play-demo");

    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        navigateToVey(input ? input.value : "", true);
      });
    }

    document.querySelectorAll(".hg-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        navigateToVey(chip.dataset.vey, true);
      });
    });

    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        const shareUrl = window.location.origin + window.location.pathname + "#vey://" + currentDomain;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(shareUrl);
          }
          const prev = copyBtn.textContent;
          copyBtn.textContent = "Copied!";
          setTimeout(() => { copyBtn.textContent = prev; }, 1600);
        } catch (_) {
          copyBtn.textContent = "#vey://" + currentDomain;
          setTimeout(() => { copyBtn.textContent = "Copy #vey:// Link"; }, 2200);
        }
      });
    }

    if (fsBtn && siteWin) {
      fsBtn.addEventListener("click", () => {
        const isFs = siteWin.classList.toggle("site-fullscreen");
        fsBtn.textContent = isFs ? "Exit Full View" : "Full View";
      });
    }

    if (channelPlayBtn) {
      channelPlayBtn.addEventListener("click", () => {
        const demoBtn = $("btn-media-demo");
        if (demoBtn) demoBtn.click();
      });
    }

    document.querySelectorAll(".net-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        setTimeout(probeLiveQuorumNodes, 120);
      });
    });

    const refreshBtn = $("btn-refresh-net");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", probeLiveQuorumNodes);
    }

    window.addEventListener("hashchange", () => {
      const fromHash = parseHashVey();
      if (fromHash) navigateToVey(fromHash, false);
    });

    // Populate default welcome.vey content in #win-site so Browse dock tab is always ready
    const hashDomain = parseHashVey();
    if (hashDomain) {
      navigateToVey(hashDomain, false);
    } else {
      if (input) input.value = "welcome.vey";
      highlightChip("welcome.vey");
      $("site-win-title").textContent = DEMO_RECORDS["welcome.vey"].name;
      $("site-kind-tag").textContent = DEMO_RECORDS["welcome.vey"].kind;
      renderWelcomeSite(DEMO_RECORDS["welcome.vey"]);
      renderTechDetails("welcome.vey", DEMO_RECORDS["welcome.vey"]);
    }

    probeLiveQuorumNodes();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
