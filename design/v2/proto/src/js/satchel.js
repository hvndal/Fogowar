/* The Satchel: search, nearby, journal, weekly quest, places, wardrobe, postcard, unlock, settings. */
function listRow({ icon, main, sub, onclick, chev = true, aria }) {
  return h(onclick ? 'button' : 'div', { class: 'listrow', type: onclick ? 'button' : null, onclick, 'aria-label': aria },
    icon || null, h('span', { class: 'main' }, h('span', null, main), sub ? (typeof sub === 'string' ? h('span', { class: 'sub' }, sub) : sub) : null),
    onclick && chev ? h('span', { class: 'chev', 'aria-hidden': 'true' }, '>') : null);
}
const spriteIcon = (name, scale = 2) => canvasEl(renderSprite(DATA.icons, name, 0), scale);
const iconSm = name => canvasEl(renderSprite(DATA.icons, name, 0), 2);
const tap = fn => () => { haptic('tap'); fn(); };

function questText() {
  const q = ST.quest;
  if (q.type === 'story') return t('quest.type.story');
  if (q.type === 'area') return t('quest.type.area', { area: 'Chinatown' });
  if (q.type === 'food') return tn('quest.type.food', q.goal);
  return t('quest.type.newStreets', { distance: fmtDist(q.goal) });
}
const questValues = () => ST.quest.type === 'newStreets' ? { done: fmtDist(ST.quest.done), total: fmtDist(ST.quest.goal) } : { done: fmtNum(ST.quest.done), total: fmtNum(ST.quest.goal) };

function stampList() {
  const areas = AREAS.map((a, i) => ({ name: a.name, got: EXPLORED.pct(i) > .02, icon: a }));
  const parks = DATA.data.parks.filter(p => p[2].length < 30).slice(0, 9).map(p => ({ name: p[2], got: EXPLORED.has(p[0], p[1]), icon: 'tree' }));
  const food = cafes().map(c => ({ name: c.name, got: !!(ST.cafes[c.id] && ST.cafes[c.id].stamped), icon: 'marker.cafe' }));
  const spots = STORIES.map(s => ({ name: s.title, got: !!(ST.stories[s.id] && ST.stories[s.id].stamped), icon: 'marker.story' }));
  const quests = Array.from({ length: 4 }, (_, i) => ({ name: t('quest.done.title'), got: i < (ST.questStamps || 0), icon: 'marker.quest' }));
  return [['journal.group.areas', areas], ['journal.group.parks', parks], ['journal.group.food', food], ['journal.group.spots', spots], ['journal.group.quests', quests]];
}
/** each area's stamp is a little plan of its own streets; parks get a tree */
function stampArt(icon) {
  if (typeof icon === 'object') return canvasEl(planArt(icon.c[0] - 144, icon.c[1] - 144, 12, 24, 24, EXPLORED, false), 2);
  return icon === 'tree' ? canvasEl(renderSprite(DATA.props, 'tree.maple.s', 0), 2) : spriteIcon(icon, 2);
}
const stampCount = () => stampList().reduce((n, [, l]) => n + l.filter(s => s.got).length, 0);

Screens.satchel = function () {
  if (!ST.satchelOpened) { ST.satchelOpened = true; save(); const tip = $('.tip', $('#walkrow')); if (tip) tip.remove(); }
  Sheets.open({ title: t('satchel.title'), size: 'medium', expand: true, icon: () => ic('bag', 2), build: body => {
    if (ST.location === 'denied') body.append(listRow({ main: t('noLocation.settings'), onclick: tap(() => Screens.turnLocationOn()) }));
    body.append(px(h('button', { class: 'btn', type: 'button', style: 'justify-content:flex-start;font-size:var(--f2)', onclick: tap(() => Screens.search()) }, ic('icon.search', 2), h('span', null, t('satchel.search'))), 'paper'));
    const q = ST.quest;
    body.append(listRow({ icon: spriteIcon('marker.quest'), main: t('satchel.quest'), onclick: tap(() => Screens.quest(true)),
      sub: h('span', { class: 'sub', style: 'display:flex;flex-direction:column;gap:3px' }, h('span', null, questText()), bar(q.done / q.goal), h('span', null, q.completed ? t('quest.done.title') : t('quest.progress', questValues()))) }));
    // campfires are pictures you can jump to
    body.append(listRow({ main: t('satchel.places'), onclick: tap(() => Screens.places()) }));
    const fires = h('div', { class: 'fires' });
    ST.fires.forEach(f => fires.append(h('button', { type: 'button', onclick: () => Screens.jump(f) }, spriteIcon('campfire.lit'), h('span', null, fireName(f)))));
    ST.pins.slice(0, 2).forEach(p => fires.append(h('button', { type: 'button', onclick: () => { MapView.letGo(); Sheets.closeAll(true); Wipe.run(() => { MapView.follow = false; MapView.centerOn(p.x, p.y); }).then(() => Screens.pin(p.id)); } }, spriteIcon(p.type === 'home' ? 'marker.home' : p.type === 'cafe' ? 'marker.cafe' : 'marker.memory'), h('span', null, p.name || t('pin.type.' + p.type)))));
    if (fires.children.length) body.append(fires);
    const n = stampCount();
    body.append(listRow({ icon: ic('icon.journal', 2), main: t('satchel.journal'), sub: tn('satchel.stampCount', n), onclick: tap(() => Screens.journal()) }));
    const got = stampList().flatMap(([, l]) => l.filter(s => s.got)).slice(0, 6);
    body.append(h('div', { class: 'stamps', style: 'grid-template-columns:repeat(6,1fr)' }, Array.from({ length: 6 }, (_, i) => h('div', { class: 'slot' + (got[i] ? '' : ' empty'), style: 'min-height:48px' }, got[i] ? stampArt(got[i].icon) : null))));
    body.append(listRow({ icon: ic('icon.search', 2), main: t('satchel.nearby'), onclick: tap(() => Screens.nearby()) }),
      listRow({ icon: ic('icon.layers', 2), main: t('satchel.myCity'), onclick: () => { haptic('tap'); Sheets.closeAll(true); MapView.openAtlas(); } }),
      listRow({ icon: ic('icon.camera', 2), main: t('satchel.postcard'), onclick: tap(() => Screens.postcard(true)) }),
      listRow({ icon: ic('icon.wardrobe', 2), main: t('satchel.wardrobe'), onclick: tap(() => Screens.wardrobe(true)) }));
    if (!ST.owned.includes('app')) body.append(listRow({ icon: ic('icon.lock', 2), main: t('satchel.unlock'), sub: t('satchel.freeLeft', { distance: fmtDist(freeLeft()) }), onclick: tap(() => Screens.unlock(true)) }));
    body.append(listRow({ icon: ic('icon.settings', 2), main: t('satchel.settings'), onclick: tap(() => Screens.settings(true)) }));
  } });
};
/** push when the satchel (or another card) is open, else open fresh */
const card = (spec, push) => push && Sheets.stack.length ? Sheets.push(spec) : Sheets.open(spec);

