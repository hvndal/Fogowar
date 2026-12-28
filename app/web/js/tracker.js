// Turns location fixes into cleared ground, time spent and the weekly count. Pure logic: no DOM.
import { distance, lonToX, latToY, metresPerCell } from './cells.js';

export const RULES = {
  accuracy: 50,          // metres: worse than this never clears
  indoors: 100,          // metres: this vague still counts as time spent somewhere
  speed: 25 / 3.6,       // m/s: faster than this is a vehicle (a browser cannot tell a bike from a car)
  walking: 3,            // m/s: at this device speed a sudden jump is the GPS correcting itself
  ahead: 10 * 60000,     // ms: a newest time further in the future than this came from a wrong clock
  endM: 150,             // walk starts and ends this close are one place
  cooldown: 60000,       // ms after a fast fix before ground clears again (red lights, bus stops)
  joinMs: 180000,        // a gap is joined only when it is short in time...
  joinM: 250,            // ...and in distance
  radius: 35,
  swath: 70,             // cleared area / swath = "distance of new ground"
  stayM: 80,             // staying put
  stayMs: 30 * 60000,
  campfire: 20 * 60      // seconds at one place before a campfire
};

export function weekKey(t) {
  const d = new Date(t);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - (d.getDay() + 6) % 7);           // Monday
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export class Tracker {
  /** speed: the iPhone app already drops drives with the motion sensor, so it passes its own higher limit */
  constructor(state, cells, { speed = RULES.speed } = {}) {
    this.state = state;
    this.cells = cells;
    this.limit = speed;
    this.recent = [];          // the last half minute of fixes, for when the device gives no speed
    this.raw = null;           // previous fix, whatever it was worth
    this.corrected = false;    // the last fix was a GPS correction
    this.path = null;          // previous fix that may be joined to
    this.vehicleUntil = 0;
    this.stay = null;          // {lat, lon, clock}
  }

  /** forget continuity: after a pause, a restore or an erase. Nothing is joined across it. */
  reset() { this.raw = null; this.recent = []; this.stay = null; this.vehicleUntil = 0; this.cut(); }
  cut() {
    this.path = null;
    if (this.state.last) this.state.last.t = 0;
  }

  /** a new week: the one before is kept, so a walk delivered late (or not yet counted) is not lost */
  rollWeek(t) {
    const key = weekKey(t), S = this.state, w = S.week;
    if (key <= w.key && w.key <= weekKey(Date.now())) return;
    if (w.key && w.key < key) S.prevWeek = w;
    S.week = { key, area: 0, done: false };
  }

  /** counts every week whose goal has been met and not counted yet; returns how many that was */
  settle(goalMetres) {
    let n = 0;
    for (const w of [this.state.prevWeek, this.state.week]) {
      if (!w || w.done || w.area / RULES.swath < goalMetres) continue;
      w.done = true;
      this.state.questsDone++;
      n++;
    }
    return n;
  }

  credited(t, area) {
    const S = this.state, key = weekKey(t);
    this.rollWeek(t);
    if (key === S.week.key) S.week.area += area;
    else if (key < S.week.key) {
      if (!S.prevWeek || key > S.prevWeek.key) S.prevWeek = { key, area: 0, done: false };
      if (key === S.prevWeek.key) S.prevWeek.area += area;
    }
  }

  /** where walks start and end is where people live and work: postcards keep away from these */
  noteEnd(p) {
    const ends = this.state.ends;
    const near = ends.find(e => distance(e.lat, e.lon, p.lat, p.lon) < RULES.endM);
    if (near) { near.n++; return; }
    if (ends.length >= 300) ends.sort((a, b) => b.n - a.n).splice(250);
    ends.push({ lat: p.lat, lon: p.lon, n: 1 });
  }

  /**
   * fix: {lat, lon, accuracy, speed, t}. Returns null for a fix that is unusable or already handled,
   * else {ok, newCells, area, moving, why}.
   */
  push(fix) {
    const S = this.state;
    const { lat, lon, t } = fix;
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(t) || Math.abs(lat) > 85 || Math.abs(lon) > 180) return null;
    if (S.lastT > Date.now() + RULES.ahead) S.lastT = 0;              // the clock was ahead once: do not wait for it
    if (t <= S.lastT || t > Date.now() + 120000) return null;
    S.lastT = t;
    // nothing gathered while paused is ever used
    if (S.paused || (S.pausedAt && t >= S.pausedAt && t <= S.resumedAt)) return null;

    const acc = Number.isFinite(fix.accuracy) && fix.accuracy >= 0 ? fix.accuracy : Infinity;
    const device = Number.isFinite(fix.speed) && fix.speed >= 0 ? fix.speed : null;
    if (acc > RULES.accuracy) {
      // indoors a phone is this vague for hours: it clears nothing, but the time there still counts
      if (acc <= RULES.indoors && t >= this.vehicleUntil && !(device > this.limit)) this.stayed(lat, lon, t);
      return { ok: false, why: 'rough', newCells: 0, area: 0, moving: false };
    }

    const prev = this.raw;
    this.raw = { lat, lon, t, acc };
    const dt = prev ? (t - prev.t) / 1000 : 0;
    const d = prev ? distance(prev.lat, prev.lon, lat, lon) : 0;
    const implied = prev && dt >= 1 && dt <= 60 ? d / dt : null;
    const jumped = implied !== null && implied > this.limit && d > acc + prev.acc;
    const corrected = jumped && !this.corrected && device !== null && device <= RULES.walking;     // never twice running
    this.corrected = corrected;
    // with no speed from the device, a slow drive only shows over a longer stretch
    this.recent = corrected ? [] : this.recent.filter(r => t - r.t <= 30000);
    const old = this.recent[0];
    const average = device === null && old && t - old.t >= 15000
      ? (distance(old.lat, old.lon, lat, lon) - acc - old.acc) / ((t - old.t) / 1000) : 0;
    this.recent.push({ lat, lon, t, acc });
    if (corrected) this.cut();                                        // nothing is joined across it, nothing else is lost
    else if ((device !== null && device > this.limit) || jumped || average > this.limit) {
      this.vehicleUntil = t + RULES.cooldown;
      this.stay = null;
      this.cut();                                                     // the ride itself is never filled in
      return { ok: false, why: 'vehicle', newCells: 0, area: 0, moving: true };
    }
    if (t < this.vehicleUntil) return { ok: false, why: 'vehicle', newCells: 0, area: 0, moving: false };
    this.stayed(lat, lon, t);

    const moving = device !== null ? device > .5 : implied !== null && implied > .6 && d > 3;
    let from = this.path || S.last;
    if (from) {
      const gap = t - from.t, len = distance(from.lat, from.lon, lat, lon);
      if (!(gap >= 0 && gap <= RULES.joinMs && len <= RULES.joinM && len <= this.limit * Math.max(gap / 1000, 1) + acc)) from = null;
    }
    if (!from) {                                                      // a walk starts here; the last one ended at S.last
      if (S.last) this.noteEnd(S.last);
      this.noteEnd({ lat, lon });
    }
    const added = from
      ? this.cells.reveal(from.lat, from.lon, lat, lon, RULES.radius)
      : this.cells.reveal(lat, lon, lat, lon, RULES.radius);
    this.path = S.last = { lat, lon, t };
    const m = metresPerCell(lat), area = added * m * m;
    if (added) {
      S.area += area;
      this.credited(t, area);
    }
    return { ok: true, newCells: added, area, moving };
  }

  /** time spent: kept per ~75 m square for the campfires */
  stayed(lat, lon, t) {
    const s = this.stay;
    if (s && distance(s.lat, s.lon, lat, lon) < RULES.stayM && t - s.clock <= RULES.stayMs) {
      this.credit(s.lat, s.lon, (t - s.clock) / 1000);
      s.clock = t;
    } else this.stay = { lat, lon, clock: t };
  }

  /** the phone lying still sends no fixes: while the app is open, the clock still counts */
  tick(now = Date.now()) {
    const s = this.stay;
    if (!s || this.state.paused || now - s.clock < 60000) return;
    this.credit(s.lat, s.lon, Math.min(120, (now - s.clock) / 1000));
    s.clock = now;
  }

  credit(lat, lon, seconds) {
    if (!(seconds > 0)) return;
    const key = (Math.floor(lonToX(lon)) >> 2) + ',' + (Math.floor(latToY(lat)) >> 2);
    const D = this.state.dwell;
    const d = D[key] || (D[key] = { s: 0, lat, lon });
    d.s += seconds;
    const keys = Object.keys(D);
    if (keys.length > 700) {
      keys.sort((a, b) => D[a].s - D[b].s).slice(0, 150).forEach(k => { delete D[k]; });
    }
  }
}

/** neighbouring squares are one place; most time first */
export function places(dwell) {
  const out = [];
  for (const d of Object.values(dwell).sort((a, b) => b.s - a.s)) {
    const near = out.find(p => distance(p.lat, p.lon, d.lat, d.lon) < 150);
    if (near) near.s += d.s;
    else out.push({ lat: d.lat, lon: d.lon, s: d.s });
  }
  return out.sort((a, b) => b.s - a.s);
}
export const campfires = dwell => places(dwell).filter(p => p.s >= RULES.campfire).slice(0, 5);
