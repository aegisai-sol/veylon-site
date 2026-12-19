"use strict";

(function () {
  const MAINNET_STATUS_URL = "https://veylon.fthelper.app/api/status";
  const CHUNK_SIZE_BYTES = 256 * 1024;
  const ATOMS_PER_VEY = 1e8;

  const panels = {
    vault: document.getElementById("panel-vault"),
    capsules: document.getElementById("panel-capsules"),
    pool: document.getElementById("panel-pool"),
    onramp: document.getElementById("panel-onramp"),
  };

  let toastTimer = null;

  function showToast(message) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = message;
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 2600);
  }

  function switchTab(tabName) {
    if (!panels[tabName]) return;
    Object.keys(panels).forEach((key) => {
      const active = key === tabName;
      panels[key].hidden = !active;
      panels[key].classList.toggle("on", active);
    });

    document.querySelectorAll("[data-tab]").forEach((btn) => {
      const active = btn.getAttribute("data-tab") === tabName;
      btn.classList.toggle("on", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      switchTab(btn.getAttribute("data-tab"));
    });
  });

  document.querySelectorAll("[data-tab-link]").forEach((link) => {
    link.addEventListener("click", (ev) => {
      ev.preventDefault();
      switchTab(link.getAttribute("data-tab-link"));
    });
  });

  async function sha256Hex(bytes) {
    if (window.crypto && window.crypto.subtle) {
      const digest = await window.crypto.subtle.digest("SHA-256", bytes);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
    return "web-crypto-unavailable";
  }

  function drawPayloadMatrix(hexHash) {
    const canvas = document.getElementById("qr-canvas");
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext("2d");
    const size = canvas.width;
    const grid = 15;
    const pad = 10;
    const cell = (size - pad * 2) / grid;

    ctx.fillStyle = "#07040f";
    ctx.fillRect(0, 0, size, size);

    const bytes = [];
    for (let i = 0; i + 1 < hexHash.length; i += 2) {
      bytes.push(parseInt(hexHash.slice(i, i + 2), 16) || 0);
    }

    for (let y = 0; y < grid; y++) {
      for (let x = 0; x < grid; x++) {
        const isCorner =
          (x < 3 && y < 3) ||
          (x >= grid - 3 && y < 3) ||
          (x < 3 && y >= grid - 3);
        const idx = (y * grid + x) % Math.max(bytes.length, 1);
        const bit = (bytes[idx] >> ((x + y) % 8)) & 1;
        if (isCorner || bit === 1) {
          ctx.fillStyle = isCorner ? "#22D3EE" : "#C4B5FD";
          ctx.fillRect(
            Math.round(pad + x * cell),
            Math.round(pad + y * cell),
            Math.ceil(cell - 1),
            Math.ceil(cell - 1)
          );
        }
      }
    }
  }

  function buildCanonicalIntentObject() {
    const intentType = document.getElementById("v-type").value;
    const recipient = document.getElementById("v-recipient").value.trim() || "vey1qbeneficiary00000000000000000000001";
    const amountVey = Math.max(0, parseFloat(document.getElementById("v-amount").value) || 0);
    const delayDays = Math.max(1, parseInt(document.getElementById("v-delay").value, 10) || 1);
    const keyMode = document.getElementById("v-keymode").value;
    const memo = document.getElementById("v-memo").value.trim();

    return {
      schema: "veylon.quantum_vault.intent.v1",
      network: "veylon-mainnet",
      intent_type: intentType,
      signing_slot: keyMode,
      recipient_address: recipient,
      amount_vey: amountVey.toFixed(8),
      amount_atoms: String(Math.round(amountVey * ATOMS_PER_VEY)),
      delay_days: delayDays,
      delay_blocks_estimate: delayDays * 8640,
      memo: memo || null,
      status: "UNSIGNED_OFFLINE_INTENT",
    };
  }

  async function refreshVaultIntent() {
    const obj = buildCanonicalIntentObject();
    const json = JSON.stringify(obj, null, 2);
    const out = document.getElementById("vault-json");
    if (out) out.textContent = json;

    const encoded = new TextEncoder().encode(json);
    const digest = await sha256Hex(encoded);
    const digestEl = document.getElementById("qr-digest");
    if (digestEl) {
      digestEl.textContent = "SHA-256: " + digest.slice(0, 24) + "...";
    }
    drawPayloadMatrix(digest);
  }

  ["v-type", "v-recipient", "v-amount", "v-delay", "v-keymode", "v-memo"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener("input", refreshVaultIntent);
      el.addEventListener("change", refreshVaultIntent);
    }
  });

  const btnBuild = document.getElementById("btn-build-intent");
  if (btnBuild) btnBuild.addEventListener("click", refreshVaultIntent);

  const btnCopyIntent = document.getElementById("btn-copy-intent");
  if (btnCopyIntent) {
    btnCopyIntent.addEventListener("click", async () => {
      const text = document.getElementById("vault-json").textContent || "";
      if (navigator.clipboard && text) {
        await navigator.clipboard.writeText(text);
        showToast("Copied canonical intent JSON");
      }
    });
  }

  const btnDownloadIntent = document.getElementById("btn-download-intent");
  if (btnDownloadIntent) {
    btnDownloadIntent.addEventListener("click", () => {
      const text = document.getElementById("vault-json").textContent || "";
      const blob = new Blob([text], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "veylon-vault-intent.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("Downloaded veylon-vault-intent.json");
    });
  }

  // TAB 2: .vey Browser & Capsule Estimator
  function resolveVeyInput(rawInput) {
    const cleaned = (rawInput || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    let baseName = cleaned.replace(/\.vey\.fthelper\.app$/, "").replace(/\.vey$/, "");
    baseName = baseName.replace(/[^a-z0-9-]/g, "");
    if (!baseName) baseName = "welcome";

    const veyName = baseName + ".vey";
    const gatewayUrl = "https://" + baseName + ".vey.fthelper.app";

    document.getElementById("vey-resolved-name").textContent = veyName;
    document.getElementById("vey-resolved-gw").textContent = "Community Gateway URL: " + gatewayUrl;
    document.getElementById("vey-resolved-desc").textContent =
      "Resolved " + veyName + " in local preview mode. Native Veylon Browser & community gateways fetch the ~1 KB L1 Capsule root and verify every 256 KiB shard via BLAKE3.";
  }

  const veyForm = document.getElementById("vey-browser-form");
  if (veyForm) {
    veyForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      resolveVeyInput(document.getElementById("vey-url").value);
    });
  }

  document.querySelectorAll("[data-vey-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const preset = btn.getAttribute("data-vey-preset");
      document.getElementById("vey-url").value = preset;
      resolveVeyInput(preset);
    });
  });

  function formatBytes(bytes) {
    if (bytes >= 1024 * 1024 * 1024) return (bytes / (1024 * 1024 * 1024)).toFixed(2) + " GiB";
    if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + " MiB";
    if (bytes >= 1024) return (bytes / 1024).toFixed(2) + " KiB";
    return bytes + " B";
  }

  function renderCapsuleManifest(fileName, byteSize, sha256) {
    const chunkCount = Math.max(1, Math.ceil(byteSize / CHUNK_SIZE_BYTES));
    const dataShards = 12;
    const totalShards = 20;
    const parityOverheadPct = Math.round(((totalShards - dataShards) / dataShards) * 100);

    const manifest = {
      schema: "veylon.capsule.manifest.v1",
      file_name: fileName,
      content_bytes: byteSize,
      sha256_local_preview: sha256,
      chunk_size_bytes: CHUNK_SIZE_BYTES,
      chunk_count: chunkCount,
      holographic_coding: {
        scheme: "Reed-Solomon GF(2^8)",
        data_shards_n: dataShards,
        total_shards_k: totalShards,
        redundancy_overhead_pct: parityOverheadPct,
      },
      encryption: "ML-KEM-768 + ChaCha20-Poly1305 (optional private capsule)",
      l1_anchor_footprint_bytes: 1024,
      mode: "LOCAL_WEB_CRYPTO_PREVIEW_NO_UPLOAD",
    };

    const json = JSON.stringify(manifest, null, 2);
    document.getElementById("cap-orig").textContent = formatBytes(byteSize);
    document.getElementById("cap-l1").textContent = formatBytes(new TextEncoder().encode(json).length);
    document.getElementById("cap-chunks").textContent = chunkCount.toLocaleString("en-US");
    document.getElementById("cap-shards").textContent = dataShards + "-of-" + totalShards;
    document.getElementById("cap-manifest").textContent = json;
  }

  async function inspectFile(file) {
    if (!file) return;
    const sliceLimit = Math.min(file.size, 16 * 1024 * 1024);
    const buf = await file.slice(0, sliceLimit).arrayBuffer();
    const digest = await sha256Hex(new Uint8Array(buf));
    const label = file.size > sliceLimit ? digest + " (first 16 MiB preview)" : digest;
    renderCapsuleManifest(file.name, file.size, label);
    showToast("Computed local Capsule manifest for " + file.name);
  }

  const dropzone = document.getElementById("dropzone");
  const fileInput = document.getElementById("capsule-file");
  if (dropzone && fileInput) {
    dropzone.addEventListener("click", () => fileInput.click());
    dropzone.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        fileInput.click();
      }
    });
    dropzone.addEventListener("dragover", (ev) => {
      ev.preventDefault();
      dropzone.classList.add("drag");
    });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("drag"));
    dropzone.addEventListener("drop", (ev) => {
      ev.preventDefault();
      dropzone.classList.remove("drag");
      if (ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0]) {
        inspectFile(ev.dataTransfer.files[0]);
      }
    });
    fileInput.addEventListener("change", () => {
      if (fileInput.files && fileInput.files[0]) {
        inspectFile(fileInput.files[0]);
      }
    });
  }

  const btnSampleCap = document.getElementById("btn-sample-capsule");
  if (btnSampleCap) {
    btnSampleCap.addEventListener("click", async () => {
      const sampleBytes = new TextEncoder().encode("veylon-capsule-1gib-sample-manifest-v1");
      const digest = await sha256Hex(sampleBytes);
      renderCapsuleManifest("documentary-4k-sample.mp4", 1024 * 1024 * 1024, digest + " (sample)");
      showToast("Loaded 1 GiB Capsule math sample");
    });
  }

  // TAB 3: Live Read-Only Mainnet Status & Miner Command
  function updateMinerCommand() {
    const addr = (document.getElementById("worker-addr").value || "").trim() || "vey1qminer000000000000000000000000000001";
    const cmd = "veylon-miner --pool stratum+tcp://pool.veylon.network:3333 --address " + addr + " --threads auto --fee-bps 0";
    document.getElementById("miner-cmd").textContent = cmd;
  }

  const workerAddrEl = document.getElementById("worker-addr");
  if (workerAddrEl) workerAddrEl.addEventListener("input", updateMinerCommand);

  const btnCopyMiner = document.getElementById("btn-copy-miner");
  if (btnCopyMiner) {
    btnCopyMiner.addEventListener("click", async () => {
      const text = document.getElementById("miner-cmd").textContent || "";
      if (navigator.clipboard && text) {
        await navigator.clipboard.writeText(text);
        showToast("Copied miner CLI command");
      }
    });
  }

  async function fetchMainnetStatus() {
    const dot = document.getElementById("sb-dot");
    const sbState = document.getElementById("sb-state");
    const msg = document.getElementById("mainnet-status-msg");

    try {
      const resp = await fetch(MAINNET_STATUS_URL, { cache: "no-store" });
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      const data = await resp.json();

      const height = typeof data.height === "number" ? data.height.toLocaleString("en-US") : "--";
      const diffCpu = data.difficulty && typeof data.difficulty.cpu === "number" ? data.difficulty.cpu.toLocaleString("en-US") : "--";
      const hashCpu = data.network_hashrate && typeof data.network_hashrate.cpu === "number" ? data.network_hashrate.cpu.toFixed(2) + " H/s" : "--";
      const peers = typeof data.peers === "number" ? String(data.peers) : "--";
      const minedVey = typeof data.mined_total === "number" ? (data.mined_total / ATOMS_PER_VEY).toLocaleString("en-US", { maximumFractionDigits: 2 }) : "--";
      const ver = data.version ? "v" + data.version : "--";
      const netName = data.chain_id || data.network || "veylon-mainnet";

      document.getElementById("sb-net").textContent = netName;
      document.getElementById("sb-height").textContent = height;
      document.getElementById("m-height").textContent = height;
      document.getElementById("m-diff").textContent = diffCpu;
      document.getElementById("m-hash").textContent = hashCpu;
      document.getElementById("m-peers").textContent = peers;
      document.getElementById("m-mined").textContent = minedVey;
      document.getElementById("m-ver").textContent = ver;

      dot.className = "dot ok";
      sbState.textContent = "Live Read-Only";
      msg.textContent = "Connected read-only to " + MAINNET_STATUS_URL + " (" + netName + ", " + ver + ").";
    } catch (_err) {
      dot.className = "dot warn";
      sbState.textContent = "Offline Fallback";
      msg.textContent = "Live mainnet endpoint unreachable from this environment — displaying graceful offline fallback.";
    }
  }

  const btnRefresh = document.getElementById("btn-refresh-status");
  if (btnRefresh) btnRefresh.addEventListener("click", fetchMainnetStatus);

  // TAB 4: On-Ramp Preview Calculator
  function updateOnRampSummary() {
    const usd = Math.max(10, parseFloat(document.getElementById("onramp-usd").value) || 100);
    const rail = document.getElementById("onramp-rail").value;
    document.getElementById("onramp-summary").textContent =
      "PREVIEW: $" + usd.toFixed(2) + " USD via " + rail + " -> USDC -> wVEY Bridge -> Native L1 VEY (activates after bridge & licensed partner launch).";
  }

  ["onramp-usd", "onramp-rail"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener("input", updateOnRampSummary);
      el.addEventListener("change", updateOnRampSummary);
    }
  });

  // Initial render
  refreshVaultIntent();
  resolveVeyInput("welcome.vey");
  renderCapsuleManifest("sample-archive.tar.zst", 1024 * 1024 * 1024, "preview-ready-select-a-local-file");
  updateMinerCommand();
  updateOnRampSummary();
  fetchMainnetStatus();
})();
