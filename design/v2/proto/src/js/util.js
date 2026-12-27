const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (a, b, c, d) => Math.hypot(c - a, d - b);
const now = () => performance.now();
const sleep = ms => new Promise(r => setTimeout(r, ms));

/** element builder: h('button', {class:'x', onclick:fn, 'aria-label':'y'}, child, 'text') */
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  }
  return el;
}

function makeCanvas(w, hh) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w | 0); c.height = Math.max(1, hh | 0);
  return c;
}

/** 32-bit hash of a grid cell, the same three multiplies as world/fog.py */
function h32(x, y, salt) {
  let v = (Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(salt, 0x9e3779b1)) >>> 0;
  v ^= v >>> 15;
  v = Math.imul(v, 0x85ebca6b) >>> 0;
  v ^= v >>> 13;
  v = Math.imul(v, 0xc2b2ae35) >>> 0;
  return (v ^ (v >>> 16)) >>> 0;
}
const rnd = (x, y, salt) => h32(x, y, salt) / 4294967296;
function vnoise(x, y, salt) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  let fx = x - x0, fy = y - y0;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = rnd(x0, y0, salt), b = rnd(x0 + 1, y0, salt), c = rnd(x0, y0 + 1, salt), d = rnd(x0 + 1, y0 + 1, salt);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}

/** storage that may throw: everything still works in memory */
const Store = {
  key: 'mosswalk-proto-v2',
  load() { try { return JSON.parse(window.localStorage.getItem(this.key) || 'null'); } catch (e) { return null; } },
  save(o) { try { window.localStorage.setItem(this.key, JSON.stringify(o)); } catch (e) { /* private mode: keep in memory */ } },
  clear() { try { window.localStorage.removeItem(this.key); } catch (e) { /* nothing to clear */ } }
};

async function unpack(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return JSON.parse(await new Response(stream).text());
}

function loadImage(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('image'));
    im.src = src;
  });
}

function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** a polyline with distance lookup */
function makePath(pts) {
  const seg = [];
  let total = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const l = dist(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    if (l > 0) { seg.push([pts[i], pts[i + 1], total, l]); total += l; }
  }
  return {
    pts, total,
    at(d) {
      if (!seg.length) return { x: pts[0][0], y: pts[0][1], dx: 1, dy: 0 };
      d = clamp(d, 0, total);
      let lo = 0, hi = seg.length - 1;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (seg[m][2] <= d) lo = m; else hi = m - 1; }
      const [a, b, s, l] = seg[lo], t = clamp((d - s) / l, 0, 1);
      return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, dx: b[0] - a[0], dy: b[1] - a[1] };
    }
  };
}

/** input guard: a finger aimed at something that has just gone must never reach what is behind it */
const Shield = {
  until: 0, lift: false, eaten: false, downs: new Set(),
  /** ignore new touches for a moment, after a card or a screen leaves */
  pause(ms = 320) { this.until = Math.max(this.until, now() + ms); },
  /** a hold has just done its job: the click that arrives when this finger lifts goes nowhere */
  untilUp() { if (this.downs.size) this.lift = true; this.pause(); },
  init() {
    const stop = e => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); };
    const gone = e => this.downs.delete(e.pointerId);
    window.addEventListener('pointerdown', e => {
      this.downs.add(e.pointerId); this.lift = false;
      this.eaten = now() < this.until;
      if (this.eaten) stop(e);
    }, true);
    window.addEventListener('pointerup', gone, true);
    window.addEventListener('pointercancel', gone, true);
    window.addEventListener('click', e => {
      if (e.detail === 0) return;                              // keyboard and screen readers are never held back
      if (this.eaten || this.lift) { this.eaten = this.lift = false; stop(e); }
    }, true);
  }
};
