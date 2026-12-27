/* The controls over the map: area chip, Walk, Satchel, ribbons, map credit; cards, drawers and dialogs. */
const phone = () => $('#phone');
const isNight = () => phone().classList.contains('night');
const ic = (name, scale = 2) => icoEl(name, scale, isNight());
const announce = text => { const l = $('#live'); l.textContent = ''; setTimeout(() => { l.textContent = text; }, 30); };

function applySkin() {
  const dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const night = MapView.time === 'night' || (MapView.time !== 'day' && dark) || dark;
  const p = phone();
  p.classList.toggle('night', night);
  p.classList.toggle('calm', !!ST.calm);
  p.classList.toggle('lefty', !!ST.lefty);
  p.style.setProperty('--win', `url(${windowArt(night)})`);
  repaintChrome();
}

function statusBar() {
  const s = $('#statusbar'); s.innerHTML = '';
  const svg = '<svg width="70" height="14" viewBox="0 0 70 14" fill="currentColor"><rect x="0" y="9" width="3" height="4" rx=".8"/><rect x="5" y="6.5" width="3" height="6.5" rx=".8"/><rect x="10" y="4" width="3" height="9" rx=".8"/><rect x="15" y="1" width="3" height="12" rx=".8"/><path d="M31 3a10 10 0 0 1 7 2.800000l-1.6 1.6a7.800000 7.800000 0 0 0-10.8 0L24 5.800000A10 10 0 0 1 31 3zm0 4a6 6 0 0 1 4.200000 1.700000L31 13l-4.200000-4.300000A6 6 0 0 1 31 7z"/><rect x="44" y="2" width="22" height="11" rx="3" fill="none" stroke="currentColor" stroke-width="1.2"/><rect x="46" y="4" width="17" height="7" rx="1.500000"/><rect x="67.500000" y="5.500000" width="2" height="4" rx=".8"/></svg>';
  s.append(h('span', null, '9:41'));
  const r = h('span'); r.innerHTML = svg; s.append(r);
}

/** press and hold, in eight steps. Sliding off or lifting early stops it; nothing happens until it is full. */
function holdGesture(el, { ms = 800, begin, end, done }) {
  let timer = 0, step = 0, t0 = 0, pid = null;
  const paint = n => { const f = $('.holdfill', el); if (f) f.style.clipPath = `inset(0 ${100 - n * 12.5}% 0 0)`; };
  const stop = how => {                                        // 'done' | 'up' (lifted early) | 'off' (slid away, cancelled)
    if (!timer) return;
    clearInterval(timer); timer = 0; paint(0); el.classList.remove('down');
    end(how, now() - t0);
  };
  el.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    stop('off');
    if (!begin()) return;
    step = 0; t0 = now(); pid = e.pointerId; haptic('tap'); el.classList.add('down');
    timer = setInterval(() => {
      step++; paint(step);
      if (step % 2 === 0) haptic('tick');
      Sound.play('walk.hold', { step });
      if (step >= 8) { stop('done'); Shield.untilUp(); done(); }
    }, ms / 8);
  });
  el.addEventListener('pointermove', e => {                    // a touch stays captured, so measure the distance
    if (!timer || e.pointerId !== pid) return;
    const r = el.getBoundingClientRect(), m = 20;
    if (e.clientX < r.left - m || e.clientX > r.right + m || e.clientY < r.top - m || e.clientY > r.bottom + m) stop('off');
  });
  el.addEventListener('pointerup', e => { if (e.pointerId === pid) stop('up'); });
  el.addEventListener('pointercancel', e => { if (e.pointerId === pid) stop('off'); });
  el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') stop('off'); });
  el.addEventListener('contextmenu', e => e.preventDefault());
}

