let ac, out;
export function unlock() { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); if (!out) { out = ac.createGain(); out.gain.value = .5; out.connect(ac.destination); } } catch {} }
function tone(f0, f1, dur, type = 'square', vol = .3, at = 0) {
  if (!ac || ac.state !== 'running') return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + .02);
}
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch {} };
export const sfx = {
  shot(w) {
    const [a, b, d, v] = { smg: [1900, 500, .07, .16], rifle: [1300, 220, .1, .22], shotgun: [420, 50, .3, .4], sniper: [2200, 70, .45, .32] }[w] || [1500, 180, .16, .25];
    tone(a, b, d, 'sawtooth', v); if (w === 'shotgun' || w === 'sniper') { tone(150, 40, .28, 'square', .35); buzz(40); }
  }, loot() { [440, 660, 990].forEach((f, i) => tone(f, f * 1.05, .1, 'triangle', .4, i * .07)); buzz(30); }, empty() { tone(160, 120, .06, 'square', .2); },
  hit() { tone(900, 1400, .07, 'square', .25); tone(1400, 1900, .08, 'square', .2, .07); buzz(25); },
  ally() { tone(300, 300, .12, 'sine', .3); }, hurt() { tone(220, 60, .28, 'sawtooth', .45); buzz(160); },
  down() { tone(500, 50, .8, 'sawtooth', .45); buzz([200, 80, 300]); }, kill() { [660, 880, 1320].forEach((f, i) => tone(f, f, .12, 'square', .22, i * .08)); buzz([30, 40, 60]); },
  groan() { const f = 70 + Math.random() * 40; tone(f * 1.5, f, .7, 'sawtooth', .12); tone(f * 1.1, f * .8, .9, 'triangle', .22, .1); }, splat() { tone(200, 45, .25, 'sawtooth', .3); }, wave() { [196, 233, 196].forEach((f, i) => tone(f, f, .25, 'sawtooth', .22, i * .22)); },
  magout() { tone(260, 140, .06, 'square', .25); tone(120, 70, .12, 'triangle', .4, .22); }, magin() { tone(180, 420, .05, 'square', .35); tone(620, 300, .05, 'square', .25, .05); buzz(20); }, rack() { tone(700, 350, .05, 'sawtooth', .22); tone(350, 800, .06, 'sawtooth', .22, .11); buzz(15); },
  reload() { tone(300, 600, .07, 'square', .15); tone(600, 900, .08, 'square', .15, .3); }, beep(last) { tone(last ? 1040 : 520, last ? 1040 : 520, last ? .5 : .12, 'square', .25); },
  end() { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .22, 'triangle', .4, i * .16)); }
};
