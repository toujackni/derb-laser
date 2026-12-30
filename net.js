// Deux façons de relier les téléphones, même protocole :
//  - NetLink : par internet (Android + iPhone). Direct de téléphone à téléphone si le réseau l'accepte (PeerJS),
//    sinon en passant par un serveur de messages public (MQTT), qui marche aussi en 4G
//  - LanLink : l'app Android de l'hôte sert de relais sur le Wi-Fi ou le partage de connexion (sans internet)
import { Host } from './game.js';
const token = (() => { let t; try { t = sessionStorage.derbToken; if (!t) sessionStorage.derbToken = t = rnd(); } catch { t = rnd(); } return t; })();
function rnd() { return [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join(''); }

const PRE = 'houma-royale-1-', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', MAX_PEERS = 11;
const BROKERS = window.DERB_MQTT || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const newCode = () => [...crypto.getRandomValues(new Uint32Array(4))].map(n => ABC[n % ABC.length]).join('');
const err = m => new Error(m), wait = ms => new Promise(r => setTimeout(r, ms));
// un tuyau entre l'hôte et un joueur, quel que soit le moyen de transport
class Chan {
  constructor(send, end) { this.tx = send; this.end = end; this.up = true; this.seen = Date.now(); }
  send(o) { if (this.up) try { this.tx(o); } catch {} }
  got(d) { this.seen = Date.now(); if (d && typeof d === 'object') this.ondata && this.ondata(d); }
  close() { if (this.up) { this.up = false; setTimeout(this.end, 300); } } // laisse partir le dernier message
  lost() { if (this.up) { this.up = false; this.end(); this.onclose && this.onclose(); } }
}
// ---- direct (WebRTC) ----
let libP; const lib = () => window.Peer ? Promise.resolve() : libP ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'peer.js'; s.onload = ok; s.onerror = () => { libP = null; no(err('net')); }; document.head.append(s); });
const popt = () => ({ config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] }, ...window.DERB_PEER });
const wrap = (c, end) => { const x = new Chan(o => c.open && c.send(o), end); c.on('data', d => x.got(d)); c.on('close', () => x.lost()); c.on('error', () => x.lost()); return x; };
async function peerHost(code, welcome) {
  await lib(); return new Promise((ok, no) => {
    let stop = 0, on = 0; const p = new window.Peer(PRE + code, popt()), off = () => { stop = 1; setTimeout(() => p.destroy(), 400); }, to = setTimeout(() => { if (!on) { off(); no(err('net')); } }, 15000);
    p.on('open', () => { on = 1; clearTimeout(to); ok(off); });
    p.on('error', e => { if (!on) { clearTimeout(to); off(); no(err(e.type === 'unavailable-id' ? 'taken' : 'net')); } });
    p.on('disconnected', () => { if (on && !stop) setTimeout(() => { if (!stop && !p.destroyed && p.disconnected) try { p.reconnect(); } catch {} }, 3000); });
    p.on('connection', c => welcome(wrap(c, () => { try { c.close(); } catch {} })));
  });
}
async function peerJoin(code) {
  await lib(); return new Promise((ok, no) => {
    let done = 0; const p = new window.Peer(popt()), fail = m => { if (!done) { done = 1; clearTimeout(to); p.destroy(); no(err(m)); } }, to = setTimeout(() => fail('net'), 14000);
    p.on('error', e => fail(e.type === 'peer-unavailable' ? 'nocode' : 'net'));
    p.on('open', () => { const c = p.connect(PRE + code, { reliable: true, serialization: 'json' }), x = wrap(c, () => p.destroy()); c.on('open', () => { if (!done) { done = 1; clearTimeout(to); ok(x); } }); c.on('close', () => fail('net')); });
  });
}
// ---- par serveur de messages (MQTT 3.1.1 sur WebSocket, le strict nécessaire) ----
const te = new TextEncoder(), td = new TextDecoder(), str = s => { const b = te.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function mqtt(url, topics, onmsg, onclose) {
  return new Promise((ok, no) => {
    let on = 0, buf = new Uint8Array(0), beat; const ws = new WebSocket(url, 'mqtt'); ws.binaryType = 'arraybuffer';
    const pkt = (h, body) => { const l = []; let n = body.length; do { let x = n % 128; n = n >> 7; if (n) x |= 128; l.push(x); } while (n); const o = new Uint8Array(1 + l.length + body.length); o[0] = h; o.set(l, 1); o.set(body, 1 + l.length); if (ws.readyState === 1) ws.send(o); };
    const to = setTimeout(() => ws.close(), 9000), api = { pub(t, o) { const a = str(t), b = te.encode(JSON.stringify(o)), x = new Uint8Array(a.length + b.length); x.set(a); x.set(b, a.length); pkt(0x30, x); }, close() { onclose = null; clearInterval(beat); ws.close(); } };
    ws.onopen = () => pkt(0x10, [...str('MQTT'), 4, 2, 0, 40, ...str('hr' + rnd().slice(0, 18))]);
    ws.onclose = () => { clearTimeout(to); clearInterval(beat); if (!on) no(err('net')); else onclose && onclose(); };
    ws.onmessage = e => {
      const add = new Uint8Array(e.data), all = new Uint8Array(buf.length + add.length); all.set(buf); all.set(add, buf.length); buf = all;
      for (;;) {
        let i = 1, n = 0, k = 1, b; if (buf.length < 2) return; do { if (i >= buf.length) return; b = buf[i++]; n += (b & 127) * k; k *= 128; } while (b & 128); if (buf.length < i + n) return;
        const type = buf[0] >> 4, body = buf.slice(i, i + n); buf = buf.slice(i + n);
        if (type === 2) { if (body[1]) return ws.close(); pkt(0x82, [0, 1, ...topics.flatMap(t => [...str(t), 0])]); }
        else if (type === 9) { on = 1; clearTimeout(to); beat = setInterval(() => pkt(0xc0, []), 20000); ok(api); }
        else if (type === 3) { const l = body[0] << 8 | body[1]; let d; try { d = JSON.parse(td.decode(body.slice(2 + l))); } catch { continue; } onmsg(d); }
      }
    };
  });
}
const mqHost = url => async (code, welcome) => {
  let stop = 0, m; const at = PRE + code, cs = new Map();
  const on = d => {
    if (!d || typeof d.c !== 'string' || d.c.length > 40) return; let x = cs.get(d.c);
    if (!x) { if (cs.size > 40 || d.m && d.m.t === 'bye') return; const c = d.c; x = new Chan(o => m && m.pub(at + '/c/' + c, o), () => cs.delete(c)); cs.set(c, x); welcome(x); }
    x.got(d.m);
  };
  const dial = async () => { m = await mqtt(url, [at + '/h'], on, () => { m = null; again(); }); if (stop) m.close(); }, again = () => { if (!stop) setTimeout(() => { if (!stop) dial().catch(again); }, 3000); };
  await dial(); return () => { stop = 1; setTimeout(() => m && m.close(), 500); };
};
const mqJoin = url => async code => {
  const at = PRE + code, id = rnd(); let x, hi; const first = new Promise(r => hi = r);
  const m = await mqtt(url, [at + '/c/' + id], d => { hi(); x.got(d); }, () => x.lost()); x = new Chan(o => m.pub(at + '/h', { c: id, m: o }), () => m.close());
  for (let i = 0; i < 6; i++) { x.send({ t: 'ping' }); if (await Promise.race([first.then(() => 1), wait(900)])) return x; } x.close(); throw err('nocode');
};

class NetLink {
  constructor(host, code) { this.host = host; this.code = code || ''; this.peers = new Map(); this.next = 1; }
  open() { this.drop(); return this.host ? this.serve() : this.enter(); }
  async serve() {
    for (let i = 0; i < 4; i++) {
      const code = newCode(), all = new Set(), off = new Set(); let taken = 0, dead = 0; const add = stop => dead ? stop() : off.add(stop), kill = () => { dead = 1; off.forEach(f => f()); };
      const tries = [peerHost, ...BROKERS.map(mqHost)].map(f => f(code, c => this.welcome(c, all)).then(add, e => { if (e.message === 'taken') taken = 1; throw e; }));
      try { await Promise.any(tries); } catch { kill(); if (taken) continue; throw err('net'); }
      await Promise.race([Promise.allSettled(tries), wait(2000)]); if (taken) { kill(); continue; }
      this.code = code; this.off = kill; this.beat = setInterval(() => { for (const c of all) if (Date.now() - c.seen > 15000) c.lost(); }, 3000); return;
    }
    throw err('net');
  }
  async enter() {
    // le direct est plus rapide : on lui laisse 3,5 s d'avance, puis on prend le premier qui répond
    const direct = peerJoin(this.code), relay = Promise.any(BROKERS.map(u => mqJoin(u)(this.code)));
    direct.catch(() => {}); relay.catch(() => {});
    const pick = async () => { const d = await Promise.race([direct.catch(() => null), wait(3500)]); return d || Promise.any([direct, relay]); };
    let c; try { c = await pick(); } catch { const no = (await Promise.allSettled([direct, ...[relay.catch(e => { throw (e.errors || [e]).find(x => x.message === 'nocode') || err('net'); })]])).some(r => r.reason && r.reason.message === 'nocode'); throw err(no ? 'nocode' : 'net'); }
    for (const p of [direct, relay]) p.then(x => { if (x !== c) x.close(); }, () => {});
    this.c = c; c.ondata = d => { if (d.t !== 'pong') this.onmsg(d); }; c.onclose = () => { if (this.c === c) { this.drop(); this.onclose(); } };
    c.seen = Date.now(); this.beat = setInterval(() => { if (Date.now() - c.seen > 13000) return c.lost(); c.send({ t: 'ping' }); }, 4000);
  }
  welcome(c, all) {
    let id = 0; all.add(c);
    c.ondata = d => {
      if (d.t === 'ping') c.send({ t: 'pong' });
      else if (d.t === 'join' && !id) { if (this.peers.size >= MAX_PEERS) return c.send({ t: 'err', e: 'full' }); id = this.next++; this.peers.set(id, c); c.send({ t: 'joined' }); }
      else if (d.t === 'up' && id) this.onmsg({ t: 'from', id, d: d.d });
      else if (d.t === 'bye' && id) { this.gone(id, true); id = 0; c.close(); all.delete(c); }
    };
    c.onclose = () => { all.delete(c); if (id) this.gone(id); };
  }
  gone(id, bye) { if (this.peers.delete(id)) this.onmsg({ t: 'gone', id, bye }); }
  send(o) {
    if (!this.host) return this.c && this.c.send(o);
    if (o.t === 'host') setTimeout(() => this.onmsg({ t: 'hosted', code: this.code }), 0);
    else if (o.t === 'down') { if (o.to == null) for (const c of this.peers.values()) c.send({ t: 'd', d: o.d }); else { const c = this.peers.get(o.to); if (c) c.send({ t: 'd', d: o.d }); } }
    else if (o.t === 'bye') for (const c of this.peers.values()) c.send({ t: 'hostgone' });
  }
  drop() { clearInterval(this.beat); if (this.c) { const c = this.c; this.c = null; c.close(); } if (this.off) { this.off(); this.off = null; } this.peers.clear(); }
  close() { this.drop(); }
}
let lanSink = null;
window.__lan = (k, d) => { if (lanSink) lanSink(k, d); };
class LanLink {
  constructor(ip) { this.ip = ip; }
  open() {
    return new Promise((ok, no) => {
      let up = 0;
      lanSink = (k, d) => {
        if (k === 'open') { up = 1; ok(); }
        else if (k === 'msg') { let o; try { o = JSON.parse(d); } catch { return; } this.onmsg(o); }
        else if (k === 'close') { lanSink = null; up ? this.onclose() : no(new Error('net')); }
      };
      window.DerbNative.connect(this.ip);
    });
  }
  send(o) { window.DerbNative.send(JSON.stringify(o)); }
  close() { lanSink = null; window.DerbNative.close(); }
}

export class Session {
  // on(event, data) : 'state' | 'evt' | 'code' | 'you' | 'net' | 'over'
  constructor(on) { this.on = on; this.id = 0; this.code = ''; this.dead = false; }
  async start(kind, { ip, code, name, host }) {
    this.host = host; this.name = name; this.code = code || ''; this.kind = kind;
    this.link = kind === 'lan' ? new LanLink(ip) : new NetLink(host, code);
    this.link.onmsg = d => this.recv(d); this.link.onclose = () => this.lost();
    if (kind === 'lan' && host) window.DerbNative.serve(name);
    await this.link.open(); if (this.dead) { this.link.close(); return; }
    if (host) this.game = new Host((to, d) => { if (to === null || to === 'me') this.local(d); if (to !== 'me') this.link.send({ t: 'down', to, d }); });
    const first = new Promise((ok, no) => { this.ok = ok; this.no = no; }), to = setTimeout(() => this.no(new Error('net')), 15000);
    this.hello(); try { await first; } finally { clearTimeout(to); }
  }
  hello() { this.link.send(this.host ? { t: 'host' } : { t: 'join', code: this.code }); }
  recv(d) {
    switch (d.t) {
      case 'hosted': this.code = d.code; if (!this.id) this.game.join('me', { token, name: this.name }, true); else this.game.push(); this.on('code', d.code); this.on('net', true); return this.ok();
      case 'joined': return this.link.send({ t: 'up', d: { t: 'join', token, name: this.name } });
      case 'from': return this.game && this.game.on(d.id, d.d);
      case 'gone': return this.game && this.game.gone(d.id, d.bye);
      case 'd': return this.local(d.d);
      case 'err': this.no(new Error(d.e)); if (this.id) this.finish('hostgone'); return;
      case 'hostgone': return this.finish('hostgone');
    }
  }
  local(d) {
    if (!d || this.dead) return;
    if (d.t === 'you') { this.id = d.id; this.on('you', d.id); this.on('net', true); this.ok && this.ok(); }
    else if (d.t === 'no') { this.no(new Error(d.e)); if (this.id) this.finish(d.e); }
    else if (d.t === 'state') { this.on('net', true); this.on('state', d); }
    else this.on('evt', d);
  }
  send(d) { if (this.host) this.game && this.game.on('me', d); else this.link.send({ t: 'up', d }); }
  async lost() {
    if (this.dead) return; this.on('net', false);
    if (this.host && this.kind === 'lan') return this.finish('net');
    const end = Date.now() + 40000;
    while (!this.dead && Date.now() < end) {
      try { await this.link.open(); if (this.dead) return this.link.close(); this.hello(); return; } catch { await new Promise(r => setTimeout(r, 1200)); }
    }
    this.finish('net');
  }
  finish(why) { if (this.dead) return; this.leave(); this.on('over', why); }
  leave() { this.dead = true; this.game && this.game.close(); try { this.link && this.link.send({ t: 'bye' }); this.link && this.link.close(); } catch {} if (this.kind === 'lan' && this.host) window.DerbNative.stop(); }
}
