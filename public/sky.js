// Dithered cumulus, painted once per screen mood.
const Sky = (() => {
  const BAYER = [0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
  const MOODS = {
    home:    { top:[24,30,190], bottom:[64,112,236], lit:[255,255,255], shade:[132,148,196], deep:[12,12,30] },
    lobby:   { top:[24,30,190], bottom:[64,112,236], lit:[255,255,255], shade:[132,148,196], deep:[12,12,30] },
    vote:    { top:[8,6,48],    bottom:[52,28,150],  lit:[190,178,255], shade:[96,74,180],   deep:[8,4,26] },
    results: { top:[140,8,58],  bottom:[255,98,36],  lit:[255,240,190], shade:[214,92,96],   deep:[48,4,40] },
    end:     { top:[24,30,190], bottom:[255,108,148],lit:[255,250,225], shade:[160,120,190], deep:[28,8,52] },
  };
  const hash = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
    return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
  };
  function paint(canvas, mood) {
    const m = MOODS[mood] || MOODS.home;
    const w = innerWidth, h = Math.max(innerHeight, screen.height || 0);
    const px = 2.5, sw = Math.ceil(w / px), sh = Math.ceil(h / px);
    canvas.width = sw; canvas.height = sh;
    canvas.style.width = sw * px + 'px'; canvas.style.height = sh * px + 'px';
    const unit = Math.min(sw, sh * .7);
    const puffs = [];
    // cloud banks: [centre x, centre y, size] as fractions of the screen
    [[.02,.06,.3],[.98,.36,.24],[.0,.6,.26],[.85,.86,.4],[.2,.98,.42]].forEach(([cx, cy, s], g) => {
      for (let i = 0; i < 16; i++) {
        const a = hash(g, i) - .5, b = hash(i, g + 9) - .5;
        puffs.push([cx * sw + a * unit * s * 2.2, cy * sh + b * unit * s * 1.1 + Math.abs(a) * unit * s * .5, unit * s * (.2 + hash(i + 3, g) * .3)]);
      }
    });
    const ctx = canvas.getContext('2d'), img = ctx.createImageData(sw, sh);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      const dither = (BAYER[(y % 4) * 4 + x % 4] + .5) / 16;
      const bump = (noise(x / 9, y / 9) - .5) * 9 + (noise(x / 3, y / 3) - .5) * 4;
      let light = -1;
      for (const [a, b, r] of puffs) { // later puffs sit in front
        const dx = x - a, dy = y - b, d = Math.sqrt(dx * dx + dy * dy) + bump;
        if (d < r) light = .62 + (dx * .45 - dy * .75) / r * .5 - (y / sh) * .18;
      }
      let c;
      if (light < 0) c = y / sh > dither * .7 + noise(x / 40, y / 40) * .3 ? m.bottom : m.top;
      else {
        const t = Math.max(0, Math.min(1.999, light * 2.2 + (noise(x / 5, y / 5) - .5) * .5));
        const k = Math.floor(t) + (t % 1 > dither ? 1 : 0);
        c = [m.deep, m.shade, m.lit][k];
      }
      img.data.set([c[0], c[1], c[2], 255], (y * sw + x) * 4);
    }
    ctx.putImageData(img, 0, 0);
  }
  // white dither fading in from one corner, used as a print texture on keys and panels
  function ditherTile() {
    const c = document.createElement('canvas'); c.width = 160; c.height = 80;
    const x = c.getContext('2d'); x.fillStyle = '#fff';
    for (let j = 0; j < 40; j++) for (let i = 0; i < 80; i++)
      if ((i / 80 * .6 + j / 40 * .6) - .25 > (BAYER[(j % 4) * 4 + i % 4] + .5) / 16) x.fillRect(i * 2, j * 2, 2, 2);
    return c.toDataURL();
  }
  return { paint, ditherTile };
})();
