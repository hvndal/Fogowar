/* Names on the map, in the pixel fonts. Each name is drawn once, cut to one bit, outlined and kept;
   placement runs when the map comes to rest. Text from map tiles only ever reaches fillText. */
import { lonToX, latToY, mod } from './geo.js';
import { cssOf, rgbOf } from './palette.js';

const FACES = [
  ['MosswalkPixel', new URL('../../fonts/jersey15.woff2', import.meta.url)],
  ['MosswalkDot', new URL('../../fonts/dotgothic16.woff2', import.meta.url)]
];
const CJK = /[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/;

const STYLES = {
  street: { fill: 'paper.white', line: 'ink.1' },
  path: { fill: 'sand.hi', line: 'ink.1' },
  area: { fill: 'paper.cream', line: 'ink.1', upper: true },
  city: { fill: 'paper.white', line: 'ink.0', big: true },
  town: { fill: 'paper.white', line: 'ink.0' },
  country: { fill: 'gold.hi', line: 'ink.0', upper: true },
  continent: { fill: 'paper.white', line: 'ink.1', upper: true, big: true },
  water: { fill: 'water.foam', line: 'blue.lo' },
  park: { fill: 'paper.cream', line: 'teal.deep' },
  station: { fill: 'paper.white', line: 'blue.lo' },
  mine: { fill: 'gold.hi', line: 'ink.0' },
  mark: { fill: 'paper.cream', line: 'blue.lo' }
};

export function loadFonts() {
  return Promise.allSettled(FACES.map(async ([family, url]) => {
    const face = new FontFace(family, `url("${url.href}")`);
    document.fonts.add(face);
    await face.load();
  }));
}

export function createTextPainter(dpr) {
  const cache = new Map();
  const scratch = document.createElement('canvas');
  const sg = scratch.getContext('2d', { willReadFrequently: true });
  let made = 0;                                             // names drawn so far (for the per-frame budget)

  /* pick a size that sits on the font's own pixel grid where the screen allows */
  function sizing(text, big) {
    const cjk = CJK.test(text);
    const native = cjk ? 16 : 27;
    const target = Math.round((cjk ? (big ? 21 : 16) : big ? 27 : 18) * dpr);
    const k = target % native === 0 ? target / native : 1;
    return { font: k > 1 || target === native ? native : target, k, family: cjk ? 'MosswalkDot, MosswalkPixel' : 'MosswalkPixel, MosswalkDot' };
  }

  /** how wide bitmap(text, styleName) would be, without drawing it */
  function width(text, styleName) {
    const st = STYLES[styleName], str = st.upper ? text.toLocaleUpperCase() : text;
    const { font, k, family } = sizing(str, st.big);
    sg.font = `${font}px ${family}, system-ui, sans-serif`;
    return (Math.ceil(sg.measureText(str).width) + 4 + (font > 18 ? 2 : 1) * 2) * k;
  }

  /** { canvas, w, h } in device pixels; angle in radians */
  function bitmap(text, styleName, angle = 0) {
    if (angle && CJK.test(text)) {
      if (Math.abs(angle) > 1.05) return upright(text, styleName);
      if (Math.abs(angle) > 0.4) angle = 0;
    }
    const turn = Math.round(angle / 0.07) * 0.07;
    const key = styleName + '|' + turn.toFixed(2) + '|' + text;
    let hit = cache.get(key);
    if (hit) { cache.delete(key); cache.set(key, hit); return hit; }
    const st = STYLES[styleName], str = st.upper ? text.toLocaleUpperCase() : text;
    const { font, k, family } = sizing(str, st.big);
    const css = size => `${size}px ${family}, system-ui, sans-serif`;
    const ss = turn ? 3 : 1;
    sg.font = css(font * ss);
    const tw = Math.ceil(sg.measureText(str).width) + 2 * ss, th = Math.ceil(font * 1.3) * ss;
    scratch.width = tw; scratch.height = th;
    sg.font = css(font * ss);
    sg.textBaseline = 'alphabetic';
    sg.fillStyle = '#000';
    sg.fillText(str, ss, Math.round(font * ss * (family.startsWith('MosswalkDot') ? 1.0 : 0.93)));
    const src = sg.getImageData(0, 0, tw, th).data;

    const cos = Math.cos(turn), sin = Math.sin(turn);
    const sw = tw / ss, sh = th / ss;
    const edge = font >= 27 ? 2 : font > 18 ? 2 : 1;
    const mw = Math.ceil(Math.abs(sw * cos) + Math.abs(sh * sin)) + edge * 2 + 2, mh = Math.ceil(Math.abs(sw * sin) + Math.abs(sh * cos)) + edge * 2 + 2;
    const mask = new Uint8Array(mw * mh);
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
      let hits = 0;
      for (let b = 0; b < ss; b++) for (let a = 0; a < ss; a++) {
        const dx = x + (a + 0.5) / ss - mw / 2, dy = y + (b + 0.5) / ss - mh / 2;
        const u = Math.floor((dx * cos + dy * sin + sw / 2) * ss), v = Math.floor((-dx * sin + dy * cos + sh / 2) * ss);
        if (u >= 0 && v >= 0 && u < tw && v < th && src[(v * tw + u) * 4 + 3] >= 110) hits++;
      }
      if (hits * 2 >= ss * ss) mask[y * mw + x] = 1;
    }

    const c = document.createElement('canvas');
    c.width = mw; c.height = mh;
    made++;
    const g = c.getContext('2d'), img = g.createImageData(mw, mh), d = img.data;
    const fill = rgbOf(st.fill), line = rgbOf(st.line);
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
      const i = y * mw + x;
      let colour = mask[i] ? fill : null;
      if (!colour) {
        near: for (let b = -edge; b <= edge; b++) for (let a = -edge; a <= edge; a++) {
          if (Math.abs(a) + Math.abs(b) > edge + 1) continue;
          const xx = x + a, yy = y + b;
          if (xx >= 0 && yy >= 0 && xx < mw && yy < mh && mask[yy * mw + xx]) { colour = line; break near; }
        }
      }
      if (colour) { d[i * 4] = colour[0]; d[i * 4 + 1] = colour[1]; d[i * 4 + 2] = colour[2]; d[i * 4 + 3] = 255; }
    }
    g.putImageData(img, 0, 0);
    hit = { canvas: c, w: mw * k, h: mh * k };
    cache.set(key, hit);
    if (cache.size > 500) cache.delete(cache.keys().next().value);
    return hit;
  }

  /** characters stacked one above the other */
  function upright(text, styleName) {
    const key = 'v|' + styleName + '|' + text;
    let hit = cache.get(key);
    if (hit) return hit;
    const parts = [...text].slice(0, 14).map(ch => bitmap(ch, styleName));
    const w = Math.max(...parts.map(p => p.w)), pitch = Math.max(...parts.map(p => p.h)) * 0.72;
    const c = document.createElement('canvas');
    c.width = w; c.height = Math.ceil(pitch * (parts.length - 1) + parts[parts.length - 1].h);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    parts.forEach((p, i) => g.drawImage(p.canvas, Math.round((w - p.w) / 2), Math.round(i * pitch), p.w, p.h));
    hit = { canvas: c, w: c.width, h: c.height, tall: true };
    cache.set(key, hit);
    return hit;
  }

  return { bitmap, width, made: () => made, clear: () => cache.clear() };
}

