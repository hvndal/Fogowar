// Sprites and pixel chrome, drawn from the exported art (port of the art folder's loader).
import DATA from './art-data.js';

const PAL = DATA.palette;
const RGB = {};
for (const r in PAL.ramps) for (const s in PAL.ramps[r]) {
  const hex = PAL.ramps[r][s];
  RGB[r + '.' + s] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
}
const rgbOf = (name, map) => {
  const n = (map && map[name]) || name;
  return RGB[PAL.roles[n] || n] || [255, 0, 255];
};
export const hexOf = (name, map) => { const c = rgbOf(name, map); return `rgb(${c[0]},${c[1]},${c[2]})`; };
/** the colour a swatch shows for one choice, e.g. swatch('hair', 'ginger') */
export function swatch(category, choice) {
  const role = category === 'skin' ? 'skin.mid' : category + '.mid';
  return hexOf(role, (PAL.swaps[category] || {})[choice]);
}

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0);
  return c;
}

const cache = new Map();

function render(sheetName, name, frame = 0, choice = null, flip = false) {
  const sheet = DATA[sheetName], s = sheet.sprites[name];
  if (!s) return null;
  const f = frame % s.frames.length;
  const key = `${sheetName}|${name}|${f}|${choice ? Object.values(choice).join() : ''}|${flip ? 1 : 0}`;
  let c = cache.get(key);
  if (c) return c;
  const map = {};
  for (const cat in (choice || {})) Object.assign(map, (PAL.swaps[cat] || {})[choice[cat]] || {});
  c = makeCanvas(s.w, s.h);
  const g = c.getContext('2d');
  const img = g.createImageData(s.w, s.h);
  for (let y = 0; y < s.h; y++) {
    const row = s.frames[f][y];
    for (let x = 0; x < s.w; x++) {
      if (row[x] === '.') continue;
      const col = rgbOf(sheet.legend[row[x]], map);
      const i = (y * s.w + (flip ? s.w - 1 - x : x)) * 4;
      img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  cache.set(key, c);
  return c;
}

/** one 24x32 explorer frame. view: down | up | right | left; state: idle | walk */
export function hero(look, view = 'down', state = 'idle', frame = 0) {
  const flip = view === 'left', v = flip ? 'right' : view;
  const key = ['hero', look.skin, look.hairStyle, look.hair, look.top, look.hat, view, state, frame].join('|');
  let out = cache.get(key);
  if (out) return out;
  const C = DATA.char, S = C.sprites;
  const body = S[`hero.${state}.${v}`];
  const fr = frame % body.frames.length;
  const head = body.head[fr % body.head.length];
  const choice = { skin: look.skin, hair: look.hair, top: look.top, hat: 'mustard' };
  const rule = look.hat !== 'none' ? C.hats[look.hat] : null;
  const names = {
    hero: `hero.${state}.${v}`,
    bottom: `bottom.jeans.${state}.${v}`,
    shoes: `shoes.sneaker.${state}.${v}`,
    top: `top.tee.${state}.${v}`,
    face: `face.round.${v}`,
    hair: rule === 'under' ? `hair.${look.hairStyle}.under.${v}` : `hair.${look.hairStyle}.${v}`,
    hat: look.hat !== 'none' ? `hat.${look.hat}.${v}` : null
  };
  const c = makeCanvas(C.canvas[0], C.canvas[1]), g = c.getContext('2d');
  for (const slot of C.layers[v]) {
    const s = names[slot] && S[names[slot]];
    if (!s) continue;
    const layer = render('char', names[slot], slot === 'face' ? 0 : fr % s.frames.length, choice);
    const [dx, dy] = s.attach === 'head' ? head : [0, 0];
    g.drawImage(layer, dx, dy);
  }
  out = c;
  if (flip) {
    out = makeCanvas(c.width, c.height);
    const o = out.getContext('2d');
    o.translate(c.width, 0); o.scale(-1, 1); o.drawImage(c, 0, 0);
  }
  if (cache.size > 900) cache.clear();
  cache.set(key, out);
  return out;
}

const COAT = { dog: 'ginger', cat: 'slate', raccoon: 'slate' };
export function pet(species, view = 'down', state = 'idle', frame = 0) {
  const flip = view === 'left', v = flip ? 'right' : view;
  return render('pets', `pet.${species}.${state}.${v}`, frame, { fur: COAT[species] }, flip);
}

export function heroFrames(look, view) {
  return { idle: [0, 1].map(f => hero(look, view, 'idle', f)), walk: [0, 1, 2, 3].map(f => hero(look, view, 'walk', f)) };
}
export function petFrames(species, view) {
  return { idle: [0, 1].map(f => pet(species, view, 'idle', f)), walk: [0, 1, 2, 3].map(f => pet(species, view, 'walk', f)) };
}

/* ---------- small pieces ---------- */
/** the menu button: three slats, ink by day and cream by night */
function bars(night) {
  const c = makeCanvas(11, 8), g = c.getContext('2d');
  g.fillStyle = hexOf(night ? 'paper.cream' : 'ink.0');
  for (const y of [0, 3, 6]) g.fillRect(0, y, 11, 2);
  return c;
}

function outline(src, colour) {
  const w = src.width + 2, h = src.height + 2;
  const c = makeCanvas(w, h), g = c.getContext('2d');
  g.drawImage(src, 1, 1);
  const img = g.getImageData(0, 0, w, h), d = img.data;
  const on = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) on[i] = d[i * 4 + 3] ? 1 : 0;
  const col = rgbOf(colour);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (on[i] || !((x > 0 && on[i - 1]) || (x < w - 1 && on[i + 1]) || (y > 0 && on[i - w]) || (y < h - 1 && on[i + w]))) continue;
    d.set([col[0], col[1], col[2], 255], i * 4);
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** a copy of a canvas shown at a whole number of CSS pixels per art pixel */
export function pixels(src, scale = 2, cls = 'ico') {
  const c = makeCanvas(src.width, src.height);
  c.getContext('2d').drawImage(src, 0, 0);
  c.className = cls;
  c.style.width = src.width * scale + 'px';
  c.style.height = src.height * scale + 'px';
  c.setAttribute('aria-hidden', 'true');
  return c;
}
/** an icon; on dark paper it gets a light outline so the ink still reads */
export function icon(name, scale = 2, night = false) {
  if (name === 'menu') return pixels(bars(night), scale);
  let src = render('icons', name, 0);
  if (night) src = outline(src, 'paper.cream');
  return pixels(src, scale);
}

/* ---------- pixel chrome: stepped pills and square window frames ---------- */
function capsule(w, h, face, glint, bevel, rim) {
  const c = makeCanvas(w, h), g = c.getContext('2d');
  const img = g.createImageData(w, h), d = img.data;
  const r = h > 23 ? 6 : h / 2;
  const M = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    const px = x + .5, py = y + .5;
    const qx = Math.max(r, Math.min(w - r, px)), qy = Math.max(r, Math.min(h - r, py));
    return (px - qx) ** 2 + (py - qy) ** 2 <= r * r;
  };
  const I = (x, y) => M(x, y) && M(x, y - 1) && M(x, y + 1) && M(x - 1, y) && M(x + 1, y);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!M(x, y)) continue;
    let col = face;
    if (!I(x, y)) col = 'ink.0';
    else {
      if (!(I(x, y + 1) && I(x, y + 2)) && y + .5 > h * .5) col = bevel;
      if (!(I(x, y - 1) && I(x - 1, y - 1)) && y + .5 < h * .45 && x + .5 < w - r * .7) col = glint;
      if (rim && !(I(x, y - 1) && I(x, y + 1) && I(x - 1, y) && I(x + 1, y))) col = rim;
    }
    const k = rgbOf(col);
    d.set([k[0], k[1], k[2], 255], (y * w + x) * 4);
  }
  g.putImageData(img, 0, 0);
  return c;
}

