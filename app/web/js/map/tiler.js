/* Fetches vector tiles, keeps the decoded ones for a while and paints the tiles the map asks for.
   It runs inside worker.js; where a worker cannot start, the map runs it on the main thread instead. */
import { decodeTile } from './mvt.js';
import { paintTile } from './raster.js';
import { buildLut, buildVeil } from './palette.js';
import { TILE, mod, lonToX, latToY } from './geo.js';

const TILEJSON = 'https://tiles.openfreemap.org/planet';
const MAX_VECTOR = 14;
const LAYERS = new Set(['water', 'waterway', 'landcover', 'landuse', 'aeroway', 'transportation', 'transportation_name',
  'building', 'boundary', 'place', 'water_name', 'poi', 'park']);
const PARALLEL = 6, TIMEOUT = 15000;
/* decoded tiles are kept up to this many downloaded bytes in all (a dense city tile is over 1 MB and unfolds to several times that) */
const KEEP_BYTES = 7e6, KEEP_MOST = 40, KEEP_LEAST = 6;
const PROPS = new Set(['name', 'name:latin', 'name_en', 'class', 'subclass', 'brunnel', 'ramp', 'capital', 'rank', 'admin_level', 'maritime',
  'disputed', 'render_height', 'render_min_height', 'service', 'intermittent', 'indoor']);
const SPOTS = /^(cafe|restaurant|railway|park)$/;

