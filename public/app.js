const app = document.getElementById('app');
const sky = document.getElementById('sky');
const banner = document.getElementById('banner');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const store = (box, k, v) => { try { if (v === undefined) return JSON.parse(box.getItem(k)); v === null ? box.removeItem(k) : box.setItem(k, JSON.stringify(v)); } catch { return null; } };
const prefs = Object.assign({ name: '', hero: Math.floor(Math.random() * Squad.count), finish: 0 }, store(localStorage, 'ctrl-prefs'));
let session = store(sessionStorage, 'ctrl-room');
let state = null, link = null, room = null, shown = '', deadline = 0, toastTimer, heard = 0, online = false;
let page = '', holding = 0, search = '', picking = false, sentAt = 0, wake;

const save = () => store(sessionStorage, 'ctrl-room', session);
const savePrefs = () => store(localStorage, 'ctrl-prefs', prefs);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = sel => app.querySelector(sel);
const player = id => state.players.find(p => p.i === id);
const myId = () => link?.id;
const isHost = () => session?.role === 'host';
const face = (p, cls) => Squad.img(p.h, p.f, cls);

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.textContent = ''), 3500);
}

/* ───── connection ───── */
function hostChanged() {
  link.publish();
  session.room = room;
  session.keys = link.secret; save();
  apply(Engine.view(room));
}

function startHost() {
  room = session.room;
  room.players.forEach(p => (p.seen = Date.now()));
  link = Net.host({
    code: session.code, secret: session.keys || {},
    getView: () => Engine.view(room),
    onLink: up => { online = up; status(); },
    onAction(id, m, reply) {
      let p = room.players.find(x => x.i === id);
      if (m.type === 'ping') { if (p) { const back = !p.on; p.on = true; p.seen = Date.now(); if (back) hostChanged(); } return; }
      if (p && m.seq <= p.s) return link.publish(); // a resend of something already done
      try { Engine.act(room, id, m); } catch (e) { if (typeof e !== 'string') console.error(e); reply(typeof e === 'string' ? e : 'Something went wrong.'); }
      p = room.players.find(x => x.i === id);
      if (p) p.s = m.seq;
      hostChanged();
    },
  });
  room.host = link.id;
  const me = room.players.find(p => p.i === link.id);
  if (!me) Engine.act(room, link.id, { type: 'join', name: session.name, hero: prefs.hero, finish: prefs.finish });
  keepAwake();
  hostChanged();
}

function startPlayer() {
  link = Net.join({
    code: session.code, secret: session.keys, pinned: session.pinned,
    onPin: k => { session.pinned = k; save(); },
    onLink: up => { online = up; status(); },
    onClosed: () => { if (!session) return; leave(false); toast('The host closed the room.'); },
    onError(msg) {
      if (!session) return;
      toast(msg);
      const failed = session.outbox[0];
      if (failed?.type === 'join') return leave(false);
      if (failed?.type === 'add') session.mine = session.mine.filter(q => q.key !== failed.key);
      if (failed?.type === 'vote') session.vote = null;
      save(); render();
    },
    onState(s) {
      if (!link || !session) return; // a late message after leaving
      heard = Date.now();
      const me = s.players.find(p => p.i === link.id);
      if (me) session.outbox = session.outbox.filter(m => m.seq > me.s);
      else if (!session.outbox.some(m => m.type === 'join')) queue('join', { name: session.name, hero: prefs.hero, finish: prefs.finish });
      save(); status(); flush();
      if (me) apply(s);
    },
  });
  session.keys = link.secret; save();
}

function queue(type, extra) {
  session.seq = Math.max(Date.now(), (session.seq || 0) + 1);
  session.outbox.push({ type, seq: session.seq, ...extra });
  sentAt = 0; save();
}
function flush() {
  if (session?.role !== 'player' || !session.outbox.length || Date.now() - sentAt < 1500) return;
  sentAt = Date.now(); link.send(session.outbox[0]);
}
function action(type, extra = {}) {
  if (!isHost()) { queue(type, extra); flush(); return render(); }
  try { Engine.act(room, link.id, { type, ...extra }); } catch (e) { toast(typeof e === 'string' ? e : 'Something went wrong.'); }
  hostChanged();
}

