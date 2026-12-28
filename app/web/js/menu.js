// The one menu: pause, this week, explorer and pet, postcard, stories, backup, settings, privacy, erase, credits.
import { h, button, toggle, seg, openSheet, pushSheet, refreshSheet, confirm, toast, isNight, replay } from './ui.js';
import { pixels, icon, hero, pet, swatch, px } from './art.js';
import { t, fmtDist, miles, lang } from './i18n.js';
import { LOOK, PETS, LANGS } from './store.js';
import { RULES } from './tracker.js';
import { foundList, newPin } from './cards.js';
import { postcardSheet } from './postcard.js';
import { exportBackup, importBackup } from './backup.js';
import { haptic } from './sound.js';

const LANG_NAMES = { 'en-US': 'English (US)', 'en-CA': 'English (Canada)', ja: '日本語', 'es-US': 'Español (US)', 'pt-BR': 'Português (BR)', 'fr-CA': 'Français (CA)' };
export const questGoal = () => (miles() ? 1609.344 : 2000);

function row(iconEl, label, sub, onclick) {
  return h('button', { class: 'listrow', type: 'button', onclick },
    iconEl,
    h('span', { class: 'main' }, h('span', null, label), sub ? h('span', { class: 'sub' }, sub) : null),
    h('span', { class: 'chev', 'aria-hidden': 'true' }, '>'));
}
const section = label => h('h3', { class: 'section' }, label);

