/* The live map: camera, pixel-exact drawing, living things, markers, names and gestures. */
const IMG = {};
const Motion = {
  media: window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false },
  get calm() { return this.media.matches || !!(ST && ST.calm); }
};
const ZOOMS = [1, 2, 3];                       // screen points per map metre: wide, walking (default), close

const MapView = {
  canvas: null, g: null, cssW: 390, cssH: 844, dpr: 1, W: 0, Hh: 0,
  cam: { x: HERO_START[0], y: HERO_START[1] }, z: 2, k: 2, follow: true, tween: null,
  time: 'day', atlas: false, explored: null, demo: false,
  fog: new FogBuffer(), targets: [], labels: [], labelKey: '', restAt: 0,
  hero: { x: HERO_START[0], y: HERO_START[1], view: 'down', state: 'idle', since: 0, show: true, dropAt: 0, waveUntil: 0, blinkAt: 2, sitting: false },
  pet: { x: HERO_START[0] - 16, y: HERO_START[1] + 3, view: 'down', anim: 'idle', until: 0, override: null, show: true },
  fx: [], mist: [], prints: [], squish: null, birds: null, nextBird: 4, flicker: [], flickerAt: 0, duskAt: 0,
  dirty: true, paint: null, paintEnd: null, lastDraw: 0, t0: 0, dragging: false, cardOpen: false, paused: false,
  paths: null, seaplaneAt: 20, route: null, borrowed: null, draftPin: null,

  /* ----- who holds the camera: a card may borrow it, and gives it back; going somewhere on purpose keeps it ----- */
  borrow() { if (!this.borrowed) this.borrowed = { follow: this.follow }; },
  giveBack() {
    const b = this.borrowed;
    this.borrowed = null;
    if (b && b.follow && !this.atlas && ST.location !== 'denied') this.recenter();
  },
  letGo() { this.borrowed = null; },
  get locked() { return this.demo || !ST.onboarded; },          // no gestures on the map during first launch

  init() {
    this.canvas = $('#map');
    this.g = this.canvas.getContext('2d', { alpha: false });
    this.t0 = now();
    this.buildPaths();
    this.gestures();
    new ResizeObserver(() => this.resize()).observe($('#phone'));
    this.resize();
    setInterval(() => { if (this.explored && this.explored.tickFresh()) this.dirty = true; }, 100);
    const loop = ts => {
      requestAnimationFrame(loop);
      if (document.hidden || this.paused) return;
      if (this.tween) this.stepTween(ts);
      if (Walk.active()) Walk.tick(ts);
      if (this.dirty || ts - this.lastDraw >= 41) { this.render(ts); this.lastDraw = ts; this.dirty = false; }
    };
    requestAnimationFrame(loop);
  },
  buildPaths() {
    const L = DATA.live;
    const mk = (list, loop) => list.map((c, i) => Object.assign({}, c, { p: makePath(loop || c.loop ? c.path.concat([c.path[0]]) : c.path), seed: h32(i, 7, 5) % 10000 }));
    this.paths = { cars: mk(L.cars), buses: mk(L.buses), bikes: mk(L.bikes), boats: mk(L.boats, true), birds: L.birds.paths.map(p => makePath(p)), plane: makePath(L.seaplane.path) };
  },
  resize() {
    const ph = $('#phone');
    this.cssW = ph.clientWidth; this.cssH = ph.clientHeight;
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    this.W = Math.round(this.cssW * this.dpr); this.Hh = Math.round(this.cssH * this.dpr);
    this.canvas.width = this.W; this.canvas.height = this.Hh;
    this.canvas.style.width = this.W / this.dpr + 'px'; this.canvas.style.height = this.Hh / this.dpr + 'px';
    this.setZoom(this.z);
    this.dirty = true; this.labelKey = '';
  },
  kFor(z) { return Math.max(1, Math.round(z * this.dpr)); },
  setZoom(z) { this.z = z; this.k = this.kFor(z); this.clampCam(); this.dirty = true; this.moved(); },
  /** css px per world metre actually on screen */
  get s() { return this.k / this.dpr; },
  clampCam() {
    const hw = this.W / this.k / 2, hh = this.Hh / this.k / 2;
    this.cam.x = W > hw * 2 ? clamp(this.cam.x, hw, W - hw) : W / 2;
    this.cam.y = H > hh * 2 ? clamp(this.cam.y, hh, H - hh) : H / 2;
  },
  get ox() { return Math.round(this.W / 2 - this.cam.x * this.k); },
  get oy() { return Math.round(this.Hh / 2 - this.cam.y * this.k); },
  toScreen(wx, wy) { return [(this.ox + wx * this.k) / this.dpr, (this.oy + wy * this.k) / this.dpr]; },
  toWorld(cx, cy) { return [(cx * this.dpr - this.ox) / this.k, (cy * this.dpr - this.oy) / this.k]; },
  moved() { this.restAt = now() + 160; this.dirty = true; },

  centerOn(x, y, offsetCss = 0) { this.cam.x = x; this.cam.y = y + offsetCss / this.s; this.clampCam(); this.moved(); },
  glide(x, y, offsetCss = 0, dur = 350) {
    const ty = y + offsetCss / this.s;
    if (Motion.calm) { this.centerOn(x, ty); return Promise.resolve(); }
    return new Promise(res => { this.tween = { x0: this.cam.x, y0: this.cam.y, x1: x, y1: ty, t0: now(), dur, res }; });
  },
  stepTween() {
    const tw = this.tween, p = clamp((now() - tw.t0) / tw.dur, 0, 1), e = 1 - Math.pow(1 - p, 3);
    this.cam.x = lerp(tw.x0, tw.x1, e); this.cam.y = lerp(tw.y0, tw.y1, e);
    this.clampCam(); this.moved();
    if (p >= 1) { this.tween = null; tw.res(); }
  },
  recenter(instant) {
    this.follow = true;
    if (instant) this.centerOn(this.hero.x, this.hero.y);
    else this.glide(this.hero.x, this.hero.y);
  },
  setTime(time) {
    const was = this.time;
    this.time = time;
    Sound.night = time === 'night';
    if (time === 'dusk' && was !== 'dusk') this.duskAt = now();
    this.dirty = true; this.labelKey = '';
  },

  /* ----- images per time of day ----- */
  base() { return IMG[this.time] || IMG.day; },
  water(i) { const im = IMG['water_' + i]; return this.time === 'night' || this.time === 'dusk' ? tintCanvas(this.asCanvas(im), this.time) : im; },
  asCanvas(img) {
    if (!img._c) { const c = makeCanvas(img.width, img.height); c.getContext('2d').drawImage(img, 0, 0); img._c = c; }
    return img._c;
  },
  lightsImg() { return this.time === 'winter' ? IMG.lights_winter : IMG.lights; },
  darkLights() {
    const src = this.lightsImg();
    if (!src._dark) {
      const c = makeCanvas(src.width, src.height), g = c.getContext('2d');
      g.drawImage(src, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = 'rgba(58,52,96,0.95)'; g.fillRect(0, 0, c.width, c.height);
      src._dark = c;
    }
    return src._dark;
  },

  /* ----- drawing helpers (world space) ----- */
  region(img, sx, sy, sw, sh) {
    const x0 = Math.max(0, sx), y0 = Math.max(0, sy), x1 = Math.min(img.width, sx + sw), y1 = Math.min(img.height, sy + sh);
    if (x1 <= x0 || y1 <= y0) return;
    this.g.drawImage(img, x0, y0, x1 - x0, y1 - y0, this.OX + x0 * this.k, this.OY + y0 * this.k, (x1 - x0) * this.k, (y1 - y0) * this.k);
  },
  spr(img, wx, wy, ax, ay) {
    const k = this.k, x = this.OX + (Math.round(wx) - ax) * k, y = this.OY + (Math.round(wy) - ay) * k;
    if (x > this.W || y > this.Hh || x + img.width * k < 0 || y + img.height * k < 0) return;
    this.g.drawImage(img, x, y, img.width * k, img.height * k);
  },
  prop(name, frame, wx, wy, flip = false) {
    const sheet = DATA.props, s = sheet.sprites[name];
    if (!s) return;
    let c = renderSprite(sheet, name, frame, null, flip);
    if (this.time === 'night' || this.time === 'dusk') c = tintCanvas(c, this.time, 1, s.emissive || null);
    this.spr(c, wx, wy, flip ? s.w - s.anchor[0] : s.anchor[0], s.anchor[1]);
  },

  render(ts) {
    const g = this.g, dpr = this.dpr;
    g.imageSmoothingEnabled = false;
    if (this.atlas) { this.renderAtlas(ts); return; }
    const k = this.k, OX = this.OX = this.ox, OY = this.OY = this.oy;
    // the first frame's timestamp can be a little earlier than t0, which would ask for a water frame that does not exist
    const t = Math.max(0, ts - this.t0) / 1000, calm = Motion.calm, ex = this.explored;
    g.fillStyle = hexOf('earth.1'); g.fillRect(0, 0, this.W, this.Hh);
    const x0 = Math.floor(-OX / k) - 1, y0 = Math.floor(-OY / k) - 1;
    const x1 = Math.ceil((this.W - OX) / k) + 1, y1 = Math.ceil((this.Hh - OY) / k) + 1;
    const vw = x1 - x0, vh = y1 - y0;
    const vis = (x, y, m = 30) => x > x0 - m && x < x1 + m && y > y0 - m && y < y1 + m;
    this.region(this.base(), x0, y0, vw, vh);

    // water, 1 fps
    this.region(this.water(calm ? 0 : Math.floor(t) % 4), x0, y0, vw, vh);

    // windows: lit one by one at dusk; a few go on and off at night
    if (this.time === 'dusk') {
      const lights = this.lightsImg(), p = calm ? 1 : (ts - this.duskAt) / 7000;
      for (let ty = Math.floor(y0 / 32); ty * 32 < y1; ty++) for (let tx = Math.floor(x0 / 32); tx * 32 < x1; tx++)
        if (rnd(tx, ty, 77) < p) this.region(lights, tx * 32, ty * 32, 32, 32);
    } else if (this.time === 'night' && !calm) {
      if (ts > this.flickerAt) {
        this.flickerAt = ts + 700;
        this.flicker = this.flicker.filter(f => f.until > ts);
        this.flicker.push({ x: x0 + Math.random() * vw | 0, y: y0 + Math.random() * vh | 0, until: ts + 1500 + Math.random() * 2500 });
      }
      const dark = this.darkLights();
      for (const f of this.flicker) if (f.until > ts) this.region(dark, f.x, f.y, 14, 14);
    }

    // trees sway: frame 1 over the baked frame 0
    if (!calm) {
      const trees = this.time === 'winter' ? DATA.live.trees_winter : DATA.live.trees;
      const beat = Math.floor(t * 1.5);
      for (let i = 0; i < trees.length; i++) {
        const [x, y, name] = trees[i];
        if (((beat + h32(i, 3, 1)) & 1) && vis(x, y) && ex.has(x, y)) this.prop(name, 1, x, y);
      }
    }
    this.drawActors(t, vis);
    this.drawPrints(vis);
    if (this.time === 'night' && this.hero.show) this.drawPool();

    // fog, composed into one buffer
    const M = 40, G = 32;
    const fx0 = Math.floor((x0 - M) / G) * G, fy0 = Math.floor((y0 - M) / G) * G;
    const fw = Math.ceil((vw + 2 * M) / G) * G + G, fh = Math.ceil((vh + 2 * M) / G) * G + G;
    if (!this.dragging) this.fogT = calm ? 0 : Math.floor(t * 2) / 2;
    const fc = this.fog.compose(ex, fx0, fy0, fw, fh, this.fogT || 0, this.time);
    g.drawImage(fc, OX + fx0 * k, OY + fy0 * k, fw * k, fh * k);

    this.drawSquish(ts);
    this.drawRoute();
    this.drawFires(t, vis);
    this.drawMist(ts);
    if (!calm) this.drawBirds(t, ts);
    this.targets = [];
    this.drawNames(ts);
    this.drawMarkers(t, ts);
    this.drawPeople(t, ts);
    this.drawFx(ts);
    if (this.time === 'winter' && !calm) this.drawSnow(t);
    if (Hud.ready) Hud.afterFrame();
  },

  drawActors(t, vis) {
    if (Motion.calm) return;
    const ex = this.explored, P = this.paths, night = this.time === 'night';
    const dirName = (dx, dy, stem, x, y, frame) => {
      if (Math.abs(dx) >= Math.abs(dy)) this.prop(stem + '.e', frame, x, y, dx < 0);
      else this.prop(stem + (dy > 0 ? '.s' : '.n'), frame, x, y);
    };
    let cars = 0;
    const hx = this.hero.x, hy = this.hero.y - 8;
    for (let i = 0; i < P.cars.length && cars < (night ? 5 : 12); i++) {
      const c = P.cars[i], q = c.p.at((c.seed + c.speed * t) % c.p.total);
      if (!vis(q.x, q.y) || !ex.has(q.x, q.y) || (Math.abs(q.x - hx) < 18 && Math.abs(q.y - hy) < 22)) continue;
      cars++; dirName(q.dx, q.dy, 'car.' + c.colour, q.x, q.y, 0);
    }
    let buses = 0;
    for (const c of P.buses) {
      const q = c.p.at((c.seed * 3 + c.speed * t) % c.p.total);
      if (buses < 3 && vis(q.x, q.y) && ex.has(q.x, q.y)) { buses++; dirName(q.dx, q.dy, 'bus', q.x, q.y, 0); }
    }
    if (!night) for (const c of P.bikes) {
      let d = (c.seed + c.speed * t) % (2 * c.p.total), back = false;
      if (d > c.p.total) { d = 2 * c.p.total - d; back = true; }
      const q = c.p.at(d);
      if (vis(q.x, q.y) && ex.has(q.x, q.y)) this.prop('bike.e', Math.floor(t * 8), q.x, q.y, (back ? -q.dx : q.dx) < 0);
    }
    for (const b of P.boats) {
      const q = b.p.at((b.seed + b.speed * t) % b.p.total);
      if (vis(q.x, q.y) && ex.has(q.x, q.y)) this.prop(b.sprite, Math.floor(t * 2), q.x, q.y, q.dx < 0);
    }
    const L = DATA.live;
    for (const [key, fps, n] of [['smoke', 4, 4], ['steam', 4, 4], ['fountains', 4, 2]]) {
      let shown = 0;
      L[key].points.forEach(([x, y], i) => {
        if (shown >= 4 || !vis(x, y) || !ex.has(x, y)) return;
        shown++; this.prop(L[key].sprite, Math.floor(t * fps + i) % n, x, y);
      });
    }
    if (this.time !== 'night') {
      const every = L.seaplane.interval_s, p = (t + 70) % every, d = p * L.seaplane.speed;
      if (d < P.plane.total) { const q = P.plane.at(d); if (vis(q.x, q.y, 60) && ex.has(q.x, q.y)) this.prop(L.seaplane.sprite, Math.floor(t * 8), q.x, q.y); }
    }
  },
  drawBirds(t, ts) {
    if (this.time === 'night') return;
    const P = this.paths, L = DATA.live.birds;
    if (!this.birds && t > this.nextBird) {
      // cross the part of the sky that is on screen
      const [wx, wy] = [this.cam.x, this.cam.y], span = this.W / this.k, rise = this.Hh / this.k;
      const dir = Math.random() < .5 ? 1 : -1;
      const yy = wy - rise * (.1 + Math.random() * .25);
      this.birds = { path: makePath([[wx - dir * (span / 2 + 30), yy], [wx, yy - 25 - Math.random() * 30], [wx + dir * (span / 2 + 30), yy + Math.random() * 40]]), t0: t, n: 3 + (Math.random() * 3 | 0), dir };
    }
    if (!this.birds) return;
    const b = this.birds, d = (t - b.t0) * 34;
    for (let i = 0; i < b.n; i++) {
      const q = b.path.at(d - i * 9);
      if (d - i * 9 > 0 && d - i * 9 < b.path.total) this.prop('bird', Math.floor(t * 6 + i), q.x + (i % 2 ? 4 : 0), q.y + i * 5 - (i % 2) * 9);
    }
    if (d - b.n * 9 > b.path.total) { this.birds = null; this.nextBird = t + L.every_s[0] * .5 + Math.random() * 12; }
  },
  drawPrints(vis) {
    const night = this.time === 'night', key = night ? 'n' : 'd';
    if (!this._prints) this._prints = {};
    const art = this._prints[key] || (this._prints[key] = night ? [halo(ownArt('print.boot')), halo(ownArt('print.paw'))] : [ownArt('day.boot'), ownArt('day.paw')]);
    for (const p of this.prints) {
      if (!vis(p.x, p.y)) continue;
      this.g.globalAlpha = p.a;
      this.spr(art[p.paw ? 1 : 0], p.x, p.y, 2, 3);
    }
    this.g.globalAlpha = 1;
  },
  /** one past walk, asked for from the journal: its ground ringed in violet and its line in gold */
  drawRoute() {
    const path = this.route;
    if (!path) return;
    let r = this._route;
    if (!r || r.path !== path) {
      const xs = path.map(p => p[0]), ys = path.map(p => p[1]), m = 56;
      const x0 = Math.floor(Math.min(...xs)) - m, y0 = Math.floor(Math.min(...ys)) - m;
      const c = makeCanvas(Math.ceil(Math.max(...xs)) + m - x0, Math.ceil(Math.max(...ys)) + m - y0), g = c.getContext('2d', { willReadFrequently: true });
      const line = (width, colour, dash) => {
        g.strokeStyle = colour; g.lineWidth = width; g.lineCap = g.lineJoin = 'round'; g.setLineDash(dash || []);
        g.beginPath();
        path.forEach(([x, y], i) => i ? g.lineTo(x - x0, y - y0) : g.moveTo(x - x0, y - y0));
        g.stroke();
      };
      line(92, hexOf('violet.mid'));
      g.globalCompositeOperation = 'destination-out'; line(82, '#000');
      g.globalCompositeOperation = 'source-over';
      line(11, hexOf('ink.0')); line(6, hexOf('gold.hi'));
      const img = g.getImageData(0, 0, c.width, c.height);
      for (let i = 3; i < img.data.length; i += 4) img.data[i] = img.data[i] > 110 ? 255 : 0;
      g.putImageData(img, 0, 0);
      r = this._route = { path, c, x0, y0 };
    }
    this.spr(r.c, r.x0, r.y0, 0, 0);
  },
  ellipseArt(rx, ry, color) {
    const key = `${rx},${ry},${color}`;
    if (!this._ell) this._ell = {};
    if (this._ell[key]) return this._ell[key];
    const c = makeCanvas(rx * 2 + 1, ry * 2 + 1), g = c.getContext('2d');
    g.fillStyle = color;
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) if ((x / (rx + .4)) ** 2 + (y / (ry + .4)) ** 2 <= 1) g.fillRect(x + rx, y + ry, 1, 1);
    return (this._ell[key] = c);
  },
  drawPool() {                                      // two hard discs that mix the ground back toward its warm day colour
    const hx = Math.round(this.hero.x), hy = Math.round(this.hero.y) - 3;
    for (const r of [24, 15]) {
      const ry = Math.round(r / 1.25), w = r * 2 + 1, hh = ry * 2 + 1;
      if (!this._pool) this._pool = {};
      let c = this._pool[r];
      if (!c) c = this._pool[r] = { cv: makeCanvas(w, hh), key: '' };
      const key = hx + ',' + hy;
      if (c.key !== key) {
        const g = c.cv.getContext('2d');
        g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, hh);
        g.drawImage(IMG.day, hx - r, hy - ry, w, hh, 0, 0, w, hh);
        g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(255,234,196)'; g.fillRect(0, 0, w, hh);
        g.globalCompositeOperation = 'destination-in'; g.drawImage(this.ellipseArt(r, ry, '#000'), 0, 0);
        c.key = key;
      }
      this.g.globalAlpha = .35;
      this.spr(c.cv, hx, hy, r, ry);
      this.g.globalAlpha = 1;
    }
  },
  drawFires(t, vis) {
    if (this.demo) return;
    for (const f of ST.fires) {
      if (!vis(f.x, f.y)) continue;
      if (this.time === 'night' || this.time === 'dusk') {
        this.g.globalAlpha = .16; this.spr(this.ellipseArt(20, 13, hexOf('gold.mid')), f.x, f.y - 5, 20, 13);
        this.g.globalAlpha = .22; this.spr(this.ellipseArt(11, 7, hexOf('gold.hi')), f.x, f.y - 5, 11, 7);
        this.g.globalAlpha = 1;
      }
      const frame = Motion.calm ? 0 : Math.floor(t * 8);
      let name = 'campfire.lit';
      if (f.litAt) { const age = now() - f.litAt; if (age < 600) name = 'campfire.ignite'; else f.litAt = 0; }
      this.spr(renderSprite(DATA.icons, name, name === 'campfire.ignite' ? Math.floor((now() - f.litAt) / 150) : frame), f.x, f.y, 12, 22);
    }
  },
  addMist(x, y) {
    if (Motion.calm) return;
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      this.mist.push({ x: x + Math.cos(a) * 42, y: y + Math.sin(a) * 42, vx: Math.cos(a) * 14, vy: Math.sin(a) * 14 - 5, t0: now(), life: 500 + Math.random() * 300 });
    }
  },
  drawMist(ts) {
    const g = this.g, k = this.k;
    this.mist = this.mist.filter(m => now() - m.t0 < m.life);
    g.fillStyle = hexOf(this.time === 'night' ? 'mist.lo' : 'mist.hi');
    for (const m of this.mist) {
      const a = (now() - m.t0) / 1000;
      const sz = a * 1000 < m.life * .6 ? 3 : 2;
      g.fillRect(this.OX + Math.round(m.x + m.vx * a) * k, this.OY + Math.round(m.y + m.vy * a) * k, sz * k, sz * k);
    }
  },
  drawSquish(ts) {
    const q = this.squish;
    if (!q) return;
    const age = now() - q.t0;
    if (age > 300) { this.squish = null; return; }
    const step = Math.min(2, Math.floor(age / 100));
    if (Motion.calm) { this.g.globalAlpha = .5; this.spr(this.ellipseArt(10, 8, '#fff'), q.x, q.y, 10, 8); this.g.globalAlpha = 1; return; }
    const r = [9, 14, 11][step];
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      this.spr(this.ellipseArt(6, 4, hexOf('mist.hi')), q.x + dx * r, q.y + dy * r * .7 + 2, 6, 4);
      this.spr(this.ellipseArt(5, 3, '#fff'), q.x + dx * r, q.y + dy * r * .7, 5, 3);
    }
  },
  drawSnow(t) {
    const g = this.g, m = Math.max(2, Math.round(this.dpr * 2));
    g.fillStyle = '#fff';
    for (let i = 0; i < 90; i++) {
      const x = (rnd(i, 1, 5) * this.W + Math.sin(t + i) * 12 * this.dpr) % this.W;
      const y = (rnd(i, 2, 5) * this.Hh + t * (18 + rnd(i, 3, 5) * 22) * this.dpr) % this.Hh;
      g.fillRect(Math.round(x / m) * m, Math.round(y / m) * m, m, m);
    }
  },

  /* ----- markers: fixed screen size, never scaled with the map ----- */
  markerList() {
    if (this.demo) return this.demoMarkers || [];
    const list = [], ex = this.explored, hero = this.hero;
    const noLoc = ST.location === 'denied';
    const hidden = [];
    for (const s of STORIES) {
      const found = storyFound(s.id);
      if (found) list.push({ kind: 'story', id: s.id, x: s.x, y: s.y - (s.id === 'clock' ? 40 : 4), name: storyState(s.id).read ? 'marker.story.read' : 'marker.story', label: s.title });
      else if (noLoc) list.push({ kind: 'story', id: s.id, x: s.x, y: s.y - 4, name: 'marker.story', label: s.title });
      else hidden.push({ kind: 'secret', id: s.id, x: s.x, y: s.y - 4, story: true });
    }
    for (const c of cafes()) {
      if (ST.pins.some(p => Math.hypot(p.x - c.x, p.y - c.y) < 8)) continue;       // your pin stands for it
      if (ex.has(c.x, c.y) || noLoc) list.push({ kind: 'cafe', id: c.id, x: c.x, y: c.y - 6, name: 'marker.cafe', label: c.name });
      else hidden.push({ kind: 'secret', id: c.id, x: c.x, y: c.y - 6 });
    }
    hidden.sort((a, b) => Math.hypot(a.x - hero.x, a.y - hero.y) - Math.hypot(b.x - hero.x, b.y - hero.y));
    for (const q of hidden.filter(q => !ex.has(q.x, q.y)).slice(0, 3)) list.push(Object.assign(q, { name: 'marker.secret', label: t('marker.hidden') }));
    if (!noLoc && !ST.quest.completed && ST.walkCount > 0) list.push({ kind: 'quest', id: 'quest', x: QUEST_FLAG[0], y: QUEST_FLAG[1], name: 'marker.quest', label: t('quest.title') });
    for (const p of ST.pins) {
      if (ST.fires.some(f => Math.hypot(f.x - p.x, f.y - p.y) < 14)) continue;
      list.push({ kind: 'pin', id: p.id, x: p.x, y: p.y, name: p.type === 'home' ? 'marker.home' : p.type === 'cafe' ? 'marker.cafe' : 'marker.memory', label: p.name || t('pin.type.' + p.type), pin: true });
    }
    return list;
  },
  drawMarkers(t, ts) {
    const g = this.g, m = Math.max(1, Math.round(2 * this.dpr)), calm = Motion.calm;
    this.markerBoxes = [];
    const list = this.markerList();
    if (this.draftPin) list.push({ kind: 'draft', x: this.draftPin.x, y: this.draftPin.y, name: this.draftPin.name });
    const stories = [];
    for (const mk of list) {
      let [sx, sy] = this.toScreen(mk.x, mk.y);
      if (sx < -30 || sy < -10 || sx > this.cssW + 30 || sy > this.cssH + 50) continue;
      if (mk.kind === 'story') stories.push([sx, sy]);
      else if (mk.kind === 'cafe' || mk.kind === 'pin') for (const [ox, oy] of stories) if (Math.abs(sx - ox) < 30 && Math.abs(sy - oy) < 40) sx = ox + (sx < ox ? -32 : 32);
      const s = DATA.icons.sprites[mk.name];
      const frames = s.frames.length;
      let frame = calm ? 0 : Math.floor(t * s.fps) % frames;
      if (mk.name === 'marker.secret') frame = calm ? 0 : (t % 4 < .5 ? Math.floor(t * 8) % frames : 0);
      const c = renderSprite(DATA.icons, mk.name, frame);
      const bob = calm ? 0 : (Math.floor(t / .6 + h32(Math.round(mk.x), 1, 2) % 2) % 2);
      const X = Math.round(sx * this.dpr) - s.anchor[0] * m, Y = Math.round(sy * this.dpr) - (s.anchor[1] + bob) * m;
      g.drawImage(c, X, Y, c.width * m, c.height * m);
      const cy = sy - 16;
      if (mk.kind !== 'draft') this.targets.push({ kind: mk.kind, id: mk.id, x: sx, y: cy, mk });
      this.markerBoxes.push([sx - 17, sy - 38, sx + 17, sy + 4]);
    }
    for (const f of this.demo ? [] : ST.fires) {
      const [sx, sy] = this.toScreen(f.x, f.y - 8);
      if (sx < -30 || sy < -30 || sx > this.cssW + 30 || sy > this.cssH + 30) continue;
      this.targets.push({ kind: 'fire', id: f.id, x: sx, y: sy, mk: { label: fireName(f), name: 'campfire.lit', x: f.x, y: f.y } });
      this.markerBoxes.push([sx - 18, sy - 24, sx + 18, sy + 14]);
    }
  },

  /* ----- names on the map: screen text, placed only when the map comes to rest ----- */
  placeLabels() {
    const out = [], g = this.g, dpr = this.dpr, ex = this.explored;
    const ja = LANG === 'ja';
    const size = ja ? 16 : 18;
    g.font = `${size * dpr}px ${ja ? 'DotP' : 'JerseyP'}, system-ui, sans-serif`;
    const taken = (Hud.ready ? Hud.rects() : []).concat(this.markerBoxes || []);
    const [hx, hy] = this.toScreen(this.hero.x, this.hero.y);
    taken.push([hx - 40, hy - 64, hx + 30, hy + 14]);
    const hit = r => taken.some(o => r[0] < o[2] && o[0] < r[2] && r[1] < o[3] && o[1] < r[3]);
    const place = (text, wx, wy, ang, fogged, optional) => {
      const [sx, sy] = this.toScreen(wx, wy);
      const w = g.measureText(text).width / dpr, hh = size;
      const a = ang * Math.PI / 180, bw = Math.abs(Math.cos(a) * w) + Math.abs(Math.sin(a) * hh), bh = Math.abs(Math.sin(a) * w) + Math.abs(Math.cos(a) * hh);
      const r = [sx - bw / 2 - 2, sy - bh / 2 - 2, sx + bw / 2 + 2, sy + bh / 2 + 2];
      if (r[0] < 4 || r[2] > this.cssW - 4 || r[1] < 4 || r[3] > this.cssH - 4 || hit(r)) return false;
      // a slanted name claims boxes along its line, not its whole bounding square
      const parts = [];
      for (let d = -w / 2; d <= w / 2; d += 12) parts.push([sx + Math.cos(a) * d - 8, sy + Math.sin(a) * d - 8, sx + Math.cos(a) * d + 8, sy + Math.sin(a) * d + 8]);
      if (parts.some(hit)) return false;
      taken.push(...parts);
      out.push({ text, x: wx, y: wy, ang, fogged, size });
      return true;
    };
    const [cx, cy] = [this.cam.x, this.cam.y];
    const major = /Georgia|Hastings|Main|Granville|Burrard|Robson|Water|Pender|Cambie|Expo|Pacific|Cordova/;
    const by = new Map();
    for (const [x, y, name, , ang] of DATA.data.names) { if (!by.has(name)) by.set(name, []); by.get(name).push([x, y, ang]); }
    const near = (list) => Math.min(...list.map(p => Math.hypot(p[0] - cx, p[1] - cy)));
    const names = Array.from(by.keys()).sort((a, b) => near(by.get(a)) - near(by.get(b)));
    let count = 0;
    for (const name of names) {
      if (count > 6) break;
      const cands = by.get(name).slice().sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy));
      for (const [x, y, ang] of cands.slice(0, 4)) {
        const clear = ex.has(x, y);
        if (!clear && !major.test(name)) continue;
        if (place(name, x, y, ang, !clear)) { count++; break; }
      }
    }
    for (const [x, y, name] of DATA.data.parks) if (name.length < 30) place(name, x, y, 0, !ex.has(x, y));
    if (this.z <= 1.2 || count < 3) for (const a of AREAS) place(a.name, a.c[0], a.c[1], 0, !ex.has(a.c[0], a.c[1]));
    this.labels = out;
  },
  drawNames(ts) {
    if (this.demo) return;
    const key = [this.cam.x | 0, this.cam.y | 0, this.k, this.explored.version >> 4, LANG, this.W, this.cardOpen].join();
    if (key !== this.labelKey && ts > this.restAt && !this.dragging) {
      if (!this.markerBoxes) this.markerBoxes = [];
      this.placeLabels(); this.labelKey = key;
    }
    const g = this.g, dpr = this.dpr;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (const l of this.labels) {
      const [sx, sy] = this.toScreen(l.x, l.y);
      if (sx < -80 || sy < -40 || sx > this.cssW + 80 || sy > this.cssH + 40) continue;
      g.save();
      g.translate(Math.round(sx * dpr), Math.round(sy * dpr));
      if (l.ang) g.rotate(l.ang * Math.PI / 180);
      g.font = `${l.size * dpr}px ${LANG === 'ja' ? 'DotP' : 'JerseyP'}, system-ui, sans-serif`;
      g.lineWidth = 4 * dpr;
      g.strokeStyle = l.fogged ? hexOf('paper.cream') : hexOf('ink.0');
      g.fillStyle = l.fogged ? hexOf('ink.1') : '#fff';
      g.strokeText(l.text, 0, 0); g.fillText(l.text, 0, 0);
      g.restore();
    }
  },

  /* ----- you and your pet ----- */
  lookNow() { return this.demo ? this.demoLook : (this.previewLook || ST.look); },
  drawPeople(t, ts) {
    const h_ = this.hero, p = this.pet;
    if (!h_.show || (!this.demo && ST.location === 'denied')) return;       // without location there is no "you"
    const look = this.lookNow(), calm = Motion.calm, time = this.time;
    const M = DATA.char.manifest;
    let state = h_.state;
    if (ts && now() < h_.waveUntil) state = 'wave';
    else if (state === 'idle' && h_.since && now() - h_.since > 20000) state = 'sit';
    const anim = M.modes[look.mode || 'none'][state];
    const fps = ((M.modeFps || {})[look.mode] || {})[state] || M.anims[anim].fps;
    const frame = Math.floor(t * fps);
    let blink = false;
    if (t > h_.blinkAt) { blink = true; if (t > h_.blinkAt + .13) h_.blinkAt = t + 3 + Math.random() * 3; }
    const view = state === 'sit' || state === 'wave' ? (state === 'wave' ? 'down' : h_.view) : h_.view;
    let hero = composeHero(look, view, state, frame, blink);
    const drop = h_.dropAt ? clamp(1 - (now() - h_.dropAt) / 300, 0, 1) : 0;
    const dy = Math.round(-drop * 24);
    // the paper-white ring under your feet, so a red hat never vanishes into a red roof
    let ring = renderSprite(DATA.icons, 'marker.here.ring', calm ? 0 : Math.floor(t * 6));
    ring = this.ringFor(ring, hero);
    this.spr(this.ellipseArt(7, 2, 'rgba(74,65,102,.75)'), h_.x, h_.y, 7, 2);
    this.spr(ring, h_.x, h_.y - 1, 15, 6);
    // pet
    if (p.show) {
      let anim_ = p.anim;
      if (p.override && now() < p.until) anim_ = p.override;
      else if (p.anim === 'idle' && h_.since) {
        const still = now() - h_.since;
        if (still > 120000) anim_ = 'sleep'; else if (still > 20000) anim_ = 'sit';
        else if (still > 3000 && !calm && this.hint && (still % 9000) > 5000) anim_ = 'sniff';
      }
      let v = p.view;
      if (anim_ === 'sniff' && this.hint) v = Math.abs(this.hint.x - p.x) > Math.abs(this.hint.y - p.y) ? (this.hint.x > p.x ? 'right' : 'left') : 'down';
      const sp = petSprite(this.demo ? 'dog' : ST.pet.sp, this.demo ? 'ginger' : ST.pet.coat, anim_, v, 0);
      const pf = Math.floor(t * sp.fps);
      const q = petSprite(this.demo ? 'dog' : ST.pet.sp, this.demo ? 'ginger' : ST.pet.coat, anim_, v, calm && anim_ !== 'walk' ? 0 : pf);
      const img = time === 'night' || time === 'dusk' ? tintCanvas(q.img, time, .18) : q.img;
      this.spr(this.ellipseArt(5, 1, 'rgba(74,65,102,.7)'), p.x, p.y, 5, 1);
      this.spr(img, p.x, p.y + Math.round(dy / 2), q.ax, q.ay);
      const [px_, py_] = this.toScreen(p.x, p.y - 7);
      if (!this.demo) this.targets.push({ kind: 'pet', id: 'pet', x: px_, y: py_, mk: { label: petName() } });
    }
    if (time === 'night' || time === 'dusk') hero = tintCanvas(hero, time, .18, ['gold.hi']);
    this.spr(hero, h_.x, h_.y + dy, 12, 30);
    const [sx, sy] = this.toScreen(h_.x, h_.y - 14);
    if (!this.demo) this.targets.push({ kind: 'hero', id: 'hero', x: sx, y: sy, mk: { label: heroName() } });
  },
  ringFor(ring, hero) {
    let per = hero._ring;
    if (!per) per = hero._ring = new Map();
    let c = per.get(ring);
    if (c) return c;
    c = makeCanvas(ring.width, ring.height);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(ring, 0, 0);
    const hd = hero.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, hero.width, hero.height).data;
    const img = g.getImageData(0, 0, c.width, c.height);
    const offX = -15 + 12, offY = -1 - 6 + 30;           // ring origin inside the player frame
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      let near = false;
      for (let a = -1; a <= 1 && !near; a++) for (let b = -1; b <= 1 && !near; b++) {
        const px_ = x + offX + a, py_ = y + offY + b;
        if (px_ >= 0 && py_ >= 0 && px_ < hero.width && py_ < hero.height && hd[(py_ * hero.width + px_) * 4 + 3]) near = true;
      }
      if (near) img.data[(y * c.width + x) * 4 + 3] = 0;
    }
    g.putImageData(img, 0, 0);
    per.set(ring, c);
    return c;
  },
  addFx(name, x, y, dur = 500) { if (!Motion.calm) this.fx.push({ name, x, y, t0: now(), dur }); },
  drawFx() {
    this.fx = this.fx.filter(f => now() - f.t0 < f.dur);
    for (const f of this.fx) {
      const s = DATA.pets.sprites[f.name];
      this.spr(renderSprite(DATA.pets, f.name, Math.floor((now() - f.t0) / 1000 * s.fps) % s.frames.length), f.x, f.y, s.anchor[0], s.anchor[1]);
    }
  },

  /* ----- area atlas: a plan of the city, about 6 m to an art pixel ----- */
  atlasGeom() { const sc = Math.max(1, Math.round(this.W / 250)); return { sc, cell: 1500 / (this.W / sc) }; },
  atlasArt() {
    const ex = this.explored, { sc, cell } = this.atlasGeom(), night = this.time === 'night';
    const key = [ex.id, ex.version, night, this.W, this.Hh].join();
    if (this._atlas && this._atlas.key === key) return this._atlas;
    const cols = Math.ceil(this.W / sc + 600 / cell), rows = Math.ceil(this.Hh / sc + 900 / cell);
    const x0 = 800 - cols * cell / 2, y0 = 1130 - rows * cell / 2;
    return (this._atlas = { key, x0, y0, c: planArt(x0, y0, cell, cols, rows, ex, night) });
  },
  renderAtlas(ts) {
    const g = this.g, A = this.atlasArt(), dpr = this.dpr, { sc, cell } = this.atlasGeom();
    const ax = Math.round(this.W / 2 - (this.atlasPan.x - A.x0) / cell * sc), ay = Math.round(this.Hh / 2 - (this.atlasPan.y - A.y0) / cell * sc);
    g.fillStyle = this.time === 'night' ? hexOf('ink.1') : hexOf('mist.mid'); g.fillRect(0, 0, this.W, this.Hh);
    g.drawImage(A.c, ax, ay, A.c.width * sc, A.c.height * sc);
    this.atlasTx = { ax, ay, sc, cell };
    this.targets = [];
    const toS = (x, y) => [(ax + (x - A.x0) / cell * sc) / dpr, (ay + (y - A.y0) / cell * sc) / dpr];
    const ja = LANG === 'ja';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const back = $('#backme').firstChild, base = back && phone().getBoundingClientRect(), br = back && back.getBoundingClientRect();
    for (let i = 0; i < AREAS.length; i++) {
      const a = AREAS[i];
      let [sx, sy] = toS(a.c[0], a.c[1]);
      const p = this.explored.pct(i);
      const lines = [a.name, p > 0 ? fmtPct(Math.max(p, .001)) : ''];
      g.font = `${(ja ? 16 : 22) * dpr}px ${ja ? 'DotP' : 'JerseyP'}, sans-serif`;
      const half = g.measureText(a.name).width / dpr / 2 + 4;
      sx = clamp(sx, half, this.cssW - half);
      if (br) {                                                   // a name never hides under Back to me
        const l = br.left - base.left, r = br.right - base.left, top = br.top - base.top;
        if (sx + half > l && sx - half < r && sy + 34 > top && sy - 14 < br.bottom - base.top) sy = top - 40;
      }
      g.lineWidth = 5 * dpr; g.strokeStyle = hexOf('ink.0'); g.fillStyle = p > 0 ? hexOf('gold.hi') : '#fff';
      lines.forEach((l, j) => { if (!l) return; g.strokeText(l, sx * dpr, (sy + j * 20) * dpr); g.fillText(l, sx * dpr, (sy + j * 20) * dpr); });
      this.targets.push({ kind: 'area', id: a.id, x: sx, y: sy + 8, area: a, r: 34 });
    }
    const dot = (x, y, name) => {
      const [sx, sy] = toS(x, y), s = DATA.icons.sprites[name], m = Math.max(1, Math.round(dpr));
      g.drawImage(renderSprite(DATA.icons, name, 0), Math.round(sx * dpr) - s.anchor[0] * m, Math.round(sy * dpr) - s.anchor[1] * m, s.w * m, s.h * m);
    };
    for (const f of ST.fires) dot(f.x, f.y, 'campfire.lit');
    for (const p of ST.pins) dot(p.x, p.y, p.type === 'home' ? 'marker.home' : p.type === 'cafe' ? 'marker.cafe' : 'marker.memory');
    if (ST.location !== 'denied') {
      const [hx, hy] = toS(this.hero.x, this.hero.y);
      const m = Math.max(1, Math.round(dpr)), hs = composeHero(this.lookNow(), 'down', 'idle', 0);
      g.drawImage(hs, Math.round(hx * dpr) - 12 * m, Math.round(hy * dpr) - 30 * m, 24 * m, 32 * m);
    }
    if (Hud.ready) Hud.afterFrame();
  },
  openAtlas() {
    if (this.atlas || this.paint || this.locked) return;
    this.atlasPan = { x: 800, y: 1100 };
    this.atlas = true; this.dirty = true; this.route = null;
    Hud.fan(null); Sheets.closeAll();
    haptic('notch'); Sound.play('camp.whoosh');
    Hud.update();
    // one line about what the numbers mean; the way back is the labelled button, in thumb reach
    Hud.ribbon(t('atlas.explain'), { ms: 6000, force: true, key: 'atlas' });
  },
  /** every way out of the atlas goes through here, so its line never stays behind on the walking map */
  leaveAtlas() {
    this.atlas = false; this.labelKey = ''; this.dirty = true;
    if (Hud.ribbonInfo && Hud.ribbonInfo.key === 'atlas') Hud.ribbon(null, { force: true });
    Hud.update();
  },
  closeAtlas(x, y) {
    if (!this.atlas) return;
    Wipe.run(() => {
      this.follow = x === undefined;
      this.centerOn(x === undefined ? this.hero.x : x, y === undefined ? this.hero.y : y);
      this.leaveAtlas();
    });
  },

  /* ----- touch ----- */
  gestures() {
    const el = this.canvas, pts = new Map();
    let g_ = null, pinch = null, lastTap = null, hold = null, wheelAcc = 0, settleTimer = 0, inertia = 0;
    const local = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    /** true when the pin had already started to show: letting go then does nothing at all */
    const cancelHold = () => {
      if (!hold) return false;
      const shown = hold.els.length > 0;
      clearTimeout(hold.t1); clearTimeout(hold.t2); hold.els.forEach(n => n.remove()); hold = null;
      return shown;
    };
    const startHold = (x, y) => {
      const [wx, wy] = this.toWorld(x, y);
      if (this.atlas || this.cardOpen || $('#float .fan') || this.hit(x, y).length) return;
      hold = { els: [] };
      hold.t1 = setTimeout(() => {
        const pin = icoEl('marker.memory', 2); pin.style.cssText = `position:absolute;left:${x - 16}px;top:${y - 82}px`;
        const tip = h('div', { class: 'holdtip', style: `left:${clamp(x, 120, this.cssW - 120)}px;top:${y - 130}px` }, t('pin.holding'));
        $('#float').append(pin, tip); px(tip); hold.els = [pin, tip];
      }, 120);
      hold.t2 = setTimeout(() => {
        cancelHold(); g_ = null; haptic('thunk'); Sound.play('pin.drop');
        Screens.newPin(wx, wy);
      }, 470);
    };
    /** zoom so that the world point (wx, wy) sits under the screen point (cx, cy) */
    const place = (z, wx, wy, cx, cy) => {
      this.z = z; this.k = this.kFor(z);
      this.cam.x = wx - (cx - this.cssW / 2) * this.dpr / this.k;
      this.cam.y = wy - (cy - this.cssH / 2) * this.dpr / this.k;
      this.clampCam(); this.moved();
    };
    const zoomAt = (z, cx, cy) => { const [wx, wy] = this.toWorld(cx, cy); place(z, wx, wy, cx, cy); };
    const stepTo = (target, cx, cy, quiet, then) => {
      clearTimeout(settleTimer);
      const tk = this.kFor(target);
      const step = () => {
        if (this.k === tk) { this.z = target; if (!quiet) haptic('tick'); this.moved(); if (then) then(); return; }
        zoomAt((this.k + Math.sign(tk - this.k)) / this.dpr, cx, cy);
        settleTimer = setTimeout(step, Motion.calm ? 0 : 35);
      };
      step();
    };
    const nearest = () => ZOOMS.reduce((a, b) => Math.abs(b - this.z) < Math.abs(a - this.z) ? b : a);
    this.zoomStep = (dir, cx = this.cssW / 2, cy = this.cssH / 2, then) => {
      if (this.locked) return;
      if (this.atlas) { if (dir > 0) this.closeAtlas(); return; }
      const i = ZOOMS.indexOf(nearest());
      if (i + dir < 0) { this.openAtlas(); return; }
      this.z = this.k / this.dpr;
      stepTo(ZOOMS[clamp(i + dir, 0, ZOOMS.length - 1)], cx, cy, false, then);
    };
    /* Fix the map: a stroke starts only once it is clearly one finger */
    const beginStroke = () => {
      if (!g_ || !g_.stroke || g_.stroke.on || pts.size !== 1 || !this.paint) return;
      g_.stroke.on = true; clearTimeout(g_.stroke.timer);
      this.paint(...this.toWorld(g_.stroke.x, g_.stroke.y));
    };
    el.addEventListener('pointerdown', e => {
      if (e.button > 0 || this.locked || pts.size >= 2) return;
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointer */ }
      cancelAnimationFrame(inertia);
      const [x, y] = local(e);
      pts.set(e.pointerId, { x, y, sx: x, sy: y });
      this.tween = null;
      if (pts.size === 1) {
        const second = lastTap && now() - lastTap.t < 320 && Math.hypot(x - lastTap.x, y - lastTap.y) < 36;
        g_ = { t0: now(), moved: false, second, z0: this.z, vx: 0, vy: 0, last: now() };
        if (this.paint) { this.dragging = true; g_.stroke = { x, y, on: false, timer: setTimeout(beginStroke, 160) }; }
        else if (!second) startHold(x, y);
      } else {
        cancelHold();
        if (g_ && g_.stroke) { clearTimeout(g_.stroke.timer); if (this.paintAbort) this.paintAbort(); }   // two fingers move the map
        const [a, b] = [...pts.values()];
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: this.k / this.dpr, t0: now(), moved: false, raw: this.k / this.dpr,
          mx, my, cx: mx, cy: my, travel: 0, anchor: this.toWorld(mx, my), follow: this.follow, pan: this.atlas ? Object.assign({}, this.atlasPan) : null };
        g_ = null; this.dragging = true;
      }
    });
    el.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const [x, y] = local(e), dx = x - p.x, dy = y - p.y;
      p.x = x; p.y = y;
      if (pts.size >= 2 && pinch) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y) || 1, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        if (Math.abs(d - pinch.d0) > 10 || Math.hypot(mx - pinch.mx, my - pinch.my) > 10) pinch.moved = true;
        if (!pinch.moved) return;
        pinch.raw = pinch.z0 * d / pinch.d0; pinch.cx = mx; pinch.cy = my;
        pinch.travel = Math.max(pinch.travel, Math.hypot(mx - pinch.mx, my - pinch.my));
        if (this.atlas) {
          if (pinch.raw > pinch.z0 * 1.3) { this.closeAtlas(); pinch = null; pts.clear(); this.dragging = false; return; }
          if (pinch.pan) this.panAtlas(pinch.pan.x, pinch.pan.y, mx - pinch.mx, my - pinch.my);
          return;
        }
        if (pinch.travel > 40) { this.follow = false; this.letGo(); }
        place(clamp(pinch.raw, ZOOMS[0], ZOOMS[ZOOMS.length - 1]), pinch.anchor[0], pinch.anchor[1], mx, my);
        return;
      }
      if (!g_) return;
      if (this.paint) {
        if (!g_.stroke) return;
        if (!g_.stroke.on) { if (Math.hypot(x - p.sx, y - p.sy) <= 8) return; beginStroke(); }
        this.paint(...this.toWorld(x, y));
        return;
      }
      if (!g_.moved && Math.hypot(x - p.sx, y - p.sy) > 8) { g_.moved = true; cancelHold(); this.dragging = true; el.classList.add('dragging'); Hud.fan(null); }
      if (!g_.moved) return;
      if (g_.second && !this.atlas) { zoomAt(clamp(g_.z0 * Math.pow(2, (y - p.sy) / 140), 1, 3), p.sx, p.sy); return; }
      if (this.atlas) { this.panAtlas(this.atlasPan.x, this.atlasPan.y, dx, dy); return; }
      this.follow = false; this.letGo();
      this.cam.x -= dx / this.s; this.cam.y -= dy / this.s;
      this.clampCam(); this.moved();
      const dt = Math.max(1, now() - g_.last); g_.last = now();
      g_.vx = dx / dt; g_.vy = dy / dt;
    });
    const end = e => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      pts.delete(e.pointerId);
      const held = cancelHold();
      if (pinch) {
        const q = pinch; pinch = null; pts.clear(); this.dragging = false; this.moved();
        const home = () => { if (q.follow && q.travel <= 40 && !this.atlas && !this.paint && ST.location !== 'denied') this.recenter(); };
        if (!q.moved && now() - q.t0 < 300) { if (!this.paint) this.zoomStep(-1, q.mx, q.my, home); }
        else if (!this.atlas && q.raw < .72 && !this.paint) this.openAtlas();
        else if (!this.atlas && q.moved) stepTo(nearest(), q.cx, q.cy, false, home);
        return;
      }
      const q = g_; g_ = null;
      this.dragging = false; el.classList.remove('dragging'); this.moved();
      if (this.paint) {
        if (q && q.stroke) {
          clearTimeout(q.stroke.timer);
          if (!q.stroke.on && e.type === 'pointerup') this.paint(...this.toWorld(q.stroke.x, q.stroke.y));
          this.paintEnd();
        }
        return;
      }
      if (!q || e.type === 'pointercancel') return;
      if (!q.moved && held) return;                              // let go before the pin dropped
      if (!q.moved && now() - q.t0 < 600) {
        const [x, y] = [p.x, p.y];
        if (q.second && !this.atlas && !this.hit(x, y).length) { this.zoomStep(1, x, y); lastTap = null; }
        else { lastTap = { t: now(), x, y }; this.tap(x, y); }
      } else if (q.moved && q.second) stepTo(nearest(), p.sx, p.sy);
      else if (q.moved && !this.atlas && !Motion.calm && now() - q.last < 60) {
        let vx = q.vx, vy = q.vy, last = now();
        const glide = () => {
          const dt = now() - last; last = now();
          vx *= Math.pow(.994, dt); vy *= Math.pow(.994, dt);
          if (Math.hypot(vx, vy) < .03 || pts.size) return;
          this.cam.x -= vx * dt / this.s; this.cam.y -= vy * dt / this.s;
          this.clampCam(); this.moved();
          inertia = requestAnimationFrame(glide);
        };
        inertia = requestAnimationFrame(glide);
      }
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('wheel', e => {
      e.preventDefault();
      wheelAcc += e.deltaY;
      if (Math.abs(wheelAcc) > 80) {
        const [x, y] = local(e);
        this.zoomStep(wheelAcc > 0 ? -1 : 1, x, y);
        wheelAcc = 0;
      }
    }, { passive: false });
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('keydown', e => {
      if (this.locked) return;
      const step = 40 / this.s;
      const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (mv) { this.follow = false; this.cam.x += mv[0]; this.cam.y += mv[1]; this.clampCam(); this.moved(); e.preventDefault(); }
      else if (e.key === '+' || e.key === '=') this.zoomStep(1);
      else if (e.key === '-') this.zoomStep(-1);
    });
  },
  panAtlas(fromX, fromY, dx, dy) {
    const { sc, cell } = this.atlasTx;
    this.atlasPan = { x: clamp(fromX - dx * this.dpr / sc * cell, 500, 1100), y: clamp(fromY - dy * this.dpr / sc * cell, 750, 1500) };
    this.dirty = true;
  },
  hit(x, y) {
    return this.targets.filter(q => Math.abs(q.x - x) <= (q.r || 24) && Math.abs(q.y - y) <= (q.r || 24))
      .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
  },
  tap(x, y) {
    if (this.locked) return;
    if ($('#float .fan')) { Hud.fan(null); return; }           // a tap outside the little fan only puts it away
    if (this.cardOpen) { Sheets.closeAll(); return; }
    let hits = this.hit(x, y);
    if (this.atlas) { if (hits.length) { haptic('tick'); this.closeAtlas(hits[0].area.c[0], hits[0].area.c[1]); } return; }
    if (hits.length === 2 && hits.every(q => q.kind === 'pet' || q.kind === 'hero')) {
      const d = q => Math.hypot(q.x - x, q.y - y);
      const pet = hits.find(q => q.kind === 'pet'), hero = hits.find(q => q.kind === 'hero');
      hits = [pet && hero && d(hero) + 4 < d(pet) ? hero : pet || hero];
    }
    if (hits.length > 5) { this.zoomStep(1, x, y); return; }
    if (hits.length > 1) { haptic('tick'); Hud.fan(hits, x, y); return; }
    if (hits.length) { Screens.openTarget(hits[0]); return; }
    const [wx, wy] = this.toWorld(x, y);
    if (!this.explored.has(wx, wy)) {
      this.squish = { x: wx, y: wy, t0: now() };
      haptic('squish'); Sound.play('fog.tap');
      if (!ST.fogTipShown) { ST.fogTipShown = true; save(); Hud.ribbon(t('map.fogTip'), { ms: 3500 }); }
    }
  }
};

