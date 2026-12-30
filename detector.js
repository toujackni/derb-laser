// Détection de personnes et d'objets (YOLOX-nano, Apache 2.0) + couleur du haut de chacune.
import * as ort from './ai/ort.mjs';
import { signature } from './color.js';
import { SPOTS } from './arms.js';
const CLS = Object.keys(SPOTS).map(Number);
const N = 416; let ses, grid;
export async function init(wasm, model) {
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = wasm;
  ses = await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  grid = []; for (const k of [8, 16, 32]) for (let y = 0; y < N / k; y++) for (let x = 0; x < N / k; x++) grid.push(x, y, k);
}
export async function detect(px, w, h) {
  const inp = new Float32Array(3 * N * N).fill(114), P = N * N;
  for (let y = 0; y < h; y++) for (let x = 0, i = y * w * 4, o = y * N; x < w; x++, i += 4, o++) { inp[o] = px[i + 2]; inp[o + P] = px[i + 1]; inp[o + 2 * P] = px[i]; }
  const out = (await ses.run({ images: new ort.Tensor('float32', inp, [1, 3, N, N]) })).output.data;
  const c = [], o = [];
  for (let i = 0, a = 0; a < 3549; a++, i += 85) {
    if (out[i + 4] < .3) continue; const s = out[i + 4] * out[i + 5]; let q = -1, qs = .42;
    for (const k of CLS) { const v = out[i + 4] * out[i + 5 + k]; if (v > qs) { qs = v; q = k; } }
    if (s < .35 && q < 0) continue;
    const k = grid[a * 3 + 2], cx = (out[i] + grid[a * 3]) * k, cy = (out[i + 1] + grid[a * 3 + 1]) * k, bw = Math.exp(out[i + 2]) * k, bh = Math.exp(out[i + 3]) * k;
    const b = { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh }; if (s >= .35) c.push({ ...b, s }); if (q >= 0) o.push({ ...b, s: qs, c: q });
  }
  const nms = (l, m) => { l.sort((a, b) => b.s - a.s); const r = []; for (const b of l) { if (r.length >= m) break; if (r.every(k => iou(k, b) < .5)) r.push(b); } return r; };
  const keep = nms(c, 12), things = nms(o, 8);
  for (const b of keep) {
    // le haut du corps : si le cadre est coupé (personne très proche) la zone reste sur le buste
    const tall = b.h / b.w, y0 = tall > 1.7 ? .2 : .42, y1 = tall > 1.7 ? .46 : .8;
    b.sig = signature(px, w, h, b.x + b.w * .3, b.y + b.h * y0, b.x + b.w * .7, b.y + b.h * y1);
  }
  for (const b of things) b.sig = signature(px, w, h, b.x + b.w * .2, b.y + b.h * .2, b.x + b.w * .8, b.y + b.h * .8);
  return { people: keep, things };
}
function iou(a, b) {
  const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (x <= 0 || y <= 0) return 0; const i = x * y; return i / (a.w * a.h + b.w * b.h - i);
}
