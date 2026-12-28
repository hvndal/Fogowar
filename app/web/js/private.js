// What a shared picture must keep away from, and where to point it. Pure logic: no DOM.
import { places, campfires } from './tracker.js';
import { lonToX, latToY, xToLon, yToLat, metresPerCell, distance, SIZE } from './cells.js';

export const HIDE_M = 300;
const BIN = 8;                 // cells on a side of the coarse count (about 100 m)
const LEAST = 30;              // fewer cleared cells than this is not a picture of a walk
const WIDTHS = [600, 900, 1400, 2200, 3500, 5500, 9000, 14000];      // metres across
const SHIFTS = [-.3, -.15, 0, .15, .3];                              // where the trail may sit in the frame

/** home and the other places that must never be pictured, as far as the app can know them */
export function privatePlaces(state, here) {
  const ends = (state.ends || []).slice().sort((a, b) => b.n - a.n).filter((e, i) => i < 3 || e.n >= 3).slice(0, 12);
  const list = [...ends, state.last, ...places(state.dwell).slice(0, 1), ...campfires(state.dwell), here].filter(Boolean);
  const out = [];
  for (const p of list) if (!out.some(o => distance(o.lat, o.lon, p.lat, p.lon) < 50)) out.push({ lat: p.lat, lon: p.lon, radiusM: HIDE_M });
  return out;
}

/**
 * The picture to take: the tightest rectangle near `anchor` that shows (nearly) the most cleared ground and
 * touches none of the hidden circles. width and height are the picture's size in map pixels at 256 per tile.
 * -> {view: {lat, lon, zoom}} | {empty: true} nothing cleared | {hidden: true} too close to private places
 */
export function frame(cells, anchor, hide, width = 540, height = 585) {
  const mpc = metresPerCell(anchor.lat), ax = lonToX(anchor.lon), ay = latToY(anchor.lat), reach = 25000 / mpc;
  const holes = hide.map(p => ({ x: lonToX(p.lon), y: latToY(p.lat), r: p.radiusM / metresPerCell(p.lat) }));
  const bins = new Map();
  let any = false, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  cells.forEachCell(ax - reach, ay - reach, ax + reach, ay + reach, (x, y) => {
    any = true;
    if (holes.some(o => Math.hypot(x + .5 - o.x, y + .5 - o.y) < o.r)) return;
    const i = Math.floor(x / BIN), j = Math.floor(y / BIN), key = i * 1e7 + j;
    const b = bins.get(key);
    if (b) b.n++; else bins.set(key, { i, j, n: 1 });
    x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j);
  });
  if (!any) return { empty: true };
  if (!bins.size) return { hidden: true };

  // a running total over the bins, so any rectangle is counted in one step
  const nx = x1 - x0 + 1, ny = y1 - y0 + 1, row = nx + 1, total = new Int32Array(row * (ny + 1));
  for (const b of bins.values()) total[(b.j - y0 + 1) * row + b.i - x0 + 1] = b.n;
  for (let j = 1; j <= ny; j++) for (let i = 1; i <= nx; i++) total[j * row + i] += total[(j - 1) * row + i] + total[j * row + i - 1] - total[(j - 1) * row + i - 1];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const count = (left, top, right, bottom) => {
    const a = clamp(Math.round(left / BIN) - x0, 0, nx), b = clamp(Math.round(right / BIN) - x0, 0, nx);
    const c = clamp(Math.round(top / BIN) - y0, 0, ny), d = clamp(Math.round(bottom / BIN) - y0, 0, ny);
    return total[d * row + b] - total[c * row + b] - total[d * row + a] + total[c * row + a];
  };
  const clear = (cx, cy, w, h) => holes.every(o => Math.hypot(o.x - clamp(o.x, cx - w / 2, cx + w / 2), o.y - clamp(o.y, cy - h / 2, cy + h / 2)) >= o.r);

  const every = Math.max(1, Math.ceil(bins.size / 250));
  const spots = [...bins.values()].filter((b, i) => i % every === 0).map(b => [(b.i + .5) * BIN, (b.j + .5) * BIN]);
  const found = [];
  for (const metres of WIDTHS) {
    const w = metres / mpc, h = w * height / width;
    let best = null;
    for (const [sx, sy] of spots) for (const dx of SHIFTS) for (const dy of SHIFTS) {
      const cx = sx + dx * w, cy = sy + dy * h;
      // a trail along the very edge is not a picture of it: the margin does not count, and the middle counts extra
      const inner = f => count(cx - w * f, cy - h * f, cx + w * f, cy + h * f);
      const n = inner(.42), score = n + inner(.25) + inner(.12);
      if ((!best || score > best.score) && clear(cx, cy, w, h)) best = { n, score, cx, cy, w, h };
    }
    if (best) found.push(best);
  }
  const most = found.reduce((m, f) => Math.max(m, f.n), 0);
  if (most < LEAST) return { hidden: true };
  const pick = found.find(f => f.n >= most * .85);

  const { cx, cy } = pick;
  return { view: { lat: yToLat(cy), lon: xToLon(cx), zoom: Math.log2(width / pick.w * SIZE / 256) } };
}