const Hud = {
  ready: false, chipEl: null, statsEl: null, ribbonEl: null, ribbonInfo: null, walkEl: null, satchelEl: null,
  chipVersion: -1, hold: null, tipDone: false, tipSince: 0,
  build() {
    statusBar();
    const top = $('#topbar'), row = $('#walkrow');
    top.innerHTML = ''; row.innerHTML = '';
    this.faceCv = h('canvas', { class: 'face', width: 14, height: 14, 'aria-hidden': 'true' });
    this.nameEl = h('span', { class: 'nm' }); this.pctEl = h('span', { class: 'pc' }); this.barFill = h('i');
    this.barEl = h('span', { class: 'bar' }, this.barFill);
    this.chipEl = h('button', { class: 'chip hit', type: 'button', onclick: () => { haptic('tap'); this.fan(null); MapView.atlas ? MapView.closeAtlas() : MapView.openAtlas(); } },
      this.faceCv, h('span', { class: 'col' }, h('span', { class: 'label' }, this.nameEl, this.pctEl), this.barEl));
    this.statsEl = h('div', { class: 'stats', role: 'group' });
    this.ribbonSlot = h('div', { style: 'max-width:100%;display:flex;justify-content:center' });
    top.append(this.chipEl, this.statsEl, this.ribbonSlot);
    px(this.chipEl); px(this.statsEl);
    this.statsEl.style.display = 'none';

    this.walkEl = h('button', { id: 'walkbtn', type: 'button' });
    this.satchelEl = h('button', { id: 'satchel', type: 'button', 'aria-label': t('home.satchel.a11y'), onclick: () => { haptic('tap'); this.fan(null); Screens.satchel(); } });
    row.append(this.walkEl, this.satchelEl);
    px(this.walkEl, 'go'); px(this.satchelEl);
    this.wireWalk();
    const credit = $('#credit');
    credit.innerHTML = '';
    credit.append(h('span', null, t('map.attribution.city', { attribution: t('map.attribution') })));
    credit.setAttribute('aria-label', t('map.attribution.city', { attribution: t('map.attribution') }) + '. ' + t('map.attribution.a11y'));
    credit.onclick = () => Screens.credits();
    $('#map').setAttribute('aria-label', t('map.a11y.label'));
    this.ready = true;
    this.chipVersion = -1;
    this.update();
  },
  /** hold to finish (or to cancel while still finding you); a keyboard or screen reader gets a confirm window */
  wireWalk() {
    const b = this.walkEl;
    let mode = null;
    const word = key => { const w = $('.w', b); if (w) { w.textContent = t(key); this.fitWalk(); } };
    holdGesture(b, {
      begin: () => {
        mode = Walk.state === 'recording' && !ST.tapToFinish ? 'finish' : Walk.state === 'finding' ? 'cancel' : null;
        if (mode === 'finish') word('home.finish.holding');
        if (mode === 'cancel') Walk.holding = true;                // the first fix waits while the finger is down
        return !!mode;
      },
      done: () => { haptic('done'); if (mode === 'finish') Walk.finish(); else Walk.cancel(); },
      end: (how, held) => {
        if (how === 'done') return;
        if (mode === 'finish' && Walk.state === 'recording') word('home.finish');
        if (mode === 'cancel') Walk.release();
        if (how === 'up' && held < 500) this.nudge(b, t(mode === 'finish' ? 'home.finish.holding' : 'walkbar.cancel'));
      }
    });
    b.addEventListener('click', e => {
      const keyboard = e.detail === 0;
      if (Walk.state === 'idle') { if (ST.location === 'denied') { haptic('tap'); Screens.turnLocationOn(); } else Walk.start(); }
      else if (Walk.state === 'finding') { if (keyboard) Walk.cancel(); }
      else if (Walk.state === 'recording' && (keyboard || ST.tapToFinish)) {
        haptic('tap'); Sound.play('card.open');
        Dialog.open({ title: t('walk.finishDialog.title'), buttons: [
          { label: t('walk.finishDialog.finish'), kind: 'go', run: () => Walk.finish() },
          { label: t('walk.finishDialog.keep'), kind: 'paper' }] });
      }
    });
  },
  /** a long label (French, Spanish) gets the smaller size so it never sits on the button's lip */
  fitWalk() {
    const b = this.walkEl, w = $('.words', b);
    if (!w) return;
    b.classList.remove('long');
    if (w.offsetHeight > parseFloat(getComputedStyle(w).fontSize) * 1.7 && !$('small', w)) b.classList.add('long');
  },
  /** a short answer beside whatever was only tapped */
  nudge(anchor, text) {
    const old = $('.nudge', phone()); if (old) old.remove();
    const base = phone().getBoundingClientRect(), r = anchor.getBoundingClientRect();
    const tip = h('div', { class: 'holdtip nudge', role: 'status' }, text);
    phone().append(tip);
    tip.style.left = clamp(r.left - base.left + r.width / 2, 110, base.width - 110) + 'px';
    tip.style.top = (r.top - base.top - tip.offsetHeight - 8) + 'px';
    px(tip);
    Sound.play('ui.tick'); announce(text);
    setTimeout(() => tip.remove(), 1300);
  },
  update() {
    if (!this.ready) return;
    const b = this.walkEl, state = Walk.state, atlas = MapView.atlas, denied = ST.location === 'denied';
    b.innerHTML = ''; b._pxKey = null;
    b.classList.remove('long', 'down');
    b.append(h('span', { class: 'holdfill' }));
    const words = h('span', { class: 'words' });
    if (state === 'idle' && denied) {                          // no walking without location: the way back sits where Walk was
      b.classList.add('wide');
      this.lantern = ic('lantern.off', 3);
      words.append(h('span', { class: 'w' }, t('noLocation.settings')));
      b.setAttribute('aria-label', t('noLocation.settings'));
      px(b, 'paper');
    } else if (state === 'idle') {
      b.classList.remove('wide');
      this.lantern = icoEl('lantern.off', 3);                    // the Walk button stays mint at night
      words.append(h('span', { class: 'w' }, t('home.walk')));
      b.setAttribute('aria-label', `${t('home.walk')}. ${t('home.walk.a11yHint')}`);
      px(b, 'go');
    } else {
      b.classList.add('wide');
      this.lantern = ic(state === 'finding' ? 'lantern.dim' : 'lantern.on', 3);
      if (state === 'finding') {
        words.append(h('span', { class: 'w' }, t('walkbar.finding')), h('small', null, t('walkbar.cancel')));
        b.setAttribute('aria-label', `${t('walkbar.finding')}. ${t('walkbar.cancel')}`);
      } else {
        words.append(h('span', { class: 'w' }, ST.tapToFinish ? t('walk.finishDialog.finish') : t('home.finish')));
        b.setAttribute('aria-label', `${t('walkbar.recording')}. ${ST.tapToFinish ? t('walk.finishDialog.finish') : t('home.finish')}`);
      }
      px(b, 'paper');
    }
    b.append(this.lantern, words);
    this.fitWalk();
    clearInterval(this.flicker);
    if (state === 'finding') {
      let on = false;
      this.flicker = setInterval(() => { on = !on; const n = ic(on ? 'lantern.on' : 'lantern.off', 3); this.lantern.replaceWith(n); this.lantern = n; }, 250);
    }
    this.satchelEl.innerHTML = '';
    this.satchelEl.append(ic('bag', 3));
    this.satchelEl.setAttribute('aria-label', t('home.satchel.a11y'));
    $('#walkrow').classList.toggle('atlas', atlas && state === 'idle');   // a recording lantern never disappears
    this.statsEl.style.display = state === 'recording' && !atlas ? '' : 'none';
    this.stats(true);
    this.chip(true);
    this.tip();
    repaintChrome();
  },
  stats(force) {
    if (Walk.state !== 'recording') return;
    if (!force && now() - (this.lastStats || 0) < 250) return;
    this.lastStats = now();
    const r = Walk.run, a = fmtDist(r.newD), b = fmtDist(r.dist), c = fmtMin(r.dist / FOOT_SPEED / 60);
    const key = a + b + c;
    if (!force && key === this.statsKey) return;
    this.statsKey = key;
    this.statsEl.innerHTML = '';
    this.statsEl.setAttribute('aria-label', t('home.stats.a11y', { newDistance: a, distance: b, duration: c }));
    this.statsEl.append(h('span', null, ic('star', 2), a), h('span', null, ic('icon.walk', 2), b), h('span', null, ic('hourglass', 2), c));
  },
  chip(force) {
    const ex = MapView.explored;
    if (!ex || !this.chipEl) return;
    const at = ST.location === 'denied' ? MapView.cam : MapView.hero;       // without location: the middle of the map
    const a = areaIndex(at.x, at.y);
    const key = ex.version + ':' + a + ':' + MapView.atlas + ':' + ST.levels;
    if (!force && key === this.chipKey) return;
    this.chipKey = key;
    const look = MapView.lookNow();
    const hero = composeHero(look, 'down', 'idle', 0);
    const g = this.faceCv.getContext('2d');
    g.clearRect(0, 0, 14, 14);
    g.drawImage(MapView.ellipseArt(6, 6, hexOf('water.sky')), 0, 0, 13, 13, 0, 0, 14, 14);
    g.drawImage(hero, 5, 6, 14, 14, 0, 0, 14, 14);
    const p = MapView.atlas ? ex.total() : ex.pct(a);
    const name = MapView.atlas ? 'Vancouver' : AREAS[a].name;
    this.nameEl.textContent = name;
    this.pctEl.textContent = fmtPct(p > 0 ? Math.max(p, .001) : 0);
    let lv = $('.lv', this.chipEl);
    if (ST.levels) {
      if (!lv) { lv = h('span', { class: 'lv' }); $('.label', this.chipEl).append(lv); }
      lv.textContent = t('journal.level', { level: levelFor(ST.newTotal).level });
    } else if (lv) lv.remove();
    this.barFill.style.width = p > 0 ? `max(3px, ${(p * 100).toFixed(2)}%)` : '0';
    this.chipEl.setAttribute('aria-label', t('home.areaPercent.a11y', { area: name, percent: fmtPct(p) }));
  },
  tip() {
    const old = $('.tip', $('#walkrow'));
    if (old) old.remove();
    clearTimeout(this.tipTimer);
    if (this.tipDone || ST.satchelOpened || MapView.demo || MapView.atlas || Walk.state !== 'idle' || MapView.cardOpen || !ST.onboarded) return;
    const tip = h('div', { class: 'tip hit' }, t('home.satchel.tip'));
    const gone = () => { this.tipDone = true; tip.remove(); };
    tip.addEventListener('click', gone);
    $('#walkrow').append(tip); px(tip);
    if (!this.tipSince) this.tipSince = now();
    this.tipTimer = setTimeout(gone, Math.max(0, 8000 - (now() - this.tipSince)));   // it never stays for good
  },
  /** one ribbon at a time */
  ribbon(text, o = {}) {
    if (!this.ready) return;
    const cur = this.ribbonInfo;
    if (text && cur && cur.sticky && !o.sticky && !o.force) return;       // a waiting story outlasts small talk
    clearTimeout(this.ribbonTimer);
    if (this.ribbonEl) { this.ribbonEl.remove(); this.ribbonEl = null; }
    this.ribbonInfo = null;
    if (!text) return;
    const el = h(o.onTap ? 'button' : 'div', { class: 'ribbon hit', type: o.onTap ? 'button' : null }, o.icon ? canvasEl(renderSprite(DATA.icons, o.icon, 0), 2) : null, h('span', { class: 'says' }, text),
      o.onTap ? h('span', { class: 'go', 'aria-hidden': 'true' }, '>') : null);
    if (o.icon) { const c = $('canvas', el); c.style.width = '24px'; c.style.height = '30px'; }
    if (o.action) el.append(h('button', { class: 'act hit', type: 'button', onclick: () => { o.run(); Hud.ribbon(null, { force: true }); } }, o.action));
    let y0 = null, swiped = false;
    el.addEventListener('pointerdown', e => { y0 = e.clientY; swiped = false; });
    el.addEventListener('pointermove', e => {                       // swipe up to put it away
      if (y0 === null || y0 - e.clientY <= 14) return;
      y0 = null; swiped = true; el.style.visibility = 'hidden';
    });
    const up = () => { y0 = null; if (swiped) { this.ribbonInfo = null; this.ribbon(null); } };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    if (o.onTap) el.addEventListener('click', () => {
      if (swiped) return;
      if ($('#float .fan')) { this.fan(null); return; }            // a tap outside the little fan only puts it away
      haptic('settle'); o.onTap();
    });
    this.ribbonSlot.append(el); px(el);
    this.ribbonEl = el; this.ribbonInfo = o;
    announce(text);
    const ms = o.key === 'story' ? 9000 : o.sticky ? 0 : o.ms || 3000;
    if (ms) this.ribbonTimer = setTimeout(() => { this.ribbonInfo = null; this.ribbon(null); }, ms);
  },
  /** several things under one finger */
  fan(hits, x, y) {
    const f = $('#float');
    const old = $('.fan', f); if (old) old.remove();
    if (!hits) return;
    const order = { story: 0, secret: 1, cafe: 2, quest: 3, fire: 4, pin: 5, pet: 6, hero: 7 };
    const fan = h('div', { class: 'fan hit', role: 'group', 'aria-label': t('marker.picker.a11y') });
    hits.slice().sort((a, b) => order[a.kind] - order[b.kind]).forEach(q => {
      const icon = q.kind === 'hero' ? canvasEl(composeHero(ST.look, 'down', 'idle', 0), 1) : q.kind === 'pet' ? canvasEl(petSprite(ST.pet.sp, ST.pet.coat, 'idle', 'down', 0).img, 2) : canvasEl(renderSprite(DATA.icons, q.mk.name, 0), q.kind === 'fire' ? 1 : 2);
      const label = q.kind === 'secret' ? t('marker.hidden') : q.kind === 'story' ? t('marker.story') : q.mk.label;
      const btn = h('button', { type: 'button', onclick: () => { this.fan(null); Screens.openTarget(q); } }, icon, h('span', null, label));
      fan.append(btn); px(btn);
    });
    f.append(fan);
    const w = Math.min(300, hits.length * 102);
    fan.style.width = w + 'px';
    fan.style.left = clamp(x - w / 2, 8, MapView.cssW - w - 8) + 'px';
    fan.style.top = clamp(y - 100 - (hits.length > 3 ? 72 : 0), 90, MapView.cssH - 200) + 'px';
  },
  rects() {
    const base = phone().getBoundingClientRect();
    return [this.chipEl, this.statsEl, this.ribbonEl, this.walkEl, this.satchelEl, $('#credit span'), $('#statusbar'), $('.tip', $('#walkrow'))]
      .filter(e => e && e.offsetParent !== null && e.getClientRects().length)
      .map(e => { const r = e.getBoundingClientRect(); return [r.left - base.left - 4, r.top - base.top - 4, r.right - base.left + 4, r.bottom - base.top + 4]; });
  },
  /** called after every map frame */
  afterFrame() {
    if (MapView.demo) return;
    this.chip(false);
    this.backMe();
  },
  backMe() {
    const host = $('#backme'), M = MapView;
    const [sx, sy] = M.atlas ? [0, 0] : M.toScreen(M.hero.x, M.hero.y - 12);
    const away = M.atlas || M.route || (ST.location !== 'denied' && !M.follow && (sx < M.cssW * .25 || sx > M.cssW * .75 || sy < M.cssH * .25 || sy > M.cssH * .75));
    if (!away || M.cardOpen || !ST.onboarded || $('#screens').children.length) {
      if (host.firstChild) { host.innerHTML = ''; this.backShown = false; }
      return;
    }
    let b = host.firstChild;
    if (!b) {
      const words = M.atlas || M.route || ST.backTips < 3;
      if (ST.backTips < 3 && !this.backShown) { ST.backTips++; save(); }
      this.backShown = true;
      const head = makeCanvas(13, 13);
      head.getContext('2d').drawImage(petSprite(ST.pet.sp, ST.pet.coat, 'idle', 'down', 0).img, 1, 2, 13, 13, 0, 0, 13, 13);
      b = h('button', { class: 'backbtn hit', type: 'button', 'aria-label': t('home.recenter.a11y', { petName: petName() }), onclick: () => {
        haptic('locked'); Sound.play('cam.home');
        M.route = null; M.letGo();
        if (M.atlas) { M.closeAtlas(); return; }
        const far = Math.hypot(M.hero.x - M.cam.x, M.hero.y - M.cam.y) * M.s > M.cssH * 2;
        Hud.ribbon(null, { force: true });
        if (ST.location === 'denied') { M.glide(HERO_START[0], HERO_START[1]); host.innerHTML = ''; return; }
        if (far) Wipe.run(() => M.recenter(true)); else M.recenter();
        host.innerHTML = '';
      } }, head, words ? h('span', null, t('home.recenter')) : null);
      host.append(b); px(b);
    }
    const w = b.offsetWidth || 60, hh = 57, base = phone().getBoundingClientRect();
    const credit = $('#credit').getBoundingClientRect().top - base.top;
    const low = credit - hh - (M.atlas && Walk.state === 'idle' ? 12 : 81);
    const onScreen = sx > 0 && sx < M.cssW && sy > 90 && sy < M.cssH - 90;
    let x = (M.cssW - w) / 2, y = low;
    if (!M.atlas && !M.route && !onScreen) {                       // at the screen edge nearest the explorer
      const cx = M.cssW / 2, cy = M.cssH / 2, dx = sx - cx, dy = sy - cy;
      const k = Math.min((M.cssW / 2 - w / 2 - 8) / (Math.abs(dx) || 1), (M.cssH / 2 - 160) / (Math.abs(dy) || 1));
      x = clamp(cx + dx * k - w / 2, 8, M.cssW - w - 8);
      y = clamp(cy + dy * k - hh / 2, 150, low);
    }
    // never on top of the explorer
    if (!M.atlas && onScreen && x < sx + 34 && x + w > sx - 34 && y < sy + 30 && y + hh > sy - 36) y = sy + 34 < low ? sy + 34 : Math.max(150, sy - 40 - hh);
    b.style.left = Math.round(x) + 'px'; b.style.top = Math.round(y) + 'px';
  }
};