function quest(app) {
  const goal = questGoal(), done = app.state.week.done;
  const got = Math.min(goal, app.state.week.area / RULES.swath);
  const frac = done ? 1 : got / goal;
  return h('div', { class: 'panel quest' },
    h('div', { class: 'row between' }, h('strong', null, t('quest.title')), icon('icon.quests', 2, isNight())),
    h('span', null, done ? t('quest.done') : t('quest.goal', { distance: fmtDist(goal) })),
    h('span', { class: 'bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(frac * 100)) },
      h('i', { style: `width:${(frac * 100).toFixed(1)}%` })),
    done ? null : h('span', { class: 'small' }, t('quest.progress', { done: fmtDist(got), total: fmtDist(goal) })),
    app.state.questsDone ? h('span', { class: 'small dim' }, t('quest.count', { count: app.state.questsDone })) : null,
    app.state.area > 0 ? h('span', { class: 'small dim' }, t('stats.total', { distance: fmtDist(app.state.area / RULES.swath) })) : null);
}

export function openMenu(app) {
  openSheet({
    title: t('btn.menu'),
    build(body) {
      const S = app.state;
      const face = pixels(hero(S.look, 'down', 'idle', 0), 2);
      body.append(
        toggle(t('pause.label'), S.paused, v => { app.setPaused(v); }, t('pause.note')),
        quest(app),
        row(face, t('explorer.title'), S.pet.name || t('pet.default'), () => explorer(app)),
        row(icon('icon.camera', 3, isNight()), t('postcard.title'), null, () => postcardSheet(app)),
        row(icon('icon.story', 3, isNight()), t('stories.title'), String(S.found.length), () => foundList(app)),
        row(icon('icon.pin.add', 3, isNight()), t('pin.here'), null, () => {
          const p = app.position();
          if (p) newPin(app, p.lat, p.lon); else toast(t('pin.needLocation'), 5000);
        }),

        section(t('backup.title')),
        h('div', { class: 'seg' },
          button(t('backup.export'), () => exportBackup(app), { cls: 'segbtn' }),
          button(t('backup.import'), () => importBackup(app), { cls: 'segbtn' })),
        h('p', { class: 'small dim' }, t('backup.warning')),

        section(t('settings.title')),
        h('span', null, t('settings.language')),
        seg([{ v: 'auto', label: t('settings.auto') }, ...LANGS.map(l => ({ v: l, label: LANG_NAMES[l], lang: l }))],
          S.settings.lang, v => app.setLanguage(v), t('settings.language')),
        h('span', null, t('settings.units')),
        seg([{ v: 'auto', label: t('settings.auto') }, { v: 'km', label: t('settings.km') }, { v: 'mi', label: t('settings.mi') }],
          S.settings.units, v => { app.setUnits(v); refreshSheet(); }, t('settings.units')),
        toggle(t('settings.sound'), S.settings.sound, v => app.setFeel('sound', v)),
        toggle(t('settings.haptics'), S.settings.haptics, v => app.setFeel('haptics', v)),
        h('p', { class: 'small privacy' }, t('privacy.line')),
        button(t('erase.button'), async () => {
          if (await confirm({ title: t('erase.button'), body: t('erase.body'), ok: t('erase.confirm'), danger: true })) app.erase();
        }, { kind: 'warn' }),
        h('button', { class: 'textbtn', type: 'button', onclick: () => credits() }, t('credits.title')));
    }
  });
}

/** the font licence, read inside the app (there is no second window in the iPhone app) */
function licence(name) {
  pushSheet({
    title: name,
    build(body) {
      const text = h('p', { class: 'prose note', lang: 'en' }, t('story.loading'));
      fetch(`./fonts/${name}-OFL.txt`).then(r => r.text()).then(s => { text.textContent = s; }, () => { text.textContent = 'SIL Open Font License 1.1'; });
      body.append(text);
    }
  });
}

function credits() {
  pushSheet({
    title: t('credits.title'),
    build(body) {
      const a = (href, text) => h('a', { class: 'textbtn left', href, target: '_blank', rel: 'noopener noreferrer' }, text);
      body.append(
        h('p', { lang: 'en' }, 'OpenFreeMap © OpenMapTiles Data from OpenStreetMap'),
        a('https://www.openstreetmap.org/copyright', 'openstreetmap.org/copyright'),
        h('p', null, t('credits.stories')),
        h('p', null, t('credits.fonts')),
        h('button', { class: 'textbtn left', type: 'button', onclick: () => licence('Jersey15') }, 'Jersey 15 · OFL 1.1'),
        h('button', { class: 'textbtn left', type: 'button', onclick: () => licence('DotGothic16') }, 'DotGothic16 · OFL 1.1'));
    }
  });
}

/* ---------- explorer and pet ---------- */
let picked = 0;                    // when something was last chosen: the explorer gives one little hop
function swatches(app, key, category) {
  return h('div', { class: 'swatches', role: 'group', 'aria-label': t('explorer.' + key) }, LOOK[category].map(v => {
    const b = h('button', {
      class: 'swatch', type: 'button', 'aria-label': t('color.' + v), title: t('color.' + v), 'aria-pressed': String(app.state.look[category] === v),
      onclick: () => change(app, category, v)
    });
    b.style.background = swatch(category, v);
    return b;
  }));
}

function change(app, key, value) {
  app.state.look[key] = value;
  picked = Date.now();
  haptic('selection');
  app.save();
  app.updatePlayer();
  refreshSheet();
}

function tile(label, art, pressed, onclick, locked) {
  const b = h('button', { class: 'tile', type: 'button', 'aria-pressed': String(pressed), 'aria-disabled': locked ? 'true' : null, onclick: () => onclick(b) },
    art, h('span', null, label), locked ? icon('icon.lock', 1, false) : null);
  return px(b, pressed ? 'sel' : 'paper');
}

function explorer(app) {
  let timer = 0;
  const spec = {
    title: t('explorer.title'),
    onClose() { clearInterval(timer); },
    build(body) {
      clearInterval(timer);
      const S = app.state;
      const stage = document.createElement('canvas');
      stage.width = 44; stage.height = 34; stage.className = 'preview';
      stage.setAttribute('aria-hidden', 'true');
      const g = stage.getContext('2d');
      let f = 0;
      const draw = () => {
        g.clearRect(0, 0, 44, 34);
        g.drawImage(hero(S.look, 'down', 'walk', f), 6, 1);
        g.drawImage(pet(S.pet.sp, 'down', 'walk', f), 27, 16);
        f++;
      };
      draw();
      if (Date.now() - picked < 300) stage.classList.add('hop');
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) timer = setInterval(draw, 160);
      const head = look => {                                   // the head and shoulders of one choice
        const c = document.createElement('canvas');
        c.width = 24; c.height = 24;
        c.getContext('2d').drawImage(hero(look, 'down', 'idle', 0), 0, 0, 24, 24, 0, 0, 24, 24);
        return pixels(c, 2);
      };
      const locked = v => v === 'crown' && !S.questsDone;
      body.append(
        stage,
        section(t('explorer.skin')), swatches(app, 'skin', 'skin'),
        section(t('explorer.hair')),
        h('div', { class: 'grid' }, LOOK.hairStyle.map(v => tile(t('hair.' + v), head({ ...S.look, hairStyle: v, hat: 'none' }),
          S.look.hairStyle === v, () => change(app, 'hairStyle', v)))),
        section(t('explorer.hairColor')), swatches(app, 'hairColor', 'hair'),
        section(t('explorer.topColor')), swatches(app, 'topColor', 'top'),
        section(t('explorer.hat')),
        h('div', { class: 'grid' }, LOOK.hat.map(v => tile(v === 'none' ? t('explorer.none') : t('hat.' + v), head({ ...S.look, hat: v }),
          S.look.hat === v, b => { if (locked(v)) { replay(b, 'shake'); toast(t('explorer.locked'), 4000); } else change(app, 'hat', v); }, locked(v)))),
        section(t('pet.title')),
        h('div', { class: 'grid' }, PETS.map(v => tile(t('pet.' + v), pixels(pet(v, 'down', 'idle', 0), 3), S.pet.sp === v, () => {
          S.pet.sp = v; picked = Date.now(); haptic('selection'); app.save(); app.updatePlayer(); refreshSheet();
        }))),
        h('label', { class: 'field' }, h('span', null, t('pet.name')),
          h('input', {
            type: 'text', maxlength: '16', value: S.pet.name, placeholder: t('pet.default'), autocomplete: 'off', lang,
            oninput: e => { S.pet.name = e.target.value.slice(0, 16); app.save(); }
          })));
    }
  };
  pushSheet(spec);
}
