// The app around the map: location, fog, the few controls on screen, and saving.
import { createMap } from './map/index.js';
import { Cells, distance } from './cells.js';
import { Store, freshState } from './store.js';
import { Tracker, campfires, RULES } from './tracker.js';
import { lightAt, seasonAt } from './sky.js';
import { nearby, wikiLang } from './stories.js';
import { famous } from './famous.js';
import { loadStrings, t, setUnits, lang } from './i18n.js';
import { heroFrames, petFrames, icon, px, paintSkin } from './art.js';
import { h, $, button, toast, closeSheet, confirm, refreshSheet, sheetOpen, sheetAge, sheetTitle, leave, replay, celebrate } from './ui.js';
import { feel, play, haptic, listenForTaps } from './sound.js';
import { native, post } from './native.js';
import { openMenu, questGoal } from './menu.js';
import { storyCard, foodCard, pinCard, newPin, campfireCard } from './cards.js';

const CITY_ZOOM = 12;          // stories only when looking at a city or closer
const FOOD_ZOOM = 16.3;        // one step closer than home, so the first view stays a map
const HOME_ZOOM = 15.5;        // a few blocks each side, close enough for houses to read as little blocks
const WIDEST_HOME = 13;        // where there is little on the map, open out one step: still close enough to be about you

let state, cells, tracker, map;
let position = null;           // {lat, lon, accuracy, t}
let facing = 'down', moving = false, stillTimer = 0;
let running = false, watchId = null, denied = false, flyZoom = 0, wakeLock = null, erased = false;
let following = false;
let arriving = false;          // "Show where I am" was pressed: mark the landing when the map gets there
let stories = [], known = [], food = [], fires = [], markerKey = '';

/* ---------- saving ---------- */
let saveTimer = 0;
/** resolves false if nothing was written because another open copy is newer */
function flush() {
  clearTimeout(saveTimer); saveTimer = 0;
  if (erased) return Promise.resolve(true);
  return Store.save(state, cells);
}
const saveFailed = e => { console.warn(e); toast(t('storage.off'), 6000); return false; };
/** delay 0 saves now; resolves false if it could not */
function save(delay = 1500) {
  if (delay === 0) return flush().then(() => true, saveFailed);
  if (!saveTimer) saveTimer = setTimeout(() => flush().catch(saveFailed), delay);
  return Promise.resolve(true);
}

/** an out-of-date copy writes nothing: once it is the one in front, it starts again from what is on disk */
let reloading = false;
function reloadIfStale() {
  if (!Store.stale || reloading || erased || document.hidden || !document.hasFocus()) return;
  reloading = true;
  location.reload();
}

/** after the first cleared ground, ask the browser not to throw the map away */
function keepSafe() {
  if (native || state.askedKeep || !Store.db) return;
  state.askedKeep = true;
  const ask = navigator.storage && navigator.storage.persist ? navigator.storage.persist() : Promise.resolve(false);
  ask.catch(() => false).then(kept => {
    if (!kept && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches) toast(t('storage.keep'), 9000);
  });
}

/* ---------- the explorer on the map ---------- */
function updatePlayer() {
  paintLocate();
  const hide = !position || state.paused || denied;
  map.setPlayer({
    lat: hide ? null : position.lat, lon: hide ? null : position.lon, moving: !hide && moving,
    frames: heroFrames(state.look, moving ? facing : 'down'),
    pet: petFrames(state.pet.sp, moving ? facing : 'down')
  });
}

function setPosition(fix) {
  const prev = position;
  position = { lat: fix.lat, lon: fix.lon, accuracy: fix.accuracy, t: fix.t };
  if (prev && fix.accuracy <= RULES.accuracy) {
    const d = distance(prev.lat, prev.lon, fix.lat, fix.lon), dt = (fix.t - prev.t) / 1000;
    const speed = fix.speed >= 0 && fix.speed !== null ? fix.speed : dt > 0 && dt < 30 ? d / dt : 0;
    if (speed > .6 && d > 2) {
      const east = (fix.lon - prev.lon) * Math.cos(fix.lat * Math.PI / 180), north = fix.lat - prev.lat;
      facing = Math.abs(east) > Math.abs(north) ? (east > 0 ? 'right' : 'left') : (north > 0 ? 'up' : 'down');
      moving = true;
      clearTimeout(stillTimer);
      stillTimer = setTimeout(() => { moving = false; updatePlayer(); }, 6000);
    }
  }
  updatePlayer();
}

