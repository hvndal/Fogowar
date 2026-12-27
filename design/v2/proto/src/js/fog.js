/* The fog, ported from world/fog.py. Everything is composed into one buffer: a later cloud REPLACES the pixels
   under it, so alpha never stacks. base, back clouds, top clouds, explored area cleared, edge bank, shadow.
   The colours differ from fog.py: cool lavender cloud over a map you can still read, as in the design mock-ups
   (cream cloud over a peach base washed the city out). Night has its own, so cloud and cleared ground stay apart. */
const FOG_LOOKS = {
  day: {
    base: ['mist.lo', 112], underside: 'mist.lo',
    edge: { lit: 'paper.white', body: 'mist.hi', warm: 'mist.mid', shade: 'mist.lo', alpha: 244 },
    back: { 'paper.white': ['mist.hi', 214], 'paper.cream': ['mist.hi', 198], 'earth.1': ['mist.mid', 190], 'mist.hi': ['mist.mid', 190] },
    top: { 'paper.white': ['paper.white', 226], 'paper.cream': ['mist.hi', 220], 'earth.1': ['mist.mid', 206], 'mist.hi': ['mist.mid', 206] }
  },
  night: {
    base: ['ink.1', 196], underside: 'ink.0',
    edge: { lit: 'mist.mid', body: 'mist.lo', warm: 'stone.mid', shade: 'ink.1', alpha: 248 },
    back: { 'paper.white': ['stone.hi', 226], 'paper.cream': ['stone.mid', 222], 'earth.1': ['ink.1', 214], 'mist.hi': ['ink.1', 214] },
    top: { 'paper.white': ['mist.lo', 236], 'paper.cream': ['stone.hi', 228], 'earth.1': ['stone.mid', 218], 'mist.hi': ['stone.mid', 218] }
  }
};
const FOGC = {
  shadow: ['ink.0', 52, [3, 5]],
  edge: {
    rows: [{ sizes: [4, 4, 5, 6, 7, 9, 11], inset: 2, space: 1.0 },
      { sizes: [8, 9, 10, 11, 12], inset: 13, space: 1.7 },
      { sizes: [3, 4, 4, 5], inset: 1, space: .8 }]
  },
  layers: [{ name: 'back', drift: 1, salt: 11, cell: [36, 19], jitter: [.9, 1.8], noise: [230, 140], thresholds: [.63, .52, .03] },
    { name: 'top', drift: 2, salt: 23, cell: [56, 34], jitter: [.9, 1.7], noise: [170, 120], thresholds: [.71, .6, .01] }]
};
const packRGBA = (c, a) => ((a << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;

const Fog = {
  atlas: null, stampsByTime: {},
  init(img) {
    const c = makeCanvas(img.width, img.height), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    this.atlas = g.getImageData(0, 0, c.width, c.height);
  },
  look(time) { return FOG_LOOKS[time === 'night' ? 'night' : 'day']; },
  /** dusk warms the day cloud a little; night is drawn from its own colours */
  tintCol(col, time) { return time === 'dusk' ? tintRGB(col, 'dusk', .5) : col; },
  stamps(time) {
    const key = time === 'night' || time === 'dusk' ? time : 'day';
    let S = this.stampsByTime[key];
    if (S) return S;
    const a = this.atlas.data, W = this.atlas.width, look = this.look(key);
    const same = k => RGB[k].join();
    S = {};
    for (const name in DATA.fog.layers) {
      const map = new Map();                                   // source colour of the shipped stamp -> this look's colour
      for (const src in look[name]) { const [to, alpha] = look[name][src]; map.set(same(src), packRGBA(this.tintCol(rgbOf(to), key), alpha)); }
      const other = packRGBA(this.tintCol(rgbOf('mist.mid'), key), 200);
      S[name] = DATA.fog.layers[name].map(tier => tier.map(([x, y, w, hh, ax, ay]) => {
        const p = new Uint32Array(w * hh);
        for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) {
          const k = ((y + j) * W + x + i) * 4;
          if (!a[k + 3]) continue;
          p[j * w + i] = map.get(a[k] + ',' + a[k + 1] + ',' + a[k + 2]) || other;
        }
        return { w, h: hh, ax, ay, p };
      }));
    }
    return (this.stampsByTime[key] = S);
  },
  /** one solid cloud as a canvas, for the wipe between places */
  stampCanvas(st) {
    if (st.cv) return st.cv;
    const c = makeCanvas(st.w, st.h), g = c.getContext('2d'), img = g.createImageData(st.w, st.h);
    new Uint32Array(img.data.buffer).set(st.p);
    for (let i = 3; i < img.data.length; i += 4) if (img.data[i]) img.data[i] = 255;
    g.putImageData(img, 0, 0);
    return (st.cv = c);
  },
  paste(buf, W, H, st, x, y) {
    const x0 = x - st.ax, y0 = y - st.ay, w = st.w, hh = st.h;
    if (x0 >= W || y0 >= H || x0 + w <= 0 || y0 + hh <= 0) return;
    const sx = Math.max(-x0, 0), sy = Math.max(-y0, 0), ex = Math.min(w, W - x0), ey = Math.min(hh, H - y0), p = st.p;
    for (let j = sy; j < ey; j++) {
      let s = j * w + sx, d = (y0 + j) * W + x0 + sx;
      for (let i = sx; i < ex; i++, s++, d++) if (p[s] !== 0) buf[d] = p[s];
    }
  },
  scatter(buf, w, hh, L, ox, oy, S) {
    const [dx, dy] = L.cell, [jx, jy] = L.jitter, [sx, sy] = L.noise, salt = L.salt, [big, mid, small] = L.thresholds;
    const tiers = S[L.name], items = [];
    const iy1 = Math.floor((oy + hh + 100) / dy), ix1 = Math.floor((ox + w + 140) / dx) + 1;
    for (let iy = Math.floor((oy - 100) / dy); iy <= iy1; iy++) {
      for (let ix = Math.floor((ox - 140) / dx) - 1; ix <= ix1; ix++) {
        const x = ix * dx + ((iy & 1) ? (dx >> 1) : 0) + Math.trunc((rnd(ix, iy, salt + 1) - .5) * dx * jx);
        const y = iy * dy + Math.trunc((rnd(ix, iy, salt + 2) - .5) * dy * jy);
        const d = vnoise(x / sx, y / sy, salt + 3) * .72 + vnoise(x / (sx * .4), y / (sy * .4), salt + 4) * .28;
        const r = rnd(ix, iy, salt + 5);
        let tier;
        if (d > big) tier = r < .62 ? 0 : 1;
        else if (d > mid) tier = r < .55 ? 1 : 2;
        else if (r < small) tier = 2;
        else continue;
        const list = tiers[tier];
        items.push([y, x, list[h32(ix, iy, salt + 6) % list.length]]);
      }
    }
    items.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [y, x, st] of items) this.paste(buf, w, hh, st, x - ox, y - oy);
  },
  /** base + drifting layers for a window of the map */
  clouds(buf, w, hh, ox, oy, t, time) {
    const base = this.look(time).base;
    buf.fill(packRGBA(this.tintCol(rgbOf(base[0]), time), base[1]));
    const S = this.stamps(time);
    for (const L of FOGC.layers) this.scatter(buf, w, hh, L, ox - Math.floor(L.drift * t), oy, S);
  },
  /** lumps along the explored boundary. Hashed from map coordinates, so the edge stays put when the camera moves. */
  lumps(big, w, hh, ox, oy, salt = 41) {
    let any = 0, all = 1;
    for (let i = 0; i < big.length; i++) { if (big[i]) any = 1; else all = 0; }
    if (!any || all) return [];
    const PW = w + 19, PH = hh + 19, S = new Int32Array(PW * PH);
    for (let i = 1; i < PH; i++) {
      let row = 0;
      const yy = clamp(i - 1 - 9, 0, hh - 1) * w;
      for (let j = 1; j < PW; j++) {
        row += big[yy + clamp(j - 1 - 9, 0, w - 1)];
        S[i * PW + j] = S[(i - 1) * PW + j] + row;
      }
    }
    const box = (x, y) => { const a = y + 1, b = x + 1; return S[(a + 17) * PW + b + 17] - S[a * PW + b + 17] - S[(a + 17) * PW + b] + S[a * PW + b]; };
    const cand = [];
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (big[i]) continue;
      if ((x > 0 && big[i - 1]) || (x < w - 1 && big[i + 1]) || (y > 0 && big[i - w]) || (y < hh - 1 && big[i + w]))
        cand.push({ x, y, k: h32(x + ox, y + oy, salt) });
    }
    cand.sort((a, b) => a.k - b.k);
    const lumps = [];
    FOGC.edge.rows.forEach((spec, row) => {
      const taken = new Map();
      for (const c of cand) {
        const x = c.x, y = c.y, k = h32(x + ox, y + oy, salt + 1 + row);
        const r = spec.sizes[k % spec.sizes.length];
        const x1 = Math.min(x + 1, w - 1), x0 = Math.max(x - 1, 0), y1 = Math.min(y + 1, hh - 1), y0 = Math.max(y - 1, 0);
        const gx = (box(x1, y) - box(x0, y)) / (x1 - x0 || 1), gy = (box(x, y1) - box(x, y0)) / (y1 - y0 || 1);
        const L = Math.hypot(gx, gy) || 1;
        const back = spec.inset + ((((k >>> 8) % 5) - 2) * (r > 5 ? 1 : 0)) + Math.max(r - 7, 0) * .35;
        const px = x - gx / L * back, py = y - gy / L * back;
        const cx = Math.floor(Math.trunc(px) / 24), cy = Math.floor(Math.trunc(py) / 24);
        let near = false;
        for (let a = -1; a <= 1 && !near; a++) for (let b = -1; b <= 1 && !near; b++) {
          const q = taken.get((cx + a) * 4096 + cy + b);
          if (q) for (const p of q) if (Math.hypot(px - p[0], py - p[1]) < (r + p[2]) * spec.space * .7) { near = true; break; }
        }
        if (near) continue;
        const key = cx * 4096 + cy;
        if (!taken.has(key)) taken.set(key, []);
        taken.get(key).push([px, py, r]);
        lumps.push([row, py, px, r]);
        if (r >= 7) {                                   // a cumulus, not a ball: shoulders and a crown
          const flip = (k & 2048) ? 1 : -1;
          lumps.push([row, py + r * .22, px - r * .95, Math.max(Math.trunc(r * .62), 3)]);
          lumps.push([row, py + r * .3, px + r * .9, Math.max(Math.trunc(r * .52), 3)]);
          lumps.push([row, py - r * .5, px + flip * r * .4, Math.max(Math.trunc(r * .55), 4)]);
        }
      }
    });
    lumps.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    return lumps;
  },
  paintLumps(buf, fogm, w, hh, lumps, time) {
    const E = this.look(time).edge, col = {};
    for (const k of ['lit', 'body', 'warm', 'shade']) col[k] = packRGBA(this.tintCol(rgbOf(E[k]), time), E.alpha);
    for (const [, py, px, r] of lumps) {
      const x0 = Math.max(Math.trunc(px - r - 3), 0), x1 = Math.min(Math.trunc(px + r + 4), w);
      const y0 = Math.max(Math.trunc(py - r - 3), 0), y1 = Math.min(Math.trunc(py + r + 4), hh);
      if (x1 <= x0 || y1 <= y0) continue;
      const a = 1 / (r + .5), b = 1 / (r * .9 + .5);
      const k = Math.max(2, Math.round(r * .22)), k2 = k + Math.max(1, Math.floor(r / 6)), low = py + 2 + r * .3;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const u = (x - px) * a, v = (y - py) * b;
        if (u * u + v * v > 1) continue;
        const i = y * w + x, u1 = (x - px + 1) * a;
        let c = col.shade;
        let v1 = (y - py + k) * b;
        if (u1 * u1 + v1 * v1 <= 1) c = col.warm;
        v1 = (y - py + k2) * b;
        if (u1 * u1 + v1 * v1 <= 1) {
          c = col.body;
          const u2 = (x - px - 1) * a, v2 = (y - low) * b;
          if (u2 * u2 + v2 * v2 > 1) c = col.lit;
        }
        buf[i] = c;
        fogm[i] = 1;
      }
    }
  }
};

