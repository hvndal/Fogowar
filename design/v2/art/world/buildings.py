"""3/4-view buildings and the landmarks that sit on real footprints. Light comes from the upper left.
Each painter returns an item dict: img (RGBA), em (stays lit after dark), night (replacement colours after dark),
x, y (paste position), key (depth = base y), smoke (chimney points)."""
import math, random
import numpy as np
from PIL import Image, ImageDraw
import pix
from geo import *

P = pix.palette()
C = P.rgb
SEASON, SIDE, ASPH = 'summer', None, None


def init(season, side, asphalt):
    global SEASON, SIDE, ASPH
    SEASON, SIDE, ASPH = season, side, asphalt


LOW = [dict(roof='rose.mid', wall='rose.lo', hi='rose.hi', tex='rose.hi', awn=('gold.mid', 'paper.cream')),
       dict(roof='orange.mid', wall='orange.lo', hi='orange.hi', tex='orange.hi', awn=('teal.mid', 'paper.cream')),
       dict(roof='violet.mid', wall='violet.lo', hi='violet.hi', tex='violet.hi', awn=('gold.mid', 'paper.white')),
       dict(roof='teal.mid', wall='teal.lo', hi='water.shine', tex='teal.lo', awn=('rose.mid', 'paper.cream')),
       dict(roof='gold.lo', wall='gold.deep', hi='gold.mid', tex='gold.mid', awn=('rose.mid', 'paper.white')),
       dict(roof='blue.hi', wall='blue.mid', hi='glass.mid', tex='blue.mid', awn=('orange.vivid', 'paper.cream'))]
TALL = [dict(roof='mist.hi', wall='mist.lo', hi='paper.white'),
        dict(roof='water.sky', wall='glass.lo', hi='paper.white'),
        dict(roof='earth.1', wall='sand.deep', hi='paper.white'),
        dict(roof='mist.hi', wall='glass.mid', hi='paper.white')]
SCIENCE = dict(roof='paper.white', wall='glass.mid', hi='mist.hi', awn=('water.hi', 'paper.white'))
GARDEN = dict(roof='stone.mid', wall='mist.hi', hi='stone.hi', awn=('rose.mid', 'paper.cream'))


def shift(m, dx, dy):
    out = np.zeros_like(m)
    h, w = m.shape
    out[max(dy, 0):h + min(dy, 0), max(dx, 0):w + min(dx, 0)] = m[max(-dy, 0):h + min(-dy, 0), max(-dx, 0):w + min(-dx, 0)]
    return out


def erode4(m):
    return m & shift(m, 1, 0) & shift(m, -1, 0) & shift(m, 0, 1) & shift(m, 0, -1)


def ring4(m):
    return ~m & (shift(m, 1, 0) | shift(m, -1, 0) | shift(m, 0, 1) | shift(m, 0, -1))


def pmask(w, h, pts):
    im = Image.new('L', (w, h), 0)
    ImageDraw.Draw(im).polygon([(float(x), float(y)) for x, y in pts], fill=255)
    return np.array(im) > 0


def lmask(w, h, pts, width=1):
    im = Image.new('L', (w, h), 0)
    ImageDraw.Draw(im).line([(float(x), float(y)) for x, y in pts], fill=255, width=width)
    return np.array(im) > 0


class Spr:
    """a small canvas with its own lit-window and night-colour layers"""

    def __init__(self, w, h):
        self.w, self.h = w, h
        self.rgb = np.zeros((h, w, 3), np.uint8)
        self.a = np.zeros((h, w), bool)
        self.em = np.zeros((h, w), bool)
        self.nm = np.zeros((h, w), bool)
        self.nc = np.zeros((h, w, 3), np.uint8)

    def fill(self, m, name, em=False, night=None):
        self.rgb[m] = C(name)
        self.a |= m
        self.em[m] = em
        self.nm[m] = night is not None
        if night is not None:
            self.nc[m] = C(night)

    def rect(self, x, y, w, h, name, ink=True, em=False, night=None):
        x, y = int(x), int(y)
        if ink:
            m = np.zeros((self.h, self.w), bool)
            m[max(y - 1, 0):y + h + 1, max(x, 0):x + w] = True
            m[max(y, 0):y + h, max(x - 1, 0):x + w + 1] = True
            self.fill(m, 'ink.0' if ink is True else ink)
        m = np.zeros((self.h, self.w), bool)
        m[max(y, 0):y + h, max(x, 0):x + w] = True
        self.fill(m, name, em, night)

    def outline(self):
        self.fill(ring4(self.a), 'ink.0')

    def item(self, x, y, key, smoke=()):
        im = np.dstack([self.rgb, (self.a * 255).astype(np.uint8)])
        night = np.dstack([self.nc, (self.nm * 255).astype(np.uint8)])
        night[~self.nm] = 0
        return dict(img=Image.fromarray(im), em=Image.fromarray((self.em * 255).astype(np.uint8)),
                    night=Image.fromarray(night), x=int(x), y=int(y), key=key, smoke=list(smoke))


def faces_of(base):
    """visible walls (outward normal points down the screen), back to front: (a, b, nx, ny)"""
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(base, base[1:] + base[:1]))
    out = []
    for a, b in zip(base, base[1:] + base[:1]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dy)
        if L < 1:
            continue
        nx, ny = (dy / L, -dx / L) if area > 0 else (-dy / L, dx / L)
        if ny > .08:
            out.append((a, b, nx, ny))
    out.sort(key=lambda f: max(f[0][1], f[1][1]))
    return out


def walls(s, base, z, faces):
    """extrude the footprint; return per-face pixel masks with face coordinates u (along) and v (up)"""
    sil = np.zeros((s.h, s.w), bool)
    fid = Image.new('I', (s.w, s.h), 0)
    d = ImageDraw.Draw(fid)
    im = Image.new('L', (s.w, s.h), 0)
    dd = ImageDraw.Draw(im)
    for k in range(z + 1):
        dd.polygon([(x, y - k) for x, y in base], fill=255)
    sil = np.array(im) > 0
    for i, (a, b, _, _) in enumerate(faces, 1):
        d.polygon([a, b, (b[0], b[1] - z), (a[0], a[1] - z)], fill=i)
    fid = np.array(fid)
    Y, X = np.mgrid[0:s.h, 0:s.w]
    out = []
    for i, (a, b, nx, ny) in enumerate(faces, 1):
        m = fid == i
        width = abs(b[0] - a[0])
        if not m.any():
            continue
        if width < 1:
            out.append((m, X * 0, X * 0, 0, a, b, nx, ny))
            continue
        u = X - min(a[0], b[0])
        v = np.round(a[1] + (b[1] - a[1]) * (X - a[0]) / (b[0] - a[0])).astype(int) - Y
        out.append((m, u, v, width, a, b, nx, ny))
    return sil, out