/* ---------- which names, and where ---------- */
const WATER_ZOOM = { ocean: [0, 5.5], sea: [3, 9], bay: [9, 24], strait: [8, 24], lake: [8, 24] };

/** [priority, style] for a label at this zoom, or null to leave it out */
export function ranking(l, z) {
  if (l.t === 'place') {
    switch (l.k) {
      case 'continent': return z < 2.6 && l.n !== 'Americas' && l.y < 0.8 ? [5, 'continent'] : null;   // no one walks Antarctica
      case 'country': return z >= 1.6 && z < 6.5 && l.r <= (z < 3.5 ? 2 : z < 4.5 ? 3 : z < 5.5 ? 4 : 20) ? [10 + l.r * 2, 'country'] : null;
      case 'state': case 'province': return z >= 5.6 && z < 7.8 ? [40 + l.r, 'area'] : null;
      case 'city': return z >= 2.8 && z < 14.5 && l.r <= (z < 3.6 ? 1 : z < 4.5 ? 2 : z < 6 ? 4 : z < 8 ? 7 : 20) ? [14 + l.r * 2 - (l.cap === 2 ? 3 : 0), z < 5.6 ? 'town' : 'city'] : null;
      case 'town': return z >= 9 && z < 14.5 ? [50 + l.r, 'town'] : null;
      case 'village': case 'hamlet': return z >= 11.5 && z < 15.5 ? [70 + l.r, 'town'] : null;
      case 'suburb': case 'quarter': return z >= 11 && z < 17 ? [60 + Math.min(l.r, 20), 'area'] : null;
      case 'neighbourhood': return z >= 13.2 ? [80 + Math.min(l.r, 20), 'area'] : null;
      case 'island': return z >= 14 ? [95, 'area'] : null;
      default: return null;
    }
  }
  if (l.t === 'water') {
    const [a, b] = WATER_ZOOM[l.k] || [10, 24];
    return z >= a && z < b ? [l.k === 'ocean' ? 8 : 90, 'water'] : null;
  }
  if (l.t === 'park') return z >= 13.5 ? [100 + Math.min(l.r, 30), 'park'] : null;
  if (l.t === 'station') return z >= 16 ? [110, 'station'] : null;
  if (l.t === 'mark') return z >= 3 && z < 11 ? [6, 'mark'] : null;          // the name under a famous place
  if (l.t === 'river') return z >= 13 ? [140, 'water'] : null;
  if (l.t === 'street') {
    if (/^(motorway|trunk|primary|secondary)$/.test(l.k)) return z >= 14.4 ? [120, 'street'] : null;
    if (l.k === 'tertiary') return z >= 15 ? [125, 'street'] : null;
    if (l.k === 'minor') return z >= 15.6 ? [130, 'street'] : null;
    if (l.k === 'service') return z >= 17.4 ? [150, 'path'] : null;
    return z >= 16.8 ? [145, 'path'] : null;
  }
  return null;
}

