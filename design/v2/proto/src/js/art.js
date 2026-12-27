/* ---------- palette ---------- */
let PAL = null;
const RGB = {};

function initPalette() {
  PAL = DATA.palette;
  for (const r in PAL.ramps) for (const s in PAL.ramps[r]) {
    const hex = PAL.ramps[r][s];
    RGB[r + '.' + s] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  }
}
function rgbOf(name, mapping) {
  const n = (mapping && mapping[name]) || name;
  return RGB[PAL.roles[n] || n] || [255, 0, 255];
}
const hexOf = name => { const c = rgbOf(name); return `rgb(${c[0]},${c[1]},${c[2]})`; };

/* ---------- sprites (port of pix.render) ---------- */
const spriteCache = new Map();
const lutCache = new Map();

function lutFor(sheet, choice, ck) {
  const key = sheet.id + '|' + ck;
  let lut = lutCache.get(key);
  if (lut) return lut;
  const table = Object.assign({}, PAL.swaps, sheet.swaps || {});
  const m = {};
  for (const cat in (choice || {})) Object.assign(m, (table[cat] || {})[choice[cat]] || {});
  lut = {};
  for (const k in sheet.legend) lut[k] = rgbOf(sheet.legend[k], m);
  lutCache.set(key, lut);
  return lut;
}