function apply(s) {
  state = s;
  deadline = performance.now() + (s.msLeft || 0);
  if (s.phase === 'lobby') session.vote = null;
  if (s.phase !== 'lobby' && session.mine.length) session.mine = [];
  render();
}

function enter(role, code) {
  const name = $('#name').value.replace(/\s+/g, ' ').trim().slice(0, 14);
  if (!name) { $('#name').focus(); return toast('Type your name first.'); }
  if (role === 'player' && code.length !== 6) { $('#code').focus(); return toast('Enter the 6-letter room code.'); }
  prefs.name = name; savePrefs();
  session = { role, code, name, outbox: [], mine: [], vote: null };
  if (role === 'host') { session.room = Engine.create(code); startHost(); }
  else { startPlayer(); heard = Date.now(); render(); }
}

function leave(tell = true) {
  if (tell && link) {
    if (isHost()) link.close(true);
    else { queue('leave'); link.send(session.outbox.at(-1)); const old = link; setTimeout(() => old.close(), 400); }
  } else link?.close();
  wake?.release?.(); page = ''; link = room = state = session = null; shown = '';
  store(sessionStorage, 'ctrl-room', null);
  if (location.search) history.replaceState(null, '', location.pathname);
  status(); render();
}

async function keepAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch {} }

function status() {
  let msg = '';
  if (session && !online) msg = 'Connecting to the relay…';
  else if (session?.role === 'player' && Date.now() - heard > 9000) msg = 'Looking for the host. Check the code, and ask them to keep their screen on.';
  banner.textContent = msg;
}

/* ───── pieces ───── */
const invited = () => (new URLSearchParams(location.search).get('room') || '').toUpperCase().slice(0, 6);
const logo = () => `<header class="logo small" aria-label="crowd ctrl"><img src="img/crowd.png" alt="crowd"><span class="cap-logo">ctrl</span></header>`;
const exit = () => isHost()
  ? '<button id="hold" data-k="hold" data-keep class="hold"><i></i><span>Hold to close room</span></button>'
  : '<button id="leave" data-k="leave" class="ghost">Leave room</button>';
const panel = (title, inner, cls = '') => `<section class="panel ${cls}">${title ? `<h2 class="bar">${title}</h2>` : ''}<div class="in">${inner}</div></section>`;

function picker() {
  const users = h => state ? state.players.filter(p => p.h === h && p.i !== myId()).length : 0;
  return `<div class="picker">
    <div class="preview" style="--hc:${Squad.color(prefs.hero)}">${Squad.img(prefs.hero, prefs.finish, 'big')}<strong>${Squad.key(prefs.hero)}</strong></div>
    <div class="roster" role="group" aria-label="Choose your hero">${Array.from({ length: Squad.count }, (_, h) => `
      <button class="slot ${h === prefs.hero ? 'on' : ''}" data-hero="${h}" aria-pressed="${h === prefs.hero}" aria-label="${Squad.key(h)}">${Squad.img(h, prefs.finish)}<span>${Squad.key(h)}</span>${users(h) ? `<em>${users(h)}</em>` : ''}</button>`).join('')}</div>
    <div class="keys" role="group" aria-label="Finish">${Squad.FINISHES.map((n, f) => `<button class="mini ${f === prefs.finish ? 'on' : ''}" data-finish="${f}" aria-pressed="${f === prefs.finish}">${n}</button>`).join('')}</div>
  </div>`;
}

function crew() {
  return `<ul class="crew ${state.players.length > 16 ? 'dense' : ''}">${state.players.map(p => `
    <li data-k="${p.i}" class="${p.on ? '' : 'away'}">${face(p)}
      <span class="tag">${esc(p.n)}</span><small>${p.i === state.host ? 'host' : p.i === myId() ? 'you' : Squad.key(p.h)}</small></li>`).join('')}</ul>`;
}

