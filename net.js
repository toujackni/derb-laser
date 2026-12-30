// Deux façons de relier les téléphones, même protocole :
//  - PeerLink : téléphone à téléphone par internet (Android + iPhone), PeerJS fait seulement les présentations
//  - LanLink : l'app Android de l'hôte sert de relais sur le Wi-Fi ou le partage de connexion (sans internet)
import { Host } from './game.js';
const token = (() => { let t; try { t = sessionStorage.derbToken; if (!t) sessionStorage.derbToken = t = rnd(); } catch { t = rnd(); } return t; })();
function rnd() { return [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join(''); }

const PRE = 'derb-laser-1-', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', MAX_PEERS = 11;
const newCode = () => [...crypto.getRandomValues(new Uint32Array(4))].map(n => ABC[n % ABC.length]).join('');
let libP; const lib = () => window.Peer ? Promise.resolve() : libP ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'peer.js'; s.onload = ok; s.onerror = () => { libP = null; no(new Error('net')); }; document.head.append(s); });
class PeerLink {
  constructor(host, code) { this.host = host; this.code = code || ''; this.peers = new Map(); this.next = 1; }
  async open() {
    this.drop(); await lib(); let last;
    for (let i = 0; i < (this.host ? 4 : 1); i++) { if (this.host) this.code = newCode(); try { return await this.dial(); } catch (e) { last = e; if (e.message !== 'taken') break; } }
    throw last;
  }
  dial() {
    return new Promise((ok, no) => {
      const opt = { ...window.DERB_PEER }, p = this.p = this.host ? new window.Peer(PRE + this.code, opt) : new window.Peer(opt); let done = 0;
      const fail = m => { if (done) return; done = 1; clearTimeout(to); if (this.p === p) this.drop(); no(new Error(m)); }, win = () => { if (!done) { done = 1; clearTimeout(to); ok(); } };
      const to = setTimeout(() => fail('net'), 20000);
      p.on('error', e => fail(e.type === 'unavailable-id' ? 'taken' : e.type === 'peer-unavailable' ? 'nocode' : 'net'));
      // le serveur de présentation peut couper : les joueurs déjà reliés continuent, on se remet en ligne pour les suivants
      p.on('disconnected', () => { if (done && this.host) setTimeout(() => { if (this.p === p && !p.destroyed && p.disconnected) try { p.reconnect(); } catch {} }, 3000); });
      if (this.host) { p.on('open', win); p.on('connection', c => this.welcome(c)); this.beat = setInterval(() => { for (const [id, x] of this.peers) if (Date.now() - x.seen > 15000) this.gone(id); }, 3000); return; }
      p.on('open', () => {
        const c = this.c = p.connect(PRE + this.code, { reliable: true, serialization: 'json' }); let seen = Date.now();
        const lost = () => { if (this.c !== c) return; this.drop(); if (done === 2) this.onclose(); else fail('net'); };
        c.on('open', () => { win(); done = 2; seen = Date.now(); this.beat = setInterval(() => { if (Date.now() - seen > 13000) return lost(); this.put(c, { t: 'ping' }); }, 4000); });
        c.on('data', d => { seen = Date.now(); if (d && typeof d === 'object' && d.t !== 'pong') this.onmsg(d); });
        c.on('close', lost); c.on('error', lost);
      });
    });
  }
  put(c, o) { try { if (c && c.open) c.send(o); } catch {} }
  welcome(c) {
    let id = 0; const bye = () => { if (id) this.gone(id); };
    c.on('data', d => {
      if (!d || typeof d !== 'object') return; const x = this.peers.get(id); if (x) x.seen = Date.now();
      if (d.t === 'ping') this.put(c, { t: 'pong' });
      else if (d.t === 'join' && !id) { if (this.peers.size >= MAX_PEERS) return this.put(c, { t: 'err', e: 'full' }); id = this.next++; this.peers.set(id, { c, seen: Date.now() }); this.put(c, { t: 'joined' }); }
      else if (d.t === 'up' && x) this.onmsg({ t: 'from', id, d: d.d });
      else if (d.t === 'bye' && x) this.gone(id, true);
    });
    c.on('close', bye); c.on('error', bye);
  }
  gone(id, bye) { const x = this.peers.get(id); if (!x) return; this.peers.delete(id); setTimeout(() => { try { x.c.close(); } catch {} }, 200); this.onmsg({ t: 'gone', id, bye }); }
  send(o) {
    if (!this.host) return this.put(this.c, o);
    if (o.t === 'host') setTimeout(() => this.onmsg({ t: 'hosted', code: this.code }), 0);
    else if (o.t === 'down') { if (o.to == null) for (const x of this.peers.values()) this.put(x.c, { t: 'd', d: o.d }); else { const x = this.peers.get(o.to); if (x) this.put(x.c, { t: 'd', d: o.d }); } }
    else if (o.t === 'bye') for (const x of this.peers.values()) this.put(x.c, { t: 'hostgone' });
  }
  drop() { clearInterval(this.beat); const p = this.p; this.p = this.c = null; this.peers.clear(); if (p) setTimeout(() => { try { p.destroy(); } catch {} }, 400); } // laisse partir le dernier message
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
    this.link = kind === 'lan' ? new LanLink(ip) : new PeerLink(host, code);
    this.link.onmsg = d => this.recv(d); this.link.onclose = () => this.lost();
    if (kind === 'lan' && host) window.DerbNative.serve(name);
    await this.link.open(); if (this.dead) { this.link.close(); return; }
    if (host) this.game = new Host((to, d) => { if (to === null || to === 'me') this.local(d); if (to !== 'me') this.link.send({ t: 'down', to, d }); });
    const first = new Promise((ok, no) => { this.ok = ok; this.no = no; }), to = setTimeout(() => this.no(new Error('net')), 12000);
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
