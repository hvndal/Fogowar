// Explored ground: Web Mercator tile cells at zoom 21 (about 19 m at the equator, 12 m in Vancouver),
// kept as 64x64 bit chunks so a lifetime of walks stays small. This is the store the map engine reads.

export const SIZE = 1 << 21;
const EARTH = 40075016.686;
const RAD = Math.PI / 180;
const MAX_LAT = 85.0511;

export const lonToX = lon => (lon + 180) / 360 * SIZE;
export const latToY = lat => {
  const r = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * RAD;
  return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * SIZE;
};
export const xToLon = x => x / SIZE * 360 - 180;
export const yToLat = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / SIZE))) / RAD;
export const metresPerCell = lat => EARTH * Math.cos(Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * RAD) / SIZE;

/** metres between two points, good to well under a metre at walking distances */
export function distance(lat1, lon1, lat2, lon2) {
  let dl = lon2 - lon1;
  if (dl > 180) dl -= 360; else if (dl < -180) dl += 360;
  const x = dl * RAD * Math.cos((lat1 + lat2) / 2 * RAD), y = (lat2 - lat1) * RAD;
  return Math.hypot(x, y) * 6371008.8;
}

export class Cells {
  constructor() {
    this.chunks = new Map();       // cx * 32768 + cy -> Uint32Array(128)
    this.dirty = new Set();        // chunk keys not yet saved
    this.version = 1;
    this.count = 0;
  }

  load(chunks) {
    this.chunks = new Map();
    this.count = 0;
    for (const [k, bits] of chunks) {
      if (!(bits instanceof Uint32Array) || bits.length !== 128) continue;
      this.chunks.set(k, bits);
      for (const w of bits) this.count += popcount(w);
    }
    this.version++;
  }

  has(x, y) {
    const c = this.chunks.get((x >>> 6) * 32768 + (y >>> 6));
    if (!c) return false;
    const bit = (y & 63) * 64 + (x & 63);
    return (c[bit >>> 5] & (1 << (bit & 31))) !== 0;
  }

  set(x, y) {
    if (y < 0 || y >= SIZE) return false;
    x = ((x % SIZE) + SIZE) % SIZE;                          // across the date line
    const key = (x >>> 6) * 32768 + (y >>> 6);
    let c = this.chunks.get(key);
    if (!c) this.chunks.set(key, c = new Uint32Array(128));
    const bit = (y & 63) * 64 + (x & 63), i = bit >>> 5, m = 1 << (bit & 31);
    if (c[i] & m) return false;
    c[i] |= m;
    this.dirty.add(key);
    this.count++;
    return true;
  }

  /** every cell whose centre is within radius metres of the segment a-b (a point when a == b); returns how many are new */
  reveal(lat1, lon1, lat2, lon2, radius = 35) {
    let ax = lonToX(lon1), bx = lonToX(lon2);
    const ay = latToY(lat1), by = latToY(lat2);
    if (bx - ax > SIZE / 2) bx -= SIZE; else if (ax - bx > SIZE / 2) bx += SIZE;
    const r = radius / metresPerCell((lat1 + lat2) / 2);
    const vx = bx - ax, vy = by - ay, len2 = vx * vx + vy * vy;
    let added = 0;
    for (let y = Math.floor(Math.min(ay, by) - r); y <= Math.floor(Math.max(ay, by) + r); y++) {
      for (let x = Math.floor(Math.min(ax, bx) - r); x <= Math.floor(Math.max(ax, bx) + r); x++) {
        const px = x + .5 - ax, py = y + .5 - ay;
        const t = len2 ? Math.max(0, Math.min(1, (px * vx + py * vy) / len2)) : 0;
        if (Math.hypot(px - t * vx, py - t * vy) <= r && this.set(x, y)) added++;
      }
    }
    if (this.set(Math.floor(bx), Math.floor(by))) added++;   // the ground underfoot, whatever the latitude
    if (added) this.version++;
    return added;
  }

  /** is any explored cell centre within radius metres of this place */
  near(lat, lon, radius) {
    const cx = lonToX(lon), cy = latToY(lat), r = radius / metresPerCell(lat);
    for (let y = Math.floor(cy - r); y <= Math.floor(cy + r); y++) {
      for (let x = Math.floor(cx - r); x <= Math.floor(cx + r); x++) {
        if (Math.hypot(x + .5 - cx, y + .5 - cy) <= r && this.has(((x % SIZE) + SIZE) % SIZE, y)) return true;
      }
    }
    return false;
  }

  /** bounds are inclusive cell coordinates */
  forEachCell(minX, minY, maxX, maxY, cb) {
    minX = Math.max(0, Math.floor(minX)); minY = Math.max(0, Math.floor(minY));
    maxX = Math.min(SIZE - 1, Math.floor(maxX)); maxY = Math.min(SIZE - 1, Math.floor(maxY));
    if (maxX < minX || maxY < minY) return;
    const x0 = minX >>> 6, x1 = maxX >>> 6, y0 = minY >>> 6, y1 = maxY >>> 6;
    const visit = (cx, cy, bits) => {
      for (let i = 0; i < 128; i++) {
        let w = bits[i];
        while (w) {
          const low = w & -w, bit = i * 32 + (31 - Math.clz32(low));
          w ^= low;
          const x = cx * 64 + (bit & 63), y = cy * 64 + (bit >>> 6);
          if (x >= minX && x <= maxX && y >= minY && y <= maxY) cb(x, y);
        }
      }
    };
    if ((x1 - x0 + 1) * (y1 - y0 + 1) <= this.chunks.size) {
      for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
        const bits = this.chunks.get(cx * 32768 + cy);
        if (bits) visit(cx, cy, bits);
      }
    } else {
      for (const [k, bits] of this.chunks) {
        const cx = Math.floor(k / 32768), cy = k % 32768;
        if (cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1) visit(cx, cy, bits);
      }
    }
  }

  /** union with another set of chunks (restoring a backup never takes ground away) */
  merge(key, bits) {
    let c = this.chunks.get(key);
    if (!c) this.chunks.set(key, c = new Uint32Array(128));
    for (let i = 0; i < 128; i++) {
      const added = (bits[i] & ~c[i]) >>> 0;
      if (!added) continue;
      this.count += popcount(added);
      c[i] |= added;
      this.dirty.add(key);
    }
    this.version++;
  }
}

export function popcount(v) {
  v -= (v >>> 1) & 0x55555555;
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}