// top three on stacks of keys
function podium(rows, value, unit) {
  const best = rows.filter(r => value(r) > 0).slice(0, 3);
  if (!best.length) return '';
  const top = value(best[0]);
  return `<div class="podium">${[1, 0, 2].filter(i => best[i]).map(i => {
    const p = best[i], rank = 1 + best.filter(o => value(o) > value(p)).length;
    return `<div class="step" style="--hc:${Squad.color(p.h)};--hd:${Squad.dark(p.h)};--h:${Math.round(34 + 96 * value(p) / top)}px">
      ${face(p)}<span class="nm">${esc(p.n)}</span>
      <div class="block"><b data-count="${value(p)}">${value(p)}</b><small>${value(p) === 1 ? unit : unit + 's'}</small><i>${rank}</i></div></div>`;
  }).join('')}</div>`;
}

const meterRows = (rows, value, total) => `<ol class="chart">${rows.map(p => {
  const n = value(p), lit = total ? Math.round(n / total * 12) : 0;
  return `<li data-k="${p.i}">${face(p)}<div><div class="who">${esc(p.n)}</div>
    <div class="segs" style="--hc:${Squad.color(p.h)}">${Array.from({ length: 12 }, (_, i) => `<i class="${i < lit ? 'on' : ''}" style="--d:${i}"></i>`).join('')}</div></div>
    <b>${n}</b></li>`;
}).join('')}</ol>`;

function awards() {
  const ps = state.players, best = (score, list = ps) => list.reduce((a, p) => (!a || score(p) > score(a) ? p : a), null);
  const voted = ps.filter(p => p.c > 0);
  const enough = state.history.length >= 3; // with one or two questions these would expose individual votes
  const cards = [
    ['Vote magnet', best(p => p.v), p => `${p.v} votes aimed at them`, p => p.v > 0],
    ['Hive mind', best(p => p.w, voted), p => `sided with the crowd ${p.w} times`, p => enough && p.w > 0],
    ['Lone wolf', best(p => p.c - p.w, voted), p => `went against the crowd ${p.c - p.w} times`, p => enough && p.c - p.w > 0],
    ['Trigger finger', best(p => -p.t / p.c, voted), p => `${(p.t / p.c / 1000).toFixed(1)} s per vote`, () => true],
    ['Spotless', ps.find(p => !p.b), () => 'never once blamed', () => true],
  ].filter(([, p, , ok]) => p && ok(p));
  return `<div class="awards">${cards.map(([title, p, line]) => `<article style="--hc:${Squad.color(p.h)}">${face(p)}<h3>${title}</h3><strong>${esc(p.n)}</strong><small>${line(p)}</small></article>`).join('')}</div>`;
}

