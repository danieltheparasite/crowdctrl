import * as T from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const canvas2d = (s, draw) => { const c = document.createElement('canvas'); c.width = c.height = s; draw(c.getContext('2d'), s); return c; };

// procedural noise -> normal map (PBT grain) and roughness map (worn, shinier centre)
function grain() {
  const S = 256, h = new Float32Array(S * S).map(() => Math.random());
  const at = (x, y) => h[((y + S) % S) * S + (x + S) % S];
  const normal = canvas2d(S, c => {
    const d = c.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++)
      d.data.set([128 + (at(x - 1, y) - at(x + 1, y)) * 90, 128 + (at(x, y - 1) - at(x, y + 1)) * 90, 255, 255], (y * S + x) * 4);
    c.putImageData(d, 0, 0);
  });
  const rough = canvas2d(S, c => {
    const g = c.createRadialGradient(128, 128, 20, 128, 128, 170); g.addColorStop(0, '#777'); g.addColorStop(1, '#c4c4c4');
    c.fillStyle = g; c.fillRect(0, 0, S, S);
    for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},.13)`; c.fillRect(Math.random() * S, Math.random() * S, 3, 3); }
  });
  return [normal, rough].map(i => { const t = new T.CanvasTexture(i); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(2, 2); return t; });
}

// rounded-square ring
function ring(half, r, y, dz) {
  const p = [];
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sz], q) => {
    for (let i = 0; i <= 10; i++) { const a = (q + i / 10) * Math.PI / 2; p.push([sx * (half - r) + Math.cos(a) * r, y, sz * (half - r) + Math.sin(a) * r + dz]); }
  });
  return p;
}
function loft(rings, uv) {
  const n = rings[0].length, pos = [], tex = [], idx = [];
  rings.forEach((r, k) => [...r, r[0]].forEach((p, i) => { pos.push(...p); tex.push(...uv(p, i / n, k / (rings.length - 1))); }));
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) {
    const a = k * (n + 1) + i, b = a + n + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(tex, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

// fresnel rim + a soft wrap-light glow that stands in for subsurface scattering in the plastic
function plastic(opts) {
  const m = new T.MeshPhysicalMaterial({ roughness: .75, clearcoat: .25, clearcoatRoughness: .4, ...opts });
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float facing = saturate(dot(normal, normalize(vViewPosition)));
      outgoingLight += vec3(.30, .42, 1.0) * pow(1.0 - facing, 3.0) * .55;
      outgoingLight += diffuseColor.rgb * vec3(1.0, .55, .3) * (1.0 - facing) * .10;
      #include <opaque_fragment>`);
  };
  return m;
}

let audio;
function clack(down) { // mechanical switch: sharp leaf click, plastic bottom-out, low thock
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume();
    const t = audio.currentTime;
    const hiss = (at, freq, q, vol, len) => {
      const b = audio.createBuffer(1, audio.sampleRate * len | 0, audio.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
      const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
      s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
      s.connect(f).connect(g).connect(audio.destination); s.start(t + at);
    };
    if (down) {
      hiss(0, 4200, 3, 1.4, .014); hiss(.018, 1500, 1.2, 1.6, .045);
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.setValueAtTime(190, t + .018); o.frequency.exponentialRampToValueAtTime(70, t + .09);
      g.gain.setValueAtTime(.45, t + .018); g.gain.exponentialRampToValueAtTime(.001, t + .1);
      o.connect(g).connect(audio.destination); o.start(t + .018); o.stop(t + .11);
    } else { hiss(0, 2800, 2, .8, .022); hiss(.012, 900, 1, .4, .03); }
  } catch {}
}

