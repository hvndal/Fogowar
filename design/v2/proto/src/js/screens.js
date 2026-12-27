/* First launch, the cards that answer something on the map, the recap. */
const Screens = {};
const mapClone = o => JSON.parse(JSON.stringify(o));

/* ---------- full screen helpers ---------- */
let screenTimers = [];
function later(fn, ms) { const id = setTimeout(fn, ms); screenTimers.push(id); return id; }
function every(fn, ms) { const id = setInterval(fn, ms); screenTimers.push(id); return id; }
function clearScreens() {
  screenTimers.forEach(id => { clearTimeout(id); clearInterval(id); });
  screenTimers = [];
  if ($('#screens').children.length || $('.ios-wrap', phone())) Shield.pause();
  $('#screens').innerHTML = '';
  $$('.ios-wrap', phone()).forEach(n => n.remove());
}
function screen(cls) {
  const el = h('div', { class: 'screen ' + cls });
  $('#screens').append(el);
  return el;
}
/** onboarding keeps only the map and its credit on the glass */
function hudMode(onboarding) {
  $('#topbar').style.visibility = onboarding ? 'hidden' : '';
  $('#walkrow').style.visibility = onboarding ? 'hidden' : '';
  $('#walkrow').style.display = onboarding ? 'none' : '';
  const tip = $('.tip', $('#walkrow')); if (tip && onboarding) tip.remove();
}

/* ---------- S01 welcome over a living sample map ---------- */
Screens.welcome = function () {
  clearScreens(); Sheets.closeAll(true); Dialog.closeAll(); hudMode(true);
  MapView.demo = true;
  MapView.demoLook = Object.assign({}, HERO_DEFAULT, { acc: [], hatStyle: 'cap', hat: 'sun', bagStyle: 'backpack', shoes: 'snow' });
  MapView.setZoom(2);
  const card = h('div', { class: 'win welcome-card' });
  const caption = h('div', { class: 'sample-caption', role: 'img', 'aria-label': t('welcome.sample.a11y') }, t('welcome.sample.caption'));
  const scr = screen('clear');
  scr.style.paddingBottom = 'calc(var(--safe-bottom) + 54px)';
  card.append(h('h1', null, t('welcome.title')), h('div', { class: 'tagline' }, t('welcome.tagline')),
    button(t('welcome.start'), 'go', () => { haptic('tap'); Sound.play('ui.tap'); Screens.creator(); }),
    textButton(t('welcome.restore'), () => Screens.restore()),
    h('p', { class: 'small' }, t('welcome.demo', { distance: fmtDist(FREE_M) })));
  scr.append(caption, card);
  px(caption);

  // the sample walk: an explorer and a dog go down a street, the clouds part, a ? flips to !, a real story peeks up
  const pts = [[1042, 893], [1049, 916], [1100, 999], [1111, 1019], [1135, 1065], [1160, 1114]];
  const path = makePath(pts);
  const s = STORIES[0];
  let demo, d, found, peek;
  const reset = () => {
    demo = new Explored(); d = 0; found = false;
    if (peek) { peek.remove(); peek = null; }
    demo.line(pts.slice(0, 2));
    MapView.explored = demo;
    MapView.demoMarkers = [{ kind: 'x', x: s.x, y: s.y - 40, name: 'marker.secret' }];
    MapView.labels = [];
  };
  const place = () => {
    const q = path.at(d), h_ = MapView.hero, p = path.at(Math.max(0, d - 17));
    h_.x = q.x; h_.y = q.y; h_.show = true; h_.dropAt = 0; h_.since = 0;
    h_.view = Math.abs(q.dx) > Math.abs(q.dy) * 1.1 ? (q.dx > 0 ? 'right' : 'left') : (q.dy > 0 ? 'down' : 'up');
    MapView.pet.show = true; MapView.pet.x = p.x - 6; MapView.pet.y = p.y + 4; MapView.pet.anim = Motion.calm ? 'idle' : 'walk';
    MapView.pet.view = Math.abs(p.dx) > Math.abs(p.dy) ? (p.dx > 0 ? 'right' : 'left') : (p.dy > 0 ? 'down' : 'up');
  };
  const reveal = () => {
    found = true;
    MapView.demoMarkers = [{ kind: 'x', x: s.x, y: s.y - 40, name: 'marker.story' }];
    MapView.addFx('fx.sparkle', s.x, s.y - 52, 900);
    peek = h('div', { class: 'sample-story win' }, h('div', { class: 'row' }, canvasEl(renderSprite(DATA.icons, 'marker.story', 0), 2), h('h3', null, s.title)), h('p', { class: 'small', lang: 'en' }, s.text),
      LANG !== 'en-US' && LANG !== 'en-CA' ? h('p', { class: 'small dim' }, t('story.otherLanguage')) : null);
    scr.append(peek);
    later(() => { if (peek) { peek.remove(); peek = null; } }, 3600);
  };
  const cam = () => MapView.centerOn(Math.round(lerp(MapView.hero.x, s.x, .5)), Math.round(lerp(MapView.hero.y, s.y - 20, .5)), MapView.cssH * .16);
  reset(); cam();
  if (Motion.calm) {
    demo.line(pts); d = path.total * .62; place(); MapView.hero.state = 'idle';
    MapView.demoMarkers = [{ kind: 'x', x: s.x, y: s.y - 40, name: 'marker.story' }];
    return;
  }
  every(() => {
    if (document.hidden) return;
    d += 1.5;
    if (d > path.total + 75) { reset(); }
    const moving = d < path.total;
    MapView.hero.state = moving ? 'walk' : 'idle';
    place();
    if (!moving) MapView.pet.anim = 'idle';
    if (moving) demo.stamp(MapView.hero.x, MapView.hero.y, true, 40);
    if (!found && d > 112) reveal();
    cam();
    MapView.dirty = true;
  }, 80);
};
function endDemo() {
  MapView.demo = false;
  MapView.explored = EXPLORED;
  MapView.demoMarkers = null;
  MapView.labelKey = ''; MapView.labels = []; MapView.fx = [];
}
function placeHero() {
  const [x, y] = ST.hero;
  Object.assign(MapView.hero, { x, y, view: 'down', state: 'idle', since: now(), show: true, dropAt: 0 });
  Object.assign(MapView.pet, { x: x - 16, y: y + 3, view: 'down', anim: 'idle', override: null, show: true });
}

/* ---------- restore a backup (a sample one, so the returning explorer can be seen) ---------- */
Screens.restore = function () {
  Sound.play('card.open');
  const sample = sampleProgress(freshState());
  Dialog.open({
    title: t('backup.confirm.title'),
    body: t('backup.confirm.body', { date: fmtDate(Date.now() - 3 * DAY), distance: fmtDist(sample.newTotal) }),
    extra: h('p', { class: 'small dim', lang: 'en' }, 'Prototype: this loads a sample explorer.'),
    buttons: [
      { label: t('backup.confirm.replace'), kind: 'go', run: () => {
        const keep = { lang: ST.lang, style: ST.style, levels: ST.levels, time: ST.time, sfx: ST.sfx, haptics: ST.haptics, calm: ST.calm };
        MapView.letGo(); MapView.route = null; Sheets.closeAll(true);
        ST = Object.assign(sample, keep);
        ST.look = Object.assign(ST.look, { hatStyle: 'cap', hat: 'sun', bagStyle: 'backpack', shoes: 'snow' });
        finishLaunch(); haptic('done'); Sound.play('ui.done');
        Hud.ribbon(t('backup.restored'), { ms: 3500 });
      } },
      { label: t('common.cancel'), kind: 'paper' }]
  });
};
function finishLaunch() {
  clearScreens(); endDemo();
  ST.onboarded = true;
  rebuildExplored(); MapView.explored = EXPLORED;
  placeHero();
  MapView.follow = true;
  MapView.centerOn(MapView.hero.x, MapView.hero.y);
  hudMode(false);
  save(); Hud.build();
}

