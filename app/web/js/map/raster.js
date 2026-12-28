/* Paints one 256 x 256 pixel-art tile of the world from a decoded vector tile. Runs in the worker. */
import { Layer, compileSprite } from './canvas.js';
import { ci, seasonShare, SHADOW_BIT } from './palette.js';
import { TILE, EARTH, clamp, h32, rnd, lonToX, latToY, yToLat } from './geo.js';
import { WORLD } from './sprites.js';
import { DESERTS, RANGES } from './geography.js';

const N = TILE, P = 32, W = N + 2 * P;
const layer = new Layer(W, W);

/* ground kinds */
const Z = { LAND: 0, PARK: 1, WOOD: 2, FARM: 3, PAVED: 4, SAND: 5, WATER: 6, HOMES: 7, PITCH: 8, WET: 9, ICE: 10, PIER: 11, DESERT: 12 };
const OCC = { ROAD: 1, WATER: 2, BUILDING: 4, RAIL: 8, DECOR: 16 };

const C = {};
const col = key => (C[key] === undefined ? (C[key] = ci(key)) : C[key]);
const g = n => col('ground:' + n);

/* buildings have coloured roofs and a darker side face. Mostly warm, with cream between so a dense town
   reads as blocks and not confetti. */
const roofOf = hue => ({ roof: hue + '.mid', wall: hue + '.lo', hi: hue + '.hi' });
const LOW = ['terra', 'cream', 'mustard', 'terra', 'jade', 'cream', 'brick', 'terra', 'mustard', 'cream', 'jade', 'denim', 'brick', 'plum'].map(roofOf);
const SMALL = ['terra', 'cream', 'mustard', 'terra', 'cream', 'jade', 'brick', 'terra', 'mustard', 'cream'].map(roofOf);
const TALL = [roofOf('denim'), roofOf('cream'), roofOf('jade'), { roof: 'mist.hi', wall: 'glass.lo', hi: 'paper.white' }, roofOf('terra'), roofOf('plum')];

/* road widths in art pixels by drawn level; the level below is used when one is missing */
const WIDTHS = {
  motorway: { 6: 1, 9: 2, 12: 3, 14: 4, 15: 6, 16: 10, 17: 16, 18: 26 },
  trunk: { 7: 1, 10: 2, 12: 3, 14: 4, 15: 6, 16: 10, 17: 16, 18: 26 },
  primary: { 8: 1, 11: 2, 13: 2, 14: 3, 15: 5, 16: 9, 17: 14, 18: 22 },
  secondary: { 9: 1, 12: 2, 14: 3, 15: 5, 16: 8, 17: 12, 18: 20 },
  tertiary: { 11: 1, 13: 2, 14: 2, 15: 4, 16: 7, 17: 11, 18: 18 },
  minor: { 12: 1, 14: 2, 15: 3, 16: 5, 17: 9, 18: 14 },
  service: { 14: 1, 16: 2, 17: 4, 18: 7 },
  track: { 14: 1, 17: 2, 18: 3 },
  path: { 14: 1, 16: 2, 17: 3, 18: 4 }
};
const RANK = { path: 0, track: 1, service: 2, minor: 3, tertiary: 4, secondary: 5, primary: 6, trunk: 7, motorway: 8 };
function widthOf(cls, L) {
  const t = WIDTHS[cls];
  if (!t) return 0;
  let w = 0;
  for (let l = 0; l <= Math.min(L, 18); l++) if (t[l]) w = t[l];
  return w;
}

/* ---------- small compiled art ---------- */
const TREE_LEG = { '#': 'leaf.deep', H: 'leaf.hi', m: 'leaf.mid', l: 'leaf.lo', T: 'earth.6' };
const ROUND = {
  xs: { rows: ['.#.', '#H#', '#l#', '.T.'], a: [1, 3] },
  s: { rows: ['.###.', '#HHm#', '#Hmm#', '#mml#', '.#l#.', '..T..'], a: [2, 5] },
  m: { rows: ['..###..', '.#HHm#.', '#HHmmm#', '#Hmmmm#', '#mmmml#', '#mmlll#', '.#lll#.', '..#T#..', '...T...'], a: [3, 8] }
};
const FIR = {
  xs: { rows: ['.#.', '#m#', '#l#', '.T.'], a: [1, 3] },
  s: { rows: ['..#..', '.#H#.', '.#m#.', '#Hml#', '#mll#', '..T..'], a: [2, 5] },
  m: { rows: ['...#...', '..#H#..', '..#m#..', '.#Hmm#.', '.#mml#.', '#Hmmll#', '#mmlll#', '.##T##.', '...T...'], a: [3, 8] }
};
const cache = new Map();
function art(key, make) {
  let s = cache.get(key);
  if (!s) cache.set(key, (s = make()));
  return s;
}
function treeSprite(kind, size, hue) {
  return art(`t${kind}${size}${hue}`, () => {
    if (size === 'l') {
      const name = kind === 'fir' ? 'tree.fir.s' : hue === 'pink' ? 'tree.cherry.s' : hue === 'amber' ? 'tree.amber.s' : 'tree.maple.s';
      const s = WORLD[name];
      return compileSprite(s.frames[0], s.legend, s.anchor, 'tree');
    }
    const src = (kind === 'fir' ? FIR : ROUND)[size];
    const leg = hue === 'pink' ? { '#': 'rose.lo', H: 'rose.pale', m: 'rose.hi', l: 'rose.mid', T: 'earth.6' }
      : hue === 'amber' ? { '#': 'rose.lo', H: 'gold.mid', m: 'orange.mid', l: 'orange.lo', T: 'earth.6' } : TREE_LEG;
    return compileSprite(src.rows, leg, src.a, hue ? '' : 'tree');
  });
}
function worldSprite(name) {
  return art(name, () => { const s = WORLD[name]; return compileSprite(s.frames[0], s.legend, s.anchor, /tree|bush/.test(name) ? 'tree' : ''); });
}
const small = (key, rows, legend, anchor) => art(key, () => compileSprite(rows, legend, anchor));
const PEAK = () => small('peak', [
  '....#....', '...#w#...', '..#wws#..', '..#swss#.', '.#sssssS#', '#sssssSS#'
], { '#': 'ink.1', w: 'paper.white', s: 'stone.hi', S: 'stone.mid' }, [4, 5]);
const PEAK2 = () => small('peak2', ['..#..', '.#w#.', '.#ws#', '#ssS#'], { '#': 'ink.1', w: 'paper.white', s: 'stone.hi', S: 'stone.mid' }, [2, 3]);
const DUNE = () => small('dune', ['..##...', '.#..##.', '#.....#'], { '#': 'sand.trim' }, [3, 1]);
const PINE = () => small('pine', ['.#.', '###', '.#.'], { '#': 'leaf.deep' }, [1, 2]);

/* ---------- houses ----------
   Close to home a real house is only a few art pixels across and comes out as a stripe. Small footprints are
   drawn as little houses instead: a clear roof, a light wall, a dark outline and a shadow, one roof colour to a
   neighbourhood. Each list is for one drawn level: the sizes to try, biggest first. */
