"""Turn the rendered layers into what the app loads: day / dusk / night / winter PNGs, water animation frames,
lights overlay, live.json (things that move) and data.json (labels, route, places). Run world.py first.

    python3 export.py images
    python3 export.py data
"""
import json, math, os, random, sys, collections
HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.dirname(HERE)
sys.path[:0] = [ART, HERE]
import numpy as np
from PIL import Image, ImageFont
import pix
from geo import *

P = pix.palette()
C = P.rgb
CA = HERE + '/cache/'


def load(n):
    return np.array(Image.open(CA + n).convert('RGB'))


def shift(m, dx, dy):
    out = np.zeros_like(m)
    h, w = m.shape[:2]
    out[max(dy, 0):h + min(dy, 0), max(dx, 0):w + min(dx, 0)] = m[max(-dy, 0):h + min(-dy, 0), max(-dx, 0):w + min(-dx, 0)]
    return out


def save_png(a, path, keep=None):
    """indexed PNG: lossless up to 256 colours; past that the rarest shades snap to their nearest neighbour,
    never the lit windows and lamps in `keep`"""
    flat = (a[..., 0].astype(np.int32) << 16) | (a[..., 1].astype(np.int32) << 8) | a[..., 2]
    cols, idx, n = np.unique(flat, return_inverse=True, return_counts=True)
    idx = idx.reshape(-1)
    total = len(cols)
    if total > 256:
        rgb = np.stack([cols >> 16, (cols >> 8) & 255, cols & 255], 1).astype(np.int32)
        weight = n.astype(np.float64)
        if keep is not None:
            weight[np.isin(cols, np.unique(flat[keep]))] += 1e12
        chosen = np.sort(np.argsort(-weight)[:256])
        d = ((rgb[:, None, :] - rgb[chosen][None]) ** 2 * np.array([2, 4, 3])).sum(-1)
        idx = d.argmin(1)[idx]
        cols = cols[chosen]
    im = Image.fromarray(idx.reshape(a.shape[:2]).astype(np.uint8)).convert('P')
    im.putpalette([int(v) for c in cols for v in ((c >> 16) & 255, (c >> 8) & 255, c & 255)])
    im.save(path, optimize=True)
    print(f'{os.path.basename(path)}: {os.path.getsize(path) / 1024:.0f} KB, {total} colours')


def disc_union(points, r, squash=1.25):
    m = np.zeros((H, W), bool)
    ry = int(r / squash) + 1
    yy, xx = np.mgrid[-ry:ry + 1, -r:r + 1]
    d = np.hypot(xx, yy * squash) < r
    for x, y in points:
        x, y = int(x), int(y)
        y0, x0 = y - ry, x - r
        sy, sx = slice(max(y0, 0), min(y0 + d.shape[0], H)), slice(max(x0, 0), min(x0 + d.shape[1], W))
        if sy.stop > sy.start and sx.stop > sx.start:
            m[sy, sx] |= d[sy.start - y0:sy.stop - y0, sx.start - x0:sx.stop - x0]
    return m


def ellipses(points, rx, ry):
    """flat pools on the ground under each lamp"""
    return disc_union(points, rx, rx / ry)


