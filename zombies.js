// Mode seul contre les zombies : ils sont placés autour du joueur et restent en place quand il tourne le téléphone.
import { Host, ARMOR } from './game.js';
import { ARMS, damage, ORDER, shade, FACES } from './arms.js';

// ---- règles : le même arbitre que le multijoueur, avec un seul joueur ----
export class Solo extends Host {
  constructor(out) { super(out); this.mode = 'zombie'; this.dur = 600; this.wave = 0; }
  issue() { return null; }
  deal() { this.p.forEach(p => p.team = 1); }
  last() {}
  state() { return { ...super.state(), wave: this.wave }; }
  on(conn, d) {
    const me = this.p[0]; if (!me) return super.on(conn, d); const play = this.ph === 'play' && me.alive;
    if (d.t === 'kill') { if (play) { me.k++; this.push(); } }
    else if (d.t === 'wave') { if (play) { this.wave = d.v; this.push(); } }
    else if (d.t === 'aid') { if (play) { me.med = Math.min(3, me.med + 1); this.push(); } }
    else if (d.t === 'bite') {
      if (!play) return; const a = Math.min(me.ar, d.n); me.ar -= a; me.hp = Math.max(0, me.hp - (d.n - a));
      if (!me.hp) { me.alive = false; me.d = 1; this.later(() => this.end(), 2200); } this.push();
    }
    else if (d.t !== 'shot') super.on(conn, d);
  }
  start() { this.wave = 0; super.start(); }
}

// ---- direction du téléphone ----
const D = Math.PI / 180, B = { r: [1, 0, 0], u: [0, 0, 1], f: [0, 1, 0] };
export const look = { gyro: false, yaw: 0, pitch: 0 };
function orient(e) {
  if (e.alpha == null || e.beta == null) return; look.gyro = true;
  const [a, b, c] = [e.alpha * D, e.beta * D, e.gamma * D], [cA, sA, cB, sB, cG, sG] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)];
  const X = [cA * cG - sA * sB * sG, cG * sA + cA * sB * sG, -cB * sG], Y = [-cB * sA, cA * cB, sB], Z = [cA * sG + cG * sA * sB, sA * sG - cA * cG * sB, cB * cG];
  const s = ((window.screen.orientation && window.screen.orientation.angle) ?? window.orientation ?? 0) * D, cs = Math.cos(s), sn = Math.sin(s);
  B.r = X.map((v, i) => cs * v - sn * Y[i]); B.u = X.map((v, i) => sn * v + cs * Y[i]); B.f = Z.map(v => -v);
}
export async function gyro() { // iPhone : à appeler depuis un appui
  try { const O = window.DeviceOrientationEvent; if (O && O.requestPermission && await O.requestPermission() !== 'granted') return; } catch { return; }
  removeEventListener('deviceorientation', orient); addEventListener('deviceorientation', orient);
}
export function drag(dx, dy) { // sans capteur : on glisse le doigt
  if (look.gyro) return; look.yaw += dx * .005; look.pitch = Math.max(-.6, Math.min(.6, look.pitch + dy * .004)); const [y, p] = [look.yaw, look.pitch], [sy, cy, sp, cp] = [Math.sin(y), Math.cos(y), Math.sin(p), Math.cos(p)];
  B.f = [sy * cp, cy * cp, sp]; B.r = [cy, -sy, 0]; B.u = [-sy * sp, -cy * sp, cp];
}
const dot = (a, x, y, z) => a[0] * x + a[1] * y + a[2] * z, heading = () => Math.atan2(B.f[0], B.f[1]);

