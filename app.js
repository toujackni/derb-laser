import { t, lang, setLang } from './i18n.js';
import { Session } from './net.js';
import { ranking, SIZE, SAME, MEDS } from './game.js';
import { ARMS, SPOTS, HAND, CRATE, draw3D, icon } from './arms.js';
import { distance, swatch, normalize } from './color.js';
import { vision, loadAI, startCamera, stopCamera, startLoop, stopLoop, shoot, atCenter, thingAtCenter } from './vision.js';
import { sfx, unlock } from './sfx.js';

const $ = id => document.getElementById(id), ui = $('ui'), cam = $('cam'), over = $('over'), NATIVE = window.DerbNative || null;
const store = { get(k) { try { return localStorage['derb' + k] || ''; } catch { return ''; } }, set(k, v) { try { localStorage['derb' + k] = v; } catch {} } };
let S = null, st = null, me = null, screen = 'home', online = true, timer = 0, camState = 'idle';

// ---- petits outils d'affichage (tout texte passe par textContent) ----
function h(tag, a = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a)) { if (k.startsWith('aria-') && typeof v === 'boolean') { e.setAttribute(k, String(v)); continue; } if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'svg') e.innerHTML = v; else if (k === 'cls') e.className = v; else e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat(9)) if (c != null && c !== false) e.append(c); return e;
}
const btn = (txt, cls, fn, a = {}) => h('button', { cls, onclick: fn, type: 'button', ...a }, txt);
function show(name, ...nodes) { screen = name; ui.replaceChildren(...nodes); }
let toastT; function toast(m) { $('toast').textContent = m; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), 2600); }
const SHIRT = 'M33 6 20 12 4 30l12 13 8-6v53h52V37l8 6 12-13L80 12 67 6c-3 9-31 9-34 0Z';
const shirt = (sig, plain) => { const c = sig ? swatch(sig) : plain ? ['#fff', '#fff'] : null; return h('span', { cls: 'shirt', svg: `<svg viewBox="0 0 100 94" width="100%" height="100%" aria-hidden="true"><path d="${SHIRT}" fill="${c ? c[0] : 'none'}" stroke="#fff" stroke-width="4" stroke-linejoin="round" ${c ? '' : 'stroke-dasharray="9 7"'}/>${c && c[1] !== c[0] ? `<path d="M26 52h48v16H26z" fill="${c[1]}"/>` : ''}</svg>` }); };
const folk = n => `<svg viewBox="0 0 ${n * 18} 26" fill="currentColor" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<circle cx="${i * 18 + 9}" cy="6" r="5"/><path d="M${i * 18 + 2} 26v-6a7 7 0 0 1 14 0v6z"/>`).join('')}</svg>`;

function art() {
  const star = (x, y, r, c) => `<g transform="translate(${x} ${y})" fill="${c}"><path d="M${-r} ${-r}h${2 * r}v${2 * r}h${-2 * r}z"/><path d="M${-r} ${-r}h${2 * r}v${2 * r}h${-2 * r}z" transform="rotate(45)"/></g>`;
  let ring = ''; for (let a = -25; a <= 205; a += 14.375) { const r = a * Math.PI / 180; ring += star(200 + 156 * Math.cos(r), 178 - 156 * Math.sin(r), 9.5, '#fff') + star(200 + 156 * Math.cos(r), 178 - 156 * Math.sin(r), 3.6, '#d3202f'); }
  for (const x of [52, 348]) for (let y = 282; y < 420; y += 39) ring += star(x, y, 9.5, '#fff') + star(x, y, 3.6, '#d3202f');
  const man = (c, flip) => `<g transform="translate(${flip ? 292 : 108} 282) scale(${flip ? -.82 : .82} .82)"><path d="M-14 62-20 154h16l9-62 14 62h16L18 62z" fill="#1c0d10"/><path d="M-16 4q18-9 32 0l5 62q-20 7-39 0z" fill="${c}"/><path d="M4 8 40 2l2 12L10 28z" fill="${c}"/><circle cx="4" cy="-15" r="16" fill="#1c0d10"/><path d="M39 1h12v11H40z" fill="#1c0d10"/><rect x="46" y="-12" width="8" height="28" rx="2.5" fill="#1c0d10"/></g>`;
  const ray = (x, y, x2, y2, c) => `<path d="M${x} ${y} ${x2} ${y2}" stroke="#1c0d10" stroke-width="9" stroke-linecap="round"/><path d="M${x} ${y} ${x2} ${y2}" stroke="${c}" stroke-width="5" stroke-linecap="round"/>`;
  return `<svg viewBox="0 0 400 420" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><path d="M-300 0h1000v420h-1000z" fill="#d3202f"/><path d="M30 420V262A176 176 0 1 1 370 262V420z" fill="#a81322"/>${ring.replaceAll('#d3202f', '#a81322')}
  <path d="M84 420V240H78A135 135 0 1 1 322 240H316V420z" fill="#fff"/><circle cx="200" cy="196" r="62" fill="#ffc72c"/><path d="M84 408h232v12H84z" fill="#1c0d10"/>
  ${ray(152, 284, 284, 304, '#1fb97a')}${ray(248, 284, 116, 304, '#2f6bff')}${man('#1fb97a')}${man('#2f6bff', 1)}</svg>`;
}

// ---- accueil ----
function home() {
  leaveGame(false); document.body.classList.remove('live');
  const name = h('input', { id: 'name', maxlength: 12, placeholder: t('name'), 'aria-label': t('name'), autocomplete: 'off', value: store.get('Name'), oninput: e => store.set('Name', e.target.value.trim()) });
  const go = fn => () => { unlock(); if (!store.get('Name')) { toast(t('namefirst')); name.focus(); return; } fn(); };
  show('home', h('div', { cls: 'page home' },
    h('div', { cls: 'langs' }, [['fr', 'FR'], ['en', 'EN'], ['ar', 'ع']].map(([l, x]) => btn(x, '', () => { setLang(l); home(); }, { 'aria-pressed': lang() === l, 'aria-label': { fr: 'Français', en: 'English', ar: 'العربية' }[l] }))),
    h('div', { cls: 'art', svg: art() }), h('h1', {}, t('title')), h('p', { cls: 'tag' }, t('tag')), name,
    btn(t('create'), 'big main', go(create)), btn(t('join'), 'big alt', go(() => joinPage()))));
}
const server = () => NATIVE ? (store.get('Srv') || window.DERB_SERVER || '') : location.href.split('#')[0].replace(/index\.html$/, '').replace(/\/$/, '');
function create() {
  if (!NATIVE) return enter('web', { host: true });
  show('create', h('div', { cls: 'page' }, h('h1', {}, t('how')), h('div', { cls: 'scroll' },
    h('button', { cls: 'choice', type: 'button', onclick: () => enter('lan', { host: true, ip: '127.0.0.1' }) }, h('b', {}, t('lan')), t('lanD')),
    h('button', { cls: 'choice', type: 'button', onclick: () => enter('web', { host: true }) }, h('b', {}, t('web')), t('webD')),
    btn(t('srv') + (server() ? ' : ' + server().replace(/^https?:\/\//, '') : ''), 'line', () => askServer(create))), btn(t('back'), 'big line', home)));
}
function askServer(then) {
  const i = h('input', { type: 'url', dir: 'ltr', value: server(), placeholder: 'https://…', id: 'srv', autocapitalize: 'off' });
  show('server', h('form', { cls: 'page', onsubmit: e => { e.preventDefault(); let v = i.value.trim(); if (v && !/^https?:\/\//.test(v)) v = 'https://' + v; try { if (v) { const u = new URL(v); v = (u.origin + u.pathname).replace(/index\.html$/, '').replace(/\/+$/, ''); } } catch { return i.focus(); } store.set('Srv', v); then(); } },
    h('h1', {}, t('srv')), h('div', { cls: 'scroll' }, h('p', {}, t('srvD')), i), h('button', { cls: 'big main' }, t('save')), btn(t('back'), 'big line', home)));
}
function joinPage(pre = '') {
  const code = h('input', { id: 'code', cls: 'code', maxlength: 4, autocomplete: 'off', autocapitalize: 'characters', 'aria-label': t('code'), value: pre }), list = h('div', { cls: 'group' });
  const web = () => { const c = code.value.trim().toUpperCase(); if (c.length === 4) enter('web', { code: c }); else code.focus(); };
  const scan = async () => {
    list.replaceChildren(h('div', { cls: 'pl' }, t('scanning'))); window.__found = found; NATIVE.scan();
  }, found = j => { let r = []; try { r = JSON.parse(j); } catch {} if (screen !== 'join') return;
    list.replaceChildren(...(r.length ? r.map(g => h('div', { cls: 'pl' }, h('div', { cls: 'n' }, h('b', {}, String(g.name).slice(0, 12))), btn(t('join'), 'main', () => enter('lan', { ip: String(g.ip) })))) : [h('div', { cls: 'pl' }, t('none'))]), h('div', { cls: 'pl' }, btn(t('again'), 'line', scan))); };
  show('join', h('div', { cls: 'page' }, h('h1', {}, t('join')), h('div', { cls: 'scroll' },
    NATIVE && h('div', {}, h('label', {}, t('near')), list),
    h('form', { onsubmit: e => { e.preventDefault(); web(); } }, h('label', { for: 'code' }, t(NATIVE ? 'codeWeb' : 'code')), code)),
    btn(t('join'), 'big main', web), btn(t('back'), 'big line', home)));
  if (NATIVE) scan(); else if (!pre) code.focus();
}
async function enter(kind, o) {
  unlock(); const s = S = new Session(event); online = kind === 'web'; me = null; st = null;
  const sub = h('p', {}); show('wait', h('div', { cls: 'page' }, h('div', { cls: 'scroll' }, h('h1', {}, t('connecting')), sub), btn(t('cancel'), 'big line', home)));
  const w = setTimeout(() => { if (online) sub.textContent = t('waking'); }, 5000);
  prepare(); wake();
  try { await s.start(kind, { name: store.get('Name'), ...o }); if (S === s) { if (o.code) history.replaceState(null, '', '#' + o.code); if (st) render(); } }
  catch (e) { if (S !== s) return; const k = 'e_' + e.message; home(); toast(t(k) === k ? t('e_net') : t(k)); }
  finally { clearTimeout(w); }
}
function leaveGame() { stopActs(); if (S) { S.leave(); S = null; } st = null; me = null; stopLoop(); stopCamera(); camState = 'idle'; cancelAnimationFrame(raf); clearInterval(timer); if (location.hash) history.replaceState(null, '', location.pathname); }

// ---- caméra et IA ----
async function prepare() {
  camState = 'load'; let last = 0;
  const cr = startCamera(cam).then(() => null, () => { camState = 'cam'; });
  const ar = loadAI(() => { if (performance.now() - last > 150) { last = performance.now(); const b = $('aibar'); if (b) b.style.width = Math.round(vision.progress * 100) + '%'; } }).then(() => null, () => { if (camState !== 'cam') camState = 'ai'; });
  await Promise.all([cr, ar]); if (camState === 'load') camState = 'ok'; if (!S) { stopCamera(); return; }
  if (me) S.send({ t: 'ready', v: camState === 'ok' }); if (screen === 'lobby') render();
}
let lock; async function wake() { try { lock = await navigator.wakeLock.request('screen'); } catch {} }
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !S) return; wake(); unlock();
  if (camState === 'ok') { try { await startCamera(cam); } catch { camState = 'cam'; S.send({ t: 'ready', v: false }); render(); } }
});

// ---- messages du match ----
function event(k, d) {
  if (k === 'you') { me = d; if (camState === 'ok') S.send({ t: 'ready', v: true }); }
  else if (k === 'code') { if (st) render(); }
  else if (k === 'net') { offline = !d; const e = $('off'); if (e) e.hidden = d; }
  else if (k === 'over') { S = null; home(); toast(t('e_' + d) === 'e_' + d ? t('e_net') : t('e_' + d)); }
  else if (k === 'state') { const prev = st; st = d; st.at = performance.now(); if (prev && prev.ph !== d.ph) phase(d.ph); else if (me) render(); }
  else if (k === 'evt') fight(d);
}
let offline = false;
const mine = () => st && st.players.find(p => p.id === me), byId = id => st.players.find(p => p.id === id), left = () => Math.max(0, st.left - (performance.now() - st.at));
function phase(ph) {
  document.querySelectorAll('.dialog').forEach(e => e.remove());
  if (ph === 'end') { sfx.end(); stopActs(); stopLoop(); cancelAnimationFrame(raf); clearInterval(timer); document.body.classList.remove('live'); }
  if (ph === 'lobby') { stopLoop(); document.body.classList.remove('live'); }
  if (ph === 'count') { scanDone = null; return play(); }
  screen = ''; render();
}
function render() {
  if (!st || !me || !S) return;
  if (st.ph === 'lobby') { if (screen !== 'scan') lobby(); }
  else if (st.ph === 'end') { if (screen !== 'end') endPage(); else endPage(); }
  else if (screen !== 'play') play(); else hud();
}
function ask(title, sub, yes, fn) {
  const d = h('div', { cls: 'dialog', role: 'dialog', 'aria-modal': 'true' }, h('div', {}, h('h2', {}, title), sub && h('p', {}, sub), btn(yes, 'big main', () => { d.remove(); fn(); }), btn(t('stay'), 'big alt', () => d.remove()))); document.body.append(d);
}
const quit = () => ask(t('quitQ'), mine() && mine().host ? t('quitH') : '', t('quit'), home);

// ---- salle d'attente ----
function lobby() {
  const m = mine(); if (!m) return; const keep = document.querySelector('.lob .scroll'), y = keep ? keep.scrollTop : 0;
  const many = st.players.length > 2, clash = S.host && S.game.clash(), teams = new Map();
  for (const p of st.players) { const k = st.mode === 'solo' ? 0 : p.team; teams.has(k) || teams.set(k, []); teams.get(k).push(p); }
  const row = p => h('div', { cls: 'pl' }, shirt(p.sig),
    h('div', { cls: 'n' }, h('b', {}, p.name + (p.id === me ? ` (${t('you')})` : '')), h('span', {}, p.id === me && many && !p.sig ? t('byfriend') : p.ready ? t('ready') : t('notyet'))),
    st.mode !== 'solo' && (m.host || p.id === me) && h('button', { cls: 'line sw', type: 'button', 'aria-label': t('change') + ' ' + p.name, onclick: () => S.send({ t: 'team', id: p.id }), svg: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4 3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7"/></svg>' }),
    p.id !== me && many && btn(p.sig ? t('rescan') : t('scan'), p.sig ? 'line' : 'main', () => scanPage(p.id), { disabled: camState !== 'ok' }));
  const issue = st.issue;
  show('lobby', h('div', { cls: 'page lob' },
    h('header', {}, online ? h('div', {}, h('div', { cls: 'small' }, t('code')), h('div', { cls: 'c' }, S.code)) : h('h2', {}, t('lanOn')), online && btn(t('share'), 'alt', share)),
    h('div', { cls: 'scroll' },
      camState === 'load' && h('div', { cls: 'note' }, t('loading'), h('div', { cls: 'bar' }, h('i', { id: 'aibar', style: `width:${Math.round(vision.progress * 100)}%` }))),
      (camState === 'cam' || camState === 'ai') && h('div', { cls: 'note' }, h('p', {}, camState === 'ai' ? t('c_ai') : vision.camError === 'NotAllowedError' ? t('c_NotAllowedError') : t('c_other')), btn(t('retry'), 'alt', () => { prepare(); render(); }, { style: 'margin-top:10px' })),
      h('div', { cls: 'seg' }, ['solo', 'duo', 'squad'].map(k => h('button', { type: 'button', 'aria-pressed': st.mode === k, disabled: !m.host, onclick: () => S.send({ t: 'mode', v: k }) }, h('span', { svg: folk(SIZE[k]) }), t(k), h('small', {}, t(k + 'D'))))),
      many && h('p', {}, t('scanWhy')), clash && h('div', { cls: 'note' }, t('clash', clash.a, clash.b)),
      [...teams.entries()].sort((a, b) => a[0] - b[0]).map(([k, ps]) => h('div', { cls: 'group' }, h('h3', {}, k ? t('team', k) : t('players')), ps.map(row))),
      h('div', { cls: 'seg' }, [5, 10, 15].map(n => btn(t('min', n), '', () => S.send({ t: 'dur', v: n }), { 'aria-pressed': st.dur === n, disabled: !m.host }))),
      h('div', { cls: 'seg' }, [1, 0].map(n => h('button', { type: 'button', 'aria-pressed': st.lives === n, disabled: !m.host, onclick: () => S.send({ t: 'lives', v: n }) }, t('life' + n), h('small', {}, t('life' + n + 'D'))))),
      h('p', {}, t('lootWhy'))),
    h('div', { cls: 'foot' }, h('p', {}, m.host ? (issue ? t(issue.k, issue.a) : t('careful')) : t('waithost')), m.host && btn(t('start'), 'big main', () => S.send({ t: 'start' }), { disabled: !!issue }), btn(t('quit'), 'line', quit))));
  const n = document.querySelector('.lob .scroll'); if (n) n.scrollTop = y;
}
async function share() {
  const url = server() + '/#' + S.code, text = t('shareT', S.code);
  try { if (NATIVE) return NATIVE.share(server() ? text + ' ' + url : t('shareApp', S.code)); if (navigator.share) return await navigator.share({ title: t('title'), text, url }); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast(t('copied')); } catch { toast(url); }
}

// ---- scanner le haut d'un joueur ----
let scanDone = null;
function scanPage(id) {
  const p = byId(id); if (!p) return; const NEED = 10; let got = [], sig = null;
  document.body.classList.add('live'); startLoop();
  const bar = h('i', { style: 'width:0' }), cap = h('div', { cls: 'cap' });
  const quitScan = () => { scanDone = null; cancelAnimationFrame(raf); stopLoop(); document.body.classList.remove('live'); screen = ''; render(); };
  const aim = () => { got = []; sig = null; bar.style.width = 0; cap.replaceChildren(h('h2', {}, t('scanOf', p.name)), h('p', {}, t('scanHint', p.name)), h('div', { cls: 'bar' }, bar), btn(t('cancel'), 'big line', quitScan)); };
  const done = () => { sig = normalize(got[0].map((_, i) => got.reduce((a, g) => a + g[i], 0))); sfx.hit(); cap.replaceChildren(h('h2', {}, p.name), shirt(sig), h('p', { style: 'text-align:center' }, t('isok')), btn(t('yes'), 'big main', () => { S.send({ t: 'scan', id, sig }); quitScan(); }), btn(t('rescan'), 'big line', aim)); };
  show('scan', h('div', { cls: 'cam scan' }, cap)); aim(); scanDone = quitScan;
  let seen = 0;
  loop((g, W, H, map) => {
    if (screen !== 'scan') return; if (!byId(id)) return quitScan();
    const b = atCenter(vision.tracks); for (const k of vision.tracks) box(g, map(k), k === b ? '#ffc72c' : '#ffffff80');
    if (!sig && b && b.sig && b.last !== seen) { seen = b.last; got.push(b.sig.slice()); bar.style.width = got.length / NEED * 100 + '%'; if (got.length >= NEED) done(); }
  });
}

// ---- dessin par-dessus la caméra ----
let raf = 0;
function loop(draw) {
  cancelAnimationFrame(raf); const g = over.getContext('2d');
  const f = () => {
    raf = requestAnimationFrame(f); const W = innerWidth, H = innerHeight, d = Math.min(2, devicePixelRatio || 1);
    if (over.width !== Math.round(W * d) || over.height !== Math.round(H * d)) { over.width = Math.round(W * d); over.height = Math.round(H * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
    const vw = cam.videoWidth || W, vh = cam.videoHeight || H, k = Math.max(W / vw, H / vh) * vision.scope, ox = (W - vw * k) / 2, oy = (H - vh * k) / 2;
    draw(g, W, H, b => ({ x: b.x * k + ox, y: b.y * k + oy, w: b.w * k, h: b.h * k }));
  }; f();
}
function box(g, b, c) { // coins seulement, pour garder la vue libre
  const l = Math.min(26, b.w * .28, b.h * .2); g.strokeStyle = c; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath();
  for (const [x, y, i, j] of [[b.x, b.y, 1, 1], [b.x + b.w, b.y, -1, 1], [b.x, b.y + b.h, 1, -1], [b.x + b.w, b.y + b.h, -1, -1]]) { g.moveTo(x + i * l, y); g.lineTo(x, y); g.lineTo(x, y + j * l); } g.stroke();
}
const FOE = '#ff3d3d', ALLY = '#1fb97a', ANY = '#ffffff';
// Qui est cette personne ? À 2 c'est forcément l'autre, sinon on compare les couleurs.
export function whois(sig) {
  const o = st.players.filter(p => p.id !== me); if (st.players.length === 2) return o[0]; if (!sig) return null;
  let b = null, bd = .68; for (const p of o) if (p.sig) { const d = distance(sig, p.sig); if (d < bd) { bd = d; b = p; } } return b;
}
const side = p => !p ? ANY : p.team === mine().team ? ALLY : FOE;

// ---- match ----
let inv = [], cur = 0, busyT = 0, reloading = 0, lastShot = 0, holding = false, beam = 0, mark = null, act = null, swapAt = 0, spots = [], target = null, tKey = '', wasAlive = true, H = {}, lastBeep = 0;
const slot = () => inv[cur], arm = () => ARMS[slot().w];
function kit() { inv = [{ w: 'pistol', mag: ARMS.pistol.mag, res: ARMS.pistol.res }, null]; cur = 0; stopActs(); if (H.slots) slots(); }
function stopActs() { clearTimeout(busyT); reloading = 0; act = null; holding = false; zoomTo(1); }
function zoomTo(z) { vision.scope = z; cam.style.transform = z > 1 ? `scale(${z})` : ''; if (H.scope) H.scope.setAttribute('aria-pressed', String(z > 1)); }
function play() {
  document.body.classList.add('live'); startLoop(); H = {}; mark = null; lastBeep = 0; spots = []; tKey = ''; wasAlive = true; kit();
  const up = () => { holding = false; };
  show('play', h('div', { cls: 'cam' },
    h('div', { cls: 'top' }, btn(t('quit'), 'pill', quit), H.clock = h('div', { cls: 'pill clock' }), H.score = h('div', { cls: 'pill score' })),
    H.feed = h('div', { cls: 'feed' }), H.pop = h('div', { cls: 'pop', 'aria-live': 'polite' }), h('div', { cls: 'pill', id: 'off', hidden: !offline, style: 'position:absolute;inset-inline:20px;top:45%;text-align:center' }, t('reconnect')),
    H.loot = h('div', { cls: 'loot', hidden: true }, H.lootB = btn('', 'main', open), H.lootP = h('p', { cls: 'pill' }), H.lootR = h('div', { cls: 'bar', hidden: true }, H.lootI = h('i', {}))),
    H.ctl = h('div', { cls: 'ctl' },
      h('div', { cls: 'lft' }, H.slots = h('div', { cls: 'slots' }), H.med = btn('', 'pill med', heal), h('div', { cls: 'hp' }, H.hpn = h('b', {}), H.arb = h('div', { cls: 'bar ar' }, H.ari = h('i', {})), h('div', { cls: 'bar' }, H.hpb = h('i', {})))),
      h('div', { cls: 'rgt' }, h('div', { cls: 'am' }, H.am = h('b', {}), H.res = h('span', {})), H.scope = btn(t('scope'), 'pill', () => zoomTo(vision.scope > 1 ? 1 : arm().scope)), H.rl = btn(t('reload'), 'pill', reload),
        h('button', { cls: 'trig', type: 'button', onpointerdown: e => { holding = true; fire(e); }, onpointerup: up, onpointercancel: up, onpointerleave: up, onkeydown: e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) fire(e); } }, t('fire')))),
    H.swap = h('div', { cls: 'swap', hidden: true }), H.hurt = h('div', { cls: 'hurt' }), H.mid = h('div', { cls: 'center', hidden: true })));
  slots(); hud(); clearInterval(timer); timer = setInterval(hud, 100); loop(drawPlay);
}
function slots() {
  H.slots.replaceChildren(...inv.map((s, i) => h('button', { type: 'button', cls: 'slot', 'aria-pressed': i === cur, 'aria-label': s ? t(s.w) : '—', disabled: !s, onclick: () => pick(i) }, s && h('span', { svg: icon(s.w) }))));
  H.scope.hidden = !arm().scope; ammoHud();
}
function pick(i) { if (i === cur || !inv[i]) return; clearTimeout(busyT); reloading = 0; zoomTo(1); cur = i; swapAt = performance.now(); sfx.reload(); slots(); pop(t(slot().w)); }
function ammoHud() { const s = slot(); H.am.textContent = s.mag; H.res.textContent = '/ ' + s.res; H.rl.textContent = reloading ? t('reloading') : t('reload'); H.rl.disabled = !!reloading || s.mag === arm().mag || !s.res; }
function hud() {
  if (screen !== 'play' || !st) return; const m = mine(), l = left(), s = Math.ceil(l / 1000); if (!m) return;
  if (m.alive !== wasAlive) { wasAlive = m.alive; if (m.alive) kit(); else { stopActs(); H.swap.hidden = true; } }
  const cnt = st.ph === 'count'; H.clock.textContent = cnt ? `${st.dur}:00` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; H.clock.classList.toggle('hot', !cnt && s <= 20);
  const pts = st.players.filter(p => p.team === m.team).reduce((a, p) => a + p.k, 0), up = st.players.filter(p => p.alive).length, k2 = pts + '/' + up;
  if (H.sc !== k2) { H.sc = k2; H.score.replaceChildren(h('div', {}, t('kills'), h('b', {}, String(pts))), st.lives ? h('div', {}, t('alive'), h('b', {}, String(up))) : ''); }
  H.hpn.textContent = m.alive ? m.hp : 0; H.hpb.style.width = (m.alive ? m.hp : 0) + '%'; H.hp ||= H.hpn.parentNode; H.hp.classList.toggle('low', m.hp <= 25); H.arb.style.visibility = m.ar ? '' : 'hidden'; H.ari.style.width = m.ar * 2 + '%';
  H.med.hidden = !m.med; H.med.textContent = act && act.k === 'heal' ? t('healing') : `${t('med')} × ${m.med}`; H.med.disabled = m.hp >= 100; ammoHud();
  const back = m.alive ? 0 : Math.ceil(Math.max(0, m.back - (performance.now() - st.at)) / 1000), key = cnt ? 'c' + s : !m.alive ? 'd' + back + (st.lives ? up : '') : '';
  if (H.key !== key) {
    H.key = key; H.mid.hidden = !key; H.mid.classList.toggle('clear', cnt || (!m.alive && !!st.lives)); H.ctl.style.visibility = key ? 'hidden' : '';
    if (cnt) { H.mid.replaceChildren(h('div', { cls: 'num' }, String(s)), h('p', {}, t('careful'))); if (s && s <= 3) sfx.beep(); lastBeep = 1; }
    else if (!m.alive && st.lives) H.mid.replaceChildren(h('h1', {}, t('out')), h('h2', {}, t('downby', H.killer || '')), h('p', {}, t('outH')), h('h2', {}, `${t('alive')} : ${up}`));
    else if (!m.alive) H.mid.replaceChildren(h('h1', {}, t('downby', H.killer || '')), h('div', { cls: 'num' }, String(back)), h('p', {}, t('backin', back + ' s')));
    else if (lastBeep) { lastBeep = 0; sfx.beep(1); pop(t('go')); }
  }
}
let popT; function pop(x, c = '#fff') { H.pop.textContent = x; H.pop.style.color = c; clearTimeout(popT); popT = setTimeout(() => { if (H.pop) H.pop.textContent = ''; }, 1600); }
const canAct = () => { const m = mine(); return S && st && st.ph === 'play' && m && m.alive; };
function reload() {
  const s = slot(); if (reloading || !canAct() || s.mag === arm().mag || !s.res) return; sfx.reload(); reloading = performance.now(); act = null; zoomTo(1); ammoHud();
  busyT = setTimeout(() => { reloading = 0; const n = Math.min(arm().mag - s.mag, s.res); s.mag += n; s.res -= n; sfx.reload(); ammoHud(); }, arm().reload);
}
async function fire(e) {
  if (e) e.preventDefault(); unlock(); const now = performance.now(), s = slot(), a = arm(); if (!canAct() || reloading || now - lastShot < a.rate || now - swapAt < 350) return;
  if (!s.mag) { lastShot = now; sfx.empty(); holding = false; if (s.res) reload(); else pop(t('noammo'), '#ffc72c'); return; }
  lastShot = beam = now; act = null; s.mag--; sfx.shot(s.w); ammoHud(); if (!s.mag && s.res) setTimeout(() => { if (slot() === s) reload(); }, 250);
  // cible déjà suivie sous le viseur : touche immédiate ; sinon on analyse l'image du tir
  const fresh = vision.tracks.filter(k => now - k.last < Math.max(220, vision.ms * 1.6)); let p = atCenter(fresh, a.wide), track = p, wn = s.w; const V = vision.video, big = Math.max(V.videoWidth, V.videoHeight);
  if (p) p = { ...p }; else if (!a.auto) { p = await shoot(); track = p && p.track; if (!p || !canAct()) return; } else return;
  const sg = p.sig && track && track.sig ? p.sig.map((v, i) => (v + track.sig[i]) / 2) : p.sig || (track && track.sig), who = whois(sg); if (!who) return;
  if (who.team === mine().team) { sfx.ally(); return pop(t('allyhit', who.name), '#5fe6ab'); }
  if (who.alive) S.send({ t: 'shot', id: who.id, w: wn, head: !!p.head, far: +(p.h / big).toFixed(3) });
}
function heal() { const m = mine(); if (!canAct() || !m.med || m.hp >= 100 || act) return; act = { k: 'heal', at: performance.now(), ms: 1800 }; sfx.reload(); }

// ---- butin ----
const isEmpty = k => k.sig && spots.some(s => s.c === k.c && s.until > performance.now() && distance(s.sig, k.sig) < SAME);
function open() { if (!canAct() || !target || act || isEmpty(target) || target.m > SPOTS[target.c][1] * 1.3) return; act = { k: 'open', at: performance.now(), ms: 1000, c: target.c, sig: target.sig && target.sig.slice(), seen: performance.now() }; zoomTo(1); }
function lootHud(now) {
  target = canAct() && vision.scope === 1 ? thingAtCenter(c => SPOTS[c][0]) : null;
  if (act && act.k === 'open') { const v = vision.video, k = vision.things.find(k => k.c === act.c && Math.abs(v.videoWidth / 2 - k.x - k.w / 2) < k.w * .8 && Math.abs(v.videoHeight / 2 - k.y - k.h / 2) < k.h * .8); if (k) { act.seen = now; if (k.sig) act.sig = k.sig; } if (now - act.seen > 700) act = null; }
  const opening = act && act.k === 'open', key = opening ? 'o' : !target ? '' : isEmpty(target) ? 'e' : target.m > SPOTS[target.c][1] * 1.3 ? 'f' : 'k';
  if (key !== tKey) { tKey = key; H.loot.hidden = !key; H.lootB.hidden = key !== 'k'; H.lootP.hidden = key === 'k'; H.lootR.hidden = key !== 'o'; H.lootB.textContent = t('open'); H.lootP.textContent = t(key === 'o' ? 'opening' : key === 'e' ? 'empty' : 'closer'); }
  if (!act) return; const u = (now - act.at) / act.ms; if (opening) H.lootI.style.width = Math.min(100, u * 100) + '%';
  if (u >= 1) { const a = act; act = null; if (a.k === 'heal') { S.send({ t: 'heal' }); sfx.ally(); } else if (a.sig) S.send({ t: 'loot', c: a.c, sig: a.sig.map(v => +v.toFixed(3)) }); }
}
function got(items) {
  sfx.loot(); const names = []; let ask = null;
  for (const x of items) {
    if (x.startsWith('w:')) { const w = x.slice(2), has = inv.find(s => s && s.w === w); names.push(t(w)); if (has) has.res += ARMS[w].mag * 2; else { const n = { w, mag: ARMS[w].mag, res: ARMS[w].res }, e = inv.indexOf(null); if (e >= 0) { inv[e] = n; clearTimeout(busyT); reloading = 0; cur = e; swapAt = performance.now(); zoomTo(1); } else ask = n; } }
    else if (x === 'ammo') { names.push(t('ammo')); for (const s of inv) if (s) s.res = Math.min(ARMS[s.w].mag * 6, s.res + Math.ceil(ARMS[s.w].mag * (s === slot() ? 1.5 : 1))); }
    else names.push(t(x));
  }
  slots(); pop(t('got', names.join(' + ')), '#ffc72c');
  if (ask) { const off = () => { H.swap.hidden = true; }; H.swap.hidden = false; H.swap.replaceChildren(h('span', { cls: 'pic', svg: icon(ask.w) }), h('h2', {}, t('swapQ', t(ask.w))), h('p', {}, t('swapH', t(slot().w))), h('div', { cls: 'row' }, btn(t('leave'), 'alt', off), btn(t('take'), 'main', () => { clearTimeout(busyT); reloading = 0; zoomTo(1); inv[cur] = ask; swapAt = performance.now(); off(); slots(); }))); }
}
function fight(d) {
  if (!st || screen !== 'play') return; const by = d.by && byId(d.by), to = d.to && byId(d.to);
  if (d.t === 'blocked') { const v = byId(d.id); if (v) pop(t('shielded', v.name)); return; }
  if (d.t === 'loot') return got(d.items); if (d.t === 'empty') return pop(t('empty'));
  if (d.t === 'spots') { spots = d.l.map(s => ({ ...s, until: performance.now() + s.left })); return; }
  if (!by || !to) return;
  if (d.by === me) mark = { at: performance.now(), n: d.n, head: d.head, kill: d.t === 'down' };
  if (d.t === 'hit') { to.hp = d.hp; to.ar = d.ar; if (d.to === me) hurt(); if (d.by === me) sfx.hit(); hud(); }
  if (d.t === 'down') {
    if (d.to === me) { H.killer = by.name; hurt(); sfx.down(); } if (d.by === me) { sfx.kill(); pop(t('points', to.name), '#ffc72c'); }
    const c = p => p.team === mine().team ? 'a' : 'f', r = h('div', {}, h('b', { cls: c(by) }, by.name), h('span', { svg: icon(ARMS[d.w] ? d.w : 'pistol'), style: lang() === 'ar' ? 'transform:scaleX(-1)' : '' }), h('b', { cls: c(to) }, to.name));
    H.feed.append(r); while (H.feed.children.length > 4) H.feed.firstChild.remove(); setTimeout(() => r.remove(), 5000);
  }
}
function hurt() { sfx.hurt(); H.hurt.classList.remove('on'); void H.hurt.offsetWidth; H.hurt.classList.add('on'); }
function tag(g, W, b, col, txt) {
  g.font = '600 15px Rubik, sans-serif'; const tw = g.measureText(txt).width + 34, tx = Math.max(6, Math.min(W - tw - 6, b.x + b.w / 2 - tw / 2)), ty = Math.max(6, b.y - 32);
  g.fillStyle = col === ANY ? '#1c0d10' : col === ALLY ? '#0c7a4d' : '#c3121f'; g.beginPath(); g.roundRect ? g.roundRect(tx, ty, tw, 26, 9) : g.rect(tx, ty, tw, 26); g.fill();
  g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 2.6; g.beginPath(); const ix = tx + 14, iy = ty + 13; // coche = avec toi, losange = contre toi
  if (col === ALLY) { g.moveTo(ix - 5, iy); g.lineTo(ix - 1, iy + 4); g.lineTo(ix + 5, iy - 5); g.stroke(); } else if (col === FOE) { g.moveTo(ix, iy - 6); g.lineTo(ix + 6, iy); g.lineTo(ix, iy + 6); g.lineTo(ix - 6, iy); g.fill(); } else { g.arc(ix, iy, 4, 0, 7); g.stroke(); }
  g.textAlign = 'left'; g.direction = 'ltr'; g.textBaseline = 'middle'; g.fillText(txt, tx + 25, ty + 14);
}
function drawPlay(g, W, HH, map) {
  if (!st || !mine() || screen !== 'play') return; const cx = W / 2, cy = HH / 2, now = performance.now(); let aim = ANY;
  lootHud(now); if (st.ph !== 'play') return; const m = mine();
  for (const k of vision.things) { // coffre posé sur l'objet réel
    if (k.n < 2 || isEmpty(k)) continue; const b = map(k), s = Math.max(26, Math.min(96, Math.min(b.w, b.h) * .55)); g.globalAlpha = k === target ? 1 : .9;
    draw3D(g, CRATE, { x: 0, y: 0, z: 100, yaw: .5 + Math.sin(now / 900 + k.id) * .25, pitch: -.35, f: 100, cx: b.x + b.w / 2, cy: b.y + b.h / 2 - Math.abs(Math.sin(now / 420 + k.id)) * s * .12, scale: s / 16 }); g.globalAlpha = 1;
  }
  const c = atCenter(vision.tracks, arm().wide);
  for (const k of vision.tracks) {
    if (k.n < 2 && now - k.last > 200) continue; const p = whois(k.sig), col = side(p), b = map(k); if (k === c) aim = col;
    g.globalAlpha = p && !p.alive ? .4 : 1; box(g, b, col); tag(g, W, b, col, p ? p.name : t('who')); g.globalAlpha = 1;
  }
  if (!m.alive) return; if (holding && arm().auto) fire();
  const a = arm(), sc = vision.scope > 1, since = now - beam, kick = Math.max(0, 1 - since / 170) * a.kick, f = HH * .92;
  if (sc) { // lunette
    const r = Math.min(W * .47, HH * .4); g.fillStyle = '#1c0d10'; g.beginPath(); g.rect(0, 0, W, HH); g.moveTo(cx + r, cy); g.arc(cx, cy, r, 0, Math.PI * 2, true); g.fill(); g.strokeStyle = '#1c0d10'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - r, cy); g.lineTo(cx - 14, cy); g.moveTo(cx + 14, cy); g.lineTo(cx + r, cy); g.moveTo(cx, cy + 14); g.lineTo(cx, cy + r); g.stroke();
    g.fillStyle = aim === ANY ? '#d3202f' : aim; g.beginPath(); g.arc(cx, cy, 4, 0, 7); g.fill();
  } else {
    const rl = reloading ? Math.sin(Math.min(1, (now - reloading) / a.reload) * Math.PI) : 0, sw = Math.max(0, 1 - (now - swapAt) / 350), bob = Math.sin(now / 700) * .15;
    const pos = { x: 4.4, y: -11.4 + bob - rl * 5 - sw * 16, z: 47 - kick * 3, yaw: -.13, pitch: .1 + kick * .05 - rl * .5, roll: rl * .5, f, cx, cy };
    const tip = Math.max(...a.model.map(b => b[2] + b[5] / 2)), mz = pos.z + tip, mx = cx + (pos.x + tip * Math.sin(pos.yaw)) * f / mz, my = cy - (pos.y + tip * Math.sin(pos.pitch)) * f / mz;
    if (since < 90) { g.globalAlpha = 1 - since / 110; g.lineCap = 'round'; const rays = a.wide ? [[-34, -16], [34, -10], [0, 30], [-14, 24], [20, -34]] : [[0, 0]]; for (const [i, j] of rays) { g.strokeStyle = '#ff2f3f'; g.lineWidth = 6; g.beginPath(); g.moveTo(mx, my); g.lineTo(cx + i, cy + j); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); } g.globalAlpha = 1; }
    draw3D(g, [...a.model, ...HAND], pos);
    if (since < 70) { g.fillStyle = '#fff'; g.save(); g.translate(mx, my); g.rotate(lastShot % 1.5); for (const [r, q] of [[Math.min(30, 16 + a.kick * 7), '#ffc72c'], [10, '#fff']]) { g.fillStyle = q; g.beginPath(); for (let i = 0; i < 16; i++) { const v = i % 2 ? r * .45 : r; g.lineTo(v * Math.cos(i * Math.PI / 8), v * Math.sin(i * Math.PI / 8)); } g.fill(); } g.restore(); }
    // viseur : l'étoile à 8 branches du zellige, plus large pour le fusil à pompe
    const e = a.wide ? 34 : 17 + kick * 5; for (const [c2, w] of [['#1c0d1099', 6], [aim, 3]]) { g.strokeStyle = c2; g.lineWidth = w; g.lineJoin = 'miter'; for (const r of [0, Math.PI / 4]) { g.save(); g.translate(cx, cy); g.rotate(r); g.strokeRect(-e, -e, e * 2, e * 2); g.restore(); } }
    g.fillStyle = aim; g.beginPath(); g.arc(cx, cy, 3, 0, 7); g.fill();
  }
  if (mark && now - mark.at < 550) { const u = (now - mark.at) / 550, q = mark.kill || mark.head ? '#ffc72c' : '#fff'; g.globalAlpha = 1 - u * u; g.strokeStyle = q; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); for (const [i, j] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { g.moveTo(cx + i * 32, cy + j * 32); g.lineTo(cx + i * 46, cy + j * 46); } g.stroke(); g.font = '400 34px Lalezar, sans-serif'; g.textAlign = 'center'; g.direction = 'ltr'; g.fillStyle = q; g.fillText('-' + mark.n, cx, cy - 66 - 22 * u); g.globalAlpha = 1; }
}

// ---- résultats ----
function endPage() {
  const r = ranking(st), m = mine(); if (!m) return; const top = r.filter(x => x.rank === 1), solo = st.mode === 'solo', w = top[0];
  const title = top.length > 1 ? t('draw') : w.team === m.team ? t(solo ? 'youwin' : 'teamwin') : t('win', solo ? w.players[0].name : t('team', w.team));
  const line = (p, rank) => h('div', { cls: rank ? 'rk' : 'rk nr' }, rank && h('span', { cls: 'r' }, String(rank)), shirt(p.sig, true), h('b', {}, p.name + (p.id === me ? ` (${t('you')})` : '')), h('span', { cls: 'v' }, String(p.k), h('small', {}, t('kills'))), h('span', { cls: 'v' }, String(p.d), h('small', {}, t('deaths'))));
  show('end', h('div', { cls: 'page end' }, h('div', { cls: 'scroll' }, h('div', { cls: 'win' }, top.flatMap(x => x.players).slice(0, 4).map(p => shirt(p.sig, true))), h('h1', {}, title),
    solo ? h('div', { cls: 'group' }, r.map(x => line(x.players[0], x.rank))) : r.map(x => h('div', { cls: 'group' }, h('h3', {}, `${x.rank}. ${t('team', x.team)}`), x.players.map(p => line(p))))),
    h('div', { cls: 'foot' }, m.host ? btn(t('rematch'), 'big main', () => S.send({ t: 'again' })) : h('p', {}, t('waitre')), btn(t('quit'), 'big line', quit))));
}

// bouton retour d'Android
window.__back = () => {
  const d = document.querySelector('.dialog'); if (d) return d.remove();
  if (scanDone) return scanDone(); if (screen === 'home') return NATIVE && NATIVE.exit(); if (S && me) return quit(); home();
};
document.addEventListener('contextmenu', e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
const pre = /^#([A-Za-z0-9]{4})$/.exec(location.hash);
home(); if (pre) { if (store.get('Name')) joinPage(pre[1].toUpperCase()); else { const c = pre[1].toUpperCase(); const b = [...document.querySelectorAll('.home .big')][1]; b.replaceWith(btn(t('join') + ' ' + c, 'big alt', () => { unlock(); if (!store.get('Name')) { toast(t('namefirst')); $('name').focus(); } else enter('web', { code: c }); })); } }