def corners(s, faces, z, tone):
    """mark the vertical edge wherever two walls meet at an angle (inner line: ramp tone, not ink)"""
    ends = {}
    for a, b, nx, ny in faces:
        for p in (a, b):
            ends.setdefault(p, []).append(math.atan2(ny, nx))
    for (x, y), ang in ends.items():
        if len(ang) == 1 or max(ang) - min(ang) > .45:
            if 0 <= x < s.w:
                m = np.zeros((s.h, s.w), bool)
                m[max(y - z, 0):y + 1, x] = True
                s.fill(m & s.a, tone)


def shoplit(mid, n, ox, oy):
    x, y = int(mid[0] + ox + n[0] * 7), int(mid[1] + oy + n[1] * 7)
    return 0 <= x < W and 0 <= y < H and bool(SIDE[y, x] or ASPH[y, x])


def building(b, ramp=None):
    rnd = random.Random(b.crc)
    tall = b.h > 24
    z = b.z
    R = ramp or (TALL if tall else LOW)[b.crc % (len(TALL) if tall else len(LOW))]
    PL, PT = 4, 18
    s = Spr(b.x1 - b.x0 + 2 * PL + 1, b.y1 - b.y0 + z + PT + 5)
    base = [(x - b.x0 + PL, y - b.y0 + z + PT) for x, y in b.q]
    top = [(x, y - z) for x, y in base]
    ox, oy = b.x0 - PL, b.y0 - z - PT
    faces = faces_of(base)
    sil, fs = walls(s, base, z, faces)
    s.fill(sil, R['wall'])
    X = np.arange(s.w)[None, :].repeat(s.h, 0)
    glassy = tall and R['roof'] in ('water.sky', 'paper.white', 'mist.hi')
    for fi, (m, u, v, width, a, c, nx, ny) in enumerate(fs):
        lit = nx < -.45
        s.fill(m, R['roof'] if lit else R['wall'])
        if width < 5:
            continue
        inner = m & (u >= 2) & (u < width - 1)
        hsh = (u // 4 * 31 + v // 5 * 17 + b.crc + fi * 7)
        if tall:
            win = inner & (v % 5 >= 1) & (v % 5 <= 3) & (u % 4 >= 1) & (u % 4 <= 2) & (v >= 6) & (v < z - 1)
            on = win & (hsh % 5 == 0)
            s.fill(win & ~on, 'blue.lo')
            s.fill(on, 'gold.hi', em=True)
            later = win & ~on & (((u // 4) * 13 + (v // 5) * 29 + b.crc // 7 + fi) % 5 < 2)
            s.nm[later] = True
            s.nc[later] = C('gold.hi')
            if glassy and width >= 8 and z > 12:                         # sky caught in one corner
                glint = m & (((u == 2) & (v == z - 4)) | ((u == 3) & (v == z - 3)) | ((u == 4) & (v == z - 2)))
                s.fill(glint, 'paper.white')
            if z > 12:                                                   # lobby
                s.fill(m & (v >= 1) & (v <= 4), 'ink.1', night='gold.deep')
                door = m & (u >= width // 2 - 2) & (u <= width // 2 + 2) & (v >= 1) & (v <= 3)
                s.fill(door, 'paper.cream', em=True)
                s.fill(m & (v == 5), R['hi'])
        else:
            mid = ((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)
            shop = z >= 8 and width >= 9 and shoplit(mid, (nx, ny), ox, oy)
            if shop:
                A, B = R.get('awn', ('rose.mid', 'paper.cream')) if (b.crc + fi) % 3 else ('mint.mid', 'paper.cream')
                glass = inner & (v >= 1) & (v <= 3)
                s.fill(glass, 'glass.mid', night='gold.mid')
                s.fill(glass & ((u - v) % 9 == 0), 'paper.white', night='gold.hi')
                s.fill(glass & (u % 9 == 0), 'ink.1')
                door = inner & (u % 19 >= 6) & (u % 19 <= 8) & (v >= 1) & (v <= 3)
                s.fill(door, 'earth.6')
                s.fill(door & (u % 19 == 8) & (v == 2), 'gold.mid', em=True)
                awn = m & (u >= 1) & (u < width) & (v >= 4) & (v <= 5)
                s.fill(awn & (u % 4 < 2), A)
                s.fill(awn & (u % 4 >= 2), B)
                s.fill(m & (u >= 1) & (v == 3) & (u % 4 == 1) & (u < width - 1), A)    # scalloped hem
                s.fill(m & (u >= 1) & (v == 6) & (u < width), 'ink.0')
                if z >= 11:
                    up = inner & (v >= 8) & (v <= min(z - 2, 9)) & (u % 6 >= 2) & (u % 6 <= 3)
                    s.fill(up, 'gold.hi', em=True)
            else:
                win = inner & (v % 7 >= 3) & (v % 7 <= 4) & (v >= 3) & (v < z - 1) & (u % 6 >= 2) & (u % 6 <= 3)
                s.fill(win, 'gold.hi', em=True)
                if width > 12 and (b.crc + fi) % 2:
                    door = m & (u >= 4) & (u <= 6) & (v >= 1) & (v <= 4)
                    s.fill(door, 'earth.7')
    corners(s, faces, z, R['wall'])

    # ---- roof
    rm = pmask(s.w, s.h, top)
    s.fill(rm, R['roof'])
    edge = rm & ~erode4(rm)
    inner = rm & ~edge
    core = erode4(erode4(inner))
    pitched = b.rooftype == 'Pitched' and not tall and b.area < 1700 and b.h <= 20 and ramp is None
    Y, X = np.mgrid[0:s.h, 0:s.w]
    smoke = []
    striped = not tall and b.crc % 3 == 0                               # about one low roof in three

    def spot(mask, w, h):
        """a top-left corner where a w*h object fits inside mask"""
        ys, xs = np.nonzero(mask)
        if not len(ys):
            return None
        for _ in range(14):
            i = rnd.randrange(len(ys))
            x, y = int(xs[i]) - w // 2, int(ys[i]) - h // 2
            if 1 <= x and x + w + 1 < s.w and 1 <= y and y + h + 1 < s.h and mask[y:y + h, x:x + w].all():
                return x, y
        return None

    def snowcap(x, y, w):
        if SEASON == 'winter':
            s.rect(x, y, w, 1, 'paper.white', ink=False)

    if pitched:
        e = max(zip(top, top[1:] + top[:1]), key=lambda e: math.dist(*e))
        ang = math.atan2(e[1][1] - e[0][1], e[1][0] - e[0][0])
        ux, uy = math.cos(ang), math.sin(ang)
        pu = [x * ux + y * uy for x, y in top]
        pv = [-x * uy + y * ux for x, y in top]
        if max(pv) - min(pv) > max(pu) - min(pu):
            ux, uy, pu, pv = -uy, ux, pv, [-(x * ux + y * uy) for x, y in top]
        cu, cv = (max(pu) + min(pu)) / 2, (max(pv) + min(pv)) / 2
        along = X * ux + Y * uy - cu
        perp = -X * uy + Y * ux - cv
        lit_side = perp < 0 if (uy - ux) < 0 else perp >= 0              # the slope facing up-left
        s.fill(rm & lit_side, R['roof'])
        s.fill(rm & ~lit_side, R['wall'])
        if striped:
            rows = (np.round(np.abs(perp)) % 4 == 0) & (np.abs(perp) > 2)
            s.fill(inner & lit_side & rows, R.get('tex', R['hi']))
        s.fill(inner & (np.abs(perp) < .8), R['hi'])
        if b.crc % 3 and core.any():
            half = (max(pu) - min(pu)) / 2
            t = half * .55 * (1 if b.crc % 2 else -1)
            cx_ = ux * (cu + t) - uy * cv
            cy_ = uy * (cu + t) + ux * cv
            x, y = int(cx_) - 2, int(cy_) - 5
            if 1 <= x < s.w - 5 and 1 <= y < s.h - 6 and rm[min(y + 5, s.h - 1), x + 2]:
                s.rect(x, y, 4, 5, 'earth.5', ink='earth.7')
                s.rect(x, y, 4, 1, 'earth.4', ink=False)
                s.rect(x + 3, y + 1, 1, 4, 'earth.6', ink=False)
                snowcap(x, y, 4)
                if b.crc % 4 == 1:
                    smoke.append((ox + x + 2, oy + y - 1))
    else:
        style = b.crc % 5
        if not tall:
            if striped:                                     # low contrast, broken ribs
                rows = ((Y - (b.crc % 5)) % 5 == 0) & ((X + (Y // 5) * 4) % 13 < 9)
                s.fill(inner & rows, R.get('tex', R['hi']))
            else:                                           # flat, with a few small clusters
                seed = erode4(core) & (((X * 7 + Y * 13 + (X // 5) * (Y // 3) + b.crc) % 83) == 0)
                s.fill((seed | shift(seed, 1, 0)) & core, R.get('tex', R['hi']))
                s.fill(shift(seed, 0, 1) & core, R['wall'])
            if style == 4 and b.area > 400:
                s.fill(erode4(inner) & ~erode4(erode4(inner)), R.get('tex', R['hi']))
        elif min(b.x1 - b.x0, b.y1 - b.y0) >= 14:                      # on a sliver the inner ring is just noise
            s.fill(erode4(inner) & ~erode4(erode4(inner)), R['wall'])
        if not tall and b.area > 1500:
            e = max(zip(top, top[1:] + top[:1]), key=lambda e: math.dist(*e))
            ang = math.atan2(e[1][1] - e[0][1], e[1][0] - e[0][0])
            along = np.round(X * math.cos(ang) + Y * math.sin(ang)).astype(int) + b.crc % 17
            seam = inner & (along % 34 == 0)
            s.fill(inner & ((along // 34) % 2 == 1) & ~seam, R['roof'])          # every other bay is plain
            s.fill(seam, R['wall']); s.fill(shift(seam, 1, 0) & inner, R['hi'])
            across = np.round(-X * math.sin(ang) + Y * math.cos(ang)).astype(int)
            strip = erode4(erode4(core)) & ((along // 34) % 2 == 1) & (along % 34 >= 8) & (along % 34 <= 26) & (across % 14 < 3)
            s.fill(ring4(strip) & inner, R['wall'])
            s.fill(strip, 'glass.mid', night='gold.lo')
            s.fill(strip & (along % 5 == 0), 'mist.hi', night='gold.mid')
        # roof furniture: sparse and tonal, so nothing up here looks collectable
        room = erode4(erode4(core))
        lo = R['wall']
        todo = []
        if tall:
            if b.x1 - b.x0 > 20 and b.y1 - b.y0 > 20:
                todo.append('box')
            if rnd.random() < .45:
                todo.append(rnd.choice(['ac', 'ac', 'skylight', 'hatch']))
        else:
            if b.area > 170 and rnd.random() < .34:
                todo.append(rnd.choice(['ac', 'skylight', 'tank', 'hatch', 'hatch', 'ac', 'skylight']))
            if b.area > 1800:
                todo += ['skylight', 'ac']
        for what in todo:
            if what == 'box':
                p = spot(room, 10, 8)
                if p:
                    x, y = p
                    s.rect(x, y, 10, 8, R['roof'], ink=lo)
                    s.rect(x, y, 10, 1, R['hi'], ink=False)
                    s.rect(x, y + 5, 10, 3, lo, ink=False)
                    snowcap(x, y, 10)
                    room &= ~pmask(s.w, s.h, [(x - 2, y - 2), (x + 12, y - 2), (x + 12, y + 10), (x - 2, y + 10)])
                continue
            size = {'ac': (5, 4), 'skylight': (9, 5), 'tank': (9, 13), 'garden': (13, 10), 'hatch': (5, 5),
                    'pad': (13, 13)}.get(what)
            p = spot(room, *size)
            if not p:
                continue
            x, y = p
            if what == 'ac':
                s.rect(x, y, 5, 4, R['roof'], ink=lo); s.rect(x, y, 5, 1, R['hi'], ink=False); s.rect(x, y + 3, 5, 1, lo, ink=False)
                snowcap(x, y, 5)
            elif what == 'skylight':
                for k in (0, 5):
                    s.rect(x + k, y, 4, 5, 'glass.mid', ink=lo, night='gold.lo'); s.rect(x + k, y, 1, 2, 'mist.hi', ink=False)
            elif what == 'hatch':
                s.rect(x, y, 5, 5, R['roof'], ink=lo); s.rect(x, y, 5, 1, R['hi'], ink=False); s.rect(x, y + 3, 5, 2, lo, ink=False)
                snowcap(x, y, 5)
            elif what == 'tank':                                        # wooden water tower, old-town roofs
                for k in (1, 7):
                    s.rect(x + k, y + 9, 1, 4, 'earth.7', ink=False)
                s.rect(x, y + 3, 9, 7, 'earth.5', ink='earth.7')
                s.rect(x + 1, y + 3, 2, 7, 'earth.4', ink=False); s.rect(x + 7, y + 3, 2, 7, 'earth.6', ink=False)
                s.rect(x, y + 5, 9, 1, 'earth.7', ink=False)
                cone = pmask(s.w, s.h, [(x - 1, y + 3), (x + 4, y - 1), (x + 9, y + 3)])
                s.fill(cone, 'earth.6'); s.fill(ring4(cone) & (Y <= y + 3), 'earth.7')
                snowcap(x + 3, y, 3)
            elif what == 'garden':
                leaf = P.data['seasons'][SEASON]['ground']
                s.rect(x, y, 13, 10, lo, ink=False)
                s.rect(x + 1, y + 1, 11, 8, leaf.get('leaf.lo', 'leaf.lo'), ink=False)
                for k, (dx, dy) in enumerate(((2, 2), (7, 4), (3, 6))):
                    s.rect(x + dx, y + dy, 3, 2, leaf.get('leaf.deep', 'leaf.deep'), ink=False)
            elif what == 'pad':
                disc = (X - x - 6) ** 2 + (Y - y - 6) ** 2 <= 38
                s.fill(disc, R['hi']); s.fill(disc & ~erode4(disc), lo)
                s.fill((X - x - 6) ** 2 + (Y - y - 6) ** 2 == 16, lo)
                s.rect(x + 5, y + 5, 3, 3, lo, ink=False, night='rose.hi')
    # roof edge in the ramp's own tones: lit top-left, shaded bottom-right. Ink is for silhouettes.
    s.fill(edge, R['wall'])
    s.fill(edge & (~shift(rm, 0, 1) | ~shift(rm, 1, 0)), R['hi'])
    if SEASON == 'winter':
        snow_caps(s, inner, b.crc)
    s.outline()
    return s.item(ox, oy, b.y1, smoke)


def snow_caps(s, roof, seed):
    """a few fat drifts on the upwind side of a roof, leaving part of its colour showing"""
    ys, xs = np.nonzero(roof)
    if len(ys) < 6:
        return
    r = random.Random(seed)
    n = len(ys)
    rad = min(max(math.sqrt(n) * .27, 2.0), 11.0)
    im = Image.new('L', (s.w, s.h), 0)
    d = ImageDraw.Draw(im)
    order = np.argsort(xs + ys * 1.6 + np.random.default_rng(seed).random(n) * max(rad * 4, 6))
    picks, want = [], min(2 + n // 500, 6)
    for i in order:
        x, y = int(xs[i]), int(ys[i])
        if all(math.dist((x, y), q) > rad * 1.5 for q in picks):
            picks.append((x, y))
            a = rad * r.uniform(.75, 1.25)
            d.ellipse((x - a, y - a * .65, x + a, y + a * .65), fill=255)
            d.ellipse((x, y - a * .2, x + a * 1.5, y + a * .55), fill=255)
        if len(picks) >= want:
            break
    cap = (np.array(im) > 0) & roof
    s.fill(cap, 'paper.white')
    s.fill(cap & ~shift(cap, -1, -1) & erode4(roof), 'mist.hi')


# ---------------------------------------------------------------- landmarks
def stadium(b):
    """the big stadium: ribbed glass bowl, fabric roof with radial seams, a crown of leaning masts"""
    z = b.z
    PL, PT = 16, 30
    s = Spr(b.x1 - b.x0 + 2 * PL, b.y1 - b.y0 + z + PT + 8)
    base = [(x - b.x0 + PL, y - b.y0 + z + PT) for x, y in b.q]
    top = [(x, y - z) for x, y in base]
    faces = faces_of(base)
    sil, fs = walls(s, base, z, faces)
    s.fill(sil, 'glass.mid')
    X = np.arange(s.w)[None, :].repeat(s.h, 0)
    for m, u, v, width, a, c, nx, ny in fs:
        s.fill(m, 'glass.mid' if nx < .45 else 'glass.lo')
        s.fill(m & (X % 9 == 0) & (v > 5), 'paper.white', night='violet.hi')
        s.fill(m & (X % 9 == 1) & (v > 5), 'blue.hi', night='violet.mid')
        s.fill(m & (v >= z - 6) & (v <= z - 4), 'blue.lo', night='rose.hi')
        s.fill(m & (v >= 1) & (v <= 6), 'stone.hi')
        s.fill(m & (v >= 1) & (v <= 4) & (X % 14 >= 3) & (X % 14 <= 9), 'ink.1', night='gold.mid')
        s.fill(m & (v == 7), 'mist.hi')
    cx = sum(x for x, _ in top) / len(top)
    cy = (min(y for _, y in top) + max(y for _, y in top)) / 2
    cx = (min(x for x, _ in top) + max(x for x, _ in top)) / 2
    scale = lambda k: [(cx + (x - cx) * k, cy + (y - cy) * k) for x, y in top]
    rm = pmask(s.w, s.h, top)
    Y, X = np.mgrid[0:s.h, 0:s.w]
    wide = max(x for x, _ in top) - min(x for x, _ in top)
    deep = max(y for _, y in top) - min(y for _, y in top)
    ang = np.arctan2((Y - cy) * wide / max(deep, 1), X - cx)
    panel = np.floor((ang + math.pi) / (2 * math.pi) * 24).astype(int) % 24
    lum = np.cos((panel + .5) / 24 * 2 * math.pi - math.pi + .75 * math.pi)      # +1 faces the light (upper left)
    outer = rm & ~pmask(s.w, s.h, scale(.80))
    middle = rm & ~outer & ~pmask(s.w, s.h, scale(.60))
    crown_ = rm & ~outer & ~middle
    s.fill(outer, 'mist.hi')
    s.fill(outer & (lum > .55), 'paper.white')
    s.fill(outer & (lum < -.2), 'mist.mid')
    s.fill(outer & (lum < -.8), 'mist.lo')
    s.fill(middle, 'mist.hi')
    s.fill(middle & (lum > .25), 'paper.white')
    s.fill(crown_, 'mist.hi')
    s.fill(crown_ & (lum < -.3), 'paper.white')
    seam = (panel != np.roll(panel, 1, 1)) | (panel != np.roll(panel, 1, 0))           # one seam per fabric panel
    ring = outer | middle
    s.fill(seam & ring & (lum > .55), 'mist.hi')
    s.fill(seam & ring & (lum <= .55) & (lum > -.2), 'mist.mid')
    s.fill(seam & ring & (lum <= -.2), 'mist.lo')
    s.fill(lmask(s.w, s.h, scale(.80) + [scale(.80)[0]]) & rm, 'paper.white', night='violet.hi')
    s.fill(lmask(s.w, s.h, scale(.60) + [scale(.60)[0]]) & rm, 'mist.mid')
    hatch = pmask(s.w, s.h, scale(.40))
    s.fill(hatch, 'glass.mid')
    s.fill(hatch & ((np.abs(X - cx) < 1) | (np.abs(Y - cy) < 1) | (np.abs(np.abs(X - cx) - 22) < 1)), 'glass.lo')
    s.fill(hatch & (shift(~hatch, 0, 2) | shift(~hatch, 2, 0)), 'blue.hi')       # inner shade: it is an opening
    s.fill(ring4(hatch), 'paper.white')
    if SEASON == 'winter':
        s.fill(outer & (lum > -.2) & ~seam, 'paper.white')
    s.fill(rm & ~erode4(rm), 'ink.0')
    s.outline()
    # pylons: short, thick and standing on the rim (no hair-thin cables)
    per = []
    pts_ = top + [top[0]]
    total = sum(math.dist(a, c) for a, c in zip(pts_, pts_[1:]))
    n, acc, want = 20, 0, total / 40
    for a, c in zip(pts_, pts_[1:]):
        L = math.dist(a, c)
        while L and want <= acc + L:
            t = (want - acc) / L
            per.append((a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t))
            want += total / n
        acc += L
    glow = ['violet.hi', 'water.shine', 'rose.hi', 'gold.hi']
    for i, (x, y) in sorted(enumerate(per[:n]), key=lambda p: p[1][1]):
        dx, dy = x - cx, y - cy
        L = math.hypot(dx, dy) or 1
        x, y = int(x + dx / L * 1), int(y + dy / L * 1)
        foot = 9 if dy > deep * .12 else 3                              # front pylons run down the facade
        s.rect(x - 1, y - 8, 3, 8 + foot, 'mist.hi', night=glow[i % 4])
        s.rect(x + 1, y - 8, 1, 8 + foot, 'mist.mid', ink=False, night=glow[i % 4])
        s.rect(x - 1, y - 8, 3, 2, 'gold.mid', ink=False, night=glow[i % 4])
    return s.item(b.x0 - PL, b.y0 - z - PT, b.y1)


def geodesic(b, key):
    """the science museum's silver sphere with its triangle lattice and lights"""
    r = 28
    s = Spr(2 * r + 8, 2 * r + 16)
    cx = cy = r + 3
    Y, X = np.mgrid[0:s.h, 0:s.w]
    for dx in (-17, -7, 6, 16):                                          # steel legs
        s.rect(cx + dx, cy + r - 9, 2, 13, 'stone.hi')
    for dx in (-17, -7, 6, 16):
        s.rect(cx + dx - 2, cy + r + 3, 6, 2, 'stone.mid')
    nx, ny = (X - cx) / r, (Y - cy) / r
    disc = nx ** 2 + ny ** 2 <= 1.02
    nz = np.sqrt(np.clip(1 - nx ** 2 - ny ** 2, 0, 1))
    light = -.55 * nx - .62 * ny + .56 * nz
    s.fill(disc, 'mist.mid')
    s.fill(disc & (light > .12), 'glass.mid')
    s.fill(disc & (light > .42), 'mist.hi')
    s.fill(disc & (light > .9), 'paper.white')
    s.fill(disc & (light < -.18), 'mist.lo')
    k = 3.6
    p, q = nx / (nz + .75) * k, ny / (nz + .75) * k
    fam = [q, q * .5 + p * .866, q * .5 - p * .866]
    near = [np.abs(f - np.round(f)) < .09 for f in fam]
    lines = disc & (near[0] | near[1] | near[2])
    s.fill(lines & (light > .42), 'glass.lo')
    s.fill(lines & (light <= .42), 'blue.mid')
    nodes = disc & ((near[0] & near[1]) | (near[1] & near[2]) | (near[0] & near[2]))
    keep = nodes & ~shift(nodes, 1, 0) & ~shift(nodes, 0, 1)
    s.fill(keep, 'paper.white', night='gold.hi')
    s.fill(disc & ~erode4(disc), 'ink.0')
    if SEASON == 'winter':
        cap = disc & erode4(disc) & (ny < -.68)
        s.fill(cap, 'paper.white')
    s.outline()
    x, y = int(b.centre[0]) - cx - 4, int(b.centre[1]) - cy - r + 12
    return s.item(x, y, key)


def meadow_roof(item, b):
    """plant the living roof: grass planes, wildflowers, two glazed lights (snowed over in winter)"""
    im = np.array(item['img'])
    ox, oy = item['x'], item['y']
    h, w = im.shape[:2]
    roof = pmask(w, h, [(x - ox, y - b.z - oy) for x, y in b.q])
    for _ in range(3):
        roof = erode4(roof)
    Y, X = np.mgrid[0:h, 0:w]
    season = P.data['seasons'][SEASON]['ground']
    g = lambda n: C(season.get(n, n))
    rnd = np.random.default_rng(b.crc)
    roll = rnd.random((h, w))
    swell = np.sin((X + ox) / 15.0 + np.sin((Y + oy) / 19.0) * 2.2) + np.sin((Y + oy) / 12.0 - (X + ox) / 31.0)
    im[roof, :3] = g('leaf.mid')
    im[roof & (swell > .75), :3] = g('leaf.lo')
    im[roof & (swell < -1.35), :3] = g('leaf.hi')
    if SEASON != 'winter':
        for name, lo, hi in (('leaf.hi', 0, .02), ('leaf.lo', .02, .045), ('leaf.deep', .045, .055)):
            tuft = roof & (roll >= lo) & (roll < hi)
            im[tuft | (shift(tuft, 1, 0) & roof), :3] = g(name)
    if SEASON != 'winter':
        for i, name in enumerate(('gold.hi', 'rose.pale', 'violet.hi', 'paper.white')):
            bloom = roof & (roll > .99 - i * .004) & (roll <= .992 - i * .004) & (swell < .3)
            im[bloom, :3] = C(name)
    cx, cy = int((b.x0 + b.x1) / 2 - ox), int((b.y0 + b.y1) / 2 - b.z - oy)
    for dx, dy, lw, lh in ((-52, -22, 34, 9), (6, 24, 46, 9), (30, -34, 22, 8)):
        box = roof & (X >= cx + dx) & (X < cx + dx + lw) & (Y >= cy + dy) & (Y < cy + dy + lh)
        im[ring4(box) & roof, :3] = C('ink.0')
        im[box, :3] = C('glass.mid')
        for k in range(3):
            gx_, gy_ = cx + dx + 2 + k, cy + dy + 3 - k
            if 0 <= gy_ < h and 0 <= gx_ < w and box[gy_, gx_]:
                im[gy_, gx_, :3] = C('water.sky')
        em = np.array(item['night'])
        em[box & ((X - cx) % 6 < 4)] = (*C('gold.lo'), 255)
        item['night'] = Image.fromarray(em)
    item['img'] = Image.fromarray(im)
    return item


def prop_item(name, x, y, key, night=None, season=None):
    sheet = __import__('props').sheet
    sp = sheet['sprites'][name]
    im = pix.render(sheet, name, 0)
    a = np.array(im)
    if SEASON == 'winter':
        solid = a[..., 3] > 0
        ink = (a[..., :3] == C('ink.0')).all(-1)
        top = solid & ~ink & shift(ink & solid, 0, 1)
        a[top, :3] = C('paper.white')
    em = np.zeros(a.shape[:2], bool)
    for n in sp.get('emissive', []):
        em |= (a[..., :3] == C(n)).all(-1) & (a[..., 3] > 0)
    nl = np.zeros_like(a)
    for frm, to in (night or {}).items():
        m = (a[..., :3] == C(frm)).all(-1) & (a[..., 3] > 0)
        nl[m] = (*C(to), 255)
    ax, ay = sp['anchor']
    return dict(img=Image.fromarray(a), em=Image.fromarray((em * 255).astype(np.uint8)), night=Image.fromarray(nl),
                x=int(x) - ax, y=int(y) - ay, key=key, smoke=[])


def crown(x, y, key):
    """stepped art-deco top for the 1930 marine tower"""
    s = Spr(24, 28)
    for i, (w, h) in enumerate(((18, 7), (12, 7), (6, 6))):
        px, py = 12 - w // 2, 26 - 7 * (i + 1)
        s.rect(px, py, w, h, 'earth.1')
        s.rect(px + w - 3, py, 3, h, 'sand.deep', ink=False)
        s.rect(px, py, w, 2, 'gold.mid', ink=False, night='gold.hi')
        for k in range(2, w - 3, 3):
            s.rect(px + k, py + 3, 1, h - 3, 'earth.5', ink=False, night='gold.hi')
    s.rect(11, 1, 2, 5, 'gold.lo')
    s.outline()
    return s.item(x - 12, y - 24, key)


SAIL_LINE = ((1206, 512), (1408, 594))
SAIL_HUES = [('violet.hi', 'violet.mid', 'violet.lo'), ('water.shine', 'water.hi', 'blue.mid'),
             ('rose.pale', 'rose.hi', 'rose.lo'), ('water.shine', 'water.hi', 'blue.mid'), ('violet.hi', 'violet.mid', 'violet.lo')]


def dil(m, n, keep=True):
    for k in range(n):
        o = shift(m, 1, 0) | shift(m, -1, 0) | shift(m, 0, 1) | shift(m, 0, -1)
        m = m | o if keep else o
    return m


def terminal(low):
    """the cruise terminal hall: the real footprints merged, with a window band and a flat glazed roof"""
    x0, y0 = min(b.x0 for b in low) - 8, min(b.y0 for b in low) - 28
    x1, y1 = max(b.x1 for b in low) + 8, max(b.y1 for b in low) + 8
    s = Spr(x1 - x0, y1 - y0)
    foot = np.zeros((s.h, s.w), bool)
    for b_ in low:
        foot |= pmask(s.w, s.h, [(x - x0, y - y0) for x, y in b_.q])
    foot = dil(foot, 7)
    for _ in range(7):
        foot = erode4(foot)
    out_ = Image.fromarray((foot * 255).astype(np.uint8)).copy()
    ImageDraw.floodfill(out_, (0, 0), 128)
    foot = np.array(out_) != 128                                          # no holes in the hall
    z = 12
    height = np.full(foot.shape, -1)
    for k in range(z, -1, -1):
        height[shift(foot, 0, -k)] = k
    X = np.arange(s.w)[None, :].repeat(s.h, 0)
    Y = np.arange(s.h)[:, None].repeat(s.w, 1)
    wall = height >= 0
    s.fill(wall, 'blue.mid')
    win = wall & (height >= 4) & (height <= 7) & (X % 4 >= 1) & (X % 4 <= 2)
    s.fill(win, 'water.sky', night='gold.hi')
    s.fill(win & (height == 4), 'glass.mid', night='gold.mid')
    s.fill(wall & (height == 9), 'paper.white', night='violet.hi')
    s.fill(wall & (height >= 1) & (height <= 2) & (X % 8 < 5), 'ink.1', night='gold.mid')
    roof = shift(foot, 0, -z)
    s.fill(roof, 'glass.mid')
    s.fill(roof & ~erode4(erode4(erode4(erode4(roof)))), 'mist.hi')
    deck = erode4(erode4(erode4(erode4(erode4(erode4(roof))))))
    walk = deck & ~erode4(erode4(erode4(erode4(erode4(deck)))))
    s.fill(walk, 'sand.hi')
    s.fill(walk & ((X * 5 + Y * 2) % 11 == 0), 'sand.lo')
    s.fill(deck & ~erode4(deck), 'sand.trim')
    s.fill(walk & ~erode4(walk), 'sand.trim')
    core = deck & ~walk
    s.fill(core & ~erode4(core), 'ink.1')
    hall = erode4(core)
    (ax, ay), (bx, by) = SAIL_LINE
    L = math.hypot(bx - ax, by - ay)
    u = (X + x0 - ax) * (bx - ax) / L + (Y + y0 - ay + z) * (by - ay) / L
    s.fill(hall & (np.round(u).astype(int) % 14 < 3), 'blue.hi')
    s.fill(hall & (np.round(u).astype(int) % 14 == 3), 'water.sky', night='gold.mid')
    for x, y in ((1482, 626), (1502, 636), (1460, 620)):
        s.rect(x - x0, y - y0 - z, 7, 5, 'stone.hi'); s.rect(x - x0, y - y0 - z, 7, 1, 'paper.white', ink=False)
    for i, col in enumerate(('rose.mid', 'gold.mid', 'water.hi', 'rose.mid')):
        fx, fy = 1500 + i * 17 - x0, 636 + i * 9 - y0 - z
        if 0 < fx < s.w - 9 and 12 < fy < s.h:
            s.rect(fx, fy - 11, 1, 11, 'ink.1', ink=False)
            s.rect(fx + 1, fy - 11, 7, 4, col)
    s.fill(roof & ~erode4(roof), 'ink.0')
    s.fill(erode4(roof) & ~erode4(erode4(roof)), 'paper.white')
    s.outline()
    return s.item(x0, y0, max(b.y1 for b in low))


def cruise_ship(cx, cy):
    """an original cruise liner lying along the pier: blue keel band, three white decks, coral funnel"""
    (ax, ay), (bx, by) = SAIL_LINE
    L_ = math.hypot(bx - ax, by - ay)
    ux, uy = (bx - ax) / L_, (by - ay) / L_
    s = Spr(220, 150)
    ox, oy = 110, 92
    at = lambda u, v, lift=0: (round(ox + ux * u - uy * v), round(oy + uy * u + ux * v) - lift)
    X = np.arange(s.w)[None, :].repeat(s.h, 0)
    wake = pmask(s.w, s.h, [at(u, v) for u, v in ((-90, -17), (52, -18), (96, 0), (52, 18), (-90, 17))])
    s.fill(dil(wake, 2), 'water.foam')

    def tier(outline_, lift, z, wall, roof, win=None, lip='paper.white'):
        base = [at(u, v, lift) for u, v in outline_]
        sil, fs = walls(s, base, z, faces_of(base))
        s.fill(sil, wall)
        for m, u, v, width, a_, c_, nx, ny in fs:
            if nx > .45:
                s.fill(m, 'mist.hi' if wall == 'paper.white' else wall)
            if win:
                s.fill(m & (v >= 2) & (v <= 3) & (X % 4 < 2), win, night='gold.hi')
        top = pmask(s.w, s.h, [(x, y - z) for x, y in base])
        s.fill(top, roof)
        s.fill(top & ~erode4(top), 'ink.0')
        s.fill(erode4(top) & (shift(top & ~erode4(top), 0, 1) | shift(top & ~erode4(top), 1, 0)), lip)

    hull = [(-86, -14), (50, -15), (90, 0), (50, 15), (-86, 14)]
    tier(hull, 0, 4, 'blue.lo', 'blue.lo')
    tier(hull, 4, 5, 'paper.white', 'sand.hi', 'blue.lo')
    tier([(-76, -10), (40, -10), (60, 0), (40, 10), (-76, 10)], 9, 6, 'paper.white', 'mist.hi', 'blue.mid')
    tier([(-62, -7), (24, -7), (36, 0), (24, 7), (-62, 7)], 15, 5, 'paper.white', 'paper.white', 'blue.mid')
    for k in range(-60, 36, 13):                                         # lifeboats
        x, y = at(k, 12, 10)
        s.rect(x, y, 6, 3, 'orange.mid'); s.rect(x, y, 6, 1, 'orange.hi', ink=False)
    for k in (-48, -34):                                                 # deck pool and sun loungers
        x, y = at(k, 0, 20)
        s.rect(x - 4, y - 2, 8, 5, 'blue.hi'); s.rect(x - 4, y - 2, 3, 1, 'paper.white', ink=False)
    x, y = at(-4, 0, 20)
    s.rect(x - 5, y - 11, 11, 11, 'rose.mid'); s.rect(x - 5, y - 11, 3, 11, 'rose.hi', ink=False)
    s.rect(x - 5, y - 11, 11, 3, 'ink.1', ink=False)
    for k in (16, 24):
        x, y = at(k, 0, 20)
        s.rect(x - 1, y - 6, 2, 6, 'stone.hi'); s.rect(x - 2, y - 8, 4, 2, 'paper.white', night='rose.hi')
    s.outline()
    return s.item(cx - ox, cy - oy, cy + 12)


SHIP_AT = (1356, 658)


def bez(a, b, c, n=8):
    """quadratic curve a -> c, pulled toward b: tensioned fabric sags"""
    return [tuple((1 - t) ** 2 * a[i] + 2 * t * (1 - t) * b[i] + t * t * c[i] for i in (0, 1)) for t in (j / n for j in range(n + 1))]


def sail(x, y, hue, key):
    """one tent of white fabric, stretched across the pier, with its mast"""
    (ax, ay), (bx, by) = SAIL_LINE
    L = math.hypot(bx - ax, by - ay)
    ux, uy = (bx - ax) / L, (by - ay) / L
    px, py = -uy, ux
    s = Spr(76, 80)
    cx, cy = 38, 52
    c = (cx, cy)
    peak = (cx, cy - 40)
    west, east = (cx - ux * 24, cy - uy * 24), (cx + ux * 24, cy + uy * 24)
    front, back = (cx + px * 21, cy + py * 21), (cx - px * 21, cy - py * 21)
    edge = lambda p: bez(peak, (lambda m: (m[0] + (c[0] - m[0]) * .55, m[1] + (c[1] - m[1]) * .55))(((peak[0] + p[0]) / 2, (peak[1] + p[1]) / 2)), p)
    hem = lambda p, q: bez(p, (lambda m: (m[0] + (peak[0] - m[0]) * .1, m[1] + (peak[1] - m[1]) * .1))(((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)), q)
    faces = [(west, back, 'mist.mid', hue[2]), (back, east, 'mist.lo', hue[2]), (west, front, 'paper.white', hue[0]), (front, east, 'mist.hi', hue[1])]
    for p, q, day, night in faces:
        m = pmask(s.w, s.h, edge(p) + hem(p, q) + edge(q)[::-1])
        s.fill(m, day, night=night)
    for p, name in ((west, 'mist.mid'), (front, 'mist.mid'), (east, 'mist.lo')):
        s.fill(lmask(s.w, s.h, edge(p)) & s.a, name, night=hue[1])
    s.outline()
    s.rect(cx - 1, cy - 47, 2, 8, 'stone.hi')
    s.rect(cx - 1, cy - 49, 2, 2, 'gold.mid', night='gold.hi')
    return s.item(x - cx, y - cy, key)


def sails(key):
    (ax, ay), (bx, by) = SAIL_LINE
    return [sail(int(ax + (bx - ax) * i / 4), int(ay + (by - ay) * i / 4) - 12, SAIL_HUES[i], key + 1 + i * .01) for i in range(5)]


WAGON = {'rose.lo': ('rose.mid', 'rose.lo'), 'earth.5': ('earth.4', 'earth.6'), 'teal.lo': ('teal.mid', 'teal.deep'),
         'stone.mid': ('stone.hi', 'ink.1'), 'mist.mid': ('mist.hi', 'mist.lo'), 'earth.6': ('earth.5', 'earth.7'),
         'blue.mid': ('blue.hi', 'blue.lo'), 'orange.lo': ('orange.mid', 'orange.lo')}


def wagon(x, y, ux, uy, kind, body):
    """a freight wagon lying along a track (drawn, not rotated, so pixels stay square)"""
    s = Spr(34, 34)
    cx, cy = 17, 19
    nx, ny = -uy, ux
    top_c, side_c = WAGON[body]

    def block(a0, a1, w, z, wall, roof, lift=0):
        base = [(round(cx + ux * a + nx * b), round(cy + uy * a + ny * b) - lift) for a, b in ((a0, -w), (a1, -w), (a1, w), (a0, w))]
        sil, fs = walls(s, base, z, faces_of(base))
        s.fill(sil, wall)
        rm = pmask(s.w, s.h, [(px, py - z) for px, py in base])
        s.fill(rm, roof)
        s.fill(rm & ~erode4(rm), wall)
        return rm

    def axis(a0, a1, off, z, col):
        p0 = (cx + ux * a0 + nx * off, cy + uy * a0 + ny * off - z)
        p1 = (cx + ux * a1 + nx * off, cy + uy * a1 + ny * off - z)
        s.fill(lmask(s.w, s.h, [p0, p1]) & s.a, col)

    if kind == 'box':
        rm = block(-10.5, 10.5, 3.4, 4, side_c, top_c)
        for a in (-4, 3):
            s.fill(lmask(s.w, s.h, [(cx + ux * a + nx * 3, cy + uy * a + ny * 3 - 4), (cx + ux * a - nx * 3, cy + uy * a - ny * 3 - 4)])
                   & erode4(rm), side_c)
    elif kind == 'box2':                                                  # two containers on one deck
        block(-10.5, 10.5, 3.2, 1, 'ink.1', 'stone.mid')
        block(-10, -1, 2.8, 4, side_c, top_c, 1)
        block(1, 10, 2.8, 4, 'mist.lo', 'mist.hi', 1)
    elif kind == 'tank':
        block(-10.5, 10.5, 2.8, 1, 'ink.1', 'stone.mid')
        rm = block(-9, 9, 2.6, 4, side_c, top_c, 1)
        axis(-7, 7, -.8, 5, 'paper.white')
        axis(-1, 1, .6, 6, 'ink.1')
    elif kind == 'hopper':
        block(-10, 10, 3.4, 4, side_c, top_c)
        load = block(-8, 8, 2.0, 4, side_c, 'gold.deep' if body == 'earth.6' else 'mist.lo')
        Y, X = np.mgrid[0:s.h, 0:s.w]
        s.fill(erode4(load) & ((X * 3 + Y * 5) % 9 == 0), 'gold.lo' if body == 'earth.6' else 'stone.hi')
    else:                                                                 # flat car with logs
        block(-10.5, 10.5, 3.4, 1, 'ink.1', 'earth.5')
        for off in (-1.8, 0, 1.8):
            axis(-8, 8, off, 2, 'earth.4')
            axis(-8, 8, off + .9, 2, 'earth.6')
    if SEASON == 'winter':
        snow_caps(s, erode4(s.a), int(x * 7 + y))
    s.outline()
    im = np.dstack([s.rgb, (s.a * 255).astype(np.uint8)])
    return Image.fromarray(im), int(x) - cx, int(y) - cy


def paint_all(buildings, pier_b, sci_b):
    low = [b for b in pier_b if b.h < 35]
    low_ids = {id(b) for b in low}
    sci_ids = {id(b) for b in sci_b}
    front = max(b.y1 for b in sci_b) + 1
    pier_key = max(b.y1 for b in low)
    out = []
    for b in buildings:
        if id(b) in low_ids:
            continue
        if b is BC:
            out.append(stadium(b))
            continue
        if b is SPHERE:
            out.append(geodesic(b, front))
            continue
        garden = math.dist(b.centre, PAVILION_XY) < 75 and b.h < 12
        item = building(b, SCIENCE if id(b) in sci_ids else GARDEN if garden else None)
        out.append(meadow_roof(item, b) if b is CONVENTION else item)
        roof_c = (b.centre[0], b.centre[1] - b.z)
        if b is LOOKOUT:
            out.append(prop_item('landmark.lookout', roof_c[0], roof_c[1] + 6, b.y1 + .5))
        if b is SUNTOWER:
            out.append(prop_item('landmark.copperdome', roof_c[0], roof_c[1] + 6, b.y1 + .5, {'sand.trim': 'gold.mid'}))
        if b is MARINE:
            out.append(crown(int(roof_c[0]), int(roof_c[1]) + 4, b.y1 + .5))
    ship = [] if SEASON == 'winter' else [cruise_ship(*SHIP_AT)]
    return out + [terminal(low)] + sails(pier_key) + ship
