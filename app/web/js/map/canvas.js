/* A tiny indexed-colour canvas: scanline polygons, hard-edged lines and sprites. No anti-aliasing anywhere:
   a pixel is painted when its centre is inside the shape. */
import { ci } from './palette.js';

export class Layer {
  constructor(w, h) {
    this.w = w; this.h = h;
    this.idx = new Uint8Array(w * h);     // palette index
    this.flg = new Uint8Array(w * h);     // shadow / lamp light
    this.zone = new Uint8Array(w * h);    // what the ground is
    this.occ = new Uint8Array(w * h);     // what stands on it
    this._head = new Int32Array(h);
    this._grow(2048);
  }

  clear(colour) { this.idx.fill(colour); this.flg.fill(0); this.zone.fill(0); this.occ.fill(0); }

  /** even-odd scanline fill of rings [[x0,y0,x1,y1,...]]; span(row, from, to) with `to` exclusive */
  scan(rings, span) {
    const h = this.h, w = this.w;
    let top = Infinity, bottom = -Infinity, n = 0;
    for (const r of rings) {
      for (let i = 1; i < r.length; i += 2) { if (r[i] < top) top = r[i]; if (r[i] > bottom) bottom = r[i]; }
      n += r.length >> 1;
    }
    const y0 = Math.max(0, Math.ceil(top - 0.5)), y1 = Math.min(h - 1, Math.floor(bottom - 0.5));
    if (y1 < y0 || n < 3) return;
    if (n > this._room) this._grow(n * 2);
    /* edges are kept in buffers that live as long as the canvas: a dense town is thousands of small polygons */
    const head = this._head, next = this._next, ex = this._ex, ed = this._ed, ey = this._ey;
    head.fill(-1, 0, y1 - y0 + 1);
    let e = 0;
    for (const r of rings) {
      const m = r.length >> 1;
      for (let i = 0; i < m; i++) {
        const j = i + 1 === m ? 0 : i + 1;
        let ax = r[2 * i], ay = r[2 * i + 1], bx = r[2 * j], by = r[2 * j + 1];
        if (ay === by) continue;
        if (ay > by) { const tx = ax, ty = ay; ax = bx; ay = by; bx = tx; by = ty; }
        const s = Math.max(y0, Math.ceil(ay - 0.5)), f = Math.min(y1, Math.ceil(by - 0.5) - 1);
        if (f < s) continue;
        ed[e] = (bx - ax) / (by - ay);
        ex[e] = ax + (s + 0.5 - ay) * ed[e];
        ey[e] = f;
        next[e] = head[s - y0]; head[s - y0] = e; e++;
      }
    }
    const active = this._active, xs = this._xs;
    let na = 0;
    for (let y = y0; y <= y1; y++) {
      for (let k = head[y - y0]; k >= 0; k = next[k]) active[na++] = k;
      let c = 0;
      for (let a = 0; a < na; a++) {
        const k = active[a];
        if (y > ey[k]) { active[a--] = active[--na]; continue; }
        const x = ex[k];
        ex[k] = x + ed[k];
        let p = c++;
        while (p > 0 && xs[p - 1] > x) { xs[p] = xs[p - 1]; p--; }
        xs[p] = x;
      }
      for (let p = 0; p + 1 < c; p += 2) {
        const from = Math.max(0, Math.ceil(xs[p] - 0.5)), to = Math.min(w, Math.ceil(xs[p + 1] - 0.5));
        if (to > from) span(y, from, to);
      }
    }
  }

  _grow(n) {
    this._room = n;
    this._next = new Int32Array(n); this._ex = new Float64Array(n); this._ed = new Float64Array(n);
    this._ey = new Int32Array(n); this._active = new Int32Array(n); this._xs = new Float64Array(n);
  }

  fill(rings, colour, zone) {
    const { idx, flg, w } = this, z = this.zone;
    this.scan(rings, (y, a, b) => {
      const o = y * w;
      idx.fill(colour, o + a, o + b);
      flg.fill(0, o + a, o + b);
      if (zone !== undefined) z.fill(zone, o + a, o + b);
    });
  }

  disc(cx, cy, r, put) {
    const y0 = Math.max(0, Math.ceil(cy - r - 0.5)), y1 = Math.min(this.h - 1, Math.floor(cy + r - 0.5));
    for (let y = y0; y <= y1; y++) {
      const dy = y + 0.5 - cy, half = Math.sqrt(Math.max(0, r * r - dy * dy));
      const a = Math.max(0, Math.ceil(cx - half - 0.5)), b = Math.min(this.w, Math.floor(cx + half - 0.5) + 1);
      for (let x = a; x < b; x++) put(y * this.w + x);
    }
  }