/** one composed fog window, with caches so that only what changed is recomputed */
class FogBuffer {
  constructor() { this.canvas = makeCanvas(2, 2); this.key = ''; this.cloudKey = ''; this.lumpKey = ''; this.ox = 0; this.oy = 0; this.w = 0; this.h = 0; }
  compose(explored, ox, oy, w, hh, t, time) {
    const cloudKey = [ox, oy, w, hh, Math.floor(t), Math.floor(2 * t), time].join();
    const lumpKey = [ox, oy, w, hh, explored.id, explored.version].join();
    const key = cloudKey + '|' + lumpKey + '|' + explored.freshTick;
    if (key === this.key) return this.canvas;
    const n = w * hh;
    if (this.w !== w || this.h !== hh) {
      this.w = w; this.h = hh;
      this.canvas.width = w; this.canvas.height = hh;
      this.g = this.canvas.getContext('2d');
      this.img = this.g.createImageData(w, hh);
      this.out = new Uint32Array(this.img.data.buffer);
      this.cloud = new Uint32Array(n);
      this.big = new Uint8Array(n);
      this.val = new Uint8Array(n);
      this.fogm = new Uint8Array(n);
      this.cloudKey = this.lumpKey = '';
    }
    this.ox = ox; this.oy = oy;
    if (cloudKey !== this.cloudKey) { Fog.clouds(this.cloud, w, hh, ox, oy, t, time); this.cloudKey = cloudKey; }
    const W = DATA.data.W, H = DATA.data.H, m = explored.m, big = this.big, val = this.val, out = this.out, fogm = this.fogm;
    out.set(this.cloud);
    for (let y = 0, i = 0; y < hh; y++) {
      const wy = oy + y, inY = wy >= 0 && wy < H;
      for (let x = 0; x < w; x++, i++) {
        const wx = ox + x;
        const v = inY && wx >= 0 && wx < W ? m[wy * W + wx] : 0;
        val[i] = v; big[i] = v ? 1 : 0; fogm[i] = v ? 0 : 1;
        if (v === 1) out[i] = 0;
        else if (v === 2) { if ((wx + wy) & 1) out[i] = 0; }
        else if (v === 3) { if (!((wx + 2 * wy) & 3)) out[i] = 0; }
      }
    }
    if (lumpKey !== this.lumpKey) { this.lumpList = Fog.lumps(big, w, hh, ox, oy); this.lumpKey = lumpKey; }
    Fog.paintLumps(out, fogm, w, hh, this.lumpList, time);
    const look = Fog.look(time);
    const under = packRGBA(Fog.tintCol(rgbOf(look.underside), time), look.edge.alpha);
    const [sn, sa, [dx, dy]] = FOGC.shadow;
    const shade = packRGBA(rgbOf(sn), sa);
    for (let y = 0; y < hh - 1; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (fogm[i] && big[i] && !fogm[i + w]) out[i] = under;
    }
    for (let y = dy; y < hh; y++) for (let x = dx; x < w; x++) {
      const i = y * w + x;
      if (!fogm[i] && (fogm[i - dx - dy * w] || fogm[i - (dx - 1) - (dy - 2) * w])) out[i] = shade;
    }
    this.g.putImageData(this.img, 0, 0);
    this.key = key;
    return this.canvas;
  }
}
