// Armes : réglages, modèles 3D en boîtes [x, y, z, largeur, hauteur, longueur, couleur], butin.
const K = '#3b3642', G = '#5d5868', R = '#d3202f', Y = '#ffc72c', V = '#1fb97a', B = '#2f6bff', W = '#f1eff3', BR = '#7a4a2b';
export const ARMS = {
  pistol: { dmg: 20, rate: 300, mag: 12, res: 12, reload: 1200, near: 1, kick: 1, model: [[0, 0, 8, 3.4, 3.6, 21, K], [0, .3, 19, 1.7, 1.7, 3, G], [0, -2.7, 7, 3, 2, 17, R], [0, -8, -1, 3, 10, 5.4, G], [0, 2.3, -1, 1.2, .9, 1.2, Y], [0, 2.3, 17, .8, .9, .8, Y]] },
  smg: { dmg: 10, rate: 110, mag: 28, res: 28, reload: 1600, auto: 1, near: .8, kick: .45, model: [[0, 0, 7, 4.4, 6, 28, V], [0, 3.5, 7, 2, 1, 24, K], [0, 0, 26, 2.2, 2.2, 12, K], [0, -9.5, 13, 2.6, 13, 4.4, K], [0, -7.5, -3, 3, 9, 5, G], [0, -.5, -15, 2, 4, 16, G], [0, 4.8, 0, 1.4, 1.8, 1.4, Y]] },
  shotgun: { dmg: 72, rate: 950, mag: 5, res: 5, reload: 2200, near: 0, wide: 1, kick: 2.4, model: [[0, 1.2, 26, 2.8, 2.8, 48, K], [0, -1.7, 20, 2.8, 2.6, 36, G], [0, -1.9, 24, 5, 4.2, 14, Y], [0, 0, -4, 4.4, 6.4, 18, K], [0, -7, -9, 3, 8, 5, BR], [0, -3, -22, 3, 6.5, 20, BR], [0, 3.1, 48, .9, 1, .9, R]] },
  rifle: { dmg: 22, rate: 170, mag: 24, res: 24, reload: 1900, auto: 1, near: .9, kick: .7, model: [[0, 0, 4, 4.4, 6.4, 24, B], [0, .2, 25, 4.8, 5, 20, K], [0, .4, 42, 1.9, 1.9, 18, G], [0, -8.5, 10, 2.6, 9, 5, K], [0, -14, 12, 2.6, 5, 5, K], [0, -7.5, -5, 3, 9, 5, G], [0, -.8, -18, 2.8, 6, 20, B], [0, 4.6, 5, 3, 3, 6, K], [0, 5, 8.2, 1.8, 1.8, .4, R]] },
  sniper: { dmg: 80, rate: 1400, mag: 5, res: 5, reload: 2400, near: 1, scope: 3, kick: 2.6, model: [[0, 0, 3, 4.2, 6, 28, W], [0, .5, 40, 1.9, 1.9, 50, K], [0, .5, 66, 3, 3, 6, R], [0, -.8, 22, 4.6, 4, 16, W], [0, 5.6, 4, 3.6, 3.6, 24, K], [0, 5.6, 17, 4.6, 4.6, 5, K], [0, 5.6, -9, 4.4, 4.4, 4, K], [0, -7, -6, 3, 8, 5, G], [0, -1.6, -20, 3, 7.4, 22, W], [0, -6, 6, 2.6, 6, 6, K]] }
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
const shade = (c, k) => memo[c + (k = Math.round(k * 20))] ||= 'rgb(' + rgb(c).map(v => Math.min(255, v * k / 20) | 0).join() + ')';
const F = [[[0, 1, 3, 2], [-1, 0, 0]], [[4, 5, 7, 6], [1, 0, 0]], [[0, 1, 5, 4], [0, -1, 0]], [[2, 3, 7, 6], [0, 1, 0]], [[0, 2, 6, 4], [0, 0, -1]], [[1, 3, 7, 5], [0, 0, 1]]];
export function draw3D(g, model, { x, y, z, yaw = 0, pitch = 0, roll = 0, f, cx, cy, scale = 1 }) {
  const [a, b, c, d, e, h] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  const rot = (X, Y, Z) => { let u = X * e - Y * h, v = X * h + Y * e; const w = v * c - Z * d, q = v * d + Z * c; v = w; return [u * a + q * b, v, -u * b + q * a]; };
  const faces = [];
  for (const [bx, by, bz, w, hh, l, col] of model) {
    const P = []; for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) { const p = rot((bx + i * w / 2) * scale, (by + j * hh / 2) * scale, (bz + k * l / 2) * scale); P.push([p[0] + x, p[1] + y, Math.max(1, p[2] + z)]); }
    for (const [ix, n] of F) {
      const m = rot(...n), q = P[ix[0]]; if (m[0] * q[0] + m[1] * q[1] + m[2] * q[2] >= 0) continue;
      const D = ix.reduce((s, i) => s + Math.hypot(...P[i]), 0) / 4; faces.push([D, ix.map(i => [cx + P[i][0] * f / P[i][2], cy - P[i][1] * f / P[i][2]]), shade(col, .62 + .5 * Math.max(0, m[1] * .8 + m[0] * -.45 - m[2] * .25))]);
    }
  }
  faces.sort((p, q) => q[0] - p[0]);
  for (const [, p, c2] of faces) { g.fillStyle = g.strokeStyle = c2; g.lineWidth = .8; g.beginPath(); p.forEach(([u, v], i) => i ? g.lineTo(u, v) : g.moveTo(u, v)); g.closePath(); g.fill(); g.stroke(); }
}
export const HAND = [[0, -8.5, -1.5, 5.4, 6.5, 7.5, '#1c0d10'], [1.5, -15, -13, 7, 7, 22, '#a81322']];
export const CRATE = [[0, 0, 0, 14, 9, 10, Y], [0, 5.6, 0, 15, 2.6, 11, R], [0, 4.6, 0, 3, 5, 11.6, W], [-5.6, 0, 0, 1.6, 9.4, 10.6, R], [5.6, 0, 0, 1.6, 9.4, 10.6, R]];
// silhouette de profil, faite avec le même modèle
export function icon(w) {
  const m = ARMS[w].model, x0 = Math.min(...m.map(b => b[2] - b[5] / 2)), x1 = Math.max(...m.map(b => b[2] + b[5] / 2)), y0 = Math.min(...m.map(b => b[1] - b[4] / 2)), y1 = Math.max(...m.map(b => b[1] + b[4] / 2));
  return `<svg viewBox="${x0 - 1} ${-y1 - 1} ${x1 - x0 + 2} ${y1 - y0 + 2}" aria-hidden="true" class="arm">${m.map(b => `<rect x="${b[2] - b[5] / 2}" y="${-b[1] - b[4] / 2}" width="${b[5]}" height="${b[4]}" fill="${b[6] === K ? '#1c0d10' : b[6]}"/>`).join('')}</svg>`;
}