/* ───── screens ───── */
const screens = {
  home() {
    if (!page) return `<header class="hero-logo"><h1><img src="img/crowd.png" alt="crowd"><span class="sr">ctrl</span></h1>
        <canvas class="keycap" data-keep tabindex="0" role="button" aria-label="ctrl key. Press it."></canvas></header>
      <nav class="home-keys"><button id="go-join" class="wide">Join room</button><button id="go-create" class="red wide">Create room</button></nav>`;
    const join = page === 'join';
    return `${logo()}${panel(join ? 'Join room' : 'Create room', `
      ${join ? `<input id="code" class="code" maxlength="6" autocapitalize="characters" autocomplete="off" placeholder="CODE" aria-label="Room code" value="${esc(invited())}">` : ''}
      <input id="name" maxlength="14" autocomplete="nickname" placeholder="Your name" aria-label="Your name" value="${esc(prefs.name)}">${picker()}
      <button id="${join ? 'join' : 'create'}" class="red wide">${join ? 'Join the room' : 'Make the room'}</button>`)}
      <button id="back" class="ghost">Back</button>`;
  },
  wait() {
    return `${logo()}${panel('Joining', `<div class="preview">${Squad.img(prefs.hero, prefs.finish, 'big')}<strong>${esc(session.name)}</strong></div><p class="note">Knocking on room ${esc(session.code)}…</p><button id="leave">Cancel</button>`)}`;
  },
  lobby() {
    const n = state.players.filter(p => p.on).length;
    const why = n < 2 ? 'Waiting for players' : !state.pile ? 'Add a question to start' : 'Start game';
    return `${logo()}
    ${panel('Room code', `<div class="roomcode">${[...state.code].map(c => `<b>${c}</b>`).join('')}</div>
      <div class="qr" id="qr" data-keep role="img" aria-label="QR code to join"></div><button id="share">Copy invite link</button>`)}
    ${panel('Write the questions', `<textarea id="q" rows="2" maxlength="100" aria-label="Your question" placeholder="Who's most likely to…"></textarea>
      <div class="keys">${['Who’s', 'Who would', 'Who’s most likely to'].map(t => `<button class="mini" data-start="${t}">${t}</button>`).join('')}</div>
      <button id="add" class="red wide">Add question</button>
      <ul class="mine">${session.mine.map(q => `<li data-k="${q.key}"><span>${esc(q.text)}</span><button class="mini" data-remove="${q.key}" aria-label="Remove question">✕</button></li>`).join('')}</ul>
      <p class="note">${state.pile} in the pile. Nobody sees who wrote what.</p>`)}
    ${panel(`The squad <span class="count">${n}</span>`, `${crew()}<button id="swap">${picking ? 'Done' : 'Change hero'}</button>${picking ? picker() : ''}`)}
    ${isHost() ? panel('Host controls', `<div class="keys" role="group" aria-label="Seconds per vote">${[20, 30, 60].map(s => `<button class="mini ${state.secs === s ? 'on' : ''}" data-secs="${s}" aria-pressed="${state.secs === s}">${s} s</button>`).join('')}</div>
        <label class="check"><input type="checkbox" id="waitAll" ${state.waitAll ? 'checked' : ''}> Wait for every vote after time runs out</label>
        <button id="start" class="green wide" ${why !== 'Start game' ? 'disabled' : ''}>${why}</button>`)
      : '<p class="note chip">The host starts the game.</p>'}
    ${exit()}`;
  },
  vote() {
    const inRound = state.options.includes(myId());
    const mine = session.vote?.n === state.number ? session.vote.choice : null;
    const locked = mine || state.voted.includes(myId());
    const left = state.options.length - state.voted.length;
    const many = state.options.length > 8;
    return `<div class="meta"><span class="chip">Question ${state.number} of ${state.total}</span><span class="chip">${state.voted.length}/${state.options.length} voted</span></div>
    <div class="timer"><div class="clock" id="clock" data-keep role="timer"></div><div class="fuse"><i id="fuse" data-keep></i></div></div>
    ${panel('', `<h2 class="question">${esc(state.question)}</h2>`, 'q')}
    <p class="note chip" role="status">${!inRound ? 'You’re in from the next question.' : locked ? `Vote locked. Waiting for ${left}.` : 'Tap a key. No take-backs.'}</p>
    ${state.options.length > 16 ? `<input id="search" type="search" placeholder="Find a name" aria-label="Find a name" value="${esc(search)}">` : ''}
    <div class="answers ${many ? 'dense' : ''}">${state.options.map(id => { const p = player(id); return p ? `
      <button data-k="${id}" data-vote="${id}" class="answer ${mine === id ? 'picked' : ''}" style="--top:${Squad.color(p.h)};--side:${Squad.dark(p.h)}" ${locked || !inRound ? 'disabled' : ''} ${search && !p.n.toLowerCase().includes(search.toLowerCase()) ? 'hidden' : ''}>
        ${face(p)}<span class="nm">${esc(p.n)}</span><small>${Squad.key(p.h)}</small></button>` : ''; }).join('')}</div>
    ${isHost() ? '<button id="reveal">Reveal now</button>' : ''}`;
  },
  results() {
    const rows = state.options.map(player).filter(Boolean).sort((a, b) => state.tally[b.i] - state.tally[a.i]);
    const n = p => state.tally[p.i], top = rows[0] ? n(rows[0]) : 0;
    const total = rows.reduce((a, p) => a + n(p), 0);
    const winners = rows.filter(p => top && n(p) === top);
    const share = total ? Math.round(top / total * 100) : 0;
    const mood = !total ? 'Silence' : winners.length > 1 ? 'Split decision' : share === 100 ? 'Unanimous' : share >= 60 ? 'Landslide' : 'Close call';
    return `<div class="meta"><span class="chip">Question ${state.number} of ${state.total}</span></div>
    ${panel('', `<h2 class="question">${esc(state.question)}</h2>`, 'q')}
    <div class="verdict"><small>I blame…</small><strong>${winners.length ? winners.slice(0, 4).map(p => esc(p.n)).join(' & ') + (winners.length > 4 ? ` +${winners.length - 4}` : '') : 'Nobody'}</strong></div>
    <div class="stamp"><b data-count="${share}" data-suffix="%">${share}%</b><span>${mood}</span></div>
    ${podium(rows, n, 'vote')}
    ${panel('Every vote', meterRows(rows.slice(0, 30), n, total))}
    ${isHost() ? `<button id="next" class="green wide">${state.number === state.total ? 'See final scores' : 'Next question'}</button>` : '<p class="note chip">The host moves things on.</p>'}`;
  },
  end() {
    const rows = [...state.players].sort((a, b) => b.b - a.b || b.v - a.v);
    const top = rows[0]?.b || 0, all = state.players.reduce((a, p) => a + p.v, 0);
    return `${logo()}
    <div class="verdict"><small>Most blamed</small><strong>${top ? rows.filter(p => p.b === top).slice(0, 4).map(p => esc(p.n)).join(' & ') : 'Nobody'}</strong></div>
    ${podium(rows, p => p.b, 'blame')}
    ${awards()}
    ${panel('Share of all votes', meterRows([...state.players].sort((a, b) => b.v - a.v).slice(0, 50), p => p.v, all))}
    ${panel('The receipts', `<ul class="recap">${(state.history || []).map(h => `<li><span>${esc(h.q)}</span><strong>${h.who.length ? esc(h.who.join(' & ')) : 'Nobody'}</strong><small>${h.top} of ${h.total}</small></li>`).join('')}</ul>`)}
    ${isHost() ? '<button id="again" class="green wide">Play another round</button>' : '<p class="note chip">Waiting for the host…</p>'}
    ${exit()}`;
  },
};