/* ---------- cards and drawers ---------- */
const Sheets = {
  stack: [], still: false,
  /** open a fresh card (replaces what is open) */
  open(spec) { this.drop(); return this.push(spec); },
  push(spec) {
    Hud.fan(null);
    const prev = this.stack[this.stack.length - 1];
    const cls = `sheet win ${spec.size || 'medium'}${spec.expand ? ' expandable' : ''}${this.still ? ' still' : ''}`;
    const el = h('div', { class: cls, role: 'dialog', 'aria-modal': 'false', 'aria-label': spec.title || '' });
    const entry = { spec, el };
    const head = h('div', { class: 'sheet-head' });
    if (prev) head.append(h('button', { class: 'iconbtn', type: 'button', 'aria-label': t('common.back'), onclick: () => this.pop() }, ic('icon.back', 3)));
    const h2 = h('h2', { tabindex: '-1' }, spec.icon ? spec.icon() : null, h('span', null, spec.title || ''));
    head.append(h2, h('button', { class: 'iconbtn', type: 'button', 'aria-label': t('common.close'), onclick: () => this.closeAll() }, ic('icon.close', 3)));
    const top = h('div', { class: 'sheet-top' }), body = h('div', { class: 'sheet-body' }), foot = h('div', { class: 'sheet-foot' });
    el.append(head, top, body, foot);
    Object.assign(entry, { top, body, foot, h2 });
    this.stack.push(entry);
    $('#sheets').append(el);
    if (prev) prev.el.classList.add('under');
    this.drag(head, el, spec);
    this.bodyDrag(body, el);
    if (spec.expand) body.addEventListener('scroll', () => { if (body.scrollTop > 8) this.grow(el); }, { passive: true });
    spec.build(body, foot, entry);
    if (!foot.children.length) foot.style.display = 'none';
    if (!this.still) Sound.play('card.open');
    this.sync();
    h2.focus({ preventScroll: true });
    return entry;
  },
  /** rebuild the top card in place, keeping its scroll position */
  refresh() {
    const e = this.stack[this.stack.length - 1];
    if (!e) return;
    const y = e.body.scrollTop;
    const tabs = $$('.tabs', e.el).map(n => n.scrollLeft);
    e.top.innerHTML = ''; e.body.innerHTML = ''; e.foot.innerHTML = ''; e.foot.style.display = '';
    e.spec.build(e.body, e.foot, e);
    if (!e.foot.children.length) e.foot.style.display = 'none';
    e.body.scrollTop = y;
    $$('.tabs', e.el).forEach((n, i) => { n.scrollLeft = tabs[i] || 0; });
    this.sync();
  },
  grow(el) { if (el.classList.contains('medium')) { el.classList.replace('medium', 'tall'); this.sync(); } },
  dismiss() { if (this.stack.length > 1) this.pop(); else this.closeAll(); },
  /** the header: swipe down to close, swipe up to open a half card fully */
  drag(head, el, spec) {
    let y0 = null;
    head.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; y0 = e.clientY; try { head.setPointerCapture(e.pointerId); } catch (err) { /* synthetic */ } });
    head.addEventListener('pointermove', e => { if (y0 !== null) el.style.translate = `0 ${Math.max(0, Math.round(e.clientY - y0))}px`; });
    const up = e => {
      if (y0 === null) return;
      const dy = e.clientY - y0; y0 = null;
      el.style.translate = '';
      if (dy > 70) this.dismiss();
      else if (dy < -30 && spec.expand) this.grow(el);
    };
    head.addEventListener('pointerup', up);
    head.addEventListener('pointercancel', up);
  },
  /** swiping down on the card itself closes it too, once it is scrolled to the top */
  bodyDrag(body, el) {
    let y0 = null, x0 = 0, dy = 0;
    body.addEventListener('touchstart', e => {
      y0 = body.scrollTop <= 0 && e.touches.length === 1 && !e.target.closest('input,textarea') ? e.touches[0].clientY : null;
      if (y0 !== null) x0 = e.touches[0].clientX;
      dy = 0;
    }, { passive: true });
    body.addEventListener('touchmove', e => {
      if (y0 === null) return;
      dy = e.touches[0].clientY - y0;
      if (dy > 6 && body.scrollTop <= 0 && dy > Math.abs(e.touches[0].clientX - x0)) { if (e.cancelable) e.preventDefault(); el.style.translate = `0 ${Math.round(dy)}px`; }
      else if (dy < -6) { y0 = null; el.style.translate = ''; }
    }, { passive: false });
    const end = () => { if (y0 === null) return; y0 = null; el.style.translate = ''; if (dy > 90) this.dismiss(); };
    body.addEventListener('touchend', end);
    body.addEventListener('touchcancel', () => { y0 = null; el.style.translate = ''; });
  },
  leave(entry) {
    Shield.pause();
    if (this.still) entry.el.remove();
    else { entry.el.classList.add('leaving'); setTimeout(() => entry.el.remove(), 200); }
    if (entry.spec.onClose) entry.spec.onClose();
  },
  pop() {
    const e = this.stack.pop();
    if (!e) return;
    this.leave(e);
    Sound.play('card.close');
    const prev = this.stack[this.stack.length - 1];
    if (prev) { prev.el.classList.remove('under'); this.refresh(); prev.h2.focus({ preventScroll: true }); }
    this.sync();
  },
  drop() {
    while (this.stack.length) this.leave(this.stack.pop());
  },
  closeAll(quiet, force) {
    if (!this.stack.length) return;
    const top = this.stack[this.stack.length - 1];
    if (!quiet && !force && top.spec.guard && top.spec.guard(() => this.closeAll(false, true))) return;
    this.drop();
    if (!quiet) Sound.play('card.close');
    this.sync();
    $('#map').focus({ preventScroll: true });
  },
  /** the map credit rides above a resting card; a full card covers the whole map, credit and all */
  sync() {
    const top = this.stack[this.stack.length - 1];
    const was = MapView.cardOpen;
    MapView.cardOpen = !!top;
    const bar = $('#bottombar'), row = $('#walkrow');
    if (this.observer) this.observer.disconnect();
    if (top) {
      row.classList.add('hidden');
      const place = () => {
        const base = phone().getBoundingClientRect();
        const full = top.el.classList.contains('tall');
        const h_ = top.el.offsetHeight + parseFloat(getComputedStyle(top.el).bottom || 0);
        bar.style.visibility = full ? 'hidden' : '';
        bar.style.bottom = Math.min(h_ + 2, base.height - 40) + 'px';
        // the top controls step aside only when a drawer reaches them
        $('#topbar').classList.toggle('covered', base.height - h_ < $('#topbar').offsetTop + 100);
      };
      this.observer = new ResizeObserver(place);
      this.observer.observe(top.el);
      place();
    } else { row.classList.remove('hidden'); bar.style.bottom = ''; bar.style.visibility = ''; $('#topbar').classList.remove('covered'); }
    if (was !== MapView.cardOpen) Hud.tip();
    MapView.labelKey = ''; MapView.dirty = true;
    $('#backme').innerHTML = '';
    if (was && !top) MapView.giveBack();                       // the camera goes back to following the walker
  }
};

