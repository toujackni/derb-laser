// Armes : réglages, butin, modèles 3D en boîtes [x, y, z, largeur, hauteur, longueur, couleur, pièce].
// pièce : 1 = chargeur (tombe et se remplace), 2 = culasse (recule quand on arme)
const K = '#3b3642', G = '#5d5868', R = '#d3202f', Y = '#ffc72c', V = '#1fb97a', B = '#2f6bff', W = '#f1eff3', BR = '#7a4a2b', S = '#c3bfcd';
export const ARMS = {
  pistol: { dmg: 20, rate: 300, mag: 12, res: 12, reload: 1600, near: 1, scope: 1.4, kick: 1, model: [[0, 0, 8, 3.4, 3.6, 21, K, 2], [0, .3, 19, 1.7, 1.7, 3, G], [0, -2.7, 7, 3, 2, 17, R], [0, -8, -1, 3, 10, 5.4, G], [0, 2.3, -1, 1.2, .9, 1.2, Y], [0, 2.3, 17, .8, .9, .8, Y], [0, -8.8, -1, 2.4, 10.6, 4.4, S, 1]] },
  smg: { dmg: 10, rate: 110, mag: 28, res: 28, reload: 1900, auto: 1, near: .8, scope: 1.5, kick: .45, model: [[0, 0, 7, 4.4, 6, 28, V], [0, 3.5, 7, 2, 1, 24, K], [0, 0, 26, 2.2, 2.2, 12, K], [0, -9.5, 13, 2.6, 13, 4.4, S, 1], [2.8, 1.4, 14, 1.4, 1.4, 3, Y, 2], [0, -7.5, -3, 3, 9, 5, G], [0, -.5, -15, 2, 4, 16, G], [0, 4.8, 0, 1.4, 1.8, 1.4, Y]] },
  shotgun: { dmg: 72, rate: 950, mag: 5, res: 5, reload: 2300, near: 0, wide: 1, scope: 1.3, kick: 2.4, model: [[0, 1.2, 26, 2.8, 2.8, 48, K], [0, -1.7, 20, 2.8, 2.6, 36, G], [0, -1.9, 24, 5, 4.2, 14, Y, 2], [0, 0, -4, 4.4, 6.4, 18, K], [0, -7, -9, 3, 8, 5, BR], [0, -3, -22, 3, 6.5, 20, BR], [0, 3.1, 48, .9, 1, .9, R], [0, -6.6, 2, 3, 7.4, 6.4, S, 1]] },
  rifle: { dmg: 22, rate: 170, mag: 24, res: 24, reload: 2100, auto: 1, near: .9, scope: 1.8, kick: .7, model: [[0, 0, 4, 4.4, 6.4, 24, B], [0, .2, 25, 4.8, 5, 20, K], [0, .4, 42, 1.9, 1.9, 18, G], [0, -8.5, 10, 2.6, 9, 5, S, 1], [0, -14, 12, 2.6, 5, 5, S, 1], [2.8, 1.4, 2, 1.4, 1.4, 3, Y, 2], [0, -7.5, -5, 3, 9, 5, G], [0, -.8, -18, 2.8, 6, 20, B], [0, 4.6, 5, 3, 3, 6, K], [0, 5, 8.2, 1.8, 1.8, .4, R]] },
  sniper: { dmg: 80, rate: 1400, mag: 5, res: 5, reload: 2500, near: 1, scope: 3, glass: 1, kick: 2.6, model: [[0, 0, 3, 4.2, 6, 28, W], [0, .5, 40, 1.9, 1.9, 50, K], [0, .5, 66, 3, 3, 6, R], [0, -.8, 22, 4.6, 4, 16, W], [0, 5.6, 4, 3.6, 3.6, 24, K], [0, 5.6, 17, 4.6, 4.6, 5, K], [0, 5.6, -9, 4.4, 4.4, 4, K], [0, -7, -6, 3, 8, 5, G], [0, -1.6, -20, 3, 7.4, 22, W], [0, -6.4, 6, 2.6, 7, 6, S, 1], [3, .8, -4, 2, 1.6, 4, Y, 2]] }
};
export const ORDER = Object.keys(ARMS);
// dégâts selon la distance : far = taille de la personne dans l'image (1 = tout près)
export function damage(w, head, far) {
  const a = ARMS[w]; let k = 1; if (a.near < 1) { const c = Math.max(0, Math.min(1, (far - .14) / .4)); k = w === 'shotgun' ? .12 + .88 * c : a.near + (1 - a.near) * c; }
  return Math.round(a.dmg * k * (head ? 1.8 : 1));
}
// Objets réels qui peuvent cacher du butin : classe -> [hauteur réelle en m, distance d'ouverture en m]
export const SPOTS = { 1: [1, 3], 2: [1.5, 5], 3: [1.1, 3], 5: [3, 7], 7: [2.6, 7], 10: [.8, 3], 13: [.85, 3], 24: [.45, 2.5], 25: [.8, 2.5], 26: [.35, 2.5], 28: [.6, 2.5], 32: [.22, 2.5], 39: [.25, 2], 41: [.1, 1.6], 56: [.9, 3], 57: [.85, 3.5], 58: [.6, 3], 59: [.7, 4], 60: [.75, 3.5], 62: [.6, 3.5], 63: [.25, 2], 68: [.3, 2.5], 69: [.85, 3], 71: [.25, 2.5], 72: [1.7, 3.5], 74: [.3, 3.5], 75: [.3, 2.5] };

