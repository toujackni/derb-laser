// Empreinte de couleur d'un haut : 28 cases (12 teintes x sombre/clair + 4 niveaux de gris).
export const BINS = 28;
const lin = new Float32Array(256);
for (let i = 0; i < 256; i++) { const v = i / 255; lin[i] = v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }
const f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
const GRAY = [[.82, .16, .02, 0], [.14, .7, .14, .02], [.02, .16, .66, .16], [0, .03, .22, .75]];
const ramp = (v, a, b) => Math.max(0, Math.min(1, (v - a) / (b - a)));

export function signature(px, W, H, x0, y0, x1, y1) {
  const s = new Float32Array(BINS);
  x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(W, Math.ceil(x1)); y1 = Math.min(H, Math.ceil(y1));
  const step = Math.max(1, Math.floor(Math.sqrt((x1 - x0) * (y1 - y0) / 900)));
  let n = 0;
  for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) {
    const i = (y * W + x) * 4, r = lin[px[i]], g = lin[px[i + 1]], b = lin[px[i + 2]];
    const X = f((.4124 * r + .3576 * g + .1805 * b) / .9505), Y = f(.2126 * r + .7152 * g + .0722 * b), Z = f((.0193 * r + .1192 * g + .9505 * b) / 1.089);
    const L = 116 * Y - 16, A = 500 * (X - Y), B = 200 * (Y - Z), C = Math.hypot(A, B);
    // saturation relative à la clarté : une ombre ou un éclairage un peu jaune ne change pas la couleur
    const c = ramp(C / (L + 12), .16, .34) * ramp(C, 5, 12), hi = .16 + .68 * ramp(L, 24, 68);
    if (c > 0) {
      const h = ((Math.atan2(B, A) / (2 * Math.PI) + 1) % 1) * 12, k = Math.floor(h), t = h - k;
      for (const [d, w] of [[-1, (1 - t) * .25], [0, .75 - .5 * Math.abs(t - .25)], [1, .25 + .5 * t], [2, t * .25]]) {
        const q = (k + d + 12) % 12;
        s[q * 2] += c * w * (1 - hi); s[q * 2 + 1] += c * w * hi;
      }
    }
    const g4 = Math.max(0, Math.min(2.999, (L - 12) / 26)), gk = Math.floor(g4), gt = g4 - gk;
    for (let m = 0; m < 4; m++) s[24 + m] += (1 - c) * GRAY[gk][m] * (1 - gt) + (1 - c) * GRAY[gk + 1][m] * gt;
    n++;
  }
  return n < 6 ? null : normalize(s);
}
export function normalize(s) {
  let t = 0; for (const v of s) t += v;
  const o = new Array(BINS); for (let i = 0; i < BINS; i++) o[i] = t ? s[i] / t : 0; return o;
}
// 0 = identique, 1 = rien en commun
export function distance(a, b) {
  let bc = 0; for (let i = 0; i < BINS; i++) bc += Math.sqrt(a[i] * b[i]);
  return Math.sqrt(Math.max(0, 1 - bc));
}
// couleurs à montrer dans la salle (les deux cases les plus fortes)
export function swatch(s) {
  const hue = i => { // teinte et clarté moyennes autour de la case la plus forte
    let x = 0, y = 0, d = 0, l = 0;
    for (let j = -1; j < 2; j++) { const q = ((i >> 1) + j + 12) % 12, a = q * Math.PI / 6, w = s[q * 2] + s[q * 2 + 1]; x += Math.cos(a) * w; y += Math.sin(a) * w; d += s[q * 2]; l += s[q * 2 + 1]; }
    const L = 40 + 34 * Math.max(0, Math.min(1, (l / (d + l) - .16) / .68)); return `lch(${L} 72 ${(Math.atan2(y, x) * 180 / Math.PI + 360) % 360})`;
  };
  const one = i => i < 24 ? hue(i) : ['#17151a', '#5b585f', '#a5a2a8', '#f7f6f4'][i - 24];
  const m = s.map((v, i) => { const q = i >> 1; return i < 24 ? v + .5 * ((s[((q + 1) % 12) * 2 + i % 2]) + s[((q + 11) % 12) * 2 + i % 2]) : v; });
  const order = m.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]), a = order[0][1];
  const far = i => a >= 24 || i >= 24 ? a !== i && !(a >= 24 && i >= 24 && Math.abs(a - i) < 2) : Math.min(Math.abs((a >> 1) - (i >> 1)), 12 - Math.abs((a >> 1) - (i >> 1))) > 2;
  const b = order.find(([v, i]) => far(i) && v > .22);
  return [one(a), b ? one(b[1]) : one(a)];
}