/* ---------- small pixel windows ---------- */
const Dialog = {
  open({ title, body, buttons, extra }) {
    const scrim = h('div', { class: 'scrim' });
    const close = () => { Shield.pause(); scrim.remove(); };
    const box = h('div', { class: 'dialog win', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': title },
      h('h2', null, title), body ? h('p', null, body) : null, extra || null);
    (buttons || [{ label: t('common.ok'), kind: 'go' }]).forEach(b => {
      const el = h('button', { class: 'btn', type: 'button', onclick: () => { close(); if (b.run) b.run(); else Sound.play('card.close'); } }, b.label);
      box.append(el); px(el, b.kind || 'paper');
    });
    scrim.append(box);
    $('#dialogs').append(scrim);
    const first = $('button', box); if (first) first.focus({ preventScroll: true });
    return close;
  },
  confirm(title, body, yesLabel, run, noLabel) {
    Sound.play('card.open');
    return this.open({ title, body, buttons: [
      { label: yesLabel, kind: 'warn', run: () => { haptic('thunk'); Sound.play('data.erase'); run(); } },
      { label: noLabel || t('common.cancel'), kind: 'paper' }] });
  },
  closeAll() { $('#dialogs').innerHTML = ''; }
};

/* ---------- shared building blocks ---------- */
function button(label, kind, onclick, o = {}) {
  const b = h('button', { class: 'btn' + (o.small ? ' small' : ''), type: 'button', onclick, 'aria-label': o.aria }, o.icon || null, h('span', null, label));
  return px(b, kind || 'paper');
}
function textButton(label, onclick, o = {}) {
  return h('button', { class: 'textbtn' + (o.left ? ' left' : ''), type: 'button', onclick }, label);
}
function toggle(label, value, onchange, o = {}) {
  const b = h('button', { class: 'switch', type: 'button', role: 'switch', 'aria-checked': String(!!value), disabled: o.locked }, h('span', null, label), h('span', { class: 'knob', 'aria-hidden': 'true' }));
  b.addEventListener('click', () => {
    const v = b.getAttribute('aria-checked') !== 'true';
    const go = () => { b.setAttribute('aria-checked', String(v)); haptic(v ? 'on' : 'off'); Sound.play('ui.toggle', { on: v }); };
    if (onchange(v, go) !== false) go();
  });
  return b;
}
function seg(options, value, onpick, label) {
  const row = h('div', { class: 'seg', role: 'group', 'aria-label': label });
  for (const o of options) {
    const b = h('button', { type: 'button', 'aria-pressed': String(o.v === value), lang: o.lang, onclick: () => { haptic('tick'); Sound.play('ui.tick'); onpick(o.v); } }, o.label);
    row.append(b); px(b, o.v === value ? 'sel' : 'paper');
  }
  return row;
}
function bar(frac) { return h('span', { class: 'bar', role: 'img', 'aria-label': fmtPct(frac) }, h('i', { style: `width:${frac > 0 ? Math.max(2, frac * 100) : 0}%` })); }
/** a button that must be held; a keyboard or screen reader gets a confirm window */
function holdButton(label, ms, run, confirmTitle) {
  const b = h('button', { class: 'btn holdbtn', type: 'button' }, h('span', { class: 'holdfill' }), h('span', null, label));
  holdGesture(b, { ms, begin: () => true, done: () => { haptic('thunk'); run(); },
    end: (how, held) => { if (how === 'up' && held < 500) Hud.nudge(b, t('home.finish.holding')); } });
  b.addEventListener('click', e => { if (e.detail === 0) Dialog.confirm(confirmTitle, '', label, run); });
  return px(b, 'warn');
}