/* ---------- the explorer editor, shared by first launch and the wardrobe ---------- */
const LOOK_TABS = [['face', 'creator.tab.face'], ['hair', 'creator.tab.hair'], ['head', 'creator.tab.head'], ['clothes', 'creator.tab.clothes'], ['extras', 'creator.tab.extras']];
const WAITING_ART = ['headscarf', 'turban', 'moustache'];          // left out until a human artist draws them
const catalog = k => DATA.char.manifest.catalog[k].filter(x => !WAITING_ART.includes(x.id));
const hasString = k => DATA.strings['en-US'][k] !== undefined;
const lockOf = item => item && item.set && !ST.owned.includes(item.set) ? { set: item.set } : item && item.unlock === 'quest' && !ST.questStamps ? { quest: true } : null;

/** a label too wide for its tile gets the smaller size, then two columns: never a word broken in half */
function fitTiles(root) {
  for (const tile of $$('.tile', root)) {
    const spans = $$(':scope > span', tile);
    const wide = () => spans.some(n => n.scrollWidth > n.clientWidth + 1);      // one word longer than its tile
    if (!tile.clientWidth || !wide()) continue;
    tile.classList.add('sm');
    if (wide()) tile.style.gridColumn = 'span 2';
  }
}
function lookEditor(box, ctx) {
  const look = ctx.look;
  const tabs = h('div', { class: 'tabs many', role: 'tablist' });
  for (const [id, key] of LOOK_TABS) {
    const b = h('button', { type: 'button', role: 'tab', 'aria-selected': String(ctx.tab === id), onclick: () => { ctx.tab = id; ctx.toTop = true; haptic('tick'); Sound.play('ui.tick'); ctx.redraw(); } }, t(key));
    tabs.append(b); px(b, ctx.tab === id ? 'sel' : 'paper');
  }
  (ctx.tabsHost || box).append(tabs);                          // pinned above the scrolling choices
  const set = (patch, step) => {
    Object.assign(look, patch);
    haptic('tick'); Sound.play(step === undefined ? 'ui.tick' : 'creator.ratchet', { step });
    ctx.redraw();
  };
  const thumb = (patch, crop) => {
    const full = composeHero(Object.assign({}, look, { mode: 'none' }, patch), 'down', 'idle', 0);
    if (!crop) return canvasEl(full, 2);
    const c = makeCanvas(16, 16);
    c.getContext('2d').drawImage(full, crop[0], crop[1], 16, 16, 0, 0, 16, 16);
    return c;
  };
  const tile = (label, pressed, canvas, onclick, lock) => {
    const b = h('button', { class: 'tile', type: 'button', 'aria-pressed': String(pressed), onclick }, canvas, h('span', null, label),
      lock ? h('span', { class: 'tag' }, lock.set ? t('creator.lockedTag', { set: t('set.' + lock.set + '.name') }) : t('creator.lockedQuestTag')) : null);
    if (canvas.width === 24) b.style.minHeight = '108px';
    px(b, pressed ? 'sel' : 'paper');
    return b;
  };
  const group = (titleKey, items) => {
    if (titleKey) box.append(h('h3', null, t(titleKey)));
    box.append(h('div', { class: 'grid' }, items));
  };
  const items = (list, field, prefix, crop, opts = {}) => {
    const out = [];
    if (opts.none) out.push(tile(t('creator.none'), !look[field], thumb({ [field]: null }, crop), () => set({ [field]: null }, 0)));
    const bare = field === 'hairStyle' || field === 'face' ? { hatStyle: null } : {};     // a hat would hide the choice
    list.filter(x => ctx.locked || !lockOf(x)).forEach((x, i) => {
      out.push(tile(t(prefix + '.' + x.id), look[field] === x.id, thumb(Object.assign({ [field]: x.id }, bare), crop), () => set({ [field]: x.id }, i + 1), lockOf(x)));
    });
    return out;
  };
  const swatches = (cat, field, titleKey) => {
    const M = DATA.char.manifest;
    const row = h('div', { class: 'swatches', role: 'group', 'aria-label': t(titleKey) });
    for (const id of M.colours[cat]) {
      if (!hasString('color.' + id)) continue;
      const part = cat === 'shoes' ? 'shoes.hi' : cat + '.mid';
      const sw = PAL.swaps[cat] && PAL.swaps[cat][id] ? PAL.swaps[cat][id] : (DATA.char.swaps[cat] || {})[id];
      const col = rgbOf(part, Object.assign({}, sw, (DATA.char.swaps[cat] || {})[id]));
      row.append(h('button', { class: 'swatch', type: 'button', style: `background:rgb(${col.join(',')})`, 'aria-pressed': String(look[field] === id), 'aria-label': t('creator.option.a11y', { category: t(titleKey), option: t('color.' + id) }), onclick: () => set({ [field]: id }) }));
    }
    box.append(h('h3', null, t(titleKey)), row);
  };
  const accTiles = ids => ids.map((id, i) => tile(t('acc.' + id), look.acc.includes(id), thumb({ acc: [id] }, [4, 4]), () => set({ acc: look.acc.includes(id) ? look.acc.filter(a => a !== id) : look.acc.concat(id) }, i)));

  if (ctx.tab === 'face') {
    swatches('skin', 'skin', 'creator.skin');
    group('creator.face', items(catalog('face'), 'face', 'face', [4, 4]));
    const glasses = ['glasses', 'specs', 'shades'];
    group('creator.glasses', [tile(t('creator.none'), !look.acc.some(a => glasses.includes(a)), thumb({ acc: [] }, [4, 4]), () => set({ acc: look.acc.filter(a => !glasses.includes(a)) }, 0))]
      .concat(glasses.map((id, i) => tile(t('acc.' + id), look.acc.includes(id), thumb({ acc: [id] }, [4, 4]), () => set({ acc: look.acc.filter(a => !glasses.includes(a)).concat(id) }, i + 1)))));
    group('creator.details', accTiles(['freckles', 'beard']));
  } else if (ctx.tab === 'hair') {
    group('creator.hairStyle', items(catalog('hair'), 'hairStyle', 'hair', [4, 4]));
    swatches('hair', 'hair', 'creator.hairColor');
  } else if (ctx.tab === 'head') {
    group('creator.hat', items(catalog('hat'), 'hatStyle', 'head', [4, 2], { none: true }));
    swatches('hat', 'hat', 'creator.hatColor');
  } else if (ctx.tab === 'clothes') {
    group('creator.top', items(catalog('top'), 'topStyle', 'top', [4, 14]));
    swatches('top', 'top', 'creator.topColor');
    group('creator.pants', items(catalog('bottom'), 'bottomStyle', 'pants', [4, 16]));
    swatches('pants', 'pants', 'creator.pantsColor');
    group('creator.shoes', items(catalog('shoes'), 'shoeStyle', 'shoes', [4, 16]));
    swatches('shoes', 'shoes', 'creator.shoesColor');
  } else {
    group('creator.bag', items(catalog('bag'), 'bagStyle', 'bag', null, { none: true }));
    swatches('bag', 'bag', 'creator.bagColor');
    group('creator.details', accTiles(['earrings', 'hearingaid']));
    group('creator.mobility', [tile(t('creator.none'), look.mode === 'none', thumb({ mode: 'none' }), () => set({ mode: 'none' }, 0))]
      .concat(['chair', 'cane'].map((id, i) => tile(t('mobility.' + id), look.mode === id, canvasEl(composeHero(Object.assign({}, look, { mode: id }), 'down', 'idle', 0), 2), () => set({ mode: id }, i + 1)))));
  }
  fitTiles(box);
}
function randomLook(look) {
  const M = DATA.char.manifest, pick = a => a[Math.random() * a.length | 0];
  const free = k => catalog(k).filter(x => !x.set && !x.unlock).map(x => x.id);
  const col = k => pick(M.colours[k].filter(c => hasString('color.' + c)));
  return Object.assign(look, {
    skin: col('skin'), hair: col('hair'), top: col('top'), pants: col('pants'), hat: col('hat'), bag: col('bag'), shoes: col('shoes'),
    face: pick(free('face')), hairStyle: pick(free('hair')), topStyle: pick(free('top')), bottomStyle: pick(free('bottom')), shoeStyle: pick(free('shoes')),
    hatStyle: Math.random() < .5 ? pick(free('hat')) : null, bagStyle: Math.random() < .6 ? pick(free('bag')) : null, acc: Math.random() < .25 ? ['glasses'] : []
  });
}