def images():
    day = load('summer_img.png')
    em = np.array(Image.open(CA + 'summer_em.png')) > 0
    nl = np.array(Image.open(CA + 'summer_night.png'))
    nm = nl[..., 3] > 0
    meta = json.load(open(CA + 'summer_meta.json'))
    water = np.array(Image.open(CA + 'summer_water.png').convert('L')) > 0
    lamps = meta['lamps']
    lit = em | nm
    litcol = day.copy()
    litcol[nm] = nl[..., :3][nm]
    shopglass = nm & (nl[..., :3] == C('gold.mid')).all(-1) & ~shift((nl[..., :3] == C('gold.mid')).all(-1) & nm, 0, 4)

    save_png(day, HERE + '/day.png')
    Image.open(CA + 'summer_road.png').convert('1').save(HERE + '/road_mask.png', optimize=True)
    save_png(load('winter_img.png'), HERE + '/winter.png')

    for name in ('dusk', 'night'):
        out = np.array(pix.tint(Image.fromarray(day), name).convert('RGB')).astype(np.float32)
        base = day.astype(np.float32)

        def pool(m, k):
            out[m] += (base[m] - out[m]) * k
        ground = ~lit
        bare = ground & ~(np.array(Image.open(CA + 'summer_cover.png').convert('L')) > 0)   # pools never climb roofs

        def warm(m, colour, k):
            out[m] += (np.array(C(colour), np.float32) - out[m]) * k
        if name == 'night':                                      # small warm 2:1 pools: two hard ellipses
            outer_, inner_ = ellipses(lamps, 13, 6.5) & bare, ellipses(lamps, 7, 3.5) & bare
            pool(outer_, .24); warm(outer_, 'gold.lo', .22)
            pool(inner_, .24); warm(inner_, 'gold.mid', .26)
            spill = np.zeros((H, W), bool)                       # shop windows light the pavement
            for k in (3, 4, 5, 6, 7):
                spill |= shift(shopglass, 0, k)
            pool(spill & ground & ~shift(shopglass, 0, 1), .30)
        else:
            m_ = ellipses(lamps, 8, 4) & bare
            pool(m_, .2); warm(m_, 'gold.lo', .16)
        out = np.clip(out + .5, 0, 255).astype(np.uint8)
        out[lit] = litcol[lit]
        # lights reflected in the water: broken vertical streaks
        refl_k = .55 if name == 'night' else .3
        yy, xx = np.mgrid[0:H, 0:W]
        for k, dx in ((7, 0), (10, 1), (13, -1), (17, 0)):
            src = shift(lit, dx, k)
            m = src & water & ((yy + xx // 3) % 3 != 0)
            col = shift(litcol, dx, k)
            out[m] = (out[m] + (col[m].astype(np.float32) - out[m]) * refl_k * (1 - k / 30)).astype(np.uint8)
        save_png(out, f'{HERE}/{name}.png', keep=lit)

    lights = np.zeros((H, W, 4), np.uint8)
    lights[lit, :3] = litcol[lit]
    lights[lit, 3] = 255
    Image.fromarray(lights).save(HERE + '/lights.png', optimize=True)
    print(f'lights.png: {os.path.getsize(HERE + "/lights.png") / 1024:.0f} KB')

    # the winter map's own lit pixels, so the app can tint winter.png for dusk and night
    w_img, w_nl = load('winter_img.png'), np.array(Image.open(CA + 'winter_night.png'))
    w_em, w_nm = np.array(Image.open(CA + 'winter_em.png')) > 0, w_nl[..., 3] > 0
    w_out = np.zeros((H, W, 4), np.uint8)
    w_out[w_em, :3] = w_img[w_em]
    w_out[w_nm, :3] = w_nl[..., :3][w_nm]
    w_out[w_em | w_nm, 3] = 255
    Image.fromarray(w_out).save(HERE + '/lights_winter.png', optimize=True)
    print(f'lights_winter.png: {os.path.getsize(HERE + "/lights_winter.png") / 1024:.0f} KB')

    # ---- water: 4 overlay frames, 1 fps; sparkle 2x1, drifting ripples, breathing foam line
    Image.fromarray((water * 255).astype(np.uint8)).convert('1').save(HERE + '/water_mask.png', optimize=True)
    dist = np.load(CA + 'summer_dist.npy')
    yy, xx = np.mgrid[0:H, 0:W]
    frames = [np.zeros((H, W, 4), np.uint8) for _ in range(4)]

    def dot(f, x, y, name):
        if 0 <= x < W and 0 <= y < H and water[y, x]:
            f[y, x] = (*C(name), 255)
    r = random.Random(3)
    for cy in range(0, H, 40):
        for cx in range(0, W, 40):
            x, y, ph = cx + r.randrange(38), cy + r.randrange(40), r.randrange(4)
            for i, (dx, dy) in enumerate(((0, 0), (1, 0))):
                dot(frames[ph], x + dx, y + dy, 'water.foam')
            dot(frames[(ph + 1) % 4], x, y, 'water.sky')
    for cy in range(0, H, 22):
        for cx in range(0, W, 26):
            x, y, ph = cx + r.randrange(24), cy + r.randrange(20), r.randrange(4)
            if not (x < W - 8 and y < H and dist[y, x] > 9):
                continue
            col = 'water.shine' if r.random() < .25 else 'water.hi'
            for i, f in enumerate(frames):
                k = (i + ph) % 4
                if k == 3:
                    continue
                for dx in (0, 1):                          # flat 2x1 dash, drifting 1 px a frame
                    dot(f, x + dx + k, y, col)
    for i, f in enumerate(frames):
        lap = water & (dist == 3 + (i in (1, 2))) & (((xx + yy + i * 2) % 9) < 5)
        f[lap] = (*C('water.foam'), 255)
        lap2 = water & (dist == 7 + (i == 2)) & (((xx - yy + i * 3) % 13) < 4) & (i != 0)
        f[lap2] = (*C('water.shine'), 255)
        Image.fromarray(f).save(f'{HERE}/water_{i}.png', optimize=True)
        print(f'water_{i}.png: {os.path.getsize(f"{HERE}/water_{i}.png") / 1024:.0f} KB')


# ---------------------------------------------------------------- data
ways = [e for e in ELS if e['type'] == 'way' and e.get('tags', {}).get('highway')]


def pts(e):
    return [P_(p['lon'], p['lat']) for p in e['geometry']]


def chains(sel):
    """merge ways that continue each other (same name) into long polylines"""
    groups = collections.defaultdict(list)
    for e in sel:
        t = e['tags']
        one = t.get('oneway', 'no')
        q = pts(e)
        if one == '-1':
            q = q[::-1]; one = 'yes'
        groups[(t.get('name') or str(e['id']), WID(t['highway']), one == 'yes')].append(q)
    out = []
    for key, segs in groups.items():
        segs = [list(s) for s in segs]
        merged = True
        while merged:
            merged = False
            for i, a in enumerate(segs):
                for j, b in enumerate(segs):
                    if i == j:
                        continue
                    if a[-1] == b[0]:
                        a.extend(b[1:])
                    elif not key[2] and a[-1] == b[-1]:
                        a.extend(b[::-1][1:])
                    elif not key[2] and a[0] == b[0]:
                        a[:0] = b[::-1][:-1]
                    else:
                        continue
                    del segs[j]; merged = True
                    break
                if merged:
                    break
        out += [(key, s) for s in segs]
    return out


def clip(q, pad=12):
    """split a polyline where it leaves the map"""
    run, out = [], []
    for p in q:
        if -pad <= p[0] <= W + pad and -pad <= p[1] <= H + pad:
            run.append(p)
        else:
            if len(run) > 1:
                out.append(run)
            run = []
    if len(run) > 1:
        out.append(run)
    return out


def length(q):
    return sum(math.dist(a, b) for a, b in zip(q, q[1:]))


def lane(q, off):
    """offset to the right of travel (right-hand traffic)"""
    out = []
    for i, p in enumerate(q):
        a, b = q[max(i - 1, 0)], q[min(i + 1, len(q) - 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dy) or 1
        out.append([round(p[0] - dy / L * off), round(p[1] + dx / L * off)])
    return out


def simple(q):
    out = [list(q[0])]
    for p in q[1:]:
        if math.dist(p, out[-1]) >= 5:
            out.append(list(p))
    return out


def short(n):
    return (n.replace(' Street', ' St').replace(' Avenue', ' Ave').replace(' Boulevard', ' Blvd')
             .replace('West ', 'W ').replace('East ', 'E '))


def on_road(road, x, y, angle, length, half_h=3.5):
    """(share of the name's centre line on road, share of its whole band), for a name turned to `angle` degrees"""
    ux, uy = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    t = np.arange(-length / 2, length / 2 + .5, 1.5)
    o = np.linspace(-half_h, half_h, 5)
    xs = np.rint(x + ux * t[None, :] - uy * o[:, None]).astype(int)
    ys = np.rint(y + uy * t[None, :] + ux * o[:, None]).astype(int)
    if xs.min() < 0 or ys.min() < 0 or xs.max() >= road.shape[1] or ys.max() >= road.shape[0]:
        return 0., 0.
    hit = road[ys, xs]
    return float(hit[2].mean()), float(hit.mean())


def reading_angle(dx, dy):
    """screen angle (y down) a name reads along, never upside down; steep streets read bottom to top"""
    a = (math.degrees(math.atan2(dy, dx)) + 90) % 180 - 90
    return -90 if a > 82 or a < -82 else 0 if abs(a) < 3 else round(a)


def labels():
    """street name anchors where the WHOLE name sits on visible road when turned to the street's angle.
    [x, y, name, vertical, angle]: angle is in screen degrees (-90..82, 0 = left to right, positive = down-right),
    vertical = 1 when it is -90. Lengths are for 18 pt at k=6 (@3x) and k=4 (@2x): 1 world px = 2 pt."""
    road = np.array(Image.open(HERE + '/road_mask.png').convert('L')) > 0
    font = ImageFont.truetype(HERE + '/fonts/Jersey15-Regular.ttf', 54)
    cands = collections.defaultdict(list)
    for e in ways:
        n = e['tags'].get('name')
        if not n or not WID(e['tags']['highway']):
            continue
        n = short(n)
        length = font.getlength(n) / 6 + 2
        pp = pts(e)
        for a, b in zip(pp, pp[1:]):
            L = math.dist(a, b)
            if L < 6:
                continue
            ang = reading_angle(b[0] - a[0], b[1] - a[1])
            for k in range(2, int(L), 7):
                x, y = int(a[0] + (b[0] - a[0]) * k / L), int(a[1] + (b[1] - a[1]) * k / L)
                mid, band = on_road(road, x, y, ang, length)
                if mid >= .97 and band >= .9:
                    cands[n].append((mid + band, x, y, ang))
    lab = []
    for n in sorted(cands):
        mine = []
        for score, x, y, ang in sorted(cands[n], reverse=True):
            if all(math.dist((x, y), m) > 72 for m in mine):
                mine.append((x, y))
                lab.append((x, y, n, int(ang == -90), ang))
    return lab


def data():
    r = random.Random(21)
    meta = json.load(open(CA + 'summer_meta.json'))
    wmeta = json.load(open(CA + 'winter_meta.json'))
    water = np.array(Image.open(CA + 'summer_water.png').convert('L')) > 0

    drive = [e for e in ways if WID(e['tags']['highway'])]
    cars, buses, bikes = [], [], []
    COL = ['rose', 'sun', 'sky', 'snow', 'mint', 'grape']
    for (name, w, one), q in chains(drive):
        for part in clip(q):
            if length(part) < 220:
                continue
            dirs = [part] if one else [part, part[::-1]]
            for d in dirs:
                path = simple(lane(d, 0 if one and w < 15 else w / 4 + .5))
                cars.append(dict(path=path, speed=r.randrange(18, 27), colour=r.choice(COL), street=name))
                if name in ('West Hastings Street', 'East Hastings Street', 'Granville Street', 'West Georgia Street',
                            'Main Street', 'Burrard Street') and length(part) > 500 and sum(b['street'] == name for b in buses) < 2:
                    buses.append(dict(path=path, speed=14, street=name))
    cyc = [e for e in ways if e['tags']['highway'] in ('cycleway', 'path') and e['tags'].get('name')]
    for (name, w, one), q in chains(cyc):
        for part in clip(q):
            if length(part) > 320:
                bikes.append(dict(path=simple(part), speed=8, street=name))
    bikes.sort(key=lambda b: -length(b['path']))
    bikes = bikes[:14]

    # boats: hand-laid loops, checked against the rendered open water
    BOATS = [
        ('boat.ferry.gold', 7, [(595, 2041), (488, 2060), (340, 1979), (298, 1878), (405, 1859), (553, 1940)]),
        ('boat.ferry.teal', 7, [(398, 2057), (293, 2047), (176, 1931), (165, 1826), (270, 1836), (387, 1952)]),
        ('boat.sail', 5, [(432, 2187), (357, 2138), (269, 2001), (255, 1912), (330, 1961), (418, 2098)]),
        ('boat.sail', 5, [(1420, 130), (1540, 260), (1560, 420), (1470, 390), (1390, 260)]),
        ('boat.tug', 4, [(1300, 60), (1560, 80), (1570, 160), (1360, 170)]),
        ('boat.sail', 5, [(1470, 760), (1560, 860), (1570, 1020), (1500, 960), (1420, 830)]),
    ]
    boats, bad = [], []
    for sp, speed, path in BOATS:
        hit = []
        for a, b in zip(path, path[1:] + path[:1]):
            n = int(math.dist(a, b) // 4) + 1
            for k in range(n):
                x, y = a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n
                box = water[max(int(y) - 7, 0):int(y) + 8, max(int(x) - 11, 0):int(x) + 12]
                if box.mean() < .93:
                    hit.append((int(x), int(y)))
        if hit:
            bad.append((sp, len(hit), hit[:6]))
        boats.append(dict(sprite=sp, speed=speed, path=[list(p) for p in path], loop=True))
    print('boat paths touching land:', bad or 'none')

    def curve(a, b, c, n=16):
        return [[round((1 - t) ** 2 * a[0] + 2 * t * (1 - t) * b[0] + t * t * c[0]),
                 round((1 - t) ** 2 * a[1] + 2 * t * (1 - t) * b[1] + t * t * c[1])] for t in (i / n for i in range(n + 1))]
    birds = [curve((-20, 1900), (520, 1700), (900, 2280)), curve((1620, 300), (1100, 600), (1620, 1100)),
             curve((-20, 520), (800, 380), (1620, 700)), curve((300, 2280), (500, 1500), (-20, 1100)),
             curve((1620, 1500), (1000, 1100), (600, -20))]

    live = dict(
        size=[W, H], sprites='props.json', max_cars=12,
        how=dict(cars='sprite car.<colour>.e|n|s by travel direction; west = car.<colour>.e mirrored; anchor = point on path',
                 buses='bus.e|n|s, same rule', bikes='bike.e, mirrored when heading west; ride the path there and back',
                 boats='closed loops; mirror when heading west', seaplane='one pass every interval_s; climb after takeoff_at',
                 trees='[x,y,sprite] unhidden trees only: overlay frame 1 at this anchor to sway',
                 water='overlay water_0..3 at 1 fps (day and winter); water_mask.png is white where water is visible',
                 lights='lights.png holds every lit pixel: reveal it in random patches as dusk falls'),
        cars=cars, buses=buses, bikes=bikes, boats=boats,
        seaplane=dict(sprite='seaplane.e', parked_sprite='seaplane.moored.e', path=[[1268, 200], [1320, 222], [1390, 230], [1470, 205], [1540, 140], [1598, 70]],
                      speed=40, interval_s=90, takeoff_at=3),
        birds=dict(sprite='bird', speed=30, every_s=[20, 40], paths=birds),
        smoke=dict(sprite='smoke', points=meta['smoke']),
        steam=dict(sprite='steam', points=meta['steam']),
        fountains=dict(sprite='fountain', points=meta['fountains']),
        lamps=meta['lamps'],
        trees=[[x, y, n] for x, y, n in meta['trees']],
        trees_winter=[[x, y, n] for x, y, n in wmeta['trees']],
    )
    json.dump(live, open(HERE + '/live.json', 'w'), separators=(',', ':'))

    route = [list(P_(*p)) for p in json.load(open(SCRATCH + '/candy/routes.json'))['Vancouver']]
    spots = [list(P_(*p)) for p in [(-123.10889, 49.28438), (-123.10409, 49.28339), (-123.10478, 49.28044), (-123.1082, 49.2812)]]
    cafes = []
    for n in FEATURED_CAFES:
        hit = [p for p in POI if p['name'] == n and p['cls'] == 'cafe']
        if hit:
            p = min(hit, key=lambda p: math.dist(P_(p['lon'], p['lat']), STEAM_XY))
            x, y = P_(p['lon'], p['lat'])
            cafes.append(dict(name=n, x=x, y=y, patio=meta['patios'].get(n), lon=p['lon'], lat=p['lat']))
        else:
            print('cafe not found:', n)

    def lm(i, name, key=None, xy=None, label_dy=-30):
        x, y = xy or P_(*LANDMARK_LL[key or i])
        return dict(id=i, name=name, x=int(x), y=int(y), label_y=int(y + label_dy))
    landmarks = [
        lm('steamclock', 'Gastown Steam Clock', label_dy=-46),
        lm('bcplace', 'BC Place', xy=(BC.centre[0], BC.centre[1] - BC.z), label_dy=0),
        lm('scienceworld', 'Science World', xy=(SCIENCE_XY[0] - 4, SCIENCE_XY[1] - 16), label_dy=-34),
        lm('canadaplace', 'Canada Place', xy=(1300, 540), label_dy=-52),
        lm('lookout', 'Harbour Centre Lookout', xy=(LOOKOUT.centre[0], LOOKOUT.centre[1] - LOOKOUT.z), label_dy=-24),
        lm('suntower', 'Sun Tower', xy=(SUNTOWER.centre[0], SUNTOWER.centre[1] - SUNTOWER.z), label_dy=-26),
        lm('marine', 'Marine Building', xy=(MARINE.centre[0], MARINE.centre[1] - MARINE.z), label_dy=-28),
        lm('garden', 'Dr. Sun Yat-Sen Classical Chinese Garden', xy=PAVILION_XY, label_dy=-24),
        lm('convention', 'Vancouver Convention Centre', xy=(CONVENTION.centre[0], CONVENTION.centre[1] - CONVENTION.z), label_dy=0),
    ]
    parks, seen = [], set()
    for e in ELS:
        t = e.get('tags', {})
        if e['type'] == 'way' and t.get('leisure') == 'park' and t.get('name') and t['name'] not in seen:
            q = pts(e)
            x, y = sum(a for a, _ in q) // len(q), sum(b for _, b in q) // len(q)
            xs, ys = [a for a, _ in q], [b for _, b in q]
            if 40 < x < W - 40 and 40 < y < H - 20 and (max(xs) - min(xs)) * (max(ys) - min(ys)) > 1500:
                seen.add(t['name']); parks.append([x, y, t['name']])
    out = dict(
        W=W, H=H, turn=TH,
        projection=dict(clat=CLA, clon=CLO, m_per_deg_lon=KX, m_per_deg_lat=KY, origin=[OX, OY],
                        note='x=(lon-clon)*m_per_deg_lon, y=(clat-lat)*m_per_deg_lat, then rotate by -turn degrees, add origin'),
        images=dict(day='day.png', dusk='dusk.png', night='night.png', winter='winter.png', lights='lights.png', lights_winter='lights_winter.png',
                    water=['water_0.png', 'water_1.png', 'water_2.png', 'water_3.png'], water_mask='water_mask.png'),
        names=labels(), parks=parks, route=route, spots=spots, cafes=cafes, landmarks=landmarks,
        label_style=dict(font='Jersey 15', fallback_font='Unifont', size_pt=18, fill='paper.white', stroke='ink.0',
                         stroke_pt=4, road_mask='road_mask.png',
                         note='screen-space text above the fog, turned to names[4] degrees; every anchor keeps the whole '
                              'name on the road at k=6 (re-check road_mask at other zooms); show at most one per name per '
                              'screen, only where explored, and never under chrome, markers or the player'),
        fog=dict(reference='fog.py', atlas='fog_clouds.png', atlas_meta='fog_clouds.json', base=['earth.1', 228],
                 layers=[dict(name='back', drift_px_per_s=1), dict(name='top', drift_px_per_s=2)],
                 edge_radius_px=[3, 12], reveal_radius_m=dict(walk=48, run=48, cycle=40), night_tint_strength=.8),
        lamp_pool=dict(night=[[13, 6.5], [7, 3.5]], dusk=[[8, 4]], note='baked into night.png and dusk.png; bare ground only'),
        markers=dict(screen_px_per_marker_px_at_3x=6, hit_pt=48, note='fixed screen size: never scale markers with the map'),
        credit='Map data (c) OpenStreetMap contributors (ODbL); building footprints City of Vancouver open data; '
               'places via OpenFreeMap (c) OpenMapTiles')
    json.dump(out, open(HERE + '/data.json', 'w'), separators=(',', ':'), ensure_ascii=False)
    print('cars', len(cars), 'buses', len(buses), 'bikes', len(bikes), 'trees', len(live['trees']), 'lamps', len(live['lamps']),
          'smoke', len(meta['smoke']), 'names', len(out['names']), 'parks', len(parks), 'cafes', len(cafes))
    for f in ('live.json', 'data.json'):
        print(f, f'{os.path.getsize(HERE + "/" + f) / 1024:.0f} KB')


if __name__ == '__main__':
    {'images': images, 'data': data}[sys.argv[1]]()