/* ---------- search ---------- */
function searchIndex() {
  const out = [];
  ST.pins.forEach(p => out.push({ g: 'yours', name: p.name || t('pin.type.' + p.type), x: p.x, y: p.y, icon: 'marker.memory', open: () => Screens.pin(p.id) }));
  ST.fires.forEach(f => out.push({ g: 'yours', name: fireName(f), x: f.x, y: f.y, icon: 'campfire.lit', open: () => Screens.fire(f.id) }));
  STORIES.forEach(s => {
    const known = storyFound(s.id) || ST.location === 'denied';
    out.push({ g: 'stories', name: known ? s.title : t('marker.hidden'), match: s.title + ' ' + s.text, x: s.x, y: s.y, icon: known ? 'marker.story' : 'marker.secret', open: () => Screens.story(s.id) });
  });
  cafes().forEach(c => out.push({ g: 'spots', name: c.name, x: c.x, y: c.y, icon: 'marker.cafe', under: !EXPLORED.has(c.x, c.y), open: () => Screens.place(placeById(c.id)) }));
  DATA.data.landmarks.forEach(l => out.push({ g: 'spots', name: l.name, x: l.x, y: l.y, icon: 'marker.landmark', under: !EXPLORED.has(l.x, l.y), open: () => Screens.place(placeById(l.id)) }));
  DATA.data.parks.forEach(p => out.push({ g: 'streets', name: p[2], x: p[0], y: p[1], icon: 'marker.spot', under: !EXPLORED.has(p[0], p[1]), open: () => Screens.place(placeById(p[2])) }));
  const seen = new Set();
  DATA.data.names.forEach(n => { if (seen.has(n[2])) return; seen.add(n[2]); const p = placeById(n[2]); out.push({ g: 'streets', name: n[2], x: p.x, y: p.y, icon: null, open: () => Screens.place(placeById(n[2])) }); });
  AREAS.forEach(a => out.push({ g: 'streets', name: a.name, x: a.c[0], y: a.c[1], icon: null, open: null }));
  return out;
}
function goTo(item) {
  ST.recent = [item.name].concat((ST.recent || []).filter(n => n !== item.name)).slice(0, 4); save();
  MapView.letGo(); MapView.route = null; Sheets.closeAll(true);
  if (MapView.atlas) MapView.leaveAtlas();
  haptic('tap');
  Wipe.run(() => { MapView.follow = false; MapView.centerOn(item.x, item.y, MapView.cssH * .2); Hud.update(); }).then(() => { if (item.open) item.open(); });
}
Screens.search = function () {
  card({ title: t('satchel.search'), size: 'tall', icon: () => ic('icon.search', 2), build: body => {
    const input = h('input', { type: 'search', placeholder: t('satchel.search'), 'aria-label': t('satchel.search'), autocomplete: 'off' });
    const results = h('div', { style: 'display:flex;flex-direction:column;gap:6px' });
    const index = searchIndex();
    const row = it => {
      const w = whereFrom(it.x, it.y);
      return listRow({ icon: it.icon ? spriteIcon(it.icon, it.icon === 'campfire.lit' ? 1 : 2) : null, main: it.name, sub: `${w.distance} ${w.direction}` + (it.under ? ' - ' + t('place.underClouds') : ''), onclick: () => goTo(it) });
    };
    const draw = () => {
      results.innerHTML = '';
      const q = input.value.trim().toLowerCase();
      if (!q) {
        if ((ST.recent || []).length) {
          results.append(h('div', { class: 'row between' }, h('h3', null, t('search.recent')), h('button', { class: 'textbtn', style: 'width:auto', type: 'button', onclick: () => { ST.recent = []; save(); draw(); } }, t('search.clear'))));
          ST.recent.forEach(n => { const it = index.find(i => i.name === n); if (it) results.append(row(it)); });
        }
        return;
      }
      if (ST.location === 'denied') results.append(h('p', { class: 'small dim' }, t('search.fromCenter')));
      let total = 0;
      for (const [g, key] of [['yours', 'search.section.yours'], ['stories', 'search.section.stories'], ['spots', 'search.section.spots'], ['streets', 'search.section.streets']]) {
        const found = index.filter(i => i.g === g && ((i.match || i.name).toLowerCase().includes(q)))
          .sort((a, b) => whereFrom(a.x, a.y).m - whereFrom(b.x, b.y).m).slice(0, 5);
        if (!found.length) continue;
        total += found.length;
        results.append(h('h3', null, t(key)), ...found.map(row));
      }
      if (!total) {
        const pet = petSprite(ST.pet.sp, ST.pet.coat, 'sniff', 'down', 0).img;
        const c = canvasEl(pet, 4); c.style.margin = '6px auto';
        results.append(c, h('h3', { class: 'center' }, t('search.empty.title', { query: input.value.trim() })), h('p', { class: 'small center' }, t('search.empty.body')));
      }
    };
    input.addEventListener('input', draw);
    body.append(input, h('p', { class: 'small dim' }, t('search.scope.city', { city: 'Vancouver' })), results);
    draw();
  } }, true);
  const field = $('.sheet:not(.under):not(.leaving) input[type=search]');   // ready to type, no second reach to the top
  if (field) field.focus({ preventScroll: true });
};

/* ---------- nearby: the map as a list ---------- */
let nearbyFilter = 'all';
Screens.nearby = function () {
  card({ title: t('nearby.title'), size: 'tall', build: (body, foot) => {
    const h_ = MapView.hero, a = areaIndex(h_.x, h_.y);
    body.append(h('p', { class: 'small' }, ST.location === 'denied' ? t('nearby.summaryNoLocation', { area: AREAS[a].name })
      : t('nearby.summary', { place: placeName(h_.x, h_.y), area: AREAS[a].name, percent: fmtPct(EXPLORED.pct(a)) })));
    const chips = h('div', { class: 'tabs many' });
    ['all', 'stories', 'food', 'spots', 'pins', 'campfires'].forEach(f => {
      const b = h('button', { type: 'button', 'aria-pressed': String(nearbyFilter === f), onclick: () => { nearbyFilter = f; haptic('tick'); Sound.play('ui.tick'); Sheets.refresh(); } }, t('nearby.filter.' + f));
      chips.append(b); px(b, nearbyFilter === f ? 'sel' : 'paper');
    });
    body.append(chips);
    const list = [];
    STORIES.forEach(s => { const known = storyFound(s.id) || ST.location === 'denied'; list.push({ f: 'stories', name: known ? s.title : t('marker.hidden'), x: s.x, y: s.y, icon: known ? 'marker.story' : 'marker.secret', state: known ? t('state.found') : t('state.underClouds'), open: () => known ? Screens.story(s.id) : Hud.ribbon(t('story.hint'), { force: true }) }); });
    cafes().forEach(c => { const seen = EXPLORED.has(c.x, c.y); list.push({ f: 'food', name: seen ? c.name : t('marker.hidden'), x: c.x, y: c.y, icon: seen ? 'marker.cafe' : 'marker.secret', state: seen ? (ST.cafes[c.id] && ST.cafes[c.id].stamped ? t('state.visited') : t('state.notVisited')) : t('state.underClouds'), open: () => Screens.place(placeById(c.id)) }); });
    DATA.data.landmarks.forEach(l => list.push({ f: 'spots', name: l.name, x: l.x, y: l.y, icon: 'marker.landmark', state: EXPLORED.has(l.x, l.y) ? '' : t('state.underClouds'), open: () => Screens.place(placeById(l.id)) }));
    ST.pins.forEach(p => list.push({ f: 'pins', name: p.name || t('pin.type.' + p.type), x: p.x, y: p.y, icon: 'marker.memory', state: '', open: () => Screens.pin(p.id) }));
    ST.fires.forEach(f => list.push({ f: 'campfires', name: fireName(f), x: f.x, y: f.y, icon: 'campfire.lit', state: '', open: () => Screens.fire(f.id) }));
    const shown = list.filter(i => nearbyFilter === 'all' || i.f === nearbyFilter).map(i => Object.assign(i, { w: whereFrom(i.x, i.y) })).filter(i => i.w.m < 600).sort((a, b) => a.w.m - b.w.m).slice(0, 12);
    if (!shown.length) body.append(h('p', { class: 'small dim' }, t('nearby.empty')));
    shown.forEach(i => body.append(listRow({ icon: spriteIcon(i.icon, i.icon === 'campfire.lit' ? 1 : 2), main: i.name, sub: `${i.w.distance} ${i.w.direction}` + (i.state ? ' - ' + i.state : ''), aria: t('nearby.row', { name: i.name, distance: i.w.distance, direction: i.w.direction }), onclick: () => goTo(i) })));
    if (ST.location !== 'denied' && Walk.state === 'idle') foot.append(button(t('home.walk'), 'go', () => Walk.start()));
  } }, true);
};