/** the big sprite standing on a street, in whole pixels */
function previewStage(getState, timerHost) {
  const cv = h('canvas', { class: 'preview', 'aria-hidden': 'true' });
  let tick = 0;
  const draw = () => {
    if (!cv.isConnected) return;
    const holder = cv.parentElement;
    const cw = holder.clientWidth - 6, ch = cv.offsetHeight || 174;
    const S = ch < 130 ? 3 : 4, w = Math.floor(cw / S), hh = Math.floor((ch - 6) / S);
    const y = hh - clamp(hh - 31, 2, 6);                       // feet: the hat stays inside a short window
    if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; }
    cv.style.imageRendering = 'pixelated';
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(MapView.base(), 1162 - (w >> 1), 1118 - y, w, hh, 0, 0, w, hh);
    const st = getState();
    const x = w >> 1;
    const frame = Motion.calm ? 0 : tick >> 2;
    const wave = st.waveUntil && now() < st.waveUntil;
    g.drawImage(MapView.ellipseArt(7, 2, 'rgba(74,65,102,.75)'), x - 7 + (st.pet ? -7 : 0), y - 2);
    g.drawImage(composeHero(st.look, 'down', wave ? 'wave' : 'idle', wave ? tick : frame), x - 12 + (st.pet ? -7 : 0), y - 30);
    if (st.pet) {
      const hop = st.hopUntil && now() < st.hopUntil;
      const p = petSprite(st.pet.sp, st.pet.coat, hop ? 'happy' : 'idle', 'down', hop ? tick : frame);
      g.drawImage(p.img, x + 4, y - p.ay + 1);
    }
  };
  const id = setInterval(() => { tick++; if (!cv.isConnected && tick > 4) clearInterval(id); else draw(); }, 125);
  if (timerHost) timerHost.push(id);
  setTimeout(draw, 0);
  cv.redraw = draw;
  return cv;
}

/** Latin names up to 14 characters, Japanese up to 8; never judged while the keyboard is composing */
function nameField(labelKey, value, placeholderKey, onValue) {
  const input = h('input', { type: 'text', value, placeholder: t(placeholderKey), maxlength: '40', autocomplete: 'off', spellcheck: 'false', 'aria-label': t(labelKey), enterkeyhint: 'done' });
  const counter = h('span', { class: 'counter', 'aria-hidden': 'true' });
  const note = h('p', { class: 'small over', role: 'alert' });
  const limit = v => /[\u3040-\u30ff\u3400-\u9fff\uff66-\uff9f]/.test(v) ? 8 : 14;
  let composing = false;
  const check = () => {
    if (composing) return true;
    const v = input.value, n = Array.from(v).length, max = limit(v), over = n > max;
    counter.textContent = n ? `${n}/${max}` : '';
    counter.classList.toggle('over', over);
    note.textContent = over ? t('creator.name.tooLong', { count: max }) : '';
    if (!over) onValue(v);
    return !over;
  };
  input.addEventListener('compositionstart', () => { composing = true; });
  input.addEventListener('compositionend', () => { composing = false; check(); });
  input.addEventListener('input', check);
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) input.blur(); });
  const row = h('div', { class: 'field' }, h('label', null, t(labelKey)), input, counter);
  check();
  return { el: h('div', null, row, note), check, row, input };
}

/* ---------- S02 your explorer ---------- */
Screens.creator = function () {
  clearScreens(); hudMode(true);
  const ctx = { look: ST.look, tab: ctxTab || 'hair', locked: false };
  const scr = screen('solid');
  const state = { look: ctx.look, waveUntil: 0 };
  const stage = previewStage(() => state, screenTimers);
  const body = h('div', { class: 'screen-body' });
  ctx.tabsHost = h('div', { class: 'tabhost' });
  ctx.redraw = () => {
    ctxTab = ctx.tab;
    const y = ctx.toTop ? 0 : body.scrollTop;
    ctx.toTop = false;
    body.innerHTML = ''; ctx.tabsHost.innerHTML = '';
    lookEditor(body, ctx);
    body.append(button(t('creator.random'), 'paper', () => {
      haptic('thunk'); Sound.play('creator.shuffle');
      if (Motion.calm) { randomLook(ctx.look); ctx.redraw(); return; }
      let n = 0;
      const id = every(() => { randomLook(ctx.look); stage.redraw(); if (++n >= 6) { clearInterval(id); ctx.redraw(); } }, 100);
    }));
    body.scrollTop = y;
    stage.redraw();
  };
  const name = nameField('creator.name.label', ST.name, 'creator.name.default', v => { ST.name = v; save(); });
  const next = button(t('creator.next'), 'go', () => {
    if (!name.check()) { haptic('nope'); Sound.play('ui.nope'); name.row.classList.remove('shake'); void name.row.offsetWidth; name.row.classList.add('shake'); return; }
    haptic('tap'); Sound.play('creator.done'); save();
    state.waveUntil = now() + 500;
    later(() => Screens.pet(), Motion.calm ? 0 : 450);
  });
  scr.append(
    h('div', { class: 'screen-head' }, h('button', { class: 'iconbtn', type: 'button', 'aria-label': t('common.back'), onclick: () => { Sound.play('card.close'); Screens.welcome(); } }, ic('icon.back', 3)), h('h1', null, t('creator.title')), h('span', { class: 'spacer' })),
    stage, name.el, ctx.tabsHost, body, h('div', { class: 'screen-foot' }, next));
  ctx.redraw();
};
let ctxTab = null;