const HOUSE_HUES = ['terra', 'brick', 'mustard', 'terra', 'jade', 'mustard', 'terra', 'denim', 'brick', 'mustard'];
const FAR_HUES = ['terra', 'mustard', 'terra', 'brick', 'mustard'];
const HOUSES = {
  15: [[
    ['....kk....', '...khrk...', '..khhrrk..', '.khhhrrrk.', 'khhhhrrrrk', 'kkkkkkkkkk', '.kwwwwwsk.', '.kgwoowgk.', '.kwwoowsk.', '.kkkkkkkk.'],
    ['.kkkkkkkk.', 'khhhhhhhhk', 'khhhhhhhhk', 'krrrrrrrrk', 'krrrrrrrrk', 'kddddddddk', '.kwwwwwsk.', '.kgwgoosk.', '.kwwwoosk.', '.kkkkkkkk.']
  ], [
    ['...kk...', '..khrk..', '.khhrrk.', 'khhhrrrk', 'kkkkkkkk', '.kgwosk.', '.kwwosk.', '.kkkkkk.'],
    ['.kkkkkk.', 'khhhhhhk', 'krrrrrrk', 'krrrrrrk', 'kddddddk', '.kgwosk.', '.kwwosk.', '.kkkkkk.']
  ]],
  14: [[
    ['...k...', '..khk..', '.khrrk.', 'khhrrrk', 'kkkkkkk', '.kgosk.', '.kkkkk.'],
    ['.kkkkk.', 'khhhhhk', 'krrrrrk', 'kdddddk', '.kgosk.', '.kwosk.', '.kkkkk.']
  ]],
  13: [[
    ['.hhh.', 'hrrrr', 'ddddd', '.wks.'],
    ['hhhh.', 'rrrrr', 'ddddd', '.wws.']
  ]]
};
/* a footprint this small becomes a house: [most area, most side], in art pixels of the level */
const SMALLEST = { 13: [16, 6], 14: [36, 9], 15: [96, 14] };
const NUDGE = [0, 0, 0, -2, 0, 2, -2, 0, 2, 0, -3, -3, 3, 3, 3, -3, -3, 3, 0, -4, 0, 4, -5, 0, 5, 0];
function houseSprite(level, size, shape, hue, night) {
  return art(`h${level}.${size}.${shape}.${hue}.${night ? 1 : 0}`, () => {
    const rows = HOUSES[level][size][shape];
    return compileSprite(rows, {
      k: level === 13 ? hue + '.lo' : 'ink.1', h: hue + '.hi', r: hue + '.mid', d: hue + '.lo',
      w: 'cream.hi', s: 'sand.lo', g: night ? 'gold.hi' : 'blue.mid', o: 'earth.5'
    }, [0, 0]);
  });
}

/* ---------- geometry ---------- */
function bboxOf(f) {
  if (f.bb) return f.bb;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of f.geom) for (let i = 0; i < r.length; i += 2) {
    if (r[i] < x0) x0 = r[i]; if (r[i] > x1) x1 = r[i];
    if (r[i + 1] < y0) y0 = r[i + 1]; if (r[i + 1] > y1) y1 = r[i + 1];
  }
  return (f.bb = [x0, y0, x1, y1]);
}

const area2 = r => { let a = 0; for (let i = 0, n = r.length; i < n; i += 2) { const j = (i + 2) % n; a += r[i] * r[j + 1] - r[j] * r[i + 1]; } return a; };

/** buildings come as large multipolygons: split them back into one footprint each, once per vector tile */
function footprints(l, tx, ty, zv) {
  if (l.groups) return l.groups;
  const out = [];
  for (const f of l.features) {
    if (f.type !== 3) continue;
    let cur = null;
    for (const r of f.geom) {
      if (r.length < 6) continue;
      if (area2(r) > 0 || !cur) out.push((cur = { geom: [r], h: f.props.render_height || 5, base: f.props.render_min_height || 0 }));
      else cur.geom.push(r);
    }
  }
  const n = 2 ** zv, e = l.extent;
  for (const b of out) {
    const [x0, y0, x1, y1] = bboxOf(b);
    const cut = x0 < 0 || y0 < 0 || x1 > e || y1 > e;          // cut by the tile edge: both halves must match
    const wx = Math.round(((tx + (x0 + x1) / 2 / e) / n) * 4e6), wy = Math.round(((ty + (y0 + y1) / 2 / e) / n) * 4e6);
    b.seed = cut ? h32(Math.round(b.h), 7, 3) : h32(wx, wy, 5);
    b.block = cut ? b.seed : h32(Math.round(wx / 10), Math.round(wy / 10), 6);
  }
  out.sort((a, b) => a.bb[3] - b.bb[3]);
  return (l.groups = out);
}

