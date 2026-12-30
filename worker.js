import { init, detect } from './detector.js';
onmessage = async ({ data }) => {
  if (data.init) { try { await init(data.wasm, data.model); postMessage({ ready: 1 }); } catch (e) { postMessage({ fail: String(e && e.message || e) }); } return; }
  const { id, buf, w, h } = data;
  try { postMessage({ id, ...await detect(new Uint8ClampedArray(buf), w, h) }); } catch (e) { postMessage({ id, people: [], things: [], err: String(e) }); }
};