// ---- mini moteur 3D : boîtes ombrées, sans bibliothèque ----
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), memo = {};
export const shade = (c, k) => memo[c + (k = Math.round(k * 20))] ||= 'rgb(' + rgb(c).map(v => Math.min(255, v * k / 20) | 0).join() + ')';
export const FACES = [[[0, 1, 3, 2], [-1, 0, 0]], [[4, 5, 7, 6], [1, 0, 0]], [[0, 1, 5, 4], [0, -1, 0]], [[2, 3, 7, 6], [0, 1, 0]], [[0, 2, 6, 4], [0, 0, -1]], [[1, 3, 7, 5], [0, 0, 1]]];
export function draw3D(g, model, { x, y, z, yaw = 0, pitch = 0, roll = 0, f, cx, cy, scale = 1 }) {
  const [a, b, c, d, e, h] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  const rot = (X, Y, Z) => { let u = X * e - Y * h, v = X * h + Y * e; const w = v * c - Z * d, q = v * d + Z * c; v = w; return [u * a + q * b, v, -u * b + q * a]; };
  const faces = [];
  for (const [bx, by, bz, w, hh, l, col] of model) {
    const P = []; for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) { const p = rot((bx + i * w / 2) * scale, (by + j * hh / 2) * scale, (bz + k * l / 2) * scale); P.push([p[0] + x, p[1] + y, Math.max(1, p[2] + z)]); }
    for (const [ix, n] of FACES) {
      const m = rot(...n), q = P[ix[0]]; if (m[0] * q[0] + m[1] * q[1] + m[2] * q[2] >= 0) continue;
      const D = ix.reduce((s, i) => s + Math.hypot(...P[i]), 0) / 4; faces.push([D, ix.map(i => [cx + P[i][0] * f / P[i][2], cy - P[i][1] * f / P[i][2]]), shade(col, .62 + .5 * Math.max(0, m[1] * .8 + m[0] * -.45 - m[2] * .25))]);
    }
  }
  faces.sort((p, q) => q[0] - p[0]);
  for (const [, p, c2] of faces) { g.fillStyle = g.strokeStyle = c2; g.lineWidth = .8; g.beginPath(); p.forEach(([u, v], i) => i ? g.lineTo(u, v) : g.moveTo(u, v)); g.closePath(); g.fill(); g.stroke(); }
}
export const HAND = [[0, -8.5, -1.5, 5.4, 6.5, 7.5, '#1c0d10'], [1.5, -15, -13, 7, 7, 22, '#a81322']];
// Rechargement, u de 0 à 1 : l'arme se tourne, l'ancien chargeur tombe, la main en monte un neuf, on arme.
const seg = (u, a, b) => Math.max(0, Math.min(1, (u - a) / (b - a))), soft = v => v * v * (3 - 2 * v);
export function reloadPose(w, u) {
  const m = ARMS[w].model, mags = m.filter(b => b[7] === 1), k = soft(seg(u, 0, .14)) * (1 - soft(seg(u, .88, 1))), fall = seg(u, .14, .36), rise = soft(seg(u, .36, .64)), away = soft(seg(u, .7, .84)), rack = Math.sin(seg(u, .78, .92) * Math.PI);
  const out = u < .36 ? -46 * fall * fall : -30 * (1 - rise), parts = m.map(b => b[7] === 1 ? [b[0], b[1] + out, b[2] - (u < .36 ? 5 * fall : 0), ...b.slice(3)] : b[7] === 2 ? [b[0], b[1], b[2] - 6 * rack, ...b.slice(3)] : b);
  if (u > .36 && away < 1) { const b = mags[mags.length - 1], y = b[1] - b[4] / 2 + out - 30 * away; parts.push([0, y - .5, b[2], 5.6, 5, 7.6, '#1c0d10'], [-2.5, y - 8, b[2] - 6, 6.6, 12, 8, '#a81322']); }
  return { parts, k, jolt: Math.sin(seg(u, .62, .72) * Math.PI) };
}
export const RSTEPS = [.14, .63, .8]; // chargeur sorti, chargeur enclenché, culasse