function renderSprite(sheet, name, frame = 0, choice = null, flip = false) {
  const s = sheet.sprites[name];
  if (!s) return null;
  const f = ((frame % s.frames.length) + s.frames.length) % s.frames.length;
  const ck = choice ? Object.values(choice).join(',') : '';
  const key = `${sheet.id}|${name}|${f}|${ck}|${flip ? 1 : 0}`;
  let c = spriteCache.get(key);
  if (c) return c;
  c = makeCanvas(s.w, s.h);
  const g = c.getContext('2d');
  const img = g.createImageData(s.w, s.h);
  const lut = lutFor(sheet, choice, ck);
  const rows = s.frames[f];
  for (let y = 0; y < s.h; y++) {
    const row = rows[y];
    for (let x = 0; x < s.w; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      const col = lut[ch];
      const i = (y * s.w + (flip ? s.w - 1 - x : x)) * 4;
      img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  spriteCache.set(key, c);
  return c;
}

/* ---------- time of day tint (port of pix.tint) ---------- */
const tintCache = new WeakMap();
function tintCanvas(src, time, strength = 1, keep = null) {
  if (time === 'day' || time === 'winter' || !PAL.times[time]) return src;
  let per = tintCache.get(src);
  if (!per) tintCache.set(src, per = {});
  const key = time + strength + (keep ? keep.join() : '');
  if (per[key]) return per[key];
  const c = makeCanvas(src.width, src.height);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(src, 0, 0);
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data, T = PAL.times[time];
  const keepSet = new Set((keep || []).map(n => { const k = rgbOf(n); return (k[0] << 16) | (k[1] << 8) | k[2]; }));
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    if (keepSet.size && keepSet.has((d[i] << 16) | (d[i + 1] << 8) | d[i + 2])) continue;
    for (let j = 0; j < 3; j++) {
      const lit = d[i + j] * T.mul[j] / 255 + T.add[j];
      d[i + j] = d[i + j] + (lit - d[i + j]) * strength;
    }
  }
  g.putImageData(img, 0, 0);
  per[key] = c;
  return c;
}
function tintRGB(col, time, strength = 1) {
  if (time !== 'night' && time !== 'dusk') return col;
  const T = PAL.times[time];
  return col.map((v, j) => clamp(Math.round(v + (v * T.mul[j] / 255 + T.add[j] - v) * strength), 0, 255));
}

/* ---------- character composition (port of char/loader.py) ---------- */
const HERO_DEFAULT = {
  skin: 'honey', hair: 'cocoa', top: 'sky', pants: 'denim', hat: 'mustard', bag: 'leather', shoes: 'cocoa',
  face: 'round', hairStyle: 'short', topStyle: 'tee', bottomStyle: 'jeans', shoeStyle: 'sneaker',
  hatStyle: null, acc: [], bagStyle: null, mode: 'none'
};
const HERO_COLOURS = ['skin', 'hair', 'top', 'pants', 'hat', 'bag', 'shoes'];
const heroCache = new Map();

function composeHero(look, view = 'down', state = 'idle', frame = 0, blink = false) {
  const L = Object.assign({}, HERO_DEFAULT, look);
  const sheet = DATA.char, M = sheet.manifest;
  const flip = view === 'left';
  const v = flip ? 'right' : view;
  const anim = M.modes[L.mode || 'none'][state];
  const fr = frame % M.anims[anim].frames;
  const choice = {};
  for (const k of HERO_COLOURS) choice[k] = L[k];
  const key = JSON.stringify([L, view, state, fr, blink]);
  let out = heroCache.get(key);
  if (out) return out;
  const S = sheet.sprites;
  const body = S[`hero.${anim}.${v}`];
  const offsets = { head: body.head[fr % body.head.length], torso: body.torso[fr % body.torso.length] };
  let hatRule = null, covered = [];
  if (L.hatStyle) {
    const hat = M.catalog.hat.find(x => x.id === L.hatStyle);
    hatRule = hat.hair;
    covered = (hat.disables || {}).acc || [];
  }
  const legwear = (kind, id) => [`${kind}.${id}.${(M.fallback[kind] || {})[anim] || anim}.${v}`];
  const bags = slot => {
    if (!L.bagStyle) return [];
    const pose = L.mode === 'chair' ? 'chair' : state === 'sit' ? 'sit' : null;
    const posed = `${slot}.${L.bagStyle}.${pose}.${v}`;
    return [S[posed] ? posed : `${slot}.${L.bagStyle}.${v}`];
  };
  const names = {
    hero: [`hero.${anim}.${v}`], top: [`top.${L.topStyle}.${anim}.${v}`],
    bottom: legwear('bottom', L.bottomStyle), shoes: legwear('shoes', L.shoeStyle),
    face: [`face.${L.face}.${v}`],
    hair: hatRule === 'hide' || !L.hairStyle ? [] : [hatRule === 'under' ? `hair.${L.hairStyle}.under.${v}` : `hair.${L.hairStyle}.${v}`],
    acc: L.acc.filter(a => !covered.includes(a)).map(a => `acc.${a}.${v}`),
    hat: L.hatStyle ? [`hat.${L.hatStyle}.${v}`] : [],
    bag: bags('bag'), bagback: bags('bagback'),
    chair: L.mode === 'chair' ? [`chair.${anim}.${v}`] : [], chairback: L.mode === 'chair' ? [`chairback.${anim}.${v}`] : [],
    bike: [`bike.${anim}.${v}`], bikeback: [`bikeback.${anim}.${v}`],
    cane: L.mode === 'cane' ? [`cane.${anim}.${v}`] : [],
    wavearm: [`wavearm.${L.topStyle}.${anim}.${v}`]
  };
  const order = M.layers[v].slice();
  const after = M.bottomDrawsAfter[L.bottomStyle];
  if (after) {
    order.splice(order.indexOf('bottom'), 1);
    order.splice(order.indexOf(after) + 1, 0, 'bottom');
  }
  const c = makeCanvas(M.canvas[0], M.canvas[1]);
  const g = c.getContext('2d', { willReadFrequently: true });
  for (const slot of order) for (const name of (names[slot] || [])) {
    const s = S[name];
    if (!s) continue;
    const f = slot === 'face' ? (blink ? 1 : 0) : fr % s.frames.length;
    const layer = renderSprite(sheet, name, f, choice);
    const [dx, dy] = offsets[s.attach] || [0, 0];
    g.drawImage(layer, dx, dy);
  }
  out = c;
  if (flip) {
    out = makeCanvas(c.width, c.height);
    const o = out.getContext('2d');
    o.translate(c.width, 0); o.scale(-1, 1); o.drawImage(c, 0, 0);
  }
  if (heroCache.size > 600) heroCache.clear();
  heroCache.set(key, out);
  return out;
}

/* ---------- pets ---------- */
function petSprite(species, coat, anim, view, frame) {
  const sheet = DATA.pets;
  let flip = false, v = view;
  if (v === 'left') { v = 'right'; flip = true; }
  let name = `pet.${species}.${anim}.${v}`;
  if (!sheet.sprites[name]) name = `pet.${species}.${anim}.down`;
  const s = sheet.sprites[name];
  return { img: renderSprite(sheet, name, frame, { fur: coat }, flip), ax: flip ? s.w - s.anchor[0] : s.anchor[0], ay: s.anchor[1], fps: s.fps };
}
const COATS = ['ginger', 'cream', 'cocoa', 'slate', 'ink', 'honey'];

/* ---------- small pixel art drawn for the prototype ---------- */
function rowsArt(rows, colours) {
  const c = makeCanvas(Math.max(...rows.map(r => r.length)), rows.length);
  const g = c.getContext('2d');
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const n = colours[r[x]]; if (n) { g.fillStyle = hexOf(n); g.fillRect(x, y, 1, 1); } } });
  return c;
}
const LANTERN = ['....kkkk....', '...k....k...', '...k....k...', '..kkkkkkkk..', '..kssssssk..', '.kkkkkkkkkk.',
  '.kgwggggggk.', '.kgwgyyggGk.', '.kgggyyggGk.', '.kgggggggGk.', '.kkkkkkkkkk.', '..kssssssk..', '..kkkkkkkk..'];
