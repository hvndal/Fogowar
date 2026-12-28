// Small UI kit: element builder, one bottom sheet (with a back step), confirm dialogs and one-line toasts.
// All text goes in through text nodes, so words from map tiles or Wikipedia can never become markup.
import { px, icon, prune } from './art.js';
import { t } from './i18n.js';
import { haptic } from './sound.js';
import { cloudCanvas } from './map/clouds.js';

export const $ = (sel, el) => (el || document).querySelector(sel);
export const isNight = () => document.documentElement.classList.contains('night');
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** let something play its way out, then drop it. It is dead to touch and to screen readers at once */
export function leave(el, ms = 190) {
  el.style.animation = '';                              // a touch on the title bar switches it off
  el.classList.add('leaving');
  el.inert = true;
  el.setAttribute('aria-hidden', 'true');
  setTimeout(() => { el.remove(); prune(); }, ms);
}
/** run a one-off CSS animation again */
export function replay(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}
/** grey lines where words are coming, with one slow shine; they show only if the wait is noticeable */
export function skeleton(lines, label) {
  return h('span', { class: 'skeleton' }, h('span', { class: 'sr' }, label),
    Array.from({ length: lines }, () => h('i', { 'aria-hidden': 'true' })));
}
/** the first weekly quest only: the map's own clouds and badges fly out. Never in the way of a finger */
export function celebrate() {
  if (calm()) return;
  const box = h('div', { class: 'burst', 'aria-hidden': 'true' });
  const prizes = ['icon.check', 'icon.quests', 'icon.story'];
  for (let i = 0; i < 12; i++) {
    let bit;
    if (i % 2) bit = icon(prizes[(i >> 1) % 3], 3);
    else {
      const c = cloudCanvas(isNight() ? 'night' : 'day', 1 + (i % 3), i % 4);
      bit = document.createElement('canvas');
      bit.width = c.w; bit.height = c.h;
      bit.getContext('2d').drawImage(c.canvas, 0, 0);
      bit.style.width = c.w * 2 + 'px';
    }
    const a = i / 12 * Math.PI * 2, far = 90 + (i % 3) * 35;
    bit.style.setProperty('--dx', Math.round(Math.cos(a) * far) + 'px');
    bit.style.setProperty('--dy', Math.round(Math.sin(a) * far * .7) + 'px');
    box.append(bit);
  }
  $('#hud').append(box);
  setTimeout(() => box.remove(), 1300);
}

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const k in (attrs || {})) {
    const v = attrs[k];
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function button(label, onclick, { kind = 'paper', cls = 'btn', ...attrs } = {}) {
  const b = h('button', { class: cls, type: 'button', ...attrs, onclick }, label);
  return px(b, kind);
}

export function toggle(label, on, onchange, note) {
  const b = h('button', { class: 'switch', type: 'button', role: 'switch', 'aria-checked': String(on) },
    h('span', { class: 'words' }, h('span', null, label), note ? h('span', { class: 'sub' }, note) : null),
    h('span', { class: 'knob', 'aria-hidden': 'true' }));
  b.addEventListener('click', () => {
    const next = b.getAttribute('aria-checked') !== 'true';
    b.setAttribute('aria-checked', String(next));
    onchange(next);
    haptic('light');                     // the knob snaps across
  });
  return b;
}

export function seg(options, value, onpick, label) {
  return h('div', { class: 'seg', role: 'group', 'aria-label': label }, options.map(o =>
    button(o.label, () => { if (o.v !== value) haptic('selection'); onpick(o.v); }, { kind: o.v === value ? 'sel' : 'paper', cls: 'segbtn', 'aria-pressed': String(o.v === value), lang: o.lang })));
}

/* ---------- the sheet ---------- */
let current = null;            // {el, body, foot, stack, opener}

function build(arrive) {
  const spec = current.stack[current.stack.length - 1];
  const { el, body, foot, head } = current;
  head.textContent = ''; body.textContent = ''; foot.textContent = '';
  const h2 = h('h2', { tabindex: '-1' }, spec.title);
  head.append(
    current.stack.length > 1 ? h('button', { class: 'iconbtn', type: 'button', 'aria-label': t('common.back'), onclick: () => back() }, icon('icon.back', 3, isNight())) : '',
    h2,
    h('button', { class: 'iconbtn', type: 'button', 'aria-label': t('common.close'), onclick: () => closeSheet() }, icon('icon.close', 3, isNight())));
  el.setAttribute('aria-label', spec.title);
  body.classList.toggle('arrive', !!arrive);          // entrances play on arrival, not on a redraw
  body.classList.remove('from-right', 'from-left');
  spec.build(body, foot);
  foot.hidden = !foot.childNodes.length;
  prune();
  return h2;
}

/** spec: {title, build(body, foot), onClose} */
export function openSheet(spec) {
  closeSheet(true, true);
  $('#layer').querySelectorAll('.sheet.leaving').forEach(old => old.remove());
  const el = h('div', { class: 'sheet win', role: 'dialog' });
  const head = h('div', { class: 'sheet-head' }), body = h('div', { class: 'sheet-body' }), foot = h('div', { class: 'sheet-foot' });
  el.append(head, body, foot);
  current = { el, head, body, foot, stack: [spec], opener: document.activeElement, at: performance.now() };
  $('#layer').append(el);
  swipeAway(el, head);
  build(true).focus({ preventScroll: true });
}
/** the card follows a finger on its title bar; let go low or fast and it leaves, otherwise it settles back */
function swipeAway(el, head) {
  let from = null, dy = 0, last = 0, at = 0, speed = 0;
  head.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    from = e.clientY; dy = speed = 0; last = from; at = e.timeStamp;
    head.setPointerCapture(e.pointerId);
    el.style.animation = 'none';
    el.style.transition = 'none';
  });
  head.addEventListener('pointermove', e => {
    if (from === null || el.classList.contains('leaving')) return;
    dy = Math.max(0, e.clientY - from);
    speed = (e.clientY - last) / Math.max(1, e.timeStamp - at); last = e.clientY; at = e.timeStamp;
    el.style.translate = `0 ${dy}px`;
    el.style.setProperty('--drag', dy + 'px');           // the way out carries on down from here
  });
  const end = e => {
    if (from === null) return;
    from = null;
    el.style.transition = '';
    if (el.classList.contains('leaving')) return;       // closed some other way while held
    if (e.type === 'pointerup' && current && current.el === el && (dy > 90 || (dy > 24 && speed > .5))) {
      closeSheet();
    } else { el.style.translate = ''; el.style.removeProperty('--drag'); }
  };
  head.addEventListener('pointerup', end);
  head.addEventListener('pointercancel', end);
}
export function pushSheet(spec) {
  if (!current) return openSheet(spec);
  current.stack.push(spec);
  build(true).focus({ preventScroll: true });
  current.body.scrollTop = 0;
  current.body.classList.add('from-right');
}
/** draw the top page again, keeping the scroll position */
export function refreshSheet() {
  if (!current) return;
  const y = current.body.scrollTop;
  build();
  current.body.scrollTop = y;
}
function back() {
  const spec = current.stack.pop();
  if (spec.onClose) spec.onClose();
  build().focus({ preventScroll: true });
  current.body.classList.add('from-left');
}
export function closeSheet(silent, instant) {
  if (!current) return;
  const { el, stack, opener } = current;
  current = null;
  for (const s of stack.reverse()) if (s.onClose) s.onClose();
  if (instant) { el.remove(); prune(); } else leave(el);
  if (silent !== true && opener && opener.isConnected && opener.focus) opener.focus({ preventScroll: true });
}
export const sheetOpen = () => !!current;
export const sheetAge = () => (current ? performance.now() - current.at : 0);
export const sheetTitle = () => (current ? current.stack[current.stack.length - 1].title : null);