export function paintTile({ layers, L, x, y, zv, light, season, luts, veils }) {
  const f = 2 ** (L - zv), vx = Math.floor(x / f), vy = Math.floor(y / f), subx = x - vx * f, suby = y - vy * f;
  const world = 2 ** L * N;                                  // art pixels round the world at this level
  const gx0 = x * N - P, gy0 = y * N - P;                    // global art pixel of the buffer's corner
  const midY = (y + 0.5) / 2 ** L, lat = yToLat(midY);
  const mpp = (EARTH * Math.cos((lat * Math.PI) / 180)) / world;

  /** features of a layer that reach this buffer, with their rings moved into buffer pixels */
  function each(name, fn, pad = 0) {
    const l = layers[name];
    if (!l) return;
    const s = (N * f) / l.extent, ox = P - subx * N, oy = P - suby * N;
    for (const ft of l.features) {
      const bb = bboxOf(ft);
      if (bb[0] * s + ox > W + pad || bb[2] * s + ox < -pad || bb[1] * s + oy > W + pad || bb[3] * s + oy < -pad) continue;
      fn(ft, ft.geom.map(r => move(r, s, ox, oy)), ft.props);
    }
  }
  function move(r, s, ox, oy) {
    const out = new Float64Array(r.length);
    for (let i = 0; i < r.length; i += 2) { out[i] = r[i] * s + ox; out[i + 1] = r[i + 1] * s + oy; }
    return out;
  }

  const far = L <= 6;
  const ice = 'ice.mid';                                  // pale blue: a whole continent of white looks like a hole
  layer.clear(g(far ? 'leaf.mid' : 'leaf.hi'));
  const { idx, flg, zone, occ } = layer;

  /* ----- what the ground is used for ----- */
  if (far) paintFarGeography();
  const ground = [];
  each('landuse', (ft, rings, p) => { if (ft.type === 3) ground.push([useOrder(p.class), rings, useStyle(p.class)]); });
  each('landcover', (ft, rings, p) => { if (ft.type === 3) ground.push([coverOrder(p.class, p.subclass), rings, coverStyle(p.class, p.subclass)]); });
  ground.sort((a, b) => a[0] - b[0]);
  for (const [, rings, st] of ground) if (st) layer.fill(rings, g(st[0]), st[1]);
  each('aeroway', (ft, rings) => { if (ft.type === 3) layer.fill(rings, col('stone.hi'), Z.PAVED); });

  /* sports fields get a chalk line */
  each('landuse', (ft, rings, p) => {
    if (ft.type !== 3 || p.class !== 'pitch' || L < 15) return;
    for (const r of rings) { const c = [...r, r[0], r[1]]; layer.stroke(c, 1, i => { if (zone[i] === Z.PITCH) idx[i] = col('paper.white'); }); }
  });

  /* ----- water ----- */
  let wet = false;
  const water = col('water.mid');
  const toWater = i => { idx[i] = water; flg[i] = 0; zone[i] = Z.WATER; occ[i] |= OCC.WATER; wet = true; };
  each('water', (ft, rings, p) => {
    if (ft.type !== 3 || p.brunnel === 'tunnel') return;
    layer.scan(rings, (row, a, b) => { const o = row * W; idx.fill(water, o + a, o + b); flg.fill(0, o + a, o + b); zone.fill(Z.WATER, o + a, o + b); occ.fill(OCC.WATER, o + a, o + b); wet = true; });
  });
  const sparks = wet ? paintShores() : [];
  each('waterway', (ft, rings, p) => {
    if (ft.type !== 2 || p.brunnel === 'tunnel' || p.intermittent) return;
    const big = p.class === 'river' || p.class === 'canal';
    const wm = p.class === 'river' ? 14 : p.class === 'canal' ? 8 : 2.5;
    if (!big && L < 13) return;
    const wd = clamp(wm / mpp, 1, big ? 12 : 3);
    for (const r of rings) layer.stroke(r, wd, toWater);
  }, 16);

  /* open country: few buildings (or, farther out, few roads) in the whole vector tile, so some of its ground is sown */
  const rural = L >= 13 ? !layers.building || footprints(layers.building, vx, vy, zv).length < 60
    : (layers.transportation ? layers.transportation.features.length : 0) < 60;
  paintMeadows();
  paintTextures();

  /* ----- piers ----- */
  each('transportation', (ft, rings, p) => {
    if (p.class !== 'pier' || L < 13) return;
    const deck = i => {                                                 // planked decking
      const along = (gx0 + (i % W)) + (gy0 + ((i / W) | 0));
      idx[i] = col(along % 6 === 0 ? 'sand.deep' : 'sand.lo'); flg[i] = 0; zone[i] = Z.PIER; occ[i] |= OCC.ROAD;
    };
    if (ft.type === 3) layer.scan(rings, (row, a, b) => { for (let i = row * W + a; i < row * W + b; i++) deck(i); });
    else for (const r of rings) layer.stroke(r, clamp(5 / mpp, 1, 8), deck);
  });

  /* ----- paving around the big buildings, so towns are streets and squares; houses keep their lawns ----- */
  const blocks = L >= 13 && layers.building ? footprints(layers.building, vx, vy, zv) : [];
  const bs = layers.building ? (N * f) / layers.building.extent : 0;
  const box = P - subx * N, boy = P - suby * N;
  const near = [];
  for (const b of blocks) {
    const [x0, y0, x1, y1] = b.bb;
    if (x0 * bs + box > W + 16 || x1 * bs + box < -16 || y0 * bs + boy > W + 40 || y1 * bs + boy < -16) continue;
    near.push({ b, rings: b.geom.map(r => move(r, bs, box, boy)) });
  }
  const big = [], homes = [];
  const house = SMALLEST[L];
  for (const n of near) {
    const r = n.rings[0];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < r.length; i += 2) {
      x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]);
    }
    const area = (x1 - x0) * (y1 - y0);
    if (house && area < house[0] && Math.max(x1 - x0, y1 - y0) < house[1] && (n.b.h || 5) <= 16) {
      /* sheds and garages are dropped; a house belongs to the one tile its middle is in */
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      if (area >= (L === 15 ? 5 : L === 14 ? 1.5 : 0.4) && cx >= P && cy >= P && cx < P + N && cy < P + N) homes.push({ cx, cy, seed: n.b.seed });
    } else big.push(n);
  }
  if (L >= 15) {
    const halo = L >= 17 ? 9 : L === 16 ? 7 : 4;
    const pave = i => { const k = zone[i]; if (k === Z.LAND || k === Z.HOMES) { zone[i] = Z.PAVED; idx[i] = g('sand.mid'); } };
    for (const n of big) for (const r of n.rings) layer.stroke([...r, r[0], r[1]], halo, pave);
  }
  paintRoads();
  paintBorders();
  paintBuildings(big);
  paintHouses(homes);
  paintMosaic();
  paintDecor();

  /* ----- indexes to colours, cropped to the tile ----- */
  const lut = luts, out = new Uint32Array(N * N), veil = new Uint32Array(N * N);
  let built = 0;                                             // road and building pixels: is there anything here?
  for (let j = 0; j < N; j++) {
    let i = (j + P) * W + P;
    for (let k = j * N, end = k + N; k < end; k++, i++) {
      out[k] = lut[flg[i]][idx[i]];
      veil[k] = veils[flg[i]][idx[i]];
      if (occ[i] & (OCC.ROAD | OCC.BUILDING)) built++;
    }
  }
  const open = [];
  for (let i = 0; i < sparks.length; i += 3) {
    const k = (sparks[i + 1] + P) * W + sparks[i] + P;
    if (zone[k] === Z.WATER && !(occ[k] & (OCC.ROAD | OCC.BUILDING | OCC.RAIL))) open.push(sparks[i], sparks[i + 1], sparks[i + 2]);
  }
  return { pixels: out, veil, sparks: open, built };

  /* ===================================================================== */
  function useOrder(c) { return c === 'residential' ? 0 : c === 'pitch' || c === 'playground' || c === 'track' ? 30 : 5; }
  function useStyle(c) {
    switch (c) {
      case 'residential': case 'suburb': case 'neighbourhood': case 'quarter':
        return c !== 'residential' ? null : L <= 13 ? ['sand.mid', Z.HOMES] : ['leaf.hi', Z.HOMES];
      case 'commercial': case 'retail': return ['sand.mid', Z.PAVED];
      case 'industrial': case 'garages': case 'military': case 'quarry': case 'railway': return ['sand.lo', Z.PAVED];
      case 'school': case 'university': case 'college': case 'kindergarten': case 'hospital': case 'library': case 'bus_station': return ['sand.hi', Z.PAVED];
      case 'cemetery': return ['leaf.mid', Z.PARK];
      case 'stadium': return ['sand.lo', Z.PAVED];
      case 'pitch': case 'track': return ['mint.mid', Z.PITCH];
      case 'playground': return ['sand.trim', Z.SAND];
      case 'zoo': case 'theme_park': return ['leaf.mid', Z.PARK];
      default: return null;
    }
  }
  function coverOrder(c, s) { return c === 'farmland' ? 1 : c === 'grass' ? (s === 'park' || s === 'garden' ? 20 : 10) : c === 'wood' ? 22 : c === 'sand' ? 24 : 12; }
  function coverStyle(c, s) {
    if (c === 'farmland') return L >= 11 ? ['sand.hi', Z.FARM] : null;
    if (c === 'wood') return [far ? 'leaf.lo' : 'leaf.lo', Z.WOOD];
    if (c === 'grass') return s === 'park' || s === 'garden' || s === 'village_green' || s === 'recreation_ground' || s === 'golf_course' || s === 'flowerbed'
      ? ['leaf.mid', Z.PARK] : [L >= 9 ? 'leaf.hi' : 'leaf.mid', Z.LAND];
    if (c === 'sand') return ['sand.hi', Z.SAND];
    if (c === 'wetland') return ['teal.mid', Z.WET];
    if (c === 'ice') return [ice, Z.ICE];
    if (c === 'rock') return ['sand.deep', Z.SAND];
    return null;
  }

  /** deserts, tundra and mountain ranges for the views where the data has no land cover */
  function paintFarGeography() {
    const lonW = 360 / world;
    for (let j = 0; j < W; j++) {
      const gy = gy0 + j;
      if (gy < 0 || gy >= world) continue;
      const la = yToLat((gy + 0.5) / world), a = Math.abs(la);
      for (let i = 0; i < W; i++) {
        const gx = (((gx0 + i) % world) + world) % world, lo = gx * lonW - 180;
        const noise = (h32(gx >> 1, gy >> 1, 9) & 255) / 255 - 0.5, k = j * W + i;
        const wob = noise * 3 + Math.sin(lo * 0.21) * 2 + Math.sin(la * 0.33 + lo * 0.07) * 2;
        if (a + wob > 66) { idx[k] = col(ice); zone[k] = Z.ICE; continue; }
        if (a + wob > 54) { idx[k] = g('leaf.lo'); continue; }
        for (const [dla, dlo, hh, hw, tilt] of DESERTS) {
          const t = (tilt * Math.PI) / 180, u = lo - dlo, v = la - dla;
          if (Math.abs(u) > hw + hh + 4 || Math.abs(v) > hh + hw + 4) continue;
          const p = (u * Math.cos(t) + v * Math.sin(t)) / hw, q = (v * Math.cos(t) - u * Math.sin(t)) / hh;
          if (p * p + q * q + noise * 0.5 + wob * 0.04 < 1) { idx[k] = g('sand.mid'); zone[k] = Z.DESERT; break; }
        }
      }
    }
  }

  /** slow patches of darker water, the same from every tile */
  function swell(gx, gy) {
    const u = gx / 56, v = gy / 30, u0 = Math.floor(u), v0 = Math.floor(v);
    let a = u - u0, b = v - v0;
    a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
    const top = rnd(u0, v0, 2) + (rnd(u0 + 1, v0, 2) - rnd(u0, v0, 2)) * a;
    const low = rnd(u0, v0 + 1, 2) + (rnd(u0 + 1, v0 + 1, 2) - rnd(u0, v0 + 1, 2)) * a;
    return top + (low - top) * b;
  }

  /** foam, shallows and deep water on one side, a beach on the other; returns places for glints */
  function paintShores() {
    const INF = 1000, toLand = new Uint16Array(W * W), toSea = new Uint16Array(W * W);
    /* past the edge of the vector tile there is no data: carry the last known pixel outwards */
    const lo_x = Math.max(0, P - subx * N - 2), hi_x = Math.min(W - 1, P - subx * N + N * f + 1);
    const lo_y = Math.max(0, P - suby * N - 2), hi_y = Math.min(W - 1, P - suby * N + N * f + 1);
    for (let j = 0, i = 0; j < W; j++) for (let k = 0; k < W; k++, i++) {
      const w = zone[clamp(j, lo_y, hi_y) * W + clamp(k, lo_x, hi_x)] === Z.WATER;
      toLand[i] = w ? INF : 0; toSea[i] = w ? 0 : INF;
    }
    for (const d of [toLand, toSea]) {
      for (let j = 0, i = 0; j < W; j++) for (let k = 0; k < W; k++, i++) {
        let v = d[i];
        if (!v) continue;
        if (k > 0) v = Math.min(v, d[i - 1] + 3);
        if (j > 0) { v = Math.min(v, d[i - W] + 3); if (k > 0) v = Math.min(v, d[i - W - 1] + 4); if (k < W - 1) v = Math.min(v, d[i - W + 1] + 4); }
        d[i] = v;
      }
      for (let j = W - 1, i = W * W - 1; j >= 0; j--) for (let k = W - 1; k >= 0; k--, i--) {
        let v = d[i];
        if (!v) continue;
        if (k < W - 1) v = Math.min(v, d[i + 1] + 3);
        if (j < W - 1) { v = Math.min(v, d[i + W] + 3); if (k < W - 1) v = Math.min(v, d[i + W + 1] + 4); if (k > 0) v = Math.min(v, d[i + W - 1] + 4); }
        d[i] = v;
      }
    }
    const foam = col(L >= 13 ? 'water.foam' : L >= 9 ? 'water.sky' : 'water.shine'), hi = col('water.hi'), deep = col('water.deep');
    for (let j = 0, i = 0; j < W; j++) for (let k = 0; k < W; k++, i++) {
      const gx = gx0 + k, gy = gy0 + j;
      if (zone[i] === Z.WATER) {
        const d = toLand[i] / 3;
        if (d <= 1.2) idx[i] = foam;
        else if (d <= (L >= 13 ? 4 : 2.5)) idx[i] = hi;
        else if (L >= 8 && d <= 9 && d > 7 && ((gx >> 1) + (gy >> 1)) % 7 === 0) idx[i] = hi;
        /* not on the world tiles: there the patches are a few big blocks, and the sea past the edge is plain */
        else if (L > 2 && d > 12 && swell(gx, gy) + ((gx + gy) & 1) * 0.035 > 0.64) idx[i] = deep;
        else if ((gy & 3) === 1 && (gx & 7) < 3 && h32(gx >> 3, gy >> 2, 4) % 13 === 0) idx[i] = hi;
      } else {
        const d = toSea[i] / 3, k2 = zone[i];
        if (k2 === Z.ICE || k2 === Z.PIER || d > 2.5) continue;
        if (k2 === Z.PAVED) { if (d <= 1.2) idx[i] = col('sand.deep'); }
        else if (L >= 13) { idx[i] = g('sand.hi'); zone[i] = Z.SAND; }
        else if (L >= 9) { if (d <= 1.2 && k2 !== Z.WOOD) idx[i] = g('sand.mid'); }
        else if (d <= 1.2) { idx[i] = g('sand.hi'); zone[i] = Z.SAND; }
      }
    }
    const step = 18, out = [];
    for (let j = 0; j < N; j += step) for (let k = 0; k < N; k += step) {
      const sx = k + (h32(x * N + k, y * N + j, 6) % step), sy = j + (h32(x * N + k, y * N + j, 7) % step);
      if (sx >= N || sy >= N) continue;
      const i = (sy + P) * W + sx + P;
      if (zone[i] === Z.WATER && toLand[i] > 15) out.push(sx, sy, toLand[i] > 45 ? 1 : 0);
    }
    return out;
  }

  /** fields: irregular patches with their own furrows, hedges where two meet */
  function paintField(k, gx, gy) {
    const S = 52, ci_ = Math.floor(gx / S), cj = Math.floor(gy / S);
    let d1 = 1e9, d2 = 1e9, kind = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const h = h32(ci_ + a, cj + b, 8);
      const dx = (ci_ + a) * S + (h % S) - gx, dy = (cj + b) * S + ((h >>> 8) % S) - gy, d = Math.hypot(dx, dy * 1.25);
      if (d < d1) { d2 = d1; d1 = d; kind = h >>> 16; } else if (d < d2) d2 = d;
    }
    if (d2 - d1 < 1.6) { idx[k] = (gx + gy) % 3 ? g('leaf.lo') : g('leaf.mid'); return; }
    const look = kind % 9, along = kind & 16 ? gx + (gy >> 2) : gy - (gx >> 2);
    const furrow = ((along % 5) + 5) % 5 === 0;
    if (look === 8) idx[k] = furrow ? col('gold.lo') : col('gold.hi');
    else {
      const pair = look < 3 ? ['leaf.hi', 'leaf.mid'] : look < 5 ? ['sand.hi', 'sand.lo'] : look < 7 ? ['sand.mid', 'sand.lo'] : ['leaf.mid', 'leaf.lo'];
      idx[k] = g(pair[furrow ? 1 : 0]);
    }
  }

  /** open ground is not one flat green: calm uneven meadows, a few mown or sown, hedges between some */
  function paintMeadows() {
    if (far || L < 11) return;
    const S = L >= 15 ? 64 : L === 14 ? 44 : L === 13 ? 34 : 26;
    /* one seed to a square: worked out once, then every pixel looks at the nine round it */
    const a0 = Math.floor(gx0 / S) - 1, b0 = Math.floor(gy0 / S) - 1, n = Math.ceil(W / S) + 3;
    const seed = new Int32Array(n * n * 3);
    for (let b = 0, o = 0; b < n; b++) for (let a = 0; a < n; a++, o += 3) {
      const q = h32(a0 + a, b0 + b, 31);
      seed[o] = (a0 + a) * S + (q % S); seed[o + 1] = (b0 + b) * S + ((q >>> 8) % S); seed[o + 2] = q >>> 16;
    }
    const mid = g('leaf.mid'), low = g('leaf.lo'), wheat = g('sand.hi'), stubble = g('sand.lo');
    for (let j = 0, k = 0; j < W; j++) {
      const gy = gy0 + j, row = (Math.floor(gy / S) - b0 - 1) * n;
      for (let i = 0; i < W; i++, k++) {
        if (zone[k] !== Z.LAND) continue;
        const gx = gx0 + i, at = row + Math.floor(gx / S) - a0 - 1;
        let d1 = 1e9, d2 = 1e9, kind = 0, next = 0;
        for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) {
          const o = (at + b * n + a) * 3, dx = seed[o] - gx, dy = (seed[o + 1] - gy) * 1.3, d = dx * dx + dy * dy;
          if (d < d1) { d2 = d1; d1 = d; next = kind; kind = seed[o + 2]; } else if (d < d2) { d2 = d; next = seed[o + 2]; }
        }
        const look = kind % 8;
        if (L >= 13 && ((kind ^ next) & 3) === 0 && Math.sqrt(d2) - Math.sqrt(d1) < 2.2) { if (((gx + 2 * gy) % 3 + 3) % 3) idx[k] = low; }
        else if (look < 2) idx[k] = mid;
        else if (look === 2) { if ((((gy - (gx >> 2)) % 5) + 5) % 5 === 0) idx[k] = mid; }
        else if (look === 3 && rural) idx[k] = (((gx + (gy >> 1)) % 4) + 4) % 4 ? wheat : stubble;
        else if (L >= 15 && look === 4 && h32(gx, gy, 1) % 61 === 0) idx[k] = col(h32(gx, gy, 2) & 1 ? 'gold.hi' : 'paper.white');
      }
    }
  }

  /** tufts, furrows and paving lines: what makes the flat colours read as ground */
  function paintTextures() {
    const tuft = g('leaf.mid'), dark = g('leaf.lo'), deep = g('leaf.deep'), line = g('sand.lo'), trim = g('sand.trim');
    for (let j = 0; j < W; j++) {
      const gy = gy0 + j;
      for (let i = 0; i < W; i++) {
        const k = j * W + i, z = zone[k], gx = gx0 + i;
        if (z === Z.WATER) continue;
        const h = h32(gx, gy, 1);
        if (z === Z.LAND || z === Z.HOMES) {
          if (far) { if (h % 97 === 0) idx[k] = g('leaf.hi'); }
          else if (h % 83 === 0 && i > 0 && j > 0 && i < W - 1) { idx[k] = tuft; if (zone[k - W - 1] === z) idx[k - W - 1] = tuft; if (zone[k - W + 1] === z) idx[k - W + 1] = tuft; }
        } else if (z === Z.PARK) {
          if (h % 47 === 0) idx[k] = dark;
          else if (h % 89 === 0) idx[k] = g('leaf.hi');
          else if (L >= 15 && h % 743 === 0) idx[k] = col(h & 1024 ? 'gold.hi' : 'rose.pale');
        } else if (z === Z.WOOD) {
          if (h % 19 === 0) idx[k] = deep;
        } else if (z === Z.FARM) {
          paintField(k, gx, gy);
        } else if (z === Z.PAVED) {
          if (L >= 16 && idx[k] === g('sand.mid')) {
            const row = Math.floor(gy / 7);
            if ((((gy % 7) + 7) % 7 === 0 && h % 4) || ((((gx + row * 5) % 13) + 13) % 13 === 0 && h % 3 === 0)) idx[k] = line;
          }
        } else if (z === Z.SAND) {
          if (h % 29 === 0) idx[k] = line; else if (h % 211 === 0) idx[k] = trim;
        } else if (z === Z.WET) {
          if (h % 31 === 0) idx[k] = col('water.hi'); else if (h % 23 === 0) idx[k] = dark;
        } else if (z === Z.ICE) {
          if (h % 53 === 0) idx[k] = col('mist.hi');
        } else if (z === Z.DESERT) {
          if (h % 37 === 0) idx[k] = g('sand.lo');
        }
      }
    }
  }

  function roadClass(p) {
    let c = p.class;
    if (c === 'busway' || c === 'bus_guideway') c = 'service';
    if (c === 'motorway_junction' || /_construction$/.test(c || '')) return null;
    return WIDTHS[c] ? c : null;
  }

  function paintRoads() {
    const roads = [], rails = [], ferries = [], runways = [];
    each('transportation', (ft, rings, p) => {
      if (ft.type === 2 && p.class === 'ferry') { ferries.push(...rings); return; }
      if (p.class === 'rail' || p.class === 'transit') { if (ft.type === 2 && p.brunnel !== 'tunnel' && L >= 10 && !(p.service && L < 15)) rails.push(...rings); return; }
      const cls = roadClass(p);
      /* back lanes, driveways and parking aisles are only noise until you are right up close */
      if (!cls || (cls === 'service' && L <= 15)) return;
      const w = widthOf(cls, L);
      if (!w) return;
      if (ft.type === 3) {                                          // pedestrian squares
        if (L >= 14 && p.brunnel !== 'tunnel') layer.fill(rings, g('sand.hi'), Z.PAVED);
        return;
      }
      if (ft.type !== 2 || p.brunnel === 'tunnel') return;
      const walk = cls === 'path';
      /* nor sidewalks and crossings: trails and pedestrian streets are what a map at this size is for */
      if (walk && L <= 15 && p.subclass !== 'path' && p.subclass !== 'pedestrian') return;
      let width = w;
      if (walk && p.subclass === 'pedestrian') width = widthOf('minor', L) || w;
      if (walk && L >= 15 && (p.subclass === 'platform' || p.subclass === 'corridor')) return;
      if (p.ramp && L < 13) return;
      roads.push({ cls, sub: p.subclass, w: p.ramp ? Math.max(1, Math.ceil(width * 0.6)) : width, rank: RANK[cls], bridge: p.brunnel === 'bridge', rings });
    }, 40);
    each('aeroway', (ft, rings, p) => {
      if (ft.type !== 2 || L < 11) return;
      const wm = p.class === 'runway' ? 45 : p.class === 'taxiway' ? 18 : 0;
      if (wm) for (const r of rings) runways.push([r, clamp(wm / mpp, 1, 40), p.class]);
    }, 24);

    for (const [r, w] of runways) layer.stroke(r, w, road(col('stone.mid')));
    for (const [r, w, c] of runways) if (w >= 5 && c === 'runway') layer.dashes(r, 8, 8, (a, b, c2, d) => layer.line(a, b, c2, d, i => { idx[i] = col('paper.white'); }));

    for (const r of ferries) if (L >= 9) layer.dashes(r, 4, 5, (a, b, c, d) => layer.line(a, b, c, d, i => { if (zone[i] === Z.WATER) idx[i] = col('water.shine'); }));

    const street = L >= 14;
    roads.sort((a, b) => a.rank - b.rank);
    for (const bridge of [false, true]) {
      const set = roads.filter(r => r.bridge === bridge);
      if (!set.length) continue;
      /* paths first: they run under the streets that cross them */
      for (const r of set) if (r.cls === 'path' || r.cls === 'track') paintPath(r);
      const cars = set.filter(r => r.cls !== 'path' && r.cls !== 'track');
      for (const r of cars) {
        const edge = edgeOf(r, street);
        if (!edge && !bridge) continue;
        const extra = L >= 16 && street ? 4 : 2;
        for (const ring of r.rings) layer.stroke(ring, r.w + (bridge ? 2 : extra), road(bridge && L >= 14 ? col('ink.1') : edge || col('stone.hi')));
      }
      for (const r of cars) {
        const fill = fillOf(r, street);
        for (const ring of r.rings) layer.stroke(ring, r.w, road(fill));
      }
      if (street && L >= 15) for (const r of cars) {
        if (r.w < 5 || r.rank < (L === 15 ? RANK.primary : RANK.secondary)) continue;
        const c = r.cls !== 'motorway' ? col('gold.mid') : col('paper.cream');
        for (const ring of r.rings) layer.dashes(ring, 3, 7, (a, b, c2, d) => layer.line(a, b, c2, d, i => { idx[i] = c; }));
      }
    }

    for (const r of rails) {
      if (L >= 15) {
        layer.stroke(r, L >= 17 ? 7 : 4, i => { idx[i] = col('stone.hi'); flg[i] = 0; occ[i] |= OCC.RAIL; });
        layer.dashes(r, 1.2, 3, (a, b, c, d) => {
          const len = Math.hypot(c - a, d - b) || 1, h = L >= 17 ? 3 : 2, nx = (-(d - b) / len) * h, ny = ((c - a) / len) * h;
          layer.line(a + nx, b + ny, a - nx, b - ny, i => { idx[i] = col('earth.5'); });
        });
        layer.stroke(r, 1, i => { idx[i] = col('ink.1'); });
      } else {
        layer.stroke(r, 1, i => { idx[i] = col('stone.mid'); occ[i] |= OCC.RAIL; });
        if (L >= 12) layer.dashes(r, 2, 4, (a, b, c, d) => layer.line(a, b, c, d, i => { idx[i] = col('paper.cream'); }));
      }
    }
  }
  function road(colour) { return i => { layer.idx[i] = colour; layer.flg[i] = 0; layer.occ[i] |= OCC.ROAD; }; }
  function edgeOf(r, street) {
    if (street) {
      if (r.cls === 'service') return 0;
      if (r.cls === 'motorway' || r.cls === 'trunk') return col('gold.lo');
      return L >= 15 ? g('sand.hi') : 0;
    }
    if (r.w < 2 || (L >= 9 && r.cls !== 'motorway' && r.cls !== 'trunk')) return 0;
    return col(r.cls === 'motorway' ? 'orange.lo' : r.cls === 'trunk' || r.cls === 'primary' ? 'gold.deep' : 'sand.deep');
  }
  function fillOf(r, street) {
    if (street) return r.rank >= RANK.secondary ? col('road.main') : col('road.side');
    if (r.cls === 'motorway') return col('orange.mid');
    const soft = L >= 11 && L <= 13;                         // the town is the picture there, not the streets
    if (r.cls === 'trunk' || (r.cls === 'primary' && !soft)) return col('gold.mid');
    if (r.cls === 'primary') return col('gold.hi');
    return col(r.cls === 'minor' ? (soft ? 'sand.hi' : 'paper.cream') : soft ? 'paper.cream' : L >= 12 ? 'paper.white' : r.cls === 'secondary' || r.cls === 'tertiary' ? 'paper.white' : 'sand.hi');
  }
  function paintPath(r) {
    if (L < 14) return;
    const ped = r.sub === 'pedestrian', cycle = r.sub === 'cycleway', dirt = r.cls === 'track' || r.sub === 'path';
    const c = cycle ? col('earth.3') : dirt ? g('sand.trim') : g('sand.hi');
    for (const ring of r.rings) {
      const over = i => !(layer.occ[i] & (OCC.ROAD));
      if (L >= 16 || ped) {
        layer.stroke(ring, r.w + 2, i => { if (over(i)) { layer.idx[i] = cycle ? col('earth.4') : g('sand.lo'); layer.flg[i] = 0; } });
        layer.stroke(ring, r.w, i => { if (over(i)) { layer.idx[i] = c; layer.flg[i] = 0; layer.occ[i] |= OCC.DECOR; } });
      } else {
        layer.dashes(ring, 2, 2, (a, b, c2, d) => layer.line(a, b, c2, d, i => {
          if (!over(i)) return;
          layer.idx[i] = layer.zone[i] === Z.PAVED || layer.zone[i] === Z.SAND ? g('sand.hi') : g('sand.trim');
          layer.occ[i] |= OCC.DECOR;
        }));
      }
    }
  }

  function paintBorders() {
    if (L > 11 || L < 2) return;
    each('boundary', (ft, rings, p) => {
      if (ft.type !== 2 || p.maritime) return;
      const nation = p.admin_level === 2;
      if (!nation && !(p.admin_level <= 4 && L >= 5)) return;
      if (p.class === 'aboriginal_lands') return;
      const on = nation ? (p.disputed || L <= 3 ? 1 : 4) : 1, off = nation ? (p.disputed || L <= 3 ? 3 : 2) : 3;
      const c = col(nation ? (L <= 3 ? 'stone.hi' : 'rose.lo') : 'stone.mid');
      for (const r of rings) layer.dashes(r, on, off, (a, b, c2, d) => layer.line(a, b, c2, d, i => { if (zone[i] !== Z.WATER) { idx[i] = c; flg[i] = 0; } }));
    }, 8);
  }

  function paintBuildings(list) {
    if (!list.length) return;
    const lo = L <= 13 ? 1 : L === 14 ? 2 : L === 15 ? 3 : L === 16 ? 4 : L === 17 ? 6 : 8;
    const hi = L <= 13 ? 1 : L === 14 ? 4 : L === 15 ? 7 : L === 16 ? 14 : L === 17 ? 22 : 30;
    /* up to walking zoom a roof never hides a street: the map comes first */
    const blocked = L <= 16 ? OCC.ROAD : 0;
    const night = light !== 'day';
    for (const { b, rings } of list) {
      const hm = b.h || 5;
      let h = clamp(lo - 1 + Math.round((hm * (L <= 15 ? 0.3 : 0.4)) / mpp), lo, hi);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let i = 0; i < rings[0].length; i += 2) {
        x0 = Math.min(x0, rings[0][i]); x1 = Math.max(x1, rings[0][i]);
        y0 = Math.min(y0, rings[0][i + 1]); y1 = Math.max(y1, rings[0][i + 1]);
      }
      const area = (x1 - x0) * (y1 - y0);
      if (area < (L <= 13 ? 5 : 2)) continue;
      if (L <= 15) h = Math.min(h, Math.max(lo, Math.round(Math.sqrt(area) / 3)));       // a small house is not all wall
      /* small houses mostly share their block's colour, so a dense town reads as blocks, not confetti */
      const tiny = area < (L <= 15 ? 42 : 110);
      const tall = hm > (L <= 15 ? 40 : 24), pick = area < 300 && b.seed % 4 ? b.block : b.seed;
      const hues = area < 300 ? SMALL : LOW;
      /* from home outwards a neighbourhood shares its roof colour, houses and blocks alike: a town, not confetti */
      const shared = L <= 15 && (L <= 13 || (area < 360 && b.seed % 5)) ? roofOf(hueAt(gx0 + Math.round((x0 + x1) / 2), gy0 + Math.round((y0 + y1) / 2))) : null;
      const ramp = tall ? TALL[b.seed % TALL.length] : shared || hues[pick % hues.length];
      const roof = col(ramp.roof), wall = col(ramp.wall), light_ = col(ramp.hi);
      const paint = (i, c) => { if (occ[i] & blocked) return; idx[i] = c; flg[i] = 0; occ[i] |= OCC.BUILDING; };
      const put = c => i => paint(i, c);
      const fillWith = (rs, c) => layer.scan(rs, (row, a, z) => { for (let i = row * W + a; i < row * W + z; i++) paint(i, c); });

      /* up to walking zoom a small courtyard is only a dark speck: leave it under the roof */
      const shape = L <= 16 ? rings.filter((r, i) => !i || Math.abs(area2(r)) > 90) : rings;

      /* shadow to the south east */
      const sx = Math.max(1, Math.round(h * 0.55)), sy = Math.max(1, Math.round(h * 0.25));
      const cast = shape.map(r => r.map((v, i) => v + (i & 1 ? sy : sx)));
      layer.scan(cast, (row, a, z) => { for (let i = row * W + a; i < row * W + z; i++) if (!(occ[i] & OCC.BUILDING)) flg[i] |= SHADOW_BIT; });

      /* a pinch out, a block is a flat roof standing one pixel off its shadow */
      if (L <= 13) {
        fillWith(shape, wall);
        fillWith(shape.map(r => r.map((v, i) => (i & 1 ? v - 1 : v))), roof);
        continue;
      }

      /* walls: every edge swept upwards, the ones facing south seen */
      const faces = [];
      for (const r of shape) {
        const n = r.length;
        for (let i = 0; i < n; i += 2) {
          const ax = r[i], ay = r[i + 1], bx = r[(i + 2) % n], by = r[(i + 3) % n];
          const len = Math.hypot(bx - ax, by - ay);
          if (len < 0.8) continue;
          const nx = (by - ay) / len, ny = -(bx - ax) / len;       // outward for outer rings and for holes
          if (ny > 0.08) faces.push({ ax, ay, bx, by, nx, ny, len });
        }
      }
      faces.sort((a, b2) => Math.max(a.ay, a.by) - Math.max(b2.ay, b2.by));
      fillWith(shape, wall);
      for (const fc of faces) {
        fillWith([[fc.ax, fc.ay, fc.bx, fc.by, fc.bx, fc.by - h, fc.ax, fc.ay - h]], wall);
        const left = Math.min(fc.ax, fc.bx), right = Math.max(fc.ax, fc.bx);
        /* windows from walking zoom, or lit after dark; at home zoom by day they are only speckle */
        if ((L >= 16 || night) && h >= (night ? 3 : 4) && right - left >= (L >= 16 ? 5 : 4)) {
          const stepX = L >= 17 ? 5 : L === 16 || night ? 3 : 4, stepY = L >= 17 ? 5 : 3, size = L >= 17 ? 2 : 1;
          for (let px = Math.ceil(left) + 2; px <= Math.floor(right) - 1 - size; px += stepX) {
            const base = Math.round(fc.ay + ((fc.by - fc.ay) * (px + 0.5 - fc.ax)) / (fc.bx - fc.ax));
            for (let v = 2; v + size <= h; v += stepY) {
              const q = h32(px + gx0, base + gy0 - v, 21) % 10;
              const glass = night ? (q < 6 ? col('gold.hi') : col('blue.lo')) : tall ? (q < 2 ? col('water.sky') : col('blue.mid'))
                : (q < 3 ? col('gold.hi') : L >= 16 ? col('ink.1') : wall);
              for (let a = 0; a < size; a++) for (let c = 0; c < size; c++) {
                const k = (base - v - c - 1) * W + px + a;
                if (idx[k] === wall || idx[k] === roof) layer.set(px + a, base - v - c - 1, glass);
              }
            }
          }
          if (L >= 16 && !tall && right - left >= 10 && b.seed % 3 !== 0) {          // a door
            const px = Math.round((left + right) / 2) - 1;
            const base = Math.round(fc.ay + ((fc.by - fc.ay) * (px + 1 - fc.ax)) / (fc.bx - fc.ax));
            for (let a = 0; a < 3; a++) for (let v = 1; v <= Math.min(4, h - 1); v++) layer.set(px + a, base - v, col(a === 1 ? 'earth.5' : 'earth.7'));
          }
        }
      }

      /* upright edges only where the outline turns a real corner, so a round tower is not a picket fence;
         drawn before the roof, which then covers the ones round the back */
      if (L >= 16) for (const r of shape) {
        const n = r.length;
        for (let i = 0; i < n; i += 2) {
          const px = r[i], py = r[i + 1];
          let p = (i - 2 + n) % n, q = (i + 2) % n;
          if (Math.hypot(r[p] - px, r[p + 1] - py) < 0.5) p = (p - 2 + n) % n;
          const l1 = Math.hypot(px - r[p], py - r[p + 1]), l2 = Math.hypot(r[q] - px, r[q + 1] - py);
          if (l1 < 1 || l2 < 1) continue;
          const n1x = (py - r[p + 1]) / l1, n1y = -(px - r[p]) / l1, n2x = (r[q + 1] - py) / l2, n2y = -(r[q] - px) / l2;
          const seen1 = n1y > 0.08, seen2 = n2y > 0.08;
          if (seen1 !== seen2 || (seen1 && n1x * n2x + n1y * n2y < 0.75)) layer.line(px, py - h, px, py - 1, put(L >= 16 ? col('ink.0') : wall));
        }
      }

      const top = shape.map(r => r.map((v, i) => (i & 1 ? v - h : v)));
      fillWith(top, roof);

      /* roof detail */
      const rw = x1 - x0, rh = y1 - y0;
      if (L >= 16 && rw >= 9 && rh >= 8) {
        const inside = i => idx[i] === roof && (occ[i] & OCC.BUILDING);
        const kind = (b.seed >>> 8) % 5;
        const cx = Math.round((x0 + x1) / 2), cy = Math.round((y0 + y1) / 2 - h);
        if (kind === 0 && !tall) {                                        // a ridge along the long side
          const flat = rw >= rh;
          layer.line(flat ? x0 + 2 : cx, flat ? cy : y0 - h + 2, flat ? x1 - 3 : cx, flat ? cy : y1 - h - 3, i => { if (inside(i)) idx[i] = light_; });
          layer.line(flat ? x0 + 2 : cx + 1, flat ? cy + 1 : y0 - h + 2, flat ? x1 - 3 : cx + 1, flat ? cy + 1 : y1 - h - 3, i => { if (inside(i)) idx[i] = wall; });
        } else if (kind === 1 && !tall) {                                 // tiles
          layer.scan(top, (row, a, z) => { if (((row + gy0) % 4 + 4) % 4) return; for (let i = row * W + a + 2; i < row * W + z - 2; i++) idx[i] = light_; });
        } else if (kind === 2 || kind === 3) {                            // a vent or a skylight
          const bx0 = cx - 2 + ((b.seed >>> 12) % 5) - 2, by0 = cy - 1 + ((b.seed >>> 16) % 3) - 1;
          const k0 = by0 * W + bx0;
          if (bx0 > 1 && by0 > 1 && bx0 < W - 5 && by0 < W - 4 && inside(k0 - W - 1) && inside(k0 + 3 * W + 4)) {
            for (let a = 0; a < 4; a++) for (let c = 0; c < 3; c++) layer.set(bx0 + a, by0 + c, c === 2 ? wall : kind === 2 ? col('mist.mid') : col('water.sky'));
          }
        }
      }

      /* light on the north and west edges, then a dark outline */
      /* up to home zoom a block is edged in its own dark shade: the dark outline is what picks the houses out */
      const edge = L >= 16 ? col('ink.0') : wall;
      for (const r of top) {
        const n = r.length;
        for (let i = 0; i < n; i += 2) {
          const ax = r[i], ay = r[i + 1], bx = r[(i + 2) % n], by = r[(i + 3) % n];
          const len = Math.hypot(bx - ax, by - ay) || 1, nx = (by - ay) / len, ny = -(bx - ax) / len;
          if (L >= 15 && !tiny && (ny < -0.5 || nx < -0.6)) layer.line(ax - nx, ay - ny, bx - nx, by - ny, k => { if (idx[k] === roof) idx[k] = light_; });
          if (L >= 16 && area > 500 && len > 10) layer.line(ax - nx * 3.5, ay - ny * 3.5, bx - nx * 3.5, by - ny * 3.5, k => { if (idx[k] === roof) idx[k] = wall; });
          if (!tiny) layer.line(ax - nx * 0.4, ay - ny * 0.4, bx - nx * 0.4, by - ny * 0.4, put(edge));
        }
      }
      for (const fc of faces) layer.line(fc.ax - fc.nx * 0.4, fc.ay - fc.ny * 0.4, fc.bx - fc.nx * 0.4, fc.by - fc.ny * 0.4, put(edge));
    }
  }

  /** the roof colour of the neighbourhood round a global art pixel: uneven patches a few houses across */
  function hueAt(gx, gy) {
    const S = L >= 15 ? 58 : L === 14 ? 40 : L === 13 ? 32 : 34, ci_ = Math.floor(gx / S), cj = Math.floor(gy / S);
    let best = 1e9, hue = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const q = h32(ci_ + a, cj + b, 33);
      const d = Math.hypot((ci_ + a) * S + (q % S) - gx, (cj + b) * S + ((q >>> 8) % S) - gy);
      if (d < best) { best = d; hue = q >>> 16; }
    }
    /* farther out the roofs are two pixels each: warm ones only, or it is speckle */
    return L <= 12 ? FAR_HUES[hue % FAR_HUES.length] : HOUSE_HUES[hue % HOUSE_HUES.length];
  }

  /** nothing built, no road and no water under this patch, with one pixel clear round it */
  function clearFor(x0, y0, w, h) {
    for (let y = y0 - 1; y <= y0 + h; y++) {
      const inner = y >= y0 && y < y0 + h;
      for (let x = x0 - 1; x <= x0 + w; x++) {
        const o = occ[y * W + x];
        if (o & OCC.BUILDING) return false;
        if (inner && x >= x0 && x < x0 + w && (o & (OCC.ROAD | OCC.WATER | OCC.RAIL))) return false;
      }
    }
    return true;
  }

  function stamp(sprite, x0, y0) {
    for (let j = 0; j < sprite.h; j++) for (let i = 0; i < sprite.w; i++) {
      if (sprite.px[j * sprite.w + i] === 255) continue;
      const k = (y0 + j + 1) * W + x0 + i + 2;
      if (!(occ[k] & OCC.BUILDING)) flg[k] |= SHADOW_BIT;
    }
    layer.sprite(sprite, x0, y0, OCC.BUILDING);
    for (let j = 0; j < sprite.h; j++) occ.fill(OCC.BUILDING, (y0 + j) * W + x0, (y0 + j) * W + x0 + sprite.w);
  }

  function paintHouses(list) {
    const sizes = HOUSES[L];
    if (!sizes) return;
    const night = light !== 'day';
    list.sort((a, b) => a.cy - b.cy || a.cx - b.cx);
    for (const home of list) {
      const hue = hueAt(gx0 + Math.round(home.cx), gy0 + Math.round(home.cy));
      /* the first size that finds room, nudged a little; a house with none is part of its neighbours */
      placed: for (let size = 0; size < sizes.length; size++) {
        const sprite = houseSprite(L, size, (home.seed >>> 5) % sizes[size].length, hue, night);
        for (let n = 0; n < NUDGE.length; n += 2) {
          const x0 = clamp(Math.round(home.cx - sprite.w / 2) + NUDGE[n], P, P + N - sprite.w - 2);
          const y0 = clamp(Math.round(home.cy - sprite.h / 2) + NUDGE[n + 1], P, P + N - sprite.h - 1);
          if (!clearFor(x0, y0, sprite.w, sprite.h)) continue;
          stamp(sprite, x0, y0);
          break placed;
        }
      }
    }
  }

  /** streets on at least two sides, close by: a town even where the data does not say who lives there */
  function meshed(x, y) {
    let sides = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (let d = 2; d <= 9; d++) if (occ[(y + dy * d) * W + x + dx * d] & OCC.ROAD) { sides++; break; }
    }
    return sides >= 3;
  }

  /** a step farther out the data has no houses, only "people live here": a mosaic of little roofs says it */
  function paintMosaic() {
    if (L !== 12 && L !== 13) return;
    const step = 4;
    for (let y = P + ((step - ((gy0 + P) % step)) % step); y + 4 < P + N; y += step) {
      for (let x = P + ((step - ((gx0 + P) % step)) % step); x + 4 < P + N; x += step) {
        const h = h32(gx0 + x, gy0 + y, 35);
        const z = zone[(y + 1) * W + x + 2];
        if (h % 9 === 0 || (z !== Z.HOMES && !(z === Z.LAND && meshed(x + 2, y + 1)))) continue;
        if (occ[(y + 1) * W + x + 2] & (OCC.BUILDING | OCC.WATER)) continue;
        if (z === Z.LAND) for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) {   // town ground, not lawn
          const k = (y + b) * W + x + a;
          if (zone[k] === Z.LAND && !(occ[k] & (OCC.ROAD | OCC.WATER))) idx[k] = g('sand.mid');
        }
        const hue = hueAt(gx0 + x, gy0 + y);
        for (let a = 0; a < 3; a++) {
          for (let row = 1; row <= 2; row++) {
            const k = (y + row) * W + x + 1 + a;
            if (occ[k] & (OCC.ROAD | OCC.BUILDING | OCC.WATER)) continue;
            layer.set(x + 1 + a, y + row, col(hue + (row === 2 ? '.lo' : a ? '.mid' : '.hi')));
          }
          if (!(occ[(y + 3) * W + x + 2 + a] & OCC.ROAD)) flg[(y + 3) * W + x + 2 + a] |= SHADOW_BIT;
        }
      }
    }
  }

  /** is the patch a sprite would stand on still free ground of one of these kinds? */
  function free(px, py, half, kinds) {
    if (px - half < 0 || py - half < 0 || px + half >= W || py >= W - 1) return false;
    for (let a = -half; a <= half; a += Math.max(1, half)) for (let b = -half; b <= 0; b += Math.max(1, half)) {
      const k = (py + b) * W + px + a;
      if (occ[k] & (OCC.ROAD | OCC.WATER | OCC.BUILDING | OCC.RAIL | OCC.DECOR)) return false;
      if (!(kinds & (1 << zone[k]))) return false;
    }
    return true;
  }

  function paintDecor() {
    const items = [];
    const put = (px, py, sprite, shadow) => items.push([py, px, sprite, shadow]);
    if (L <= 9) {
      /* a map from an old adventure: peaks along the ranges, little pines in the forests */
      if (L <= 5 && L >= 1) for (const range of RANGES) for (const turn of [-1, 0, 1]) {
        const pts = [];
        for (const [la, lo] of range) pts.push((lonToX(lo) + turn) * world - gx0, latToY(la) * world - gy0);     // the whole range moves together
        layer.dashes(pts, 1, L >= 5 ? 12 : L >= 3 ? 11 : 24, (a, b) => {
          const h = h32(Math.round(a + gx0), Math.round(b + gy0), 4);
          if (h % 6 === 0) return;                                  // a pass: ranges are not fences
          const spread = L >= 5 ? 9 : 5;
          for (let n = 0; n < 3; n++) {
            const q = h32(h, n, 6);
            /* far out the three stand shoulder to shoulder, one little massif */
            const px = Math.round(a + (L < 3 ? [0, -4, 4][n] : n ? (q % (spread * 4)) - spread * 2 : (q % 5) - 2));
            const py = Math.round(b + (L < 3 ? [1, -1, 0][n] : n ? ((q >>> 8) % (spread * 3)) - spread : ((q >>> 4) % 5) - 2));
            const under = px > 4 && py > 6 && px < W - 5 && py < W - 2 ? zone[py * W + px] : Z.WATER;
            if (under !== Z.WATER && under !== Z.HOMES && under !== Z.PAVED) put(px, py, L !== 3 && n === 0 ? PEAK() : PEAK2());
          }
        });
      }
      const step = 7;
      for (let j = -(gy0 % step) + step; j < W - 2; j += step) for (let i = -(gx0 % step) + step; i < W - 2; i += step) {
        const h = h32(gx0 + i, gy0 + j, 13), px = i + (h % 3) - 1, py = j + ((h >> 3) % 3) - 1;
        if (px < 2 || py < 3 || px >= W - 2 || py >= W - 1) continue;
        const k = zone[py * W + px];
        if (occ[py * W + px]) continue;
        if (k === Z.WOOD && h % 3) put(px, py, PINE());
        else if (k === Z.DESERT && h % 11 === 0) put(px, py, DUNE());
      }
    } else if (L >= 12) {
      const size = L >= 17 ? 'l' : L === 16 ? 'm' : L === 15 ? 's' : 'xs';
      const gap = L >= 17 ? 17 : L === 16 ? 9 : L === 15 ? 7 : 6;
      const half = L >= 17 ? 5 : L === 16 ? 2 : 1;
      const share = seasonShare(season);
      const WOODS = 1 << Z.WOOD, PARKS = 1 << Z.PARK, OPEN = (1 << Z.LAND) | (1 << Z.HOMES), TOWN = 1 << Z.PAVED;
      const gy1 = Math.floor(gy0 / gap) * gap - gy0, gx1 = Math.floor(gx0 / gap) * gap - gx0;
      for (let row = gy1; row < W + gap; row += gap) for (let c = gx1; c < W + gap; c += gap) {
        const gx = gx0 + c, gy = gy0 + row, h = h32(gx, gy, 3);
        const px = c + (h % gap) - (gap >> 2), py = row + ((h >>> 8) % gap) - (gap >> 2) + ((((gx / gap) | 0) & 1) ? gap >> 1 : 0);
        if (px < 0 || py < 0 || px >= W || py >= W) continue;
        const k = zone[py * W + px], roll = (h >>> 16) % 100;
        const hue = share && ((h >>> 20) % 100) < share * 100 ? (season === 'spring' ? 'pink' : season === 'autumn' ? 'amber' : '') : '';
        if (k === Z.WOOD) {
          if (roll < 85 && free(px, py, half, WOODS | PARKS)) put(px, py, treeSprite(roll < 55 ? 'fir' : 'round', size, roll < 55 ? '' : hue), true);
        } else if (k === Z.PARK) {
          if (roll < 30 && free(px, py, half, PARKS)) put(px, py, treeSprite(roll < 6 ? 'fir' : 'round', size, roll < 6 ? '' : hue), true);
          else if (L >= 16 && roll < 36 && free(px, py, half, PARKS)) put(px, py, worldSprite(roll < 33 ? 'bush.leaf' : ['flowers.rose', 'flowers.gold', 'flowers.white', 'flowers.tulip'][h % 4]), false);
        } else if (k === Z.HOMES || k === Z.LAND) {
          /* open ground has its trees in groves, the rest of it stays a meadow */
          const want = k === Z.HOMES ? (L >= 13 ? 20 : 0) : swell(gx * 1.4, gy * 0.9) > 0.62 ? 62 : L >= 13 ? 5 : 1;
          if (roll < want && free(px, py, half, OPEN)) put(px, py, treeSprite(roll & 1 ? 'fir' : 'round', size, roll & 1 ? '' : hue), true);
          else if (L >= 16 && k === Z.LAND && roll > 98 && free(px, py, half, OPEN)) put(px, py, worldSprite(h & 1 ? 'bush.flower' : 'rock'), false);
        } else if (k === Z.PAVED && L >= 15) {
          if (roll < 4 && free(px, py, half + 1, TOWN)) put(px, py, treeSprite('round', size, hue), true);
          else if (L >= 17 && roll < 6 && free(px, py, half + 2, TOWN)) put(px, py, worldSprite(['bench', 'umbrella.rose', 'umbrella.teal', 'bush.flower'][h % 4]), false);
        }
      }
    }
    items.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [py, px, sprite, shadow] of items) {
      if (shadow) {
        const r = sprite.w * 0.36;
        layer.disc(px + 1 + r * 0.4, py + 0.5, r, i => { if (!(occ[i] & (OCC.BUILDING | OCC.DECOR))) flg[i] |= SHADOW_BIT; });
      }
      layer.sprite(sprite, px, py, OCC.DECOR);
    }
  }
}
