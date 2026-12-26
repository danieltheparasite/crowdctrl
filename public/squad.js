// The Ctrl Squad: twelve original masked heroes, one per key. Lit, dithered and drawn in code.
const Squad = (() => {
  const INK = '#0a0a12';
  const BAYER = [0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
  const P = d => new Path2D(d);
  // ramp: shadow, mid, base, light
  const SHELL = 'M100 20C56 20 32 56 32 104C32 148 58 178 78 186H122C142 178 168 148 168 104C168 56 144 20 100 20Z';
  const HEROES = [
    ['Esc',    ['#4a0512','#99081f','#e8142f','#ff8a7a'], 'M48 82Q100 70 152 82L146 112Q124 124 100 108Q76 124 54 112Z'],
    ['Tab',    ['#06104f','#10239a','#2448ee','#86b4ff'], 'M46 86H128V74L158 100L128 126V114H46Z'],
    ['Shift',  ['#6b3a00','#c07a00','#ffc800','#fff08a'], 'M100 68L156 110L142 122L100 102L58 122L44 110Z'],
    ['Enter',  ['#01351b','#066b35','#10b257','#8df5a8'], 'M120 72H152V122H48V96H120Z'],
    ['Space',  ['#1c0750','#3f17a0','#7438e8','#c6a4ff'], 'M58 82H142Q166 100 142 118H58Q34 100 58 82Z'],
    ['Alt',    ['#59032f','#a80b5c','#f4258c','#ffa6cf'], 'M48 84Q76 72 100 96Q124 72 152 84Q152 122 122 122Q106 118 100 108Q94 118 78 122Q48 122 48 84Z'],
    ['Caps',   ['#571700','#a93a00','#ff6a10','#ffbd80'], 'M46 82H154V100L132 118H68L46 100Z'],
    ['Del',    ['#05050a','#14141f','#2c2c40','#8b8fb4'], 'M46 80L100 96L154 80L144 116L100 104L56 116Z'],
    ['Home',   ['#585c7a','#9da3bd','#e6e9f5','#ffffff'], 'M100 70L150 92V120H50V92Z'],
    ['Fn',     ['#003d4d','#007489','#00c8dc','#a5f8ff'], 'M46 90Q100 62 154 90Q150 126 100 122Q50 126 46 90Z'],
    ['Pause',  ['#274400','#4f8400','#94d600','#e1ff8c'], 'M50 78H94L90 120H56ZM106 78H150L144 120H110Z'],
    ['Insert', ['#4d2e05','#8a5a0c','#d49a22','#ffe9a0'], 'M42 100L100 74L158 100L100 122Z'],
  ].map(([key, ramp, visor]) => ({ key, ramp, visor }));
  const FINISHES = ['Dither', 'Halftone', 'Scanline', 'Glitch'];
  const METAL = { silver:['#ffffff','#aeb4c8','#565c75'], gold:['#fff3b0','#f0ae1c','#7a4a00'], ink:['#6a6a80','#20202e','#05050a'], red:['#ff9b8e','#e8142f','#5c0010'] };
  const hex = c => [1,3,5].map(i => parseInt(c.slice(i, i + 2), 16));
  const make = (w, h = w) => Object.assign(document.createElement('canvas'), { width: w, height: h });

  function grad(x, stops, x1, y1, x2, y2) {
    const g = x.createLinearGradient(x1, y1, x2, y2);
    stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
    return g;
  }
  function metal(x, path, m, width = 4) {
    x.fillStyle = grad(x, [m[0], m[1], m[2]], 40, 0, 160, 190); x.fill(path, 'evenodd');
    x.lineWidth = width; x.strokeStyle = INK; x.stroke(path);
    x.save(); x.clip(path, 'evenodd'); x.translate(2, 3); x.lineWidth = 2.5; x.strokeStyle = 'rgba(255,255,255,.75)'; x.stroke(path); x.restore();
  }

  // lit dome, quantised to four tones with an ordered dither (or printed as halftone dots)
  function shade(hero, path, finish) {
    const n = 100, c = make(n), x = c.getContext('2d'), img = x.createImageData(n, n), ramp = hero.ramp.map(hex);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = (i - 50) / 36, v = (j - 54) / 42;
      const z = Math.sqrt(Math.max(0, 1 - u * u - v * v));
      let l = Math.max(0, -u * .55 - v * .62 + z * .56);
      l = .12 + l * .78 + Math.pow(l, 8) * .35;
      if (u > .45) l += Math.pow(Math.max(0, u - .45), 2) * 1.1; // rim light
      let t = Math.max(0, Math.min(2.999, l * 3));
      let k = Math.floor(t);
      if (t - k > (BAYER[(j % 4) * 4 + i % 4] + .5) / 16) k++;
      if (finish === 1) k = l > .72 ? 3 : 2; // halftone paints dots over a flat base
      img.data.set([...ramp[k], 255], (j * n + i) * 4);
    }
    x.putImageData(img, 0, 0);
    if (finish === 1) {
      const big = make(400), b = big.getContext('2d');
      b.imageSmoothingEnabled = false; b.drawImage(c, 0, 0, 400, 400);
      b.fillStyle = hero.ramp[0];
      for (let y = 0; y < 400; y += 11) for (let px = (y / 11 % 2) * 5.5; px < 400; px += 11) {
        const u = (px - 200) / 144, v = (y - 216) / 168;
        const r = Math.max(0, Math.min(1, (u * .6 + v * .7 + .45))) * 6.6;
        b.beginPath(); b.arc(px, y, r, 0, 7); b.fill();
      }
      return big;
    }
    return c;
  }

  function draw(h, finish, size) {
    const c = make(size), x = c.getContext('2d');
    const hero = HEROES[h], shell = P(SHELL), visor = P(hero.visor), m = METAL.silver;
    x.scale(size / 208, size / 208); x.translate(4, 6); x.lineJoin = 'round'; x.lineCap = 'round';
    x.save(); x.fillStyle = 'rgba(5,5,20,.38)'; x.translate(6, 7); x.fill(shell); x.restore();
    x.save(); x.clip(shell); x.drawImage(shade(hero, shell, finish), 0, 0, 200, 200);
    // white side flashes, the classic suit trim
    x.fillStyle = 'rgba(255,255,255,.93)'; x.fill(P('M30 112L58 132L70 172L56 176Q36 152 30 112ZM170 112L142 132L130 172L144 176Q164 152 170 112Z'));
    x.restore();
    x.lineWidth = 6; x.strokeStyle = INK; x.stroke(shell);
    metal(x, P('M91 20Q100 10 109 20L106 62H94Z'), m, 3.5); // crest
    x.lineWidth = 14; x.strokeStyle = INK; x.stroke(visor);
    x.lineWidth = 8; x.strokeStyle = grad(x, m, 50, 70, 150, 130); x.stroke(visor);
    x.fillStyle = grad(x, ['#05050f', '#15163a', '#3a4b9c'], 0, 70, 0, 126); x.fill(visor);
    x.save(); x.clip(visor); x.fillStyle = 'rgba(255,255,255,.3)'; x.fill(P('M40 130L92 60H112L60 130Z')); x.restore();
    // sculpted mouthpiece
    metal(x, P('M70 140Q100 128 130 140L122 164Q100 176 78 164Z'), m, 3.5);
    x.strokeStyle = INK; x.lineWidth = 3.5; x.stroke(P('M76 150Q100 142 124 150M84 160Q100 165 116 160'));
    // keycap emblem with the hero's name
    x.fillStyle = INK; x.beginPath(); x.roundRect(75, 40, 50, 31, 6); x.fill();
    x.fillStyle = '#b4a985'; x.beginPath(); x.roundRect(77, 42, 46, 27, 5); x.fill();
    x.fillStyle = '#f6efd8'; x.beginPath(); x.roundRect(81, 43, 38, 20, 4); x.fill();
    x.fillStyle = INK; x.font = `700 ${hero.key.length > 4 ? 12 : 15}px Body, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(hero.key, 100, 54);
    x.strokeStyle = 'rgba(255,255,255,.92)'; x.lineWidth = 6; x.stroke(P('M48 70Q56 48 72 37'));
    if (finish === 2 || finish === 3) effect(c, finish);
    const bytes = Uint8Array.from(atob(c.toDataURL().split(',')[1]), ch => ch.charCodeAt(0));
    return URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
  }

  function effect(c, finish) {
    const x = c.getContext('2d'), s = c.width;
    x.setTransform(1, 0, 0, 1, 0, 0);
    if (finish === 2) {
      x.globalCompositeOperation = 'source-atop';
      x.fillStyle = 'rgba(5,5,25,.42)';
      for (let y = 0; y < s; y += 6) x.fillRect(0, y, s, 2.5);
      return;
    }
    const src = make(s); src.getContext('2d').drawImage(c, 0, 0);
    const tint = color => { const t = make(s), tx = t.getContext('2d'); tx.drawImage(src, 0, 0); tx.globalCompositeOperation = 'source-in'; tx.fillStyle = color; tx.fillRect(0, 0, s, s); return t; };
    x.clearRect(0, 0, s, s);
    x.drawImage(tint('#00e5ff'), -s * .022, 0); x.drawImage(tint('#ff2a6d'), s * .022, 0); x.drawImage(src, 0, 0);
    for (const [y, hgt, dx] of [[.24, .05, .05], [.55, .03, -.07], [.71, .08, .035]]) {
      const top = y * s | 0, tall = hgt * s | 0;
      x.clearRect(0, top, s, tall); x.drawImage(src, 0, top, s, tall, dx * s, top, s, tall);
    }
  }

  const cache = new Map();
  const wrap = (v, n) => ((v | 0) % n + n) % n;
  function src(hero, finish) {
    const h = wrap(hero, HEROES.length), f = wrap(finish, FINISHES.length), k = h + '.' + f;
    if (!cache.has(k)) cache.set(k, draw(h, f, 320));
    return cache.get(k);
  }
  return {
    FINISHES, count: HEROES.length,
    img: (h, f, cls = '') => `<img class="hero ${cls}" src="${src(h, f)}" alt="" draggable="false">`,
    key: h => HEROES[wrap(h, HEROES.length)].key,
    color: h => HEROES[wrap(h, HEROES.length)].ramp[2],
    dark: h => HEROES[wrap(h, HEROES.length)].ramp[1],
  };
})();
