/* Soft cloud fog over everything not explored: the same map in close lavender values (the painter makes that
   copy of every tile), a connected bank of pixel clouds round the edge of what is clear, and big soft clouds
   adrift over the rest. It lives in the same art pixels as the drawn tiles and is put together in square chunks,
   kept until the ground under them changes, so a drag only ever paints the strip that has just come into view. */
import { CELL_Z, TILE, clamp, h32, mod } from './geo.js';
import { LOOKS, SHADOW_AT, BIG, rgb, pack, cloudShapes, paints, cloudCanvas } from './clouds.js';

const CELLS = 2 ** CELL_Z;
const C = 128;                       // art pixels across a chunk: a quarter of a tile
const GRID = 12;                     // the bank has room for one cloud in every square this wide
const REACH = 30;                    // how far a cloud can lean into the next chunk
const BAND = 30;                     // how far the bank goes out from the clear ground
const CLOSE = 18;                    // gaps narrower than twice this between cleared ground are cleared too
const KEEP = 220;
const FAR = 30000;

/* how far round a walked cell is clear, in art pixels. An art pixel is at least 1.3 CSS px on screen, so from
   town scale inwards the clear way is never narrower than about 70 */
const revealFor = L => (L >= 14 ? 36 : L >= 12 ? 30 : L >= 10 ? 19 : L >= 8 ? 12 : 8);
/* what you can see round where you stand: only a little more than the trail you leave */
const sightFor = L => (L >= 14 ? 54 : L >= 12 ? 46 : L >= 10 ? 26 : L >= 8 ? 17 : 0);
/* the veil thins as you pull back: the world has to stay a map */
export const veilStrength = L => (L <= 2 ? 0.46 : L <= 5 ? 0.52 : L <= 8 ? 0.62 : L <= 11 ? 0.82 : 1);
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/* a seamless ripple, so the edge of the clearing is lumpy and not a row of compass circles */
const WOB = 256;
let wob = null;
function ripple() {
  if (wob) return wob;
  wob = new Float32Array(WOB * WOB);
  const at = (i, j, cells, salt) => (h32(mod(i, cells), mod(j, cells), salt) % 1000) / 1000;
  for (const [step, amp, salt] of [[16, 9, 61], [8, 4, 62]]) {
    const cells = WOB / step;
    for (let y = 0; y < WOB; y++) for (let x = 0; x < WOB; x++) {
      const i = Math.floor(x / step), j = Math.floor(y / step);
      let a = x / step - i, b = y / step - j;
      a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
      const top = at(i, j, cells, salt) + (at(i + 1, j, cells, salt) - at(i, j, cells, salt)) * a;
      const low = at(i, j + 1, cells, salt) + (at(i + 1, j + 1, cells, salt) - at(i, j + 1, cells, salt)) * a;
      wob[y * WOB + x] += (top + (low - top) * b - 0.5) * amp;
    }
  }
  return wob;
}

/* straight (not premultiplied) ABGR `top` laid over `under` */
function over(under, top) {
  const a = (top >>> 24) / 255;
  if (a >= 0.99) return top;
  const ua = (under >>> 24) / 255, oa = a + ua * (1 - a), t = a / oa, f = 1 - t;
  return pack(Math.round((top & 255) * t + (under & 255) * f), Math.round(((top >>> 8) & 255) * t + ((under >>> 8) & 255) * f),
    Math.round(((top >>> 16) & 255) * t + ((under >>> 16) & 255) * f), Math.round(oa * 255));
}