/* ---------- S03 who walks with you ---------- */
function petPicker(box, redraw, state) {
  const species = ['dog', 'cat', 'raccoon'];
  const row = h('div', { class: 'grid' }, species.map(sp => {
    const b = h('button', { class: 'tile', type: 'button', 'aria-pressed': String(ST.pet.sp === sp), onclick: () => {
      ST.pet.sp = sp; save(); haptic('pet'); Sound.play('pet.voice', { species: sp }); state.hopUntil = now() + 500; redraw();
    } }, canvasEl(petSprite(sp, ST.pet.coat, 'idle', 'down', 0).img, 3), h('span', null, t('pet.species.' + sp)));
    px(b, ST.pet.sp === sp ? 'sel' : 'paper');
    return b;
  }));
  const coats = h('div', { class: 'swatches', role: 'group', 'aria-label': t('pet.coat') });
  COATS.forEach(c => {
    if (!hasString('color.' + c)) return;
    const col = rgbOf('fur.mid', DATA.pets.swaps.fur[c]);
    coats.append(h('button', { class: 'swatch', type: 'button', style: `background:rgb(${col.join(',')})`, 'aria-pressed': String(ST.pet.coat === c), 'aria-label': t('creator.option.a11y', { category: t('pet.coat'), option: t('color.' + c) }),
      onclick: () => { ST.pet.coat = c; save(); haptic('pet'); Sound.play('ui.tick'); state.hopUntil = now() + 500; redraw(); } }));
  });
  box.append(row, h('h3', null, t('pet.coat')), coats);
}
Screens.pet = function () {
  clearScreens(); hudMode(true);
  const scr = screen('solid');
  const state = { look: ST.look, pet: ST.pet, hopUntil: 0 };
  const stage = previewStage(() => state, screenTimers);
  const body = h('div', { class: 'screen-body' });
  const name = nameField('pet.name.label', ST.pet.name, 'pet.name.default', v => { ST.pet.name = v; save(); });
  const redraw = () => { body.innerHTML = ''; petPicker(body, redraw, state); body.append(name.el); fitTiles(body); stage.redraw(); };
  scr.append(
    h('div', { class: 'screen-head' }, h('button', { class: 'iconbtn', type: 'button', 'aria-label': t('common.back'), onclick: () => { Sound.play('card.close'); Screens.creator(); } }, ic('icon.back', 3)), h('h1', null, t('pet.title')), h('span', { class: 'spacer' })),
    stage, body, h('div', { class: 'screen-foot' }, button(t('pet.next'), 'go', () => {
      if (!name.check()) { haptic('nope'); Sound.play('ui.nope'); name.row.classList.add('shake'); return; }
      haptic('thunk'); Sound.play('creator.done'); save();
      Screens.location();
    })));
  redraw();
};

