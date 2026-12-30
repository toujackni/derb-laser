// Caméra + détection en continu. Toutes les boîtes sont en pixels de la vidéo.
import { distance } from './color.js';
const N = 416;
export const vision = { video: null, tracks: [], things: [], scope: 1, ready: false, progress: 0, error: null, camError: null, ms: 0, running: false };
let worker, seq = 0, busy = false, zoom = false, queue = []; const wait = new Map();
const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });

async function load(url, part, onp) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const size = +(r.headers.get('x-size') || 0) || part, rd = r.body && r.body.getReader();
  if (!rd) return r.arrayBuffer();
  const bits = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; bits.push(value); n += value.length; onp(Math.min(1, n / size)); }
  const o = new Uint8Array(n); let k = 0; for (const b of bits) { o.set(b, k); k += b.length; } return o.buffer;
}
let aiPromise;
export function loadAI(onp) {
  return aiPromise ||= (async () => {
    const p = [0, 0], up = () => { vision.progress = p[0] * .8 + p[1] * .2; onp && onp(vision.progress); };
    const [wasm, model] = await Promise.all([load('ai/ort.wasm', 14848852, v => { p[0] = v; up(); }), load('ai/yolox_nano.onnx', 3659407, v => { p[1] = v; up(); })]);
    try {
      worker = new Worker('worker.js', { type: 'module' });
      await new Promise((ok, no) => {
        const to = setTimeout(() => no(new Error('worker')), 25000);
        worker.onerror = e => no(new Error(e.message || 'worker'));
        worker.onmessage = ({ data }) => {
          if (data.ready) { clearTimeout(to); return ok(); } if (data.fail) return no(new Error(data.fail));
          const f = wait.get(data.id); wait.delete(data.id); f && f(data);
        };
        worker.postMessage({ init: 1, wasm, model });
      });
    } catch { // certains navigateurs refusent le worker : on calcule dans la page
      try { worker.terminate(); } catch {} const d = await import('./detector.js'); await d.init(wasm, model);
      worker = { postMessage: async j => { let r; try { r = await d.detect(new Uint8ClampedArray(j.buf), j.w, j.h); } catch { r = { people: [], things: [] }; } const f = wait.get(j.id); wait.delete(j.id); f && f(r); } };
    }
    vision.ready = true;
  })().catch(e => { aiPromise = null; vision.error = e.message; throw e; });
}
export async function startCamera(video) {
  vision.video = video;
  if (video.srcObject && video.srcObject.getVideoTracks().some(t => t.readyState === 'live')) { await video.play().catch(() => {}); return; }
  if (!navigator.mediaDevices) { vision.camError = 'NotSupported'; throw new Error('NotSupported'); }
  try {
    const st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
    video.srcObject = st; await video.play(); vision.camError = null;
  } catch (e) { vision.camError = e.name || 'Error'; throw e; }
}
export function stopCamera() { vision.running = false; const v = vision.video; if (v && v.srcObject) { v.srcObject.getTracks().forEach(t => t.stop()); v.srcObject = null; } vision.tracks = []; vision.things = []; }

