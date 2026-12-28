/* The map engine: a camera over the whole world, pixel-art tiles painted in a worker, soft cloud fog over what
   has not been explored, and the explorer, pet, markers and names on top.

   createMap(container, {lat, lon, zoom, lang}) -> {
     setView({lat,lon,zoom}, {animate}), getView(), setFollow(bool), setExplored(store), redrawFog(),
     setPlayer({lat,lon,moving,frames,pet}), setMarkers([{id,lat,lon,kind,name}]), on(event, fn),
     foodSpots(), placeName(), quiet(), setLight('day'|'dusk'|'night'), setSeason(name),
     snapshot({width,height,view,hide}), destroy() }

   Zoom is Web Mercator zoom for 256 CSS px tiles. Events: 'marker'(id), 'longpress'({lat,lon}),
   'tap'({lat,lon}), 'move'(view), 'follow'(bool), 'arrive'() when a flight lands,
       'land'() when the explorer's first fall touches down.
   puff(lat, lon) throws off little clouds; dropDue() says the explorer has yet to fall. */
import { TILE, CELL_Z, clamp, lerp, mod, h32, lonToX, latToY, xToLon, yToLat, metresPerWorld } from './geo.js';
import { cssOf, buildLut, buildVeil, ci } from './palette.js';
import { compileSprite } from './canvas.js';
import { ICONS, WORLD } from './sprites.js';
import { createFog, veilStrength } from './fog.js';
import { LOOKS, BIG, cloudCanvas } from './clouds.js';
import { loadFonts, createTextPainter, placeLabels, createGazetteer, ranking } from './labels.js';
import { attachGestures } from './gestures.js';

const MAX_ZOOM = 18.5, MAX_LEVEL = 18, KEEP_TILES = 96;
const MARKER_RANK = { story: 0, place: 0, campfire: 1, pin: 2, food: 3 };
const DOT_BELOW = 9;                     // farther out than a town, the explorer is a small "you are here" dot
const STRETCH = 4;                       // a missing tile borrows at most this many levels up: beyond, it looks broken
const now = () => performance.now();
const ease = t => 1 - (1 - t) ** 3;
const smooth = t => t * t * (3 - 2 * t);

