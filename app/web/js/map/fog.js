/* A flat, even veil over everything not explored; explored ground keeps its full colour. No puffs and no
   white rim: the edge only steps softly, in the same art pixels as the drawn tiles. The mask is rebuilt
   only when the window, the level or the store changes, so a still map costs nothing. */
import { CELL_Z, h32, mod } from './geo.js';
import { tinted } from './palette.js';

const CELLS = 2 ** CELL_Z;
const MARGIN = 40;
const MIN_RADIUS = 3.5;                 // art pixels: a walk stays a visible trail however far out you are
const VEIL = 'stone.hi';                 // a grey mist: it mutes the colours without darkening the map
const STEPS = [0, 90, 175, 255];        // alpha by distance from cleared ground; how strong is the map's business

export function createFog() {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  let win = null, image = null, out = null, level = null, spots = [], all = null;

  /** explored cells under an art-pixel rectangle; far out the whole list is read once and reused */
  function cells(store, x0, y0, x1, y1, fn) {
    const span = Math.max(x1 - x0, 1) * Math.max(y1 - y0, 1);
    if (span > 4e6) {
      if (!all || all.store !== store || all.version !== store.version) {
        const list = [];
        store.forEachCell(0, 0, CELLS - 1, CELLS - 1, (x, y) => list.push(x, y));
        all = { store, version: store.version, list };
      }
      const l = all.list;
      for (let i = 0; i < l.length; i += 2) {
        const x = x0 + mod(l[i] - x0, CELLS);
        if (x <= x1 && l[i + 1] >= y0 && l[i + 1] <= y1) fn(x, l[i + 1]);
      }
      return;
    }
    const lo = Math.max(0, y0), hi = Math.min(CELLS - 1, y1);
    if (hi < lo) return;
    for (let turn = Math.floor(x0 / CELLS); turn <= Math.floor(x1 / CELLS); turn++) {
      const a = Math.max(0, x0 - turn * CELLS), b = Math.min(CELLS - 1, x1 - turn * CELLS);
      if (b >= a) store.forEachCell(a, lo, b, hi, (x, y) => fn(x + turn * CELLS, y));
    }
  }

  function build(store, L, x0, y0, w, h) {
    if (!image || image.width !== w || image.height !== h) {
      canvas.width = w; canvas.height = h;
      image = g.createImageData(w, h);
      out = new Uint32Array(image.data.buffer);
      level = new Uint8Array(w * h);
    }
    level.fill(3); spots = [];                          // 0 cleared, 1 and 2 the soft edge, 3 fog
    const size = 2 ** (L + 8 - CELL_Z);                 // art pixels across one explored cell
    const radius = Math.max(size * 1.3, MIN_RADIUS);
    const seen = new Set();
    if (store) {
      const pad = radius * 1.4;
      cells(store, Math.floor((x0 - pad) / size), Math.floor((y0 - pad) / size), Math.ceil((x0 + w + pad) / size), Math.ceil((y0 + h + pad) / size), (cx, cy) => {
        const px = (cx + 0.5) * size - x0, py = (cy + 0.5) * size - y0;
        if (size < 1.5) {                                 // many cells share a pixel out here
          const key = (Math.round(px / 2) + 4096) * 16384 + Math.round(py / 2) + 4096;
          if (seen.has(key)) return;
          seen.add(key);
        }
        const r = radius * (0.95 + (h32(cx, cy, 17) % 100) / 660);
        if (size < 0.2) spots.push(Math.round(px), Math.round(py));       // too small to see as a clearing
        const a = Math.max(0, Math.ceil(py - r - 0.5)), b = Math.min(h - 1, Math.floor(py + r - 0.5));
        for (let y = a; y <= b; y++) {
          const dy = y + 0.5 - py, half = Math.sqrt(Math.max(0, r * r - dy * dy));
          const s = Math.max(0, Math.ceil(px - half - 0.5)), e = Math.min(w, Math.floor(px + half - 0.5) + 1);
          if (e > s) level.fill(0, y * w + s, y * w + e);
        }
      });
    }
    for (let step = 1; step <= 2; step++) {
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
        if (level[i] !== 3) continue;
        if ((x > 0 && level[i - 1] === step - 1) || (x < w - 1 && level[i + 1] === step - 1)
          || (y > 0 && level[i - w] === step - 1) || (y < h - 1 && level[i + w] === step - 1)) level[i] = step;
      }
    }
  }

  function paint(light) {
    const [r, gg, b] = tinted(VEIL, light);
    const colours = STEPS.map(a => (((a << 24) | (b << 16) | (gg << 8) | r) >>> 0));
    for (let i = 0; i < out.length; i++) out[i] = colours[level[i]];
    g.putImageData(image, 0, 0);
  }

  return {
    /** forget the mask so the next draw reads the store again */
    reset() { win = null; all = null; },
    /**
     * L, scale (device px per art px), ox/oy (device px of art pixel 0,0), W/H (device px of the screen).
     * Returns { canvas, x, y, w, h, spots } placed in device pixels.
     */
    render({ store, L, scale, ox, oy, W, H, light }) {
      const vx0 = Math.floor(-ox / scale), vy0 = Math.floor(-oy / scale);
      const vx1 = Math.ceil((W - ox) / scale), vy1 = Math.ceil((H - oy) / scale);
      const version = store ? store.version : -1;
      if (!win || win.L !== L || win.store !== store || win.version !== version || vx0 < win.x0 || vy0 < win.y0 || vx1 > win.x0 + win.w || vy1 > win.y0 + win.h
        || win.w > vx1 - vx0 + MARGIN * 4 || win.h > vy1 - vy0 + MARGIN * 4) {
        const x0 = vx0 - MARGIN, y0 = vy0 - MARGIN, w = vx1 - vx0 + MARGIN * 2, h = vy1 - vy0 + MARGIN * 2;
        build(store, L, x0, y0, w, h);
        win = { L, store, version, x0, y0, w, h, light: null };
      }
      if (win.light !== light) { paint(light); win.light = light; }
      return { canvas, x: ox + win.x0 * scale, y: oy + win.y0 * scale, w: win.w * scale, h: win.h * scale, spots };
    }
  };
}
