/* The city and what the person has done in it. */
let W = 0, H = 0;
const REVEAL = 48;

const AREAS = [
  { id: 'gastown', name: 'Gastown', poly: [[1025, 797], [1615, 1419], [1332, 1702], [818, 1188]], c: [1140, 1150] },
  { id: 'downtown', name: 'Downtown', c: [560, 820] },
  { id: 'coal', name: 'Coal Harbour', c: [920, 270] },
  { id: 'chinatown', name: 'Chinatown', c: [1100, 1780] },
  { id: 'yaletown', name: 'Yaletown', c: [180, 1450] },
  { id: 'falsecreek', name: 'False Creek', c: [520, 1950] },
  { id: 'strathcona', name: 'Strathcona', c: [1470, 2040] }
];
function areaIndex(x, y) {
  if (pointInPoly(x, y, AREAS[0].poly)) return 0;
  let best = 1, bd = 1e12;
  for (let i = 1; i < AREAS.length; i++) {
    const d = (x - AREAS[i].c[0]) ** 2 + (y - AREAS[i].c[1]) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
const areaAt = (x, y) => AREAS[areaIndex(x, y)];

let ROAD = null, ROAD_AREA = null, ROAD_TOTAL = null, WATER = null;
function readMask(img) {
  const c = makeCanvas(img.width, img.height), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  const m = new Uint8Array(c.width * c.height);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4] > 128 ? 1 : 0;
  return m;
}
function initWorld(roadImg, waterImg) {
  W = DATA.data.W; H = DATA.data.H;
  ROAD = readMask(roadImg);
  WATER = readMask(waterImg);
  ROAD_AREA = new Uint8Array(W * H);
  ROAD_TOTAL = new Array(AREAS.length).fill(0);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) if (ROAD[i]) {
    const a = areaIndex(x, y);
    ROAD_AREA[i] = a; ROAD_TOTAL[a]++;
  }
}

let exploredIds = 0;
class Explored {
  constructor() {
    this.id = ++exploredIds;
    this.m = new Uint8Array(W * H);
    this.walkedM = new Uint8Array((W >> 2) * (H >> 2));
    this.version = 1; this.freshTick = 0; this.fresh = [];
    this.count = new Array(AREAS.length).fill(0);
  }
  has(x, y) { x |= 0; y |= 0; return x >= 0 && y >= 0 && x < W && y < H && this.m[y * W + x] > 0; }
  disc(x, y, r, fresh) {
    const x0 = Math.max(Math.floor(x - r), 0), x1 = Math.min(Math.ceil(x + r), W - 1);
    const y0 = Math.max(Math.floor(y - r), 0), y1 = Math.min(Math.ceil(y + r), H - 1);
    const r2 = r * r, m = this.m;
    let added = 0;
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
      if ((xx - x) ** 2 + (yy - y) ** 2 > r2) continue;
      const i = yy * W + xx;
      if (m[i]) continue;
      m[i] = fresh ? 3 : 1;
      if (ROAD[i]) this.count[ROAD_AREA[i]]++;
      if (fresh) this.fresh.push(i);
      added++;
    }
    if (added) this.version++;
    return added;
  }
  erase(x, y, r) {
    const x0 = Math.max(Math.floor(x - r), 0), x1 = Math.min(Math.ceil(x + r), W - 1);
    const y0 = Math.max(Math.floor(y - r), 0), y1 = Math.min(Math.ceil(y + r), H - 1);
    let n = 0;
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
      const i = yy * W + xx;
      if (!this.m[i] || (xx - x) ** 2 + (yy - y) ** 2 > r * r) continue;
      this.m[i] = 0; n++;
      if (ROAD[i]) this.count[ROAD_AREA[i]]--;
    }
    if (n) this.version++;
    return n;
  }
  /** the radius breathes a little so the edge never looks like a compass */
  stamp(x, y, fresh, r = REVEAL) { return this.disc(x, y, r - 5 + (h32(Math.round(x), Math.round(y), 3) % 9), fresh); }
  line(pts) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      const L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L / 12));
      for (let k = 0; k <= n; k++) {
        const x = ax + (bx - ax) * k / n, y = ay + (by - ay) * k / n;
        this.stamp(x, y, false);
        this.markWalked(x, y);
      }
    }
    if (pts.length === 1) this.stamp(pts[0][0], pts[0][1], false);
  }
  markWalked(x, y) {
    const w = W >> 2, cx = x >> 2, cy = y >> 2;
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
      const a = cx + i, b = cy + j;
      if (a >= 0 && b >= 0 && a < w && b < (H >> 2)) this.walkedM[b * w + a] = 1;
    }
  }
  walkedAt(x, y) { return this.walkedM[(y >> 2) * (W >> 2) + (x >> 2)] === 1; }
  tickFresh() {
    if (!this.fresh.length) return false;
    const next = [];
    for (const i of this.fresh) { if (this.m[i] > 1) this.m[i]--; if (this.m[i] > 1) next.push(i); }
    this.fresh = next; this.freshTick++;
    return true;
  }
  pct(a) { return ROAD_TOTAL[a] ? Math.min(1, this.count[a] / ROAD_TOTAL[a]) : 0; }
  total() { let c = 0, t_ = 0; for (let i = 0; i < AREAS.length; i++) { c += this.count[i]; t_ += ROAD_TOTAL[i]; } return c / t_; }
}