/* ---------- journal ---------- */
let journalTab = 'stamps';
Screens.journal = function () {
  card({ title: t('journal.title'), size: 'tall', icon: () => ic('icon.journal', 2), build: body => {
    if (ST.levels) {
      const lv = levelFor(ST.newTotal);
      body.append(h('div', { class: 'panel' }, h('div', { class: 'row' }, ic('star', 3), h('h3', null, t('journal.level', { level: lv.level }))),
        bar((ST.newTotal - lv.from) / (lv.next - lv.from)), h('p', { class: 'small' }, t('journal.level.next', { distance: fmtDist(lv.next - ST.newTotal), next: lv.level + 1 }))));
    }
    const tabs = h('div', { class: 'tabs fill', role: 'tablist' });
    ['stamps', 'stories', 'walks'].forEach(id => {
      const b = h('button', { type: 'button', role: 'tab', 'aria-selected': String(journalTab === id), onclick: () => { journalTab = id; haptic('tick'); Sound.play('ui.tick'); Sheets.refresh(); } }, t('journal.tab.' + id));
      tabs.append(b); px(b, journalTab === id ? 'sel' : 'paper');
    });
    body.append(tabs);
    if (journalTab === 'stamps') {
      if (!stampCount()) body.append(h('h3', null, t('journal.empty.stamps.title')), h('p', { class: 'small' }, t('journal.empty.stamps.body')));
      for (const [key, list] of stampList()) {
        const got = list.filter(s => s.got).length;
        body.append(h('div', { class: 'row between' }, h('h3', null, t(key)), h('span', { class: 'small' }, t('journal.count', { found: fmtNum(got), total: fmtNum(list.length) }))));
        body.append(h('div', { class: 'stamps book' }, list.slice().sort((a, b) => b.got - a.got).map(s => {
          const el = h('button', { class: 'slot ' + (s.got ? 'got ' + key.split('.').pop() : 'empty'), type: 'button', 'aria-label': s.got ? s.name : t('journal.stamp.missing.a11y') }, s.got ? stampArt(s.icon) : null, s.got ? h('span', null, s.name) : null);
          el.addEventListener('click', () => { if (!s.got) { Sound.play('fog.tap'); el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); } else { haptic('settle'); Sound.play('stamp'); } });
          return el;
        })));
      }
    } else if (journalTab === 'stories') {
      const list = STORIES.filter(s => ST.stories[s.id] && (ST.stories[s.id].read || ST.stories[s.id].found));
      if (!list.length) body.append(h('p', { class: 'small' }, t('journal.empty.stories')));
      list.forEach(s => {
        const st = ST.stories[s.id];
        body.append(listRow({ icon: spriteIcon(st.found ? 'marker.story' : 'marker.secret'), main: s.title, sub: st.found ? t('journal.story.found', { date: fmtDate(st.found) }) : t('journal.story.notFound'), onclick: tap(() => Screens.story(s.id)) }));
      });
    } else {
      if (!ST.walks.length) body.append(h('p', { class: 'small' }, t('journal.empty.walks')), button(t('home.walk'), 'go', () => Walk.start()));
      ST.walks.forEach(w => body.append(listRow({ icon: ic('icon.walk', 2), main: t('journal.walk.row', { date: fmtDate(w.date), distance: fmtDist(w.dist) }), sub: w.newD >= 10 ? t('recap.newStreets', { distance: fmtDist(w.newD) }) : w.hidden ? t('recap.demoSaved', { distance: fmtDist(w.hidden) }) : t('journal.walk.noNew'), onclick: tap(() => walkDetail(w)) })));
    }
  } }, true);
};
function walkDetail(w) {
  Sheets.push({ title: t('journal.walk.title', { date: fmtDate(w.date) }), size: 'tall', build: body => {
    const line = w.route || w.path;
    body.append(walkMap(line), mapCredit());
    const row = (k, v) => h('div', { class: 'row between' }, h('span', null, k), h('span', null, v));
    body.append(h('div', { class: 'panel' }, row(t('journal.walk.new'), fmtDist(w.newD)), row(t('recap.time'), fmtMin(w.min)), row(t('recap.distance'), fmtDist(w.dist)),
      w.found.length ? row(t('journal.walk.found'), tn('recap.foundStories', w.found.length)) : null));
    if (w.hidden) body.append(h('p', { class: 'small' }, t('recap.demoSaved', { distance: fmtDist(w.hidden) })));
    body.append(button(t('journal.walk.show'), 'paper', () => {
      haptic('tap'); MapView.letGo(); Sheets.closeAll(true);
      if (MapView.atlas) MapView.leaveAtlas();
      const xs = line.map(p => p[0]), ys = line.map(p => p[1]);
      Wipe.run(() => { MapView.follow = false; MapView.prints = []; MapView.route = line; MapView.setZoom(1); MapView.centerOn((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2); Hud.update(); })
        .then(() => Hud.ribbon(t('journal.walk.title', { date: fmtDate(w.date) }), { ms: 4000, force: true }));
    }), textButton(t('journal.walk.fix'), () => Screens.fix()),
    textButton(t('journal.walk.delete'), () => Dialog.confirm(t('journal.walk.delete'), t('journal.walk.delete.body'), t('common.delete'), () => {
      ST.walks.splice(ST.walks.indexOf(w), 1);
      const key = JSON.stringify(w.path);
      ST.ops = ST.ops.filter(op => !(op.t === 'walk' && JSON.stringify(op.p) === key));
      rebuildExplored(); MapView.explored = EXPLORED; MapView.prints = []; MapView.route = null; save(); Sheets.pop(); Hud.update();
    })));
  } });
}

/* ---------- this week ---------- */
Screens.quest = function (push) {
  card({ title: t('quest.title'), size: 'medium', icon: () => spriteIcon('marker.quest'), build: body => {
    const q = ST.quest;
    if (ST.location === 'denied') body.append(h('p', { class: 'small' }, t('quest.needsLocation')));
    if (q.completed) body.append(h('div', { class: 'banner' }, h('div', { class: 'big' }, t('quest.done.title')), h('p', { class: 'small' }, t('quest.done.body'))));
    body.append(h('p', null, questText()), bar(q.done / q.goal), h('p', { class: 'small' }, t('quest.progress', questValues())), h('p', { class: 'small dim' }, t('quest.newOnMonday')));
    if (!q.completed) {
      body.append(button(t('quest.swap'), 'paper', () => {
        if (q.swapped) { haptic('nope'); Sound.play('ui.nope'); Hud.ribbon(t('quest.swap.used'), { force: true }); return; }
        const next = q.type === 'newStreets' ? { type: 'food', goal: 3, done: 0 } : { type: 'newStreets', goal: 2000, done: 0 };
        Object.assign(q, next, { swapped: true }); save(); haptic('thunk'); Sound.play('creator.shuffle'); Sheets.refresh();
      }));
      if (q.swapped) body.append(h('p', { class: 'small dim' }, t('quest.swap.used')));
    }
    body.append(toggle(t('quest.remind'), ST.questRemind, v => { ST.questRemind = v; save(); }));
  } }, push);
};

/* ---------- my places ---------- */
Screens.places = function () {
  card({ title: t('places.title'), size: 'tall', icon: () => spriteIcon('campfire.lit', 1), build: (body, foot) => {
    if (!ST.fires.length && !ST.pins.length) body.append(canvasEl(renderSprite(DATA.icons, 'campfire.unlit', 0), 3), h('h3', null, t('places.empty.title')), h('p', { class: 'small' }, t('places.empty.body')));
    if (ST.fires.length) {
      body.append(h('h3', null, t('places.fires')));
      ST.fires.forEach(f => body.append(h('div', { class: 'row' }, h('div', { class: 'grow' }, listRow({ icon: spriteIcon('campfire.lit'), main: fireName(f), sub: tn('campfire.visits', f.visits), onclick: tap(() => Screens.fire(f.id)) })),
        button(t('campfire.jump'), 'go', () => Screens.jump(f), { small: true }))));
    }
    if (ST.pins.length) {
      body.append(h('h3', null, t('places.pins')));
      ST.pins.forEach(p => { const w = whereFrom(p.x, p.y); body.append(listRow({ icon: spriteIcon(p.type === 'home' ? 'marker.home' : p.type === 'cafe' ? 'marker.cafe' : 'marker.memory'), main: p.name || t('pin.type.' + p.type), sub: `${w.distance} ${w.direction}`,
        onclick: () => { haptic('tap'); MapView.letGo(); Sheets.closeAll(true); Wipe.run(() => { MapView.follow = false; MapView.centerOn(p.x, p.y, MapView.cssH * .2); }).then(() => Screens.pin(p.id)); } })); });
    }
    foot.append(button(t('pin.addHere'), 'paper', () => { const [x, y] = ST.location === 'denied' ? [MapView.cam.x, MapView.cam.y] : [MapView.hero.x + 6, MapView.hero.y + 8]; Sheets.closeAll(true); Screens.newPin(x, y); }, { icon: ic('icon.pin.add', 2) }));
  } }, true);
};

/* ---------- wardrobe ---------- */
Screens.wardrobe = function (push) {
  const draft = mapClone(ST.look);
  const ctx = { look: draft, tab: 'hair', locked: true, main: 'explorer', trySet: null };
  const state = { look: draft, pet: null, waveUntil: 0, hopUntil: 0 };
  let finished = false;
  const lockedIn = () => {
    const out = [];
    for (const [field, cat, prefix] of [['topStyle', 'top', 'top'], ['shoeStyle', 'shoes', 'shoes'], ['hatStyle', 'hat', 'head'], ['bagStyle', 'bag', 'bag']]) {
      const item = DATA.char.manifest.catalog[cat].find(x => x.id === draft[field]);
      const lock = item && lockOf(item);
      if (lock) out.push({ field, lock, name: t(prefix + '.' + item.id) });
    }
    return out;
  };
  const commit = () => {
    if (finished) return;
    finished = true;
    const locked = lockedIn();
    const tried = ctx.trySet ? DATA.char.manifest.sets[ctx.trySet] : null;
    if (tried && !ST.owned.includes(ctx.trySet)) {
      for (const k in draft) if (ctx.before && ['top', 'pants', 'shoes', 'hat', 'bag', 'topStyle', 'bottomStyle', 'shoeStyle', 'hatStyle', 'bagStyle'].includes(k)) draft[k] = ctx.before[k];
    }
    for (const l of locked) draft[l.field] = ST.look[l.field];
    ST.look = draft; save(); Hud.chip(true); MapView.dirty = true;
    if (locked.length) {
      const l = locked[0];
      haptic('tick'); Sound.play('ui.tick');
      Hud.ribbon(l.lock.set ? t('wardrobe.revertSet', { item: l.name, set: t('set.' + l.lock.set + '.name') }) : t('wardrobe.revertQuest', { item: l.name }), { ms: 6000, force: true });
    }
  };
  card({ title: t('wardrobe.title'), size: 'tall', icon: () => ic('icon.wardrobe', 2), onClose: commit, build: (body, foot, entry) => {
    finished = false;
    const stage = previewStage(() => Object.assign(state, { pet: ctx.main === 'pet' ? ST.pet : null }));
    stage.classList.add('low');
    entry.top.append(stage);
    const tabs = h('div', { class: 'tabs fill', role: 'tablist' });
    ['explorer', 'pet', 'sets'].forEach(id => {
      const b = h('button', { type: 'button', role: 'tab', 'aria-selected': String(ctx.main === id), onclick: () => { ctx.main = id; haptic('tick'); Sound.play('ui.tick'); Sheets.refresh(); entry.body.scrollTop = 0; } }, t('wardrobe.tab.' + id));
      tabs.append(b); px(b, ctx.main === id ? 'sel' : 'paper');
    });
    entry.top.append(tabs);
    ctx.redraw = () => { const up = ctx.toTop; ctx.toTop = false; Sheets.refresh(); if (up) entry.body.scrollTop = 0; };
    ctx.tabsHost = entry.top;
    if (ctx.main === 'explorer') lookEditor(body, ctx);
    else if (ctx.main === 'pet') {
      petPicker(body, () => Sheets.refresh(), state);
      body.append(nameField('pet.name.label', ST.pet.name, 'pet.name.default', v => { ST.pet.name = v; save(); }).el);
      fitTiles(body);
    } else {
      const sets = DATA.char.manifest.sets;
      body.append(h('div', { class: 'grid' }, Object.keys(sets).map(id => {
        const s = sets[id];
        const look = setLook(draft, id);
        const b = h('button', { class: 'tile', type: 'button', 'aria-pressed': String(ctx.trySet === id), style: 'min-height:114px', onclick: () => {
          if (!ctx.before) ctx.before = mapClone(draft);
          ctx.trySet = id; Object.assign(draft, look); haptic('tick'); Sound.play('ui.tick'); state.waveUntil = now() + 600; Sheets.refresh();
        } }, canvasEl(composeHero(look, 'down', 'idle', 0), 2), h('span', null, t('set.' + id + '.name')), ST.owned.includes(id) ? h('span', { class: 'tag' }, t('wardrobe.owned')) : null);
        px(b, ctx.trySet === id ? 'sel' : 'paper');
        return b;
      })));
      if (ctx.trySet && !ST.owned.includes(ctx.trySet)) body.append(h('p', { class: 'small dim' }, t('wardrobe.inSet', { set: t('set.' + ctx.trySet + '.name') })));
      if (!ST.owned.includes('app')) body.append(button(t('wardrobe.seeOffers'), 'paper', () => { haptic('tap'); Screens.unlock(true); }));
      else if (ctx.trySet && !ST.owned.includes(ctx.trySet)) body.append(button(t('set.buy', { set: t('set.' + ctx.trySet + '.name'), price: PRICE_LATER[LANG] }), 'paper', () => buy([ctx.trySet])));
      fitTiles(body);
    }
    foot.append(button(t('wardrobe.keep'), 'go', () => { haptic('thunk'); Sound.play('creator.done'); commit(); MapView.hero.waveUntil = now() + 900; Sheets.closeAll(true); }));
  } }, push);
};
function setLook(base, id) {
  const s = DATA.char.manifest.sets[id];
  const look = mapClone(base);
  const field = { top: 'topStyle', hat: 'hatStyle', shoes: 'shoeStyle', bag: 'bagStyle', bottom: 'bottomStyle' };
  for (const src of [s.styledWith || {}, s.items]) for (const k in src) look[field[k]] = src[k];
  Object.assign(look, s.colours);
  return look;
}

/* ---------- postcard ---------- */
function postcardFrame(hidePrivate) {
  const FW = 360, FH = 450, step = 10;
  const places = [];
  ST.fires.forEach(f => { if (f.home || f.private) places.push([f.x, f.y]); });
  ST.pins.forEach(p => { if (p.type === 'home' || p.private) places.push([p.x, p.y]); });
  if (!ST.fires.some(f => f.home) && !ST.pins.some(p => p.type === 'home')) {
    const w = ST.walks[ST.walks.length - 1];                       // the place walks most often start
    places.push(w && w.path.length ? w.path[0] : HERO_START);
  }
  const gw = Math.floor(W / step), gh = Math.floor(H / step);
  const S = new Int32Array((gw + 1) * (gh + 1));
  for (let y = 0; y < gh; y++) { let row = 0; for (let x = 0; x < gw; x++) { row += EXPLORED.m[(y * step + 5) * W + x * step + 5] ? 1 : 0; S[(y + 1) * (gw + 1) + x + 1] = S[y * (gw + 1) + x + 1] + row; } }
  const fw = FW / step, fh = FH / step;
  let best = null, bn = 0, fallback = null, fn = -1;
  for (let y = 0; y + fh <= gh; y += 2) for (let x = 0; x + fw <= gw; x += 2) {
    const n = S[(y + fh) * (gw + 1) + x + fw] - S[y * (gw + 1) + x + fw] - S[(y + fh) * (gw + 1) + x] + S[y * (gw + 1) + x];
    const rx = x * step, ry = y * step;
    const close = hidePrivate && places.some(([px_, py_]) => Math.hypot(px_ - clamp(px_, rx, rx + FW), py_ - clamp(py_, ry, ry + FH)) < 300);
    if (close) { continue; }
    if (n > bn) { bn = n; best = [rx, ry]; }
    if (fn < 0) { fn = n; fallback = [rx, ry]; }
  }
  return { ok: bn > fw * fh * .06, x: (best || fallback || [0, 0])[0], y: (best || fallback || [0, 0])[1], w: FW, h: FH };
}
function paintPostcard(showName, hidePrivate) {
  const f = postcardFrame(hidePrivate);
  const c = makeCanvas(1080, 1350), g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const time = MapView.time;
  const buf = new FogBuffer();
  if (f.ok) {
    g.drawImage(MapView.base(), f.x, f.y, f.w, f.h, 0, 0, 1080, 1350);
    g.drawImage(MapView.water(0), f.x, f.y, f.w, f.h, 0, 0, 1080, 1350);
    g.drawImage(buf.compose(EXPLORED, f.x - 40, f.y - 40, f.w + 80, f.h + 80, 0, time), 40, 40, f.w, f.h, 0, 0, 1080, 1350);
  } else {
    g.drawImage(buf.compose(new Explored(), 1100, 1100, 360, 450, 0, time), 0, 0, 1080, 1350);
    g.drawImage(composeHero(ST.look, 'down', 'wave', 1), 330, 330, 288, 384);
    const p = petSprite(ST.pet.sp, ST.pet.coat, 'sit', 'down', 0).img;
    g.drawImage(p, 590, 522, 192, 192);
  }
  const ja = LANG === 'ja';
  const font = px_ => `${px_}px ${ja ? 'DotP' : 'JerseyP'}, system-ui, sans-serif`;
  const pct = EXPLORED.total(), a = areaAt(f.x + f.w / 2, f.y + f.h / 2);
  const caption = showName && f.ok ? t('postcard.caption.named', { percent: fmtPct(EXPLORED.pct(areaIndex(f.x + f.w / 2, f.y + f.h / 2))), area: a.name }) : t('postcard.caption.named', { percent: fmtPct(pct), area: 'Vancouver' });
  // the credit is printed into the picture, large enough to read on a phone
  g.font = '32px system-ui, -apple-system, sans-serif';
  const words = t('postcard.credit').split(' '), lines = [''];
  for (const w of words) { const tryLine = (lines[lines.length - 1] + ' ' + w).trim(); if (g.measureText(tryLine).width > 980 && lines[lines.length - 1]) lines.push(w); else lines[lines.length - 1] = tryLine; }
  // pixel frame first, then the credit band inside it
  g.lineWidth = 18; g.strokeStyle = hexOf('ink.0'); g.strokeRect(9, 9, 1062, 1332);
  g.lineWidth = 12; g.strokeStyle = hexOf('paper.cream'); g.strokeRect(24, 24, 1032, 1302);
  const bandH = lines.length * 40 + 24, bandY = 1332 - bandH;
  g.fillStyle = hexOf('paper.cream'); g.fillRect(18, bandY, 1044, bandH);
  g.fillStyle = hexOf('ink.0'); g.fillRect(18, bandY - 6, 1044, 6);
  g.textBaseline = 'top';
  lines.forEach((l, i) => g.fillText(l, 42, bandY + 12 + i * 40));
  const stamp = () => {
    const title = `${t('app.name')} · Vancouver`;
    g.font = font(ja ? 56 : 76); g.textAlign = 'center'; g.textBaseline = 'middle';
    const th = g.measureText(title).width + 72;
    g.fillStyle = hexOf('ink.0'); g.fillRect(540 - th / 2 - 6, 50, th + 12, 124);
    g.fillStyle = hexOf('paper.cream'); g.fillRect(540 - th / 2, 56, th, 112);
    g.fillStyle = hexOf('ink.0'); g.fillText(title, 540, 116);
    g.textAlign = 'left';
    g.font = font(ja ? 52 : 68);
    const tw = Math.min(880, g.measureText(caption).width);
    const bw = tw + 210, bx = 50, by = bandY - 190;
    g.fillStyle = hexOf('ink.0'); g.fillRect(bx - 6, by - 6, bw + 12, 162);
    g.fillStyle = hexOf('gold.hi'); g.fillRect(bx, by, bw, 150);
    g.drawImage(composeHero(ST.look, 'down', 'idle', 0), 4, 4, 17, 17, bx + 12, by + 8, 136, 136);
    g.drawImage(petSprite(ST.pet.sp, ST.pet.coat, 'idle', 'down', 0).img, bx + 100, by + 68, 80, 80);
    g.fillStyle = hexOf('ink.0'); g.textBaseline = 'middle'; g.fillText(caption, bx + 190, by + 78, 880);
  };
  return { canvas: c, stamp, ok: f.ok, percent: fmtPct(pct) };
}
Screens.postcard = function (push) {
  let showName = false, hidePrivate = true, first = true;
  card({ title: t('postcard.title'), size: 'tall', icon: () => ic('icon.camera', 2), build: (body, foot) => {
    if (!ST.walks.length) {
      body.append(h('h3', null, t('postcard.empty.title')), h('p', null, t('postcard.empty.body')));
      const b = button(t('postcard.send'), 'go', () => {}); b.disabled = true; foot.append(b);
      return;
    }
    const view = makeCanvas(1080, 1350);
    view.className = 'postcard-frame';
    view.style.maxWidth = '330px'; view.style.alignSelf = 'center';
    view.setAttribute('role', 'img');
    const status = h('p', { class: 'small dim center' }, t('postcard.rendering'));
    body.append(view, status);
    const animate = first; first = false;
    setTimeout(() => {
      const card_ = paintPostcard(showName, hidePrivate);
      const g = view.getContext('2d');
      view.setAttribute('aria-label', t('postcard.a11y', { percent: card_.percent }) + (hidePrivate ? ' ' + t('postcard.a11y.hidden') : ''));
      const done = () => {
        card_.stamp(); g.drawImage(card_.canvas, 0, 0);
        status.textContent = card_.ok ? '' : t('postcard.tooCloseToHome');
        status.style.display = card_.ok ? 'none' : '';
        view.dataset.ready = '1';
        view._picture = card_.canvas;
      };
      if (!animate || Motion.calm) { done(); return; }
      Sound.play('share.print');
      let strip = 0;
      const id = setInterval(() => {
        g.drawImage(card_.canvas, 0, strip * 169, 1080, 169, 0, strip * 169, 1080, 169);
        if (++strip >= 8) { clearInterval(id); setTimeout(() => { done(); haptic('thunk'); Sound.play('stamp'); }, 150); }
      }, 100);
    }, 60);
    body.append(toggle(t('postcard.hidePrivate'), hidePrivate, (v, apply) => {
      if (!v) {
        Sound.play('card.open');
        Dialog.open({ title: t('postcard.showPrivate.title'), body: t('postcard.showPrivate.body'), buttons: [
          { label: t('postcard.showPrivate.keep'), kind: 'go' },
          { label: t('postcard.showPrivate.show'), kind: 'warn', run: () => { apply(); hidePrivate = false; Sheets.refresh(); } }] });
        return false;
      }
      hidePrivate = true; setTimeout(() => Sheets.refresh(), 60); return true;
    }), h('p', { class: 'small dim' }, t('postcard.hidePrivate.note')),
    toggle(t('postcard.showName'), showName, v => { showName = v; setTimeout(() => Sheets.refresh(), 60); }));
    foot.append(button(t('postcard.send'), 'go', () => { haptic('tap'); Sound.play('ui.tap'); sharePicture(view._picture); }, { icon: ic('icon.share', 2) }));
  } }, push);
};
function sharePicture(canvas) {
  if (!canvas) return;
  canvas.toBlob(async blob => {
    if (!blob) return;
    try {
      const file = new File([blob], 'mosswalk-postcard.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: t('postcard.shareTitle') }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: 'mosswalk-postcard.png' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, 'image/png');
}

/* ---------- unlock: three offers, the biggest highlighted; prices are not decided ---------- */
function buy(items) {
  haptic('tap'); Sound.play('ui.tap');
  Dialog.open({ title: t('unlock.title'), extra: h('div', null, h('p', { class: 'small dim', lang: 'en' }, 'Prototype: no store and no payment. This only shows what happens after buying.')), buttons: [
    { label: t('common.continue'), kind: 'go', run: () => {
      for (const i of items) if (!ST.owned.includes(i)) ST.owned.push(i);
      const set = items.find(i => i !== 'app');
      Sheets.closeAll(true);                                  // the wardrobe settles its own look first
      if (set) ST.look = setLook(ST.look, set);
      if (ST.owned.includes('app') && ST.hiddenOps.length) {  // what was saved under the clouds appears
        ST.ops.push(...ST.hiddenOps); ST.hiddenOps = [];
        ST.walks.forEach(w => { if (w.hidden) { w.newD += w.hidden; ST.newTotal += w.hidden; delete w.hidden; } });
        rebuildExplored(); MapView.explored = EXPLORED;
      }
      save(); haptic('done'); Sound.play('shop.thanks'); Hud.update();
      if (set) { MapView.hero.waveUntil = now() + 1200; MapView.addFx('fx.sparkle', MapView.hero.x, MapView.hero.y - 24, 1200); }
      Dialog.open({ title: t('shop.thanks.title'), body: t(set ? 'shop.thanks.body' : 'unlock.app.body'), extra: canvasEl(composeHero(ST.look, 'down', set ? 'wave' : 'idle', 1), 4) });
      $$('#dialogs .pix').forEach(c => { c.style.margin = '0 auto'; });
    } },
    { label: t('common.cancel'), kind: 'paper' }] });
}
Screens.unlock = function (push) {
  let choice = 'all', pick = 'rain', restored = false;
  const sets = ['rain', 'trail', 'starlight'];
  const names = { app: 'unlock.app.name', set: 'unlock.appSet.name', all: 'unlock.appAll.name' };
  card({ title: t('unlock.title'), size: 'tall', icon: () => ic('icon.lock', 2), build: (body, foot) => {
    body.classList.add('tight');
    const wearing = choice === 'all' ? sets : choice === 'set' ? [pick] : [null];
    const people = h('div', { class: 'wearing' }, wearing.map(s => canvasEl(composeHero(s ? setLook(ST.look, s) : ST.look, 'down', 'idle', 0), 2)));
    body.append(people, h('p', { class: 'small center' }, t('unlock.tagline')));
    const offers = h('div', { class: 'offers', role: 'radiogroup', 'aria-label': t('unlock.title') });
    const offer = (id, bodyKey, best) => h('button', { class: 'offer' + (best ? ' best' : ''), type: 'button', role: 'radio', 'aria-checked': String(choice === id), onclick: () => { choice = id; haptic('tick'); Sound.play('ui.tick'); Sheets.refresh(); } },
      icoEl(choice === id ? 'radio.on' : 'radio.off', 3),
      h('span', { class: 'grow' }, h('span', { class: 'name' }, t(names[id])), h('span', { class: 'small desc' }, t(bodyKey)),
        h('span', { class: 'tags' }, h('span', { class: 'price' }, PRICE_LATER[LANG]), best ? h('span', { class: 'badge' }, t('unlock.appAll.badge')) : null)));
    offers.append(offer('app', 'unlock.app.body'), offer('set', 'unlock.appSet.body'));
    if (choice === 'set') offers.append(h('div', null, seg(sets.map(v => ({ v, label: t('set.' + v + '.name') })), pick, v => { pick = v; Sheets.refresh(); }, t('unlock.pickSet'))));
    offers.append(offer('all', 'unlock.appAll.body', true));
    body.append(offers);
    body.append(h('p', { class: 'small' }, t('unlock.counts')), h('p', { class: 'small dim' }, t('unlock.left', { distance: fmtDist(freeLeft()) })));
    if (freeLeft() <= 0) body.append(h('p', { class: 'small' }, t('unlock.ended')));
    const chosen = t(names[choice]) + (choice === 'set' ? ` (${t('set.' + pick + '.name')})` : '');
    foot.append(px(h('button', { class: 'btn two', type: 'button', onclick: () => buy(choice === 'all' ? ['app'].concat(sets) : choice === 'set' ? ['app', pick] : ['app']) },
      h('span', null, t('unlock.title')), h('small', null, `${chosen} · ${PRICE_LATER[LANG]}`)), 'go'),
    textButton(t('shop.restore'), () => { restored = true; Sound.play('ui.done'); Sheets.refresh(); }));
    if (restored) foot.append(h('p', { class: 'small center', role: 'status' }, t('shop.restore.none')));
  } }, push);
};

/* ---------- settings ---------- */
function applySettings() {
  Settings.sfx = ST.sfx; Settings.ambience = ST.ambience; Settings.haptics = ST.haptics;
  UNITS = ST.units; BUTTON_STYLE = ST.style;
  MapView.setTime(ST.time);
  applySkin();
}
function setLanguage(l) {
  LANG = l; ST.lang = l; save();
  phone().lang = l; document.documentElement.lang = l;
  Hud.ribbon(null, { force: true });
  Hud.build(); MapView.labelKey = ''; MapView.dirty = true;
}
function changed() { save(); applySettings(); Hud.update(); Sheets.refresh(); }
/** automatic recording is offered with a plain explanation first */
function autoExplain(apply) {
  Sound.play('card.open');
  Dialog.open({ title: t('auto.explain.title'), body: t('auto.explain.body'), extra: h('p', { class: 'small dim', lang: 'en' }, 'Prototype: nothing records on its own.'), buttons: [
    { label: t('auto.explain.continue'), kind: 'go', run: () => { ST.auto = true; save(); haptic('on'); if (apply) apply(); } },
    { label: t('common.cancel'), kind: 'paper' }] });
}
const section = key => h('h3', { class: 'section' }, t(key));
Screens.settings = function (push) {
  card({ title: t('settings.title'), size: 'tall', icon: () => ic('icon.settings', 2), build: body => {
    body.append(section('settings.recording'),
      seg([{ v: 'button', label: t('settings.recording.button') }, { v: 'auto', label: t('settings.recording.auto') }], ST.auto ? 'auto' : 'button', v => {
        if (v === 'auto' && !ST.auto) autoExplain(() => Sheets.refresh()); else if (v === 'button') { ST.auto = false; save(); Sheets.refresh(); }
      }, t('settings.recording')));
    if (ST.auto) body.append(h('p', { class: 'small', role: 'status' }, t('home.auto.on')));
    body.append(toggle(t('settings.tapToFinish'), ST.tapToFinish, v => { ST.tapToFinish = v; save(); Hud.update(); }),
      toggle(t('settings.battery'), ST.battery, v => { ST.battery = v; save(); }),
      h('p', { class: 'small dim' }, t('settings.battery.note')));
    body.append(section('settings.sound'),
      toggle(t('settings.sfx'), ST.sfx, v => { ST.sfx = v; Settings.sfx = v; save(); }),
      h('p', { class: 'small' }, t('settings.ambience')),
      seg([['walking', 'settings.ambience.walking'], ['always', 'settings.ambience.always'], ['off', 'settings.ambience.off']].map(([v, k]) => ({ v, label: t(k) })), ST.ambience, v => { ST.ambience = v; changed(); }, t('settings.ambience')),
      toggle(t('settings.haptics'), ST.haptics, v => { ST.haptics = v; Settings.haptics = v; save(); }),
      h('p', { class: 'small dim' }, t('settings.sound.note')));
    body.append(section('settings.map'),
      toggle(t('settings.calm'), ST.calm, v => { ST.calm = v; save(); applySkin(); MapView.dirty = true; }),
      h('p', { class: 'small dim' }, t('settings.calm.note')),
      toggle(t('settings.leftHanded'), ST.lefty, v => { ST.lefty = v; save(); applySkin(); }),
      h('p', { class: 'small' }, t('settings.units')),
      seg([['auto', 'settings.units.system'], ['km', 'settings.units.km'], ['mi', 'settings.units.mi']].map(([v, k]) => ({ v, label: t(k) })), ST.units, v => { ST.units = v; changed(); }, t('settings.units')),
      listRow({ main: t('settings.language'), sub: h('span', { class: 'sub', lang: LANG }, langName(LANG)), onclick: tap(() => Screens.language()) }),
      h('div', { class: 'hr' }),
      listRow({ main: t('settings.notifications'), onclick: tap(() => Screens.notifications()) }),
      listRow({ main: t('settings.privacy'), onclick: tap(() => Screens.privacy(true)) }),
      listRow({ main: t('settings.backup'), onclick: tap(() => Screens.backup()) }),
      listRow({ main: t('shop.restore'), chev: false, onclick: () => { haptic('tap'); Sound.play('card.open'); Dialog.open({ title: t('shop.restore'), body: t('shop.restore.none') }); } }),
      listRow({ main: t('settings.credits'), onclick: tap(() => Screens.credits(true)) }));
    body.append(prototypeControls());
  } }, push);
};
Screens.notifications = function () {
  Sheets.push({ title: t('settings.notifications'), size: 'tall', build: body => {
    [['recordingNote', 'recording'], ['recapNote', 'recap'], ['questRemind', 'quest'], ['storyAlerts', 'story']].forEach(([field, key]) =>
      body.append(toggle(t('settings.notifications.' + key), ST[field], v => { ST[field] = v; if (field === 'storyAlerts') ST.storyOffered = true; save(); })));
    body.append(h('p', { class: 'small dim' }, t('settings.notifications.limit')));
  } });
};
function exportBackup() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(ST)], { type: 'application/json' }));
  const a = h('a', { href: url, download: 'mosswalk-backup.json' });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
Screens.backup = function () {
  Sheets.push({ title: t('backup.title'), size: 'tall', build: body => {
    body.append(toggle(t('backup.icloud'), ST.icloud, v => { ST.icloud = v; save(); }),
      h('p', { class: 'small dim' }, ST.lastBackup ? t('backup.last', { date: fmtDate(ST.lastBackup) }) : t('backup.never')),
      button(t('backup.now'), 'go', () => { ST.lastBackup = Date.now(); save(); haptic('done'); Sound.play('ui.done'); Sheets.refresh(); Dialog.open({ title: t('backup.done') }); }),
      button(t('backup.export'), 'paper', () => Dialog.open({ title: t('backup.export'), body: t('backup.export.warning'), buttons: [
        { label: t('common.continue'), kind: 'go', run: exportBackup }, { label: t('common.cancel'), kind: 'paper' }] })),
      listRow({ main: t('backup.restoreICloud'), onclick: tap(() => Screens.restore()) }),
      listRow({ main: t('backup.import'), onclick: tap(() => Screens.restore()) }));
  } });
};
Screens.language = function () {
  Sheets.push({ title: t('settings.language'), size: 'tall', build: (body, foot, entry) => {
    entry.h2.lastChild.textContent = t('settings.language');
    LANGS.forEach(l => {
      const b = h('button', { class: 'listrow', type: 'button', role: 'radio', 'aria-checked': String(l === LANG), onclick: () => {
        haptic('tick'); Sound.play('ui.tick'); setLanguage(l);
        Sheets.still = true;                                   // every open card in the new language, without moving or sounding
        Sheets.closeAll(true); Screens.satchel(); Screens.settings(true); Screens.language();
        Sheets.still = false;
      } },
        h('span', { class: 'main', lang: l }, langName(l)), l === LANG ? ic('icon.check', 3) : null);
      body.append(b);
    });
  } });
};

/** tools for trying the prototype: not part of the app */
function prototypeControls() {
  const box = h('div', { class: 'proto', lang: 'en', role: 'group', 'aria-label': 'Prototype controls' }, h('h3', null, 'Prototype controls'), h('p', { class: 'small dim' }, 'Not part of the app. For trying things out.'));
  const jump = (label, fn) => button(label, 'paper', () => { haptic('tap'); fn(); }, { small: true });
  box.append(h('p', { class: 'small dim' }, 'Headscarf, turban and mustache options are waiting for a human artist.'),
    h('p', { class: 'small' }, 'Button style'), seg([{ v: 'A', label: 'A: square frames' }, { v: 'C', label: 'C: pixel pills' }], ST.style, v => { ST.style = v; changed(); }, 'Button style'),
    toggle('Show explorer levels', ST.levels, v => { ST.levels = v; save(); Hud.chip(true); }),
    h('p', { class: 'small' }, 'Time of day'), seg([{ v: 'day', label: 'Day' }, { v: 'dusk', label: 'Dusk' }, { v: 'night', label: 'Night' }, { v: 'winter', label: 'Winter' }], ST.time, v => { ST.time = v; changed(); }, 'Time of day'),
    h('div', { class: 'row wrap' },
      jump('Restart first launch', () => restartAll()),
      jump('Use up the free distance', () => { ST.newTotal = Math.max(ST.newTotal, FREE_M); save(); Sheets.closeAll(true); Hud.ribbon(t('ribbon.demoSaved'), { force: true }); }),
      jump('Jump to a story', () => { MapView.letGo(); Sheets.closeAll(true); if (!storyFound('clock')) ST.stories.clock = { found: Date.now(), visited: true }; if (MapView.atlas) MapView.leaveAtlas(); MapView.follow = false; MapView.centerOn(1110, 1011, MapView.cssH * .2); Screens.story('clock'); }),
      jump('Jump to the recap', () => { Sheets.closeAll(true); if (Walk.state !== 'idle') { Walk.finish(); return; } const res = Walk.sample(); MapView.hero.x = res.path[res.path.length - 1][0]; MapView.hero.y = res.path[res.path.length - 1][1]; ST.hero = [MapView.hero.x, MapView.hero.y]; MapView.pet.x = MapView.hero.x - 16; MapView.pet.y = MapView.hero.y + 3; MapView.centerOn(MapView.hero.x, MapView.hero.y); Hud.update(); Screens.recap(res, true); }),
      jump('Jump to the postcard', () => { Sheets.closeAll(true); ensureSomeWalk(); Screens.postcard(); }),
      jump('Jump to the unlock screen', () => { Sheets.closeAll(true); Screens.unlock(); })));
  return box;
}
function ensureSomeWalk() {
  if (ST.walks.length) return;
  Walk.sample(); Hud.update();
}
function restartAll() {
  const keep = { lang: ST.lang, style: ST.style, levels: ST.levels, time: ST.time, sfx: ST.sfx, haptics: ST.haptics, calm: ST.calm, units: ST.units, ambience: ST.ambience };
  if (Walk.state !== 'idle') { clearTimeout(Walk.timer); Walk.state = 'idle'; }
  Sheets.closeAll(true); Dialog.closeAll(); Hud.ribbon(null, { force: true });
  ST = Object.assign(freshState(), keep);
  ST.look.hat = 'sun';
  Store.clear(); save();
  rebuildExplored(); MapView.prints = []; MapView.atlas = false; MapView.route = MapView.draftPin = MapView.borrowed = null;
  applySettings(); Hud.build();
  Screens.welcome();
}

/* ---------- privacy and credits ---------- */
Screens.privacy = function (push) {
  card({ title: t('privacy.title'), size: 'tall', build: body => {
    body.append(h('p', null, t('privacy.summary')),
      h('h3', null, t('privacy.stays.title')), h('p', { class: 'small' }, t('privacy.stays.body')),
      h('h3', null, t('privacy.leaves.title')));
    ['map', 'weather', 'purchases', 'backup', 'email'].forEach(k => body.append(h('p', { class: 'small' }, t('privacy.leaves.' + k))));
    body.append(toggle(t('privacy.pause'), ST.paused, v => { ST.paused = v; if (v && Walk.state !== 'idle') { if (Walk.state === 'recording') Walk.finish(); else Walk.cancel(); } save(); }));
    body.append(textButton(t('privacy.delete.walks'), () => Dialog.confirm(t('privacy.delete.walks'), t('privacy.delete.walks.body'), t('common.delete'), () => { ST.walks = []; save(); Sheets.refresh(); }), { left: true }),
      textButton(t('privacy.delete.pins'), () => Dialog.confirm(t('privacy.delete.pins'), t('privacy.delete.pins.body'), t('common.delete'), () => { ST.pins = []; save(); MapView.dirty = true; }), { left: true }),
      textButton(t('privacy.delete.clouds'), () => Dialog.confirm(t('privacy.delete.clouds'), t('privacy.delete.clouds.body'), t('common.continue'), () => {
        ST.ops = [{ t: 'dot', x: Math.round(MapView.hero.x), y: Math.round(MapView.hero.y), r: 50 }]; ST.newTotal = 0; rebuildExplored(); MapView.explored = EXPLORED; MapView.prints = []; save(); Hud.update();
      }), { left: true }));
    body.append(h('h3', null, t('privacy.delete.all')), h('p', { class: 'small' }, t('privacy.delete.all.body')),
      holdButton(t('privacy.delete.hold'), 1500, () => {
        Sound.play('data.erase');
        ST.time = 'day';
        restartAll();
        Dialog.open({ title: t('privacy.deleted') });
      }, t('privacy.delete.all')));
  } }, push);
};
Screens.credits = function (push) {
  card({ title: t('credits.title'), size: 'tall', build: body => {
    body.append(h('p', { class: 'small' }, t('credits.map')), h('p', { class: 'small' }, t('credits.city', { source: 'City of Vancouver' })),
      h('p', { class: 'small' }, t('credits.fonts')), h('p', { class: 'small' }, t('credits.stories')));
    STORIES.forEach(s => body.append(h('a', { class: 'textbtn left', href: s.url, target: '_blank', rel: 'noopener noreferrer', lang: 'en' }, `${s.title}: ${s.source}`)));
    body.append(h('p', { class: 'small dim' }, t('settings.version', { version: '0.2' })));
  } }, push);
};
