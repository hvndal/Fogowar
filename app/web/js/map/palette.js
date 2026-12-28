/* The locked palette. The tile painter works in palette indexes and turns them into colours at the very end,
   so day, dusk and night, the seasons' trees and every shadow are only a different lookup table. */

const RAMPS = {
  'ink.0': '#2a1f3d', 'ink.1': '#4a4166',
  'stone.mid': '#6d6a89', 'stone.hi': '#8f8aa6',
  'paper.white': '#ffffff', 'paper.cream': '#fff6e0',
  'sand.hi': '#f6e6bd', 'sand.mid': '#ead3a1', 'sand.lo': '#dbbd87', 'sand.deep': '#bd9c78', 'sand.trim': '#cfa765',
  'earth.1': '#ffdfc4', 'earth.2': '#f1c27d', 'earth.3': '#e8a878', 'earth.4': '#c68642', 'earth.5': '#93582c', 'earth.6': '#6e4128', 'earth.7': '#4a2f2a',
  'rose.pale': '#ffa9bd', 'rose.hi': '#ee6c9a', 'rose.mid': '#d95763', 'rose.lo': '#a93b4c',
  'orange.hi': '#ffab52', 'orange.mid': '#e8894a', 'orange.lo': '#b8602f', 'orange.vivid': '#e4572e',
  'gold.hi': '#ffe27a', 'gold.mid': '#ffcf4a', 'gold.lo': '#d9a441', 'gold.deep': '#a97a28',
  'leaf.hi': '#8ed468', 'leaf.mid': '#6fbf5a', 'leaf.lo': '#4aa652', 'leaf.deep': '#2e7d4f',
  'mint.mid': '#3fbf7f', 'mint.lo': '#25855a',
  'teal.mid': '#4fae9b', 'teal.lo': '#35827a', 'teal.deep': '#276b56',
  'water.deep': '#2f8ed2', 'water.mid': '#3a9fdd', 'water.hi': '#57bce8', 'water.shine': '#80d6ee', 'water.sky': '#c2ebf8', 'water.foam': '#e8fbff',
  'blue.hi': '#6b8fd6', 'blue.mid': '#4a67a8', 'blue.lo': '#3d4f7f',
  'violet.hi': '#b388eb', 'violet.mid': '#8a6fc4', 'violet.lo': '#624b9a',
  'mist.hi': '#e8e2ff', 'mist.mid': '#bdb0e8', 'mist.lo': '#968bce',
  'glass.mid': '#9fb3d9', 'glass.lo': '#7fa3cc',
  /* roofs, each with the wall under it and the light along its edge */
  'terra.hi': '#ffaa70', 'terra.mid': '#ee7f4b', 'terra.lo': '#b4523a',
  'brick.hi': '#f0837a', 'brick.mid': '#da5a5c', 'brick.lo': '#9c3948',
  'mustard.hi': '#ffd96e', 'mustard.mid': '#f2b33d', 'mustard.lo': '#b37b2b',
  'jade.hi': '#77d3b4', 'jade.mid': '#45b095', 'jade.lo': '#2c7868',
  'denim.hi': '#93bbee', 'denim.mid': '#6796da', 'denim.lo': '#44629f',
  'cream.hi': '#fff6d8', 'cream.mid': '#ffe4ac', 'cream.lo': '#cc9c64',
  'plum.hi': '#c4a0e0', 'plum.mid': '#9f7ac4', 'plum.lo': '#6b4f92',
  /* streets, and the far-off roofs that are only specks */
  'road.main': '#76679c', 'road.side': '#8e81b0',
  'roof.a': '#e29a6c', 'roof.b': '#efc474', 'roof.c': '#d98d82',
  'ice.mid': '#d6eef6'
};

const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const rgbOf = name => hex(RAMPS[name]);
export const cssOf = name => RAMPS[name];

const TIMES = {
  day: { mul: [255, 255, 255], add: [0, 0, 0] },
  /* only a tint: the map must read as easily after dark as at noon */
  dusk: { mul: [255, 236, 226], add: [6, 0, 8] },
  night: { mul: [228, 224, 246], add: [8, 8, 18] }
};

/* seasons only repaint some trees. The ground keeps its colours: snow where there is none reads as a broken map */
const SEASONS = {
  summer: { trees: {} },
  spring: { trees: { 'leaf.hi': 'rose.pale', 'leaf.mid': 'rose.hi', 'leaf.lo': 'rose.mid', 'leaf.deep': 'rose.lo' }, share: 0.2 },
  autumn: { trees: { 'leaf.hi': 'gold.mid', 'leaf.mid': 'orange.mid', 'leaf.lo': 'orange.lo', 'leaf.deep': 'rose.lo' }, share: 0.5 },
  winter: { trees: {} }
};
export const seasonShare = season => (SEASONS[season] && SEASONS[season].share) || 0;

