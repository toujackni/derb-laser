// Règles du jeu. Tourne chez l'hôte : c'est lui qui valide tirs, dégâts, scores.
import { BINS, distance, normalize } from './color.js';
import { ARMS, SPOTS, ROUND, damage, lootAt } from './arms.js';
export const MAX = 12, HP = 100, ARMOR = 50, MEDS = 3, HEAL = 50, REFILL = 60000, RESPAWN = 6000, SHIELD = 2000, CLOSE = .38, SAME = .42;
export const SIZE = { solo: 1, duo: 2, squad: 4 };
const clean = s => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 12);

export class Host {
  constructor(out) { this.out = out; this.p = []; this.ph = 'lobby'; this.mode = 'solo'; this.dur = 10; this.lives = 1; this.spots = []; this.seed = 1; this.out_ = 0; this.endAt = 0; this.next = 1; this.timers = new Set(); this.gid = 0; }
  later(fn, ms) { const g = this.gid, t = setTimeout(() => { this.timers.delete(t); if (g === this.gid) fn(); }, ms); this.timers.add(t); }
  state() {
    return { t: 'state', ph: this.ph, mode: this.mode, dur: this.dur, lives: this.lives, seed: this.seed, left: Math.max(0, this.endAt - Date.now()), issue: this.issue(),
      players: this.p.map(p => ({ id: p.id, name: p.name, team: p.team, sig: p.sig, hp: p.hp, ar: p.ar, med: p.med, out: p.out, alive: p.alive, back: p.alive ? 0 : Math.max(0, p.backAt - Date.now()), k: p.k, d: p.d, on: p.on, ready: p.ready, host: p.host })) };
  }
  push() { this.out(null, this.state()); }
  // renvoie ce qui empêche de lancer la partie, ou null
  issue() {
    if (this.ph !== 'lobby') return null;
    if (this.p.length < 2) return { k: 'need2' };
    const w = this.p.find(p => !p.ready); if (w) return { k: 'notready', a: w.name };
    if (new Set(this.p.map(p => p.team)).size < 2) return { k: 'needteams' };
    if (this.p.length > 2) { const s = this.p.find(p => !p.sig); if (s) return { k: 'needscan', a: s.name }; }
    return null;
  }
  // deux adversaires habillés presque pareil
  clash() {
    if (this.p.length < 3) return null; let b = null, bd = CLOSE;
    for (const x of this.p) for (const y of this.p) if (x.id < y.id && x.team !== y.team && x.sig && y.sig) { const d = distance(x.sig, y.sig); if (d < bd) { bd = d; b = { a: x.name, b: y.name }; } }
    return b;
  }
  deal() {
    const z = SIZE[this.mode], n = z === 1 ? 0 : Math.max(2, Math.ceil(this.p.length / z));
    this.p.forEach((p, i) => p.team = z === 1 ? p.id : i % n + 1);
  }
  join(conn, d, host = false) {
    const token = String(d.token || '').slice(0, 40); if (!token) return;
    let p = this.p.find(p => p.token === token);
    if (p) { p.conn = conn; p.on = true; if (!p.host) p.ready = false; }
    else {
      if (this.ph !== 'lobby') return this.out(conn, { t: 'no', e: 'started' });
      if (this.p.length >= MAX) return this.out(conn, { t: 'no', e: 'full' });
      let name = clean(d.name) || 'Joueur ' + this.next, base = name, i = 2;
      while (this.p.some(q => q.name === name)) name = base.slice(0, 10) + ' ' + i++;
      p = { id: this.next++, token, conn, name, team: 0, sig: null, hp: HP, ar: 0, med: 0, own: new Set(['pistol']), out: 0, alive: true, backAt: 0, shield: 0, k: 0, d: 0, last: 0, on: true, ready: false, host };
      this.p.push(p); this.deal();
    }
    this.out(conn, { t: 'you', id: p.id }); this.push();
  }
  gone(conn, bye) {
    const p = this.p.find(p => p.conn === conn); if (!p) return;
    p.on = false; p.conn = null; p.ready = false;
    const drop = () => { if (this.ph === 'lobby' && !p.on) { this.p = this.p.filter(q => q !== p); this.deal(); this.push(); } };
    // écran verrouillé ou réseau coupé : on garde sa place 25 s
    if (this.ph === 'lobby') { if (bye) return drop(); this.later(drop, 25000); }
    this.push();
    if (this.ph === 'play') this.later(() => this.alone(), 20000);
  }
  alone() { if (this.ph === 'play' && new Set(this.p.filter(p => p.on).map(p => p.team)).size < 2) this.end(); else if (this.lives) this.last(); }
  on(conn, d) {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'join') return this.join(conn, d);
    const me = this.p.find(p => p.conn === conn && conn != null); if (!me) return;
    const lobby = this.ph === 'lobby';
    switch (d.t) {
      case 'ready': me.ready = !!d.v; return this.push();
      case 'scan': {
        const p = this.p.find(p => p.id === d.id);
        if (!lobby || !p || !Array.isArray(d.sig) || d.sig.length !== BINS || !d.sig.every(v => Number.isFinite(v) && v >= 0 && v <= 1)) return;
        p.sig = normalize(d.sig).map(v => +v.toFixed(3)); return this.push();
      }
      case 'team': {
        const z = SIZE[this.mode], n = Math.max(2, Math.ceil(this.p.length / z)), p = this.p.find(p => p.id === d.id);
        if (!lobby || z === 1 || !p || (p !== me && !me.host)) return;
        for (let i = 1; i <= n; i++) { const t = (p.team - 1 + i) % n + 1; if (t === p.team || this.p.filter(q => q.team === t).length < z) { p.team = t; break; } }
        return this.push();
      }
      case 'mode': if (lobby && me.host && Object.hasOwn(SIZE, d.v)) { this.mode = d.v; this.deal(); this.push(); } return;
      case 'dur': if (lobby && me.host && [5, 10, 15].includes(d.v)) { this.dur = d.v; this.push(); } return;
      case 'lives': if (lobby && me.host && [0, 1].includes(d.v)) { this.lives = d.v; this.push(); } return;
      case 'loot': return this.loot(me, d);
      case 'heal': if (this.ph === 'play' && me.alive && me.med > 0 && me.hp < HP) { me.med--; me.hp = Math.min(HP, me.hp + HEAL); this.push(); } return;
      case 'start': if (lobby && me.host && !this.issue()) this.start(); return;
      case 'again': if (this.ph === 'end' && me.host) { this.ph = 'lobby'; this.p = this.p.filter(p => p.on); this.deal2(); this.push(); } return;
      case 'shot': return this.shot(me, d);
    }
  }
  // garde les équipes au match suivant, sauf si quelqu'un est parti
  deal2() { if (SIZE[this.mode] > 1 && new Set(this.p.map(p => p.team)).size < 2) this.deal(); }
  start() {
    this.gid++; this.ph = 'count'; this.endAt = Date.now() + 5000;
    for (const p of this.p) Object.assign(p, { hp: HP, ar: 0, med: 0, own: new Set(['pistol']), out: 0, alive: true, backAt: 0, k: 0, d: 0, shield: 0, last: 0 });
    this.spots = []; this.out_ = 0; this.seed = 1 + Math.floor(Math.random() * 2 ** 31);
    this.push();
    this.later(() => { this.ph = 'play'; this.endAt = Date.now() + this.dur * 60000; this.push(); this.later(() => this.end(), this.dur * 60000); }, 5000);
  }
  shot(me, d) {
    const now = Date.now(), v = this.p.find(p => p.id === d.id), w = Object.hasOwn(ARMS, d.w) && me.own.has(d.w) ? d.w : 'pistol';
    // marge sur la cadence : le réseau peut regrouper deux messages
    if (this.ph !== 'play' || !v || !me.alive || !v.alive || v.team === me.team || now - me.last < ARMS[w].rate * .35) return;
    me.last = now;
    if (now < v.shield) return this.out(me.conn, { t: 'blocked', id: v.id });
    const n = damage(w, !!d.head, Math.max(0, Math.min(1, +d.far || 0))), a = Math.min(v.ar, n); v.ar -= a; v.hp = Math.max(0, v.hp - (n - a));
    if (v.hp) return this.out(null, { t: 'hit', by: me.id, to: v.id, hp: v.hp, ar: v.ar, n, head: !!d.head });
    v.alive = false; v.d++; me.k++; v.out = ++this.out_; v.backAt = this.lives ? 0 : now + RESPAWN;
    this.out(null, { t: 'down', by: me.id, to: v.id, n, w, head: !!d.head }); this.push();
    if (this.lives) return this.last();
    this.later(() => { if (this.ph !== 'play') return; Object.assign(v, { alive: true, hp: HP, ar: 0, med: 0, own: new Set(['pistol']), shield: Date.now() + SHIELD }); this.push(); }, RESPAWN);
  }
  // une seule vie : le match s'arrête quand il ne reste qu'une équipe debout
  last() { if (new Set(this.p.filter(p => p.alive && (p.on || p.host)).map(p => p.team)).size < 2) this.later(() => this.end(), 2500); }
  // Butin : un objet réel est reconnu par son type et sa couleur. Une fois ramassé, il est vide pour tout le monde pendant 1 min.
  loot(me, d) {
    if (this.ph !== 'play' || !me.alive || !Object.hasOwn(SPOTS, d.c) || !Array.isArray(d.sig) || d.sig.length !== BINS || !d.sig.every(v => Number.isFinite(v) && v >= 0 && v <= 1)) return;
    const now = Date.now(), c = +d.c, sig = normalize(d.sig).map(v => +v.toFixed(3)); this.spots = this.spots.filter(s => s.until > now);
    if (this.spots.some(s => s.c === c && distance(s.sig, sig) < SAME)) return this.out(me.conn, { t: 'empty' });
    if (now - (me.lootAt || 0) < 400) return;
    // le joueur dit quelle rotation il voyait ; une de décalage est normale au moment du changement
    const cur = Math.floor((this.dur * 60000 - (this.endAt - now)) / ROUND), n = Number.isInteger(d.n) && d.n >= 0 && Math.abs(d.n - cur) < 2 ? d.n : cur, item = lootAt(this.seed, c, n);
    if (item === 'med' ? me.med >= MEDS : item === 'armor' && me.ar >= ARMOR) return this.out(me.conn, { t: 'full', item });
    if (item === 'med') me.med++; else if (item === 'armor') me.ar = ARMOR; else if (item !== 'ammo') me.own.add(item.slice(2));
    me.lootAt = now;
    this.spots.push({ c, sig, until: now + REFILL }); if (this.spots.length > 40) this.spots.shift();
    this.out(me.conn, { t: 'loot', item }); this.push(); this.out(null, { t: 'spots', l: this.spots.map(s => ({ c: s.c, sig: s.sig, left: s.until - now })) });
  }
  end() { if (this.ph !== 'play') return; this.gid++; this.timers.forEach(clearTimeout); this.timers.clear(); this.ph = 'end'; this.endAt = 0; this.push(); }
  close() { this.gid++; this.timers.forEach(clearTimeout); this.timers.clear(); }
}
export function ranking(st) {
  const g = new Map();
  for (const p of st.players) { if (!g.has(p.team)) g.set(p.team, { team: p.team, k: 0, d: 0, up: 0, out: 0, players: [] }); const t = g.get(p.team); t.k += p.k; t.d += p.d; t.up += p.alive ? 1 : 0; t.out = Math.max(t.out, p.out); t.players.push(p); }
  // une vie : d'abord ceux qui sont debout, puis ceux tombés le plus tard. Sinon : le plus d'éliminations.
  const kd = (a, b) => b.k - a.k || a.d - b.d, by = st.lives ? (a, b) => (b.up > 0) - (a.up > 0) || (a.up ? b.up - a.up || kd(a, b) : b.out - a.out) : kd;
  const r = [...g.values()].sort(by); r.forEach(t => t.players.sort(kd)); r.forEach((t, i) => t.rank = i && by(r[i - 1], t) === 0 ? r[i - 1].rank : i + 1); return r;
}
