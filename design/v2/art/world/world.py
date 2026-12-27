"""Top-down pixel world from real map data: 1 pixel = 1 metre, turned so downtown streets run straight.
Grew out of /home/user/Fogowar/design/rpg_world.py. Only palette.json colours are used (day and winter).

    python3 world.py render summer      -> cache/summer_{img,em,night}.png + cache/summer_meta.json
    python3 world.py render winter      -> cache/winter_*
    python3 export.py                   -> day/dusk/night/winter PNGs, water frames, live.json, data.json
"""
import json, math, random, collections, os, sys, zlib, time
HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.dirname(HERE)
SCRATCH = '/tmp/claude-0/s/984647716677/scratchpad'
sys.path[:0] = [ART, HERE]
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageChops
import pix, props
from geo import *                      # projection, OSM ways, buildings (geo.py)

SEASON = sys.argv[2] if len(sys.argv) > 2 else 'summer'
WINTER = SEASON == 'winter'
P = pix.palette()
GM = P.data['seasons'][SEASON]['ground']
SHEET = props.sheet
T0 = time.time()
random.seed(11)


def C(n):
    """palette colour, never season-swapped (roofs, roads, water, props)"""
    return P.rgb(n)


def G(n):
    """palette colour for ground surfaces: seasons swap sand.* and leaf.*"""
    return P.rgb(GM.get(n, n))


def log(*a):
    print(f'[{time.time() - T0:5.1f}s]', *a, flush=True)


# ---------------------------------------------------------------- mask helpers
def mimg():
    return Image.new('L', (W, H), 0)


def arr(m):
    return np.array(m) > 0


def polys(list_of_pts):
    m = mimg(); d = ImageDraw.Draw(m)
    for q in list_of_pts:
        if len(q) > 2:
            d.polygon(q, fill=255)
    return arr(m)


def stroke(d, pts, width, fill=255):
    d.line(pts, fill=fill, width=width, joint='curve')
    r = width // 2
    if width > 3:
        for x, y in pts:
            d.ellipse((x - r, y - r, x - r + width - 1, y - r + width - 1), fill=fill)


def strokes(lines, width):
    m = mimg(); d = ImageDraw.Draw(m)
    for q in lines:
        stroke(d, q, width)
    return arr(m)


def grow(m, n):
    """dilate a bool mask by n px (octagonal)"""
    out = m.copy()
    for k in range(n):
        o = out.copy()
        o[1:] |= out[:-1]; o[:-1] |= out[1:]; o[:, 1:] |= out[:, :-1]; o[:, :-1] |= out[:, 1:]
        if k % 2:
            o[1:, 1:] |= out[:-1, :-1]; o[:-1, :-1] |= out[1:, 1:]; o[1:, :-1] |= out[:-1, 1:]; o[:-1, 1:] |= out[1:, :-1]
        out = o
    return out


def erode(m, n):
    return ~grow(~m, n)


def shift_mask(m, dx, dy):
    out = np.zeros_like(m)
    h, w = m.shape
    out[max(dy, 0):h + min(dy, 0), max(dx, 0):w + min(dx, 0)] = m[max(-dy, 0):h + min(-dy, 0), max(-dx, 0):w + min(-dx, 0)]
    return out


rng = np.random.default_rng(5)


def speckle(img, mask, colour, frac, shape=((0, 0), (1, 0))):
    ys, xs = np.nonzero(mask)
    if not len(ys):
        return
    n = int(len(ys) * frac / len(shape))
    i = rng.integers(0, len(ys), n)
    for dx, dy in shape:
        y = np.clip(ys[i] + dy, 0, mask.shape[0] - 1); x = np.clip(xs[i] + dx, 0, mask.shape[1] - 1)
        keep = mask[y, x]
        img[y[keep], x[keep]] = colour


def _disc(r):
    return [(dx, dy) for dy in range(-r, r + 1) for dx in range(-r, r + 1) if dx * dx + dy * dy <= r * r + r * .5]


def rounded(m, r):
    """morphological opening with a disc: slivers thinner than 2r vanish and sharp corners round off"""
    core = m.copy()
    for dx, dy in _disc(r):
        core &= shift_mask(m, dx, dy)
    out = core.copy()
    for dx, dy in _disc(r):
        out |= shift_mask(core, dx, dy)
    return out & m