// ---- butin : ce qu'il y a sur chaque type d'objet, identique sur tous les téléphones, change toutes les 90 s ----
export const ROUND = 90000;
export function lootAt(seed, c, n) {
  let x = (seed ^ (c * 2654435761) ^ (n * 1597334677)) >>> 0; x = Math.imul(x ^ x >>> 15, 2246822519) >>> 0; x = Math.imul(x ^ x >>> 13, 3266489917) >>> 0; x = (x ^ x >>> 16) >>> 0;
  const r = x % 100; return r < 48 ? 'w:' + ORDER[1 + (r >> 2) % 4] : r < 74 ? 'ammo' : r < 88 ? 'med' : 'armor';
}
const ITEMS = {
  ammo: [[-4, 0, 0, 3, 8, 3, Y], [-4, 5, 0, 2, 2.4, 2, '#c8742a'], [0, 0, 0, 3, 8, 3, Y], [0, 5, 0, 2, 2.4, 2, '#c8742a'], [4, 0, 0, 3, 8, 3, Y], [4, 5, 0, 2, 2.4, 2, '#c8742a']],
  med: [[0, 0, 0, 14, 10, 5, W], [0, 6, 0, 5, 2, 2, K], [0, 0, -2.7, 7, 2.4, .6, V], [0, 0, -2.7, 2.4, 7, .6, V], [0, 0, 2.7, 7, 2.4, .6, V], [0, 0, 2.7, 2.4, 7, .6, V]],
  armor: [[0, -1, 0, 12, 13, 5, B], [-4.4, 7, 0, 3, 4, 4.6, K], [4.4, 7, 0, 3, 4, 4.6, K], [0, 0, -2.8, 7, 5, .8, S], [0, 0, 2.8, 7, 5, .8, S]]
};
export function drawItem(g, item, cx, cy, size, spin) {
  const gun = item.startsWith('w:'), m = gun ? ARMS[item.slice(2)].model : ITEMS[item], z = gun ? m.map(b => [b[2] - b[5] / 2, b[2] + b[5] / 2]) : [[-9, 9]], a = Math.min(...z.map(v => v[0])), b = Math.max(...z.map(v => v[1]));
  draw3D(g, gun ? m.map(q => [q[0], q[1], q[2] - (a + b) / 2, ...q.slice(3)]) : m, { x: 0, y: 0, z: 160, yaw: gun ? Math.PI / 2 + Math.sin(spin) * .45 : spin, pitch: -.2, f: 160, cx, cy, scale: size / (b - a) });
}
// silhouette de profil, faite avec le même modèle
export function icon(w) {
  if (!ARMS[w]) return `<svg viewBox="0 0 24 24" aria-hidden="true" class="arm">${{ ammo: '<g fill="#ffc72c"><path d="M4 20V10c0-2 1-4 2-5 1 1 2 3 2 5v10zM10 20V10c0-2 1-4 2-5 1 1 2 3 2 5v10zM16 20V10c0-2 1-4 2-5 1 1 2 3 2 5v10z"/></g>', med: '<rect x="2" y="5" width="20" height="15" rx="3" fill="#1fb97a"/><path d="M12 8v9M7.500 12.500h9" stroke="#fff" stroke-width="3"/>', armor: '<path d="M7 3 3 6v7l2 8h14l2-8V6l-4-3-2 4H9z" fill="#2f6bff"/>' }[w]}</svg>`;
  const m = ARMS[w].model, x0 = Math.min(...m.map(b => b[2] - b[5] / 2)), x1 = Math.max(...m.map(b => b[2] + b[5] / 2)), y0 = Math.min(...m.map(b => b[1] - b[4] / 2)), y1 = Math.max(...m.map(b => b[1] + b[4] / 2));
  return `<svg viewBox="${x0 - 1} ${-y1 - 1} ${x1 - x0 + 2} ${y1 - y0 + 2}" aria-hidden="true" class="arm">${m.map(b => `<rect x="${b[2] - b[5] / 2}" y="${-b[1] - b[4] / 2}" width="${b[5]}" height="${b[4]}" fill="${b[6] === K ? '#1c0d10' : b[6]}"/>`).join('')}</svg>`;
}
