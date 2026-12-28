// A picture of the explored map. By default it is framed away from home, campfires and where walks start and end.
import { h, button, toggle, pushSheet, sheetOpen, openSheet, toast } from './ui.js';
import { hero, pet, makeCanvas, hexOf, pixels } from './art.js';
import { t, fmtDist, lang } from './i18n.js';
import { RULES } from './tracker.js';
import { privatePlaces, frame } from './private.js';
import { native, post } from './native.js';
import { haptic } from './sound.js';

const W = 1080, MAP_H = 1170, BAND = 180;

/** where the person has been most recently: the picture is of that area */
function anchorOf(app) {
  return app.state.last || app.position();
}

async function paint(app, hide) {
  const anchor = anchorOf(app);
  if (!anchor) return { message: 'postcard.empty' };
  const holes = hide ? privatePlaces(app.state, app.position()) : [];
  const found = frame(app.cells, anchor, holes, W / 2, MAP_H / 2);
  if (found.empty) return { message: 'postcard.empty' };
  if (found.hidden) return { message: 'postcard.tooClose' };
  const map = await app.map.snapshot({ width: W, height: MAP_H, view: found.view, hide: holes });
  const c = makeCanvas(W, MAP_H + BAND), g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = hexOf('paper.cream');
  g.fillRect(0, 0, W, MAP_H + BAND);
  g.drawImage(map, 0, 0, W, MAP_H);
  g.fillStyle = hexOf('ink.0');
  g.fillRect(0, MAP_H, W, 8);
  g.drawImage(hero(app.state.look, 'down', 'idle', 0), 24, MAP_H + 22, 24 * 4.5, 32 * 4.5);
  g.drawImage(pet(app.state.pet.sp, 'down', 'idle', 0), 130, MAP_H + 92, 72, 72);
  const face = lang === 'ja' ? 'DotP, sans-serif' : 'JerseyP, sans-serif';
  g.textBaseline = 'alphabetic';
  g.font = `64px ${face}`;
  g.fillText(t('postcard.caption', { distance: fmtDist(app.state.area / RULES.swath) }), 226, MAP_H + 86, W - 250);
  g.font = `44px ${face}`;
  g.fillText('Mosswalk', 226, MAP_H + 140);
  g.font = '22px system-ui, -apple-system, sans-serif';
  g.textAlign = 'right';
  g.fillText('© OpenMapTiles · Data from OpenStreetMap', W - 24, MAP_H + BAND - 18);
  return { canvas: c };
}

async function send(canvas, blob) {
  if (native) { post({ type: 'share', png: canvas.toDataURL('image/png').split(',')[1] }); return; }
  const file = new File([blob], 'mosswalk-map.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: t('postcard.shareTitle') }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  download(blob, file.name);
}

export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function postcardSheet(app) {
  let hide = true, turn = 0;
  const spec = {
    title: t('postcard.title'),
    build(body, foot) {
      const frame = h('div', { class: 'postcard', 'aria-live': 'polite' });
      const share = button(t('postcard.share'), () => {}, { kind: 'go' });
      let ready = null;
      share.addEventListener('click', () => {
        if (!ready) return;
        haptic('light');
        send(ready.canvas, ready.blob).catch(() => toast(t('postcard.error'), 3500, { bad: true }));
      });
      const draw = () => {
        const mine = ++turn;
        ready = null;
        share.disabled = true;
        frame.textContent = '';
        frame.append(h('div', { class: 'ghost', 'aria-hidden': 'true' }), h('p', { class: 'center' }, t('postcard.painting')),
          h('span', { class: 'bar busy', 'aria-hidden': 'true' }, h('i')));
        paint(app, hide).then(async r => {
          if (mine !== turn) return;
          frame.textContent = '';
          if (r.message) { frame.append(h('div', { class: 'empty' }, pixels(pet(app.state.pet.sp, 'down', 'idle', 0), 4), h('p', { class: 'center' }, t(r.message)))); return; }
          const blob = await new Promise((res, rej) => r.canvas.toBlob(b => (b ? res(b) : rej(new Error('blob'))), 'image/png'));
          if (mine !== turn) return;
          r.canvas.className = 'picture';
          r.canvas.setAttribute('role', 'img');
          r.canvas.setAttribute('aria-label', t('postcard.title'));
          frame.append(r.canvas);
          ready = { canvas: r.canvas, blob };
          share.disabled = false;
        }).catch(e => {
          console.warn(e);
          if (mine !== turn) return;
          frame.textContent = '';
          haptic('error');
          frame.append(h('p', { class: 'center' }, t('postcard.error')), h('button', { class: 'textbtn', type: 'button', onclick: draw }, t('common.retry')));
        });
      };
      body.append(frame, toggle(t('postcard.hide'), hide, v => { hide = v; draw(); }, t('postcard.hideNote')));
      foot.append(share);
      draw();
    }
  };
  (sheetOpen() ? pushSheet : openSheet)(spec);
}
