// The home page core: the Veylon orb artwork (a picture) with a light living layer drawn over it.
// Fragments circle inside the shell, the veil breathes, the corners twinkle, bright fragments are peers of the node,
// and each new block lights the lines and sends a ring outwards. Geometry is in the picture's own 1220 px square.
// No libraries. At most 30 frames a second (24 on phones), paused when hidden or off screen, still for reduced motion.
'use strict';
const VeyOrb = {
  create(canvas) {
    const x = canvas.getContext('2d');
    if (!x) return {setPeers() {}, pulse() {}};
    const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const small = innerWidth < 640, N = small ? 26 : 46, gap = small ? 41 : 33;  // phones: about 24 frames a second
    const P = d => window.Path2D ? new Path2D(d) : null;
    const lines = [  // traced over the artwork: the V, the veil and the petals
      P('M374 414L610 835L846 414'),
      P('M374 414C439 429 489 469 507 523C524 576 554 607 610 607C666 607 696 576 713 523C731 469 781 429 846 414'),
      P('M426 433C429 491 459 541 519 581C564 616 594 661 610 709C626 661 656 616 701 581C761 541 791 491 794 433'),
      P('M449 551C499 564 529 607 610 607C691 607 721 564 771 551')];
    const lights = [[610, 338], [878, 405], [877, 792], [610, 893], [344, 792], [344, 405], [610, 478], [610, 704]];
    const orbits = [[400, 352, -.36], [432, 300, .5]];  // rx, ry, tilt
    const colour = ['103,232,249', '196,181,253', '168,85,247'];
    const F = Array.from({length: N}, (_, i) => ({o: i % 2, a: i * 2.39996, r: .9 + ((i * 29) % 21) / 100,
      s: 3 + (i * 7) % 6, v: (.5 + ((i * 13) % 10) / 14) * (i % 2 ? -1 : 1), c: colour[i % 3]}));
    const glow = document.createElement('canvas'), gx = glow.getContext('2d');  // one soft light, reused
    glow.width = glow.height = 64;
    const g = gx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.18, 'rgba(207,250,254,.7)'); g.addColorStop(.5, 'rgba(139,92,246,.25)'); g.addColorStop(1, 'rgba(139,92,246,0)');
    gx.fillStyle = g; gx.fillRect(0, 0, 64, 64);
    let W = 0, k = 1, peers = 0, pulses = [], time = 4000, last = 0, visible = true, raf = 0;
    const size = () => {
      const d = Math.min(small ? 1.5 : 2, devicePixelRatio || 1);  // a soft glow does not need every pixel of a phone
      W = canvas.clientWidth; canvas.width = canvas.height = Math.round(W * d); k = W * d / 1220; draw();
    };
    const spot = f => {  // where a fragment is now
      const [rx, ry, tilt] = orbits[f.o], a = f.a + time * .000075 * f.v, c = Math.cos(tilt), s = Math.sin(tilt);
      const px = Math.cos(a) * rx * f.r, py = Math.sin(a) * ry * f.r;
      return [610 + px * c - py * s, 610 + px * s + py * c, a];
    };
    const light = (px, py, r, alpha) => { x.globalAlpha = alpha; x.drawImage(glow, px - r, py - r, r * 2, r * 2); x.globalAlpha = 1; };
    function draw(now = 0) {
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, canvas.width, canvas.height);
      x.setTransform(k, 0, 0, k, 0, 0); x.globalCompositeOperation = 'lighter';
      pulses = pulses.filter(p => now - p < 1800);
      const flash = pulses.length ? Math.max(0, 1 - (now - pulses[pulses.length - 1]) / 1100) : 0;
      if (!still) {
        // the veil breathes: a soft light over its own lines, stronger for a moment after a block
        const breath = .5 + .5 * Math.sin(time / 1500);
        x.lineCap = 'round'; x.lineJoin = 'round';
        for (const [w, a] of [[22, .03 + breath * .05 + flash * .16], [7, .05 + breath * .10 + flash * .35]]) {
          x.strokeStyle = `rgba(34,211,238,${a})`; x.lineWidth = w;
          for (const p of lines) if (p) x.stroke(p);
        }
        lights.forEach(([px, py], i) => light(px, py, 22 + flash * 16, .12 + .38 * Math.max(0, Math.sin(time / 900 + i * 1.7)) + flash * .4));
        for (const f of F) {
          const [px, py, a] = spot(f), s = f.s, t = a * 2.3;
          x.fillStyle = `rgba(${f.c},.75)`; x.beginPath();
          x.moveTo(px + Math.cos(t) * s * 1.6, py + Math.sin(t) * s * 1.6);
          x.lineTo(px + Math.cos(t + 2.3) * s, py + Math.sin(t + 2.3) * s);
          x.lineTo(px + Math.cos(t + 4.1) * s * .7, py + Math.sin(t + 4.1) * s * .7); x.fill();
        }
        // two sparks travel the thin arcs outside the glass
        for (const [r, speed, rgb] of [[566, .00013, '103,232,249'], [590, -.00009, '167,139,250']]) {
          const a = time * speed;
          for (let i = 0; i < 10; i++) {
            const b = a - i * .022 * Math.sign(speed);
            x.fillStyle = `rgba(${rgb},${.8 * (1 - i / 10)})`; x.beginPath(); x.arc(610 + Math.cos(b) * r, 610 + Math.sin(b) * r, 3.4 - i * .22, 0, 7); x.fill();
          }
        }
      }
      // peers of the node: bright fragments on the orbits, evenly spread
      for (let i = 0; i < peers; i++) {
        const [px, py] = spot({o: i % 2, a: i * 6.2832 / peers + i % 2, r: 1, v: i % 2 ? -.7 : .7});
        light(px, py, 30, .9);
        x.fillStyle = 'rgba(103,232,249,.95)'; x.beginPath(); x.arc(px, py, 6, 0, 7); x.fill();
      }
      for (const p of pulses) {  // one ring per new block, from the cube to the glass
        const t = Math.max(0, (now - p) / 1800);
        x.beginPath(); x.arc(610, 610, 250 + t * 285, 0, 7);  // a soft wide band under a bright line
        x.strokeStyle = `rgba(34,211,238,${.3 * (1 - t)})`; x.lineWidth = 34 - t * 20; x.stroke();
        x.strokeStyle = `rgba(207,250,254,${.9 * (1 - t)})`; x.lineWidth = 8 - t * 5; x.stroke();
      }
      x.globalCompositeOperation = 'source-over';
    }
    function frame(now) {
      raf = requestAnimationFrame(frame);
      if (now - last < gap) return;  // slow motion needs few frames, and fewer frames save battery
      time += Math.min(80, now - last); last = now;
      draw(now);
    }
    const run = () => { cancelAnimationFrame(raf); if (!still && visible && !document.hidden) raf = requestAnimationFrame(frame); };
    size(); addEventListener('resize', size);
    document.addEventListener('visibilitychange', run);
    if ('IntersectionObserver' in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; run(); }).observe(canvas);
    run();
    return {
      setPeers(n) { peers = Math.max(0, Math.min(40, n | 0)); if (still) draw(); },
      pulse() { if (!still) pulses.push(performance.now()); }
    };
  }
};