  /** one-pixel Bresenham line */
  line(x0, y0, x1, y1, put) {
    const w = this.w, h = this.h;
    if (Math.max(x0, x1) < 0 || Math.min(x0, x1) >= w || Math.max(y0, y1) < 0 || Math.min(y0, y1) >= h) return;
    let x = Math.floor(x0), y = Math.floor(y0);
    const ex = Math.floor(x1), ey = Math.floor(y1);
    const dx = Math.abs(ex - x), dy = -Math.abs(ey - y), sx = x < ex ? 1 : -1, sy = y < ey ? 1 : -1;
    let err = dx + dy, guard = dx - dy + 2;
    while (guard-- > 0) {
      if (x >= 0 && x < w && y >= 0 && y < h) put(y * w + x);
      if (x === ex && y === ey) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x += sx; }
      if (e2 <= dx) { err += dx; y += sy; }
    }
  }

  /** a line of the given width with round joints */
  stroke(pts, width, put) {
    const n = pts.length >> 1;
    if (width < 1.5) {
      for (let i = 0; i + 1 < n; i++) this.line(pts[2 * i], pts[2 * i + 1], pts[2 * i + 2], pts[2 * i + 3], put);
      return;
    }
    const half = width / 2, w = this.w, h = this.h;
    const span = (y, a, b) => { const o = y * w; for (let x = a; x < b; x++) put(o + x); };
    for (let i = 0; i + 1 < n; i++) {
      const ax = pts[2 * i], ay = pts[2 * i + 1], bx = pts[2 * i + 2], by = pts[2 * i + 3];
      if (Math.max(ax, bx) < -width || Math.min(ax, bx) > w + width || Math.max(ay, by) < -width || Math.min(ay, by) > h + width) continue;
      const len = Math.hypot(bx - ax, by - ay);
      if (!len) continue;
      const nx = (-(by - ay) / len) * half, ny = ((bx - ax) / len) * half;
      this.scan([[ax + nx, ay + ny, bx + nx, by + ny, bx - nx, by - ny, ax - nx, ay - ny]], span);
      this.disc(ax, ay, half, put);
      if (i + 2 === n) this.disc(bx, by, half, put);
    }
  }

  /** walk a polyline in dashes; fn(x0, y0, x1, y1) for every dash. `phase` shifts the pattern. */
  dashes(pts, on, off, fn, phase = 0) {
    const period = on + off;
    let at = phase;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const ax = pts[i], ay = pts[i + 1], dx = pts[i + 2] - ax, dy = pts[i + 3] - ay, len = Math.hypot(dx, dy);
      if (!len) continue;
      if (Math.max(ax, ax + dx) < -8 || Math.min(ax, ax + dx) > this.w + 8 || Math.max(ay, ay + dy) < -8 || Math.min(ay, ay + dy) > this.h + 8) { at += len; continue; }
      for (let s = -(at % period); s < len; s += period) {
        const a = Math.max(0, s), b = Math.min(len, s + on);
        if (b > a) fn(ax + (dx * a) / len, ay + (dy * a) / len, ax + (dx * b) / len, ay + (dy * b) / len);
      }
      at += len;
    }
  }

  set(x, y, colour) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x;
    this.idx[i] = colour; this.flg[i] = 0;
  }

  /** a compiled sprite with its anchor at x, y; occ marks what it covers */
  sprite(sp, x, y, occ = 0) {
    const x0 = x - sp.ax, y0 = y - sp.ay;
    for (let j = 0; j < sp.h; j++) {
      const py = y0 + j;
      if (py < 0 || py >= this.h) continue;
      for (let i = 0; i < sp.w; i++) {
        const c = sp.px[j * sp.w + i];
        const px = x0 + i;
        if (c === 255 || px < 0 || px >= this.w) continue;
        const k = py * this.w + px;
        this.idx[k] = c; this.flg[k] = 0; this.occ[k] |= occ;
      }
    }
  }
}

/** rows of letters + legend of palette names -> palette indexes; `cat` lets the seasons repaint it */
export function compileSprite(rows, legend, anchor, cat = '') {
  const h = rows.length, w = rows[0].length, px = new Uint8Array(w * h).fill(255), map = {};
  for (const k in legend) map[k] = ci(cat ? cat + ':' + legend[k] : legend[k]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rows[y][x] !== '.') px[y * w + x] = map[rows[y][x]];
  return { w, h, px, ax: anchor[0], ay: anchor[1] };
}