export function createFog() {
  const chunks = new Map();
  let frame = 0, all = null, walked = new Int16Array(0), reach = new Int16Array(0), room = new Int16Array(0), seeds = [];

  /** explored cells under a rectangle of cells; far out the whole list is read once and reused */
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

  const square = () => { const c = document.createElement('canvas'); c.width = c.height = C; return c; };
  const entry = () => ({ sig: '', mask: null, top: null, b: null, a: square(), coarse: new Uint8Array(256).fill(255), used: frame, dirty: true, from: null, strength: -1 });

  /** the player's circle of sight, if it reaches this chunk: in art pixels of its level */
  function sightOn(sight, L, cx, cy) {
    if (!sight) return null;
    const r = sightFor(L);
    if (!r) return null;
    const world = TILE * 2 ** L, mid = (cx + 0.5) * C;
    const x = Math.round((mid + (mod(sight.x * world - mid + world / 2, world) - world / 2)) / 4) * 4, y = Math.round((sight.y * world) / 4) * 4;
    const near = C / 2 + r + BAND + REACH + CLOSE;
    return Math.abs(x - mid) < near && Math.abs(y - (cy + 0.5) * C) < near ? { x, y, r } : null;
  }

  /** two-pass chamfer distance, in thirds of an art pixel */
  function spread(d, S) {
    for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) {
      let v = d[i];
      if (!v) continue;
      if (x > 0 && d[i - 1] + 3 < v) v = d[i - 1] + 3;
      if (y > 0) {
        if (d[i - S] + 3 < v) v = d[i - S] + 3;
        if (x > 0 && d[i - S - 1] + 4 < v) v = d[i - S - 1] + 4;
        if (x < S - 1 && d[i - S + 1] + 4 < v) v = d[i - S + 1] + 4;
      }
      d[i] = v;
    }
    for (let y = S - 1, i = S * S - 1; y >= 0; y--) for (let x = S - 1; x >= 0; x--, i--) {
      let v = d[i];
      if (!v) continue;
      if (x < S - 1 && d[i + 1] + 3 < v) v = d[i + 1] + 3;
      if (y < S - 1) {
        if (d[i + S] + 3 < v) v = d[i + S] + 3;
        if (x < S - 1 && d[i + S + 1] + 4 < v) v = d[i + S + 1] + 4;
        if (x > 0 && d[i + S - 1] + 4 < v) v = d[i + S - 1] + 4;
      }
      d[i] = v;
    }
  }

  /** work out one chunk's clear ground and clouds; nothing is redone if the ground that shapes it has not changed */
  function refresh(store, L, cx, cy, light, sight, old) {
    const size = 2 ** (L + 8 - CELL_Z);                          // art pixels across one explored cell
    const radius = Math.max(size * 1.3, revealFor(L));
    const margin = Math.ceil(REACH + BAND + radius);
    const S = C + margin * 2, x0 = cx * C - margin, y0 = cy * C - margin;

    seeds.length = 0;
    let sum = 0, count = 0;
    if (store) cells(store, Math.floor(x0 / size), Math.floor(y0 / size), Math.ceil((x0 + S) / size), Math.ceil((y0 + S) / size), (x, y) => {
      seeds.push(x, y);
      sum = (sum + h32(x, y, 3)) >>> 0; count++;
    });
    const eye = sightOn(sight, L, cx, cy);
    const sig = `${count}:${sum}:${light}:${eye ? eye.x + ',' + eye.y : ''}`;
    if (old && old.sig === sig) return old;

    const look = LOOKS[light] || LOOKS.day;
    const out = old || entry();
    out.sig = sig;
    out.dirty = true;
    if (!count && !eye) {                                       // nothing walked near: the plain veil will do
      out.mask = out.top = out.b = null;
      out.coarse.fill(255);
      return out;
    }

    /* distance from the nearest walked cell */
    let any = false;
    if (walked.length !== S * S) { walked = new Int16Array(S * S); reach = new Int16Array(S * S); room = new Int16Array(S * S); }
    walked.fill(FAR);
    const block = Math.max(1, Math.round(size));
    for (let i = 0; i < seeds.length; i += 2) {
      const px = Math.floor(seeds[i] * size) - x0, py = Math.floor(seeds[i + 1] * size) - y0;
      for (let y = Math.max(0, py); y < Math.min(S, py + block); y++) for (let x = Math.max(0, px); x < Math.min(S, px + block); x++) { walked[y * S + x] = 0; any = true; }
    }
    if (any) spread(walked, S);
    const inner = Math.round((radius - Math.min(size, radius) / 2) * 3);

    /* how far outside the clear ground each point is (thirds of a pixel, nought or less is clear): the trail
       and what you can see, then narrow slivers between them closed by growing that and shrinking it back */
    for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) {
      let v = any ? walked[i] - inner : FAR;
      if (eye) { const u = x0 + x - eye.x, w = y0 + y - eye.y, q = Math.round((Math.sqrt(u * u + w * w) - eye.r) * 3); if (q < v) v = q; }
      reach[i] = v;
      room[i] = v <= CLOSE * 3 ? FAR : 0;
    }
    spread(room, S);
    for (let i = 0; i < S * S; i++) if (room[i] && CLOSE * 3 - room[i] < reach[i]) reach[i] = CLOSE * 3 - room[i];

    const noise = ripple();
    const outside = (bx, by) => reach[by * S + bx] / 3 + noise[((y0 + by) & (WOB - 1)) * WOB + ((x0 + bx) & (WOB - 1))];

    /* the veil's mask: nothing on clear ground, then two soft steps up to full. On top of it a bank of mist,
       so the clouds sit on something and are not stickers on the map */
    const mask = out.mask || (out.mask = new Uint8Array(C * C));
    const top = out.top || (out.top = new Uint32Array(C * C));
    top.fill(0);
    /* far out the clear ground is only a dot: ring it with gold so it can be found */
    const ring = L <= 9 ? pack(...rgb(look.glow), 240) : 0, halo = pack(...rgb(look.glow), 130);
    const [mr, mg, mb] = rgb(look.body);
    const thick = L >= 12 ? 1 : L >= 10 ? 0.6 : 0;
    const near = pack(mr, mg, mb, Math.round(90 * thick)), deep = pack(mr, mg, mb, Math.round(165 * thick)), thin = pack(mr, mg, mb, Math.round(95 * thick));
    for (let y = 0, i = 0; y < C; y++) for (let x = 0; x < C; x++, i++) {
      const e = outside(x + margin, y + margin);
      mask[i] = e <= 0 ? 0 : e <= 2 ? 90 : e <= 4 ? 176 : 255;
      if (e <= 0 || e > 19) continue;
      if (ring && e <= 5) { top[i] = e <= 2.5 ? ring : halo; continue; }
      const grain = BAYER[((cy * C + y) & 3) * 4 + ((cx * C + x) & 3)] / 16;
      if (thick) top[i] = e <= 2 + grain * 2 ? near : e <= 11 + grain * 3 ? deep : e <= 14 + grain * 5 ? thin : 0;
    }
    for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) out.coarse[j * 16 + i] = clamp(outside(margin + i * 8 + 4, margin + j * 8 + 4), 0, 255);

    /* the bank: a tight row of small clouds hugging the clear ground, bigger ones heaped behind */
    const back = [], front = [];
    const world = TILE * 2 ** L, around = world / GRID;
    /* the bank thins and shrinks as you pull back, and from far out there is none: it would hide what it frames */
    const biggest = L >= 12 ? 4 : L >= 10 ? 2 : 1, keep = L >= 12 ? 1 : L >= 10 ? 0.65 : L >= 7 ? 0.35 : 0;
    if (keep && (any || eye)) {
      const gx0 = Math.floor((cx * C - REACH) / GRID), gx1 = Math.floor((cx * C + C + REACH) / GRID);
      const gy0 = Math.floor((cy * C - REACH) / GRID), gy1 = Math.floor((cy * C + C + REACH) / GRID);
      for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
        const wx = mod(gx, around), h = h32(wx, gy, 29);
        const x = gx * GRID + (h % GRID), y = gy * GRID + ((h >>> 4) % GRID);
        const bx = x - x0, by = y - y0;
        if (bx < 0 || by < 0 || bx >= S || by >= S || y < 0 || y >= world) continue;
        const e = outside(bx, by);
        if (e < 1 || e > BAND) continue;
        const clump = noise[mod(Math.round(y / 3), WOB) * WOB + mod(Math.round(x / 3), WOB)] / 7 + 0.5;
        const roll = ((h >>> 8) % 100) / 100, pick = (h >>> 16) % 100;
        let tier;
        if (e <= 13) {
          if (roll > 0.92 * keep) continue;
          tier = pick < 8 ? 1 : pick < 45 ? 2 : pick < 85 ? 3 : 4;
        } else {
          if (roll > (clump - 0.22) * 1.5 * keep) continue;
          tier = pick < 15 ? 0 : pick < 45 ? 1 : pick < 80 ? 2 : 3;
        }
        tier = Math.min(tier, biggest);
        /* a cloud may lean a little over the edge of the clear ground, never cover it */
        const covers = t => {
          const r = Math.round(cloudShapes()[t][0].r);
          return Math.min(outside(bx, by - r - (r >> 2)), outside(bx - 2 * r, by), outside(bx + 2 * r, by), outside(bx, by + (r >> 1))) < -r * 0.2 - 1;
        };
        while (tier > 0 && covers(tier)) tier--;
        if (covers(tier)) continue;
        const cloud = { s: cloudShapes()[tier][(h >>> 24) % 6], x: x - cx * C, y: y - cy * C };
        (e <= 9 && pick & 1 ? front : back).push(cloud);
      }
    }
    const south = (a, b) => a.y - b.y || a.x - b.x;
    back.sort(south); front.sort(south);
    const colours = paints(look);
    const stamp = (c, dx, dy, fn) => {
      const s = c.s, left = c.x - s.ax + dx, up = c.y - s.ay + dy;
      for (let y = Math.max(0, -up); y < s.h && up + y < C; y++) for (let x = Math.max(0, -left); x < s.w && left + x < C; x++) {
        const v = s.px[y * s.w + x];
        if (v) fn((up + y) * C + left + x, v);
      }
    };
    /* shadows fall on the veil and the ground alike, once however many clouds overlap */
    const shade = new Uint8Array(C * C), dark = pack(...look.shadow);
    for (const c of back.concat(front)) stamp(c, SHADOW_AT[0], SHADOW_AT[1], i => { shade[i] = 1; });
    for (let i = 0; i < C * C; i++) if (shade[i]) top[i] = top[i] ? over(top[i], dark) : dark;
    for (const c of back) stamp(c, 0, 0, (i, v) => { top[i] = colours[v]; });

    if (front.length) {
      if (!out.b) out.b = square();
      const gb = out.b.getContext('2d'), img = gb.createImageData(C, C), px = new Uint32Array(img.data.buffer);
      for (const c of front) stamp(c, 0, 0, (i, v) => { px[i] = colours[v]; });
      gb.putImageData(img, 0, 0);
    } else out.b = null;
    return out;
  }

  /** put a chunk together: the veiled tile under its mask, then mist, shadows and the clouds that stay put */
  function compose(chunk, src, L, cx, cy, light) {
    const g = chunk.a.getContext('2d'), img = g.createImageData(C, C), out = new Uint32Array(img.data.buffer);
    const look = LOOKS[light] || LOOKS.day, strength = veilStrength(L), { mask, top } = chunk;
    const d = src ? src.d : 0, px = src ? src.px : null, plain = pack(...rgb(look.veil), 255);
    const alpha = new Uint32Array(256);
    for (let i = 0; i < 256; i++) alpha[i] = (Math.round(i * strength) << 24) >>> 0;
    for (let y = 0, i = 0; y < C; y++) {
      const row = px ? (((cy * C + y) >> d) & (TILE - 1)) * TILE : 0;
      for (let x = 0; x < C; x++, i++) {
        let v = ((px ? px[row + (((cx * C + x) >> d) & (TILE - 1))] : plain) & 0xffffff) | alpha[mask ? mask[i] : 255];
        if (top && top[i]) v = over(v >>> 0, top[i]);
        out[i] = v;
      }
    }
    g.putImageData(img, 0, 0);
    chunk.dirty = false;
    chunk.from = px;
    chunk.strength = strength;
  }

  /** the clouds adrift over ground nobody has walked: small white ones, and big soft ones you see through */
  function adrift(g, o, x0, y0, x1, y1) {
    const { L, scale, ox, oy, light, time } = o;
    const world = TILE * 2 ** L, n = world / C;
    /* how far from walked ground a point is, as far as is known */
    const gapAt = (px, py) => {
      const cx = Math.floor(px / C), cy = Math.floor(py / C);
      const have = chunks.get(`${L}/${mod(cx, n)}/${cy}`);
      return have ? have.coarse[((Math.floor(py - cy * C) >> 3) << 4) + (Math.floor(px - cx * C) >> 3)] : 255;
    };
    const far = L <= 4;
    const layer = (sw, sh, share, speed, salt, pick, alpha, clear) => {
      const around = Math.max(1, Math.round(world / sw)), drift = mod(time * speed, world);
      for (let gy = Math.floor((y0 - 100) / sh); gy <= Math.floor((y1 + 100) / sh); gy++) {
        if (gy < 0 || gy * sh >= world) continue;
        for (let gx = Math.floor((x0 - drift - 100) / sw); gx <= Math.floor((x1 - drift + 100) / sw); gx++) {
          const h = h32(mod(gx, around), gy, salt);
          if (h % 100 >= share) continue;
          const x = gx * sw + ((h >>> 7) % sw) + drift, y = gy * sh + ((h >>> 14) % sh);
          const c = cloudCanvas(light, ...pick(h));
          /* gone before it reaches anything that has been walked */
          let gap = gapAt(x, y);
          for (const [dx, dy] of [[-0.4, 0], [0.4, 0], [0, -0.4], [0, 0.4], [-0.3, 0.3], [0.3, 0.3], [-0.3, -0.3], [0.3, -0.3]]) {
            if (gap <= clear) break;
            gap = Math.min(gap, gapAt(x + dx * c.w, y + dy * c.h));
          }
          const fade = clamp((gap - clear) / 22, 0, 1);
          if (fade < 0.05) continue;
          g.globalAlpha = fade * alpha;
          g.drawImage(c.canvas, Math.round(ox + (Math.round(x) - c.ax) * scale), Math.round(oy + (Math.round(y) - c.ay) * scale), Math.round(c.w * scale), Math.round(c.h * scale));
        }
      }
    };
    layer(far ? 92 : 136, far ? 72 : 112, 74, 1.3, 93, h => [BIG + ((h >>> 21) % 2), (h >>> 25) % 4], far ? 0.7 : 0.74, 8);
    layer(far ? 68 : 122, far ? 56 : 108, far ? 50 : 64, 2.6, 91, h => [(far ? 1 : 2) + ((h >>> 21) % 3), (h >>> 25) % 6], far ? 0.92 : 0.96, 22);
    g.globalAlpha = 1;
  }

  return {
    /** forget everything painted: the store has been replaced */
    reset() { chunks.clear(); all = null; },

    /** true where this world point is on the bank of cloud round the clear ground */
    bank(L, wx, wy) {
      const world = TILE * 2 ** L, px = mod(wx, 1) * world, py = wy * world;
      const cx = Math.floor(px / C), cy = Math.floor(py / C), have = chunks.get(`${L}/${cx}/${cy}`);
      if (!have) return false;
      const e = have.coarse[((Math.floor(py - cy * C) >> 3) << 4) + (Math.floor(px - cx * C) >> 3)];
      return e > 0 && e < 24;
    },

    /** true where the veil lies over this world point */
    veiled(L, wx, wy) {
      const world = TILE * 2 ** L, px = mod(wx, 1) * world, py = wy * world;
      const cx = Math.floor(px / C), cy = Math.floor(py / C), have = chunks.get(`${L}/${cx}/${cy}`);
      return !have || have.coarse[((Math.floor(py - cy * C) >> 3) << 4) + (Math.floor(px - cx * C) >> 3)] > 2;
    },

    /**
     * Paints onto g. L, scale (device px per art px), ox/oy (device px of art pixel 0,0), W/H (device px of the
     * screen), light, time in seconds, sight ({x, y} in world units, where the explorer stands), veil(L, cx, cy)
     * giving the veiled pixels under a chunk ({px, d}: from a tile d levels up) or null. hurry: the camera is
     * flying, so spend little. whole: paint everything now (a shared picture).
     * Returns true while there is still painting to do.
     */
    draw(g, o) {
      const { store, L, scale, ox, oy, W, H, light, sight, veil } = o;
      frame++;
      const world = TILE * 2 ** L, n = world / C, cw = C * scale, version = store ? store.version : -1;
      const x0 = Math.floor(-ox / cw), x1 = Math.floor((W - 1 - ox) / cw);
      const y0 = Math.max(0, Math.floor(-oy / cw)), y1 = Math.min(n - 1, Math.floor((H - 1 - oy) / cw));
      const want = (ux, uy) => {
        const cx = mod(ux, n), key = `${L}/${cx}/${uy}`, eye = sightOn(sight, L, cx, uy);
        return { ux, uy, cx, key, eye: eye ? `${eye.x},${eye.y}` : '', have: chunks.get(key) };
      };
      const list = [];
      for (let uy = y0; uy <= y1; uy++) for (let ux = x0; ux <= x1; ux++) list.push(want(ux, uy));
      const stale = q => !q.have || q.have.version !== version || q.have.light !== light || q.have.eye !== q.eye;
      const started = performance.now(), missing = list.filter(q => !q.have).length;
      /* a fresh screen is painted in one go: better a short wait than a veil over what has been walked */
      const whole = o.whole || (!o.hurry && missing * 2 > list.length);
      const spend = o.hurry ? 4 : 7;
      let pending = false;
      const update = q => {
        q.have = refresh(store, L, q.cx, q.uy, light, sight, q.have);
        q.have.version = version; q.have.light = light; q.have.eye = q.eye;
        chunks.set(q.key, q.have);
      };
      /* the tile under it may have arrived or been repainted since */
      const settle = q => {
        const src = veil(L, q.cx, q.uy);
        if (q.have.dirty || q.have.from !== (src ? src.px : null)) compose(q.have, src, L, q.cx, q.uy, light);
      };
      /* unpainted ones first, the ones round where you stand before all, then from the middle of the screen out */
      const off = q => (q.eye ? 0 : 1e6) + Math.hypot(ox + (q.ux + 0.5) * cw - W / 2, oy + (q.uy + 0.5) * cw - H / 2);
      list.sort((a, b) => !!a.have - !!b.have || off(a) - off(b));
      for (const q of list) {
        if (stale(q)) {
          if (whole || performance.now() - started < spend) update(q);
          else pending = true;
        }
        /* one not worked out yet wears the plain veil, so no join shows */
        if (!q.have) chunks.set(q.key, (q.have = entry()));
        q.have.used = frame;
        settle(q);
      }
      const place = q => {
        const x = ox + Math.round(q.ux * cw), y = oy + Math.round(q.uy * cw);
        return [x, y, ox + Math.round((q.ux + 1) * cw) - x, oy + Math.round((q.uy + 1) * cw) - y];
      };
      for (const q of list) g.drawImage(q.have.a, ...place(q));
      /* the front of the bank breathes, one art pixel at a time */
      const beat = o.time * 0.9;
      const bx = o.time ? Math.round(Math.sin(beat)) * Math.round(scale) : 0, by = o.time ? Math.round(Math.sin(beat * 0.63 + 1)) * Math.round(scale) : 0;
      for (const q of list) {
        if (!q.have.b) continue;
        const [x, y, w, h] = place(q);
        g.drawImage(q.have.b, x + bx, y + by, w, h);
      }
      adrift(g, o, -ox / scale, -oy / scale, (W - ox) / scale, (H - oy) / scale);

      /* when the screen is done, get the ring round it ready so a drag meets no blank */
      if (!pending && !o.whole && !o.hurry) {
        for (let ux = x0 - 1; ux <= x1 + 1 && !pending; ux++) for (let uy = y0 - 1; uy <= y1 + 1; uy++) {
          if (uy < 0 || uy >= n || (ux >= x0 && ux <= x1 && uy >= y0 && uy <= y1)) continue;
          const q = want(ux, uy);
          if (!stale(q)) { q.have.used = frame; continue; }
          if (performance.now() - started > spend) { pending = true; break; }
          update(q);
          q.have.used = frame;
          settle(q);
        }
      }
      if (chunks.size > KEEP) for (const [k, e] of [...chunks].sort((a, b) => a[1].used - b[1].used).slice(0, chunks.size - KEEP)) chunks.delete(k);
      return pending;
    }
  };
}