let roughlyAt = 0;             // the zoom of a first, rough flight: a sharper fix flies the rest of the way
function fly() {
  if (!position || !flyZoom) return;
  const home = flyZoom, zoom = position.accuracy > 5000 ? 10 : position.accuracy > 1000 ? 13 : home;
  if (zoom !== home && zoom === roughlyAt) return;
  toast('');
  map.setView({ lat: position.lat, lon: position.lon, zoom }, { animate: true });
  map.setFollow(true);
  setFollowing(true);
  roughlyAt = zoom === home ? 0 : zoom;
  flyZoom = zoom === home ? 0 : home;          // (set last: moving the map may report "no longer following")
  if (zoom === HOME_ZOOM) widen(HOME_ZOOM);
}

/* A field or a forest at home zoom looks like a map that failed: open out until a road or a name shows.
   Only straight after flying there, and never once the person has touched the map. */
let widening = 0;
const stopWidening = () => clearTimeout(widening);
function widen(from, tries = 0) {
  stopWidening();
  widening = setTimeout(() => {
    if (!following || !position || Math.abs(map.getView().zoom - from) > .3 && tries > 3) return;
    const quiet = map.quiet();
    if (quiet === null) { if (tries < 40) widen(from, tries + 1); return; }
    const to = Math.max(WIDEST_HOME, from - 2);
    if (!quiet || to >= from) return;
    map.setView({ zoom: to }, { animate: true });
    widen(to, 0);
  }, 600);
}

/* ---------- location in ---------- */
let lastCloud = 0, lastBuzz = 0, roughTold = false;

function onFixes(list, fromPhone) {
  list.sort((a, b) => a.t - b.t);
  let added = 0, handled = false, latest = null;
  for (const fix of list) {
    const r = tracker.push(fix);
    if (r) { handled = true; added += r.newCells; }
    if (Number.isFinite(fix.lat) && Number.isFinite(fix.lon) && Math.abs(fix.lat) <= 85 && Math.abs(fix.lon) <= 180 &&
        fix.accuracy >= 0 && fix.accuracy <= Math.max(200, position ? position.accuracy : 100000) && fix.t >= (latest || position || fix).t) latest = fix;
  }
  if (latest && !state.paused) {
    setPosition(latest);
    if (flyZoom) fly();
    if (!fromPhone && latest.accuracy > RULES.accuracy && !roughTold) { roughTold = true; toast(t('loc.rough'), 5000); }
  }
  if (added) {
    keepSafe();
    map.redrawFog();
    if (position) map.puff(position.lat, position.lon);
    const now = Date.now();
    if (now - lastCloud > 9000) { lastCloud = now; play('cloud'); }
    if (now - lastBuzz > 30000) { lastBuzz = now; haptic('light'); }
    refreshMarkers();
  }
  if (handled) { checkQuest(); stampStories(); save(); }
}

function onBrowserPosition(p) {
  const c = p.coords;
  denied = false;
  onFixes([{ lat: c.latitude, lon: c.longitude, accuracy: c.accuracy, speed: c.speed, heading: c.heading, t: Math.round(p.timestamp) }]);
}
function onBrowserError(e) {
  if (e.code === 1) {                                          // refused: one plain line, and the map stays
    denied = true; flyZoom = 0; position = null;
    stopLocation();
    state.locWanted = false;
    save(0);
    updatePlayer();
    toast(t('loc.denied.web'), 10000, { bad: true });
  } else if (!position) toast(t('loc.unavailable'), 5000, { bad: true });
}

