/* Synthesised sound (INTERACTIONS.md section 9): wood, paper, felt, small bells, soft air, D major pentatonic.
   Silent until the first tap. Frequent sounds have versions that are shuffled, with pitch and level varied. */
const PENTA = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25, 739.99, 880, 987.77];
const Settings = { sfx: true, ambience: 'walking', haptics: true };

const Sound = {
  ctx: null, out: null, noiseBuf: null, voices: [], bags: {}, night: false, log: [],
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.9;
      const lim = this.ctx.createDynamicsCompressor();
      this.out.connect(lim); lim.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { this.ctx = null; }
  },
  variant(name, n) {                               // every version once before any repeats, never twice in a row
    let b = this.bags[name];
    if (!b || !b.left.length) {
      const left = Array.from({ length: n }, (_, i) => i).sort(() => Math.random() - .5);
      if (b && n > 1 && left[left.length - 1] === b.last) left.unshift(left.pop());
      b = this.bags[name] = { left, last: b ? b.last : -1 };
    }
    return (b.last = b.left.pop());
  },
  tone(freq, at, dur, gain, o = {}) {
    const c = this.ctx, osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, at);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, at + (o.toTime || dur));
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(gain, .0002), at + (o.attack || .004));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(g); g.connect(this.out);
    osc.start(at); osc.stop(at + dur + .02);
  },
  noise(at, dur, gain, o = {}) {
    const c = this.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noiseBuf;
    f.type = o.type || 'bandpass';
    f.frequency.setValueAtTime(o.freq || 1000, at);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, at + dur);
    f.Q.value = o.q || 0.8;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(gain, .0002), at + (o.attack || .005));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f); f.connect(g); g.connect(this.out);
    src.start(at, Math.random() * 1.2); src.stop(at + dur + .02);
  },
  marimba(f, at, g) { this.tone(f, at, .35, g); this.tone(f * 4, at, .06, g * .3); this.tone(f * 10, at, .02, g * .08); },
  bell(f, at, g, d = .9) { this.tone(f, at, d, g); this.tone(f * 2.76, at, d * .45, g * .35); this.tone(f * 5.4, at, d * .2, g * .15); },

  /** play a named sound. o: {step, delay, species} */
  play(name, o = {}) {
    this.log.push(name); if (this.log.length > 60) this.log.shift();
    if (!Settings.sfx || !this.ctx || this.ctx.state === 'closed') return;
    const reward = /story|stamp|fanfare|shop|camp\.kindle|recap|walk\.|fog\.first/.test(name);
    const t0 = this.ctx.currentTime + .005 + (o.delay || 0);
    this.voices = this.voices.filter(v => v > this.ctx.currentTime);
    if (this.voices.length >= 4 && !reward) return;
    this.voices.push(t0 + .25);
    const lv = (this.night ? .71 : 1) * (0.9 + Math.random() * .2);      // 3 dB softer at night
    const cents = c => Math.pow(2, (Math.random() * 2 - 1) * c / 1200);
    const n = (name_, k) => this.variant(name_, k);
    try {
      switch (name) {
        case 'ui.tap': { const f = [390, 440, 330][n(name, 3)] * cents(50); this.tone(f, t0, .07, .22 * lv, { type: 'triangle', to: f * .6 }); this.noise(t0, .025, .08 * lv, { freq: 1800, q: 2 }); break; }
        case 'ui.tick': { const f = [1500, 1750][n(name, 2)] * cents(50); this.tone(f, t0, .025, .08 * lv, { type: 'square' }); break; }
        case 'ui.toggle': { const up = o.on !== false; this.tone((up ? 620 : 820) * cents(30), t0, .04, .13 * lv, { type: 'triangle' }); this.tone((up ? 930 : 560) * cents(30), t0 + .045, .05, .13 * lv, { type: 'triangle' }); break; }
        case 'ui.done': this.marimba(PENTA[3], t0, .2 * lv); this.marimba(PENTA[5], t0 + .09, .22 * lv); break;
        case 'ui.nope': this.tone(180, t0, .16, .25 * lv, { type: 'triangle', to: 120 }); break;
        case 'ui.caution': this.tone(200, t0, .09, .25 * lv, { type: 'triangle' }); this.tone(170, t0 + .13, .1, .25 * lv, { type: 'triangle' }); break;
        case 'creator.ratchet': this.marimba(PENTA[(o.step || 0) % PENTA.length], t0, .2 * lv); break;
        case 'creator.shuffle': for (let i = 0; i < 7; i++) this.noise(t0 + i * .07, .03, .1 * lv, { freq: 2600 + Math.random() * 1600, q: 1.5 }); break;
        case 'creator.done': [2, 3, 5].forEach((s, i) => this.marimba(PENTA[s], t0 + i * .08, .2 * lv)); break;
        case 'card.open': case 'card.close': {
          const up = name === 'card.open', k = [1, 1.12][n(name, 2)] * cents(60);
          this.noise(t0, .13, .09 * lv, { freq: (up ? 900 : 2600) * k, to: (up ? 2800 : 800) * k, q: .7, attack: .03 }); break;
        }
        case 'walk.start': this.step(t0, 140, lv); this.step(t0 + .14, 190, lv); this.marimba(PENTA[5], t0 + .28, .14 * lv); break;
        case 'walk.stop': this.step(t0, 190, lv); this.step(t0 + .16, 130, lv); break;
        case 'walk.hold': this.tone(PENTA[Math.min(o.step || 0, 9)], t0, .05, .12 * lv, { type: 'triangle' }); break;
        case 'cam.home': this.bell(PENTA[7], t0, .1 * lv, .4); break;
        case 'fog.puff': {                                             // climbs a five-note scale on new ground
          const base = PENTA[Math.min(o.step || 0, 5)];
          this.noise(t0, .28, .12 * lv, { type: 'lowpass', freq: base * 2.4 * cents(40), q: 1.2, attack: .06 });
          this.tone(base, t0 + .02, .22, .06 * lv, { attack: .05 }); break;
        }
        case 'fog.tap': this.noise(t0, .12, .1 * lv, { type: 'lowpass', freq: 500 * cents(100), attack: .012 }); break;
        case 'fog.first':
          this.noise(t0, 1.3, .1 * lv, { type: 'lowpass', freq: 300, to: 2400, attack: .4 });
          [0, 3, 5, 7].forEach((s, i) => this.tone(PENTA[s], t0 + .2 + i * .18, .9, .07 * lv, { attack: .08 })); break;
        case 'recap.done': [0, 2, 3].forEach((s, i) => this.marimba(PENTA[s + 2], t0 + i * .13, .2 * lv)); break;
        case 'story.found': { const k = n(name, 2); this.marimba(PENTA[k ? 5 : 3], t0, .3 * lv); this.marimba(PENTA[k ? 8 : 7], t0 + .12, .3 * lv); break; }
        case 'spot.found': this.bell(PENTA[8] * cents(20), t0, .16 * lv); break;
        case 'stamp': this.tone(110 * cents(60), t0, .09, .35 * lv, { type: 'triangle', to: 70 }); this.noise(t0, .06, .14 * lv, { freq: 1200, q: .6 }); break;
        case 'quest.step': this.noise(t0, .1, .08 * lv, { freq: 1700 * cents(60), q: 3 }); this.marimba(PENTA[6], t0 + .05, .14 * lv); break;
        case 'quest.fanfare': [3, 5, 6, 8].forEach((s, i) => this.marimba(PENTA[s], t0 + i * .14, .28 * lv)); this.bell(PENTA[8], t0 + .62, .12 * lv); break;
        case 'camp.kindle': this.noise(t0, .12, .15 * lv, { freq: 3400, q: 1 }); this.noise(t0 + .1, .55, .2 * lv, { type: 'lowpass', freq: 250, to: 900, attack: .2 });
          [.3, .44, .6].forEach(d => this.noise(t0 + d, .02, .14 * lv, { freq: 2500, q: 4 })); break;
        case 'camp.whoosh': { const out = o.out; this.noise(t0, .26, .13 * lv, { freq: (out ? 1800 : 500) * cents(80), to: out ? 400 : 2000, q: .8, attack: .1 }); break; }
        case 'camp.out': this.noise(t0, .5, .12 * lv, { type: 'highpass', freq: 3000, to: 6000, attack: .02 }); break;
        case 'pin.drop': this.tone(260 * cents(60), t0, .12, .3 * lv, { to: 120 }); this.noise(t0, .02, .09 * lv, { freq: 900 }); break;
        case 'pin.lift': this.tone(140 * cents(60), t0, .11, .25 * lv, { to: 320 }); break;
        case 'pet.voice': {
          const k = cents(150);
          if (o.species === 'cat') this.tone(620 * k, t0, .34, .14 * lv, { type: 'triangle', to: 880 * k, toTime: .14, attack: .05 });
          else if (o.species === 'raccoon') [0, .07, .14].forEach(d => this.tone((900 + d * 1800) * k, t0 + d, .05, .1 * lv, { type: 'square', to: 1300 * k }));
          else { this.tone(300 * k, t0, .09, .26 * lv, { type: 'sawtooth', to: 170 * k }); this.noise(t0, .05, .07 * lv, { freq: 700 }); }
          break;
        }
        case 'hero.hey': { const k = cents(30); this.tone(PENTA[3] * k, t0, .11, .15 * lv, { type: 'triangle' }); this.tone(PENTA[5] * k, t0 + .12, .16, .15 * lv, { type: 'triangle' }); break; }
        case 'share.print': for (let i = 0; i < 8; i++) this.noise(t0 + i * .1, .035, .08 * lv, { freq: 3200 * cents(30), q: 5 }); break;
        case 'shop.thanks': [5, 7, 8, 9].forEach((s, i) => this.bell(PENTA[s], t0 + i * .09, .09 * lv, .7)); break;
        case 'data.erase': this.tone(130 * cents(100), t0, .35, .3 * lv, { to: 55 }); this.noise(t0, .3, .08 * lv, { type: 'lowpass', freq: 500 }); break;
      }
    } catch (e) { this.err = name + ': ' + e.message; }        // a failed sound is never an error for the person
  },
  step(at, f, lv) { this.noise(at, .09, .18 * lv, { type: 'lowpass', freq: f * 5 }); this.tone(f, at, .08, .18 * lv, { to: f * .6 }); },

  /** ambience: only while walking by default, never just because the app opened */
  ambient(walking, time) {
    if (!this.ctx || !Settings.sfx) return;
    const on = Settings.ambience === 'always' || (Settings.ambience === 'walking' && walking);
    if (!on || document.hidden) return;
    const t0 = this.ctx.currentTime + .01;
    try {
      if (Math.random() < .5) this.noise(t0, 1.6, .012, { type: 'lowpass', freq: 420, to: 300, attack: .7 });     // lapping water
      if (time === 'night') { if (Math.random() < .7) for (let i = 0; i < 4; i++) this.tone(4200, t0 + i * .06, .03, .006); }
      else if (time === 'winter') this.noise(t0, 1.8, .007, { type: 'highpass', freq: 4000, attack: .8 });
      else if (Math.random() < .35) { const f = 2300 + Math.random() * 900; this.tone(f, t0, .09, .014, { to: f * 1.25 }); this.tone(f * 1.1, t0 + .13, .1, .012, { to: f * .9 }); }
    } catch (e) { /* ignore */ }
  }
};

/* ---------- haptics: navigator.vibrate only where it exists, only after a tap ---------- */
const HAPTIC = {
  tap: 10, tick: 4, on: 8, off: 6, settle: 12, puff: 8, street: 18, squish: 6, pet: 14, thunk: 26, notch: 20,
  locked: 14, trail: [10, 50, 10], done: [10, 70, 18], caution: [30, 60, 30], nope: [25, 40, 25, 40, 25],
  found: [12, 88, 30], kindle: [30, 30, 8, 80, 8, 100, 8], cheer: [15, 105, 20, 100, 35, 25, 120]
};
let userTapped = false;
function haptic(name) {
  if (!Settings.haptics || !userTapped || typeof navigator.vibrate !== 'function') return;
  try { navigator.vibrate(HAPTIC[name] || 8); } catch (e) { /* not allowed here */ }
}
function firstTap() {
  const go = e => { if (e.isTrusted) userTapped = true; Sound.unlock(); };
  ['pointerup', 'keydown', 'touchend', 'click'].forEach(ev => window.addEventListener(ev, go, { capture: true, passive: true }));
  window.addEventListener('pointerdown', () => Sound.unlock(), { capture: true, passive: true });
}
