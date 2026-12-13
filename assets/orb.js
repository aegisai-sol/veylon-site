// The home page core: a rotating field of points and links (decoration), bright points = peers of the node,
// a ring on each new block, and spokes to the page's node links. No libraries. Pauses when hidden or off screen,
// and draws one still frame when the visitor prefers reduced motion.
'use strict';
const VeyOrb = {
  create(canvas, links) {
    const x = canvas.getContext('2d');
    if (!x) return {setPeers() {}, pulse() {}};
    const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const N = innerWidth < 640 ? 90 : 150;
    const P = [], E = [], seen = new Set();
    for (let i = 0; i < N; i++) {  // points spread evenly on a sphere (Fibonacci lattice)
      const y = 1 - (i + .5) * 2 / N, r = Math.sqrt(1 - y * y), a = i * Math.PI * (3 - Math.sqrt(5));
      P.push([Math.cos(a) * r, y, Math.sin(a) * r]);
    }
    P.forEach((p, i) => P.map((q, j) => [(p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2, j]).sort((a, b) => a[0] - b[0]).slice(1, 4)
      .forEach(([, j]) => { const k = i < j ? i + ':' + j : j + ':' + i; if (!seen.has(k)) { seen.add(k); E.push([i, j]); } }));
    const packets = Array.from({length: 7}, (_, i) => ({e: (i * 37) % E.length, t: i / 7}));
    let W = 0, peers = [], pulses = [], rot = 0.6, last = 0, visible = true, raf = 0;
    const size = () => {
      const d = Math.min(2, devicePixelRatio || 1);
      W = canvas.clientWidth; canvas.width = canvas.height = Math.round(W * d); x.setTransform(d, 0, 0, d, 0, 0); draw();
    };
    const spokes = () => (links || []).map(a => ({px: parseFloat(a.style.left) / 100 * W, py: parseFloat(a.style.top) / 100 * W, s: a.dataset.s}));
    const tone = {live: '34,211,238', early: '251,191,36', design: '124,118,160'};
    function draw(now = 0) {
      const c = W / 2, R = W * .25, tilt = -.38, cr = Math.cos(rot), sr = Math.sin(rot), ct = Math.cos(tilt), st = Math.sin(tilt);
      const Q = P.map(([px, py, pz]) => {
        const xx = px * cr + pz * sr, zz = -px * sr + pz * cr, yy = py * ct - zz * st, z = py * st + zz * ct, k = 2.6 / (2.6 - z);
        return [c + xx * R * k, c + yy * R * k, z];
      });
      x.clearRect(0, 0, W, W);
      // glow
      const g = x.createRadialGradient(c, c, 0, c, c, R * 1.7);
      g.addColorStop(0, 'rgba(124,58,237,.38)'); g.addColorStop(.55, 'rgba(124,58,237,.10)'); g.addColorStop(1, 'rgba(124,58,237,0)');
      x.fillStyle = g; x.fillRect(0, 0, W, W);
      // spokes to the node links
      for (const s of spokes()) {
        const rgb = tone[s.s] || tone.live, dx = s.px - c, dy = s.py - c, len = Math.hypot(dx, dy);
        x.strokeStyle = `rgba(${rgb},${s.s === 'design' ? .22 : .3})`; x.lineWidth = 1;
        x.setLineDash(s.s === 'design' ? [3, 5] : []);
        x.beginPath(); x.moveTo(c + dx / len * R * 1.12, c + dy / len * R * 1.12); x.lineTo(s.px, s.py); x.stroke();
        if (s.s !== 'design' && !still) {
          const t = ((now / 2600) + (s.px + s.py) / W) % 1, d = R * 1.12 + (len - R * 1.12) * t;
          x.fillStyle = `rgba(${rgb},${.9 * Math.sin(Math.PI * t)})`; x.beginPath(); x.arc(c + dx / len * d, c + dy / len * d, 1.8, 0, 7); x.fill();
        }
      }
      x.setLineDash([]);
      // holographic rings
      for (const [rx, ry, turn, a] of [[1.42, .46, -.32, .42], [1.28, .34, .55, .26]]) {
        x.save(); x.translate(c, c); x.rotate(turn + (still ? 0 : Math.sin(now / 5200) * .05));
        x.strokeStyle = `rgba(34,211,238,${a})`; x.lineWidth = 1; x.beginPath(); x.ellipse(0, 0, R * rx, R * ry, 0, 0, 7); x.stroke(); x.restore();
      }
      // links, then points
      x.lineWidth = .7;
      for (const [i, j] of E) {
        const a = Q[i], b = Q[j], depth = (a[2] + b[2] + 2) / 4;
        x.strokeStyle = `rgba(139,92,246,${.07 + depth * .34})`; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke();
      }
      Q.forEach(([px, py, z]) => { const d = (z + 1) / 2; x.fillStyle = `rgba(196,181,253,${.2 + d * .6})`; x.beginPath(); x.arc(px, py, .6 + d * 1.1, 0, 7); x.fill(); });
      // peers of the node: bright points
      for (const i of peers) {
        const [px, py, z] = Q[i], d = (z + 1) / 2;
        x.fillStyle = `rgba(34,211,238,${.14 + d * .2})`; x.beginPath(); x.arc(px, py, 7, 0, 7); x.fill();
        x.fillStyle = `rgba(103,232,249,${.45 + d * .55})`; x.beginPath(); x.arc(px, py, 2.4, 0, 7); x.fill();
      }
      if (!still) for (const p of packets) {
        const [i, j] = E[p.e], a = Q[i], b = Q[j];
        x.fillStyle = 'rgba(245,243,255,.75)'; x.beginPath(); x.arc(a[0] + (b[0] - a[0]) * p.t, a[1] + (b[1] - a[1]) * p.t, 1.4, 0, 7); x.fill();
      }
      // one ring per new block
      pulses = pulses.filter(p => now - p < 1800);
      for (const p of pulses) {
        const t = Math.max(0, (now - p) / 1800);
        x.strokeStyle = `rgba(34,211,238,${.75 * (1 - t)})`; x.lineWidth = 2; x.beginPath(); x.arc(c, c, R * (.45 + t * 1.35), 0, 7); x.stroke();
      }
    }
    function frame(now) {
      raf = requestAnimationFrame(frame);
      if (now - last < 33) return;  // about 30 frames a second is enough and saves battery
      const dt = Math.min(80, now - last); last = now;
      rot += dt * .00011;
      for (const p of packets) { p.t += dt * .0011; if (p.t >= 1) { p.t = 0; p.e = Math.floor(Math.random() * E.length); } }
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
