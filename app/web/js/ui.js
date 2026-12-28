// Small UI kit: element builder, one bottom sheet (with a back step), confirm dialogs and one-line toasts.
// All text goes in through text nodes, so words from map tiles or Wikipedia can never become markup.
import { px, icon, prune } from './art.js';
import { t } from './i18n.js';
import { play, haptic } from './sound.js';

export const $ = (sel, el) => (el || document).querySelector(sel);
export const isNight = () => document.documentElement.classList.contains('night');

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
  const b = h('button', { class: cls, type: 'button', ...attrs, onclick: e => { play('tap'); haptic('light'); onclick(e); } }, label);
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
    play('tap'); haptic('light');
  });
  return b;
}

export function seg(options, value, onpick, label) {
  return h('div', { class: 'seg', role: 'group', 'aria-label': label }, options.map(o =>
    button(o.label, () => onpick(o.v), { kind: o.v === value ? 'sel' : 'paper', cls: 'segbtn', 'aria-pressed': String(o.v === value), lang: o.lang })));
}

/* ---------- the sheet ---------- */
let current = null;            // {el, body, foot, stack, opener}

function build() {
  const spec = current.stack[current.stack.length - 1];
  const { el, body, foot, head } = current;
  head.textContent = ''; body.textContent = ''; foot.textContent = '';
  const h2 = h('h2', { tabindex: '-1' }, spec.title);
  head.append(
    current.stack.length > 1 ? h('button', { class: 'iconbtn', type: 'button', 'aria-label': t('common.back'), onclick: () => { play('close'); back(); } }, icon('icon.back', 3, isNight())) : '',
    h2,
    h('button', { class: 'iconbtn', type: 'button', 'aria-label': t('common.close'), onclick: () => closeSheet() }, icon('icon.close', 3, isNight())));
  el.setAttribute('aria-label', spec.title);
  spec.build(body, foot);
  foot.hidden = !foot.childNodes.length;
  prune();
  return h2;
}

/** spec: {title, build(body, foot), onClose} */
export function openSheet(spec) {
  closeSheet(true);
  const el = h('div', { class: 'sheet win', role: 'dialog' });
  const head = h('div', { class: 'sheet-head' }), body = h('div', { class: 'sheet-body' }), foot = h('div', { class: 'sheet-foot' });
  el.append(head, body, foot);
  current = { el, head, body, foot, stack: [spec], opener: document.activeElement, at: performance.now() };
  $('#layer').append(el);
  build().focus({ preventScroll: true });
  play('open');
}
export function pushSheet(spec) {
  if (!current) return openSheet(spec);
  current.stack.push(spec);
  build().focus({ preventScroll: true });
  current.body.scrollTop = 0;
  play('open');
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
}
export function closeSheet(silent) {
  if (!current) return;
  const { el, stack, opener } = current;
  current = null;
  for (const s of stack.reverse()) if (s.onClose) s.onClose();
  el.remove();
  prune();
  if (silent !== true) play('close');
  if (silent !== true && opener && opener.isConnected && opener.focus) opener.focus({ preventScroll: true });
}
export const sheetOpen = () => !!current;
export const sheetAge = () => (current ? performance.now() - current.at : 0);
export const sheetTitle = () => (current ? current.stack[current.stack.length - 1].title : null);

/* ---------- confirm ---------- */
export function confirm({ title, body, ok, danger = false }) {
  return new Promise(resolve => {
    const done = v => { scrim.remove(); prune(); resolve(v); };
    const cancel = button(t('common.cancel'), () => done(false));
    const card = h('div', { class: 'dialog win', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': title },
      h('h2', null, title), body ? h('p', null, body) : null,
      button(ok, () => done(true), { kind: danger ? 'warn' : 'go' }), cancel);
    const scrim = h('div', { class: 'scrim' }, card);
    scrim.cancel = () => done(false);
    $('#layer').append(scrim);
    cancel.focus({ preventScroll: true });
  });
}

/* ---------- toast ---------- */
let toastTimer = 0;
export function toast(text, ms = 3500) {
  const box = $('#toast');
  clearTimeout(toastTimer);
  box.textContent = '';
  if (!text) return;
  const el = px(h('div', { class: 'toast' }, text));
  box.append(el);
  toastTimer = setTimeout(() => { box.textContent = ''; prune(); }, ms);
}

document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const scrim = $('#layer .scrim');
  if (scrim) scrim.cancel();
  else if (current && current.stack.length > 1) back();
  else closeSheet();
});
