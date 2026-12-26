// Serverless rooms. The host's browser is the referee; public MQTT relays only carry sealed messages.
const Net = (() => {
  const te = new TextEncoder(), td = new TextDecoder();
  const hex = a => Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
  const b64 = a => { let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const rand = n => nacl.randomBytes(n);
  const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const newCode = () => Array.from(rand(6), b => ABC[b % ABC.length]).join('');

  // smallest useful MQTT 3.1.1 client: connect, subscribe, publish (QoS 0), ping
  function mqtt(url, topics, onMessage, onState) {
    let ws, ping, retry, closed = false, ready = false, buf = new Uint8Array(0);
    const str = s => { const b = te.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
    function packet(type, head, body = new Uint8Array(0)) {
      let n = head.length + body.length; const len = [];
      do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; len.push(d); } while (n);
      const out = new Uint8Array(1 + len.length + head.length + body.length);
      out.set([type, ...len, ...head]); out.set(body, 1 + len.length + head.length);
      if (ws.readyState === 1) ws.send(out);
    }
    function read(chunk) {
      const joined = new Uint8Array(buf.length + chunk.length); joined.set(buf); joined.set(chunk, buf.length); buf = joined;
      for (;;) {
        let len = 0, mul = 1, i = 1;
        do { if (i >= buf.length) return; len += (buf[i] & 127) * mul; mul *= 128; } while (buf[i++] & 128);
        if (buf.length < i + len) return;
        const type = buf[0] >> 4, body = buf.slice(i, i + len);
        buf = buf.slice(i + len);
        if (type === 2 && body[1] === 0) { // accepted
          topics.forEach((t, k) => packet(0x82, [0, k + 1, ...str(t), 0]));
        } else if (type === 9) { if (!ready) { ready = true; onState(true); } }
        else if (type === 3) { const tl = body[0] << 8 | body[1]; onMessage(td.decode(body.subarray(2, 2 + tl)), td.decode(body.subarray(2 + tl))); }
      }
    }
    function open() {
      buf = new Uint8Array(0);
      try { ws = new WebSocket(url, 'mqtt'); } catch { retry = setTimeout(open, 4000); return; }
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => packet(0x10, [...str('MQTT'), 4, 2, 0, 40, ...str('cc' + hex(rand(8)))]);
      ws.onmessage = e => read(new Uint8Array(e.data));
      ws.onclose = () => { clearInterval(ping); ready = false; if (!closed) { onState(false); retry = setTimeout(open, 2000); } };
      clearInterval(ping);
      ping = setInterval(() => packet(0xc0, []), 20000);
    }
    open();
    return {
      get ready() { return ready; },
      publish(topic, text) { if (ready) packet(0x30, str(topic), te.encode(text)); },
      close() { closed = true; clearInterval(ping); clearTimeout(retry); try { ws.close(); } catch {} },
    };
  }

  const roomKeys = code => {
    const h = tag => nacl.hash(te.encode(`crowdctrl/${tag}/${code}`));
    return { base: 'crowdctrl/v1/' + hex(h('topic').subarray(0, 16)), key: h('key').subarray(0, 32) };
  };
  const seal = (obj, key) => { const n = rand(24); return JSON.stringify({ n: b64(n), c: b64(nacl.secretbox(te.encode(JSON.stringify(obj)), n, key)) }); };
  const open = (text, key) => {
    const { n, c } = JSON.parse(text), plain = nacl.secretbox.open(unb64(c), unb64(n), key);
    return plain && JSON.parse(td.decode(plain));
  };
  const idOf = boxPublic => hex(nacl.hash(boxPublic)).slice(0, 10);

  function identity(saved) {
    const box = saved ? nacl.box.keyPair.fromSecretKey(unb64(saved)) : nacl.box.keyPair();
    return { box, id: idOf(box.publicKey), secret: b64(box.secretKey) };
  }

  // Host side. onAction(id, message) may throw a sentence for that player.
  function host({ code, secret, getView, onAction, onLink }) {
    const { base, key } = roomKeys(code);
    const me = identity(secret.box);
    const sign = secret.sign ? nacl.sign.keyPair.fromSecretKey(unb64(secret.sign)) : nacl.sign.keyPair();
    const shared = new Map();
    let links = [], last = 0, pending = null, version = 0;
    const send = (topic, obj) => { const text = seal(obj, key); links.forEach(l => l.publish(topic, text)); };
    function sendState() {
      clearTimeout(pending); pending = null; last = Date.now();
      // signed, so a player who knows the room code still can't pose as the host
      const signed = nacl.sign(te.encode(JSON.stringify({ v: Date.now() * 100 + (version++ % 100), box: b64(me.box.publicKey), state: getView() })), sign.secretKey);
      send(base + '/state', { sign: b64(sign.publicKey), body: b64(signed) });
    }
    const publish = () => { if (!pending) pending = setTimeout(sendState, Math.max(0, 400 - (Date.now() - last))); };
    function receive(topic, text) {
      try {
        const m = open(text, key);
        if (!m) return;
        if (m.knock) return publish();
        const pk = unb64(m.pk), id = idOf(pk);
        let k = shared.get(id);
        if (!k) shared.set(id, k = nacl.box.before(pk, me.box.secretKey));
        const plain = nacl.box.open.after(unb64(m.c), unb64(m.n), k);
        if (!plain) return;
        onAction(id, JSON.parse(td.decode(plain)), error => send(base + '/p/' + id, { error }));
      } catch (e) { console.warn('ignored message', e); }
    }
    links = window.CTRL_BROKERS.map(url => mqtt(url, [base + '/host'], receive, up => { onLink(links.some(l => l.ready)); if (up) publish(); }));
    const beat = setInterval(publish, 3000);
    return {
      publish, secret: { box: me.secret, sign: b64(sign.secretKey) }, id: me.id,
      close(gone) { clearInterval(beat); clearTimeout(pending); if (gone) send(base + '/state', { closed: true }); setTimeout(() => links.forEach(l => l.close()), 200); },
    };
  }

  // Player side.
  function join({ code, secret, pinned, onState, onError, onClosed, onLink, onPin }) {
    const { base, key } = roomKeys(code);
    const me = identity(secret);
    let link, at = 0, hostKey = null, lastHeard = Date.now(), version = 0;
    function receive(topic, text) {
      try {
        const m = open(text, key);
        if (!m) return;
        if (topic.endsWith('/state')) {
          if (m.closed) return onClosed();
          pinned ||= (onPin(m.sign), m.sign);
          if (m.sign !== pinned) return;
          const plain = nacl.sign.open(unb64(m.body), unb64(pinned));
          if (!plain) return;
          const d = JSON.parse(td.decode(plain));
          if (d.v <= version) return;
          version = d.v; lastHeard = Date.now();
          hostKey = nacl.box.before(unb64(d.box), me.box.secretKey);
          onState(d.state);
        } else if (m.error) onError(m.error);
      } catch (e) { console.warn('ignored message', e); }
    }
    const knock = () => link.publish(base + '/host', seal({ knock: 1 }, key));
    function connect() {
      link?.close(); lastHeard = Date.now();
      const l = link = mqtt(window.CTRL_BROKERS[at % window.CTRL_BROKERS.length], [base + '/state', base + '/p/' + me.id], receive,
        up => { if (l !== link) return; onLink(up); if (up) knock(); });
    }
    connect();
    const watch = setInterval(() => {
      if (Date.now() - lastHeard < 9000) return;
      at++; connect(); // that relay is quiet: try the next one
    }, 3000);
    return {
      id: me.id, secret: me.secret, knock,
      send(obj) {
        if (!hostKey) return;
        const n = rand(24), c = nacl.box.after(te.encode(JSON.stringify(obj)), n, hostKey);
        link.publish(base + '/host', seal({ pk: b64(me.box.publicKey), n: b64(n), c: b64(c) }, key));
      },
      close() { clearInterval(watch); link.close(); },
    };
  }

  return { newCode, host, join };
})();