/* ---------- cloud wipe for long map jumps: pixel art cannot zoom smoothly ---------- */
const Wipe = {
  busy: null,
  run(midway) {
    if (this.busy) { midway(); MapView.dirty = true; return this.busy; }      // a second tap does not start a second wipe
    const el = $('#wipe');
    Sound.play('camp.whoosh');
    if (Motion.calm) { midway(); MapView.dirty = true; return Promise.resolve(); }
    const w = Math.ceil(MapView.cssW / 2), hh = Math.ceil(MapView.cssH / 2);
    el.width = w; el.height = hh; el.style.display = 'block';
    const g = el.getContext('2d');
    g.imageSmoothingEnabled = false;
    const S = Fog.stamps(MapView.time), pool = S.back[0].concat(S.top[0]);
    const clouds = [];
    for (let y = -10; y < hh + 30; y += 22) for (let x = -20; x < w + 40; x += 44) {
      const i = clouds.length, b = pool[h32(i, 3, 9) % pool.length];
      const tx = x + (h32(i, 4, 9) % 18) - 9, ty = y + (h32(i, 5, 9) % 10) - 5;
      const side = tx < w / 2 ? -1 : 1;
      clouds.push({ b, tx, ty, fx: tx + side * (w * .75), fy: ty + (ty < hh / 2 ? -30 : 30) });
    }
    const draw = p => {
      g.clearRect(0, 0, w, hh);
      if (p > .75) { g.globalAlpha = (p - .75) * 4; g.fillStyle = hexOf(MapView.time === 'night' ? 'stone.mid' : 'mist.hi'); g.fillRect(0, 0, w, hh); g.globalAlpha = 1; }
      for (const c of clouds) g.drawImage(Fog.stampCanvas(c.b), Math.round(lerp(c.fx, c.tx, p) - c.b.ax), Math.round(lerp(c.fy, c.ty, p) - c.b.ay));
    };
    return (this.busy = new Promise(res => {
      const t0 = now(); let done = false;
      const step = () => {
        const a = now() - t0;
        if (a < 220) draw(a / 220);
        else if (a < 280) { draw(1); if (!done) { done = true; midway(); MapView.dirty = true; } }
        else if (a < 500) { if (!done) { done = true; midway(); } draw(1 - (a - 280) / 220); }
        else { if (!done) midway(); el.style.display = 'none'; this.busy = null; Sound.play('camp.whoosh', { out: true }); res(); return; }
        requestAnimationFrame(step);
      };
      step();
    }));
  }
};
