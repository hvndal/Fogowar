// A backup is one JSON file the person keeps. Restoring adds to what is here; it never takes ground away.
import { cleanState, newId } from './store.js';
import { SIZE, yToLat, metresPerCell, popcount, distance } from './cells.js';
import { download } from './postcard.js';
import { native } from './native.js';
import { toast, closeSheet } from './ui.js';
import { t } from './i18n.js';
import { play, haptic } from './sound.js';

const CHUNKS_WIDE = SIZE / 64;

export function toB64(bits) {
  const bytes = new Uint8Array(512), view = new DataView(bytes.buffer);
  for (let i = 0; i < 128; i++) view.setUint32(i * 4, bits[i], true);
  return btoa(String.fromCharCode(...bytes));
}
export function fromB64(text) {
  if (typeof text !== 'string' || text.length !== 684) throw new Error('chunk');
  const bin = atob(text);
  if (bin.length !== 512) throw new Error('chunk');
  const view = new DataView(new ArrayBuffer(512));
  for (let i = 0; i < 512; i++) view.setUint8(i, bin.charCodeAt(i));
  const bits = new Uint32Array(128);
  for (let i = 0; i < 128; i++) bits[i] = view.getUint32(i * 4, true);
  return bits;
}

export function pack(state, cells) {
  return JSON.stringify({
    app: 'mosswalk', v: 1, created: new Date().toISOString(), state,
    chunks: [...cells.chunks].map(([k, bits]) => [k, toB64(bits)])
  });
}

/** throws unless the text is a backup this version understands */
export function unpack(text) {
  const d = JSON.parse(text);
  if (!d || d.app !== 'mosswalk' || d.v !== 1 || !Array.isArray(d.chunks) || d.chunks.length > 200000) throw new Error('not a backup');
  const chunks = d.chunks.map(([k, b]) => {
    if (!Number.isInteger(k) || k < 0 || k >= CHUNKS_WIDE * CHUNKS_WIDE) throw new Error('chunk');
    return [k, fromB64(b)];
  });
  return { state: cleanState(d.state), chunks };
}

/** square metres under all explored cells */
export function areaOf(cells) {
  let total = 0;
  for (const [k, bits] of cells.chunks) {
    let n = 0;
    for (const w of bits) n += popcount(w);
    const m = metresPerCell(yToLat((k % 32768) * 64 + 32));
    total += n * m * m;
  }
  return total;
}

/** what is here plus what the file holds */
export function merge(state, cells, file) {
  for (const [k, bits] of file.chunks) cells.merge(k, bits);
  const b = file.state;
  const addNew = (into, from) => {
    const have = new Set(into.map(x => x.id));
    for (const x of from) if (!have.has(x.id)) into.push(x);
  };
  addNew(state.pins, b.pins.map(p => ({ ...p, id: p.id || newId() })));
  addNew(state.found, b.found);
  for (const [k, d] of Object.entries(b.dwell)) if (!state.dwell[k] || state.dwell[k].s < d.s) state.dwell[k] = d;
  if (b.week.key > state.week.key) state.week = b.week;
  else if (b.week.key === state.week.key) state.week = { key: b.week.key, area: Math.max(b.week.area, state.week.area), done: b.week.done || state.week.done };
  state.questsDone = Math.max(state.questsDone, b.questsDone);
  if (!state.prevWeek) state.prevWeek = b.prevWeek;
  for (const e of b.ends) {
    const near = state.ends.find(x => distance(x.lat, x.lon, e.lat, e.lon) < 150);
    if (near) near.n = Math.max(near.n, e.n);
    else state.ends.push(e);
  }
  state.look = b.look;
  state.pet = b.pet;
  if (!state.last) state.last = b.last;
  state.area = areaOf(cells);
}

export async function exportBackup(app) {
  const name = `mosswalk-backup-${new Date().toISOString().slice(0, 10)}.json`;
  try {
    const blob = new Blob([pack(app.state, app.cells)], { type: 'application/json' });
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ files: [file] }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    if (native) throw new Error('this iPhone cannot hand the file over');   // a download goes nowhere there
    download(blob, name);
  } catch (e) {
    console.warn(e);
    toast(t('backup.failed'), 3500, { bad: true });
  }
}

export function importBackup(app) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.hidden = true;
  input.addEventListener('change', async () => {
    const file = input.files && input.files[0];
    input.remove();
    if (!file) return;
    let data;
    try {
      if (file.size > 60e6) throw new Error('too big');
      data = unpack(await file.text());
    } catch (e) { toast(t('backup.bad'), 3500, { bad: true }); return; }
    try {
      merge(app.state, app.cells, data);
      await app.save(0);
      closeSheet(true);
      app.restored();
      play('stamp'); haptic('success');
      toast(t('backup.restored'));
    } catch (e) {
      console.warn(e);
      toast(t('backup.failed'), 3500, { bad: true });
    }
  });
  document.body.append(input);
  input.click();
}