function mount(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, .1, 50);
  scene.environment = new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .55;
  const sun = new T.DirectionalLight('#fff1d8', 2.2);
  sun.position.set(-3, 6, 3); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 6; sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
  const back = new T.DirectionalLight('#5c78ff', 1.6); back.position.set(3, 2, -4);
  scene.add(sun, back);

  const [normalMap, roughnessMap] = grain();
  const surface = { normalMap, roughnessMap, normalScale: new T.Vector2(.35, .35) };
  const cream = plastic({ color: '#eadfbd', ...surface }), navy = plastic({ color: '#171a3d', ...surface });

  const group = new T.Group(), cap = new T.Group(); scene.add(group);
  const solid = (geo, mat, parent) => { const m = new T.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const side = (p, u, v) => [u * 4, v];
  solid(loft([ring(1.3, .26, -.36, 0), ring(1.34, .3, -.3, 0), ring(1.32, .3, -.08, 0), ring(1.26, .28, -.02, 0), ring(.02, .01, -.02, 0)], side), navy, group);
  // key body: flared skirt, tapered walls, rounded lip
  solid(loft([ring(1, .16, 0, 0), ring(1.02, .18, .05, 0), ring(.98, .18, .14, 0), ring(.79, .2, .72, -.08), ring(.765, .2, .775, -.09), ring(.73, .2, .8, -.09)], side), cream, cap);
  // dished top with the legend printed on it
  const legend = canvas2d(512, c => {
    c.fillStyle = '#eadfbd'; c.fillRect(0, 0, 512, 512);
    c.fillStyle = '#14142b'; c.font = '700 176px Body, sans-serif'; c.fillText('ctrl', 62, 210);
    c.fillStyle = '#e8142f'; c.shadowColor = '#ff2a44'; c.shadowBlur = 30; c.fillRect(330, 388, 100, 34); c.shadowBlur = 0;
  });
  const map = new T.CanvasTexture(legend); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
  const dish = [1, .96, .85, .65, .4, .2, .0005].map(k => ring(.73 * k, .2 * k, .8 - .07 * (1 - k * k), -.09));
  solid(loft(dish, p => [p[0] / 1.46 + .5, .5 - (p[2] + .09) / 1.46]), plastic({ map, ...surface }), cap);
  // emissive underglow with an additive halo for bloom
  const glow = canvas2d(128, c => { const g = c.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, 'rgba(255,40,70,.95)'); g.addColorStop(1, 'rgba(255,40,70,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
  const halo = new T.Mesh(new T.PlaneGeometry(3, 3), new T.MeshBasicMaterial({ map: new T.CanvasTexture(glow), transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: .25 }));
  halo.rotation.x = -Math.PI / 2; halo.position.y = .01; group.add(halo);
  group.add(cap);
  // baked ambient occlusion under the key
  const ao = canvas2d(128, c => { c.shadowColor = '#000'; c.shadowBlur = 22; c.fillStyle = '#000'; c.fillRect(24, 24, 80, 80); });
  const occl = new T.Mesh(new T.PlaneGeometry(2.6, 2.6), new T.MeshBasicMaterial({ map: new T.CanvasTexture(ao), transparent: true, depthWrite: false, opacity: .5 }));
  occl.rotation.x = -Math.PI / 2; occl.position.y = .005; group.add(occl);
  // planar reflection: a faded mirror image under the base
  const mirror = new T.Group(); mirror.scale.y = -1; mirror.position.y = -.74;
  const faint = new T.MeshBasicMaterial({ color: '#0a0c40', transparent: true, opacity: .28, depthWrite: false, side: T.BackSide });
  group.children.filter(o => o.isMesh && o.material === navy).concat(cap.children).forEach(o => mirror.add(new T.Mesh(o.geometry, faint)));
  group.add(mirror);

  const rest = { x: .12, y: -.42 }, aim = { ...rest, press: 0 }, now = { ...aim };
  let raf = 0, held = false, from = null;
  function frame() {
    raf = 0;
    let moving = 0;
    for (const k in aim) { const d = aim[k] - now[k]; now[k] += d * (k === 'press' ? .45 : .14); moving += Math.abs(d); }
    group.rotation.set(now.x, now.y, 0);
    cap.position.y = .08 - now.press * .2;
    halo.material.opacity = .25 + now.press * .6;
    renderer.render(scene, cam);
    if (moving > .002 && canvas.isConnected) wake();
  }
  const wake = () => (raf ||= requestAnimationFrame(frame));
  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false); cam.aspect = w / h;
    const d = 7.6 * Math.max(1, 1.15 / cam.aspect); // always fit the whole key
    cam.position.set(0, d * .66, d * .75); cam.lookAt(0, .12, 0); cam.updateProjectionMatrix(); wake();
  }
  const press = on => { if (held === on) return; held = on; aim.press = on ? 1 : 0; clack(on); if (on) navigator.vibrate?.(12); wake(); };
  const hover = e => { // turns toward wherever the pointer passes
    if (!canvas.isConnected) return removeEventListener('pointermove', hover);
    const r = canvas.getBoundingClientRect();
    const nx = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (r.width * .6)));
    const ny = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / (r.height * .6)));
    aim.y = nx * .75; aim.x = .05 + ny * .35; wake();
  };
  addEventListener('pointermove', hover);
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); from = e; hover(e); press(true); });
  const up = () => { press(false); if (from?.pointerType === 'touch') Object.assign(aim, rest); wake(); };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(true); } });
  canvas.addEventListener('keyup', () => press(false));
  const ro = new ResizeObserver(() => canvas.isConnected ? size() : (ro.disconnect(), renderer.dispose(), renderer.forceContextLoss()));
  ro.observe(canvas);
  document.fonts?.load('700 100px Body').then(() => { const c = legend.getContext('2d'); c.fillStyle = '#eadfbd'; c.fillRect(0, 0, 512, 300); c.fillStyle = '#14142b'; c.font = '700 176px Body, sans-serif'; c.fillText('ctrl', 62, 210); map.needsUpdate = true; wake(); });
}

window.Keycap = {
  click: () => clack(true),
  mount(canvas) { try { mount(canvas); } catch (e) { console.warn(e); canvas.outerHTML = '<span class="cap-logo big">ctrl</span>'; } },
};