function startLocation() {
  if (state.paused) return;
  running = true;
  if (native) post({ type: 'start' });
  else if (!navigator.geolocation) onBrowserError({ code: 2 });
  else if (watchId === null) {
    denied = false;
    watchId = navigator.geolocation.watchPosition(onBrowserPosition, onBrowserError,
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
  }
  wake();
}
function stopLocation() {
  running = false;
  tracker.reset();
  if (native) post({ type: 'pause' });
  else if (watchId !== null) { navigator.geolocation.clearWatch(watchId); watchId = null; }
  if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
}
async function wake() {
  if (native || !running || document.hidden || !navigator.wakeLock || (wakeLock && !wakeLock.released)) return;
  try { wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* low battery or not allowed */ }
}

function askLocation() {
  closeWelcome();
  state.locWanted = true;
  arriving = true;
  flyZoom = HOME_ZOOM;
  roughlyAt = 0;
  save(0);
  if (native && denied) { toast(t('loc.denied.app'), 10000, { bad: true }); post({ type: 'start' }); return; }
  if (position && running) { fly(); return; }
  toast(t('loc.finding'), 20000, { busy: true });
  startLocation();
}

async function locate() {
  if (state.paused) {
    if (await confirm({ title: t('chip.paused'), body: t('pause.note'), ok: t('pause.resume') })) { setPaused(false); askLocation(); }
    return;
  }
  if (!position || !running) { askLocation(); return; }
  const v = map.getView(), near = v.zoom >= HOME_ZOOM - .2;      // (the map rounds to whole pixels)
  map.setView({ lat: position.lat, lon: position.lon, zoom: near ? v.zoom : HOME_ZOOM }, { animate: true });
  map.setFollow(true);
  setFollowing(true);
  if (!near) widen(HOME_ZOOM);
}

function setPaused(on) {
  if (on === state.paused) return;
  state.paused = on;
  if (on) {
    state.pausedAt = Date.now();
    flyZoom = 0; moving = false;
    stopLocation();
    toast('');
  } else {
    state.resumedAt = Date.now();
    if (state.locWanted) startLocation();
  }
  save(0);
  updatePlayer();
  updateChip();
}

/* ---------- quest, stories, markers ---------- */
function checkQuest() {
  tracker.rollWeek(Date.now());
  const first = !state.questsDone;
  if (!tracker.settle(questGoal())) return;                // last week counts too, if its walk arrived late
  play('quest'); haptic('success');
  if (first) celebrate();
  toast(t('quest.done') + (first ? ' ' + t('quest.crown') : ''), 8000);
}

/** the famous places, then whatever was found near the middle of the map that is not one of them */
const allStories = () => known.concat(stories.filter(s => !known.some(k => k.id === s.id)));

/** "found in person": the cleared ground (or the spot you stand on) is within 60 m */
function stampStories() {
  const here = position && !state.paused && position.accuracy <= RULES.accuracy && Date.now() - position.t < 120000 ? position : null;
  const got = allStories().filter(s => !state.found.some(f => f.id === s.id) &&
    ((here && distance(here.lat, here.lon, s.lat, s.lon) <= 60) || cells.near(s.lat, s.lon, 25)));
  if (!got.length) return;
  for (const s of got) state.found.push({ id: s.id, title: s.title, lang: s.lang, lat: s.lat, lon: s.lon, t: Date.now() });
  play('stamp'); haptic('success');
  toast(t('story.stamped', { title: got[0].title }), 5000);
  save(0);
  if (got.some(s => s.title === sheetTitle())) refreshSheet();
}

function refreshMarkers() {
  const zoom = map.getView().zoom;
  fires = campfires(state.dwell);
  const list = [];
  // famous places show from the whole world down; local stories once you are looking at a city
  for (const s of zoom >= CITY_ZOOM ? allStories() : known) list.push({ id: 's:' + s.id, lat: s.lat, lon: s.lon, kind: known.includes(s) ? 'place' : 'story', name: s.title });
  if (zoom >= FOOD_ZOOM) for (const f of food) list.push({ id: 'f:' + f.id, lat: f.lat, lon: f.lon, kind: 'food', name: f.name });
  for (const p of state.pins) list.push({ id: 'p:' + p.id, lat: p.lat, lon: p.lon, kind: 'pin', name: p.note.split('\n')[0].slice(0, 40) || t('pin.title') });
  fires.forEach((f, i) => list.push({ id: 'c:' + i, lat: f.lat, lon: f.lon, kind: 'campfire', name: t('fire.title') }));
  const key = list.map(m => `${m.id}@${m.lat.toFixed(5)},${m.lon.toFixed(5)}=${m.name}`).join('|');
  if (key === markerKey) return;
  markerKey = key;
  map.setMarkers(list);
}

function openMarker(id) {
  const kind = String(id)[0], rest = String(id).slice(2);
  haptic('light');
  closeWelcome();
  if (kind === 's') { const s = allStories().find(x => x.id === rest); if (s) storyCard(app, s); }
  else if (kind === 'f') { const f = food.find(x => String(x.id) === rest); if (f) foodCard(app, f); }
  else if (kind === 'p') { const p = state.pins.find(x => x.id === rest); if (p) pinCard(app, p); }
  else if (kind === 'c' && fires[rest]) campfireCard(app, fires[rest]);
}

let asked = null, asking = false, notBefore = 0, lastZoom = 0;
async function updateStories() {
  const v = map.getView(), zooming = Math.abs(v.zoom - lastZoom) > .05;
  lastZoom = v.zoom;
  if (v.zoom < CITY_ZOOM || zooming) return;               // not while still flying in: ask once, on arrival
  const metresPerPx = 40075016.686 * Math.cos(v.lat * Math.PI / 180) / (256 * 2 ** v.zoom);
  const radius = Math.max(500, Math.min(10000, Math.hypot(innerWidth, innerHeight) / 2 * metresPerPx));
  if (asked && distance(asked.lat, asked.lon, v.lat, v.lon) < asked.radius * .35 && radius < asked.radius * 1.5 && radius > asked.radius / 1.5) return;
  if (asking || Date.now() < notBefore || navigator.onLine === false) return;
  asking = true;
  try {
    stories = await nearby(v.lat, v.lon, radius, wikiLang(lang));
    asked = { lat: v.lat, lon: v.lon, radius };
    notBefore = Date.now() + 3000;
    refreshMarkers();
    stampStories();
  } catch (e) {
    notBefore = Date.now() + 30000;
  }
  asking = false;
}

function updateFood() {
  const spots = map.getView().zoom >= FOOD_ZOOM && map.foodSpots ? map.foodSpots() : [];
  food = spots.filter(f => f && f.name && Number.isFinite(f.lat) && Number.isFinite(f.lon)).slice(0, 5);
  refreshMarkers();
}

/* ---------- screen furniture ---------- */
let chipText = '', light = '', season = '';
/** the name of where you are looking; nothing when the screen holds a whole region and no one name fits */
function updateChip() {
  const v = map.getView();
  const place = v.zoom < 3 ? t('chip.world') : v.zoom >= 9 ? map.placeName() : null;
  const text = state.paused ? [place, t('chip.paused')].filter(Boolean).join(' · ') : place || '';
  if (text === chipText) return;
  chipText = text;
  const chip = $('#chip');
  chip.textContent = text;
  chip.hidden = !text;
  if (text) replay(chip, 'changed');
}

function setFollowing(on) {
  following = on;
  paintLocate();
}
function paintLocate() {
  const b = $('#locate'), on = following && !!position && !state.paused && !denied;
  b.setAttribute('aria-pressed', String(on));
  px(b, on ? 'sel' : 'paper');
}

function updateSky() {
  const v = map.getView();
  const at = v.zoom >= 6 ? v : position;                  // the sun where you are looking; far out, where you are
  const l = at ? lightAt(at.lat, at.lon) : 'day';
  const s = seasonAt((at || v).lat);
  if (s !== season) { season = s; map.setSeason(s); }
  if (l === light) return;
  light = l;
  map.setLight(l);
  document.documentElement.classList.toggle('night', l === 'night');
  $('meta[name="theme-color"]').setAttribute('content', l === 'night' ? '#2a1f3d' : '#fff6e0');
  paintHudIcons();
  paintSkin();
  if (sheetOpen()) refreshSheet();
}

function paintHudIcons() {
  const night = document.documentElement.classList.contains('night');
  $('#locate').replaceChildren(icon('icon.recentre', 3, night));
  $('#menu').replaceChildren(icon('menu', 3, night));
}

function buildHud() {
  const locateButton = $('#locate'), menuButton = $('#menu');
  locateButton.setAttribute('aria-label', t('btn.locate'));
  menuButton.setAttribute('aria-label', t('btn.menu'));
  $('#map').setAttribute('aria-label', t('map.label'));
  px($('#chip'));
  px(locateButton); px(menuButton);
  locateButton.addEventListener('click', () => { locate(); });
  for (const touch of ['pointerdown', 'wheel', 'keydown']) $('#map').addEventListener(touch, stopWidening, { passive: true });
  menuButton.addEventListener('click', () => { closeWelcome(); openMenu(app); });
  paintHudIcons();
  paintSkin();

  const net = $('#net');
  px(net);
  const connection = () => {
    const off = navigator.onLine === false;
    net.textContent = off ? t('net.offline') : '';
    net.hidden = !off;
  };
  window.addEventListener('online', connection);
  window.addEventListener('offline', connection);
  connection();
}

/* ---------- first open ---------- */
function welcome() {
  document.documentElement.classList.add('first');
  $('#layer').append(h('div', { class: 'welcome win', role: 'dialog', 'aria-label': 'Mosswalk' },
    h('h1', null, 'Mosswalk'),
    h('p', null, t('welcome.line')),
    button(t('welcome.locate'), askLocation, { kind: 'go' }),
    h('button', { class: 'textbtn', type: 'button', onclick: () => { closeWelcome(); save(0); } }, t('welcome.browse'))));
  paintSkin();
}
function closeWelcome() {
  const card = $('#layer .welcome:not(.leaving)');
  if (!card) return;
  leave(card);
  document.documentElement.classList.remove('first');
  state.seen = true;
}

/** the whole world, as wide as the engine goes (the height of the screen), turned to the side the phone's clock
    says you are on: the Americas, Europe and Africa, or Asia and Australia */
function worldView() {
  const east = -new Date().getTimezoneOffset() / 4;             // degrees east, roughly
  return { lat: 20, lon: east < -15 ? -96 : east > 60 ? 108 : 16, zoom: 0 };
}

/* ---------- what the menu and cards may do ---------- */
const app = {
  get state() { return state; },
  get cells() { return cells; },
  get map() { return map; },
  position: () => (state.paused || denied ? null : position),
  save,
  refreshMarkers: () => refreshMarkers(),
  updatePlayer: () => updatePlayer(),
  setPaused,
  setLanguage(v) {
    state.settings.lang = v;
    save(0).then(() => location.reload());
  },
  setUnits(v) { state.settings.units = v; setUnits(v); save(); },
  setFeel(key, v) { state.settings[key] = v; feel[key] = v; save(); },
  restored() {
    tracker.reset();
    map.redrawFog();
    markerKey = '';
    refreshMarkers();
    updatePlayer();
  },
  async erase() {
    stopLocation();
    closeSheet(true);
    const fresh = freshState();
    fresh.settings = state.settings;
    fresh.lastT = Date.now();                              // anything the phone still holds is older: ignored
    erased = true;
    try {
      await Store.wipe(fresh);
      if (window.caches) await caches.delete('mosswalk-tiles-v1').catch(() => {});   // they show where you have looked
      location.reload();
    } catch (e) {
      erased = false;
      toast(t('backup.failed'), 3500, { bad: true });
    }
  }
};

/* ---------- start ---------- */
function bridge() {
  window.mosswalkNative = {
    /** resolves to the newest time that is safely stored; the app resends until it hears it */
    async locations(list) {
      if (!Array.isArray(list) || erased || Store.stale) return null;
      const fixes = list.filter(f => f && Number.isFinite(f.t));
      if (!fixes.length) return Store.durableT;
      const newest = fixes.reduce((m, f) => Math.max(m, f.t), 0);
      onFixes(fixes, true);
      const kept = await flush();
      return Store.db && kept ? newest : null;             // nothing on disk: let the phone keep them
    },
    status(s) {
      if (!s) return;
      if (s.authorized === 'denied') {
        const news = !denied;                             // the phone repeats it each time the app comes back
        denied = true; flyZoom = 0;
        if (news && state.locWanted) toast(t('loc.denied.app'), 10000, { bad: true });
      } else {
        denied = false;
        if (s.precise === false && s.authorized !== 'notDetermined' && state.locWanted && !roughTold) { roughTold = true; toast(t('loc.rough'), 6000); }
      }
      updatePlayer();
    }
  };
}

function registerWorker() {
  if (location.protocol === 'https:' && navigator.serviceWorker) navigator.serviceWorker.register('./sw.js').catch(() => {});
}

async function start() {
  await Store.open();
  const saved = await Store.load();                        // if this throws, nothing is overwritten
  state = saved.state;
  cells = new Cells();
  cells.load(saved.chunks);
  tracker = new Tracker(state, cells, native ? { speed: 13 } : {});    // the iPhone lets bikes through up to 45 km/h
  tracker.rollWeek(Date.now());
  await loadStrings(state.settings.lang);
  setUnits(state.settings.units);
  known = famous(wikiLang(lang));
  feel.sound = state.settings.sound;
  feel.haptics = state.settings.haptics;
  listenForTaps();
  const faces = [document.fonts.load('18px JerseyP')];
  if (lang === 'ja') faces.push(document.fonts.load('16px DotP', 'あ地'));
  await Promise.race([Promise.allSettled(faces), new Promise(r => setTimeout(r, 1500))]);

  const opening = state.view || worldView();
  map = createMap($('#map'), { ...opening, lang });
  map.setExplored(cells);
  map.on('marker', openMarker);
  map.on('longpress', ({ lat, lon }) => { closeWelcome(); haptic('medium'); newPin(app, lat, lon); });
  // "this is you": felt when the explorer touches down, or on arrival if already standing there
  const landed = () => { if (arriving && position && !flyZoom) { arriving = false; haptic('light'); } };
  map.on('arrive', () => { if (!map.dropDue()) landed(); });
  map.on('land', landed);
  map.on('follow', on => { if (!on) flyZoom = 0; setFollowing(on); });   // you moved the map: stay put
  // a tap on the bare map puts the card away (the engine reports taps a moment late, so never a brand new card)
  map.on('tap', () => { if (sheetAge() > 500) closeSheet(); });
  let moveTimer = 0;                                       // while walking the camera never rests: throttle, not debounce
  map.on('move', () => {
    if (moveTimer) return;
    moveTimer = setTimeout(() => {
      moveTimer = 0;
      const v = map.getView();
      updateChip(); updateSky(); updateFood(); updateStories();
      state.view = { lat: v.lat, lon: v.lon, zoom: v.zoom };
      save(3000);
    }, 500);
  });

  buildHud();
  updateSky(); updateChip(); refreshMarkers();
  if (!Store.db) toast(t('storage.off'), 8000);
  Store.onStale = () => { stopLocation(); setTimeout(reloadIfStale, 0); };
  const lookAgain = () => { Store.changed().then(reloadIfStale, () => {}); };
  window.addEventListener('focus', lookAgain);
  window.addEventListener('pageshow', lookAgain);
  window.addEventListener('pointerdown', reloadIfStale, true);
  bridge();
  post({ type: 'ready' });

  if (!state.seen && !state.locWanted) welcome();
  else if (state.locWanted && !state.paused) {
    let permission = '';
    if (!native) { try { permission = (await navigator.permissions.query({ name: 'geolocation' })).state; } catch (e) { /* not offered */ } }
    if (permission !== 'denied') {
      flyZoom = state.view && state.view.zoom >= HOME_ZOOM - .2 ? state.view.zoom : HOME_ZOOM;
      startLocation();
    }
  } else if (state.paused) post({ type: 'pause' });

  // names and food arrive as map tiles load; the sun moves; time spent adds up while the phone lies still
  setInterval(() => { if (!document.hidden) { updateChip(); updateFood(); updateStories(); } }, 2000);
  setInterval(() => {
    if (document.hidden) return;
    updateSky();
    tracker.tick();
    tracker.rollWeek(Date.now());
    refreshMarkers();
    save();
  }, 60000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { flush().catch(saveFailed); return; }
    lookAgain(); wake(); updateSky(); updateChip();
  });
  window.addEventListener('pagehide', () => { flush().catch(saveFailed); });
  registerWorker();
  leave($('#boot'));
}

start().catch(err => {
  console.error(err);
  const boot = $('#boot');
  if (boot) boot.textContent = t('error.start') !== 'error.start' ? t('error.start') : 'Mosswalk could not start. Nothing has been deleted.';
});