/** the point `at` pixels along a screen polyline */
function along(p, lengths, at) {
  let i = 1;
  while (i < lengths.length - 1 && lengths[i] < at) i++;
  const span = lengths[i] - lengths[i - 1] || 1, t = (at - lengths[i - 1]) / span;
  return [p[2 * i - 2] + (p[2 * i] - p[2 * i - 2]) * t, p[2 * i - 1] + (p[2 * i + 1] - p[2 * i - 1]) * t];
}

/**
 * labels: raw names from the visible tiles. view: { z, W, H, dpr, sx(wx), sy(wy) } in device pixels.
 * taken: boxes [x0,y0,x1,y1] already spoken for. Returns [{ bmp, wx, wy, dx, dy, dot }].
 * budget: milliseconds. Drawing a new name is slow on a phone, so once the budget is spent the list is
 * returned as it is, marked `more`; names already drawn are cheap on the next call.
 */
export function placeLabels(painter, labels, view, taken, budget = Infinity, busy = null) {
  const until = performance.now() + budget, before = painter.made();
  const { z, W, H, dpr } = view;
  const out = [], seen = new Map();
  /* `busy` marks points a name should not lie on (the cloud bank): three points along the box are tried */
  const hit = r => taken.some(o => r[0] < o[2] && o[0] < r[2] && r[1] < o[3] && o[1] < r[3])
    || (!!busy && [0.1, 0.5, 0.9].some(k => busy(r[0] + (r[2] - r[0]) * k, (r[1] + r[3]) / 2)));
  const centreX = W / 2, centreY = H / 2;
  const queue = [];
  const streets = new Map();
  for (const l of labels) {
    const rank = ranking(l, z);
    if (!rank) continue;
    if (l.pts) {
      const key = l.t + '|' + l.n;
      let s = streets.get(key);
      if (!s) streets.set(key, (s = { l, rank, runs: [] }));
      if (rank[0] < s.rank[0]) { s.rank = rank; s.l = l; }
      s.runs.push(l.pts);
    } else queue.push({ l, rank, d: Math.hypot(view.sx(l.x) - centreX, view.sy(l.y) - centreY) });
  }
  for (const s of streets.values()) queue.push({ l: s.l, rank: s.rank, runs: s.runs, d: 0 });
  queue.sort((a, b) => a.rank[0] - b.rank[0] || a.d - b.d);

  /* about 11 on a phone, fewer close to home where the little town is the thing to look at: a map, not a list */
  const limit = Math.round((z >= 14.5 && z < 16.5 ? 1 : 5) + (W * H) / (dpr * dpr) / 55000);
  const gap = 4 * dpr;
  /* "34th Street - Penn Station" and "34th Street-Penn Station" are one name */
  const same = name => name.toLocaleLowerCase().replace(/[\s\-\u2010-\u2015.,'\u2019()]+/g, '');
  for (const q of queue) {
    if (out.length >= limit) break;
    if (painter.made() > before && performance.now() > until) { out.more = true; break; }
    const { l, rank } = q, style = rank[1];
    if (q.runs) {
      const found = !seen.has(same(l.n)) && placeAlong(painter, l, style, q.runs, view, hit, taken);
      if (found) { out.push(found); seen.set(same(l.n), true); }
      continue;
    }
    const x = view.sx(l.x), y = view.sy(l.y);
    if (x < 0 || y < 0 || x > W || y > H) continue;
    if (seen.has(same(l.n))) continue;                                     // each name once on the screen
    const bmp = painter.bitmap(l.n, style);
    const dot = (l.t === 'place' && z < 10.5 && (l.k === 'city' || l.k === 'town')) || l.t === 'station';
    const spots = l.t === 'mark' ? [[0, bmp.h / 2 + 4 * dpr], [0, -(bmp.h / 2 + 24 * dpr)]] : dot
      ? [[0, -(bmp.h / 2 + 3 * dpr)], [0, bmp.h / 2 + 3 * dpr], [bmp.w / 2 + 6 * dpr, 0], [-(bmp.w / 2 + 6 * dpr), 0]]
      : [[0, 0]];
    for (const [dx, dy] of spots) {
      const box = [x + dx - bmp.w / 2 - gap, y + dy - bmp.h / 2 - gap / 2, x + dx + bmp.w / 2 + gap, y + dy + bmp.h / 2 + gap / 2];
      if (box[0] < -gap * 2 || box[2] > W + gap * 2 || hit(box)) continue;
      taken.push(box);
      if (dot) taken.push([x - 4 * dpr, y - 4 * dpr, x + 4 * dpr, y + 4 * dpr]);
      seen.set(same(l.n), true);
      out.push({ bmp, wx: l.x, wy: l.y, dx, dy, dot: dot && (l.t === 'station' ? 'blue.mid' : 'ink.0'), text: l.n });
      break;
    }
  }
  return out;
}

/** find a straight enough, free stretch of a named line and set the name along it */
function placeAlong(painter, l, style, runs, view, hit, taken) {
  const { W, H, dpr } = view;
  const need = painter.width(l.n, style);
  const parts = [];
  for (const run of runs) {
    const p = [], lengths = [0];
    for (let i = 0; i < run.length; i += 2) p.push(view.sx(run[i]), view.sy(run[i + 1]));
    for (let i = 2; i < p.length; i += 2) lengths.push(lengths[lengths.length - 1] + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]));
    const total = lengths[lengths.length - 1];
    if (total >= need * 0.85) parts.push({ p, lengths, total, run });
  }
  parts.sort((a, b) => b.total - a.total);
  for (const { p, lengths, total } of parts.slice(0, 8)) {
    for (const at of [0.5, 0.3, 0.7]) {
      const mid = total * at, half = Math.min(need / 2, total / 2);
      if (mid - half < -1 || mid + half > total + 1) continue;
      const a = along(p, lengths, mid - half), b = along(p, lengths, mid + half), c = along(p, lengths, mid);
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < half * 1.8) continue;
      let bend = 0;
      for (let t = 0.25; t < 0.8; t += 0.25) {
        const m = along(p, lengths, mid - half + half * 2 * t);
        bend = Math.max(bend, Math.abs((b[0] - a[0]) * (a[1] - m[1]) - (a[0] - m[0]) * (b[1] - a[1])) / len);
      }
      if (bend > 7 * dpr) continue;
      let angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
      if (angle > Math.PI / 2 + 0.01) angle -= Math.PI; else if (angle < -Math.PI / 2 + 0.01) angle += Math.PI;
      const [x, y] = c;
      if (x < 8 * dpr || y < 8 * dpr || x > W - 8 * dpr || y > H - 8 * dpr) continue;
      /* a slanted name claims small boxes along its line, not its whole bounding square */
      const boxes = [], r = 9 * dpr;
      const level = CJK.test(l.n) && Math.abs(angle) > 0.4;                    // drawn flat or stacked, not slanted
      let bmp = level ? painter.bitmap(l.n, style, angle) : null;              // only drawn once there is room for it
      if (level) boxes.push([x - bmp.w / 2, y - bmp.h / 2, x + bmp.w / 2, y + bmp.h / 2]);
      else for (let d = -need / 2 + r; d <= need / 2 - r + 1; d += r * 1.5) {
        const px = x + Math.cos(angle) * d, py = y + Math.sin(angle) * d;
        boxes.push([px - r, py - r, px + r, py + r]);
      }
      if (!boxes.length || boxes.some(hit)) continue;
      const reach = level ? bmp.w / 2 : Math.abs(Math.cos(angle)) * need / 2;
      if (x - reach < 0 || x + reach > W) continue;
      bmp = bmp || painter.bitmap(l.n, style, angle);
      taken.push(...boxes);
      return { bmp, wx: view.wx(x), wy: view.wy(y), dx: 0, dy: 0, text: l.n };
    }
  }
  return null;
}

