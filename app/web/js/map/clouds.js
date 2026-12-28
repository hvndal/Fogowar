/* Fluffy pixel clouds, drawn once from round lumps: white on top, lavender underneath, never twice the same.
   The fog paints them into its own buffers; the few that drift free are kept as small canvases. */

/* the clouds and what goes with them, for each time of day. `veil` is the plain colour of unexplored ground,
   worn where the painted copy of the map has not arrived */
export const LOOKS = {
  day: { lit: '#ffffff', body: '#f6f3ff', shade: '#e0d8fc', deep: '#c6bcf4', veil: '#c6c0ea', alpha: 250, shadow: [88, 68, 156, 36], glow: '#ffd24a' },
  dusk: { lit: '#fff6ea', body: '#ffeae6', shade: '#f3d0e6', deep: '#d8aed8', veil: '#c6aad8', alpha: 248, shadow: [84, 52, 120, 36], glow: '#ffd24a' },
  night: { lit: '#cdc7f0', body: '#b9b2e6', shade: '#a69fda', deep: '#918aca', veil: '#766cb6', alpha: 236, shadow: [24, 14, 66, 44], glow: '#ffd24a' }
};

export const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
export const pack = (r, g, b, a) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;

/* sizes of the main lump, in art pixels, smallest first; the last two are the big soft ones */
const RADII = [3.6, 5.2, 7.4, 10, 13, 18, 24];
export const BIG = 5;                                     // the first of the big ones
const VARIANTS = 6;
export const SHADOW_AT = [3, 5];                          // how far below and beside a cloud its shadow falls

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** { w, h, ax, ay, px }: px holds 0 empty, 1 lit, 2 body, 3 shade, 4 the underside */
function puff(R, seed) {
  const r = rng(seed), u = (a, b) => a + (b - a) * r();
  const side = r() < 0.5 ? -1 : 1;
  const discs = [[0, 0, R],
    [-R * u(0.9, 1.1), R * u(0.2, 0.35), R * u(0.6, 0.75)],
    [R * u(0.9, 1.1), R * u(0.22, 0.4), R * u(0.55, 0.72)],
    [side * R * u(0.4, 0.6), -R * u(0.35, 0.55), R * u(0.55, 0.7)],
    [-side * R * u(1.4, 1.65), R * u(0.35, 0.5), R * u(0.36, 0.46)]];
  if (r() < 0.55) discs.push([side * R * u(1.4, 1.6), R * u(0.4, 0.55), R * u(0.32, 0.42)]);
  for (let i = r() < 0.5 ? 2 : 1; i > 0; i--) discs.push([R * u(-1, 1), R * u(0.3, 0.6), R * u(0.36, 0.52)]);
  /* a big one needs more lumps round its shoulders, or it is three balls */
  if (R > 15) for (let i = 0; i < 6; i++) { const a = Math.PI * (1.05 + i * 0.18 + u(-0.06, 0.06)); discs.push([Math.cos(a) * R * 1.15, Math.sin(a) * R * 0.66 + R * 0.12, R * u(0.3, 0.46)]); }
  discs.sort((a, b) => a[1] - b[1]);
  const w = Math.ceil(R * 4.6) + 4, h = Math.ceil(R * 3) + 4, cx = w >> 1, cy = Math.ceil(R * 1.5) + 2;
  const px = new Uint8Array(w * h);
  const inside = (x, y, dx, dy, rr) => ((x - cx - dx) / (rr + 0.5)) ** 2 + ((y - cy - dy) / (rr * 0.9 + 0.5)) ** 2 <= 1;
  const k = Math.max(2, Math.round(R * 0.24));
  for (const [dx, dy, rr] of discs) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!inside(x, y, dx, dy, rr)) continue;
      px[y * w + x] = !inside(x, y, dx + 1, dy + 2, rr) ? 1 : inside(x, y, dx - 1, dy - k, rr) ? 2 : 3;
    }
  }
  /* a level belly, then one darker row along it */
  const floor = Math.min(h - 1, cy + Math.round(R * 0.82));
  for (let y = floor + 1; y < h; y++) px.fill(0, y * w, y * w + w);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[y * w + x] && (y + 1 >= h || !px[(y + 1) * w + x])) px[y * w + x] = 4;
  return { w, h, ax: cx, ay: cy, r: R, px };
}

let shapes = null;
/** shapes[tier][variant] */
export function cloudShapes() {
  if (!shapes) shapes = RADII.map((R, t) => Array.from({ length: VARIANTS }, (_, v) => puff(R * (0.92 + (v % 3) * 0.08), t * 97 + v * 7 + 11)));
  return shapes;
}

/** packed colours of a look, by the numbers in a shape */
export function paints(look) {
  return [0, look.lit, look.body, look.shade, look.deep].map(c => (c ? pack(...rgb(c), look.alpha) : 0));
}

const canvases = new Map();
/** a cloud on a canvas, for the ones that drift; only the small ones cast a shadow */
export function cloudCanvas(light, tier, variant) {
  const key = `${light}|${tier}|${variant}`;
  let hit = canvases.get(key);
  if (hit) return hit;
  const s = cloudShapes()[tier][variant], look = LOOKS[light], colours = paints(look);
  const [sx, sy] = tier < BIG ? SHADOW_AT : [0, 0], w = s.w + sx, h = s.h + sy;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d'), img = g.createImageData(w, h), out = new Uint32Array(img.data.buffer);
  const shadow = pack(...look.shadow);
  if (tier < BIG) for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.px[y * s.w + x]) out[(y + sy) * w + x + sx] = shadow;
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { const v = s.px[y * s.w + x]; if (v) out[y * w + x] = colours[v]; }
  g.putImageData(img, 0, 0);
  canvases.set(key, (hit = { canvas, w, h, ax: s.ax, ay: s.ay }));
  return hit;
}