def clumps(mask, every, rx=(2, 6), seed=1, squash=.55):
    """bool mask of loose flat blobs (snow drifts, tufts): about one clump per `every` px of mask"""
    r = random.Random(seed)
    ys, xs = np.nonzero(mask)
    im_ = mimg(); d_ = ImageDraw.Draw(im_)
    if len(ys):
        for _ in range(len(ys) // every):
            i = r.randrange(len(ys)); x, y = int(xs[i]), int(ys[i])
            a = r.uniform(*rx); b = max(a * squash, 1)
            d_.ellipse((x - a, y - b, x + a, y + b), fill=255)
            d_.ellipse((x + a * .3, y - b * .3, x + a * 1.6, y + b), fill=255)
    return arr(im_) & mask


# ---------------------------------------------------------------- geography
log('turn', TH)
ways = [e for e in ELS if e['type'] == 'way' and e.get('tags', {}).get('highway')]


def pts(e):
    return [P_(p['lon'], p['lat']) for p in e['geometry']]


def tagged(fn):
    return [pts(e) for e in ELS if e['type'] == 'way' and len(e['geometry']) > 2 and fn(e.get('tags', {}))]


water = water_mask(polys(tagged(lambda t: t.get('natural') == 'water')))
# land that the coarse coastline mask loses: the cruise terminal pier and the science museum's plaza
pier_b = [b for b in BUILDINGS if inside(b.centre, PIER_AREA)]
sci_b = [b for b in BUILDINGS if math.dist(b.centre, SCIENCE_XY) < 75]
pier_deck = grow(polys([b.q for b in pier_b]), 7)
sci_deck = grow(polys([b.q for b in sci_b]), 10)
natural_water = water.copy()
water &= ~(pier_deck | sci_deck)

parkm = polys(tagged(lambda t: t.get('leisure') in ('park', 'garden', 'dog_park') or t.get('landuse') in ('grass', 'forest'))) & ~water
woodm = polys(tagged(lambda t: t.get('natural') == 'wood' or t.get('landuse') == 'forest')) & ~water
beachm = polys(tagged(lambda t: t.get('natural') == 'beach')) & ~water
pitches = [(e['tags'].get('sport', ''), pts(e)) for e in ELS if e['type'] == 'way' and e.get('tags', {}).get('leisure') == 'pitch' and len(e['geometry']) > 3]
pitches = [(s, q) for s, q in pitches if any(0 < x < W and 0 < y < H for x, y in q)]
pitchm = polys([q for _, q in pitches]) & ~water

drive = [(e, pts(e), WID(e['tags']['highway'])) for e in ways if WID(e['tags']['highway'])]
drive = [d for d in drive if any(-60 < x < W + 60 and -60 < y < H + 60 for x, y in d[1])]
walkways = [pts(e) for e in ways if e['tags']['highway'] in ('footway', 'path', 'cycleway', 'pedestrian')]
side = np.zeros((H, W), bool); kerb = side.copy(); asphalt = side.copy()
for extra, m in ((8, side), (2, kerb), (0, asphalt)):
    im_ = mimg(); d_ = ImageDraw.Draw(im_)
    for e, q, w in drive:
        stroke(d_, q, w + extra)
    m |= arr(im_)
pathm = strokes(walkways, 4) & ~water
parkm = rounded(parkm & ~grow(side, 1), 6)
woodm = rounded(woodm & ~grow(side, 1), 5)
rail_lines = [(r['cls'], [P_(lo, la) for lo, la in r['pts']]) for r in RAIL]
rail_lines = [(c, q) for c, q in rail_lines if any(0 <= x < W and 0 <= y < H for x, y in q)]
railm = strokes([q for c, q in rail_lines if c == 'rail'], 7) & ~water

# silhouettes of every building (footprint plus its wall height): nothing else may sit there
sil = mimg(); ds = ImageDraw.Draw(sil)
foot = mimg(); df = ImageDraw.Draw(foot)
for b in BUILDINGS:
    for k in list(range(0, b.z, 3)) + [b.z]:
        ds.polygon([(x, y - k) for x, y in b.q], fill=255)
    df.polygon(b.q, fill=255)
silm, footm = arr(sil), arr(foot)
log('masks', len(BUILDINGS), 'buildings')

# ---------------------------------------------------------------- ground
img = np.empty((H, W, 3), np.uint8)
img[:] = G('sand.mid')
allm = np.ones((H, W), bool)
near_shore = grow(water, 13) | beachm
gy_, gx_ = np.mgrid[0:H, 0:W]
if WINTER:                                                  # soft clumped drifts, no flecks
    img[clumps(allm, 420, (3, 9), 3)] = G('sand.hi')
    img[clumps(allm & ~near_shore, 1500, (2, 5), 4)] = G('sand.lo')
else:
    speckle(img, near_shore, G('sand.lo'), .04)
    speckle(img, near_shore, G('sand.hi'), .03, ((0, 0), (0, 1)))
    # faint paving joints: big staggered slabs, so bare city ground does not read as beach
    joint = ~near_shore & (((gy_ % 13 == 4) & ((gx_ // 7 + gy_ // 13 * 3) % 4 != 0))
                           | (((gx_ + (gy_ + 8) // 13 * 11) % 23 == 0) & ((gy_ + 8) % 13 < 9)))
    img[joint] = G('sand.lo')


def paint(mask, colour):
    img[mask] = colour


def draw_on(fn):
    """PIL drawing straight onto the ground array"""
    global img
    im = Image.fromarray(img); fn(ImageDraw.Draw(im)); img = np.array(im)


# parks: lawn, clover speckle, darker rim, stray daisies
paint(parkm, G('leaf.mid'))
if WINTER:
    paint(clumps(parkm, 300, (3, 8), 7), G('leaf.lo'))
else:
    speckle(img, parkm, G('leaf.lo'), .022, ((0, 1), (1, 0), (2, 1)))
    speckle(img, parkm, G('leaf.hi'), .014, ((0, 0), (0, 1)))
    speckle(img, parkm, C('gold.hi'), .0012, ((0, 0),))
    speckle(img, parkm, C('rose.pale'), .0006, ((0, 0),))
paint(parkm & ~erode(parkm, 1), G('leaf.lo'))
# woods: deeper floor
paint(woodm, G('leaf.lo'))
if WINTER:
    paint(clumps(woodm, 90, (2, 5), 8), G('leaf.deep'))
else:
    speckle(img, woodm, G('leaf.deep'), .045, ((0, 0), (1, 0), (1, 1)))
    speckle(img, woodm, G('leaf.mid'), .035)
# beaches
paint(beachm, G('sand.hi'))
if not WINTER:
    speckle(img, beachm, G('sand.lo'), .05, ((0, 0),))
    speckle(img, beachm, G('sand.trim'), .015, ((0, 0),))

# free land: where courtyards and car parks may go
busy = grow(silm, 3) | side | water | pathm | parkm | woodm | beachm | pitchm | grow(railm, 3) | pier_deck | sci_deck
busy[:8] = busy[-8:] = True; busy[:, :8] = busy[:, -8:] = True
for (x, y) in (SCIENCE_XY, STEAM_XY, PAVILION_XY, SUNTOWER_XY):
    busy[max(y - 60, 0):y + 20, max(x - 30, 0):x + 30] = True


def free_rects(w, h, step, n, seed, margin=3):
    r = random.Random(seed)
    integral = np.zeros((H + 1, W + 1), np.int32)
    integral[1:, 1:] = busy.astype(np.int32).cumsum(0).cumsum(1)
    out = []
    cells = [(x, y) for y in range(12, H - h - 12, step) for x in range(12, W - w - 12, step)]
    r.shuffle(cells)
    for x, y in cells:
        if len(out) >= n:
            break
        a, b, c, d = x - margin, y - margin, x + w + margin, y + h + margin
        if integral[d, c] - integral[b, c] - integral[d, a] + integral[b, a] == 0 and not busy[y:y + h, x:x + w].any():
            out.append((x, y, w, h))
            busy[y - margin:y + h + margin, x - margin:x + w + margin] = True
            integral[1:, 1:] = busy.astype(np.int32).cumsum(0).cumsum(1)
    return out


lots = free_rects(52, 30, 9, 8, 1) + free_rects(34, 30, 7, 7, 2)
shore = grow(water, 16)


def in_block(x, y, w, h):
    sides = [silm[y:y + h, max(x - 16, 0):x].any(), silm[y:y + h, x + w:x + w + 16].any(),
             silm[max(y - 16, 0):y, x:x + w].any(), silm[y + h:y + h + 16, x:x + w].any()]
    return sum(sides) >= 2 and not shore[y:y + h, x:x + w].any()


yards = [r for r in free_rects(30, 22, 5, 300, 3) if in_block(*r)][:60] + \
        [r for r in free_rects(18, 16, 4, 400, 4, 2) if in_block(*r)][:70]
parked, yard_items = [], []
for n_, (x, y, w, h) in enumerate(lots):
    def lot(d, x=x, y=y, w=w, h=h):
        d.polygon([(x + 1, y), (x + w - 2, y), (x + w - 1, y + 1), (x + w - 1, y + h - 2), (x + w - 2, y + h - 1),
                   (x + 1, y + h - 1), (x, y + h - 2), (x, y + 1)], fill=C('stone.hi'))
        for sx in range(x + 2, x + w - 1, 11):
            d.line((sx, y + 1, sx, y + 9), fill=C('mist.mid'))
            d.line((sx, y + h - 10, sx, y + h - 2), fill=C('mist.mid'))
    draw_on(lot)
    if WINTER:
        m = np.zeros((H, W), bool); m[y:y + h, x:x + w] = True
        paint_m = clumps(m, 160, (2, 5), 20 + n_)
        img[paint_m] = C('paper.white')
    share = (.2, .75, .45, .9, .1, .6)[n_ % 6]
    for row, key in ((0, 's'), (1, 'n')):
        for sx in range(x + 2, x + w - 10, 11):
            if random.random() < share:
                parked.append((sx + 6, y + 8 if row == 0 else y + h - 8, f'car.{random.choice(list(props.CARS))}.{key}'))
for i, (x, y, w, h) in enumerate(yards):
    kind = random.choice(['garden', 'garden', 'paved', 'paved', 'court'])
    def yard(d, x=x, y=y, w=w, h=h, kind=kind):
        if kind == 'garden':
            d.rectangle((x, y, x + w - 1, y + h - 1), fill=G('leaf.mid'), outline=G('leaf.deep'))
            d.line((x + w // 2, y + 1, x + w // 2, y + h - 2), fill=G('sand.hi'), width=3)
        elif kind == 'paved':
            d.rectangle((x, y, x + w - 1, y + h - 1), fill=G('sand.hi'), outline=G('sand.lo'))
            for sx in range(x + 4, x + w - 1, 5):
                d.line((sx, y + 1, sx, y + h - 2), fill=G('sand.lo'))
            for sy in range(y + 4, y + h - 1, 5):
                d.line((x + 1, sy, x + w - 2, sy), fill=G('sand.lo'))
        else:
            d.rectangle((x, y, x + w - 1, y + h - 1), fill=G('sand.lo'))
            for k in range(1, h - 2, 4):
                for sx in range(x + 1 + (k // 4 % 2) * 3, x + w - 3, 6):
                    d.line((sx, y + k, sx + 2, y + k), fill=G('sand.deep'))
    draw_on(yard)
    cx, cy = x + w // 2, y + h // 2
    if kind == 'garden':
        yard_items.append((x + 6, y + h - 2, random.choice(['tree.maple.s', 'tree.cherry.s', 'bush.flower', 'bush.leaf', 'tree.jmaple.s'])))
        yard_items.append((x + w - 6, y + h - 2, random.choice(['bush.leaf', 'bush.flower', 'tree.fir.s', 'tree.maple.s'])))
        if w > 20:
            yard_items.append((x + w - 8, y + 7, f'flowers.{random.choice(["rose", "gold", "violet", "tulip", "white"])}'))
    elif w > 20:
        yard_items.append((cx - 6, cy + 5, f'umbrella.{random.choice(["rose", "teal", "gold", "violet"])}'))
        yard_items.append((cx + 7, cy + 7, random.choice(['bench', 'picnic', f'umbrella.{random.choice(["rose", "teal", "gold"])}'])))
    else:
        yard_items.append((cx, cy + 4, random.choice(['bench', 'bush.leaf', 'picnic', 'bush.flower'])))
log('lots', len(lots), 'yards', len(yards), 'parked', len(parked))


# sports pitches, drawn to their real outlines
def obb(q):
    best = None
    a = np.array(q, float)
    for deg in range(0, 90, 3):
        t = math.radians(deg); R = np.array([[math.cos(t), -math.sin(t)], [math.sin(t), math.cos(t)]])
        r = a @ R
        ext = r.max(0) - r.min(0)
        if best is None or ext.prod() < best[0]:
            best = (ext.prod(), R, r.min(0), r.max(0))
    _, R, lo, hi = best
    mid = (lo + hi) / 2; half = (hi - lo) / 2
    u, v = R[:, 0], R[:, 1]
    if half[1] > half[0]:
        u, v, half = v, u, half[::-1]
        mid_w = R @ ((lo + hi) / 2)
    else:
        mid_w = R @ mid
    return mid_w, u, v, half[0], half[1]


COURT = {'tennis': ('teal.lo', 'teal.mid'), 'basketball': ('earth.5', 'orange.mid'), 'beachvolleyball': ('sand.trim', 'sand.hi'),
         'pickleball': ('blue.mid', 'blue.hi'), 'soccer': ('leaf.lo', 'leaf.mid'), 'baseball': ('earth.4', 'leaf.mid'),
         'skateboard': ('stone.hi', 'mist.lo'), 'street_hockey': ('stone.mid', 'stone.hi')}
PRIORITY = {'soccer': 0, 'tennis': 1, 'basketball': 2, 'beachvolleyball': 3, 'pickleball': 4}
taken = np.zeros((H, W), bool)
chosen = []
for sport, q in sorted(pitches, key=lambda p: (PRIORITY.get(p[0].split(';')[0], 6), -obb(p[1])[3] * obb(p[1])[4])):
    m = polys([q])
    if m.sum() and (m & taken).sum() < .2 * m.sum():
        taken |= m
        chosen.append((sport, q))
pitches = chosen
pitchm = taken & ~water
for sport, q in pitches:
    edge, fill = COURT.get(sport.split(';')[0], ('leaf.lo', 'leaf.mid'))
    mid, u, v, hu, hv = obb(q)
    if hu * hv < 220 and not sport.startswith(('soccer', 'beach')):     # tiny court: quiet paving
        edge, fill = 'sand.deep', 'sand.lo'
        sport = 'plain'

    at = lambda a, b: tuple(np.round(mid + u * a + v * b).astype(int).tolist())
    g = G if edge.startswith(('leaf', 'sand')) else C
    def court(d, q=q):
        d.polygon(q, fill=g(fill), outline=g(edge))
        if hv < 4 or sport == 'plain':
            return
        line = C('paper.white') if not WINTER else C('glass.mid')
        if sport.startswith(('soccer',)) or not sport:
            for k in range(-int(hu) + 2, int(hu) - 2, 10):
                d.polygon([at(k, -hv + 2), at(k + 4, -hv + 2), at(k + 4, hv - 2), at(k, hv - 2)], fill=g('leaf.lo'))
        d.line([at(-hu + 3, -hv + 3), at(hu - 3, -hv + 3), at(hu - 3, hv - 3), at(-hu + 3, hv - 3), at(-hu + 3, -hv + 3)], fill=line)
        if sport.startswith('beachvolleyball'):
            d.line([at(0, -hv + 1), at(0, hv - 1)], fill=C('ink.1'))
            for e_ in (at(0, -hv + 1), at(0, hv - 1)):
                d.rectangle((e_[0] - 1, e_[1] - 3, e_[0], e_[1]), fill=C('earth.6'))
        else:
            d.line([at(0, -hv + 3), at(0, hv - 3)], fill=line)
        if sport.startswith(('soccer', 'basketball', 'street')):
            r = max(2, min(int(hv / 3), 7)); x_, y_ = at(0, 0)
            d.ellipse((x_ - r, y_ - r, x_ + r, y_ + r), outline=line)
        if sport.startswith('baseball'):
            d.polygon([at(0, 0), at(8, 8), at(0, 16), at(-8, 8)], outline=line, fill=C('earth.3'))
    draw_on(court)
    speckle(img, polys([q]) & ~water, g(edge), .012, ((0, 0),))

# paths: seawall and park walks, pale with a soft edge
pe = grow(pathm, 1) & ~pathm & ~water
paint(pe, G('sand.lo'))
paint(pathm, G('sand.hi'))
speckle(img, pathm, G('sand.mid'), .05, ((0, 0),))
# railway: ballast, sleepers, two rails


def rails(d):
    tie, rail = (C('sand.deep'), C('stone.hi')) if not WINTER else (C('glass.mid'), C('stone.hi'))
    for (ax, ay), (bx, by) in zip(q, q[1:]):
        L = math.hypot(bx - ax, by - ay)
        if L < 1:
            continue
        ux, uy = (bx - ax) / L, (by - ay) / L
        for k in range(2, int(L), 4):
            x, y = ax + ux * k, ay + uy * k
            d.line((x - uy * 2.5, y + ux * 2.5, x + uy * 2.5, y - ux * 2.5), fill=tie)
    for (ax, ay), (bx, by) in zip(q, q[1:]):
        L = math.hypot(bx - ax, by - ay)
        if L < 1:
            continue
        ux, uy = (bx - ax) / L, (by - ay) / L
        d.line((ax, ay, bx, by), fill=rail)


ballast = grow(railm, 2) & ~water
paint(ballast, G('sand.lo'))
for c, q in rail_lines:
    if c == 'rail':
        draw_on(rails)

log('ground')

# ---------------------------------------------------------------- water
# distance (in px, capped) of every water pixel from land, for hard-edged depth bands
dist = np.zeros((H, W), np.int16)
cur = ~water
for k in range(1, 61):
    nxt = grow(cur, 1) if k % 2 else grow(cur, 1)
    dist[nxt & ~cur] = k
    cur = nxt
dist[water & (dist == 0)] = 90
yy, xx = np.mgrid[0:H, 0:W]
wob = np.sin(xx / 17.0 + np.sin(yy / 23.0) * 2) * 4 + np.sin(yy / 11.0 + xx / 41.0) * 3
paint(water, C('water.mid'))
paint(water & (dist + wob > 46), C('water.deep'))
paint(water & (dist <= 11 + wob / 3), C('water.hi'))
open_w = water & (dist > 12)
DASH = ((0, 0), (1, 0))
speckle(img, open_w & (dist + wob <= 46), C('water.hi'), .008, DASH)
speckle(img, open_w, C('water.deep'), .006, DASH)
speckle(img, open_w & (dist + wob > 46), C('water.mid'), .007, DASH)
speckle(img, open_w, C('water.shine'), .0014, DASH)
paint(water & (dist <= 5), C('water.shine'))
paint(water & (dist <= 2), C('water.foam'))
speckle(img, water & (dist > 5) & (dist <= 9), C('water.shine'), .07, DASH)
# sea wall on shores that face the viewer (land above, water below); beaches stay soft
land_near_beach = grow(beachm, 6)
wall = np.zeros((H, W), bool)
for k in range(1, 5):
    wall |= water & shift_mask(~water, 0, k)
wall &= ~land_near_beach
rows = [water & ~shift_mask(water, 0, 1), ]
paint(wall, C('stone.mid'))
paint(wall & (xx % 7 == 0), C('ink.1'))
paint(wall & shift_mask(~water, 0, 1), C('stone.hi'))
paint(wall & ~shift_mask(wall, 0, -1), C('ink.1'))
foam_under = water & ~wall & (shift_mask(wall, 0, 1) | shift_mask(wall, 0, 2))
paint(foam_under, C('water.foam'))
if WINTER:
    paint(~water & grow(water, 1), C('glass.mid'))
# rocks at the foot of walls and along shores
rocks = []
sy, sx = np.nonzero(water & (dist == 3))
for i in rng.choice(len(sy), size=min(260, len(sy)), replace=False):
    rocks.append((int(sx[i]), int(sy[i]) + 2))

# cruise terminal promenade on pilings, science plaza
for deck in (pier_deck, sci_deck):
    d_ = deck & (natural_water | grow(water, 2))
    if deck is sci_deck:
        d_ = deck
    paint(d_, G('sand.hi'))
    paint(d_ & ((xx % 6 == 0) | (yy % 6 == 0)), G('sand.lo'))
    paint(d_ & ~erode(d_, 1), C('ink.0'))
    under = water & (shift_mask(d_, 0, 1) | shift_mask(d_, 0, 2) | shift_mask(d_, 0, 3) | shift_mask(d_, 0, 4)) & ~d_
    paint(under, C('stone.mid'))
    paint(under & (xx % 6 < 2), C('earth.7'))
    paint(water & ~under & ~d_ & shift_mask(under, 0, 1), C('water.foam'))
    water &= ~under
water_open = water & ~wall

# ---------------------------------------------------------------- marinas: docks with moored boats
moored, dockm = [], np.zeros((H, W), bool)
BOATC = ['rose', 'teal', 'sun', 'snow', 'snow']


def dock(anchor, d, length, finger=15, seed=0):
    """plank pier from the first water pixel past `anchor`, heading d, with finger floats and boats"""
    r = random.Random(seed)
    x, y = anchor
    dx, dy = d
    for _ in range(120):
        if 0 <= x < W and 0 <= y < H and water[y, x]:
            break
        x, y = x + dx, y + dy
    else:
        return
    x, y = x - dx * 5, y - dy * 5
    nx, ny = -dy, dx
    parts = [(x, y, x + dx * length, y + dy * length, 5)]
    for k in range(16, length + 1, 13):
        cx, cy = x + dx * k, y + dy * k
        for s in (-1, 1):
            ex, ey = cx + nx * s * finger, cy + ny * s * finger
            if 2 <= ex < W - 2 and 2 <= ey < H - 2 and water[ey, ex]:
                parts.append((cx, cy, ex, ey, 3))
                if r.random() < .72 and k + 6 <= length + 4:
                    off = finger - (6 if nx else 4)          # end-on boats sit a little further out
                    bx, by = cx + nx * s * off + dx * 6, cy + ny * s * off + dy * 6
                    if 8 <= bx < W - 8 and 8 <= by < H - 8 and water[by, bx]:
                        o = 'e' if nx else ('s' if s * ny < 0 else 'n')   # bow-in: points at the walkway
                        kind = ('', 'mast.', 'cabin.', 'row.')[int(r.random() * 4)]
                        moored.append((bx, by, f'boat.moored.{kind}{r.choice(BOATC)}.{o}'))

    def planks(dr):
        for ax, ay, bx, by, w_ in parts:
            box = (min(ax, bx) - w_ // 2, min(ay, by) - w_ // 2, max(ax, bx) + w_ // 2, max(ay, by) + w_ // 2)
            dr.rectangle((box[0] - 1, box[1] - 1, box[2] + 1, box[3] + 3), fill=C('ink.0'))
            dr.rectangle((box[0], box[3] + 1, box[2], box[3] + 2), fill=C('earth.6'))
        for ax, ay, bx, by, w_ in parts:
            box = (min(ax, bx) - w_ // 2, min(ay, by) - w_ // 2, max(ax, bx) + w_ // 2, max(ay, by) + w_ // 2)
            dr.rectangle(box, fill=C('earth.4'))
            horiz = abs(bx - ax) > abs(by - ay)
            for k in range(2, (box[2] - box[0]) if horiz else (box[3] - box[1]), 3):
                if horiz:
                    dr.line((box[0] + k, box[1], box[0] + k, box[3]), fill=C('earth.5'))
                else:
                    dr.line((box[0], box[1] + k, box[2], box[1] + k), fill=C('earth.5'))
            if WINTER:
                dr.line((box[0], box[1], box[2], box[1]), fill=C('paper.white'))
    draw_on(planks)
    for ax, ay, bx, by, w_ in parts:
        dockm[max(min(ay, by) - 3, 0):max(ay, by) + 6, max(min(ax, bx) - 3, 0):max(ax, bx) + 4] = True


for i, (anchor, d, L) in enumerate(DOCKS):
    dock(anchor, d, L, seed=40 + i)
log('water, docks', len(moored), 'moored boats')

# ---------------------------------------------------------------- roads
bridges = [(q, w) for e, q, w in drive if e['tags'].get('bridge')]
bshadow = shift_mask(strokes([q for q, w in bridges], 1), 0, 0)
for q, w in bridges:
    m = shift_mask(strokes([q], w + 8), 6, 9)
    paint(m & water, C('water.deep'))
    water_open &= ~strokes([q], w + 10)
    for (ax, ay), (bx, by) in zip(q, q[1:]):
        L = math.hypot(bx - ax, by - ay)
        for k in range(12, int(L), 34):
            px, py = int(ax + (bx - ax) * k / L), int(ay + (by - ay) * k / L)
            if 0 <= px < W - 8 and 0 <= py < H - 20 and water[py + 10, px]:
                draw_on(lambda d: d.rectangle((px - 3, py + w // 2 + 2, px + 3, py + w // 2 + 14), fill=C('stone.hi'), outline=C('ink.0')))

outer = grow(side, 1) & ~side
paint(outer & ~water, G('sand.lo'))
paint(outer & water, C('ink.0'))
paint(side & ~kerb, G('sand.hi'))
paint(side & ~kerb & ((xx % 7 == 0) | (yy % 7 == 0)), G('sand.mid'))
paint(kerb & ~asphalt, C('stone.hi'))
paint(asphalt, C('stone.mid'))
speckle(img, asphalt, C('ink.1'), .0014, ((0, 0), (1, 0), (0, 1), (1, 1)))        # manholes
if WINTER:
    paint(clumps(asphalt & grow(kerb & ~asphalt, 2), 60, (2, 6), 9, .4), C('mist.hi'))     # ploughed slush
    paint((kerb & ~asphalt), C('mist.hi'))

# Gastown brick sidewalks along Water Street
brick = np.zeros((H, W), bool)
for e, q, w in drive:
    if e['tags'].get('name') in ('Water Street', 'Cambie Street', 'Carrall Street'):
        brick |= strokes([q], w + 14)
brick &= ~kerb & ~water & ~footm & (xx > 980) & (xx < 1350) & (yy > 900) & (yy < 1390)
paint(brick, C('earth.4') if not WINTER else C('mist.hi'))
paint(brick & (((yy % 3) == 0) | (((xx + (yy // 3) * 3) % 6) == 0)), C('earth.5') if not WINTER else C('paper.white'))

# intersections: where named roads share a node
nodes = collections.defaultdict(list)
for idx, (e, q, w) in enumerate(drive):
    g = e['geometry']
    for i, p in enumerate(g):
        key = (round(p['lon'], 7), round(p['lat'], 7))
        for j in (i - 1, i + 1):
            if 0 <= j < len(g):
                nodes[key].append((q[i], q[j], w, e['tags'].get('name')))
crossings, junctions = [], []
for key, segs in nodes.items():
    dirs = []
    for a, b, w, n in segs:
        ang = math.atan2(b[1] - a[1], b[0] - a[0])
        if all(abs((ang - o[0] + math.pi) % (2 * math.pi) - math.pi) > .5 for o in dirs):
            dirs.append((ang, a, b, w, n))
    if len(dirs) < 3 or len({d[4] for d in dirs}) < 2:
        continue
    a = dirs[0][1]
    if not (0 <= a[0] < W and 0 <= a[1] < H):
        continue
    junctions.append((a, max(d[3] for d in dirs), sum(d[3] >= 15 for d in dirs)))
    for ang, a, b, w, n in dirs:
        others = [d[3] for d in dirs if d[4] != n] or [w]
        off = max(others) / 2 + 5
        x, y = a[0] + math.cos(ang) * off, a[1] + math.sin(ang) * off
        if all(math.dist((x, y), (c[0], c[1])) > 13 for c in crossings):
            crossings.append((x, y, math.cos(ang), math.sin(ang), w))
jm = mimg(); jd = ImageDraw.Draw(jm)
for (x, y), w, _ in junctions:
    r = w // 2 + 7
    jd.ellipse((x - r, y - r, x + r, y + r), fill=255)
junctionm = arr(jm)

# dashed centre lines on wide streets
dm = mimg(); dd = ImageDraw.Draw(dm)
for e, q, w in drive:
    if w < 15:
        continue
    run = 0
    for (ax, ay), (bx, by) in zip(q, q[1:]):
        L = math.hypot(bx - ax, by - ay)
        if L < 1:
            continue
        k = -(run % 14)
        while k < L:
            a_, b_ = max(k, 0) / L, min(k + 6, L) / L
            if b_ > a_:
                dd.line((ax + (bx - ax) * a_, ay + (by - ay) * a_, ax + (bx - ax) * b_, ay + (by - ay) * b_), fill=255)
            k += 14
        run += L
paint(arr(dm) & asphalt & ~junctionm, C('gold.mid'))
# zebra crossings
zm = mimg(); zd = ImageDraw.Draw(zm)
for x, y, ux, uy, w in crossings:
    s = -w / 2 + 2
    while s <= w / 2 - 2:
        cx, cy = x - uy * s, y + ux * s
        zd.line((cx - ux * 2.6, cy - uy * 2.6, cx + ux * 2.6, cy + uy * 2.6), fill=255, width=2)
        s += 4
paint(arr(zm) & asphalt, C('mist.mid') if not WINTER else C('mist.hi'))
# bridge railings
for q, w in bridges:
    m = strokes([q], w + 4) & ~strokes([q], w + 2)
    paint(m & ~asphalt, C('ink.1'))

# elevated rapid-transit guideway
viad = [q for c, q in rail_lines if c == 'transit']
bridge_transit = [[P_(lo, la) for lo, la in r['pts']] for r in RAIL if r['cls'] == 'transit' and r.get('br')]
bridge_transit = [q for q in bridge_transit if any(0 <= x < W and 0 <= y < H for x, y in q)]
deck = np.zeros((H, W), bool)
if bridge_transit:
    LIFT = 8
    track = strokes(bridge_transit, 9)
    deck = shift_mask(track, 0, -LIFT)

    def normals(q):
        """per-vertex unit normal pointing to the lower / right side of the line (away from the light)"""
        out = []
        for i in range(len(q)):
            (ax, ay), (bx, by) = q[max(i - 1, 0)], q[min(i + 1, len(q) - 1)]
            L = math.hypot(bx - ax, by - ay) or 1
            nx, ny = -(by - ay) / L, (bx - ax) / L
            if nx + ny * 1.2 < 0:
                nx, ny = -nx, -ny
            out.append((nx, ny))
        return out
    # shadow: a separate dark strip on the ground, offset sideways so the gap reads as height
    sm = mimg(); smd = ImageDraw.Draw(sm)
    for q in bridge_transit:
        smd.line([(x + nx * 16, y + ny * 16) for (x, y), (nx, ny) in zip(q, normals(q))], fill=255, width=6, joint='curve')
    sh = arr(sm) & ~grow(deck, 1) & ~silm
    src_ = img.copy()
    for a_, b_ in (('sand.hi', 'sand.deep'), ('sand.mid', 'sand.deep'), ('sand.lo', 'sand.deep'), ('stone.mid', 'ink.1'),
                   ('stone.hi', 'stone.mid'), ('mist.mid', 'ink.1'), ('mist.hi', 'mist.lo'), ('leaf.hi', 'leaf.deep'),
                   ('leaf.mid', 'leaf.deep'), ('leaf.lo', 'leaf.deep'), ('water.mid', 'water.deep'), ('water.hi', 'water.mid'),
                   ('water.foam', 'water.shine'), ('paper.white', 'glass.mid'), ('gold.mid', 'gold.deep')):
        img[sh & (src_ == C(a_)).all(-1)] = C(b_)
    piers = []
    for q in bridge_transit:
        ns = normals(q)
        run = 12
        for i, ((ax, ay), (bx, by)) in enumerate(zip(q, q[1:])):
            L = math.hypot(bx - ax, by - ay)
            k = run
            while k < L:
                px, py = ax + (bx - ax) * k / L, ay + (by - ay) * k / L
                nx, ny = ns[i]
                if 2 <= px < W - 12 and LIFT + 4 <= py < H - 14 and all(math.dist((px, py), o) > 26 for o in piers):
                    piers.append((px, py))

                    edge_t = 3                                   # walk out to the far edge of both tracks
                    while edge_t < 24 and deck[min(int(py - LIFT + ny * edge_t), H - 1), min(int(px + nx * edge_t), W - 1)]:
                        edge_t += 1

                    def pier(d, px=round(px), py=round(py), nx=nx, ny=ny, t=edge_t):
                        ex, ey = round(px + nx * t), round(py - LIFT + ny * t)       # deck edge
                        d.rectangle((ex - 3, ey - 3, ex + 3, ey + LIFT + 3), fill=C('stone.hi'), outline=C('ink.0'))
                        d.rectangle((ex + 1, ey - 2, ex + 2, ey + LIFT + 2), fill=C('stone.mid'))
                        d.rectangle((ex - 4, ey + LIFT + 3, ex + 4, ey + LIFT + 5), fill=C('mist.mid'), outline=C('ink.0'))
                    draw_on(pier)
                k += 30
            run = k - L
    paint(grow(deck, 1) & ~deck & ~silm, C('ink.0'))
    paint(deck & ~silm, C('mist.lo') if not WINTER else C('mist.hi'))
    paint(deck & ~shift_mask(deck, 1, 1) & ~silm, C('mist.hi') if not WINTER else C('paper.white'))
    for k_ in (1, 2, 3):                                       # side face of the box girder
        paint(deck & ~shift_mask(deck, -k_, -k_) & ~silm, C('stone.hi'))
    slab = mimg(); sd = ImageDraw.Draw(slab)
    joints = mimg(); jd_ = ImageDraw.Draw(joints)
    for q in bridge_transit:
        sd.line([(x, y - LIFT - 1) for x, y in q], fill=255)
        run = 6
        ns = normals(q)
        for i, ((ax, ay), (bx, by)) in enumerate(zip(q, q[1:])):
            L = math.hypot(bx - ax, by - ay)
            k = run
            while k < L:
                px, py = ax + (bx - ax) * k / L, ay + (by - ay) * k / L - LIFT - 1
                nx, ny = ns[i]
                jd_.line((px - nx * 6, py - ny * 6, px + nx * 6, py + ny * 6), fill=255)
                k += 15
            run = k - L
    paint(arr(joints) & erode(deck, 2) & ~silm, C('stone.hi'))
    paint(arr(slab) & erode(deck, 2) & ~silm, C('stone.mid'))
    deck = deck | track | sh
log('roads', len(crossings), 'crosswalks')

# ---------------------------------------------------------------- building shadows (palette only)
SH = {'sand.hi': 'sand.deep', 'sand.mid': 'sand.deep', 'sand.lo': 'sand.deep', 'sand.trim': 'sand.deep',
      'leaf.hi': 'leaf.deep', 'leaf.mid': 'leaf.deep', 'leaf.lo': 'leaf.deep', 'stone.mid': 'ink.1', 'stone.hi': 'stone.mid',
      'water.mid': 'water.deep', 'water.hi': 'water.mid', 'water.shine': 'water.hi', 'water.foam': 'water.shine',
      'gold.mid': 'gold.deep', 'mist.hi': 'mist.lo', 'earth.4': 'earth.5', 'earth.5': 'earth.6', 'earth.3': 'earth.4'}
if WINTER:
    SH = {'paper.white': 'glass.mid', 'water.foam': 'glass.mid', 'mist.hi': 'glass.mid', 'glass.mid': 'blue.hi',
          'sand.trim': 'sand.deep', 'stone.mid': 'ink.1', 'stone.hi': 'stone.mid', 'water.mid': 'water.deep',
          'water.hi': 'water.mid', 'water.shine': 'water.hi', 'gold.mid': 'gold.deep'}
shad = shift_mask(footm, 7, 6)
shad = grow(shad, 1) & ~footm
src = img.copy()
for a, b in SH.items():
    img[shad & (src == C(a)).all(-1)] = C(b)
log('shadows')

# ---------------------------------------------------------------- objects: everything with height, painted back to front
import buildings as BL                                     # noqa: E402  (building + landmark painters)
BL.init(SEASON, side, asphalt)


class Canvas:
    def __init__(self, a):
        self.img = Image.fromarray(a)
        self.em = Image.new('L', (W, H), 0)
        self.cover = Image.new('L', (W, H), 0)              # pixels that are not bare ground
        self.night = Image.new('RGBA', (W, H), (0, 0, 0, 0))

    def put(self, sp, x, y, em=None, night=None):
        a = sp.getchannel('A')
        box = (x, y, x + sp.width, y + sp.height)
        self.img.paste(sp.convert('RGB'), box, a)
        self.cover.paste(255, box, a)
        self.em.paste(em if em is not None else 0, box, a)
        self.night.paste(night if night is not None else (0, 0, 0, 0), box, a)


objects = []                                                # (base_y, order, sprite, x, y, em, night)
_cache = {}


def sprite(name, frame=0, season=None):
    k = (name, frame, season)
    if k not in _cache:
        s = SHEET['sprites'][name]
        im = pix.render(SHEET, name, frame, season=season)
        if WINTER and not name.startswith(('tree.', 'bush.', 'landmark.', 'boat.', 'bird', 'smoke', 'steam')):
            a = np.array(im); solid = a[..., 3] > 0; ink = (a[..., :3] == C('ink.0')).all(-1)
            top = solid & ~ink & shift_mask(ink & solid, 0, 1)           # snow on every upward face
            a[top, :3] = C('paper.white')
            im = Image.fromarray(a)
        em = None
        if s.get('emissive'):
            a = np.array(im)
            m = np.zeros(a.shape[:2], bool)
            for n in s['emissive']:
                m |= (a[..., :3] == C(n)).all(-1)
            em = Image.fromarray(((m & (a[..., 3] > 0)) * 255).astype(np.uint8))
        _cache[k] = (im, em, s['anchor'])
    return _cache[k]


def place(name, x, y, key=None, night=None, frame=0):
    """put a prop with its anchor on (x, y)"""
    season = 'winter' if WINTER and name.startswith(('tree.', 'bush.')) else None
    im, em, (ax, ay) = sprite(name, frame, season)
    objects.append((y if key is None else key, len(objects), im, x - ax, y - ay, em, night))


def shadow_ellipse(x, y, rx=8):
    m = mimg(); ImageDraw.Draw(m).ellipse((x - rx + 3, y - 2, x + rx + 2, y + 3), fill=255)
    box = (max(x - rx - 2, 0), max(y - 4, 0), min(x + rx + 6, W), min(y + 6, H))
    if box[2] <= box[0] or box[3] <= box[1]:
        return
    sm = np.array(m.crop(box)) > 0
    reg = img_obj[box[1]:box[3], box[0]:box[2]]
    orig = reg.copy()
    for a, b in SH.items():
        reg[sm & (orig == C(a)).all(-1)] = C(b)


img_obj = img                                               # ground array still being decorated
tree_list, lamp_list, fountains, smoke_pts, umbrellas = [], [], [], [], []
trunk_taken = np.zeros((H, W), bool)


def tree(x, y, kind, rx=7, sway=True):
    season_kind = kind
    if WINTER:                                              # snow caps only exist on leaf.* species
        season_kind = {'tree.cherry.s': 'tree.maple.s', 'tree.cherry.m': 'tree.maple.m', 'tree.jmaple.s': 'tree.maple.s',
                       'tree.amber.s': 'tree.maple.s', 'tree.amber.m': 'tree.maple.m'}.get(kind, kind)
    shadow_ellipse(x, y, rx)
    place(season_kind, x, y)
    tree_list.append((x, y, season_kind))


def radius_of(kind):
    return {'tree.maple.l': 10, 'tree.maple.m': 8, 'tree.willow': 8, 'tree.cherry.m': 8, 'tree.amber.m': 8}.get(kind, 6)


blocked = grow(silm, 2) | water | grow(asphalt, 2) | pathm | grow(railm, 2) | dockm | pitchm | grow(deck, 4)
for x, y, w, h in lots + yards:
    blocked[y - 2:y + h + 2, x - 2:x + w + 2] = True


def free(x, y, m=None):
    return 8 <= x < W - 8 and 10 <= y < H - 4 and not (blocked if m is None else m)[y, x]


def reserve(x, y, w, h):
    blocked[max(y - h, 0):y + 4, max(x - w, 0):x + w] = True


# landmarks first so nothing crowds them
reserve(*STEAM_XY, 16, 40)
reserve(*PAVILION_XY, 22, 22)
reserve(*SCIENCE_XY, 34, 40)
steam_plaza = mimg(); ImageDraw.Draw(steam_plaza).ellipse((STEAM_XY[0] - 15, STEAM_XY[1] - 8, STEAM_XY[0] + 15, STEAM_XY[1] + 8), fill=255)
sp_ = arr(steam_plaza) & ~water
img[sp_] = C('earth.3') if not WINTER else C('mist.hi')
img[sp_ & ((yy % 3 == 0) | ((xx + yy // 3 * 2) % 5 == 0))] = C('earth.4') if not WINTER else C('paper.white')
img[sp_ & ~erode(sp_, 1)] = C('earth.6')
place('landmark.steamclock', *STEAM_XY, key=STEAM_XY[1] + 14)
pond_ring = grow(natural_water & (np.hypot(xx - PAVILION_XY[0] - 40, yy - PAVILION_XY[1] - 30) < 60), 3) & ~natural_water
img[pond_ring] = C('stone.hi')
place('landmark.pavilion', *PAVILION_XY)
reserve(PAVILION_XY[0], PAVILION_XY[1], 20, 20)

# parked cars, moored boats, shore rocks, courtyard furniture
for x, y, n in parked:
    place(n, x, y, key=y + 4)
for x, y, n in moored:
    place(n, x, y, key=y)
for x, y in rocks:
    if water[min(y, H - 1), min(x, W - 1)] and not dockm[min(y, H - 1), min(x, W - 1)]:
        place('rock', x, y)
for x, y, n in yard_items:
    if WINTER and n.startswith('umbrella'):
        n = 'snowman' if random.random() < .35 else 'picnic'
    if WINTER and n.startswith('flowers'):
        n = 'bush.leaf'
    if n.startswith('tree.'):
        tree(x, y, n)
    else:
        place(n, x, y)

for x, y in SEAPLANES:
    if water[y - 14:y + 17, x - 18:x + 18].all():
        place('seaplane.moored.e', x, y, key=y)
    else:
        log('seaplane slot not on open water', x, y)
# cafes from OpenStreetMap: patio umbrellas on the nearest open pavement
cafes = [p for p in POI if p['cls'] == 'cafe' and p['name']]
# a table can stand on any pavement: feet off the road and outside footprints; it may lean on the shopfront
no_feet = footm | water | asphalt | dockm | railm
UMB = ['rose', 'teal', 'gold', 'violet']
patio_of = {}
for p in sorted(cafes, key=lambda p: (p['name'] not in FEATURED_CAFES, p['rank'] or 999)):
    px, py = P_(p['lon'], p['lat'])
    if not (20 < px < W - 20 and 20 < py < H - 20):
        continue
    featured = p['name'] in FEATURED_CAFES
    name = f'umbrella.{UMB[zlib.crc32(p["name"].encode()) % 4]}'
    best = None
    for r in range(0, 62 if featured else 26, 2):
        for a in (90, 70, 110, 45, 135, 25, 155, 0, 180, 270):
            x, y = int(px + r * math.cos(math.radians(a))), int(py + r * math.sin(math.radians(a)))
            if 8 < x < W - 8 and 14 < y < H - 8 and not no_feet[y - 1:y + 2, x - 4:x + 5].any() \
                    and all(abs(x - u) > 13 or abs(y - v) > 11 for u, v in umbrellas) \
                    and not any(math.dist((x, y), s) < 14 for s in (STEAM_XY, PAVILION_XY)):
                # is anything with a deeper base going to cover it?
                if featured and any(b_.y1 > y and b_.x0 - 5 <= x <= b_.x1 + 5 and inside((x, y - 5 + b_.z), b_.q) for b_ in BUILDINGS):
                    continue
                best = (x, y)
                break
        if best:
            break
    if best:
        x, y = best
        patio_of.setdefault(p['name'], best)
        umbrellas.append(best)
        if WINTER:
            place('lamp', x, y); lamp_list.append((x, y))
        else:
            place(name, x, y)
        blocked[max(y - 8, 0):y + 3, max(x - 6, 0):x + 6] = True
log('patios', len(umbrellas))

# street lamps, alternating sides
for e, q, w in drive:
    run, side_ = random.random() * 40, 1
    for (ax, ay), (bx, by) in zip(q, q[1:]):
        L = math.hypot(bx - ax, by - ay)
        if L < 1:
            continue
        ux, uy = (bx - ax) / L, (by - ay) / L
        k = -run
        while k + 74 < L:
            k += 74
            off = (w / 2 + 3) * side_
            x, y = int(ax + ux * k - uy * off), int(ay + uy * k + ux * off)
            side_ = -side_
            if 6 < x < W - 6 and 14 < y < H - 4 and not (silm[y, x] or asphalt[y, x] or (water[y, x] and not e['tags'].get('bridge'))) \
                    and all(abs(x - u) + abs(y - v) > 34 for u, v in lamp_list):
                place('lamp', x, y)
                lamp_list.append((x, y))
                blocked[max(y - 6, 0):y + 2, max(x - 3, 0):x + 4] = True
        run = (L - k) % 74
log('lamps', len(lamp_list))

# traffic lights on big crossings
for (x, y), w, nwide in junctions:
    if nwide >= 3:
        r = w // 2 + 2
        for dx, dy in ((-r, -r + 2), (r, r + 2)):
            X, Y = int(x + dx), int(y + dy)
            if 6 < X < W - 6 and 14 < Y < H - 4 and not silm[Y, X] and not asphalt[Y, X]:
                place('signal', X, Y)

# street trees: blossom, maple and amber in runs along each block, as in the city
STREET = ['tree.maple.s', 'tree.cherry.s', 'tree.maple.s', 'tree.jmaple.s', 'tree.maple.s', 'tree.amber.s', 'tree.poplar']
n_st = 0
for idx, (e, q, w) in enumerate(drive):
    if e['tags']['highway'] not in ('residential', 'secondary', 'tertiary', 'unclassified') or e['tags'].get('bridge'):
        continue
    kind = STREET[zlib.crc32(str(e['tags'].get('name')).encode()) % len(STREET)]
    for (ax, ay), (bx, by) in zip(q, q[1:]):
        L = math.hypot(bx - ax, by - ay)
        if L < 24:
            continue
        ux, uy = (bx - ax) / L, (by - ay) / L
        for s in (-1, 1):
            if random.random() > .6:
                continue
            k = 12
            while k < L - 8:
                off = (w / 2 + 6) * s
                x, y = int(ax + ux * k - uy * off), int(ay + uy * k + ux * off)
                if free(x, y) and not junctionm[y, x] and not silm[max(y - 8, 0), x]:
                    tree(x, y, kind, 6)
                    reserve(x, y, 8, 8)
                    n_st += 1
                k += 19
log('street trees', n_st)

# parks: flower beds, benches, a fountain in the big ones
park_free = parkm & ~blocked & erode(parkm, 3)
for comp_y in range(20, H - 20, 46):
    for comp_x in range(20, W - 20, 46):
        x, y = comp_x + random.randrange(-12, 13), comp_y + random.randrange(-12, 13)
        if not (0 <= x < W - 12 and 0 <= y < H - 8):
            continue
        if park_free[max(y - 6, 0):y + 4, max(x - 9, 0):x + 9].all():
            what = random.random()
            if what < .34:
                n = f'flowers.{random.choice(["rose", "gold", "violet", "tulip", "white"])}'
                if WINTER:
                    n = 'snowman' if random.random() < .5 else 'bush.leaf'
                place(n, x, y); reserve(x, y, 10, 8)
            elif what < .46:
                place('picnic' if random.random() < .4 else 'bench', x, y); reserve(x, y, 8, 8)
            elif what < .52 and park_free[max(y - 12, 0):y + 6, max(x - 14, 0):x + 14].all():
                place('fountain', x, y); reserve(x, y, 14, 14); fountains.append((x, y))
            elif what < .60:
                place('bush.flower', x, y); place('bush.leaf', x + 8, y + 3); reserve(x, y, 10, 8)
for q in walkways:                                          # benches beside park and seawall paths
    run = 0
    for (ax, ay), (bx, by) in zip(q, q[1:]):
        L = math.hypot(bx - ax, by - ay)
        run += L
        if run > 70 and L > 4:
            run = 0
            x, y = int(ax - (by - ay) / L * 7), int(ay + (bx - ax) / L * 7)
            if free(x, y) and free(x - 5, y) and free(x + 5, y):
                place('bench', x, y); reserve(x, y, 8, 7)

# beaches: driftwood logs (a Vancouver thing), towels and umbrellas
n_logs = 0
by_, bx_ = np.nonzero(erode(beachm, 3) & ~blocked)
if len(by_):
    for i in rng.permutation(len(by_))[:2500]:
        x, y = int(bx_[i]), int(by_[i])
        if not free(x, y) or not free(x - 9, y) or not free(x + 9, y):
            continue
        r = random.random()
        place('log' if r < .7 or WINTER else 'towel' if r < .88 else 'umbrella.rose' if r < .94 else 'umbrella.teal', x, y)
        reserve(x, y, 14, 12)
        n_logs += 1

# woods and park trees, then a sprinkle in open ground
PARK = ['tree.maple.m'] * 6 + ['tree.maple.s'] * 4 + ['tree.maple.l'] * 2 + ['tree.fir.m'] * 3 + ['tree.fir.s'] * 2 + \
       ['tree.cherry.m'] * 2 + ['tree.amber.m'] + ['tree.jmaple.s'] + ['bush.leaf']
WOOD = ['tree.fir.m'] * 5 + ['tree.fir.s'] * 3 + ['tree.maple.m'] * 2 + ['tree.maple.l']
CITY = ['tree.maple.s'] * 4 + ['tree.cherry.s', 'tree.amber.s', 'tree.fir.s', 'bush.leaf', 'bush.leaf', 'bush.flower', 'tree.poplar']
near_water = grow(water, 14)
spots = [(x, y) for y in range(14, H - 10, 11) for x in range(10, W - 10, 11)]
random.shuffle(spots)
n_tr = 0
for x, y in spots:
    x += random.randrange(-4, 5); y += random.randrange(-4, 5)
    if not free(x, y) or side[y, x] or beachm[y, x] or footm[max(y - 9, 0), x]:
        continue
    r = random.random()
    if woodm[y, x]:
        if r < .85:
            tree(x, y, random.choice(WOOD), 7); n_tr += 1
    elif parkm[y, x]:
        if r < .40:
            kind = 'tree.willow' if near_water[y, x] and random.random() < .5 else random.choice(PARK)
            if kind.startswith('bush'):
                place(kind, x, y)
            else:
                tree(x, y, kind, radius_of(kind))
            reserve(x, y, 7, 6); n_tr += 1
    elif r < .13:
        kind = random.choice(CITY)
        if kind.startswith('bush'):
            place(kind, x, y)
        else:
            tree(x, y, kind, 6)
        reserve(x, y, 9, 9); n_tr += 1
log('trees', n_tr, 'logs', n_logs)

if WINTER:                                                  # snowmen wherever there is room on the grass
    made = 0
    for x, y in spots:
        if made < 45 and parkm[min(y, H - 1), x] and free(x, y) and free(x - 6, y) and free(x + 6, y) and free(x, y - 10):
            place('snowman', x, y); reserve(x, y, 14, 16); made += 1
    log('snowmen', made)

# freight cars waiting in the rail yard
cars_on = []
FREIGHT = [('box', 'rose.lo'), ('box', 'earth.5'), ('box', 'teal.lo'), ('tank', 'stone.mid'), ('tank', 'mist.mid'),
           ('hopper', 'earth.6'), ('hopper', 'stone.mid'), ('box2', 'blue.mid'), ('box2', 'orange.lo'), ('flat', 'earth.5')]
freight_rng = random.Random(77)
for c, q in rail_lines:
    if c != 'rail':
        continue
    for (ax, ay), (bx, by) in zip(q, q[1:]):
        L = math.hypot(bx - ax, by - ay)
        if L < 60 or random.random() > .4:
            continue
        ux, uy = (bx - ax) / L, (by - ay) / L
        k = 16 + random.random() * 14
        train = freight_rng.sample(FREIGHT, 3)
        for n_ in range(random.randrange(2, 6)):
            x, y = ax + ux * k, ay + uy * k
            if k > L - 14 or not (20 < x < W - 20 and 20 < y < H - 20):
                break
            if not silm[int(y), int(x)] and not water[int(y), int(x)] and not side[int(y), int(x)] \
                    and all(math.dist((x, y), o) > 22 for o in cars_on):
                cars_on.append((x, y))
                sp, ox, oy = BL.wagon(x, y, ux, uy, *train[freight_rng.choice((0, 0, 1, 2))])
                objects.append((int(y) + 4, len(objects), sp, ox, oy, None, None))
            k += 24

# buildings and the landmarks that sit on them
for item in BL.paint_all(BUILDINGS, pier_b, sci_b):
    objects.append((item['key'], len(objects), item['img'], item['x'], item['y'], item.get('em'), item.get('night')))
    smoke_pts.extend(item.get('smoke', []))
log('buildings painted')

cv = Canvas(img_obj)
for key, order, sp, x, y, em, night in sorted(objects, key=lambda o: (o[0], o[1])):
    cv.put(sp, x, y, em, night)
log('composited', len(objects), 'objects')

# what is still open water after everything: for the app's sparkle frames
final = np.array(cv.img)


def unhidden(x, y, name, season=None, share=.93):
    """True when nothing was painted over this prop, so the app may animate it in place"""
    im, _, (ax, ay) = sprite(name, 0, season)
    a = np.array(im)
    x0, y0 = x - ax, y - ay
    if x0 < 0 or y0 < 0 or x0 + im.width > W or y0 + im.height > H:
        return False
    solid = a[..., 3] > 0
    return (final[y0:y0 + im.height, x0:x0 + im.width][solid] == a[..., :3][solid]).all(-1).mean() >= share


tree_list = [(x, y, n) for x, y, n in tree_list if unhidden(x, y, n, 'winter' if WINTER else None)]
if not WINTER:
    patio_of = {n: (x, y) for n, (x, y) in patio_of.items()
                if unhidden(x, y, f'umbrella.{UMB[zlib.crc32(n.encode()) % 4]}', None, .75)}
    log('featured patios visible', sum(n in patio_of for n in FEATURED_CAFES), 'of', len(FEATURED_CAFES))
fountains = [(x, y) for x, y in fountains if unhidden(x, y, 'fountain', None, .9)]
chimney = [C('earth.4'), C('earth.5'), C('earth.6'), C('ink.0'), C('paper.white')]
smoke_pts = [(x, y) for x, y in smoke_pts if 2 <= x < W - 2 and 0 <= y < H - 4 and tuple(final[y + 3, x]) in chimney]
log('animatable trees', len(tree_list), 'smoke', len(smoke_pts))
wcols = np.zeros((H, W), bool)
for n in ('water.mid', 'water.deep', 'water.hi', 'water.shine', 'water.sky', 'water.foam'):
    wcols |= (final == C(n)).all(-1)
vis_water = water_open & wcols

C_ = os.path.join(HERE, 'cache')
cv.img.save(f'{C_}/{SEASON}_img.png')
cv.em.save(f'{C_}/{SEASON}_em.png')
cv.cover.convert('1').save(f'{C_}/{SEASON}_cover.png')
road_seen = asphalt & ~(np.array(cv.cover) > 0)                  # asphalt nothing stands on: where names may sit
Image.fromarray((road_seen * 255).astype(np.uint8)).convert('1').save(f'{C_}/{SEASON}_road.png')
cv.night.save(f'{C_}/{SEASON}_night.png')
Image.fromarray((vis_water * 255).astype(np.uint8)).convert('1').save(f'{C_}/{SEASON}_water.png')
np.save(f'{C_}/{SEASON}_dist.npy', np.minimum(dist, 90).astype(np.uint8))
json.dump(dict(patios=patio_of, lamps=lamp_list, trees=tree_list, fountains=fountains, smoke=smoke_pts, umbrellas=umbrellas,
               steam=[[STEAM_XY[0], STEAM_XY[1] - 36]]), open(f'{C_}/{SEASON}_meta.json', 'w'))
log('saved', SEASON)