// une image à analyser : tout le cadre, ou le centre agrandi pour les joueurs loin
function grab(z) {
  const v = vision.video, vw = v.videoWidth, vh = v.videoHeight; if (!vw) return null;
  const side = Math.min(vw, vh, Math.max(vw, vh) * (vision.scope > 1 ? .8 / vision.scope : .42)), sw = z ? side : vw, sh = z ? side : vh, sx = (vw - sw) / 2, sy = (vh - sh) / 2;
  const k = N / Math.max(sw, sh), w = Math.round(sw * k), h = Math.round(sh * k);
  cv.width = w; cv.height = h; cx.drawImage(v, sx, sy, sw, sh, 0, 0, w, h);
  return { buf: cx.getImageData(0, 0, w, h).data.buffer, w, h, sx, sy, k };
}
function run(job) {
  return new Promise(ok => {
    const id = ++seq, t = performance.now();
    wait.set(id, d => {
      vision.ms = vision.ms ? vision.ms * .8 + (performance.now() - t) * .2 : performance.now() - t;
      const back = p => ({ x: p.x / job.k + job.sx, y: p.y / job.k + job.sy, w: p.w / job.k, h: p.h / job.k, s: p.s, c: p.c, sig: p.sig });
      ok({ people: d.people.map(back), things: d.things.map(back) });
    });
    worker.postMessage({ id, buf: job.buf, w: job.w, h: job.h }, [job.buf]);
  });
}
async function pump() {
  if (busy || !vision.ready || !vision.video) return; busy = true;
  try {
    if (queue.length) { const q = queue.shift(); q.ok(await shot(q.jobs)); }
    else if (vision.running) { const j = grab(zoom || vision.scope > 1); if (j) seen(await run(j), performance.now()); zoom = !zoom; }
  } finally { busy = false; }
}
export function startLoop() {
  if (vision.running) return; vision.running = true; vision.tracks = []; vision.things = [];
  const go = async () => { if (!vision.running) return; await pump(); (vision.video.requestVideoFrameCallback && document.visibilityState === 'visible') ? raceFrame(go) : setTimeout(go, 30); };
  go();
}
function raceFrame(fn) { let d = 0; const f = () => { if (!d) { d = 1; fn(); } }; vision.video.requestVideoFrameCallback(f); setTimeout(f, 120); }
export function stopLoop() { vision.running = false; vision.tracks = []; vision.things = []; }

// Le tir fige l'image au moment où on appuie, puis cherche qui est au centre.
export function shoot() {
  const jobs = [grab(false), grab(true)]; if (!jobs[0] || !vision.ready) return Promise.resolve(null);
  return new Promise(ok => { queue.push({ jobs, ok }); if (!busy) pump(); });
}
async function shot(jobs) {
  for (const j of jobs) {
    const r = await run(j); seen(r, performance.now());
    const p = atCenter(r.people); if (p) { p.track = vision.tracks.find(t => iou(t, p) > .4) || null; return p; }
  }
  return null;
}
export function atCenter(list, wide = 0) {
  const cx = vision.video.videoWidth / 2, cy = vision.video.videoHeight / 2; let best = null, bd = 9;
  for (const p of list) {
    const dx = Math.abs(cx - (p.x + p.w / 2)) / p.w, dy = (cy - p.y) / p.h;
    if (dx < .42 + wide * .35 && dy > -.05 * wide && dy < 1 + .1 * wide && (wide || !(dy < .16 && dx > .22)) && dx < bd) { bd = dx; best = p; best.head = dy < .16 && dx < .22; }
  }
  return best;
}
function seen(r, now) { vision.tracks = update(vision.tracks, r.people, now, 1); vision.things = update(vision.things, r.things, now, 1.6); }
function update(T, people, now, hold) {
  for (const p of people) {
    let b = null, bi = .3; for (const t of T) { const v = iou(t, p); if (v > bi && t.last !== now && t.c === p.c) { bi = v; b = t; } }
    if (!b) { b = { sig: null, n: 0, id: ++seq, c: p.c }; T.push(b); }
    Object.assign(b, { x: p.x, y: p.y, w: p.w, h: p.h, last: now }); b.n++;
    if (p.sig) { if (b.sig && distance(b.sig, p.sig) < .6) for (let i = 0; i < p.sig.length; i++) b.sig[i] = b.sig[i] * .7 + p.sig[i] * .3; else b.sig = p.sig.slice(); }
  }
  const keep = Math.max(350, vision.ms * 3.2) * hold;
  return T.filter(t => now - t.last < keep);
}
function iou(a, b) {
  const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (x <= 0 || y <= 0) return 0; const i = x * y; return i / (a.w * a.h + b.w * b.h - i);
}

// objet au centre du viseur (le plus petit si plusieurs), avec une estimation de sa distance en mètres
export function thingAtCenter(size) {
  const v = vision.video, cx = v.videoWidth / 2, cy = v.videoHeight / 2; let b = null;
  for (const t of vision.things) if (t.n > 1 && Math.abs(cx - t.x - t.w / 2) < t.w * .6 && Math.abs(cy - t.y - t.h / 2) < t.h * .6 && (!b || t.w * t.h < b.w * b.h)) b = t;
  if (b) b.m = size(b.c) / (1.27 * b.h / Math.max(v.videoWidth, v.videoHeight)); return b;
}