export function createMap(container, { lat = 20, lon = 0, zoom = 2, lang = 'en' } = {}) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const KMIN = Math.max(2, Math.round(1.3 * dpr));         // fewest device pixels an art pixel gets at rest
  const calm = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const abort = new AbortController();
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;display:block;touch-action:none;'
    + '-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent';
  if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
  container.prepend(canvas);
  const ctx = canvas.getContext('2d', { alpha: false });
  /* ground, water and cloud are put together one canvas pixel to one art pixel, then enlarged onto the screen
     once: a fraction of the work of blending each layer at the screen's size */
  const scene = document.createElement('canvas');
  const sctx = scene.getContext('2d', { alpha: false });

  let cssW = 0, cssH = 0, W = 0, H = 0;
  const cam = { x: lonToX(lon), y: latToY(lat), z: zoom };
  let follow = false, tween = null, fling = null, gesture = false, dragged = 0;
  let light = 'day', season = 'summer', stamp = 'day|summer';
  let store = null, markers = [], hits = [], dead = false;
  let dirty = true, changedAt = now(), lastDraw = 0, rested = false, lastMoveEmit = 0, frame = 0;
  const events = new Map();
  const fog = createFog();
  const painter = createTextPainter(dpr);
  const gazetteer = createGazetteer();
  let names = [], namesZoom = 0, namesDue = 0;
  let puffs = [], puffedAt = -1e9;          // little clouds thrown off as new ground clears
  /* arriving somewhere new there is nothing to show until its tiles are painted: cloud covers the screen, then parts */
  const cloak = { on: true, since: now(), at: now(), amount: 1 };
  const player = { born: 0, due: false, landing: false, on: false, x: 0, y: 0, from: null, to: null, t0: 0, dur: 0, moving: false, frames: null, pet: null, at: 0, dir: [-1, 0.2], petAt: null };

  const emit = (name, arg) => { for (const fn of events.get(name) || []) { try { fn(arg); } catch (e) { console.error(e); } } };
  const setFollowing = v => { if (follow !== v) { follow = v; emit('follow', v); } };
  const poke = () => { dirty = true; };
  const moved = () => { dirty = true; changedAt = now(); rested = false; };

  /* ---------- camera ---------- */
  /* the widest view still fills the screen, top to bottom: never a small map afloat in empty sea */
  const minZoom = () => Math.max(0.5, Math.log2(Math.max(cssW, cssH, 320) / TILE));
  const levelFor = z => clamp(Math.floor(z - Math.log2(KMIN / dpr) + 1e-4), 0, MAX_LEVEL);
  /** the zoom nearest z at which every art pixel is a whole number of screen pixels */
  function crisp(z) {
    z = clamp(z, minZoom(), MAX_ZOOM);
    if (z < minZoom() + 0.2) return minZoom();             // the whole world matters more here than whole pixels
    let L = levelFor(z), k = Math.round(2 ** (z - L) * dpr);
    if (k >= KMIN * 2 && L < MAX_LEVEL) { L++; k = KMIN; }
    return clamp(L + Math.log2(Math.max(k, KMIN) / dpr), Math.log2(KMIN / dpr), MAX_ZOOM);
  }
  function limit(c) {
    c.z = clamp(c.z, minZoom(), MAX_ZOOM);
    c.x = mod(c.x, 1);
    /* half the screen, in worlds: no looking past the poles, and a world smaller than the screen stays wholly on it */
    const half = cssH / 2 / (TILE * 2 ** c.z);
    c.y = clamp(c.y, Math.min(half, 1 - half), Math.max(half, 1 - half));
    return c;
  }
  const nearX = (x, ref) => ref + mod(x - ref + 0.5, 1) - 0.5;
  function frameOf(c, w, h, ratio) {
    const wpd = TILE * 2 ** c.z * ratio;                   // device pixels round the world
    return { c, wpd, W: w, H: h, ox: Math.round(w / 2 - c.x * wpd), oy: Math.round(h / 2 - c.y * wpd), z: c.z, dpr: ratio,
      sx(x) { return this.ox + nearX(x, c.x) * this.wpd; }, sy(y) { return this.oy + y * this.wpd; },
      wx(px) { return (px - this.ox) / this.wpd; }, wy(py) { return (py - this.oy) / this.wpd; } };
  }
  const screen = () => frameOf(cam, W, H, dpr);
  const worldAt = (x, y) => { const v = screen(); return { x: v.wx(x * dpr), y: v.wy(y * dpr) }; };
  const lonLat = p => ({ lat: yToLat(clamp(p.y, 0, 1)), lon: xToLon(p.x) });
  const getView = () => ({ lat: yToLat(cam.y), lon: xToLon(cam.x), zoom: cam.z });

  /** zoom so that the world point stays under the screen point (css px) */
  function hold(z, point, px, py) {
    cam.z = clamp(z, minZoom(), MAX_ZOOM);
    const wpx = TILE * 2 ** cam.z;
    cam.x = point.x - (px - cssW / 2) / wpx;
    cam.y = point.y - (py - cssH / 2) / wpx;
    limit(cam); moved();
  }
  function zoomAbout(z, px, py, dur = 220) {
    if (follow && player.on) { px = cssW / 2; py = cssH / 2; }
    const point = worldAt(px, py);
    fling = null;
    if (calm.matches || !dur) { tween = null; hold(z, point, px, py); return; }
    tween = { kind: 'zoom', z0: cam.z, z1: z, point, px, py, t0: now(), dur };
  }
  function flyTo(to, animate) {
    fling = null;
    const dx = nearX(to.x, cam.x) - cam.x, dy = to.y - cam.y;
    const dist = Math.hypot(dx, dy);
    const screens = (dist * TILE * 2 ** Math.min(cam.z, to.z)) / Math.max(cssW, 1);
    if (!animate || calm.matches || !cssW) { tween = null; cam.x = to.x; cam.y = to.y; cam.z = to.z; limit(cam); moved(); queueMicrotask(() => { if (!dead) emit('arrive'); }); return; }
    /* a long way: rise far enough to see both ends on the way */
    const fit = Math.log2(cssW / TILE / Math.max(dist, 1e-9));
    const dip = screens > 1.5 ? Math.max(0, Math.min(cam.z, to.z) - Math.max(fit, minZoom())) : 0;
    const dur = clamp(320 + dip * 130 + Math.abs(to.z - cam.z) * 70, 300, 1800);
    if ((screens > 1.5 || Math.abs(to.z - cam.z) > 3) && !cloak.on) { cloak.on = true; cloak.since = now(); }
    tween = { kind: 'fly', x0: cam.x, y0: cam.y, z0: cam.z, x1: cam.x + dx, y1: to.y, z1: to.z, dip, t0: now(), dur };
    moved();
  }
  function step(t) {
    if (tween) {
      const q = clamp((t - tween.t0) / tween.dur, 0, 1);
      if (tween.kind === 'zoom') hold(lerp(tween.z0, tween.z1, ease(q)), tween.point, tween.px, tween.py);
      else {
        const e = smooth(q);
        cam.z = lerp(tween.z0, tween.z1, e) - tween.dip * Math.sin(Math.PI * e);
        /* move in proportion to how much of the world is on screen, so the ground does not race past */
        let along = e;
        const dz = tween.z1 - tween.z0;
        if (tween.dip === 0 && Math.abs(dz) > 0.01) along = (1 - 2 ** (-dz * e)) / (1 - 2 ** -dz);
        else if (tween.dip > 0) along = smooth(clamp((e - 0.18) / 0.64, 0, 1));
        cam.x = lerp(tween.x0, tween.x1, along);
        cam.y = lerp(tween.y0, tween.y1, along);
        limit(cam); moved();
      }
      if (q >= 1) { const flew = tween.kind === 'fly'; tween = null; if (flew) emit('arrive'); }
    }
    if (fling) {
      const dt = clamp(t - fling.at, 0, 48); fling.at = t;
      pan(fling.vx * dt, fling.vy * dt);
      const slow = Math.pow(0.9945, dt);
      fling.vx *= slow; fling.vy *= slow;
      if (Math.hypot(fling.vx, fling.vy) < 0.02) fling = null;
    }
    if (player.on && player.to) {
      const q = player.dur ? clamp((t - player.t0) / player.dur, 0, 1) : 1;
      player.x = mod(lerp(player.from.x, player.to.x, q), 1);
      player.y = lerp(player.from.y, player.to.y, q);
      if (q < 1) dirty = true; else player.to = null;
    }
    if (follow && player.on && !gesture && !tween && (Math.abs(nearX(player.x, cam.x) - cam.x) > 1e-10 || Math.abs(player.y - cam.y) > 1e-10)) {
      cam.x = player.x; cam.y = player.y; limit(cam); moved();
    }
  }
  function pan(dx, dy) {
    const wpx = TILE * 2 ** cam.z;
    cam.x -= dx / wpx; cam.y -= dy / wpx;
    limit(cam); moved();
  }

  /* ---------- tiles ---------- */
  const tiles = new Map(), failed = new Map(), snaps = [];
  let worker = null, asked = '', askedAt = 0, askedPlaces = null;

  function receive(msg) {
    if (dead) return;
    if (msg.type === 'tile') {
      const c = document.createElement('canvas');
      c.width = c.height = TILE;
      const g = c.getContext('2d');
      g.putImageData(new ImageData(new Uint8ClampedArray(msg.pixels), TILE, TILE), 0, 0);
      tiles.set(msg.key, { canvas: c, veil: new Uint32Array(msg.veil), stamp: msg.stamp, labels: msg.labels, pois: msg.pois, sparks: msg.sparks, built: msg.built || 0, L: msg.L, x: msg.x, y: msg.y, used: frame });
      failed.delete(msg.key);
      gazetteer.add(msg.labels);
      trimTiles();
      if (!namesDue) namesDue = now() + 120;
      dirty = true;
      checkSnaps();
    } else if (msg.type === 'fail') {
      const n = (failed.get(msg.key)?.n || 0) + 1;
      failed.set(msg.key, { n, until: now() + Math.min(30000, 1500 * n * n) });
      asked = '';
    } else if (msg.type === 'places') {
      gazetteer.add(msg.labels);
      emit('move', getView());
    }
  }

  /** let go of the tiles unused for longest; never the whole-world one or those a picture is waiting for */
  function trimTiles() {
    if (tiles.size <= KEEP_TILES) return;
    const pinned = new Set(snaps.flatMap(s => s.tiles.map(q => q.key)));
    const old = [...tiles].filter(([k, t]) => t.L > 0 && t.used < frame - 2 && !pinned.has(k)).sort((a, b) => a[1].used - b[1].used);
    for (const [k] of old.slice(0, tiles.size - KEEP_TILES)) tiles.delete(k);
  }

  function startWorker() {
    const fallBack = () => {
      if (dead || (worker && worker.local)) return;
      if (worker) worker.terminate();
      worker = { local: true, postMessage() {}, terminate() {} };
      import('./tiler.js').then(({ createTiler }) => {
        if (dead) return;
        const tiler = createTiler(receive);
        worker = { local: true, postMessage: m => tiler.handle(m), terminate: () => tiler.handle({ type: 'stop' }) };
        worker.postMessage({ type: 'init', lang });
        asked = ''; dirty = true;
      }).catch(e => console.error('map tiles cannot be drawn', e));
    };
    try {
      const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      const giveUp = setTimeout(fallBack, 5000);
      let good = false, bad = 0;
      w.onmessage = e => {
        if (e.data.type === 'ready') { clearTimeout(giveUp); return; }
        if (e.data.type === 'tile') good = true;
        /* a worker that starts but can never fetch (a custom URL scheme might do that) is no use either */
        else if (e.data.type === 'fail' && !good && ++bad === 8 && navigator.onLine !== false) { fallBack(); return; }
        receive(e.data);
      };
      w.onerror = e => { clearTimeout(giveUp); console.warn('map worker failed', e.message || ''); fallBack(); };
      worker = w;
      w.postMessage({ type: 'init', lang });
    } catch (e) { fallBack(); }
  }

  /** the tiles of one view, nearest the middle first */
  function covering(v) {
    const L = levelFor(v.z), n = 2 ** L, size = (v.wpd / n);
    const list = [];
    const x0 = Math.floor(-v.ox / size), x1 = Math.floor((v.W - 1 - v.ox) / size);
    const y0 = Math.max(0, Math.floor(-v.oy / size)), y1 = Math.min(n - 1, Math.floor((v.H - 1 - v.oy) / size));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      list.push({ key: `${L}/${mod(x, n)}/${y}`, L, x: mod(x, n), y, ux: x, d: Math.hypot((x + 0.5) * size + v.ox - v.W / 2, (y + 0.5) * size + v.oy - v.H / 2) });
    }
    list.sort((a, b) => a.d - b.d);
    return { L, n, size, list };
  }

  function request(cover, t) {
    const want = [], seen = new Set();
    const add = q => {
      if (seen.has(q.key)) return;
      seen.add(q.key);
      const have = tiles.get(q.key);
      if (have) have.used = frame;                              // wanted, so not to be dropped
      if (have && have.stamp === stamp) return;
      const f = failed.get(q.key);
      if (f && f.until > t) return;
      want.push({ key: q.key, L: q.L, x: q.x, y: q.y });
    };
    for (const s of snaps) s.tiles.forEach(add);
    /* on a long flight, ask for where it ends first: the arrival is then sharp */
    if (tween && tween.kind === 'fly') covering(frameOf({ x: mod(tween.x1, 1), y: tween.y1, z: tween.z1 }, W, H, dpr)).list.forEach(add);
    const up = (q, d) => ({ key: `${q.L - d}/${q.x >> d}/${q.y >> d}`, L: q.L - d, x: q.x >> d, y: q.y >> d });
    cover.list.forEach(add);
    /* something to show while zooming out: a few coarser tiles round the middle, then the whole world */
    for (const d of [2, 5]) if (cover.L > d) cover.list.forEach(q => add(up(q, d)));
    if (cover.L > 0) add({ key: '0/0/0', L: 0, x: 0, y: 0 });
    const sig = stamp + want.map(q => q.key).join();
    if (sig === asked || (t - askedAt < 90 && gesture)) return;
    asked = sig; askedAt = t;
    worker.postMessage({ type: 'want', tiles: want, light, season, stamp });
  }

  function drawTiles(g, v, cover) {
    const { L, n, size } = cover;
    for (const q of cover.list) {
      const dx = v.ox + Math.round(q.ux * size), dy = v.oy + Math.round(q.y * size);
      const dw = v.ox + Math.round((q.ux + 1) * size) - dx, dh = v.oy + Math.round((q.y + 1) * size) - dy;
      const have = tiles.get(q.key);
      if (have) { have.used = frame; g.drawImage(have.canvas, dx, dy, dw, dh); continue; }
      /* not painted yet: plain paper, or a slightly coarser one stretched softly, then any finer ones on top */
      g.fillStyle = cssOf('sand.hi');
      g.fillRect(dx, dy, dw, dh);
      for (let d = 1; d <= Math.min(L, STRETCH); d++) {
        const up = tiles.get(`${L - d}/${q.x >> d}/${q.y >> d}`);
        if (!up) continue;
        up.used = frame;
        const part = TILE / 2 ** d;
        g.imageSmoothingEnabled = d > 1;
        g.drawImage(up.canvas, (q.x - ((q.x >> d) << d)) * part, (q.y - ((q.y >> d) << d)) * part, part, part, dx, dy, dw, dh);
        g.imageSmoothingEnabled = false;
        break;
      }
      if (L < MAX_LEVEL) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
        const child = tiles.get(`${L + 1}/${mod(q.x * 2 + a, n * 2)}/${q.y * 2 + b}`);
        if (child) { child.used = frame; g.drawImage(child.canvas, dx + Math.floor((a * dw) / 2), dy + Math.floor((b * dh) / 2), Math.ceil(dw / 2), Math.ceil(dh / 2)); }
      }
    }
  }

  /** the veiled pixels under one chunk of fog (a quarter of a tile), from a coarser tile if need be */
  function veilSource(L, cx, cy) {
    for (let d = 0; d <= Math.min(L, STRETCH); d++) {
      const t = tiles.get(`${L - d}/${cx >> (d + 1)}/${cy >> (d + 1)}`);
      if (t && t.veil) { t.used = frame; return { px: t.veil, d }; }
    }
    return null;
  }

  /* ---------- sprites on the screen ---------- */
  const art = new Map();
  let lut = buildLut();
  function sprite(key, spec, i = 0) {
    const id = key + '|' + i;
    let c = art.get(id);
    if (c) return c;
    const s = compileSprite(spec.frames[i], spec.legend, spec.anchor);
    c = document.createElement('canvas');
    c.width = s.w; c.height = s.h;
    const g = c.getContext('2d'), img = g.createImageData(s.w, s.h), px = new Uint32Array(img.data.buffer);
    for (let j = 0; j < px.length; j++) if (s.px[j] !== 255) px[j] = lut[0][s.px[j]];
    g.putImageData(img, 0, 0);
    art.set(id, c);
    return c;
  }
  const blit = (g, c, x, y, ax, ay, k) => g.drawImage(c, Math.round(x - ax * k), Math.round(y - ay * k), c.width * k, c.height * k);
  function disc(g, cx, cy, rx, ry, k, colour, alpha) {
    g.globalAlpha = alpha; g.fillStyle = colour;
    for (let y = -ry; y <= ry; y++) {
      const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y / (ry + 0.4)) ** 2)));
      g.fillRect(Math.round(cx - half * k), Math.round(cy + y * k - k / 2), (half * 2 + 1) * k, k);
    }
    g.globalAlpha = 1;
  }

  /** glints on open water and a boat here and there */
  function drawWaterLife(g, v, cover, t) {
    const a = v.wpd / (TILE * 2 ** cover.L);
    const s = calm.matches ? 0 : t / 1000, unit = Math.round(a);
    const foam = cssOf(light === 'night' ? 'blue.hi' : 'water.foam'), shine = cssOf(light === 'night' ? 'blue.mid' : 'water.shine');
    for (const q of cover.list) {
      const tile = tiles.get(q.key);
      if (!tile || !tile.sparks.length) continue;
      const dx = v.ox + q.ux * cover.size, dy = v.oy + q.y * cover.size, list = tile.sparks;
      let boat = -1;
      for (let i = 0; i < list.length; i += 3) {
        const h = h32(list[i] + q.x * TILE, list[i + 1] + q.y * TILE, 11);
        if (list[i + 2] && boat < 0 && h % 5 === 0) boat = i;
        const x = Math.round(dx + list[i] * a), y = Math.round(dy + list[i + 1] * a);
        if (x < -40 || y < -40 || x > v.W + 40 || y > v.H + 40) continue;
        const phase = (s * 1.4 + (h % 70) / 10) % 7;
        if (phase < 0.7) { g.fillStyle = foam; g.fillRect(x, y, unit, unit); }
        else if (phase < 1.6) { g.fillStyle = shine; g.fillRect(x - unit, y, unit * 3, unit); g.fillStyle = foam; g.fillRect(x, y - unit, unit, unit); }
      }
      if (boat >= 0 && (cover.L <= 2 || h32(q.x, q.y, 19) % 3 === 0)) {
        const small = cover.L <= 9;
        const name = small ? 'sail' : h32(q.x, q.y, 23) % 2 ? 'boat.sail' : 'boat.ferry.sky';
        const spec = small ? SAIL : WORLD[name];
        const drift = Math.sin(s / 9 + q.x) * (small ? 5 : 11), bob = Math.floor(s * 1.5) % 2;
        const x = dx + (list[boat] + Math.round(drift)) * a, y = dy + (list[boat + 1] + bob) * a;
        blit(g, sprite(name, spec, small ? 0 : Math.floor(s * 2) % spec.frames.length), x, y, spec.anchor[0], spec.anchor[1], a);
      }
    }
  }

  function drawPlayer(g, v, t) {
    if (!player.on || !player.frames) return null;
    const x = Math.round(v.sx(player.x)), y = Math.round(v.sy(player.y));
    const k = Math.max(1, Math.round((v.z < 10 ? 1.3 : 1.7) * dpr));
    if (x < -80 * dpr || y < -80 * dpr || x > v.W + 80 * dpr || y > v.H + 80 * dpr) return null;
    if (v.z < DOT_BELOW) {
      const d = Math.round(2 * dpr);
      disc(g, x, y, 4, 4, d, cssOf('ink.0'), 1);
      disc(g, x, y, 3, 3, d, cssOf('paper.white'), 1);
      disc(g, x, y, 2, 2, d, cssOf('water.mid'), 1);
      return [x - 5 * d, y - 5 * d, x + 5 * d, y + 5 * d];
    }
    /* the first fall waits for the flight to end and the clouds to part, so it is seen, and seen once */
    if (player.due) {
      if ((tween && tween.kind === 'fly') || cloak.amount > 0.6) return null;
      player.due = false; player.landing = true; player.born = t;
    }
    const s = calm.matches ? 0 : t / 1000;
    const pick = (set, moving) => {
      const list = (set && (moving ? set.walk : set.idle)) || [];
      return list.length ? list[Math.floor(s * (moving ? 8 : 1.6)) % list.length] : null;
    };
    disc(g, x, y, 8, 2, k, cssOf('ink.1'), 0.55);
    blit(g, sprite('ring', ICONS.ring, calm.matches ? 0 : Math.floor(s * 6) % ICONS.ring.frames.length), x, y - k, 15, 6, k);
    const pet = v.z >= 8 ? pick(player.pet, player.moving) : null;
    let petBox = null;
    if (pet) {
      /* the pet trails a step behind, never right under your boots */
      const [ux, uy] = player.dir;
      const side = Math.abs(ux) > 0.4 ? -Math.sign(ux) * 17 : -14;
      const target = [side, clamp(-uy * 13, -9, 10) + 1];
      if (!player.petAt) player.petAt = target.slice();
      player.petAt[0] += (target[0] - player.petAt[0]) * 0.25;
      player.petAt[1] += (target[1] - player.petAt[1]) * 0.25;
      if (Math.abs(target[0] - player.petAt[0]) + Math.abs(target[1] - player.petAt[1]) > 0.6) dirty = true;
      const px = x + Math.round(player.petAt[0]) * k, py = y + Math.round(player.petAt[1]) * k;
      const front = player.petAt[1] >= 0;
      const draw = () => { disc(g, px, py, 5, 1, k, cssOf('ink.1'), 0.5); g.drawImage(pet, px - Math.round(pet.width / 2) * k, py - (pet.height - 2) * k, pet.width * k, pet.height * k); };
      petBox = { front, draw };
    }
    if (petBox && !petBox.front) petBox.draw();
    const hero = pick(player.frames, player.moving);
    if (hero) {
      let lift = 0, squash = 0;
      const q = player.born ? (t - player.born) / 380 : 1;
      if (player.landing && q >= 0.65) { player.landing = false; queueMicrotask(() => { if (!dead) emit('land'); }); }
      if (q < 1) {
        dirty = true;
        if (q < 0.65) lift = Math.round((1 - (q / 0.65) ** 2) * 28) * k;
        else squash = Math.sin((q - 0.65) / 0.35 * Math.PI) * 0.16;
      }
      const hw = Math.round(hero.width * (1 + squash)), hh = Math.round(hero.height * (1 - squash));
      g.drawImage(hero, x - Math.round(hw / 2) * k, y - (hh - 2) * k - lift, hw * k, hh * k);
    }
    if (petBox && petBox.front) petBox.draw();
    return [x - 14 * k, y - 30 * k, x + 12 * k, y + 6 * k];
  }

  /** which markers show, in what size, without piling up */
  function layoutMarkers(v) {
    const shown = [];
    const far = v.z < DOT_BELOW && player.on;                  // the "you are here" dot keeps its own space
    const list = markers
      .filter(m => (m.kind === 'food' ? v.z >= 14.5 : m.kind === 'story' || m.kind === 'place' ? true : v.z >= 7))
      .sort((a, b) => MARKER_RANK[a.kind] - MARKER_RANK[b.kind]);
    const placed = far ? [[v.sx(player.x), v.sy(player.y)]] : [];
    for (const m of list) {
      const x = v.sx(m.x), y = v.sy(m.y);
      if (x < -30 * dpr || y < -20 * dpr || x > v.W + 30 * dpr || y > v.H + 60 * dpr) continue;
      const k = Math.max(1, Math.round((v.z < 10 ? 1.34 : m.kind === 'campfire' ? 1.7 : 2) * dpr));
      const room = (m.kind === 'place' && v.z < 5 ? 46 : v.z < 10 ? 20 : m.kind === 'food' ? 30 : 24) * dpr;
      if (placed.some(p => Math.abs(p[0] - x) < room && Math.abs(p[1] - y) < room)) continue;
      placed.push([x, y]);
      shown.push({ m, x: Math.round(x), y: Math.round(y), k });
      if (shown.length >= (v.z < 3 ? 7 : 80)) break;
    }
    return shown;
  }
  function drawMarkers(g, v, shown, t) {
    const s = calm.matches ? 0 : t / 1000;
    hits = [];
    for (const q of shown.slice().sort((a, b) => a.y - b.y)) {
      const { m, x, y, k } = q;
      if (m.kind === 'campfire') {
        if (light !== 'day') { disc(g, x, y - 5 * k, 20, 12, k, cssOf('gold.mid'), 0.18); disc(g, x, y - 5 * k, 11, 7, k, cssOf('gold.hi'), 0.22); }
        const spec = ICONS.campfire;
        blit(g, sprite('campfire', spec, Math.floor(s * spec.fps) % spec.frames.length), x, y, spec.anchor[0], spec.anchor[1], k);
        hits.push({ id: m.id, x: x / dpr, y: (y - 9 * k) / dpr });
      } else {
        const spec = ICONS[m.kind === 'place' ? 'story' : m.kind] || ICONS.pin;
        const bob = calm.matches ? 0 : Math.floor(s / 0.6 + (m.seed % 2)) % 2;
        disc(g, x, y, 4, 1, k, cssOf('ink.0'), 0.35);
        let fall = 0;
        const q2 = m.born ? clamp((t - m.born) / 320, 0, 1) : 1;
        if (q2 < 1) {
          dirty = true;
          fall = Math.round((1 - (1 + 2.7 * (q2 - 1) ** 3 + 1.7 * (q2 - 1) ** 2)) * 12) * k;   // drop, dip, settle
          g.globalAlpha = Math.min(1, q2 * 3);
        }
        blit(g, sprite(m.kind === 'place' ? 'story' : m.kind, spec, Math.floor(s * spec.fps) % spec.frames.length), x, y - bob * k - fall, spec.anchor[0], spec.anchor[1], k);
        g.globalAlpha = 1;
        hits.push({ id: m.id, x: x / dpr, y: (y - (spec === ICONS.story ? 8 : 10) * k) / dpr });
      }
    }
  }

  /* names over unexplored ground step back a little */
  function drawLabels(g, v, list, L) {
    for (const l of list) {
      g.globalAlpha = L !== undefined && store && fog.veiled(L, l.wx, l.wy) ? 0.72 : 1;
      const x = v.sx(l.wx), y = v.sy(l.wy);
      if (l.dot) {
        const d = Math.round(2 * dpr);
        g.fillStyle = cssOf(l.dot); g.fillRect(Math.round(x) - d, Math.round(y) - d, d * 2 + 1, d * 2 + 1);
        g.fillStyle = cssOf('paper.white'); g.fillRect(Math.round(x) - (d >> 1), Math.round(y) - (d >> 1), d, d);
      }
      g.drawImage(l.bmp.canvas, Math.round(x + l.dx - l.bmp.w / 2), Math.round(y + l.dy - l.bmp.h / 2), l.bmp.w, l.bmp.h);
    }
    g.globalAlpha = 1;
  }

  function gatherNames(cover) {
    const out = [];
    for (const q of cover.list) {
      let tile = tiles.get(q.key);
      if (!tile) continue;
      out.push(...tile.labels);
    }
    return out;
  }
  function placeNames(v, cover) {
    const taken = [
      [W / 2 - 90 * dpr, 0, W / 2 + 90 * dpr, 62 * dpr],                 // where the app's chip and buttons sit
      [W - 76 * dpr, H - 170 * dpr, W, H], [0, H - 34 * dpr, W, H]
    ];
    const marks = [];
    for (const h of layoutMarkers(v)) {
      taken.push([h.x - 8 * h.k, h.y - 16 * h.k, h.x + 8 * h.k, h.y + h.k]);
      if (h.m.kind === 'place' && h.m.name) marks.push({ t: 'mark', n: String(h.m.name).replace(/ \(.*\)$/, ''), x: h.m.x, y: h.m.y });
    }
    if (player.on) {
      const x = v.sx(player.x), y = v.sy(player.y), far = v.z < DOT_BELOW;
      /* close in, names keep off the clearing round you: that is the thing to look at */
      const side = far ? 12 : v.z >= 12 ? 70 : 24, up = far ? 12 : v.z >= 12 ? 84 : 54, down = far ? 12 : v.z >= 12 ? 56 : 10;
      taken.push([x - side * dpr, y - up * dpr, x + side * dpr, y + down * dpr]);
    }
    const bank = store && v.z >= 12 ? (x, y) => fog.bank(cover.L, v.wx(x), v.wy(y)) : null;
    names = placeLabels(painter, marks.concat(gatherNames(cover)), v, taken, 8, bank);
    namesZoom = v.z;
    if (names.more) namesDue = now() + 30;                  // the rest in a later frame
  }

  /** the cloud fog; `extra` overrides for a shared picture. Returns true while some of it is still to paint */
  function drawFog(g, v, cover, engine, extra) {
    return engine.draw(g, {
      store, L: cover.L, scale: v.wpd / (TILE * 2 ** cover.L), ox: v.ox, oy: v.oy, W: v.W, H: v.H, light,
      time: calm.matches ? 0 : now() / 1000, sight: player.on ? player : null, hurry: !!tween && tween.kind === 'fly', veil: veilSource, ...extra
    });
  }

  /* Zoomed right out, the world is shorter than a phone is tall. The sea carries on past it, north and south,
     so the screen is all map. */
  let edges = null;
  function drawEdges(g, v, L) {
    const top = v.oy, bottom = v.oy + v.wpd;
    if (top <= 0 && bottom >= v.H) return;
    const k = store ? veilStrength(L) : 0, key = stamp + k;
    if (!edges || edges.key !== key) {
      const c = buildLut(light, season)[0][ci('water.mid')], u = buildVeil(light, season)[0][ci('water.mid')];
      const mix = shift => Math.round(((c >>> shift) & 255) * (1 - k) + ((u >>> shift) & 255) * k);
      edges = { key, sea: `rgb(${mix(0)},${mix(8)},${mix(16)})` };
    }
    g.fillStyle = edges.sea;
    if (top > 0) g.fillRect(0, 0, v.W, top);
    if (bottom < v.H) g.fillRect(0, bottom, v.W, v.H - bottom);
  }

  /** the cloud that covers an arrival: whole at 1, parting to both sides and thinning on the way to 0 */
  function drawCloak(g, v, amount) {
    const a = smooth(amount), k = Math.max(2, Math.round(2 * dpr)), look = LOOKS[light] || LOOKS.day;
    g.globalAlpha = a * a;
    g.fillStyle = look.veil;
    g.fillRect(0, 0, v.W, v.H);
    const stepX = 62 * k, stepY = 34 * k;
    for (let row = 0; row * stepY < v.H + stepY; row++) {
      for (let col = -1; col * stepX < v.W + stepX; col++) {
        const h = h32(col, row, 41);
        const x = col * stepX + ((row & 1) * stepX) / 2 + ((h % 41) - 20) * k, y = row * stepY + (((h >>> 6) % 31) - 15) * k;
        const c = cloudCanvas(light, BIG + ((h >>> 12) % 2), (h >>> 16) % 4);
        const part = calm.matches ? 0 : (x < v.W / 2 ? -1 : 1) * (1 - a) * v.W * 0.55;
        g.globalAlpha = Math.min(1, a * 1.3);
        g.drawImage(c.canvas, Math.round(x + part - c.ax * k), Math.round(y - c.ay * k), c.w * k, c.h * k);
      }
    }
    g.globalAlpha = 1;
  }

  /** new ground: a few of the map's own clouds hop off where you stand and thin away */
  function drawPuffs(g, v, t) {
    puffs = puffs.filter(p => t - p.t0 < 600);
    for (const p of puffs) {
      dirty = true;
      const q = clamp((t - p.t0) / 600, 0, 1), k = Math.max(1, Math.round(1.4 * dpr)), x = v.sx(p.x), y = v.sy(p.y);
      g.globalAlpha = 1 - q * q;
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2 + 0.4, far = (10 + 30 * ease(q)) * k, c = cloudCanvas(light, i % 2, i % 4);
        blit(g, c.canvas, Math.round(x + Math.cos(a) * far), Math.round(y + Math.sin(a) * far * 0.7), c.ax, c.ay, k);
      }
      g.globalAlpha = 1;
    }
  }

  /** passing birds by day: a small sign the map is alive */
  function drawSky(g, v, t) {
    if (calm.matches) return;
    const s = t / 1000;
    if (light !== 'night' && v.z >= 10.5) {
      const period = 23, pass = Math.floor(s / period), q = (s % period) / 7;
      if (q < 1) {
        const k = Math.round(2 * dpr), dir = h32(pass, 1, 2) % 2 ? 1 : -1;
        const y = v.H * (0.16 + (h32(pass, 2, 2) % 40) / 100), x = dir > 0 ? -80 * dpr + q * (v.W + 160 * dpr) : v.W + 80 * dpr - q * (v.W + 160 * dpr);
        for (let i = 0; i < 3; i++) {
          const spec = GULL;
          const bx = x - dir * i * 10 * k, by = y + (i % 2 ? 6 : -4) * k + i * 2 * k + Math.sin(q * 6) * 8 * k;
          disc(g, bx, by + 22 * k, 2, 0, k, cssOf('ink.0'), 0.22);
          blit(g, sprite('gull', spec, Math.floor(s * 5 + i) % spec.frames.length), bx, by, 4, 2, k);
        }
      }
    }
  }

  /** after dark the explorer carries a warm light: three soft steps of it, in art pixels */
  function lantern(g, art) {
    const x = Math.round(art.sx(player.x)), y = Math.round(art.sy(player.y));
    g.globalCompositeOperation = 'screen';
    g.fillStyle = '#ffac3c';
    for (const r of [70, 50, 30]) {
      g.globalAlpha = 0.09;
      g.beginPath();
      for (let dy = -r; dy <= r; dy++) { const half = Math.round(Math.sqrt(r * r - dy * dy)); g.rect(x - half, y + dy, half * 2, 1); }
      g.fill();
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  /** the ground and the fog over it, composed in art pixels and laid on the screen in one go */
  function drawScene(v, cover, t) {
    const scale = v.wpd / (TILE * 2 ** cover.L);
    const ax = Math.floor(-v.ox / scale), ay = Math.floor(-v.oy / scale);
    const w = Math.ceil(v.W / scale) + 2, h = Math.ceil(v.H / scale) + 2;
    /* a little to spare, so a pinch does not reallocate the canvas at every step */
    if (scene.width < w || scene.height < h || scene.width > w + 160 || scene.height > h + 320) { scene.width = w + 48; scene.height = h + 96; }
    sctx.imageSmoothingEnabled = false;
    const art = { ...v, W: w, H: h, ox: -ax, oy: -ay, wpd: TILE * 2 ** cover.L };
    const flat = { L: cover.L, n: cover.n, size: TILE, list: cover.list };
    drawEdges(sctx, art, cover.L);
    drawTiles(sctx, art, flat);
    if (scale >= 2) drawWaterLife(sctx, art, flat, t);
    if (drawFog(sctx, art, flat, fog)) dirty = true;
    if (light === 'night' && player.on && cover.L >= 12) lantern(sctx, art);
    ctx.drawImage(scene, 0, 0, w, h, Math.round(v.ox + ax * scale), Math.round(v.oy + ay * scale), Math.round(w * scale), Math.round(h * scale));
  }

  function render(t) {
    if (!W || !H) return;
    frame++;
    const dt = clamp(t - cloak.at, 0, 64);
    cloak.at = t;
    const v = screen(), cover = covering(v);
    request(cover, t);
    ctx.imageSmoothingEnabled = false;
    drawScene(v, cover, t);
    if (names.length && Math.abs(v.z - namesZoom) > 0.7) names = [];
    if (namesDue && t >= namesDue && !gesture && !tween && !fling) { namesDue = 0; placeNames(v, cover); }
    drawLabels(ctx, v, names, cover.L);
    drawMarkers(ctx, v, layoutMarkers(v), t);
    if (cloak.on) {
      cloak.amount = Math.min(1, cloak.amount + dt / 180);
      /* part once landed with the ground painted; a slow or missing connection is not kept waiting */
      if (!tween && t - cloak.since > 250 && (t - cloak.since > 5000 || cover.list.every(q => tiles.get(q.key)?.stamp === stamp))) cloak.on = false;
    } else if (cloak.amount > 0) cloak.amount = Math.max(0, cloak.amount - dt / 700);
    if (cloak.amount > 0) { drawCloak(ctx, v, cloak.amount); dirty = true; }
    drawPuffs(ctx, v, t);
    drawPlayer(ctx, v, t);
    drawSky(ctx, v, t);
  }

  function tick(t) {
    if (dead) return;
    raf = requestAnimationFrame(tick);
    step(t);
    if (changedAt && t - changedAt > 160 && !gesture && !tween && !fling && !rested) {
      rested = true;
      namesDue = t;
      emit('move', getView());
      lastMoveEmit = t;
      const p = getView();
      const band = p.zoom >= 13 ? 2 : p.zoom >= 8 ? 1 : 0;
      if (band && (!askedPlaces || askedPlaces.band !== band || Math.hypot(cam.x - askedPlaces.x, cam.y - askedPlaces.y) * metresPerWorld(cam.y) > 700)) {
        askedPlaces = { band, x: cam.x, y: cam.y };
        worker.postMessage({ type: 'places', lat: p.lat, lon: p.lon, zoom: p.zoom });
      }
    } else if (!rested && t - lastMoveEmit > 200) { lastMoveEmit = t; emit('move', getView()); }
    const beat = calm.matches ? 1000 : player.on && player.moving ? 80 : 140;
    if (failed.size && t - askedAt > 1600) for (const f of failed.values()) if (f.until <= t) { asked = ''; dirty = true; break; }
    if (dirty || namesDue || t - lastDraw >= beat) { dirty = false; lastDraw = t; render(t); }
  }

  /* ---------- touch ---------- */
  let pinch = null, thumb = null;
  attachGestures(canvas, {
    touch() { fling = null; tween = null; gesture = true; dragged = 0; },
    pan(dx, dy) {
      dragged += Math.hypot(dx, dy);
      if (dragged > 6) setFollowing(false);
      if (!follow) pan(dx, dy);
    },
    fling(vx, vy) { gesture = false; if (!calm.matches && Math.hypot(vx, vy) > 0.15) fling = { vx: clamp(vx, -5, 5), vy: clamp(vy, -5, 5), at: now() }; moved(); },
    release() { gesture = false; moved(); },
    pinchStart(mx, my) { gesture = true; pinch = { z: cam.z, mx, my, point: worldAt(mx, my), last: [mx, my] }; },
    pinch(scale, mx, my) {
      if (!pinch) return;
      pinch.last = [mx, my];
      if (follow && Math.hypot(mx - pinch.mx, my - pinch.my) > 45) setFollowing(false);
      const z = pinch.z + Math.log2(Math.max(scale, 0.05));
      if (follow && player.on) hold(z, { x: player.x, y: player.y }, cssW / 2, cssH / 2);
      else hold(z, pinch.point, mx, my);
    },
    pinchEnd(mx, my) { gesture = false; pinch = null; zoomAbout(crisp(cam.z), mx, my, 140); moved(); },
    twoFingerTap(mx, my) { gesture = false; pinch = null; zoomAbout(crisp(cam.z - 1), mx, my); moved(); },
    doubleTap(x, y) { gesture = false; zoomAbout(crisp(cam.z + 1), x, y); moved(); },
    thumbStart(x, y) { if (follow && player.on) { x = cssW / 2; y = cssH / 2; } thumb = { z: cam.z, x, y, point: worldAt(x, y) }; },
    thumb(dy) { if (thumb) hold(thumb.z + dy / 130, thumb.point, thumb.x, thumb.y); },
    thumbEnd() { gesture = false; if (thumb) zoomAbout(crisp(cam.z), thumb.x, thumb.y, 140); thumb = null; moved(); },
    wheel(dz, x, y) {
      const from = tween && tween.kind === 'zoom' ? tween.z1 : cam.z;
      const to = crisp(from + dz);
      zoomAbout(to === crisp(from) && Math.abs(dz) > 0.02 ? crisp(from + Math.sign(dz) * 0.34) : to, x, y, 110);
    },
    tapNow(x, y) {
      let best = null, d = 26;
      for (const h of hits) { const q = Math.hypot(h.x - x, h.y - y); if (q < d) { d = q; best = h; } }
      if (!best) return false;
      gesture = false;
      emit('marker', best.id);
      return true;
    },
    tap(x, y) { emit('tap', lonLat(worldAt(x, y))); },
    longPress(x, y) { emit('longpress', lonLat(worldAt(x, y))); }
  }, abort.signal);
  canvas.addEventListener('pointerup', () => { gesture = false; }, { signal: abort.signal });
  canvas.addEventListener('pointercancel', () => { gesture = false; }, { signal: abort.signal });

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h || (w === cssW && h === cssH)) return;
    cssW = w; cssH = h; W = Math.round(w * dpr); H = Math.round(h * dpr);
    canvas.width = W; canvas.height = H;
    cam.z = crisp(cam.z); limit(cam); names = []; moved();
  }
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
  if (observer) observer.observe(container);
  window.addEventListener('resize', resize, { signal: abort.signal });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { asked = ''; dirty = true; } }, { signal: abort.signal });

  /* ---------- the shared picture ---------- */
  const fontsReady = loadFonts().then(() => { painter.clear(); namesDue = now(); dirty = true; });
  function checkSnaps() {
    for (let i = snaps.length - 1; i >= 0; i--) {
      const s = snaps[i];
      if (s.tiles.every(q => tiles.get(q.key)?.stamp === stamp)) { snaps.splice(i, 1); s.done(); }
    }
  }
  /** the store without the cells round hidden places: under the veil they look like anywhere not walked */
  function without(source, hide) {
    const holes = hide.map(p => {
      const y = latToY(p.lat);
      return { x: lonToX(p.lon) * 2 ** CELL_Z, y: y * 2 ** CELL_Z, r: (p.radiusM / metresPerWorld(y)) * 2 ** CELL_Z };
    });
    return {
      version: source.version,
      forEachCell(x0, y0, x1, y1, cb) {
        source.forEachCell(x0, y0, x1, y1, (x, y) => {
          if (!holes.some(o => Math.hypot(x + 0.5 - o.x, y + 0.5 - o.y) < o.r)) cb(x, y);
        });
      }
    };
  }

  function snapshot({ width = 1080, height = 1170, view, hide = [] } = {}) {
    /* the view is framed in "CSS pixels" of half the picture's size, as on a phone */
    const ratio = 2, at = view || getView();
    let z = clamp(at.zoom ?? cam.z, 0.5, MAX_ZOOM);
    /* crisp art pixels, rounding closer: a picture never shows more round the edges than was asked for */
    const L = levelFor(z), k = Math.max(2, Math.ceil(2 ** (z - L) * ratio - 1e-6));
    z = L + Math.log2(k / ratio);
    const c = { x: lonToX(at.lon), y: latToY(at.lat), z };
    const v = frameOf(c, width, height, ratio), cover = covering(v);
    return new Promise(resolve => {
      const job = { tiles: cover.list, done: null };
      let timer = 0;
      job.done = () => {
        clearTimeout(timer);
        fontsReady.finally(() => {
          const out = document.createElement('canvas');
          out.width = width; out.height = height;
          const g = out.getContext('2d');
          g.imageSmoothingEnabled = false;
          drawEdges(g, v, cover.L);
          drawTiles(g, v, cover);
          if (store) drawFog(g, v, cover, createFog(), { store: hide.length ? without(store, hide) : store, time: 0, sight: null, hurry: false, whole: true });
          /* area names only: street names would say too much */
          const list = gatherNames(cover).filter(l => (l.t === 'place' && l.k !== 'neighbourhood') || l.t === 'water');
          drawLabels(g, v, placeLabels(createTextPainter(ratio), list, v, []));
          resolve(out);
        });
      };
      timer = setTimeout(() => { const i = snaps.indexOf(job); if (i >= 0) { snaps.splice(i, 1); job.done(); } }, 12000);
      snaps.push(job);
      asked = ''; dirty = true;
      checkSnaps();
    });
  }

  /* ---------- start ---------- */
  /* the worker's own files never show among the page's downloads, so ask for them here too: the web app's
     offline copy is made from that list */
  if (location.protocol === 'https:' && 'serviceWorker' in navigator) {
    for (const f of ['worker.js', 'tiler.js', 'raster.js', 'mvt.js', 'geography.js']) fetch(new URL('./' + f, import.meta.url)).catch(() => {});
  }
  startWorker();
  resize();
  let raf = requestAnimationFrame(tick);

  return {
    setView({ lat: la, lon: lo, zoom: zo } = {}, { animate = false } = {}) {
      const to = {
        x: Number.isFinite(lo) ? lonToX(lo) : cam.x, y: Number.isFinite(la) ? latToY(la) : cam.y,
        z: Number.isFinite(zo) ? crisp(zo) : cam.z
      };
      /* going somewhere else lets go of the explorer; zooming where you stand does not */
      if (follow && player.on && Math.hypot(nearX(to.x, player.x) - player.x, to.y - player.y) * metresPerWorld(player.y) > 60) setFollowing(false);
      flyTo(to, animate);
    },
    getView,
    setFollow(on) {
      setFollowing(!!on);
      if (!on || !player.on) return;
      const goal = player.to || player;
      if (tween && tween.kind === 'fly') { tween.x1 = nearX(goal.x, tween.x0); tween.y1 = goal.y; }
      else if (Math.hypot(nearX(player.x, cam.x) - cam.x, player.y - cam.y) * TILE * 2 ** cam.z > 3) flyTo({ x: player.x, y: player.y, z: cam.z }, true);
      moved();
    },
    setExplored(s) { store = s; fog.reset(); poke(); },
    redrawFog() { poke(); },                        // the fog notices what changed by itself
    puff(la, lo) {
      const t = now();
      if (calm.matches || cam.z < 12 || t - puffedAt < 1200 || !Number.isFinite(la) || !Number.isFinite(lo)) return;
      puffedAt = t;
      puffs.push({ x: lonToX(lo), y: latToY(la), t0: t });
      poke();
    },
    /** true until the explorer has made its first fall ('land' follows) */
    dropDue: () => player.due,
    setPlayer(p) {
      if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) { player.on = false; player.to = null; poke(); return; }
      const t = now(), x = lonToX(p.lon), y = latToY(p.lat);
      if (!player.on) { player.on = true; player.x = x; player.y = y; player.to = null; player.petAt = null; player.born = 0; player.due = !calm.matches; }
      else {
        const goal = player.to || player;
        const tx = nearX(x, player.x), metres = Math.hypot(tx - nearX(goal.x, player.x), y - goal.y) * metresPerWorld(y);
        if (metres > 0.3) {
          const dx = tx - player.x, dy = y - player.y, len = Math.hypot(dx, dy) || 1;
          player.dir = [dx / len, dy / len];
          if (metres > 400 || calm.matches) { player.x = x; player.y = y; player.to = null; }
          else {
            player.from = { x: player.x, y: player.y };
            player.to = { x: tx, y };
            player.t0 = t;
            player.dur = clamp(t - player.at, 250, 1400);
          }
        }
      }
      player.at = t;
      player.moving = !!p.moving;
      player.frames = p.frames || null;
      player.pet = p.pet || null;
      poke();
    },
    setMarkers(list) {
      /* one that was not there before drops in; the first set, under the arrival cloud, is simply there */
      const before = new Map(markers.map(m => [m.id, m.born])), t = now();
      let fresh = 0;
      const born = id => (before.has(id) ? before.get(id) : !markers.length || cloak.on || calm.matches ? 0 : t + Math.min(fresh++, 5) * 40);
      markers = (list || []).filter(m => Number.isFinite(m.lat) && Number.isFinite(m.lon))
        .map(m => ({ born: born(m.id), id: m.id, kind: MARKER_RANK[m.kind] === undefined ? 'pin' : m.kind, name: m.name, x: lonToX(m.lon), y: latToY(m.lat), seed: h32(Math.round(m.lon * 1e5), Math.round(m.lat * 1e5), 2) }));
      namesDue = namesDue || now() + 60;
      poke();
    },
    on(event, fn) {
      if (!events.has(event)) events.set(event, new Set());
      events.get(event).add(fn);
      return () => events.get(event).delete(fn);
    },
    foodSpots() {
      if (!W) return [];
      const v = screen(), found = new Map();
      if (levelFor(v.z) < 14) return [];
      for (const q of covering(v).list) {
        const tile = tiles.get(q.key);
        if (!tile) continue;
        for (const p of tile.pois) {
          const x = v.sx(p.x), y = v.sy(p.y);
          if (x >= 0 && y >= 0 && x <= v.W && y <= v.H) found.set(p.id, { p, d: Math.hypot(x - v.W / 2, y - v.H / 2) });
        }
      }
      return [...found.values()].sort((a, b) => a.p.r - b.p.r || a.d - b.d)
        .map(({ p }) => ({ id: p.id, lat: yToLat(p.y), lon: xToLon(p.x), name: p.n }));
    },
    placeName() { return gazetteer.name(yToLat(cam.y), xToLon(cam.x), cam.z); },
    /** true when the screen holds no town or neighbourhood name and next to no roads or buildings;
        null while its tiles are still coming */
    quiet() {
      if (!W || tween) return null;
      const v = screen(), cover = covering(v);
      let built = 0;
      for (const q of cover.list) {
        const tile = tiles.get(q.key);
        if (!tile || tile.stamp !== stamp) return null;
        built += tile.built;
        for (const l of tile.labels) {
          if (l.t !== 'place' || !ranking(l, v.z)) continue;
          const x = v.sx(l.x), y = v.sy(l.y);
          if (x > 0 && y > 0 && x < v.W && y < v.H) return false;
        }
      }
      /* measured: farmland with a highway across it is about .03, a village .06, a town .3 */
      return built / (cover.list.length * TILE * TILE) < 0.045;
    },
    setLight(l) {
      if (l !== 'day' && l !== 'dusk' && l !== 'night') return;
      if (l === light) return;
      light = l; stamp = light + '|' + season; poke();
    },
    setSeason(s) {
      if (!['spring', 'summer', 'autumn', 'winter'].includes(s) || s === season) return;
      season = s; stamp = light + '|' + season; poke();
    },
    snapshot,
    destroy() {
      dead = true;
      cancelAnimationFrame(raf);
      abort.abort();
      if (observer) observer.disconnect();
      if (worker) worker.terminate();
      for (const s of snaps.splice(0)) s.done();
      tiles.clear(); events.clear(); art.clear();
      canvas.remove();
    }
  };
}

const GULL = {
  legend: { k: 'ink.1', w: 'paper.white', c: 'mist.hi' }, anchor: [4, 2],
  frames: [
    ['kk.....kk', 'kwk...kwk', '.kwkkkwk.', '..kwwwk..', '...kkk...'],
    ['.........', '..kkkkk..', 'kkwwwwwkk', 'kcckwkcck', '.kk.k.kk.']
  ]
};

const SAIL = {
  anchor: [3, 5], legend: { w: 'paper.white', c: 'paper.cream', r: 'rose.mid', e: 'earth.6', k: 'ink.0' },
  frames: [['...k...', '...kw..', '..wkww.', '.wwkwww', '...k...', 'eeeeeee', '.eeeee.']]
};