/* ---------- S04 one-button explainer, then Apple's sheet ---------- */
Screens.location = function (onDone) {
  if (!onDone) { clearScreens(); hudMode(true); }
  MapView.demo = false; MapView.explored = new Explored(); MapView.labels = [];
  MapView.hero.show = false; MapView.pet.show = false;
  MapView.demo = true; MapView.demoMarkers = [];
  MapView.setZoom(2); MapView.centerOn(HERO_START[0], HERO_START[1], MapView.cssH * .2);
  const scr = screen('clear');
  scr.style.paddingBottom = 'calc(var(--safe-bottom) + 54px)';
  const point = k => h('div', { class: 'row', style: 'align-items:flex-start' }, ic('icon.check', 2), h('p', { class: 'small grow' }, t(k)));
  const card = h('div', { class: 'win', style: 'display:flex;flex-direction:column;gap:9px;max-height:100%;overflow-y:auto' },
    h('h2', { class: 'big', style: 'font-weight:400;font-size:var(--f3)' }, t('location.title')),
    h('p', null, t('location.body')),
    point('location.point.use'), point('location.point.account'), point('location.point.map'),
    button(t('common.continue'), 'go', () => { haptic('tap'); Sound.play('ui.tap'); Screens.iosSheet(); }),
    h('p', { class: 'small dim center' }, t('location.footnote')));
  scr.append(card);
};
Screens.iosSheet = function () {
  const [title, once, using, no] = IOS_SHEET[LANG];
  const map = makeCanvas(130, 42);
  map.getContext('2d').drawImage(IMG.day, HERO_START[0] - 65, HERO_START[1] - 21, 130, 42, 0, 0, 130, 42);
  map.className = 'mapmini';
  const answer = ok => () => {
    Shield.pause(); wrap.remove();
    ST.location = ok ? 'granted' : 'denied';
    save();
    if (ok) Screens.reveal(); else Screens.noLocation();
  };
  const wrap = h('div', { class: 'ios-wrap', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': title.replace('{a}', t('app.name')) },
    h('div', { class: 'ios-alert' }, h('b', null, title.replace('{a}', t('app.name'))), h('p', null, t('plist.NSLocationWhenInUseUsageDescription')), map,
      h('button', { type: 'button', onclick: answer(true) }, once),
      h('button', { type: 'button', onclick: answer(true) }, using),
      h('button', { type: 'button', onclick: answer(false) }, no)),
    h('div', { class: 'ios-label', lang: 'en' }, 'Mock of Apple\'s sheet. No location is read.'));
  phone().append(wrap);
  $('button', wrap).focus({ preventScroll: true });
};

/* ---------- S05 first reveal ---------- */
Screens.reveal = function () {
  clearScreens(); Sheets.closeAll(true); Hud.ribbon(null, { force: true });
  MapView.demo = false; MapView.demoMarkers = null;
  ST.ops = []; ST.hero = HERO_START.slice(); ST.pathD = 0;
  rebuildExplored(); MapView.explored = EXPLORED; MapView.labels = [];
  placeHero(); MapView.hero.show = false; MapView.pet.show = false;
  hudMode(true);
  MapView.setZoom(2); MapView.centerOn(HERO_START[0], HERO_START[1], 90);
  Hud.build(); hudMode(true);
  $('#topbar').style.visibility = '';
  Hud.chipEl.style.visibility = 'hidden';
  Hud.ribbon(t('reveal.waiting'), { ms: 1600, force: true });
  const [x, y] = HERO_START;
  later(() => {
    Sound.play('fog.first');
    [[200, 16], [500, 32], [800, 48]].forEach(([ms, r]) => later(() => {
      EXPLORED.disc(x, y, r, true); haptic('puff'); MapView.addMist(x, y); MapView.dirty = true;
    }, Motion.calm ? 0 : ms));
    later(() => { ST.ops.push({ t: 'dot', x, y, r: 50 }); EXPLORED.markWalked(x, y); save(); MapView.hero.show = true; MapView.hero.dropAt = Motion.calm ? 0 : now(); haptic('settle'); }, Motion.calm ? 0 : 850);
    later(() => { MapView.pet.show = true; MapView.pet.override = 'happy'; MapView.pet.until = now() + 700; Sound.play('pet.voice', { species: ST.pet.sp }); }, Motion.calm ? 0 : 1100);
    later(() => {
      MapView.pet.override = 'sniff'; MapView.pet.until = now() + 4000; MapView.pet.view = 'up';
      const scr = screen('clear');
      scr.style.paddingBottom = 'calc(var(--safe-bottom) + 54px)';
      const where = streetAt(x, y, 140) || areaAt(x, y).name;
      announce(t('reveal.a11y', { place: where }));
      const card = h('div', { class: 'win welcome-card' }, h('h1', { style: 'text-transform:none;letter-spacing:0;font-size:var(--f3)' }, t('reveal.title')),
        h('p', null, t('reveal.body')), h('p', null, t('reveal.hint')),
        button(t('reveal.cta'), 'go', () => {
          haptic('tap'); Sound.play('card.close');
          ST.onboarded = true; save();
          clearScreens(); hudMode(false); Hud.chipEl.style.visibility = ''; Hud.update();
          MapView.glide(MapView.hero.x, MapView.hero.y);
          Hud.ribbon(t('reveal.tip'), { ms: 6000 });
        }));
      scr.append(card);
    }, Motion.calm ? 50 : 1400);
  }, 1500);
};

/* ---------- S06 exploring without location, S07 find your city ---------- */
Screens.noLocation = function () {
  clearScreens();
  ST.onboarded = true; ST.location = 'denied';
  finishLaunch();
  Hud.ribbon(t('ribbon.locationOff'), { ms: 8000 });
  Sheets.open({ title: t('noLocation.title'), size: 'medium', build: (body, foot) => {
    body.append(h('p', null, t('noLocation.body')),
      button(t('noLocation.browse'), 'go', () => { haptic('tap'); Sheets.closeAll(); }),
      button(t('noLocation.findCity'), 'paper', () => { haptic('tap'); Screens.findCity(); }),
      textButton(t('noLocation.settings'), () => Screens.turnLocationOn()));
  } });
};
Screens.turnLocationOn = function () {
  Sheets.closeAll(true);
  const [title] = IOS_SHEET[LANG];
  Dialog.open({ title: title.replace('{a}', t('app.name')), body: t('plist.NSLocationWhenInUseUsageDescription'),
    extra: h('p', { class: 'small dim', lang: 'en' }, 'Prototype: stands in for the iPhone\'s Settings.'),
    buttons: [{ label: IOS_SHEET[LANG][2], kind: 'go', run: () => {
      ST.location = 'granted';
      const [x, y] = ST.hero;
      if (!EXPLORED.has(x, y)) { EXPLORED.disc(x, y, 48, true); ST.ops.push({ t: 'dot', x, y, r: 50 }); }
      save(); Hud.ribbon(null, { force: true }); Hud.update(); MapView.follow = true; MapView.glide(x, y); haptic('done'); Sound.play('ui.done');
    } }, { label: IOS_SHEET[LANG][3], kind: 'paper' }] });
};
Screens.findCity = function () {
  Sheets.push({ title: t('city.title'), size: 'tall', build: body => {
    const input = h('input', { type: 'search', placeholder: t('city.placeholder'), 'aria-label': t('city.placeholder') });
    const list = h('div', null);
    const draw = () => {
      list.innerHTML = '';
      const q = input.value.trim();
      if (['vancouver', 'バンクーバー', 'ばんくーばー', 'ヴァンクーバー'].some(n => n.startsWith(q.toLowerCase()))) {
        list.append(h('button', { class: 'listrow', type: 'button', onclick: () => { haptic('tap'); MapView.letGo(); Sheets.closeAll(true); haptic('settle'); Wipe.run(() => { MapView.follow = false; MapView.centerOn(HERO_START[0], HERO_START[1]); }); } }, h('span', { class: 'main' }, 'Vancouver'), h('span', { class: 'chev', 'aria-hidden': 'true' }, '>')));
      } else list.append(h('h3', { role: 'status' }, t('search.empty.title', { query: q })));
    };
    input.addEventListener('input', draw);
    body.append(input, h('h3', null, t('city.launch')), list, h('p', { class: 'small dim' }, t('city.elsewhere')));
    draw();
  } });
};

/* ---------- things on the map ---------- */
Screens.openTarget = function (q) {
  Hud.ribbon(null);
  switch (q.kind) {
    case 'story': haptic('settle'); Screens.story(q.id); break;
    case 'secret': Sound.play('fog.tap'); haptic('squish'); Hud.ribbon(t('story.hint'), { ms: 2800, force: true }); break;
    case 'cafe': haptic('settle'); Screens.place(placeById(q.id)); break;
    case 'quest': haptic('settle'); Screens.quest(); break;
    case 'fire': haptic('settle'); Screens.fire(q.id); break;
    case 'pin': haptic('settle'); Screens.pin(q.id); break;
    case 'hero': haptic('pet'); Sound.play('hero.hey'); MapView.hero.waveUntil = now() + 700;
      clearTimeout(Screens.pendingWardrobe);
      Screens.pendingWardrobe = setTimeout(() => { if (!MapView.cardOpen) Screens.wardrobe(); }, Motion.calm ? 0 : 420); break;
    case 'pet':
      haptic('pet');
      if (!Screens.lastBark || now() - Screens.lastBark > 2500) { Screens.lastBark = now(); Sound.play('pet.voice', { species: ST.pet.sp }); }   // not on every tap
      MapView.pet.override = 'happy'; MapView.pet.until = now() + 600;
      if (!MapView.lastHeart || now() - MapView.lastHeart > 2000) { MapView.lastHeart = now(); MapView.addFx('fx.heart', MapView.pet.x, MapView.pet.y - 14, 800); }
      break;
  }
};
const whereFrom = (x, y) => {
  const [fx, fy] = ST.location === 'denied' ? [MapView.cam.x, MapView.cam.y] : [MapView.hero.x, MapView.hero.y];
  return { distance: fmtDist(Math.hypot(x - fx, y - fy)), direction: t('direction.' + directionKey(fx, fy, x, y)), m: Math.hypot(x - fx, y - fy) };
};
function placeById(id) {
  const c = cafes().find(c => c.id === id);
  if (c) return { id, name: c.name, x: c.x, y: c.y, cat: 'cafe', icon: 'marker.cafe' };
  const l = DATA.data.landmarks.find(l => l.id === id);
  if (l) return { id, name: l.name, x: l.x, y: l.y, cat: 'historic', icon: 'marker.landmark' };
  const p = DATA.data.parks.find(p => p[2] === id);
  if (p) return { id, name: p[2], x: p[0], y: p[1], cat: 'park', icon: 'marker.spot' };
  const names = DATA.data.names.filter(n => n[2] === id);
  if (names.length) {
    const h_ = MapView.hero;
    const n = names.slice().sort((a, b) => Math.hypot(a[0] - h_.x, a[1] - h_.y) - Math.hypot(b[0] - h_.x, b[1] - h_.y))[0];
    return { id, name: n[2], x: n[0], y: n[1], cat: null, icon: 'marker.spot' };
  }
  return null;
}
/** slide the map so a marker stays above the card that answers it */
function keepAbove(x, y) {
  const [sx, sy] = MapView.toScreen(x, y);
  if (sy > MapView.cssH * .34 || sy < 130 || sx < 40 || sx > MapView.cssW - 40) {
    MapView.borrow();                                        // handed back when the card closes
    MapView.follow = false;
    MapView.glide(x, y, MapView.cssH * .24);
  }
}
const iconHead = name => () => { const c = canvasEl(renderSprite(DATA.icons, name, 0), 2); return c; };
function reportLink(name) {
  const subject = t('report.subject', { name });
  return h('a', { class: 'textbtn left', href: 'mailto:?subject=' + encodeURIComponent(subject), onclick: () => { haptic('done'); Sound.play('ui.done'); } }, t('place.report'));
}

Screens.story = function (id) {
  const s = storyById(id);
  const st = ST.stories[id] || (ST.stories[id] = {});
  const firstStamp = st.visited && !st.stamped;
  st.read = true;
  if (st.visited) st.stamped = true;
  save();
  keepAbove(s.x, s.y - (id === 'clock' ? 40 : 8));
  const content = body => {
    const cv = makeCanvas(96, 32), g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(MapView.base(), s.x - 48, s.y - (id === 'clock' ? 30 : 22), 96, 32, 0, 0, 96, 32);
    cv.className = 'preview story-pic';
    body.append(cv, h('p', { lang: 'en' }, s.text));
    if (LANG !== 'en-US' && LANG !== 'en-CA') body.append(h('p', { class: 'small dim' }, t('story.otherLanguage')));
    if (st.visited) body.append(h('div', { class: 'stamp' + (firstStamp ? ' drop' : '') }, ic('icon.check', 2), h('span', null, t('story.foundInPerson', { date: fmtDate(st.found || Date.now()) }))));
    else body.append(h('p', { class: 'small dim' }, t('story.notFound')));
    body.append(h('p', { class: 'small' }, t('story.source', { source: s.source })),
      h('div', { class: 'row between wrap' }, h('a', { class: 'textbtn left auto', href: s.url, target: '_blank', rel: 'noopener noreferrer' }, t('story.viewSource')),
        h('a', { class: 'textbtn left auto', href: 'mailto:?subject=' + encodeURIComponent(t('report.subject', { name: s.id })) }, t('story.report'))),
      h('p', { class: 'small dim' }, t('report.note')));
  };
  Sheets.open({ title: s.title, size: 'medium', expand: true, icon: iconHead('marker.story'), build: (body, foot) => {
    content(body);
    foot.append(button(t('story.keepWalking'), 'go', () => { haptic('tap'); Sheets.closeAll(); }));
  } });
  if (firstStamp) setTimeout(() => { haptic('thunk'); Sound.play('stamp'); }, 420);
};

Screens.place = function (p, push) {
  if (!p) return;
  keepAbove(p.x, p.y);
  const spec = { title: p.name, size: 'medium', icon: iconHead(p.icon), build: body => {
    const w = whereFrom(p.x, p.y);
    const seen = EXPLORED.has(p.x, p.y), stamped = ST.cafes[p.id] && ST.cafes[p.id].stamped;
    body.append(h('p', null, p.cat ? t('place.summary', { category: t('place.category.' + p.cat), distance: w.distance, direction: w.direction }) : `${w.distance} ${w.direction}`),
      h('p', { class: 'small dim' }, stamped ? t('place.visited', { date: fmtDate(stamped) }) : seen ? t('place.notVisited') : t('place.underClouds')));
    const saved = ST.pins.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 3);
    body.append(button(saved ? t('place.saved') : t('place.savePin'), saved ? 'paper' : 'go', () => {
      if (saved) return;
      ST.pins.push({ id: 'p' + Date.now(), x: p.x, y: p.y, type: p.cat === 'cafe' ? 'cafe' : 'memory', name: p.name, note: '', private: false, date: Date.now() });
      save(); haptic('thunk'); Sound.play('pin.drop'); Sheets.refresh();
    }, { icon: saved ? ic('icon.check', 2) : null }),
    textButton(t('place.lightCampfire'), () => lightFire(p.x, p.y, p.name), { left: true }),
    reportLink(p.name), h('p', { class: 'small dim' }, t('report.note')), h('p', { class: 'small dim' }, t('place.source')));
  } };
  if (push) Sheets.push(spec); else Sheets.open(spec);
};

