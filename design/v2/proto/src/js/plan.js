/* A plan view of the city for the area atlas and the walk maps, drawn fresh from the street and water masks:
   shrunk pixel art reads as noise, so this has its own simple style. What has been walked: grey streets, warm
   blocks with a few roofs, parks and water, inside a pale line. The rest: flat lavender cloud that lets the street
   grid show faintly, with a few pixel puffs. */
const PLAN_HUES = [['sand.hi', 'sand.lo'], ['sand.mid', 'sand.deep'], ['sand.hi', 'sand.lo'], ['sand.mid', 'sand.deep'],
  ['teal.mid', 'teal.lo'], ['orange.mid', 'orange.lo'], ['violet.mid', 'violet.lo'], ['blue.hi', 'blue.mid']];
const PUFFS = [
  ['....lll.....', '..lllllll...', '.llllllllll.', 'llllllllllll', 'ssssssssssss', '.ssss..ssss.'],
  ['...lll..', '.llllll.', 'llllllll', 'ssssssss', '.sss.ss.']
];
let dayRGB = null;                     // the day picture's pixels, read once, to tell parks from roofs

function planArt(x0, y0, cell, cols, rows, explored, night) {
  if (!dayRGB) {
    const c = makeCanvas(W, H), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(IMG.day, 0, 0);
    dayRGB = g.getImageData(0, 0, W, H).data;
  }
  const n = cols * rows, kind = new Uint8Array(n), seen = new Uint8Array(n);    // 0 block 1 street 2 water 3 park 4 beyond
  const S = clamp(Math.round(cell / 2), 1, 4);
  for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++, k++) {
    let wa = 0, ro = 0, gr = 0, ex = 0, cnt = 0, edge = 0;
    for (let b = 0; b < S; b++) for (let a = 0; a < S; a++) {
      const wx = Math.floor(x0 + (i + (a + .5) / S) * cell), wy = Math.floor(y0 + (j + (b + .5) / S) * cell);
      if (wx < 0 || wy < 0 || wx >= W || wy >= H) {       // past the edge of the map only the water carries on
        edge += WATER[clamp(wy, 0, H - 1) * W + clamp(wx, 0, W - 1)];
        continue;
      }
      const p = wy * W + wx, q = p * 4;
      cnt++; wa += WATER[p]; ro += ROAD[p]; if (explored.m[p]) ex++;
      if (dayRGB[q + 1] > dayRGB[q] + 18 && dayRGB[q + 1] > dayRGB[q + 2] + 6) gr++;
    }
    kind[k] = cnt * 2 < S * S ? (edge * 2 > S * S - cnt ? 2 : 4) : wa * 2 > cnt ? 2 : ro >= cnt * .3 ? 1 : gr * 2 > cnt ? 3 : 0;
    seen[k] = cnt && ex * 2 >= cnt ? 1 : 0;
  }
  // every block of buildings gets one roof colour, as on the walking map
  const hue = new Int8Array(n).fill(-1), queue = new Int32Array(n);
  for (let s = 0; s < n; s++) {
    if (kind[s] || hue[s] >= 0) continue;
    let head = 0, tail = 0;
    queue[tail++] = s; hue[s] = 0;
    while (head < tail) {
      const k = queue[head++], i = k % cols;
      for (const q of [i ? k - 1 : -1, i < cols - 1 ? k + 1 : -1, k - cols, k + cols]) if (q >= 0 && q < n && !kind[q] && hue[q] < 0) { hue[q] = 0; queue[tail++] = q; }
    }
    const c = tail > 90 ? h32(s % cols, s / cols | 0, 17) % 2 : h32(s % cols, s / cols | 0, 17) % PLAN_HUES.length;
    for (let t = 0; t < tail; t++) hue[queue[t]] = c;        // a very big patch stays plain ground
  }
  const c = makeCanvas(cols, rows), g = c.getContext('2d'), img = g.createImageData(cols, rows), d = img.data;
  const mixed = new Map();
  const colour = (name, lit) => {
    const key = name + lit;
    let v = mixed.get(key);
    if (v) return v;
    v = rgbOf(name);
    if (lit && night) v = tintRGB(v, 'night', .3);
    mixed.set(key, v);
    return v;
  };
  // under cloud there are only four flat tones, so the picture never turns into a patchwork
  const under = night ? { street: 'stone.mid', water: 'ink.0', park: 'ink.1', ground: 'ink.1' } : { street: 'mist.lo', water: 'glass.mid', park: 'mist.mid', ground: 'mist.mid' };
  const rim = night ? rgbOf('gold.hi') : rgbOf('paper.white');
  for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++, k++) {
    const t = kind[k];
    let name;
    if (!seen[k]) name = t === 1 ? under.street : t === 2 ? under.water : t === 3 ? under.park : under.ground;
    else if (t === 1) name = 'stone.mid';
    else if (t === 2) name = h32(i >> 2, j, 5) % 29 === 0 ? 'water.shine' : 'water.hi';
    else if (t === 3) name = h32(i, j, 7) % 6 === 0 ? 'leaf.lo' : 'leaf.mid';
    else name = PLAN_HUES[hue[k]][j < rows - 1 && kind[k + cols] === 0 ? 0 : 1];
    let v = colour(name, seen[k]);
    if (!seen[k] && ((i && seen[k - 1]) || (i < cols - 1 && seen[k + 1]) || (j && seen[k - cols]) || (j < rows - 1 && seen[k + cols]))) v = rim;
    const p = k * 4;
    d[p] = v[0]; d[p + 1] = v[1]; d[p + 2] = v[2]; d[p + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // cloud puffs, only well away from anything walked
  const art = PUFFS.map(rowsOf => rowsArt(rowsOf, night ? { l: 'stone.mid', s: 'ink.1' } : { l: 'mist.hi', s: 'mist.mid' }));
  for (let cy = 0; cy * 15 < rows; cy++) for (let cx = 0; cx * 24 < cols; cx++) {
    if (rnd(cx, cy, 31) > .5) continue;
    const a = art[h32(cx, cy, 33) % art.length];
    const x = cx * 24 + (h32(cx, cy, 34) % 12) + (cy & 1 ? 12 : 0), y = cy * 15 + (h32(cx, cy, 35) % 7);
    let clear = true;
    for (let v = -3; clear && v < a.height + 3; v++) for (let u = -3; u < a.width + 3; u++) {
      const i = x + u, j = y + v;
      if (i >= 0 && j >= 0 && i < cols && j < rows && seen[j * cols + i]) { clear = false; break; }
    }
    if (clear) g.drawImage(a, x, y);
  }
  return c;
}