export function createTiler(post) {
  let lang = 'en', template = null, templateJob = null;
  const cache = new Map();                    // 'z/x/y' -> { data } | { job, abort }
  let queue = [], light = 'day', season = 'summer', stamp = 0, luts = buildLut(), veils = buildVeil(), lutKey = 'day|summer';
  let loading = 0, pumping = false, dead = false;

  async function getTemplate() {
    if (template) return template;
    if (!templateJob) {
      templateJob = fetch(TILEJSON).then(r => { if (!r.ok) throw new Error('tiles ' + r.status); return r.json(); })
        .then(j => {
          const url = String(j.tiles[0]);
          if (!url.startsWith('https://tiles.openfreemap.org/')) throw new Error('tiles from somewhere else');
          return (template = url);
        })
        .finally(() => { templateJob = null; });
    }
    return templateJob;
  }

  function load(z, x, y, pinned = false) {
    const key = `${z}/${x}/${y}`;
    let e = cache.get(key);
    if (e) {
      if (pinned) e.pinned = true;
      cache.delete(key); cache.set(key, e);                   // most recently used goes last
      return e.data ? Promise.resolve(e.data) : e.job;
    }
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), TIMEOUT);
    e = { abort, pinned };
    loading++;
    e.job = getTemplate()
      .then(t => fetch(t.replace('{z}', z).replace('{x}', x).replace('{y}', y), { signal: abort.signal }))
      .then(async r => {
        if (r.status === 404 || r.status === 204) return {};
        if (!r.ok) throw new Error('tile ' + r.status);
        const bytes = new Uint8Array(await r.arrayBuffer()), mine = 'name:' + lang;
        e.bytes = bytes.length;
        const data = decodeTile(bytes, LAYERS, k => PROPS.has(k) || k === mine);
        if (data.poi) data.poi.features = data.poi.features.filter(f => SPOTS.test(f.props.class));
        return data;
      })
      .then(data => { e.data = data; e.job = null; trim(); return data; })
      .catch(err => { cache.delete(key); throw err; })
      .finally(() => { clearTimeout(timer); loading--; });
    cache.set(key, e);
    return e.job;
  }
  function trim() {
    let total = 0;
    for (const e of cache.values()) total += e.bytes || 0;
    for (const [k, e] of cache) {                             // oldest first
      if (cache.size <= KEEP_LEAST || (cache.size <= KEEP_MOST && total <= KEEP_BYTES)) break;
      if (e.data) { cache.delete(k); total -= e.bytes || 0; }
    }
  }

  const vectorOf = t => {
    const zv = Math.min(MAX_VECTOR, t.L), f = 2 ** (t.L - zv);
    return { zv, x: Math.floor(t.x / f), y: Math.floor(t.y / f), key: `${zv}/${Math.floor(t.x / f)}/${Math.floor(t.y / f)}` };
  };
  const ready = t => { const e = cache.get(vectorOf(t).key); return !!(e && e.data); };

  /** start the fetches the queue needs, nearest first */
  function fetchAhead() {
    for (const t of queue) {
      if (loading >= PARALLEL) break;
      const v = vectorOf(t);
      if (cache.has(v.key)) continue;
      load(v.zv, v.x, v.y).then(() => pump(), () => {
        if (dead) return;
        const lost = queue.filter(q => vectorOf(q).key === v.key);
        queue = queue.filter(q => vectorOf(q).key !== v.key);
        for (const q of lost) post({ type: 'fail', key: q.key });
        fetchAhead();
      });
    }
  }

  /* paint one tile per turn, so a newer wish list can get in between */
  function pump() {
    if (pumping || dead) return;
    pumping = true;
    setTimeout(() => {
      pumping = false;
      if (dead) return;
      const i = queue.findIndex(ready);
      if (i >= 0) {
        const t = queue.splice(i, 1)[0], v = vectorOf(t), layers = cache.get(v.key).data;
        try {
          const { pixels, veil, sparks, built } = paintTile({ layers, L: t.L, x: t.x, y: t.y, zv: v.zv, light, season, luts, veils });
          const names = collect(layers, t, v);
          post({ type: 'tile', key: t.key, L: t.L, x: t.x, y: t.y, stamp, pixels: pixels.buffer, veil: veil.buffer, sparks, built, labels: names.labels, pois: names.pois }, [pixels.buffer, veil.buffer]);
        } catch (err) {
          console.warn('tile failed', t.key, err);
          post({ type: 'fail', key: t.key });
        }
      }
      fetchAhead();
      if (queue.some(ready)) pump();
    }, 0);
  }

  /* ----- names and spots that fall inside one drawn tile ----- */
  function nameOf(p) {
    const n = lang === 'ja' ? p['name:ja'] || p.name || p['name:latin']
      : p['name:' + lang] || (lang === 'en' ? p.name_en : null) || p['name:latin'] || p.name_en || p.name;
    if (!n) return null;
    const s = String(n);
    return s.length > 48 ? s.slice(0, 47) + '\u2026' : s;                 // a map name, not an essay
  }

  function collect(layers, t, v, everywhere = false) {
    const labels = [], pois = [];
    const n = 2 ** v.zv, f = 2 ** (t.L - v.zv), subx = t.x - v.x * f, suby = t.y - v.y * f;
    function eachPoint(layerName, fn) {
      const l = layers[layerName];
      if (!l) return;
      const e = l.extent, size = e / f, x0 = subx * size, y0 = suby * size;
      for (const ft of l.features) {
        if (ft.type !== 1) continue;
        /* far-out tiles repeat a point for the copies of the world beside it: take the one inside */
        for (const part of ft.geom) for (let i = 0; i < part.length; i += 2) {
          const px = part[i], py = part[i + 1];
          if (everywhere ? px < 0 || px >= e || py < 0 || py >= e : px < x0 || px >= x0 + size || py < y0 || py >= y0 + size) continue;
          fn(ft, ft.props, (v.x + px / e) / n, (v.y + py / e) / n);
        }
      }
    }
    eachPoint('place', (ft, p, x, y) => {
      let name = nameOf(p);
      /* "Sunset, Vancouver": the city is already on the map */
      if (name && /suburb|quarter|neighbourhood/.test(p.class)) name = name.split(/,| \/ /)[0];
      if (name) labels.push({ t: 'place', k: p.class, n: name, r: p.rank || 20, cap: p.capital || 0, x, y });
    });
    eachPoint('water_name', (ft, p, x, y) => {
      const name = nameOf(p);
      if (name) labels.push({ t: 'water', k: p.class, n: name, r: 1, x, y });
    });
    eachPoint('park', (ft, p, x, y) => {
      const name = nameOf(p);
      if (name && t.L >= 9) labels.push({ t: 'park', k: p.class, n: name, r: p.rank || 5, x, y });
    });
    if (t.L >= 14) {
      eachPoint('poi', (ft, p, x, y) => {
        const name = nameOf(p);
        if (!name) return;
        if (p.class === 'cafe' || p.class === 'restaurant') pois.push({ id: 'f' + ft.id, n: name, k: p.class, r: p.rank || 99, x, y });
        else if (p.class === 'railway' && (p.subclass === 'station' || p.subclass === 'subway')) labels.push({ t: 'station', k: p.subclass, n: name, r: p.rank || 5, x, y });
        else if (p.class === 'park' && t.L >= 14) labels.push({ t: 'park', k: 'park', n: name, r: p.rank || 9, x, y });
      });
    }
    /* water names along straits and rivers, and street names */
    for (const [layerName, type, minL] of [['transportation_name', 'street', 14], ['waterway', 'river', 12], ['water_name', 'water', 0]]) {
      const l = layers[layerName];
      if (!l || t.L < minL) continue;
      const e = l.extent, size = e / f, x0 = subx * size, y0 = suby * size;
      for (const ft of l.features) {
        if (ft.type !== 2) continue;
        const p = ft.props;
        if (type === 'street' && (p.class === 'ferry' || p.subclass === 'steps' || p.indoor || p.brunnel === 'tunnel')) continue;
        const name = nameOf(p);
        if (!name) continue;
        for (const part of ft.geom) {
          let run = [];
          const flush = () => { if (run.length >= 4) labels.push({ t: type, k: p.class, n: name, r: 1, pts: run }); run = []; };
          for (let i = 0; i + 3 < part.length; i += 2) {
            const mx = (part[i] + part[i + 2]) / 2, my = (part[i + 1] + part[i + 3]) / 2;
            if (mx < x0 || mx >= x0 + size || my < y0 || my >= y0 + size) { flush(); continue; }
            if (!run.length) run.push((v.x + part[i] / e) / n, (v.y + part[i + 1] / e) / n);
            run.push((v.x + part[i + 2] / e) / n, (v.y + part[i + 3] / e) / n);
          }
          flush();
        }
      }
    }
    return { labels, pois };
  }

  /** neighbourhood and city names round a point, whatever is on screen */
  async function places({ lat, lon, zoom }) {
    const out = [];
    const levels = zoom >= 13 ? [14, 11] : zoom >= 8 ? [11, 8] : [Math.max(1, Math.floor(zoom))];
    await Promise.all(levels.map(async z => {
      const n = 2 ** z, x = mod(Math.floor(lonToX(lon) * n), n), y = Math.min(n - 1, Math.max(0, Math.floor(latToY(lat) * n)));
      try {
        const layers = await load(z, x, y, true);
        const { labels } = collect({ place: layers.place }, { L: z, x, y }, { zv: z, x, y }, true);
        out.push(...labels);
      } catch (err) { /* offline: the names already on screen will do */ }
    }));
    if (!dead) post({ type: 'places', labels: out });
  }

  return {
    handle(msg) {
      if (msg.type === 'init') { lang = String(msg.lang || 'en').slice(0, 2).toLowerCase(); getTemplate().catch(() => {}); }
      else if (msg.type === 'want') {
        light = msg.light; season = msg.season; stamp = msg.stamp;
        if (lutKey !== light + '|' + season) { lutKey = light + '|' + season; luts = buildLut(light, season); veils = buildVeil(light, season); }
        queue = msg.tiles;
        const needed = new Set(queue.map(t => vectorOf(t).key));
        for (const [k, e] of cache) if (!e.data && !e.pinned && !needed.has(k) && loading >= PARALLEL) { e.abort.abort(); cache.delete(k); }
        fetchAhead();
        pump();
      } else if (msg.type === 'places') places(msg);
      else if (msg.type === 'stop') { dead = true; queue = []; for (const e of cache.values()) if (!e.data) e.abort.abort(); cache.clear(); }
    }
  };
}

export { TILE };
