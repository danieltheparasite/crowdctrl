// Game rules. Runs in the host's browser (and in Node for tests).
const Engine = (() => {
  const MAX_PLAYERS = 150, MAX_EACH = 20, MAX_QUESTIONS = 300, AWAY_MS = 30000;
  const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  const int = (v, n) => ((Number(v) | 0) % n + n) % n;

  const create = code => ({ code, phase: 'lobby', players: [], qs: [], queue: [], i: 0, cur: null, history: [], waitAll: true, secs: 20, host: null });
  const find = (r, id) => r.players.find(p => p.i === id);
  const here = r => r.players.filter(p => p.on);
  const reset = p => Object.assign(p, { b: 0, v: 0, w: 0, t: 0, c: 0 }); // blamed, votes received, with-crowd, vote time, votes cast

  function startVote(r) {
    r.phase = 'vote';
    const ids = here(r).map(p => p.i);
    r.cur = { text: r.queue[r.i].text, options: ids, votes: {}, start: Date.now(), ends: Date.now() + r.secs * 1000, tally: null };
  }

  function reveal(r) {
    const q = r.cur;
    q.tally = Object.fromEntries(q.options.map(id => [id, 0]));
    for (const id of Object.values(q.votes)) q.tally[id]++;
    const top = Math.max(0, ...Object.values(q.tally)), total = Object.keys(q.votes).length;
    const winners = q.options.filter(id => top && q.tally[id] === top);
    for (const p of r.players) {
      p.v += q.tally[p.i] || 0;
      if (winners.includes(p.i)) p.b++;
      if (winners.includes(q.votes[p.i])) p.w++;
    }
    r.history.push({ q: q.text, who: winners.map(id => find(r, id).n), top, total });
    r.phase = 'results';
  }

  // Moves on when nobody is left to wait for. Returns true if anything changed.
  function tick(r, now = Date.now()) {
    let changed = false;
    for (const p of r.players) if (p.on && p.i !== r.host && now - p.seen > AWAY_MS) { p.on = false; changed = true; }
    if (r.phase === 'vote') {
      const q = r.cur, waiting = here(r).filter(p => q.options.includes(p.i) && !(p.i in q.votes));
      if ((!waiting.length && Object.keys(q.votes).length) || (now >= q.ends && !r.waitAll)) { reveal(r); changed = true; }
    }
    return changed;
  }

  // Applies one message from a player. Throws a sentence to show them.
  function act(r, id, m) {
    let p = find(r, id);
    if (m.type === 'join') {
      if (p) { p.on = true; p.seen = Date.now(); return; }
      const n = clean(m.name, 14);
      if (!n) throw 'Type your name first.';
      if (r.players.length >= MAX_PLAYERS) throw 'This room is full.';
      if (r.players.some(o => o.n.toLowerCase() === n.toLowerCase())) throw 'Someone already has that name. Try another.';
      p = reset({ i: id, n, h: int(m.hero, 12), f: int(m.finish, 4), on: true, seen: Date.now(), q: 0, s: 0 });
      r.players.push(p);
      r.host ||= id;
      return;
    }
    if (!p) throw 'Join the room first.';
    p.seen = Date.now(); p.on = true;
    const host = () => { if (id !== r.host) throw 'Only the host can do that.'; };
    const lobby = () => { if (r.phase !== 'lobby') throw 'The game is already running.'; };
    switch (m.type) {
      case 'ping': break;
      case 'leave':
        if (r.phase === 'lobby') { r.players.splice(r.players.indexOf(p), 1); r.qs = r.qs.filter(q => q.by !== id); }
        else { p.on = false; p.seen = 0; }
        break;
      case 'look': p.h = int(m.hero, 12); p.f = int(m.finish, 4); break;
      case 'add': {
        lobby();
        const text = clean(m.text, 100);
        if (!text) throw 'Write a question first.';
        if (p.q >= MAX_EACH) throw `That's the limit: ${MAX_EACH} questions each.`;
        if (r.qs.length >= MAX_QUESTIONS) throw 'The question pile is full.';
        r.qs.push({ by: id, key: m.key, text }); p.q++;
        break;
      }
      case 'remove': {
        lobby();
        const at = r.qs.findIndex(q => q.by === id && q.key === m.key);
        if (at >= 0) { r.qs.splice(at, 1); p.q--; }
        break;
      }
      case 'opt':
        host();
        if ('waitAll' in m) r.waitAll = !!m.waitAll;
        if ([20, 30, 60].includes(m.secs)) r.secs = m.secs;
        break;
      case 'start': {
        host(); lobby();
        if (here(r).length < 2) throw 'You need at least 2 players.';
        if (!r.qs.length) throw 'Add at least one question first.';
        const list = [...r.qs];
        for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
        r.queue = list; r.i = 0; r.history = []; r.players.forEach(reset);
        startVote(r);
        break;
      }
      case 'vote': {
        const q = r.cur;
        if (r.phase !== 'vote' || m.number !== r.i + 1) throw 'Voting is closed.';
        if (!q.options.includes(id)) throw "You're in from the next question.";
        if (id in q.votes) break;
        if (Date.now() > q.ends && !r.waitAll) throw 'Time is up.';
        if (!q.options.includes(m.choice)) throw 'Pick a player.';
        q.votes[id] = m.choice; p.c++; p.t += Date.now() - q.start;
        break;
      }
      case 'reveal': host(); if (r.phase === 'vote') reveal(r); break;
      case 'next':
        host();
        if (r.phase !== 'results' || m.number !== r.i + 1) break;
        if (++r.i < r.queue.length) startVote(r); else r.phase = 'end';
        break;
      case 'again':
        host();
        if (r.phase !== 'end' && r.phase !== 'results') break;
        r.phase = 'lobby'; r.qs = []; r.queue = []; r.players.forEach(o => { o.q = 0; reset(o); });
        break;
      default: throw 'Unknown action.';
    }
    tick(r);
  }

  // What everyone is allowed to see. No question authors, no record of who voted for whom.
  function view(r) {
    const s = {
      code: r.code, phase: r.phase, host: r.host, waitAll: r.waitAll, secs: r.secs, pile: r.qs.length,
      // question counts stay private, and voting habits are only shared once the game is over
      players: r.players.map(({ seen, q, w, t, c, ...p }) => (r.phase === 'end' ? { ...p, w, t, c } : p)),
    };
    if (r.phase === 'vote' || r.phase === 'results') {
      Object.assign(s, { question: r.cur.text, number: r.i + 1, total: r.queue.length, options: r.cur.options });
      if (r.phase === 'vote') Object.assign(s, { voted: Object.keys(r.cur.votes), msLeft: Math.max(0, r.cur.ends - Date.now()) });
      else s.tally = r.cur.tally;
    }
    if (r.phase === 'end') s.history = r.history.slice(-40);
    return s;
  }
  return { create, act, tick, view };
})();
if (typeof module !== 'undefined') module.exports = Engine;
