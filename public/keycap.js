// A real 3D Ctrl keycap (tiny software renderer): drag to turn it, tap to press it.
const Keycap = (() => {
  const REST = { yaw: -.42, pitch: .72 };
  let ac;
  function click(down) {
    try {
      ac ||= new (window.AudioContext || window.webkitAudioContext)();
      const n = ac.sampleRate * .03, buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 6);
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = buf; f.type = 'bandpass'; f.frequency.value = down ? 1900 : 2900; g.gain.value = .7;
      s.connect(f).connect(g).connect(ac.destination); s.start();
    } catch {}
  }

  // rounded square outline, same point count on every ring
  function ring(half, r, y, dz = 0) {
    const pts = [];
    [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sz], q) => {
      for (let i = 0; i <= 6; i++) {
        const a = (q + i / 6) * Math.PI / 2;
        pts.push([sx * (half - r) + Math.cos(a) * r, y, sz * (half - r) + Math.sin(a) * r + dz]);
      }
    });
    return pts;
  }
  const CREAM = [236, 227, 201], PLATE = [34, 36, 62];

  function mount(canvas) {
    const s = { yaw: REST.yaw, pitch: REST.pitch, press: 0 };
    const ctx = canvas.getContext('2d');
    let drag = null, frame = 0;
    const size = () => {
      const r = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = r.width * dpr; canvas.height = r.height * dpr; draw();
    };
    function project([x, y, z]) {
      const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), cp = Math.cos(s.pitch), sp = Math.sin(s.pitch);
      const X = x * cy + z * sy, Z = z * cy - x * sy, Y = y * cp - Z * sp, D = Z * cp + y * sp;
      const k = canvas.width / 3.25 * (6 / (6 - D));
      return [canvas.width / 2 + X * k, canvas.height * .54 - (Y - .2) * k, D];
    }
    function poly(pts, fill, stroke, lw = 1) {
      ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke(); }
    }
    const rgb = (c, l) => `rgb(${c.map(v => Math.min(255, v * l) | 0)})`;
    function solid(low, high, color, edge) {
      const a = low.map(project), b = high.map(project), faces = [];
      for (let i = 0; i < a.length; i++) {
        const j = (i + 1) % a.length, q = [a[i], a[j], b[j], b[i]];
        const nx = (low[i][0] + low[j][0]) / 2, nz = (low[i][2] + low[j][2]) / 2, len = Math.hypot(nx, nz) || 1;
        const light = .72 + .3 * Math.max(0, (-nx * .7 + nz * .5) / len);
        faces.push({ q, d: (q[0][2] + q[1][2] + q[2][2] + q[3][2]) / 4, c: rgb(color, light) });
      }
      faces.sort((m, n) => m.d - n.d).forEach(f => poly(f.q, f.c, f.c, 1.2));
      poly(a, null, null); return { a, b };
    }
    function draw() {
      const W = canvas.width, lw = W / 190;
      ctx.clearRect(0, 0, W, canvas.height);
      // printed shadow: a dithered ellipse under the board
      ctx.fillStyle = 'rgba(5,5,25,.55)';
      for (let y = 0; y < canvas.height; y += lw * 3) for (let x = (y / (lw * 3) % 2) * lw * 1.5; x < W; x += lw * 3) {
        const u = (x - W * .53) / (W * .43), v = (y - canvas.height * .7) / (canvas.height * .24);
        if (u * u + v * v < 1) ctx.fillRect(x, y, lw * 1.6, lw * 1.6);
      }
      const p0 = ring(1.16, .22, -.32), p1 = ring(1.12, .2, -.08);
      const plate = solid(p0, p1, PLATE);
      poly(plate.b, rgb(PLATE, 1.25), '#06061a', lw);
      const lift = .12 - s.press * .2;
      const base = ring(1, .16, lift), mid = ring(.93, .18, lift + .2), top = ring(.73, .18, lift + .64, -.09);
      solid(base, mid, CREAM.map(v => v * .86));
      const sides = solid(mid, top, CREAM);
      poly(base.map(project), null, '#0a0a12', lw * .7);
      const t = sides.b;
      const g = ctx.createLinearGradient(t[14][0], t[14][1], t[0][0], t[0][1]);
      g.addColorStop(0, '#fffaea'); g.addColorStop(1, '#ded1ac');
      poly(t, g, '#0a0a12', lw);
      poly(ring(.62, .2, lift + .635, -.09).map(project), 'rgba(120,100,60,.09)', 'rgba(255,255,255,.75)', lw * .8);
      // legend printed flat on the top face
      const o = project([0, lift + .645, -.09]), ex = project([1, lift + .645, -.09]), ez = project([0, lift + .645, .91]);
      ctx.save();
      ctx.setTransform((ex[0] - o[0]) / 100, (ex[1] - o[1]) / 100, (ez[0] - o[0]) / 100, (ez[1] - o[1]) / 100, o[0], o[1]);
      ctx.fillStyle = '#17172c'; ctx.font = '700 33px Body, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('ctrl', -49, -20);
      ctx.fillStyle = '#e8142f'; ctx.fillRect(30, 34, 17, 8);
      ctx.restore();
    }
    const animate = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(draw); };
    const to = (vals, dur, ease) => window.gsap
      ? gsap.to(s, { ...vals, duration: dur, ease, overwrite: 'auto', onUpdate: animate })
      : (Object.assign(s, vals), animate());
    const press = on => { click(on); to({ press: on ? 1 : 0 }, on ? .06 : .35, on ? 'power2.out' : 'elastic.out(1,.4)'); if (on) navigator.vibrate?.(12); };

    canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, yaw: s.yaw, pitch: s.pitch, moved: false }; canvas.setPointerCapture(e.pointerId); press(true); });
    canvas.addEventListener('pointermove', e => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) > 8 && !drag.moved) { drag.moved = true; press(false); }
      if (drag.moved) { s.yaw = drag.yaw + dx / 90; s.pitch = Math.max(.15, Math.min(1.45, drag.pitch + dy / 120)); animate(); }
    });
    const end = () => { if (!drag) return; if (!drag.moved) press(false); else to(REST, .9, 'elastic.out(1,.55)'); drag = null; };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    const key = e => {
      if (!canvas.isConnected) { removeEventListener('keydown', key); removeEventListener('keyup', key); return; }
      if (e.key === 'Control' && !e.repeat) press(e.type === 'keydown');
    };
    addEventListener('keydown', key); addEventListener('keyup', key);
    size();
    document.fonts?.ready.then(draw);
  }
  return { mount, click };
})();
