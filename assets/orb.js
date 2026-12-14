// The home page core: a tesseract (4D cube) turning inside a living orb.
// Inner cube = Layer 1 (live). Outer cube = Layer 2 (in design, so drawn dashed). Edges between them = proofs and settlement.
// Fragments drift in the shell, bright ones are peers of the node, a ring marks each new block, spokes lead to the page's links.
// No libraries. At most 30 frames a second (24 on phones), paused when hidden or off screen, one still frame for reduced motion.
'use strict';
const VeyOrb = {
  create(canvas, links) {
    const x = canvas.getContext('2d');
    if (!x) return {setPeers() {}, pulse() {}};
    const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const small = innerWidth < 640, N = small ? 80 : 140, gap = small ? 41 : 33;  // phones: about 24 frames a second
    const V = Array.from({length: 16}, (_, i) => [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1, i & 8 ? 1 : -1]);
    const E = [];  // 32 edges: two vertices that differ in exactly one coordinate
    for (let i = 0; i < 16; i++) for (const b of [1, 2, 4, 8]) if (!(i & b)) E.push([i, i | b, b === 8 ? 'proof' : (i & 8 ? 'l2' : 'l1')]);
    const carriers = E.map((e, k) => k).filter(k => E[k][2] !== 'l2');  // traffic runs on the live cube and the proof edges
    const packets = Array.from({length: 6}, (_, i) => ({e: carriers[(i * 7) % carriers.length], t: i / 6}));
    const F = Array.from({length: N}, (_, i) => {  // fragments: spread evenly, at slightly different depths
      const y = 1 - (i + .5) * 2 / N, r = Math.sqrt(1 - y * y), a = i * Math.PI * (3 - Math.sqrt(5)), d = .86 + ((i * 29) % 17) / 100;
      return [Math.cos(a) * r * d, y * d, Math.sin(a) * r * d];
    });
    let W = 0, peers = [], pulses = [], time = 9000, last = 0, visible = true, raf = 0;
    const size = () => {
      const d = Math.min(2, devicePixelRatio || 1);
      W = canvas.clientWidth; canvas.width = canvas.height = Math.round(W * d); x.setTransform(d, 0, 0, d, 0, 0); draw();
    };
    const spokes = () => (links || []).map(a => ({px: parseFloat(a.style.left) / 100 * W, py: parseFloat(a.style.top) / 100 * W, s: a.dataset.s}));
    const tone = {live: '34,211,238', early: '251,191,36', design: '124,118,160'};
    function draw(now = 0) {
      const c = W / 2, R = W * .3, yaw = .62 + time * .00011, ct = Math.cos(-.38), st = Math.sin(-.38);
      const cr = Math.cos(yaw), sr = Math.sin(yaw), fold = .2 * Math.sin(time / 7000), cf = Math.cos(fold), sf = Math.sin(fold);
      const turn = (px, py, pz) => {  // yaw, then a fixed tilt, then a light perspective
        const xx = px * cr + pz * sr, zz = -px * sr + pz * cr, yy = py * ct - zz * st, z = py * st + zz * ct, k = 4 / (4 - z);
        return [xx * k, yy * k, z];
      };
      const T = V.map(([px, py, pz, pw]) => {  // a small swing through the 4th axis, then 4D to 3D: nearer in w looks bigger
        const x4 = px * cf - pw * sf, w = px * sf + pw * cf, k = 3 / (3 - w), s = W * .1;
        const [a, b, z] = turn(x4 * k, py * k, pz * k);
        return [c + a * s, c + b * s, z / 2.6];
      });
      x.clearRect(0, 0, W, W);
      // the orb: glow, glass rim, two holographic rings
      const g = x.createRadialGradient(c, c, 0, c, c, R * 1.45);
      g.addColorStop(0, 'rgba(124,58,237,.34)'); g.addColorStop(.62, 'rgba(124,58,237,.09)'); g.addColorStop(.72, 'rgba(34,211,238,.10)'); g.addColorStop(1, 'rgba(124,58,237,0)');
      x.fillStyle = g; x.fillRect(0, 0, W, W);
      x.strokeStyle = 'rgba(139,92,246,.42)'; x.lineWidth = 1; x.beginPath(); x.arc(c, c, R * 1.04, 0, 7); x.stroke();
      // spokes to the node links
      for (const s of spokes()) {
        const rgb = tone[s.s] || tone.live, dx = s.px - c, dy = s.py - c, len = Math.hypot(dx, dy), from = R * 1.08;
        x.strokeStyle = `rgba(${rgb},${s.s === 'design' ? .22 : .3})`; x.lineWidth = 1;
        x.setLineDash(s.s === 'design' ? [3, 5] : []);
        x.beginPath(); x.moveTo(c + dx / len * from, c + dy / len * from); x.lineTo(s.px, s.py); x.stroke();
        if (s.s !== 'design' && !still) {
          const t = ((now / 2600) + (s.px + s.py) / W) % 1, d = from + (len - from) * t;
          x.fillStyle = `rgba(${rgb},${.9 * Math.sin(Math.PI * t)})`; x.beginPath(); x.arc(c + dx / len * d, c + dy / len * d, 1.8, 0, 7); x.fill();
        }
      }
      x.setLineDash([]);
      for (const [rx, ry, tilt, a] of [[1.18, .4, -.32, .36], [1.12, .3, .55, .22]]) {
        x.save(); x.translate(c, c); x.rotate(tilt + (still ? 0 : Math.sin(time / 5200) * .05));
        x.strokeStyle = `rgba(34,211,238,${a})`; x.beginPath(); x.ellipse(0, 0, R * rx, R * ry, 0, 0, 7); x.stroke(); x.restore();
      }
      // fragments drift slowly the other way
      const Q = F.map(([px, py, pz], i) => { const [a, b, z] = turn(px, py, pz); return [c + a * R * .9, c + b * R * .9, z, i]; });
      for (const [px, py, z, i] of Q) {
        const d = (z + 1) / 2;
        x.fillStyle = i % 3 ? `rgba(196,181,253,${.14 + d * .42})` : `rgba(103,232,249,${.14 + d * .42})`;
        x.fillRect(px, py, 1 + d * 1.4, 1 + d * 1.4);
      }
      // the tesseract, lit up for a moment by each new block
      pulses = pulses.filter(p => now - p < 1800);
      const flash = pulses.length ? Math.max(0, 1 - (now - pulses[pulses.length - 1]) / 900) : 0;
      for (const [i, j, kind] of E) {
        const a = T[i], b = T[j], depth = Math.max(0, Math.min(1, (a[2] + b[2] + 2) / 4));
        if (kind === 'l1') { x.strokeStyle = `rgba(103,232,249,${.42 + depth * .45 + flash * .2})`; x.lineWidth = 1.5 + flash; x.setLineDash([]); }
        else if (kind === 'l2') { x.strokeStyle = `rgba(167,139,250,${.24 + depth * .4})`; x.lineWidth = 1.1; x.setLineDash([5, 4]); }
        else { x.strokeStyle = `rgba(139,92,246,${.16 + depth * .34 + flash * .25})`; x.lineWidth = .9; x.setLineDash([]); }
        x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke();
      }
      x.setLineDash([]);
      V.forEach((v, i) => {
        const [px, py, z] = T[i], inner = v[3] < 0, d = Math.max(0, Math.min(1, (z + 1) / 2));
        x.fillStyle = inner ? `rgba(207,250,254,${.6 + d * .4})` : `rgba(196,181,253,${.35 + d * .45})`;
        x.beginPath(); x.arc(px, py, (inner ? 1.6 : 1.9) + d * 1.1, 0, 7); x.fill();
      });
      if (!still) for (const p of packets) {
        const a = T[E[p.e][0]], b = T[E[p.e][1]];
        x.fillStyle = 'rgba(245,243,255,.85)'; x.beginPath(); x.arc(a[0] + (b[0] - a[0]) * p.t, a[1] + (b[1] - a[1]) * p.t, 1.5, 0, 7); x.fill();
      }
      // peers of the node: bright fragments
      for (const i of peers) {
        const [px, py, z] = Q[i], d = (z + 1) / 2;
        x.fillStyle = `rgba(34,211,238,${.14 + d * .2})`; x.beginPath(); x.arc(px, py, 7, 0, 7); x.fill();
        x.fillStyle = `rgba(103,232,249,${.5 + d * .5})`; x.beginPath(); x.arc(px, py, 2.4, 0, 7); x.fill();
      }
      for (const p of pulses) {  // one ring per new block
        const t = Math.max(0, (now - p) / 1800);
        x.strokeStyle = `rgba(34,211,238,${.75 * (1 - t)})`; x.lineWidth = 2; x.beginPath(); x.arc(c, c, R * (.4 + t * 1.2), 0, 7); x.stroke();
      }
    }
    function frame(now) {
      raf = requestAnimationFrame(frame);
      if (now - last < gap) return;  // slow motion needs few frames, and fewer frames save battery
      const dt = Math.min(80, now - last); last = now;
      time += dt;
      for (const p of packets) { p.t += dt * .0009; if (p.t >= 1) { p.t = 0; p.e = carriers[Math.floor(Math.random() * carriers.length)]; } }
      draw(now);
    }
    const run = () => { cancelAnimationFrame(raf); if (!still && visible && !document.hidden) raf = requestAnimationFrame(frame); };
    size(); addEventListener('resize', size);
    document.addEventListener('visibilitychange', run);
    if ('IntersectionObserver' in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; run(); }).observe(canvas);
    run();
    return {
      setPeers(n) {
        const k = Math.max(0, Math.min(40, n | 0));
        peers = Array.from({length: k}, (_, i) => Math.floor((i + .5) * N / Math.max(1, k)) % N);
        if (still) draw();
      },
      pulse() { if (!still) pulses.push(performance.now()); }
    };
  }
};
