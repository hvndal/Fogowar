/* One finger pans (and flings), two pinch, double tap zooms in (and, held, zooms with one thumb),
   two-finger tap zooms out, a still finger is a long press. Pointer events, so iPhone and mouse share it. */
const SLOP = 9, LONG_MS = 480, DOUBLE_MS = 300;

export function attachGestures(el, on, signal) {
  const pts = new Map();
  let one = null, two = null, lastTap = null, holdTimer = 0, tapTimer = 0;
  const opt = { signal };
  const local = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const stopHold = () => { clearTimeout(holdTimer); holdTimer = 0; };

  el.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (pts.size >= 2) return;
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* made-up pointer in a test */ }
    const [x, y] = local(e);
    pts.set(e.pointerId, { x, y, sx: x, sy: y });
    on.touch();
    if (pts.size === 1) {
      const second = !!lastTap && e.timeStamp - lastTap.t < DOUBLE_MS && Math.hypot(x - lastTap.x, y - lastTap.y) < 34;
      if (second) clearTimeout(tapTimer);
      one = { t: e.timeStamp, moved: false, second, held: false, trail: [[e.timeStamp, x, y]] };
      stopHold();
      if (!second) holdTimer = setTimeout(() => {
        if (!one || one.moved || pts.size !== 1) return;
        one.held = true;
        on.longPress(x, y);
      }, LONG_MS);
    } else {
      stopHold(); clearTimeout(tapTimer); lastTap = null;
      const [a, b] = [...pts.values()];
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      two = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx, my, t: e.timeStamp, moved: false };
      one = null;
      on.pinchStart(mx, my);
    }
  }, opt);

  el.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    const [x, y] = local(e), dx = x - p.x, dy = y - p.y;
    p.x = x; p.y = y;
    if (two && pts.size === 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (Math.abs(d - two.d) > SLOP || Math.hypot(mx - two.mx, my - two.my) > SLOP) two.moved = true;
      if (two.moved) on.pinch(d / two.d, mx, my);
      return;
    }
    if (!one || one.held) return;
    if (!one.moved) {
      if (Math.hypot(x - p.sx, y - p.sy) <= SLOP) return;
      one.moved = true; stopHold();
      if (one.second) on.thumbStart(p.sx, p.sy);
    }
    if (one.second) on.thumb(y - p.sy);
    else {
      on.pan(dx, dy);
      one.trail.push([e.timeStamp, x, y]);
      while (one.trail.length > 2 && e.timeStamp - one.trail[0][0] > 110) one.trail.shift();
    }
  }, opt);

  const end = e => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    pts.delete(e.pointerId);
    stopHold();
    const cancelled = e.type !== 'pointerup';
    if (two) {
      const q = two; two = null; pts.clear();
      if (!q.moved && !cancelled && e.timeStamp - q.t < 320) on.twoFingerTap(q.mx, q.my);
      else on.pinchEnd(q.mx, q.my);
      return;
    }
    const q = one; one = null;
    if (!q || q.held) { on.release(); return; }
    if (q.second) {
      if (q.moved) on.thumbEnd(); else if (!cancelled) on.doubleTap(p.x, p.y);
      lastTap = null;
      return;
    }
    if (q.moved) {
      const first = q.trail[0], last = q.trail[q.trail.length - 1], dt = last[0] - first[0];
      if (!cancelled && dt > 0 && e.timeStamp - last[0] < 90) on.fling((last[1] - first[1]) / dt, (last[2] - first[2]) / dt);
      else on.release();
      return;
    }
    if (cancelled) { on.release(); return; }
    const x = p.x, y = p.y;
    lastTap = { t: e.timeStamp, x, y };
    if (on.tapNow(x, y)) { lastTap = null; return; }                 // a marker answers at once
    clearTimeout(tapTimer);
    tapTimer = setTimeout(() => on.tap(x, y), DOUBLE_MS);
    on.release();
  };
  el.addEventListener('pointerup', end, opt);
  el.addEventListener('pointercancel', end, opt);
  el.addEventListener('lostpointercapture', e => { if (pts.has(e.pointerId)) end(e); }, opt);
  el.addEventListener('wheel', e => {
    e.preventDefault();
    const [x, y] = local(e);
    const step = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    on.wheel(-step * (e.ctrlKey ? 0.012 : 0.0025), x, y);
  }, { signal, passive: false });
  el.addEventListener('contextmenu', e => e.preventDefault(), opt);
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) el.addEventListener(type, e => e.preventDefault(), { signal, passive: false });
  el.addEventListener('touchmove', e => e.preventDefault(), { signal, passive: false });
  signal.addEventListener('abort', () => { stopHold(); clearTimeout(tapTimer); });
}