function lightFire(x, y, place, name) {
  if (ST.fires.some(f => Math.hypot(f.x - x, f.y - y) < 14)) { Screens.jump(ST.fires.find(f => Math.hypot(f.x - x, f.y - y) < 14)); return; }
  if (ST.fires.length >= 5) { haptic('nope'); Sound.play('ui.nope'); Dialog.open({ title: t('campfire.tooMany.title'), body: t('campfire.tooMany.body') }); return; }
  const fire = { id: 'f' + Date.now(), x: Math.round(x) + 12, y: Math.round(y) + 4, place: streetAt(x, y, 120) || place, name: name || null, visits: 1, private: false, litAt: 0 };
  ST.fires.push(fire); save();
  MapView.letGo(); Sheets.closeAll(true);
  MapView.follow = false;
  MapView.glide(fire.x, fire.y).then(() => {
    fire.litAt = now(); haptic('kindle'); Sound.play('camp.kindle'); MapView.dirty = true;
    if (Walk.active()) setTimeout(() => { if (!MapView.cardOpen && Walk.active()) MapView.recenter(); }, 1600);
  });
}
Screens.jump = function (f) {
  MapView.letGo(); MapView.route = null; Sheets.closeAll(true);
  if (MapView.atlas) MapView.leaveAtlas();
  haptic('tap');
  Wipe.run(() => { MapView.follow = false; MapView.centerOn(f.x, f.y - 8); Hud.update(); }).then(() => { haptic('settle'); Hud.ribbon(t('ribbon.viewing', { place: fireName(f) }), { ms: 4500, force: true }); });
};
Screens.fire = function (id) {
  const f = ST.fires.find(q => q.id === id);
  if (!f) return;
  keepAbove(f.x, f.y);
  let renaming = false;
  Sheets.open({ title: fireName(f), size: 'medium', icon: () => canvasEl(renderSprite(DATA.icons, 'campfire.lit', 0), 2), build: (body, foot, entry) => {
    entry.h2.lastChild.textContent = fireName(f);
    body.append(h('p', null, tn('campfire.visits', f.visits)));
    body.append(button(t('campfire.jump'), 'go', () => Screens.jump(f)));
    if (renaming) {
      const input = h('input', { type: 'text', value: fireName(f), 'aria-label': t('common.rename'), maxlength: '24' });
      const ok = () => { f.name = input.value.trim() || null; renaming = false; save(); haptic('tick'); Sound.play('ui.tick'); Sheets.refresh(); };
      input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) ok(); });
      body.append(h('div', { class: 'row' }, input, button(t('common.save'), 'go', ok, { small: true })));
    } else body.append(textButton(t('common.rename'), () => { renaming = true; Sheets.refresh(); }, { left: true }));
    const home = !!f.home;                                     // home is always left out, so its switch cannot move
    const add = (...kids) => body.append(...kids.filter(Boolean));
    add(toggle(t('place.keepPrivate'), home || f.private, v => { f.private = v; save(); setTimeout(() => Sheets.refresh(), 90); }, { locked: home }),
      textButton(t('campfire.putOut'), () => {
        const i = ST.fires.indexOf(f);
        ST.fires.splice(i, 1); save();
        Sheets.closeAll(true); haptic('settle'); Sound.play('camp.out');
        Hud.ribbon(t('campfire.putOut.done'), { ms: 6000, force: true, action: t('common.undo'), run: () => { ST.fires.splice(i, 0, f); save(); MapView.dirty = true; } });
        MapView.dirty = true;
      }, { left: true }),
      home || f.private ? h('p', { class: 'small dim' }, t('campfire.privacy')) : null);
  } });
};