/* ───── rendering: patch the page in place so taps and typing survive live updates ───── */
function morph(a, b) {
  const kids = [...b.childNodes];
  const keyed = new Map([...a.children].filter(c => c.dataset.k).map(c => [c.dataset.k, c]));
  kids.forEach((next, i) => {
    let cur = a.childNodes[i];
    const k = next.dataset?.k;
    if (k && keyed.has(k) && keyed.get(k) !== cur) { cur = keyed.get(k); a.insertBefore(cur, a.childNodes[i] || null); }
    if (!cur) return a.appendChild(next);
    if (cur.nodeName !== next.nodeName || (cur.id || '') !== (next.id || '') || (k || '') !== (cur.dataset?.k || '')) return a.replaceChild(next, cur);
    if (cur.nodeType === 3) { if (cur.nodeValue !== next.nodeValue) cur.nodeValue = next.nodeValue; return; }
    if (cur.nodeType !== 1 || cur.hasAttribute('data-keep')) return;
    for (const { name } of [...cur.attributes]) if (!next.hasAttribute(name)) cur.removeAttribute(name);
    for (const { name, value } of next.attributes) if (cur.getAttribute(name) !== value) cur.setAttribute(name, value);
    if (cur.type === 'checkbox') cur.checked = next.hasAttribute('checked');
    if (cur.nodeName !== 'TEXTAREA' && cur.nodeName !== 'INPUT') morph(cur, next);
  });
  while (a.childNodes.length > kids.length) a.lastChild.remove();
}

