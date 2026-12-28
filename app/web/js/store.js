// Everything stays on this device, in IndexedDB. One transaction per save, so the ground and the rest never disagree.

const NAME = 'mosswalk';
const num = (v, lo, hi, d) => (Number.isFinite(v) && v >= lo && v <= hi ? v : d);
const str = (v, max, d = '') => (typeof v === 'string' ? v.slice(0, max) : d);
const oneOf = (v, list, d) => (list.includes(v) ? v : d);

export const LANGS = ['en-US', 'en-CA', 'ja', 'es-US', 'pt-BR', 'fr-CA'];
export const LOOK = {
  skin: ['porcelain', 'honey', 'amber', 'umber', 'deep'],
  hairStyle: ['buzz', 'short', 'bob', 'long', 'ponytail', 'bun', 'curls', 'afro', 'puffs', 'braids', 'locs', 'spiky'],
  hair: ['ink', 'cocoa', 'auburn', 'blonde', 'ginger', 'berry', 'violet', 'lagoon', 'silver'],
  top: ['sky', 'tomato', 'mint', 'sun', 'rose', 'grape', 'snow', 'navy'],
  hat: ['none', 'cap', 'beanie', 'bucket', 'straw', 'headphones', 'flower', 'flowercrown', 'rainhat', 'ranger', 'starbeanie', 'crown']
};
export const PETS = ['dog', 'cat', 'raccoon'];

export function freshState() {
  return {
    v: 1,
    settings: { lang: 'auto', units: 'auto', sound: true, haptics: true },
    look: { skin: 'honey', hairStyle: 'short', hair: 'cocoa', top: 'sky', hat: 'straw' },
    pet: { sp: 'dog', name: '' },
    seen: false,               // the welcome card has been answered
    locWanted: false,          // the person asked to be shown: keep following along on later opens
    paused: false, pausedAt: 0, resumedAt: 0,
    pins: [],                  // {id, lat, lon, note, t}
    found: [],                 // {id, title, lang, lat, lon, t}
    dwell: {},                 // "x,y" (zoom 19) -> {s, lat, lon}
    week: { key: '', area: 0, done: false },
    prevWeek: null,            // the week before, for walks that arrive late
    questsDone: 0,
    ends: [],                  // {lat, lon, n} where walks started and ended: kept off postcards
    askedKeep: false,          // the browser has been asked not to throw the map away
    area: 0,                   // square metres ever cleared
    lastT: 0,                  // newest location time handled; older ones are ignored
    last: null,                // {lat, lon, t} of the last ground cleared
    view: null                 // {lat, lon, zoom}
  };
}

const point = p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;

