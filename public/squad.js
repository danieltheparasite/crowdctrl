// The Ctrl Squad: twelve original masked heroes, one per key. Lit, dithered and drawn in code.
const Squad = (() => {
  const INK = '#0a0a12';
  const BAYER = [0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
  const P = d => new Path2D(d);
  // ramp: shadow, mid, base, light
  const HEROES = [
    { key:'Esc',    ramp:['#4a0512','#99081f','#e8142f','#ff8a7a'], trim:'silver',
      shell:'M100 30C54 30 34 66 36 108C38 150 64 184 100 186C136 184 162 150 164 108C166 66 146 30 100 30Z',
      back:['M90 40L96 6L118 14L128 8L114 46Z'], visor:'M48 84L100 102L152 84L144 122L112 128L100 118L88 128L56 122Z', badge:'M100 52L112 72L100 84L88 72Z', bolts:[[42,112],[158,112]] },
    { key:'Tab',    ramp:['#06104f','#10239a','#2448ee','#86b4ff'], trim:'silver',
      shell:'M100 28C58 28 36 60 36 104C36 146 70 176 100 188C130 176 164 146 164 104C164 60 142 28 100 28Z',
      back:['M46 76L4 48L22 92L8 100L44 116Z','M154 76L196 48L178 92L192 100L156 116Z'], visor:'M46 88L86 88L86 76L128 100L154 90L150 116L128 120L86 134L86 120L50 116Z', badge:'M84 46H116L108 56H92Z', bolts:[[52,140],[148,140]] },
    { key:'Shift',  ramp:['#6b3a00','#c07a00','#ffc800','#fff08a'], trim:'ink',
      shell:'M100 34C50 34 30 70 34 112C38 150 62 180 100 184C138 180 162 150 166 112C170 70 150 34 100 34Z',
      back:['M100 2L140 44H118V60H82V44H60Z'], visor:'M50 90Q100 74 150 90L140 126Q100 140 60 126Z', badge:'M100 46L116 64H108V74H92V64H84Z', bolts:[[44,100],[156,100]] },
    { key:'Enter',  ramp:['#01351b','#066b35','#10b257','#8df5a8'], trim:'gold',
      shell:'M58 34H142L168 66V128L134 182H66L32 128V66Z',
      back:['M128 40L172 12L182 60L160 66Z'], visor:'M108 78H150V128H52V104H108Z', badge:'M54 62H88V54L102 68L88 82V74H54Z', bolts:[[48,142],[152,142]] },
    { key:'Space',  ramp:['#1c0750','#3f17a0','#7438e8','#c6a4ff'], trim:'silver',
      shell:'M100 24C52 24 26 62 26 106C26 152 58 180 100 180C142 180 174 152 174 106C174 62 148 24 100 24Z',
      back:['M10 124C10 104 190 66 190 96C190 116 10 154 10 124ZM30 120C40 134 168 100 170 94C162 84 34 110 30 120Z'], visor:'M50 82H150C172 82 172 134 150 134H50C28 134 28 82 50 82Z', badge:'M70 52H130V62H70Z', bolts:[[62,158],[138,158]] },
    { key:'Alt',    ramp:['#59032f','#a80b5c','#f4258c','#ffa6cf'], trim:'gold',
      shell:'M100 40C54 40 36 74 38 112C40 150 68 182 100 186C132 182 160 150 162 112C164 74 146 40 100 40Z',
      back:['M46 80L38 8L92 48Z','M154 80L162 8L108 48Z'], visor:'M50 92C66 76 92 86 100 102C108 86 134 76 150 92C154 116 134 136 112 122L100 114L88 122C66 136 46 116 50 92Z', badge:'M100 52L110 66L100 80L90 66Z', bolts:[[50,142],[150,142]] },
    { key:'Caps',   ramp:['#571700','#a93a00','#ff6a10','#ffbd80'], trim:'ink',
      shell:'M100 30C56 30 38 62 38 100V144L66 184H134L162 144V100C162 62 144 30 100 30Z',
      back:['M24 112L40 92V150L24 138Z','M176 112L160 92V150L176 138Z'], brim:'M30 82Q100 48 170 82L176 96Q100 72 24 96Z', visor:'M48 100H152L146 120H54Z', badge:'M88 50H112V68H88ZM93 50V44Q100 34 107 44V50H102V45H98V50Z', bolts:[[62,150],[138,150]] },
    { key:'Del',    ramp:['#05050a','#14141f','#2c2c40','#8b8fb4'], trim:'red',
      shell:'M100 34C56 34 34 68 36 108C38 138 52 150 62 164L76 186H124L138 164C148 150 162 138 164 108C166 68 144 34 100 34Z',
      back:['M58 58C18 58 10 30 18 6C26 30 46 32 78 40Z','M142 58C182 58 190 30 182 6C174 30 154 32 122 40Z'], visor:'M48 86L84 92L100 110L116 92L152 86L126 114L150 134L116 128L100 118L84 128L50 134L74 114Z', badge:'M90 50L100 58L110 50L115 56L107 64L115 72L110 78L100 70L90 78L85 72L93 64L85 56Z', bolts:[] },
    { key:'Home',   ramp:['#585c7a','#9da3bd','#e6e9f5','#ffffff'], trim:'gold',
      shell:'M100 18L164 66V130Q150 178 100 186Q50 178 36 130V66Z',
      back:['M132 40V14H152V55Z'], visor:'M56 84H94V106H56ZM106 84H144V106H106ZM56 114H94V132H56ZM106 114H144V132H106Z', badge:'M100 42L116 56H110V68H90V56H84Z', bolts:[[46,150],[154,150]] },
    { key:'Fn',     ramp:['#003d4d','#007489','#00c8dc','#a5f8ff'], trim:'silver',
      shell:'M100 36C52 36 36 72 36 110C36 154 64 184 100 184C136 184 164 154 164 110C164 72 148 36 100 36Z',
      back:['M62 56L40 12L52 8L74 48Z','M138 56L160 12L148 8L126 48Z','M46 2a12 12 0 1 0 .1 0Z','M154 2a12 12 0 1 0 .1 0Z'], cups:true, visor:'M100 72C124 72 140 90 140 110C140 132 122 144 100 144C78 144 60 132 60 110C60 90 76 72 100 72Z', badge:'M82 52H118V62H82Z', bolts:[] },
    { key:'Pause',  ramp:['#274400','#4f8400','#94d600','#e1ff8c'], trim:'ink',
      shell:'M64 32H136Q166 38 166 76V136Q158 182 120 184H80Q42 182 34 136V76Q34 38 64 32Z',
      back:['M52 40V12H78V36Z','M148 40V12H122V36Z'], visor:'M58 76H92V136H58ZM108 76H142V136H108Z', badge:'M86 40H96V60H86ZM104 40H114V60H104Z', bolts:[[46,152],[154,152]] },
    { key:'Insert', ramp:['#4d2e05','#8a5a0c','#d49a22','#ffe9a0'], trim:'silver',
      shell:'M100 34C60 34 40 66 40 106C40 148 74 170 100 190C126 170 160 148 160 106C160 66 140 34 100 34Z',
      back:['M40 62L30 8L66 34L100 2L134 34L170 8L160 62Z'], visor:'M100 74L156 104L120 112L100 144L80 112L44 104Z', badge:'M100 46L108 58L100 70L92 58Z', bolts:[[52,128],[148,128]] },
  ];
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
    const hero = HEROES[h], m = METAL[hero.trim], shell = P(hero.shell), visor = P(hero.visor);
    x.scale(size / 208, size / 208); x.translate(4, 6); x.lineJoin = 'round'; x.lineCap = 'round';

    x.save(); x.fillStyle = 'rgba(5,5,20,.38)'; x.translate(7, 8); x.fill(shell); hero.back.forEach(d => x.fill(P(d), 'evenodd')); x.restore();
    hero.back.forEach(d => metal(x, P(d), m, 5));

    x.save(); x.clip(shell); x.imageSmoothingEnabled = false; x.drawImage(shade(hero, shell, finish), 0, 0, 200, 200);
    x.imageSmoothingEnabled = true;
    // engraved panel seams
    const seams = P('M100 20V72M38 74Q70 62 80 72M162 74Q130 62 120 72M40 138L70 148L80 186M160 138L130 148L120 186');
    x.lineWidth = 3; x.strokeStyle = 'rgba(5,5,20,.55)'; x.stroke(seams);
    x.translate(1.8, 2); x.lineWidth = 1.4; x.strokeStyle = 'rgba(255,255,255,.5)'; x.stroke(seams);
    x.restore();
    x.lineWidth = 6; x.strokeStyle = INK; x.stroke(shell);

    // mouth hardware differs per hero: vent guard, three tiny keys, or a speaker
    const jm = hero.trim === 'ink' ? METAL.silver : m;
    x.strokeStyle = INK; x.lineWidth = 4;
    if (h % 3 === 0) {
      metal(x, P('M68 146L84 140H116L132 146L122 172L100 180L78 172Z'), jm, 3.5);
      x.strokeStyle = INK; x.lineWidth = 4; x.stroke(P('M84 152H116M87 161H113M92 169H108'));
    } else if (h % 3 === 1) {
      for (const kx of [66, 90, 114]) { metal(x, P(`M${kx} 148h20v18h-20Z`), METAL.ink, 3); metal(x, P(`M${kx + 4} 150h12v10h-12Z`), jm, 1.5); }
    } else {
      metal(x, P('M100 140a20 20 0 1 0 .1 0Z'), jm, 3.5); x.fillStyle = INK;
      for (let dy = -10; dy <= 10; dy += 7) for (let dx = -10; dx <= 10; dx += 7) if (dx * dx + dy * dy < 150) { x.beginPath(); x.arc(100 + dx, 160 + dy, 2.2, 0, 7); x.fill(); }
    }

    // bezel, then glass
    x.lineWidth = 15; x.strokeStyle = INK; x.stroke(visor);
    x.lineWidth = 8; x.strokeStyle = grad(x, m, 50, 70, 150, 140); x.stroke(visor);
    x.fillStyle = grad(x, ['#05050f', '#15163a', '#3a4b9c'], 0, 74, 0, 144); x.fill(visor);
    x.save(); x.clip(visor);
    x.fillStyle = 'rgba(255,255,255,.3)'; x.fill(P('M30 140L96 60H116L50 140Z'));
    x.fillStyle = 'rgba(255,255,255,.18)'; x.fill(P('M70 150L140 60H148L80 150Z'));
    x.fillStyle = hero.ramp[3];
    for (let y = 112; y < 148; y += 4) for (let px = 40 + (y % 8) / 2; px < 165; px += 4) if ((px + y * 3) % 13 < (y - 108) / 4) x.fillRect(px, y, 2, 2);
    x.restore();
    x.lineWidth = 3; x.strokeStyle = INK; x.stroke(visor);

    if (hero.brim) metal(x, P(hero.brim), METAL.ink, 4);
    metal(x, P(hero.badge), hero.trim === 'ink' ? METAL.silver : m, 3);
    for (const [bx, by] of hero.bolts) { const b = P(`M${bx - 7} ${by}a7 7 0 1 0 14 0a7 7 0 1 0-14 0Z`); metal(x, b, m, 3); x.fillStyle = INK; x.fillRect(bx - 4, by - 1, 8, 2.5); }
    if (hero.cups) for (const d of ['M24 86H46V140H24Q10 113 24 86Z', 'M176 86H154V140H176Q190 113 176 86Z']) metal(x, P(d), METAL.ink, 5);
    // glint
    x.strokeStyle = 'rgba(255,255,255,.92)'; x.lineWidth = 6; x.stroke(P('M54 68Q64 48 82 42'));
    x.fillStyle = '#fff'; x.beginPath(); x.arc(52, 79, 3.5, 0, 7); x.fill();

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
