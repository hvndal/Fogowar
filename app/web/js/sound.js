// Quiet synthesized sounds (wood, paper, small bells; D major pentatonic) and haptics.
import { post, native } from './native.js';

const PENTA = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25, 739.99, 880, 987.77];
export const feel = { sound: true, haptics: true };

let ctx = null, out = null, noiseBuf = null;

function unlock() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || !feel.sound) return;
  try {
    ctx = new AC();
    out = ctx.createGain();
    out.gain.value = 0.7;
    out.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { ctx = null; }
}
let touched = false;
export function listenForTaps() {
  const go = e => { if (e.isTrusted) touched = true; unlock(); };
  ['pointerup', 'keydown', 'touchend', 'click'].forEach(ev => window.addEventListener(ev, go, { capture: true, passive: true }));
}

function tone(freq, at, dur, gain, o = {}) {
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(freq, at);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + (o.attack || .004));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g); g.connect(out);
  osc.start(at); osc.stop(at + dur + .02);
}
function noise(at, dur, gain, o = {}) {
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noiseBuf;
  f.type = o.type || 'bandpass';
  f.frequency.setValueAtTime(o.freq || 1000, at);
  if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, at + dur);
  f.Q.value = o.q || .8;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + (o.attack || .005));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f); f.connect(g); g.connect(out);
  src.start(at, Math.random() * 1.2); src.stop(at + dur + .02);
}
const marimba = (f, at, g) => { tone(f, at, .35, g); tone(f * 4, at, .06, g * .3); };
const bell = (f, at, g, d = .9) => { tone(f, at, d, g); tone(f * 2.76, at, d * .45, g * .35); };

const SOUNDS = {
  tap: t => { tone(390, t, .07, .18, { type: 'triangle', to: 240 }); noise(t, .025, .06, { freq: 1800, q: 2 }); },
  open: t => noise(t, .13, .07, { freq: 900, to: 2800, q: .7, attack: .03 }),
  close: t => noise(t, .13, .07, { freq: 2600, to: 800, q: .7, attack: .03 }),
  cloud: t => { noise(t, .28, .09, { type: 'lowpass', freq: 800, q: 1.2, attack: .06 }); tone(PENTA[3], t + .02, .22, .04, { attack: .05 }); },
  pin: t => { tone(260, t, .12, .25, { to: 120 }); noise(t, .02, .08, { freq: 900 }); },
  stamp: t => { tone(110, t, .09, .3, { type: 'triangle', to: 70 }); noise(t, .06, .12, { freq: 1200, q: .6 }); marimba(PENTA[5], t + .12, .2); marimba(PENTA[7], t + .24, .2); },
  quest: t => { [3, 5, 6, 8].forEach((s, i) => marimba(PENTA[s], t + i * .14, .22)); bell(PENTA[8], t + .62, .1); },
  fire: t => { noise(t, .12, .12, { freq: 3400, q: 1 }); noise(t + .1, .55, .14, { type: 'lowpass', freq: 250, to: 900, attack: .2 }); },
  print: t => { for (let i = 0; i < 6; i++) noise(t + i * .1, .035, .07, { freq: 3200, q: 5 }); },
  erase: t => { tone(130, t, .35, .25, { to: 55 }); noise(t, .3, .07, { type: 'lowpass', freq: 500 }); }
};

export function play(name) {
  if (!feel.sound || !ctx || ctx.state !== 'running' || document.hidden) return;
  try { SOUNDS[name](ctx.currentTime + .005); } catch (e) { /* a failed sound is never an error */ }
}

/** light | medium | success */
export function haptic(style) {
  if (!feel.haptics || document.hidden) return;
  if (native) { post({ type: 'haptic', style }); return; }
  if (!touched || typeof navigator.vibrate !== 'function') return;
  try { navigator.vibrate({ light: 8, medium: 18, success: [12, 60, 24] }[style] || 8); } catch (e) { /* not allowed here */ }
}