Screens.pin = function (id) {
  const p = ST.pins.find(q => q.id === id);
  if (!p) return;
  keepAbove(p.x, p.y);
  Sheets.open({ title: p.name || t('pin.type.' + p.type), size: 'medium', icon: iconHead(p.type === 'home' ? 'marker.home' : p.type === 'cafe' ? 'marker.cafe' : 'marker.memory'), build: body => {
    const w = whereFrom(p.x, p.y);
    body.append(h('p', null, `${t('pin.type.' + p.type)} - ${w.distance} ${w.direction}`));
    if (p.note) body.append(h('div', { class: 'panel' }, h('p', null, p.note)));
    if (p.type === 'home') body.append(h('p', { class: 'small dim' }, t('pin.home.note')));
    body.append(textButton(t('place.lightCampfire'), () => lightFire(p.x, p.y, p.name, p.type === 'home' ? t('pin.type.home') : null), { left: true }),
      toggle(t('place.keepPrivate'), p.private || p.type === 'home', v => { p.private = v; save(); }, { locked: p.type === 'home' }),
      h('div', { class: 'row' }, button(t('pin.edit'), 'paper', () => Screens.newPin(p.x, p.y, p)), button(t('common.delete'), 'warn', () => {
        Dialog.confirm(t('pin.delete.title'), '', t('common.delete'), () => { ST.pins.splice(ST.pins.indexOf(p), 1); save(); Sound.play('pin.lift'); Sheets.closeAll(true); MapView.dirty = true; });
      })));
  } });
};

/** private pins: nothing leaves the phone */
Screens.newPin = function (x, y, existing) {
  const d = existing ? { type: existing.type, name: existing.name, note: existing.note } : { type: 'memory', name: '', note: '' };
  const start = JSON.stringify(d);
  let saved = false;
  const marker = () => d.type === 'home' ? 'marker.home' : d.type === 'cafe' ? 'marker.cafe' : 'marker.memory';
  keepAbove(x, y);
  Sheets.open({ title: existing ? t('pin.edit') : t('pin.new'), size: 'medium', expand: true, icon: iconHead('marker.memory'),
    onClose: () => { MapView.draftPin = null; MapView.dirty = true; },
    guard: proceed => {
      if (saved || JSON.stringify(d) === start) return false;
      Dialog.confirm(t('pin.discard.title'), '', t('fix.discard.confirm'), proceed, t('fix.discard.keep'));
      return true;
    },
    build: (body, foot) => {
      MapView.draftPin = existing ? null : { x, y, name: marker() };
      body.append(seg(['home', 'cafe', 'memory'].map(v => ({ v, label: t('pin.type.' + v) })), d.type, v => { d.type = v; Sheets.refresh(); }, t('pin.new')));
      const name = h('input', { type: 'text', value: d.name, 'aria-label': t('pin.name.label'), maxlength: '40', oninput: e => { d.name = e.target.value; } });
      const note = h('textarea', { 'aria-label': t('pin.note.label'), placeholder: t('pin.note.placeholder'), maxlength: '200', oninput: e => { d.note = e.target.value; } });
      note.value = d.note;
      body.append(h('div', { class: 'field' }, h('label', null, t('pin.name.label')), name), h('div', { class: 'field' }, h('label', null, t('pin.note.label')), note),
        h('p', { class: 'small' }, t('pin.private')));
      if (d.type === 'home') body.append(h('p', { class: 'small dim' }, t('pin.home.note')));
      if (!existing) body.append(h('p', { class: 'small dim' }, t('pin.discardNote')));
      foot.append(button(t('common.save'), 'go', () => {
        saved = true;
        if (existing) Object.assign(existing, d, { private: existing.private || d.type === 'home' });
        else ST.pins.push({ id: 'p' + Date.now(), x: Math.round(x), y: Math.round(y), type: d.type, name: d.name.trim(), note: d.note.trim(), private: d.type === 'home', date: Date.now() });
        save(); haptic('thunk'); Sound.play('pin.drop'); Sheets.closeAll(true); MapView.dirty = true;
      }));
    } });
};

