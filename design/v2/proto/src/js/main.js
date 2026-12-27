/* boot */
(async function main() {
  DATA = await unpack(window.__PACK);
  DATA.char.id = 'char'; DATA.pets.id = 'pets'; DATA.icons.id = 'icons'; DATA.props.id = 'props';
  initPalette();
  redrawArt();
  Shield.init();
  await Promise.all(Object.entries(window.__IMG).map(async ([k, v]) => { IMG[k] = await loadImage(v); }));
  try {
    await Promise.all([document.fonts.load('18px JerseyP'), document.fonts.load('16px DotP', 'あ歩')]);
  } catch (e) { /* the fallback font still reads */ }
  initWorld(IMG.road_mask, IMG.water_mask);
  Fog.init(IMG.fog_clouds);

  const saved = Store.load();
  ST = saved && saved.v === 2 ? Object.assign(freshState(), saved) : freshState();
  if (!saved) ST.look.hat = 'sun';
  LANG = ST.lang && LANGS.includes(ST.lang) ? ST.lang : pickLang();
  phone().lang = LANG; document.documentElement.lang = LANG;
  rebuildExplored();
  MapView.explored = EXPLORED;

  const turned = () => window.matchMedia && window.matchMedia('(pointer: coarse)').matches && window.innerHeight < 500;
  const frame = () => document.body.classList.toggle('framed', window.innerWidth >= 600 && !turned());   // a phone on its side stays full screen
  frame(); window.addEventListener('resize', frame);
  applySettings();
  MapView.init();
  firstTap();
  Hud.build();
  if (ST.onboarded) {
    placeHero();
    MapView.centerOn(MapView.hero.x, MapView.hero.y);
  } else Screens.welcome();
  MapView.hint = { x: STORIES[0].x, y: STORIES[0].y };
  $('#boot').classList.add('done');

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if ($('#dialogs').lastChild) $('#dialogs').lastChild.remove();
    else if (Sheets.stack.length > 1) Sheets.pop();
    else Sheets.closeAll();
  });
  if (window.matchMedia) {
    const q = window.matchMedia('(prefers-color-scheme: dark)');
    if (q.addEventListener) q.addEventListener('change', applySkin);
  }
  // the pet's nose: it turns toward the nearest hidden thing
  setInterval(() => {
    const h_ = MapView.hero;
    const near = STORIES.filter(s => !storyFound(s.id)).concat(cafes().filter(c => !EXPLORED.has(c.x, c.y)))
      .map(s => ({ x: s.x, y: s.y, d: Math.hypot(s.x - h_.x, s.y - h_.y) })).sort((a, b) => a.d - b.d)[0];
    MapView.hint = near && near.d < 300 ? near : null;
  }, 2000);
  // ambience only while walking, unless the person chose otherwise
  setInterval(() => Sound.ambient(Walk.state === 'recording', MapView.time), 1700);
  window.__app = { get state() { return ST; }, MapView, Walk, Screens, Sheets, Hud, Sound, get explored() { return EXPLORED; } };
})().catch(err => {
  console.error(err);
  const b = document.getElementById('boot');
  if (b) b.textContent = 'This prototype could not start in this browser.';
});
