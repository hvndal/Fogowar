// Cards opened from the map: a story, a food spot, a pin, a campfire.
import { h, button, openSheet, pushSheet, closeSheet, sheetOpen, refreshSheet, confirm, isNight, skeleton } from './ui.js';
import { pixels, marker, icon, pet } from './art.js';
import { t, fmtDate, fmtDist, fmtTime, lang } from './i18n.js';
import { summary, articleUrl } from './stories.js';
import { newId } from './store.js';
import { play, haptic } from './sound.js';

const LICENCE = 'https://creativecommons.org/licenses/by-sa/4.0/';
const show = spec => (sheetOpen() ? pushSheet : openSheet)(spec);
const link = (href, text, cls) => h('a', { class: cls, href, target: '_blank', rel: 'noopener noreferrer' }, text);
const kindRow = (mark, text) => h('div', { class: 'row kind' }, pixels(marker(mark), 2), h('span', null, text));

export function storyCard(app, story) {
  show({
    title: story.title,
    build(body) {
      const text = h('p', { class: 'prose', lang: story.lang });
      const load = () => {
        text.setAttribute('aria-busy', 'true');
        text.replaceChildren(skeleton(5, t('story.loading')));
        summary(story.lang, story.title).then(s => {
          text.textContent = s;                              // Wikipedia's words: text only
          text.classList.add('came');
          text.removeAttribute('aria-busy');
        }, () => {
          text.removeAttribute('aria-busy');
          text.replaceChildren(h('span', { lang, role: 'status' }, t('story.error')),
            h('button', { class: 'textbtn left', type: 'button', lang, onclick: load }, t('common.retry')));
        });
      };
      load();
      const found = app.state.found.find(f => f.id === story.id);
      body.append(
        kindRow('marker.story', t('story.kind')),
        found
          ? h('div', { class: 'stamp' + (Date.now() - found.t < 4000 ? ' land' : '') }, icon('icon.check', 2, isNight()), h('span', null, t('story.found', { date: fmtDate(found.t) })))
          : h('p', { class: 'small dim' }, t('story.notFound', { distance: fmtDist(60) })),
        text,
        link(articleUrl(story.lang, story.title), t('story.readMore'), 'textbtn'),
        link(LICENCE, t('story.credit'), 'credit-line'));
    }
  });
}

export function foundList(app) {
  show({
    title: t('stories.title'),
    build(body) {
      if (!app.state.found.length) body.append(h('div', { class: 'empty' }, pixels(pet(app.state.pet.sp, 'down', 'idle', 0), 4), h('p', null, t('stories.none'))));
      for (const s of app.state.found.slice().sort((a, b) => b.t - a.t).slice(0, 200)) {
        body.append(h('button', { class: 'listrow', type: 'button', lang: s.lang, onclick: () => storyCard(app, s) },
          pixels(marker('marker.story'), 2),
          h('span', { class: 'main' }, h('span', { class: 'prose' }, s.title), h('span', { class: 'sub', lang }, fmtDate(s.t))),
          h('span', { class: 'chev', 'aria-hidden': 'true' }, '>')));
      }
    }
  });
}

export function foodCard(app, spot) {
  openSheet({
    title: spot.name,
    build(body, foot) {
      body.append(kindRow('marker.food', t('food.kind')), h('p', { class: 'small dim' }, t('food.source')));
      foot.append(button(t('pin.new'), () => newPin(app, spot.lat, spot.lon, spot.name), { kind: 'go' }));
    }
  });
}

function noteField(value) {
  const area = h('textarea', { maxlength: '500', placeholder: t('pin.placeholder'), 'aria-label': t('pin.note'), rows: '3' });
  area.value = value;
  return area;
}

export function newPin(app, lat, lon, text = '') {
  let value = String(text).slice(0, 500);
  openSheet({
    title: t('pin.new'),
    build(body, foot) {
      const area = noteField(value);
      area.addEventListener('input', () => { value = area.value; });
      body.append(kindRow('marker.memory', t('pin.private')), area);
      foot.append(button(t('common.save'), () => {
        app.state.pins.push({ id: newId(), lat, lon, note: value.trim(), t: Date.now() });
        play('stamp'); haptic('success');
        app.save(0);
        app.refreshMarkers();
        closeSheet(true);
      }, { kind: 'go' }));
    }
  });
}

export function pinCard(app, pin) {
  let editing = false, value = pin.note;
  openSheet({
    title: t('pin.title'),
    build(body, foot) {
      body.append(kindRow('marker.memory', fmtDate(pin.t)));
      if (editing) {
        const area = noteField(value);
        area.addEventListener('input', () => { value = area.value; });
        body.append(area);
        foot.append(button(t('common.save'), () => {
          pin.note = value.trim(); editing = false;
          app.save(0); app.refreshMarkers(); refreshSheet();
        }, { kind: 'go' }));
      } else {
        if (pin.note) body.append(h('p', { class: 'prose note' }, pin.note));
        foot.append(button(t('common.edit'), () => { editing = true; refreshSheet(); }));
      }
      body.append(h('p', { class: 'small dim' }, t('pin.private')));
      foot.append(button(t('common.delete'), async () => {
        if (!await confirm({ title: t('pin.deleteAsk'), ok: t('common.delete'), danger: true })) return;
        app.state.pins = app.state.pins.filter(p => p.id !== pin.id);
        app.map.puff(pin.lat, pin.lon);
        app.save(0); app.refreshMarkers(); closeSheet(true);
      }, { kind: 'warn' }));
    }
  });
}

export function campfireCard(app, fire) {
  openSheet({
    title: t('fire.title'),
    build(body) {
      body.append(
        h('div', { class: 'center' }, pixels(marker('campfire.lit'), 5, 'fire')),
        h('p', { class: 'center' }, t('fire.body', { time: fmtTime(fire.s) })),
        h('p', { class: 'center small dim' }, t('pin.private')));
    }
  });
}