/* what a colour becomes in shadow: the next step down its own ramp */
const SHADE = {
  'paper.white': 'mist.hi', 'paper.cream': 'sand.hi', 'sand.hi': 'sand.mid', 'sand.mid': 'sand.lo', 'sand.lo': 'sand.deep', 'sand.deep': 'stone.mid', 'sand.trim': 'earth.5',
  'leaf.hi': 'leaf.mid', 'leaf.mid': 'leaf.lo', 'leaf.lo': 'leaf.deep', 'leaf.deep': 'teal.deep', 'stone.hi': 'stone.mid', 'stone.mid': 'ink.1', 'ink.1': 'ink.0',
  'water.foam': 'water.sky', 'water.sky': 'water.shine', 'water.shine': 'water.hi', 'water.hi': 'water.mid', 'water.mid': 'water.deep', 'water.deep': 'blue.mid',
  'gold.hi': 'gold.mid', 'gold.mid': 'gold.lo', 'gold.lo': 'gold.deep', 'orange.hi': 'orange.mid', 'orange.mid': 'orange.lo', 'mist.hi': 'mist.mid', 'mist.mid': 'mist.lo',
  'road.main': 'ink.1', 'road.side': 'road.main', 'ice.mid': 'water.sky', 'roof.a': 'terra.lo', 'roof.b': 'mustard.lo', 'roof.c': 'brick.lo'
};
for (const hue of ['terra', 'brick', 'mustard', 'jade', 'denim', 'cream', 'plum']) {
  SHADE[hue + '.hi'] = hue + '.mid'; SHADE[hue + '.mid'] = hue + '.lo';
}

const names = Object.keys(RAMPS);
const table = names.map(n => ({ name: n, cat: '' }));
for (const cat of ['ground', 'tree']) for (const n of names) if (n.startsWith('leaf.') || n.startsWith('sand.')) table.push({ name: n, cat });
const index = new Map(table.map((e, i) => [e.cat ? e.cat + ':' + e.name : e.name, i]));

/** palette index of 'rose.mid', or of 'ground:leaf.hi' / 'tree:leaf.hi' for colours the seasons repaint */
export function ci(key) {
  let i = index.get(key);
  if (i !== undefined) return i;
  const c = key.indexOf(':');
  i = index.get(key.slice(c + 1));
  if (i === undefined) throw new Error('not a palette colour: ' + key);
  return i;
}

export const SHADOW_BIT = 1;

/** flags -> palette index -> packed ABGR for ImageData. Flags: SHADOW_BIT. */
export function buildLut(light = 'day', season = 'summer') {
  const se = SEASONS[season] || SEASONS.summer, out = [];
  for (let flags = 0; flags < 2; flags++) {
    const lut = new Uint32Array(256);
    table.forEach((e, i) => {
      let n = e.name;
      if (e.cat === 'tree') n = se.trees[n] || n;
      if (flags & SHADOW_BIT) n = SHADE[n] || n;
      let c = hex(RAMPS[n]);
      const emissive = light !== 'day' && e.name === 'gold.hi';
      const t = TIMES[light] || TIMES.day;
      if (!emissive) {
        let lit = c.map((v, k) => Math.min(255, Math.round((v * t.mul[k]) / 255 + t.add[k])));
        c = lit;
      }
      lut[i] = ((255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
    });
    out.push(lut);
  }
  return out;
}

/* Unexplored ground is the same map in close lavender values: a hint of blue left in the water and of sage in
   parks and woods, pale soft streets. Each family runs from its dark value to its light one. */
const VEIL = {
  ground: { pair: ['#a094d5', '#d5cff3'], hint: 0.08 },
  water: { pair: ['#8b9fe4', '#d2dcf8'], hint: 0.2 },
  green: { pair: ['#8f9cc6', '#d0dcea'], hint: 0.22 },
  road: { pair: ['#d2ccf0', '#d2ccf0'], hint: 0.03 }
};
const AFTER = { day: { mul: [255, 255, 255], add: [0, 0, 0] }, dusk: { mul: [248, 224, 236], add: [10, 0, 6] }, night: { mul: [140, 135, 178], add: [14, 11, 34] } };
function veiled(name, light) {
  const c = hex(RAMPS[name]), y = (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 255;
  const f = name.startsWith('road.') ? VEIL.road : name.startsWith('water.') ? VEIL.water
    : /^(leaf\.(mid|lo|deep)|mint|teal)/.test(name) ? VEIL.green : VEIL.ground;
  const lo = hex(f.pair[0]), hi = hex(f.pair[1]), after = AFTER[light] || AFTER.day;
  return c.map((v, k) => Math.min(255, Math.round((((lo[k] + (hi[k] - lo[k]) * y) * (1 - f.hint) + v * f.hint) * after.mul[k]) / 255 + after.add[k])));
}

/** like buildLut, for the ground under the veil */
export function buildVeil(light = 'day', season = 'summer') {
  const se = SEASONS[season] || SEASONS.summer, out = [];
  for (let flags = 0; flags < 2; flags++) {
    const lut = new Uint32Array(256);
    table.forEach((e, i) => {
      const c = veiled(e.cat === 'tree' ? se.trees[e.name] || e.name : e.name, light);
      const k = flags & SHADOW_BIT ? 0.95 : 1;
      lut[i] = ((255 << 24) | (Math.round(c[2] * k) << 16) | (Math.round(c[1] * k) << 8) | Math.round(c[0] * k)) >>> 0;
    });
    out.push(lut);
  }
  return out;
}

export const tinted = (name, light) => {
  const t = TIMES[light] || TIMES.day;
  return rgbOf(name).map((v, k) => Math.min(255, Math.round((v * t.mul[k]) / 255 + t.add[k])));
};