// ---- zombies ----
const EYE = 1.5, SKIN = '#86b35c', DARK = '#1c0d10';
const KIND = { walker: { hp: 54, v: .62, s: 1, bite: 9, shirt: ['#6b5a8a', '#8a5a3c', '#3f6f86'] }, runner: { hp: 36, v: 1.35, s: .93, bite: 6, shirt: ['#d3202f'] }, tank: { hp: 230, v: .42, s: 1.28, bite: 20, shirt: ['#3b3642'] } };
export class Horde {
  constructor(on) { this.on = on; this.z = []; this.wave = 0; this.left = 0; this.rest = 1.5; this.next = 0; }
  get alive() { return this.z.filter(z => !z.dead).length + this.left; }
  begin() { this.wave++; this.left = 2 + this.wave * 2; this.next = 0; this.on('wave', this.wave); }
  spawn() {
    const w = this.wave, r = Math.random(), kind = w >= 4 && r < .08 + w * .01 ? 'tank' : w >= 2 && r < .22 + w * .03 ? 'runner' : 'walker', K = KIND[kind];
    // vague 1 devant, puis de plus en plus sur les côtés et derrière
    const spread = Math.min(Math.PI, .7 + (w - 1) * .55), a = heading() + (Math.random() * 2 - 1) * spread, d = 9 + Math.random() * 4;
    this.z.push({ kind, K, x: Math.sin(a) * d, y: Math.cos(a) * d, hp: K.hp + (kind === 'tank' ? 0 : (w - 1) * 4), v: K.v * (.85 + Math.random() * .3) * (1 + Math.min(.5, w * .04)), ph: Math.random() * 6, shirt: K.shirt[Math.floor(Math.random() * K.shirt.length)], bite: 0, hit: 0, dead: 0 });
  }
  step(dt, now) {
    if (this.rest > 0) { this.rest -= dt; if (this.rest <= 0) this.begin(); return this.clean(now); }
    const cap = Math.min(11, 3 + this.wave); this.next -= dt;
    if (this.left && this.next <= 0 && this.z.filter(z => !z.dead).length < cap) { this.left--; this.spawn(); this.next = Math.max(.5, 2.1 - this.wave * .15); if (Math.random() < .5) this.on('groan'); }
    for (const z of this.z) {
      if (z.dead) continue; const d = Math.hypot(z.x, z.y), stop = 1.25 * z.K.s;
      if (d > stop) { const k = Math.min(d - stop, z.v * dt * (now - z.hit < 160 ? .2 : 1)) / d; z.x -= z.x * k; z.y -= z.y * k; z.ph += dt * z.v * 5.2; z.bite = Math.max(z.bite, .5); }
      else if ((z.bite -= dt) <= 0) { z.bite = 1.25; z.lunge = now; this.on('bite', z.K.bite); }
      for (const o of this.z) if (o !== z && !o.dead) { const dx = z.x - o.x, dy = z.y - o.y, q = Math.hypot(dx, dy); if (q > .01 && q < .75) { z.x += dx / q * dt * .6; z.y += dy / q * dt * .6; } }
    }
    this.clean(now); if (!this.left && !this.z.some(z => !z.dead)) { this.rest = 5; this.on('clear', this.wave); }
  }
  clean(now) { this.z = this.z.filter(z => !z.dead || now - z.dead < 900); }
  cam(x, y, h) { const z = h - EYE; return [dot(B.r, x, y, z), dot(B.u, x, y, z), dot(B.f, x, y, z)]; }
  // zombie sous le viseur ; tol = marge en pixels
  under(f, tol = 6) {
    let best = null; for (const z of this.z) {
      if (z.dead) continue; const s = z.K.s, h = this.cam(z.x, z.y, 1.58 * s), m = this.cam(z.x, z.y, .72 * s); if (m[2] < .4) continue;
      const k = f / h[2], hx = h[0] * k, hy = h[1] * k, hr = .19 * s * k + tol * .5, q = f / m[2], head = Math.hypot(hx, hy) < hr, body = Math.abs(m[0] * q) < .3 * s * q + tol && Math.abs(m[1] * q) < .74 * s * q + tol * .5;
      if ((head || body) && (!best || m[2] < best.d)) best = { z, head, d: m[2] };
    } return best;
  }
  shoot(w, f, now) {
    const wide = ARMS[w].wide, hits = []; if (wide) { for (const z of this.z) { if (z.dead) continue; const m = this.cam(z.x, z.y, 1.1 * z.K.s); if (m[2] > .4 && Math.abs(m[0] / m[2]) < .13 + .35 / m[2] && Math.abs(m[1] / m[2]) < .16 + .8 / m[2]) hits.push({ z, head: false, d: m[2] }); } } else { const u = this.under(f, 13); if (u) hits.push(u); }
    let kill = null, n = 0, head = false; for (const h of hits) { const v = damage(w, h.head, 1.34 / h.d); h.z.hp -= v; h.z.hit = now; n = Math.max(n, v); head ||= h.head; if (h.z.hp <= 0) { h.z.dead = now; kill = h.z; this.on('kill', h.z); } }
    return hits.length ? { n, head, kill } : null;
  }
  draw(g, f, cx, cy, now) {
    for (const z of [...this.z].sort((a, b) => Math.hypot(b.x, b.y) - Math.hypot(a.x, a.y))) {
      const s = z.K.s, d = Math.hypot(z.x, z.y) || 1, fx = -z.x / d, fy = -z.y / d; if (this.cam(z.x, z.y, 1)[2] < .3) continue;
      const fall = z.dead ? Math.min(1, (now - z.dead) / 380) : 0, tilt = -1.5 * fall * fall, lunge = z.lunge && now - z.lunge < 300 ? Math.sin((now - z.lunge) / 300 * Math.PI) * .28 : 0, ct = Math.cos(tilt), st = Math.sin(tilt);
      // ombre au sol
      const o = this.cam(z.x, z.y, .02); if (o[2] > .5) { const q = f / o[2]; g.fillStyle = '#1c0d1055'; g.beginPath(); g.ellipse(cx + o[0] * q, cy - o[1] * q, .42 * s * q, .11 * s * q, 0, 0, 7); g.fill(); }
      const sw = Math.sin(z.ph), hit = now - z.hit < 90, faces = [];
      const parts = [
        [-.11, .43, 0, .17, .86, .19, '#3f4a5c', .86, sw * .5], [.11, .43, 0, .17, .86, .19, '#4a5568', .86, -sw * .5], [0, 1.13, 0, .46, .58, .26, z.shirt], [.1, .95, .131, .16, .2, .01, SKIN],
        [0, 1.6, .03, .26, .3, .27, SKIN], [0, 1.77, 0, .28, .08, .3, DARK], [-.065, 1.63, .17, .065, .05, .02, '#ffc72c'], [.065, 1.63, .17, .065, .05, .02, '#ffc72c'], [0, 1.52, .17, .15, .05, .02, '#7a1420'],
        [-.29, 1.33, .12, .16, .16, .26, z.shirt, 1.33, .1 + sw * .12], [.29, 1.33, .12, .16, .16, .26, z.shirt, 1.33, .1 - sw * .12], [-.29, 1.33, .44, .11, .11, .42, SKIN, 1.33, .1 + sw * .12], [.29, 1.33, .44, .11, .11, .42, SKIN, 1.33, .1 - sw * .12]];
      for (const [bx, by, bz, w, h, l, col, pv, an = 0] of parts) {
        const c = Math.cos(an), n = Math.sin(an), P = [];
        for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) {
          let X = bx + i * w / 2, Y = by + j * h / 2, Z = bz + k * l / 2; if (an) { const y = Y - pv; Y = pv + y * c + Z * n; Z = Z * c - y * n; }
          const Y2 = Y * ct - Z * st, Z2 = Y * st + Z * ct + lunge; X *= s; P.push(this.cam(z.x + fy * X + fx * Z2 * s, z.y - fx * X + fy * Z2 * s, Y2 * s));
        }
        const mid = P.reduce((a, p) => a.map((v, i) => v + p[i] / 8), [0, 0, 0]);
        for (const [ix, nn] of FACES) {
          const q = ix.map(i => P[i]); if (q.some(p => p[2] < .2)) continue; const fc = q.reduce((a, p) => a.map((v, i) => v + p[i] / 4), [0, 0, 0]);
          if (fc[0] * (fc[0] - mid[0]) + fc[1] * (fc[1] - mid[1]) + fc[2] * (fc[2] - mid[2]) >= 0) continue; // face tournée de l'autre côté
          faces.push([Math.hypot(...fc), q, hit ? '#fff' : shade(col, .66 + .44 * Math.max(0, nn[1] * .8 + nn[2] * .45 + nn[0] * -.25))]);
        }
      }
      faces.sort((a, b) => b[0] - a[0]); g.globalAlpha = z.dead ? Math.max(0, 1 - Math.max(0, now - z.dead - 450) / 450) : 1; g.lineWidth = .7;
      for (const [, q, c] of faces) { g.fillStyle = g.strokeStyle = c; g.beginPath(); q.forEach((p, i) => { const X = cx + p[0] * f / p[2], Y = cy - p[1] * f / p[2]; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); g.fill(); g.stroke(); }
      if (!z.dead && z.kind === 'tank' && z.hp < z.K.hp) { const h = this.cam(z.x, z.y, 1.98 * s), q = f / h[2], w = .5 * q; g.fillStyle = '#1c0d10a0'; g.fillRect(cx + h[0] * q - w / 2, cy - h[1] * q, w, 5); g.fillStyle = '#ff3d3d'; g.fillRect(cx + h[0] * q - w / 2, cy - h[1] * q, w * z.hp / z.K.hp, 5); }
      g.globalAlpha = 1;
    }
  }
  rel(z) { let a = Math.atan2(z.x, z.y) - heading(); return Math.atan2(Math.sin(a), Math.cos(a)); }
  // arcs rouges autour du viseur : d'où viennent ceux qu'on ne voit pas
  warn(g, cx, cy, half) {
    for (const z of this.z) { if (z.dead) continue; const d = Math.hypot(z.x, z.y), a = this.rel(z); if (d > 8 || Math.abs(a) < half) continue; g.globalAlpha = Math.min(1, 1.25 - d / 9); g.strokeStyle = '#ff3d3d'; g.lineWidth = d < 3 ? 9 : 6; g.lineCap = 'round'; g.beginPath(); g.arc(cx, cy, 86, a - Math.PI / 2 - .2, a - Math.PI / 2 + .2); g.stroke(); } g.globalAlpha = 1;
  }
  radar(c) {
    const g = c.getContext('2d'), n = c.width, r = n / 2; g.clearRect(0, 0, n, n); g.save(); g.beginPath(); g.arc(r, r, r - 2, 0, 7); g.fillStyle = '#1c0d10b0'; g.fill(); g.clip();
    g.fillStyle = '#ffffff30'; g.beginPath(); g.moveTo(r, r); g.arc(r, r, r, -Math.PI / 2 - .56, -Math.PI / 2 + .56); g.fill(); g.strokeStyle = '#ffffff40'; g.lineWidth = 2; g.beginPath(); g.arc(r, r, r * .5, 0, 7); g.stroke();
    for (const z of this.z) { if (z.dead) continue; const a = this.rel(z), d = Math.min(1, Math.hypot(z.x, z.y) / 14) * (r - 8); g.fillStyle = '#ff3d3d'; g.beginPath(); g.arc(r + Math.sin(a) * d, r - Math.cos(a) * d, z.kind === 'tank' ? 10 : 6.5, 0, 7); g.fill(); }
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(r, r - 11); g.lineTo(r + 8, r + 8); g.lineTo(r - 8, r + 8); g.fill(); g.restore(); g.strokeStyle = '#ffffffb8'; g.lineWidth = 3; g.beginPath(); g.arc(r, r, r - 2, 0, 7); g.stroke();
  }
}
export const reward = (wave, has) => { const l = ORDER.filter(w => w !== 'pistol' && !has.includes(w)); return wave % 2 && l.length ? 'w:' + l[Math.floor(Math.random() * l.length)] : null; };