/* ---------- true local stories (from the design's story list, each with its published source) ---------- */
const STORIES = [
  { id: 'clock', x: 1110, y: 1011, title: 'The clock keeper', text: 'That "antique" steam clock? It was built in 1977 to cover a steam vent in the sidewalk.',
    source: 'CBC News', url: 'https://www.cbc.ca/news/canada/british-columbia/gastown-steam-clock-creator-dies-1.7393215' },
  { id: 'fire', x: 1278, y: 1335, title: 'The old timer', text: '13 June 1886. A land-clearing fire got loose and took the whole town, two months after it became a city.',
    source: 'The Canadian Encyclopedia', url: 'https://thecanadianencyclopedia.ca/en/article/gastown' },
  { id: 'samkee', x: 1011, y: 1532, title: 'The shopkeeper', text: 'The city took 24 of Chang Toy\'s 30 feet for a wider street. So he built on the six that were left.',
    source: 'CBC News', url: 'https://newsinteractives.cbc.ca/longform/sam-kee-building-legacy-chow-family' },
  { id: 'houdini', x: 895, y: 1297, title: 'The newsboy', text: 'Houdini hung upside down right out here in 1923, in a straitjacket. Free in 3 minutes 39 seconds!',
    source: 'Vancouver Sun', url: 'https://vancouversun.com/news/day-history-1923-harry-houdini-defies-death-outside-the-vancouver-sun' }
];
const storyById = id => STORIES.find(s => s.id === id);

const QUEST_FLAG = [1197, 1092];
const HERO_START = [1135, 1065];
const SAMPLE_HOME = [311, 600];

function cafes() { return DATA.data.cafes.map(c => ({ id: c.name, name: c.name, x: c.x, y: c.y })); }

function streetAt(x, y, max = 70) {
  let best = null, bd = max;
  for (const [nx, ny, name] of DATA.data.names) {
    const d = Math.hypot(nx - x, ny - y);
    if (d < bd) { bd = d; best = name; }
  }
  return best;
}
const placeName = (x, y) => streetAt(x, y, 120) || areaAt(x, y).name;

/** compass direction on the real ground (the map is turned 45 degrees) */
function directionKey(fx, fy, tx, ty) {
  const dx = tx - fx, dy = ty - fy, c = Math.SQRT1_2;
  const east = dx * c + dy * c, south = -dx * c + dy * c;
  const a = Math.round(Math.atan2(-south, east) / (Math.PI / 4));
  return ['e', 'ne', 'n', 'nw', 'w', 'sw', 's', 'se'][(a + 8) % 8];
}