function render() {
  const phase = !session ? 'home' : !state ? 'wait' : state.phase;
  const key = [phase, page, state?.number].join();
  const mood = phase === 'wait' ? 'lobby' : phase;
  if (sky.dataset.mood !== mood || sky.dataset.w != innerWidth) { sky.dataset.mood = mood; sky.dataset.w = innerWidth; Sky.paint(sky, mood); }
  document.body.dataset.phase = phase;
  const tmp = document.createElement('main');
  tmp.innerHTML = screens[phase]();
  const fresh = key !== shown;
  if (fresh) { search = ''; app.replaceChildren(...tmp.childNodes); scrollTo(0, 0); }
  else morph(app, tmp);
  shown = key;
  const cap = $('.keycap');
  if (cap && !cap.dataset.on) { cap.dataset.on = 1; Keycap.mount(cap); }
  const qrBox = $('#qr');
  if (qrBox && !qrBox.firstChild) {
    const qr = qrcode(0, 'M');
    qr.addData(inviteLink()); qr.make();
    qrBox.innerHTML = qr.createSvgTag({ scalable: true, margin: 0 });
  }
  if (fresh) entrance();
  tick();
}

function entrance() {
  if (calm || !window.gsap) return;
  if ($('.verdict')) {
    gsap.from('.verdict strong', { scale: 2.6, rotation: 9, opacity: 0, duration: .5, ease: 'back.out(2)' });
    gsap.from('.step', { y: 90, opacity: 0, duration: .55, stagger: .18, delay: .25, ease: 'back.out(1.6)' });
    gsap.from('.segs i.on', { scaleY: 0, duration: .25, stagger: .012, delay: .5 });
    app.querySelectorAll('[data-count]').forEach(el => {
      const o = { n: 0 };
      gsap.to(o, { n: +el.dataset.count, duration: 1, delay: .3, onUpdate: () => (el.textContent = Math.round(o.n) + (el.dataset.suffix || '')) });
    });
  } else if (state?.phase === 'vote') gsap.from('.answer', { y: 30, opacity: 0, duration: .3, stagger: { amount: .35 }, ease: 'back.out(2)', clearProps: 'transform,opacity' });
}

const inviteLink = () => `${location.origin}${location.pathname}?room=${state.code}`;

/* ───── pages and hold-to-close ───── */
function go(to) { page = to; history.pushState({ page: to }, ''); render(); }
addEventListener('popstate', e => { page = e.state?.page || ''; if (!session) render(); });

function hold(btn, on) {
  cancelAnimationFrame(holding); holding = 0;
  btn.classList.toggle('holding', on);
  const fill = btn.querySelector('i');
  if (!on) { fill.style.transform = 'scaleX(0)'; return; }
  const start = performance.now();
  const step = now => {
    if (!btn.isConnected) return;
    const k = Math.min(1, (now - start) / 1600);
    fill.style.transform = `scaleX(${k})`;
    if (k < 1) holding = requestAnimationFrame(step);
    else { holding = 0; navigator.vibrate?.(60); Keycap.click(); leave(); }
  };
  holding = requestAnimationFrame(step);
}
const held = () => $('#hold');
app.addEventListener('pointerdown', e => { const b = e.target.closest('#hold'); if (b && e.button === 0) hold(b, true); });
['pointerup', 'pointercancel', 'blur'].forEach(t => addEventListener(t, () => holding && held() && hold(held(), false)));
app.addEventListener('pointerout', e => { const b = e.target.closest('#hold'); if (b && !b.contains(e.relatedTarget)) hold(b, false); });
app.addEventListener('contextmenu', e => e.target.closest('#hold') && e.preventDefault());
app.addEventListener('keydown', e => { if (e.target.id === 'hold' && !e.repeat && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); hold(e.target, true); } });
app.addEventListener('keyup', e => { if (e.target.id === 'hold') hold(e.target, false); });

