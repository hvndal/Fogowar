"""Projection and source data shared by world.py, buildings.py and export.py. World pixels are map metres,
turned by TH degrees. The origin keeps the prototype's frame (1600x1900, centred on CLA/CLO) so the sample
route and story spots keep the same coordinates; the canvas is only extended downwards to reach False Creek."""
import json, math, collections, zlib, os
import numpy as np
from PIL import Image, ImageFilter

SCRATCH = '/tmp/claude-0/s/984647716677/scratchpad'
GEO = SCRATCH + '/geo/'
HERE = os.path.dirname(os.path.abspath(__file__))
CLA, CLO = 49.2828, -123.1125
KX, KY = 111320 * math.cos(math.radians(CLA)), 111200
W, H = 1600, 2260
OX, OY = 800, 950

ELS = json.load(open(GEO + 'osm.json'))['elements']


def XY(lo, la):
    return ((lo - CLO) * KX, (CLA - la) * KY)


# dominant street direction
_hist = collections.Counter()
for e in ELS:
    if e['type'] == 'way' and e.get('tags', {}).get('highway') in ('residential', 'secondary', 'tertiary'):
        q = [XY(p['lon'], p['lat']) for p in e['geometry']]
        for a, b in zip(q, q[1:]):
            if math.dist(a, XY(-123.118, 49.283)) < 450:
                _hist[round(math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))) % 90] += math.dist(a, b)
TH = max(_hist, key=lambda k: _hist[k - 1] + _hist[k] + _hist[k + 1])
TH = TH if TH < 45 else TH - 90
_c, _s = math.cos(math.radians(-TH)), math.sin(math.radians(-TH))


def P_(lo, la):
    x, y = XY(lo, la)
    return (round(x * _c - y * _s + OX), round(x * _s + y * _c + OY))


def inverse(px, py):
    u, v = px - OX, py - OY
    return (CLO + (u * _c + v * _s) / KX, CLA - (-u * _s + v * _c) / KY)


def WID(h):
    return {'motorway': 20, 'trunk': 20, 'primary': 20, 'secondary': 17, 'tertiary': 15, 'residential': 11,
            'unclassified': 11}.get(h, 0)


def water_mask(ponds):
    """coastline mask (gen/data.png) sampled back into world pixels, plus the ponds drawn in OSM"""
    big = json.load(open(SCRATCH + '/gen/meta.json'))
    D = np.array(Image.open(SCRATCH + '/gen/data.png'))[:big['H'], :, 0] == 0
    LA0, LA1, LO0, LO1 = big['b']
    src = Image.fromarray((D * 255).astype('uint8'))
    sm = np.array(src.resize((big['W'] * 4, big['H'] * 4), Image.BILINEAR).filter(ImageFilter.GaussianBlur(5)))
    yy, xx = np.mgrid[0:H, 0:W]
    lo, la = inverse(xx, yy)
    ix = (lo - LO0) / (LO1 - LO0) * big['W']
    iy = (LA1 - la) / (LA1 - LA0) * big['H']
    water = sm[np.clip((iy * 4).astype(int), 0, sm.shape[0] - 1), np.clip((ix * 4).astype(int), 0, sm.shape[1] - 1)] > 127
    return water | ponds


class Building:
    def __init__(self, i, h, rooftype, q, crc):
        self.i, self.h, self.rooftype, self.q, self.crc = i, h, rooftype or 'Flat', q, crc
        self.z = int(5 + min(h, 110) * .34)
        xs, ys = [x for x, _ in q], [y for _, y in q]
        self.x0, self.x1, self.y0, self.y1 = min(xs), max(xs), min(ys), max(ys)
        self.centre = ((self.x0 + self.x1) / 2, (self.y0 + self.y1) / 2)
        self.area = abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(q, q[1:] + q[:1]))) / 2


BUILDINGS = []
for i, f in enumerate(json.load(open(GEO + 'bld.json'))['features']):
    ge = f['geometry']
    h = f['properties'].get('hgt_agl') or 0
    if not ge or h < 3:
        continue
    for r in ([ge['coordinates']] if ge['type'] == 'Polygon' else ge['coordinates']):
        q = [P_(*p) for p in r[0]]
        if len(q) > 3 and q[0] == q[-1]:
            q = q[:-1]
        if any(-40 < x < W + 40 and -40 < y < H + 80 for x, y in q):
            crc = zlib.crc32(f'{r[0][0][0]:.6f},{r[0][0][1]:.6f}'.encode())
            BUILDINGS.append(Building(i, h, f['properties'].get('rooftype'), q, crc))
BUILDINGS.sort(key=lambda b: (b.y1, b.i))


def pick(lon, lat, radius, score):
    """the building near a real coordinate that scores highest (area for halls, height for towers)"""
    x, y = P_(lon, lat)
    near = [b for b in BUILDINGS if math.dist(b.centre, (x, y)) < radius]
    return max(near, key=score) if near else None


def inside(p, poly):
    x, y = p
    hit = False
    for (ax, ay), (bx, by) in zip(poly, poly[1:] + poly[:1]):
        if (ay > y) != (by > y) and x < ax + (bx - ax) * (y - ay) / (by - ay):
            hit = not hit
    return hit


# real places the artwork is anchored to (lon, lat)
LANDMARK_LL = {
    'steamclock': (-123.10889, 49.28438), 'bcplace': (-123.1120, 49.2768), 'scienceworld': (-123.1038, 49.2734),
    'canadaplace': (-123.1111, 49.2888), 'lookout': (-123.1120, 49.2846), 'suntower': (-123.10846, 49.28099),
    'marine': (-123.1172, 49.2874), 'garden': (-123.1038, 49.2797),
}
STEAM_XY = P_(*LANDMARK_LL['steamclock'])
BC = pick(*LANDMARK_LL['bcplace'], 120, lambda b: b.area)
SPHERE = pick(*LANDMARK_LL['scienceworld'], 70, lambda b: b.h)
SCIENCE_XY = (int(SPHERE.centre[0]), int(SPHERE.centre[1]))
LOOKOUT = pick(*LANDMARK_LL['lookout'], 60, lambda b: b.h)
SUNTOWER = pick(*LANDMARK_LL['suntower'], 40, lambda b: b.h)
SUNTOWER_XY = (int(SUNTOWER.centre[0]), int(SUNTOWER.centre[1]))
MARINE = pick(*LANDMARK_LL['marine'], 45, lambda b: b.h)
# the convention centre's west building: the real one carries a meadow on its roof
CONVENTION = pick(-123.1163, 49.2891, 130, lambda b: b.area)
PIER_AREA = [(1140, 420), (1620, 640), (1610, 705), (1120, 562)]
PAVILION_XY = (984, 1640)
SEAPLANES = [(1256, 146), (1252, 262), (1300, 204)]
# (shore anchor, heading, length): small marinas in sheltered water
DOCKS = [((1090, 196), (1, 0), 62), ((1180, 872), (1, 0), 58), ((48, 1640), (0, 1), 66), ((150, 1650), (0, 1), 84),
         ((330, 1745), (0, 1), 60)]

RAIL = json.load(open(HERE + '/cache/rail.json'))
POI = json.load(open(HERE + '/cache/poi.json'))

# independent cafes from OpenStreetMap that the app names on the map (chains left out)
FEATURED_CAFES = ['Trees Organic Coffee', 'Timbertrain Coffee Roasters', 'Revolver', 'Nelson the Seagull',
                  'Buro Coffee Bar', "L'Apres Midi Patisserie", 'Prado', 'Catfé']