/* ---------- saved state ---------- */
const DAY = 86400000;
function freshState() {
  return {
    v: 2, onboarded: false, lang: null, units: 'auto', style: 'C', levels: false, time: 'day', calm: false,
    sfx: true, ambience: 'walking', haptics: true, tapToFinish: false, lefty: false, paused: false,
    name: '', look: Object.assign({}, HERO_DEFAULT, { acc: [] }), pet: { sp: 'dog', coat: 'ginger', name: '' },
    location: null, owned: [], satchelOpened: false, backTips: 0, fogTipShown: false, tipShown: false,
    hero: HERO_START.slice(), ops: [], walks: [], stories: {}, cafes: {}, fires: [], pins: [],
    quest: { type: 'newStreets', goal: 2000, done: 0, swapped: false, completed: false }, newTotal: 0, walkCount: 0,
    pathD: 0, questStamps: 0, recent: [], hiddenOps: [], auto: false, battery: false,
    storyAlerts: false, questRemind: false, recapNote: false, recordingNote: false, icloud: false, lastBackup: 0
  };
}
function sampleProgress(s) {
  const r = DATA.data.route;
  const home = r.slice(65, 77).concat(r.slice(0, 19), [HERO_START]);
  const walksOps = [
    home,
    [[1111, 1019], [1062, 1047], [1030, 1064], [1031, 960], [1028, 880], [1036, 892], [1079, 966], [1111, 1019]],
    [[1030, 1064], [955, 1188], [1029, 1321], [1106, 1457]],
    [[1340, 900], [1390, 960], [1425, 1040], [1450, 1110]]
  ];
  s.ops = walksOps.map(p => ({ t: 'walk', p: p.map(q => q.slice()) }));
  const t0 = Date.now();
  s.walks = [
    { id: 3, date: t0 - 3 * DAY, dist: 1200, newD: 420, min: 15, found: ['clock'], path: walksOps[1] },
    { id: 2, date: t0 - 7 * DAY, dist: 1900, newD: 1100, min: 23, found: [], path: walksOps[2] },
    { id: 1, date: t0 - 9 * DAY, dist: 1500, newD: 1100, min: 19, found: [], path: home }
  ];
  s.walkCount = 3;
  s.stories = { clock: { found: t0 - 3 * DAY, visited: true, read: true } };
  for (const id of ['Trees Organic Coffee', 'Timbertrain Coffee Roasters', 'Revolver']) s.cafes[id] = { seen: true, stamped: id === 'Revolver' ? null : t0 - 3 * DAY };
  s.fires = [
    { id: 'home', x: SAMPLE_HOME[0], y: SAMPLE_HOME[1], name: null, home: true, visits: 41, private: true },
    { id: 'f2', x: 1052, y: 915, name: null, place: 'Water St', visits: 4, private: false }
  ];
  s.pins = [
    { id: 'p1', x: 1041, y: 1018, type: 'cafe', name: 'Timbertrain', note: '', private: false, date: t0 - 9 * DAY },
    { id: 'p2', x: 985, y: 1100, type: 'memory', name: 'Where we met', note: 'First coffee after the rain', private: false, date: t0 - 20 * DAY }
  ];
  s.quest = { type: 'newStreets', goal: 2000, done: 1100, swapped: false, completed: false };
  s.newTotal = 2620;
  s.location = 'granted';
  s.onboarded = true;
  return s;
}

let ST = null;                       // the saved state
let EXPLORED = null;                 // the cleared mask built from it
function rebuildExplored() {
  EXPLORED = new Explored();
  for (const op of ST.ops) {
    if (op.t === 'walk') EXPLORED.line(op.p);
    else if (op.t === 'dot') EXPLORED.stamp(op.x, op.y, false, op.r);
    else if (op.t === 'erase') EXPLORED.erase(op.x, op.y, op.r);
  }
}
let saveTimer = 0;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => Store.save(ST), 200);
}

const heroName = () => ST.name.trim() || t('creator.name.default');
const petName = () => ST.pet.name.trim() || t('pet.name.default');
const fireName = f => f.name || (f.home ? t('pin.type.home') : t('campfire.defaultName', { place: f.place || placeName(f.x, f.y) }));
const storyState = id => ST.stories[id] || {};
const storyFound = id => !!(ST.stories[id] && ST.stories[id].found);
const FREE_M = 10000;
const freeLeft = () => Math.max(0, FREE_M - ST.newTotal);
function levelFor(m) {
  const steps = [0, 500, 1500, 3000, 5000];
  if (m < 5000) { let i = 0; while (i + 1 < steps.length && m >= steps[i + 1]) i++; return { level: i + 1, from: steps[i], next: steps[i + 1] }; }
  const k = Math.floor((m - 5000) / 3000);
  return { level: 5 + k, from: 5000 + k * 3000, next: 8000 + k * 3000 };
}