const BAG = ['...............', '....kkkk.......', '...k....k......', '.kkkkkkkkkk....', '.kmmmmmmmmk....', '.kmmyymkkkk....',
  '.kbbyykggggk...', '.kbbbkgwwgggk..', '.kbbbkgwggggk..', '.kbbbkggggggk..', '.kbbbbkggggk...', '.kkkkkkkkkkkk..',
  '...........kkk.', '............kk.', '...............'];
const HOURGLASS = ['kkkkkkkkk', '.kwwwwwk.', '.kwyyywk.', '..kyyyk..', '...kyk...', '...kwk...', '..kwywk..', '.kwyyywk.', '.kyyyyyk.', 'kkkkkkkkk'];
const STAR = ['....k....', '...kyk...', '...kyk...', '.kkyyykk.', 'kyyyywyyk', '.kkyyykk.', '...kyk...', '...kyk...', '....k....'];
const PRINT_BOOT = ['.ii', '.ii', '...', '.ii'];
const PRINT_PAW = ['i.i', '...', '.i.', 'iii'];
const RING = ['...kkk...', '.kk...kk.', 'k.......k', 'k.......k', '.kk...kk.', '...kkk...'];
const RADIO = ['..kkkkk..', '.kwwwwwk.', 'kwwooowwk', 'kwooooowk', 'kwooooowk', 'kwooooowk', 'kwwooowwk', '.kwwwwwk.', '..kkkkk..'];

/* two pieces of the shared art are redrawn for the prototype: the cafe marker read as a cupcake, the bird as stray pixels */
const CAFE_SIGN = ['................', '..eeeeeeeeeeee..', '.eZZZZZZZZZZZZe.', '.eZZZwZZZwZZZZe.', '.eZZZZwZZZwZZZe.', '.eZZZwZZZwZZZZe.',
  '.eZZZZZZZZZZZZe.', '.eZwwwwwwwwZZZe.', '.eZwEEEEEEwwwZe.', '.eZwwwwwwwwZwZe.', '.eZwwwwwwwwwwZe.', '.eZwwwwwwwwZZZe.',
  '.eZZwwwwwwZZZZe.', '.eZwwwwwwwwwZZe.', '.eZZZZZZZZZZZZe.', '..eeeeeZZeeeee..', '......eZZe......', '.......ee.......',
  '................', '................'];
function redrawArt() {
  const cafe = DATA.icons.sprites['marker.cafe'];
  const steam = CAFE_SIGN.slice();
  steam[3] = '.eZZZZwZZZwZZZe.'; steam[4] = '.eZZZwZZZwZZZZe.'; steam[5] = '.eZZZZwZZZwZZZe.';
  cafe.frames = [CAFE_SIGN, steam]; cafe.fps = 2;
  const bird = DATA.props.sprites.bird;
  Object.assign(bird, { w: 9, h: 5, anchor: [4, 2], frames: [
    ['##.....##', '#q#...#q#', '.#qq#qq#.', '..##q##..', '....#....'],
    ['.........', '.##...##.', '#qqq#qqq#', '.##qqq##.', '...###...']] });
}