/** a saved or imported state is never trusted: anything odd falls back to the default */
export function cleanState(raw) {
  const s = freshState();
  if (!raw || typeof raw !== 'object') return s;
  const g = raw.settings || {};
  s.settings.lang = oneOf(g.lang, ['auto', ...LANGS], 'auto');
  s.settings.units = oneOf(g.units, ['auto', 'km', 'mi'], 'auto');
  s.settings.sound = g.sound !== false;
  s.settings.haptics = g.haptics !== false;
  const l = raw.look || {};
  for (const k in LOOK) s.look[k] = oneOf(l[k], LOOK[k], s.look[k]);
  const p = raw.pet || {};
  s.pet.sp = oneOf(p.sp, PETS, 'dog');
  s.pet.name = str(p.name, 16);
  s.seen = raw.seen === true;
  s.locWanted = raw.locWanted === true;
  s.paused = raw.paused === true;
  s.pausedAt = num(raw.pausedAt, 0, 1e14, 0);
  s.resumedAt = num(raw.resumedAt, 0, 1e14, 0);
  if (Array.isArray(raw.pins)) {
    s.pins = raw.pins.filter(point).slice(0, 5000)
      .map(q => ({ id: str(q.id, 40) || newId(), lat: q.lat, lon: q.lon, note: str(q.note, 500), t: num(q.t, 0, 1e14, 0) }));
  }
  if (Array.isArray(raw.found)) {
    s.found = raw.found.filter(q => point(q) && typeof q.title === 'string' && /^[a-z]{2,3}:\d+$/.test(q.id)).slice(0, 20000)
      .map(q => ({ id: q.id, title: str(q.title, 300), lang: oneOf(q.lang, ['en', 'ja', 'es', 'pt', 'fr'], 'en'), lat: q.lat, lon: q.lon, t: num(q.t, 0, 1e14, 0) }));
  }
  if (raw.dwell && typeof raw.dwell === 'object') {
    for (const [k, d] of Object.entries(raw.dwell).slice(0, 2000)) {
      if (/^\d{1,7},\d{1,7}$/.test(k) && point(d)) s.dwell[k] = { s: num(d.s, 0, 1e9, 0), lat: d.lat, lon: d.lon };
    }
  }
  const week = w => ({ key: str(w.key, 10), area: num(w.area, 0, 1e12, 0), done: w.done === true });
  s.week = week(raw.week || {});
  if (raw.prevWeek && typeof raw.prevWeek === 'object') s.prevWeek = week(raw.prevWeek);
  if (Array.isArray(raw.ends)) s.ends = raw.ends.filter(point).slice(0, 300).map(e => ({ lat: e.lat, lon: e.lon, n: num(e.n, 1, 1e9, 1) }));
  s.askedKeep = raw.askedKeep === true;
  s.questsDone = num(raw.questsDone, 0, 1e6, 0);
  s.area = num(raw.area, 0, 1e13, 0);
  s.lastT = num(raw.lastT, 0, 1e14, 0);
  if (point(raw.last)) s.last = { lat: raw.last.lat, lon: raw.last.lon, t: num(raw.last.t, 0, 1e14, 0) };
  if (point(raw.view)) s.view = { lat: raw.view.lat, lon: raw.view.lon, zoom: num(raw.view.zoom, 0, 19, 16) };
  return s;
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const done = tx => new Promise((res, rej) => {
  tx.oncomplete = () => res();
  tx.onerror = tx.onabort = () => rej(tx.error);
});

/* Only one open copy of the app may write. Every save raises a number on disk; a copy that finds a number it
   did not write is out of date, and reloads instead of writing its old memory over the newer one. */
export const Store = {
  db: null,
  durableT: 0,                 // the lastT that is really on disk
  rev: 0,                      // the save number this copy last read or wrote
  stale: false,                // another copy has saved since
  onStale: null,
  chain: Promise.resolve(),

  async open() {
    try {
      const open = indexedDB.open(NAME, 1);
      open.onupgradeneeded = () => {
        open.result.createObjectStore('kv');
        open.result.createObjectStore('chunks');
      };
      this.db = await req(open);
      this.db.onversionchange = () => this.db.close();
      return true;
    } catch (e) {
      this.db = null;
      return false;
    }
  },

  async load() {
    if (!this.db) return { state: freshState(), chunks: [] };
    const tx = this.db.transaction(['kv', 'chunks'], 'readonly');
    const c = tx.objectStore('chunks');
    const [raw, rev, keys, values] = await Promise.all([req(tx.objectStore('kv').get('state')), req(tx.objectStore('kv').get('rev')), req(c.getAllKeys()), req(c.getAll())]);
    const state = cleanState(raw);
    this.rev = rev || 0;
    this.durableT = state.lastT;
    return { state, chunks: keys.map((k, i) => [k, values[i]]) };
  },

  /** one thing at a time, in the order asked */
  queue(job) {
    return (this.chain = this.chain.then(job, job));
  },

  outOfDate() {
    this.stale = true;
    if (this.onStale) this.onStale();
    return false;
  },

  /** true once the state is on disk; false if this copy is out of date and nothing was written */
  save(state, cells) {
    return this.queue(async () => {
      if (!this.db) { this.durableT = state.lastT; return true; }      // memory only: nothing more can be promised
      if (this.stale) return false;
      let keys = [], t = 0, other = false;
      const tx = this.db.transaction(['kv', 'chunks'], 'readwrite');
      const kv = tx.objectStore('kv'), ask = kv.get('rev');
      ask.onsuccess = () => {
        if ((ask.result || 0) !== this.rev) { other = true; tx.abort(); return; }
        keys = [...cells.dirty]; t = state.lastT;
        cells.dirty.clear();
        kv.put(this.rev + 1, 'rev');
        kv.put(state, 'state');
        for (const k of keys) tx.objectStore('chunks').put(cells.chunks.get(k), k);
      };
      try {
        await done(tx);
      } catch (e) {
        if (other) return this.outOfDate();
        for (const k of keys) cells.dirty.add(k);
        throw e;
      }
      this.rev++;
      this.durableT = t;
      return true;
    });
  },

  /** has another copy saved since this one last did? */
  changed() {
    return this.queue(async () => {
      if (!this.db || this.stale) return this.stale;
      const rev = await req(this.db.transaction('kv').objectStore('kv').get('rev'));
      if ((rev || 0) !== this.rev) this.outOfDate();
      return this.stale;
    });
  },

  /** empties both stores and writes the given state in the same transaction */
  wipe(state) {
    return this.queue(async () => {
      if (!this.db) return;
      const tx = this.db.transaction(['kv', 'chunks'], 'readwrite');
      const kv = tx.objectStore('kv'), ask = kv.get('rev');
      let next = 0;
      ask.onsuccess = () => {
        next = (ask.result || 0) + 1;                        // higher than before, so other copies notice
        kv.clear();
        tx.objectStore('chunks').clear();
        kv.put(next, 'rev');
        kv.put(state, 'state');
      };
      await done(tx);
      this.rev = next;
      this.durableT = state.lastT;
    });
  }
};