/* ───── input ───── */
app.addEventListener('click', async e => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  if (b.id === 'hold') return Keycap.click();
  Keycap.click();
  const d = b.dataset;
  if (d.hero !== undefined || d.finish !== undefined) {
    if (d.hero !== undefined) prefs.hero = +d.hero; else prefs.finish = +d.finish;
    savePrefs();
    return session ? action('look', { hero: prefs.hero, finish: prefs.finish }) : render();
  }
  if (d.vote) { session.vote = { n: state.number, choice: d.vote }; save(); navigator.vibrate?.(20); return action('vote', { choice: d.vote, number: state.number }); }
  if (d.start) { const q = $('#q'); q.value = d.start + ' '; q.focus(); return; }
  if (d.secs) return action('opt', { secs: +d.secs });
  if (d.remove) { session.mine = session.mine.filter(q => q.key !== d.remove); save(); return action('remove', { key: d.remove }); }
  switch (b.id) {
    case 'create': return enter('host', Net.newCode());
    case 'join': return enter('player', $('#code').value.toUpperCase().replace(/[^A-Z]/g, ''));
    case 'add': {
      const text = $('#q').value.replace(/\s+/g, ' ').trim();
      if (!text) { $('#q').focus(); return toast('Write a question first.'); }
      if (session.mine.length >= 20) return toast('That’s the limit: 20 questions each.');
      const key = 'q' + Date.now().toString(36);
      session.mine.push({ key, text }); save(); $('#q').value = '';
      return action('add', { key, text });
    }
    case 'swap': picking = !picking; return render();
    case 'start': return action('start');
    case 'reveal': return action('reveal');
    case 'next': return action('next', { number: state.number });
    case 'again': return action('again');
    case 'go-join': return go('join');
    case 'go-create': return go('create');
    case 'back': return history.back();
    case 'leave': return leave();
    case 'share':
      try { await navigator.clipboard.writeText(inviteLink()); toast('Invite link copied.'); } catch { toast(inviteLink()); }
  }
});
app.addEventListener('change', e => { if (e.target.id === 'waitAll') action('opt', { waitAll: e.target.checked }); });
app.addEventListener('input', e => { if (e.target.id === 'search') { search = e.target.value; render(); } });
app.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.isComposing) return;
  if (e.target.id === 'q') { e.preventDefault(); $('#add').click(); }
  if (e.target.id === 'name' || e.target.id === 'code') ($('#join') || $('#create'))?.click();
});
addEventListener('resize', () => { if (sky.dataset.w != innerWidth) render(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !link) return;
  if (isHost()) { keepAwake(); hostChanged(); } else { link.knock(); link.send({ type: 'ping' }); }
});

function tick() {
  const clock = $('#clock');
  if (state?.phase !== 'vote' || !clock) return;
  const left = Math.max(0, deadline - performance.now());
  clock.textContent = Math.ceil(left / 1000);
  clock.classList.toggle('low', left < 5000);
  $('#fuse').style.width = `${left / (state.secs * 1000) * 100}%`;
}
setInterval(tick, 100);
setInterval(() => { // host referees; players retry until heard
  if (isHost() && room && Engine.tick(room)) hostChanged();
  flush(); status();
}, 500);
setInterval(() => { if (session?.role === 'player') link.send({ type: 'ping' }); }, 8000);

document.documentElement.style.setProperty('--dither', `url(${Sky.ditherTile()})`);
if (session) { session.role === 'host' ? startHost() : startPlayer(); heard = Date.now(); }
render();
document.fonts?.ready.then(render);