/** every place name seen so far, so the app can ask what the middle of the screen is called */
export function createGazetteer() {
  const known = new Map();
  return {
    add(labels) {
      for (const l of labels) {
        if (l.t !== 'place') continue;
        const key = `${l.k}|${l.n}|${l.x.toFixed(3)}|${l.y.toFixed(3)}`;
        if (known.has(key)) continue;
        known.set(key, l);
        if (known.size > 6000) known.delete(known.keys().next().value);
      }
    },
    /** nearest neighbourhood or suburb when close in, else the town or city; null far out */
    name(lat, lon, zoom) {
      if (zoom < 5) return null;
      const x = lonToX(lon), y = latToY(lat), metres = 40075016.686 * Math.cos((lat * Math.PI) / 180);
      const local = { neighbourhood: 1300, suburb: 2600, quarter: 1500, village: 2200, hamlet: 1000, town: 6000, city: 16000 };
      const wide = { town: 15000, city: 60000, village: 4000 };
      const reach = zoom >= 12 ? local : wide;
      let best = null, score = Infinity;
      for (const l of known.values()) {
        const r = reach[l.k];
        if (!r) continue;
        let dx = mod(l.x - x + 0.5, 1) - 0.5;
        const d = Math.hypot(dx, l.y - y) * metres;
        const s = d / r + (zoom >= 12 && (l.k === 'city' || l.k === 'town') ? 1 : 0) - (zoom < 12 && l.k === 'city' ? 0.3 : 0);
        if (d <= r && s < score) { score = s; best = l; }
      }
      return best ? best.n : null;
    }
  };
}

export const dotColours = () => [cssOf('ink.0'), cssOf('paper.white')];