/* ---------- confirm ---------- */
export function confirm({ title, body, ok, danger = false }) {
  return new Promise(resolve => {
    const done = v => { leave(scrim, 140); resolve(v); };
    const cancel = button(t('common.cancel'), () => done(false));
    const card = h('div', { class: 'dialog win', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': title },
      h('h2', null, title), body ? h('p', null, body) : null,
      button(ok, () => done(true), { kind: danger ? 'warn' : 'go' }), cancel);
    const scrim = h('div', { class: 'scrim' }, card);
    scrim.cancel = () => done(false);
    $('#layer').append(scrim);
    cancel.focus({ preventScroll: true });
    if (danger) haptic('warning');
  });
}

/* ---------- toast ---------- */
let toastTimer = 0;
/** busy: something is being waited for; bad: something went wrong (it shakes once, with the error tap) */
export function toast(text, ms = 3500, { busy = false, bad = false } = {}) {
  const box = $('#toast');
  clearTimeout(toastTimer);
  box.textContent = '';
  if (!text) return;
  const el = px(h('div', { class: 'toast' + (bad ? ' bad' : '') }, text,
    busy ? h('span', { class: 'dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')) : null));
  box.append(el);
  if (bad) haptic('error');
  toastTimer = setTimeout(() => leave(el, 180), ms);
}

document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const scrim = $('#layer .scrim:not(.leaving)');
  if (scrim) scrim.cancel();
  else if (current && current.stack.length > 1) back();
  else closeSheet();
});