function ownArt(name) {
  const ink = { k: 'ink.0' };
  switch (name) {
    case 'lantern.off': return rowsArt(LANTERN, { k: 'ink.0', s: 'stone.hi', g: 'mist.mid', y: 'mist.hi', G: 'mist.lo', w: 'paper.white' });
    case 'lantern.on': return rowsArt(LANTERN, { k: 'ink.0', s: 'sand.trim', g: 'gold.mid', y: 'paper.white', G: 'orange.mid', w: 'gold.hi' });
    case 'lantern.dim': return rowsArt(LANTERN, { k: 'ink.0', s: 'stone.hi', g: 'gold.lo', y: 'gold.mid', G: 'orange.lo', w: 'gold.mid' });
    case 'bag': return rowsArt(BAG, { k: 'ink.0', m: 'orange.mid', b: 'orange.lo', y: 'gold.mid', w: 'paper.white', g: 'water.shine' });
    case 'hourglass': return rowsArt(HOURGLASS, { k: 'ink.0', w: 'water.sky', y: 'gold.mid' });
    case 'star': return rowsArt(STAR, { k: 'ink.0', y: 'gold.mid', w: 'paper.white' });
    case 'print.boot': return rowsArt(PRINT_BOOT, { i: 'ink.1' });
    case 'print.paw': return rowsArt(PRINT_PAW, { i: 'ink.1' });
    case 'ring': return rowsArt(RING, ink);
    case 'radio.off': return rowsArt(RADIO, { k: 'ink.0', w: 'paper.white', o: 'paper.white' });
    case 'radio.on': return rowsArt(RADIO, { k: 'ink.0', w: 'paper.white', o: 'mint.lo' });
    case 'day.boot': return outline(rowsArt(PRINT_BOOT, { i: 'paper.cream' }), 'ink.0');
    case 'day.paw': return outline(rowsArt(PRINT_PAW, { i: 'paper.cream' }), 'ink.0');
    default: return null;
  }
}
const halo = src => outline(src, 'paper.cream');   // light outline so ink art reads on the night skin
function outline(src, colour) {
  const w = src.width + 2, hh = src.height + 2;
  const c = makeCanvas(w, hh), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(src, 1, 1);
  const img = g.getImageData(0, 0, w, hh), d = img.data;
  const on = new Uint8Array(w * hh);
  for (let i = 0; i < w * hh; i++) on[i] = d[i * 4 + 3] ? 1 : 0;
  const col = rgbOf(colour);
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (on[i]) continue;
    if ((x > 0 && on[i - 1]) || (x < w - 1 && on[i + 1]) || (y > 0 && on[i - w]) || (y < hh - 1 && on[i + w])) {
      d[i * 4] = col[0]; d[i * 4 + 1] = col[1]; d[i * 4 + 2] = col[2]; d[i * 4 + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}
const urlCache = new Map();
/** <img> of an icon at a whole number of screen pixels per art pixel */
function icoEl(name, scale = 2, night = false) {
  const key = name + (night ? 'n' : '');
  let e = urlCache.get(key);
  if (!e) {
    let c = ownArt(name) || renderSprite(DATA.icons, name, 0);
    if (night) c = halo(c);
    urlCache.set(key, e = { url: c.toDataURL(), w: c.width, h: c.height });
  }
  return h('img', { class: 'ico', src: e.url, width: e.w * scale, height: e.h * scale, alt: '', draggable: 'false' });
}
function canvasEl(src, scale) {
  const c = makeCanvas(src.width, src.height);
  c.getContext('2d').drawImage(src, 0, 0);
  c.className = 'pix';
  c.style.width = src.width * scale + 'px';
  c.style.height = src.height * scale + 'px';
  c.setAttribute('aria-hidden', 'true');
  return c;
}

/* ---------- pixel chrome: pills (style C) and square frames (style A), port of mock.py capsule() ---------- */
function capsule(w, hh, face, glint, bevel, rim) {
  const c = makeCanvas(w, hh), g = c.getContext('2d');
  const img = g.createImageData(w, hh), d = img.data;
  const r = hh > 23 ? 6 : hh / 2;                // tall tiles keep soft corners instead of turning into eggs
  const M = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= hh) return false;
    const px = x + .5, py = y + .5, qx = clamp(px, r, w - r), qy = clamp(py, r, hh - r);
    return (px - qx) ** 2 + (py - qy) ** 2 <= r * r;
  };
  const I = (x, y) => M(x, y) && M(x, y - 1) && M(x, y + 1) && M(x - 1, y) && M(x + 1, y);
  const put = (x, y, n) => { const i = (y * w + x) * 4, k = rgbOf(n); d[i] = k[0]; d[i + 1] = k[1]; d[i + 2] = k[2]; d[i + 3] = 255; };
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    if (!M(x, y)) continue;
    if (!I(x, y)) { put(x, y, 'ink.0'); continue; }
    let col = face;
    if (!(I(x, y + 1) && I(x, y + 2)) && y + .5 > hh * .5) col = bevel;
    if (!(I(x, y - 1) && I(x - 1, y - 1)) && y + .5 < hh * .45 && x + .5 < w - r * .7) col = glint;
    if (rim && !(I(x, y - 1) && I(x, y + 1) && I(x - 1, y) && I(x + 1, y))) col = rim;
    put(x, y, col);
  }
  g.putImageData(img, 0, 0);
  return c;
}
function squareFrame(w, hh, face, glint, bevel, rim, inner) {
  const c = makeCanvas(w, hh), g = c.getContext('2d');
  const fill = (x, y, ww, hhh, n) => { g.fillStyle = hexOf(n); g.fillRect(x, y, ww, hhh); };
  fill(1, 0, w - 2, hh, 'ink.0'); fill(0, 1, w, hh - 2, 'ink.0');
  fill(1, 1, w - 2, hh - 2, face);
  if (inner && w > 8 && hh > 8) { fill(2, 2, w - 4, hh - 4, inner); fill(3, 3, w - 6, hh - 6, face); }
  else fill(2, 1, w - 4, 1, glint);
  fill(1, hh - 3, w - 2, 2, bevel);
  if (rim) { fill(1, 1, w - 2, 1, rim); fill(1, hh - 2, w - 2, 1, rim); fill(1, 1, 1, hh - 2, rim); fill(w - 2, 1, 1, hh - 2, rim); }
  return c;
}
let BUTTON_STYLE = 'C';
const artCache = new Map();
function buttonArt(kind, wu, hu, night) {
  const key = [BUTTON_STYLE, kind, wu, hu, night].join('|');
  let u = artCache.get(key);
  if (u) return u;
  const K = {
    go: ['mint.mid', 'leaf.hi', 'mint.lo'],
    paper: night ? ['ink.0', 'ink.1', 'ink.1', 'sand.trim'] : ['paper.cream', 'paper.white', 'sand.trim'],
    sel: ['gold.hi', 'paper.white', 'gold.lo'],
    warn: ['rose.lo', 'rose.mid', 'earth.7'],                  // brick red with white words
    hold: ['gold.mid', 'gold.hi', 'gold.lo'],
    holdwarn: ['ink.1', 'stone.mid', 'ink.0']
  }[kind] || ['paper.cream', 'paper.white', 'sand.trim'];
  const c = BUTTON_STYLE === 'A'
    ? squareFrame(wu, hu, K[0], K[1], K[2], null, kind === 'paper' ? 'sand.trim' : null)
    : capsule(wu, hu, K[0], K[1], K[2], K[3]);
  artCache.set(key, u = c.toDataURL());
  return u;
}
const painted = new Set();
function paintOne(el) {
  const wu = Math.floor(el.offsetWidth / 3), hu = Math.floor(el.offsetHeight / 3);
  if (wu < 4 || hu < 4) return;
  const night = $('#phone').classList.contains('night');
  const key = [BUTTON_STYLE, el.dataset.px, wu, hu, night].join('|');
  if (el._pxKey === key) return;
  el._pxKey = key;
  el.style.backgroundImage = `url(${buttonArt(el.dataset.px, wu, hu, night)})`;
  el.style.backgroundSize = `${wu * 3}px ${hu * 3}px`;
  const fill = el.querySelector(':scope > .holdfill');          // the hold fill has the button's own shape, so it never spills
  if (fill) {
    fill.style.backgroundImage = `url(${buttonArt(el.dataset.px === 'warn' ? 'holdwarn' : 'hold', wu, hu, night)})`;
    fill.style.backgroundSize = `${wu * 3}px ${hu * 3}px`;
  }
}
const pxObserver = new ResizeObserver(es => es.forEach(e => paintOne(e.target)));
/** give an element a pixel button background of the given kind (go, paper, sel, warn) */
function px(el, kind = 'paper') {
  el.classList.add('px');
  el.dataset.px = kind;
  if (!painted.has(el)) { painted.add(el); pxObserver.observe(el); }
  else paintOne(el);
  return el;
}
function repaintChrome() {
  for (const el of painted) {
    if (!el.isConnected) { pxObserver.unobserve(el); painted.delete(el); continue; }
    paintOne(el);
  }
}
/** the square pixel window frame of cards and drawers, as a nine-slice */
function windowArt(night) {
  const c = makeCanvas(16, 16), g = c.getContext('2d');
  const fill = (x, y, w, hh, n) => { g.fillStyle = hexOf(n); g.fillRect(x, y, w, hh); };
  const paper = night ? 'ink.0' : 'paper.cream';
  fill(2, 0, 12, 16, 'ink.0'); fill(0, 2, 16, 12, 'ink.0'); fill(1, 1, 14, 14, 'ink.0');
  fill(2, 1, 12, 14, paper); fill(1, 2, 14, 12, paper);
  fill(3, 2, 10, 12, 'sand.trim'); fill(2, 3, 12, 10, 'sand.trim');
  fill(3, 3, 10, 10, paper);
  return c.toDataURL();
}