const chrome = new Map();
function buttonArt(kind, w, h, night) {
  const key = [kind, w, h, night].join('|');
  let url = chrome.get(key);
  if (url) return url;
  const K = {
    go: ['mint.mid', 'leaf.hi', 'mint.lo'],
    paper: night ? ['ink.0', 'ink.1', 'ink.1', 'sand.trim'] : ['paper.cream', 'paper.white', 'sand.trim'],
    sel: ['gold.hi', 'paper.white', 'gold.lo'],
    warn: ['rose.lo', 'rose.mid', 'earth.7']
  }[kind];
  chrome.set(key, url = capsule(w, h, ...K).toDataURL());
  return url;
}

const painted = new Set();
const isNight = () => document.documentElement.classList.contains('night');
function paint(el) {
  const w = Math.floor(el.offsetWidth / 3), h = Math.floor(el.offsetHeight / 3);
  if (w < 4 || h < 4) return;
  const key = [el.dataset.px, w, h, isNight()].join('|');
  if (el._px === key) return;
  el._px = key;
  el.style.backgroundImage = `url(${buttonArt(el.dataset.px, w, h, isNight())})`;
  el.style.backgroundSize = `${w * 3}px ${h * 3}px`;
}
const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(es => es.forEach(e => paint(e.target))) : null;
/** give an element a pixel button background (go, paper, sel, warn) */
export function px(el, kind = 'paper') {
  el.classList.add('px');
  el.dataset.px = kind;
  if (!painted.has(el)) { painted.add(el); if (observer) observer.observe(el); }
  else paint(el);
  return el;
}

function windowArt(night) {
  const c = makeCanvas(16, 16), g = c.getContext('2d');
  const fill = (x, y, w, h, n) => { g.fillStyle = hexOf(n); g.fillRect(x, y, w, h); };
  const paper = night ? 'ink.0' : 'paper.cream';
  fill(2, 0, 12, 16, 'ink.0'); fill(0, 2, 16, 12, 'ink.0'); fill(1, 1, 14, 14, 'ink.0');
  fill(2, 1, 12, 14, paper); fill(1, 2, 14, 12, paper);
  fill(3, 2, 10, 12, 'sand.trim'); fill(2, 3, 12, 10, 'sand.trim');
  fill(3, 3, 10, 10, paper);
  return c.toDataURL();
}

/** repaint frames and buttons after the light changes */
export function paintSkin() {
  document.documentElement.style.setProperty('--win', `url(${windowArt(isNight())})`);
  for (const el of painted) {
    if (!el.isConnected) { if (observer) observer.unobserve(el); painted.delete(el); continue; }
    paint(el);
  }
}
/** drop elements that have left the page (called when a sheet closes) */
export function prune() {
  for (const el of painted) if (!el.isConnected) { if (observer) observer.unobserve(el); painted.delete(el); }
}
export const marker = name => render('icons', name, 0);