/* ---------- walk recap ---------- */
function walkMap(path, opts = {}) {
  const xs = path.map(p => p[0]), ys = path.map(p => p[1]);
  const cols = Math.floor((Math.min(MapView.cssW, 430) - (document.body.classList.contains('framed') ? 60 : 48)) / 2), rows = 82;
  const cell = Math.max(2, (Math.max(...xs) - Math.min(...xs) + 90) / cols, (Math.max(...ys) - Math.min(...ys) + 90) / rows);
  const x0 = (Math.max(...xs) + Math.min(...xs)) / 2 - cols * cell / 2, y0 = (Math.max(...ys) + Math.min(...ys)) / 2 - rows * cell / 2;
  const night = MapView.time === 'night';
  const plan = planArt(x0, y0, cell, cols, rows, EXPLORED, night);
  const cv = makeCanvas(cols * 2, rows * 2);
  cv.className = 'replay'; cv.setAttribute('aria-hidden', 'true');
  cv.style.width = cols * 2 + 6 + 'px';
  const g = cv.getContext('2d');
  const at = q => [Math.round((q.x - x0) / cell * 2), Math.round((q.y - y0) / cell * 2)];
  const square = (q, size, colour) => { const [a, b] = at(q); g.fillStyle = hexOf(colour); g.fillRect(a - (size >> 1), b - (size >> 1), size, size); };
  const draw = frac => {
    g.imageSmoothingEnabled = false;
    g.drawImage(plan, 0, 0, cv.width, cv.height);
    const P = makePath(path), upto = P.total * frac, step = cell / 2;
    for (let d = 0; d <= upto; d += step) square(P.at(d), 8, 'ink.0');
    for (let d = 0; d <= upto; d += step) square(P.at(d), 4, 'gold.hi');
    square(P.at(0), 10, 'ink.0'); square(P.at(0), 6, 'paper.white');
    const [ex, ey] = at(P.at(upto));
    g.drawImage(composeHero(ST.look, 'down', 'idle', 0), 4, 4, 17, 17, ex - 17, ey - 24, 34, 34);
  };
  if (opts.animate && !Motion.calm) {
    const t0 = now() + 250;
    const step = () => { const p = clamp((now() - t0) / 1100, 0, 1); draw(p); if (p < 1) requestAnimationFrame(step); };
    step();
    cv.addEventListener('click', () => draw(1));
  } else draw(1);
  return cv;
}
const mapCredit = () => h('p', { class: 'mapcredit' }, t('map.attribution'));
function foundRow(res) {
  const row = h('div', { class: 'row wrap' });
  if (res.stories.length) row.append(h('span', { class: 'row' }, canvasEl(renderSprite(DATA.icons, 'marker.story', 0), 2), tn('recap.foundStories', res.stories.length)));
  if (res.spots) row.append(h('span', { class: 'row' }, canvasEl(renderSprite(DATA.icons, 'marker.cafe', 0), 2), tn('recap.foundSpots', res.spots)));
  return row.children.length ? row : null;
}
Screens.recap = function (res, forceFull) {
  if (res.short) {
    Sheets.open({ title: t('recap.tooShort.title'), size: 'low', build: (body, foot) => {
      body.append(h('p', null, t('recap.tooShort.body')));
      foot.append(button(t('common.done'), 'go', () => Sheets.closeAll()));
    } });
    return;
  }
  let full = forceFull || ST.walkCount <= 3 || res.questDone;
  const celebrate = () => {
    if (!res.questDone) return;
    haptic('cheer'); Sound.play('quest.fanfare');
    setTimeout(() => Sound.play('stamp'), 240);
    ST.questStamps = (ST.questStamps || 0) + 1; save();
  };
  Sheets.open({ title: t('recap.title'), size: full ? 'tall' : 'low', icon: () => ic('icon.walk', 2), build: (body, foot, entry) => {
    entry.el.className = 'sheet win ' + (full ? 'tall' : 'low');
    const saved = res.hidden >= 10;                          // new streets walked past the free distance
    const headline = res.newD >= 10 ? t('recap.newStreets', { distance: fmtDist(res.newD) }) : saved ? t('ribbon.demoSaved') : t('recap.noNew.title');
    if (full) {
      if (res.questDone) {
        const banner = h('div', { class: 'banner', onclick: e => e.currentTarget.remove() }, h('div', { class: 'big' }, t('quest.done.title')), h('p', { class: 'small' }, t('quest.done.body')), h('p', { class: 'small' }, t('quest.crown')));
        const cols = ['gold.mid', 'paper.white', 'violet.mid', 'mint.mid'];    // down the two sides only, never over the words
        for (let i = 0; i < 16; i++) banner.append(h('i', { class: 'confetti', style: `left:${i % 2 ? 91 + (i * 5) % 7 : 1 + (i * 5) % 7}%;background:${hexOf(cols[i % 4])};animation-delay:${(i % 8) * 70}ms` }));
        body.append(banner);
      }
      if (res.path && res.path.length > 1) body.append(walkMap(res.path, { animate: !entry.shown }), mapCredit());
    }
    entry.shown = true;
    body.append(h('div', { class: 'big' }, headline));
    if (saved) body.append(h('p', null, t('recap.demoSaved', { distance: fmtDist(res.hidden) })));
    else if (res.newD < 10) body.append(h('p', null, t('recap.noNew.body')));
    if (full) {
      body.append(h('p', null, t('recap.areaChange', { area: AREAS[res.area].name, before: fmtPct(res.before), after: fmtPct(res.after) })),
        h('div', { class: 'row between wrap panel', style: 'flex-direction:row' }, h('span', null, `${t('recap.distance')} ${fmtDist(res.dist)}`), h('span', null, `${t('recap.time')} ${fmtMin(res.min)}`)));
    }
    const found = foundRow(res);
    if (found) body.append(found);
    if (!full) {
      body.append(textButton(t('recap.more'), () => { full = true; haptic('tick'); Sheets.refresh(); }));
    } else {
      if (ST.quest.type === 'newStreets') body.append(h('div', null, h('p', { class: 'small' }, t('recap.questProgress', { done: fmtDist(ST.quest.done), total: fmtDist(ST.quest.goal) })), bar(ST.quest.done / ST.quest.goal)));
      if (ST.levels && res.levelUp) body.append(h('p', { class: 'row' }, ic('star', 2), t('recap.levelUp', { level: res.levelUp })));
      if (res.fire) { const f = ST.fires.find(q => q.id === res.fire); if (f) body.append(h('button', { class: 'listrow', type: 'button', onclick: () => Screens.jump(f) }, canvasEl(renderSprite(DATA.icons, 'campfire.lit', 0), 2), h('span', { class: 'main' }, t('recap.campfire', { place: f.place })))); }
      if (!ST.owned.includes('app')) {
        if (freeLeft() > 0) body.append(h('p', { class: 'small dim' }, t('recap.freeLeft', { distance: fmtDist(freeLeft()) })));
        else body.append(button(t('satchel.unlock'), 'paper', () => Screens.unlock(true)));
      }
      body.append(button(t('recap.postcard'), 'paper', () => { haptic('tap'); Screens.postcard(); }, { icon: ic('icon.camera', 2) }));
      // the quiet part, after the reward: offers and repairs
      const quiet = h('div', { class: 'quiet' });
      if (res.stories.length && !ST.storyOffered) quiet.append(toggle(t('recap.storyOffer'), ST.storyAlerts, v => { ST.storyAlerts = v; ST.storyOffered = true; save(); }));
      if ((ST.walkCount === 2 || ST.walkCount === 10) && !ST.auto) quiet.append(toggle(t('auto.row'), false, (v, apply) => {
        if (!v) { ST.auto = false; save(); return true; }
        autoExplain(apply); return false;
      }));
      quiet.append(textButton(t('recap.fix'), () => Screens.fix(), { left: true }));
      body.append(quiet);
    }
    foot.append(button(t('common.done'), 'go', () => { haptic('tap'); Sheets.closeAll(); MapView.recenter(); }));
  } });
  if (res.fire) { const f = ST.fires.find(q => q.id === res.fire); if (f) f.litAt = 0; }
  setTimeout(() => Sound.play('recap.done'), 120);
  if (res.questDone) setTimeout(celebrate, 500);
  if (res.newD >= 0) MapView.follow = true;
};

/* ---------- Fix the map: put clouds back with one finger ---------- */
Screens.fix = function () {
  MapView.letGo(); MapView.route = null;
  Sheets.closeAll(true); Hud.ribbon(null, { force: true });
  if (MapView.atlas) MapView.leaveAtlas();
  if (!ST.walks.length) { Hud.ribbon(t('fix.none'), { ms: 3000 }); return; }
  clearScreens();
  haptic('tap'); Sound.play('card.open');
  MapView.follow = false;
  const strokes = [];
  let current = null, lastStroke = 0, lastBuzz = 0;
  const redo = () => {
    rebuildExplored(); MapView.explored = EXPLORED;
    for (const s of strokes) for (const [x, y] of s) EXPLORED.erase(x, y, 16);
    MapView.dirty = true;
  };
  const leave = keep => {
    MapView.paint = MapView.paintEnd = MapView.paintAbort = null;
    if (keep) for (const s of strokes) for (const [x, y] of s) ST.ops.push({ t: 'erase', x, y, r: 16 });
    rebuildExplored(); MapView.explored = EXPLORED;
    clearScreens(); hudMode(false); save(); Hud.update();
    MapView.recenter();
  };
  MapView.paint = (x, y) => {
    if (!current) { current = []; strokes.push(current); }
    const last = current[current.length - 1];
    if (last && Math.hypot(last[0] - x, last[1] - y) < 6) return;
    current.push([Math.round(x), Math.round(y)]);
    EXPLORED.erase(x, y, 16);
    if (now() - lastStroke > 250) { lastStroke = now(); Sound.play('ui.tick'); }
    if (now() - lastBuzz > 125) { lastBuzz = now(); haptic('tick'); }
    MapView.dirty = true;
  };
  MapView.paintEnd = () => { current = null; };
  MapView.paintAbort = () => { if (current) { strokes.pop(); current = null; redo(); } };   // it was two fingers after all
  hudMode(true);
  const el = screen('clear');
  el.style.cssText = 'justify-content:space-between;padding:calc(var(--safe-top) + 6px) 9px calc(var(--safe-bottom) + 54px)';
  const top = h('div', { style: 'display:flex;flex-direction:column;gap:6px' },
    h('div', { class: 'row between' },
      button(t('common.cancel'), 'paper', () => {
        if (!strokes.length) { Sound.play('card.close'); leave(false); return; }
        Dialog.confirm(t('fix.discard.title'), '', t('fix.discard.confirm'), () => leave(false), t('fix.discard.keep'));
      }, { small: true }),
      button(t('common.done'), 'go', () => { haptic('done'); Sound.play('ui.done'); leave(true); }, { small: true })),
    h('div', { class: 'win' }, h('h3', null, t('fix.title')), h('p', { class: 'small' }, t('fix.hint.erase'))));
  const undo = button(t('common.undo'), 'paper', () => {
    if (!strokes.length) return;
    strokes.pop(); haptic('tap'); Sound.play('ui.tap');
    redo();
  });
  el.append(top, undo);
};
