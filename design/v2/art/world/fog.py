"""The fog: the only one. Reference for web / Swift. A warm sea of overlapping cloud banks.

Everything is in world pixels (1 px = 1 map metre) and only palette colours are used. The fog is composed into
one buffer: a later cloud REPLACES the pixels under it, so alpha never stacks. Bottom to top:
  1. base    flat warm earth.1, the gaps between clouds; the map shows through faintly
  2. back    cloud stamps placed by a hash on a jittered grid, drifting 1 px/s east
  3. top     bigger, sparser banks with a deeper lilac shadow, drifting 2 px/s east
  4. edge    cumulus heads (lumps r 3..12) strung along the explored boundary, lit upper-left
  5. a soft hard-edged shadow of that bank on the explored ground
There is no repeating tile: where a cloud goes, which shape it is and how thick the bank is all come from
h32(cell_x, cell_y, salt) and two octaves of value noise, so it never repeats and it is the same on every launch.

    python3 fog.py stamps    -> fog_clouds.png + fog_clouds.json (the atlas the app ships)
    python3 fog.py preview   -> ../out/world_fog.png, world_fog_edge_zoom.png, world_fog_full.png
"""
import json, math, os, random, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.dirname(HERE)
sys.path[:0] = [ART]
import numpy as np
from PIL import Image
import pix

P = pix.palette()
C = P.rgb

REVEAL = {'walk': 48, 'run': 48, 'cycle': 40}
BASE = ('earth.1', 228)
UNDERSIDE = 'mist.mid'                       # 1 px under the parts of the bank that hang over the explored map
GROUND_SHADOW = ('ink.0', 52, (3, 5))
EDGE = dict(lit='paper.white', body='paper.cream', warm='earth.1', shade='mist.hi', alpha=252,
            rows=(dict(sizes=(4, 4, 5, 6, 7, 9, 11), inset=2, space=1.0),          # the front line of lumps
                  dict(sizes=(8, 9, 10, 11, 12), inset=13, space=1.7),          # a taller bank behind them
                  dict(sizes=(3, 4, 4, 5), inset=1, space=.8)))                   # filler: no straight cut shows
LAYERS = (
    dict(name='back', drift=1, salt=11, cell=(36, 19), jitter=(.9, 1.8), noise=(230, 140), alpha=250,
         colours=dict(lit='paper.white', body='paper.cream', shade='earth.1', deep='mist.hi'),
         shadow=('earth.1', 250, (1, 3)), radii=(19, 13, 8), variants=(8, 8, 6), thresholds=(.58, .46, .04)),
    dict(name='top', drift=2, salt=23, cell=(56, 34), jitter=(.9, 1.7), noise=(170, 120), alpha=252,
         colours=dict(lit='paper.white', body='paper.cream', shade='mist.hi', deep='mist.hi'),
         shadow=('mist.hi', 250, (3, 5)), crescent=.3, radii=(15, 10, 6), variants=(8, 8, 6), thresholds=(.68, .55, .02)),
)
ATLAS = f'{HERE}/fog_clouds.png'
ATLAS_META = f'{HERE}/fog_clouds.json'


# ---------------------------------------------------------------- small helpers
def h32(x, y, salt):
    """32-bit hash of a grid cell (portable: the same three multiplies in Swift and JS)"""
    h = ((x * 0x27d4eb2d) ^ (y * 0x165667b1) ^ (salt * 0x9e3779b1)) & 0xffffffff
    h ^= h >> 15
    h = (h * 0x85ebca6b) & 0xffffffff
    h ^= h >> 13
    h = (h * 0xc2b2ae35) & 0xffffffff
    return h ^ (h >> 16)


def rnd(x, y, salt):
    return h32(x, y, salt) / 4294967296.0


def noise(x, y, salt):
    """value noise 0..1"""
    x0, y0 = math.floor(x), math.floor(y)
    fx, fy = x - x0, y - y0
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a, b = rnd(x0, y0, salt), rnd(x0 + 1, y0, salt)
    c, d = rnd(x0, y0 + 1, salt), rnd(x0 + 1, y0 + 1, salt)
    return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy


def shift(m, dx, dy):
    out = np.zeros_like(m)
    h, w = m.shape
    out[max(dy, 0):h + min(dy, 0), max(dx, 0):w + min(dx, 0)] = m[max(-dy, 0):h + min(-dy, 0), max(-dx, 0):w + min(-dx, 0)]
    return out


def grow1(m, diag=False):
    o = m.copy()
    o[1:] |= m[:-1]; o[:-1] |= m[1:]; o[:, 1:] |= m[:, :-1]; o[:, :-1] |= m[:, 1:]
    if diag:
        o[1:, 1:] |= m[:-1, :-1]; o[:-1, :-1] |= m[1:, 1:]; o[1:, :-1] |= m[:-1, 1:]; o[:-1, 1:] |= m[1:, :-1]
    return o


def ellipse(X, Y, cx, cy, r, squash=.9):
    return ((X - cx) / (r + .5)) ** 2 + ((Y - cy) / (r * squash + .5)) ** 2 <= 1


# ---------------------------------------------------------------- cloud stamps
def puff(R, seed, crescent=.22):
    """One cumulus of main radius R: a dome, shoulders, a crown and a few belly lumps, never twice the same.
    Each lump is lit upper-left and shaded lower-right. Returns a dict of name -> bool mask (in paint order)."""
    r = random.Random(seed)
    w, h = int(R * 4.4) + 10, int(R * 3.4) + 10
    cx, cy = w // 2, int(R * 1.7) + 3
    side = r.choice((-1, 1))
    j = r.uniform
    discs = [(cx, cy, R),
             (cx - R * j(.9, 1.1), cy + R * j(.2, .35), R * j(.6, .75)),
             (cx + R * j(.9, 1.1), cy + R * j(.22, .4), R * j(.55, .72)),
             (cx + side * R * j(.4, .6), cy - R * j(.35, .55), R * j(.52, .68)),
             (cx - side * R * j(1.45, 1.7), cy + R * j(.35, .5), R * j(.34, .45))]
    if r.random() < .55:
        discs.append((cx + side * R * j(1.45, 1.65), cy + R * j(.4, .55), R * j(.3, .4)))
    for _ in range(r.choice((1, 2, 2, 3))):                       # belly lumps: no two clouds share a base line
        discs.append((cx + R * j(-1.1, 1.1), cy + R * j(.35, .8), R * j(.34, .55)))
    Y, X = np.mgrid[0:h, 0:w]
    idx = np.zeros((h, w), np.uint8)                              # 0 empty, 1 lit, 2 body, 3 shade, 4 deep
    union = np.zeros((h, w), bool)
    k = max(2, int(round(R * crescent)))
    for x, y, rr in sorted(discs, key=lambda d: d[1]):
        d = ellipse(X, Y, x, y, rr)
        idx[d] = 3
        idx[d & ellipse(X, Y, x - 1, y - k, rr)] = 2
        idx[d & ~ellipse(X, Y, x + 1, y + 2, rr)] = 1
        union |= d
    idx[union & ~shift(union, 0, -1)] = 4
    return idx


def stamp_rgba(R, seed, L):
    """the stamp as shipped: the cloud over its own shadow"""
    idx = puff(R, seed, L.get('crescent', .22))
    a = np.zeros(idx.shape + (4,), np.uint8)
    name, alpha, (dx, dy) = L['shadow']
    a[shift(idx > 0, dx, dy)] = (*C(name), alpha)
    for i, key in enumerate(('lit', 'body', 'shade', 'deep'), 1):
        a[idx == i] = (*C(L['colours'][key]), L['alpha'])
    ys, xs = np.nonzero(a[..., 3])
    anchor = (idx.shape[1] // 2 - xs.min(), int(idx.shape[0] * .6) - ys.min())
    return a[ys.min():ys.max() + 1, xs.min():xs.max() + 1], anchor


def make_stamps():
    """pack every stamp into one atlas: rows of one size tier each"""
    rows, meta = [], {}
    for L in LAYERS:
        meta[L['name']] = []
        for R, n in zip(L['radii'], L['variants']):
            tier = []
            for k in range(n):
                size = R + random.Random(k * 7 + R).uniform(-1.5, 2.5)
                tier.append(stamp_rgba(size, L['salt'] * 1000 + R * 100 + k, L))
            rows.append((L['name'], tier))
    W = max(sum(s.shape[1] + 1 for s, _ in tier) for _, tier in rows)
    H = sum(max(s.shape[0] for s, _ in tier) + 1 for _, tier in rows)
    atlas = np.zeros((H, W, 4), np.uint8)
    y = 0
    for name, tier in rows:
        x, boxes = 0, []
        for s, (ax, ay) in tier:
            h, w = s.shape[:2]
            atlas[y:y + h, x:x + w] = s
            boxes.append([x, y, w, h, int(ax), int(ay)])
            x += w + 1
        meta[name].append(boxes)
        y += max(s.shape[0] for s, _ in tier) + 1
    Image.fromarray(atlas).save(ATLAS, optimize=True)
    json.dump(dict(note='rects are [x, y, w, h, anchor_x, anchor_y]; tiers big, medium, small', layers=meta),
              open(ATLAS_META, 'w'), separators=(',', ':'))
    print('fog_clouds.png', atlas.shape[1], 'x', atlas.shape[0], os.path.getsize(ATLAS) // 1024, 'KB')


_stamps = {}


def stamps():
    if not _stamps:
        if not os.path.exists(ATLAS):
            make_stamps()
        a = np.array(Image.open(ATLAS).convert('RGBA'))
        for name, tiers in json.load(open(ATLAS_META))['layers'].items():
            _stamps[name] = [[(a[y:y + h, x:x + w], (ax, ay)) for x, y, w, h, ax, ay in tier] for tier in tiers]
    return _stamps


def paste(buf, stamp, x, y):
    s, (ax, ay) = stamp
    h, w = s.shape[:2]
    H, W = buf.shape[:2]
    x0, y0 = x - ax, y - ay
    if x0 >= W or y0 >= H or x0 + w <= 0 or y0 + h <= 0:
        return
    sx, sy = max(-x0, 0), max(-y0, 0)
    ex, ey = min(w, W - x0), min(h, H - y0)
    src = s[sy:ey, sx:ex]
    tgt = buf[y0 + sy:y0 + ey, x0 + sx:x0 + ex]
    on = src[..., 3] > 0
    tgt[on] = src[on]


def scatter(buf, L, ox, oy):
    """place one layer's clouds over the window whose top-left layer pixel is (ox, oy)"""
    S = stamps()[L['name']]
    h, w = buf.shape[:2]
    dx, dy = L['cell']
    jx, jy = L['jitter']
    sx, sy = L['noise']
    salt = L['salt']
    big, mid, small = L['thresholds']
    items = []
    for iy in range((oy - 100) // dy, (oy + h + 100) // dy + 1):
        for ix in range((ox - 140) // dx - 1, (ox + w + 140) // dx + 2):
            x = ix * dx + (dx // 2 if iy & 1 else 0) + int((rnd(ix, iy, salt + 1) - .5) * dx * jx)
            y = iy * dy + int((rnd(ix, iy, salt + 2) - .5) * dy * jy)
            d = noise(x / sx, y / sy, salt + 3) * .72 + noise(x / (sx * .4), y / (sy * .4), salt + 4) * .28
            r = rnd(ix, iy, salt + 5)
            if d > big:
                tier = 0 if r < .62 else 1
            elif d > mid:
                tier = 1 if r < .55 else 2
            elif r < small:
                tier = 2
            else:
                continue
            items.append((y, x, S[tier][h32(ix, iy, salt + 6) % len(S[tier])]))
    for y, x, st in sorted(items, key=lambda t: (t[0], t[1])):      # south over north
        paste(buf, st, x - ox, y - oy)


# ---------------------------------------------------------------- explored area
def reveal(w, h, points, radius=48, seed=3):
    """explored mask from a walked polyline; the radius breathes a little so it never looks like a compass"""
    pts = []
    for (ax, ay), (bx, by) in zip(points, points[1:] + points[-1:]):
        L = math.hypot(bx - ax, by - ay)
        for k in range(int(L // 14) + 1):
            t = k * 14 / L if L else 0
            pts.append((ax + (bx - ax) * t, ay + (by - ay) * t))
    return reveal_points(w, h, pts, radius, seed, jitter=(-5, 3))


def reveal_points(w, h, points, radius=48, seed=3, jitter=(-3, 2)):
    """explored mask from loose points (one disc each, no line between them)"""
    r_ = random.Random(seed)
    m = np.zeros((h, w), bool)
    for x, y in points:
        r = radius + r_.uniform(*jitter)
        x0, x1 = max(int(x - r - 1), 0), min(int(x + r + 2), w)
        y0, y1 = max(int(y - r - 1), 0), min(int(y + r + 2), h)
        if x1 > x0 and y1 > y0:
            Y, X = np.mgrid[y0:y1, x0:x1]
            m[y0:y1, x0:x1] |= (X - x) ** 2 + (Y - y) ** 2 <= r * r
    return m


def edge_bank(buf, cleared, ox, oy, salt=41):
    """lumps along the explored boundary, painted north to south. Returns every pixel now under fog.
    Positions and sizes are hashed from map coordinates, so the edge stays put when the camera moves."""
    h, w = cleared.shape
    fog = ~cleared
    if not cleared.any() or cleared.all():
        return fog
    s = np.pad(cleared.astype(np.float32), 9, mode='edge').cumsum(0).cumsum(1)
    s = np.pad(s, ((1, 0), (1, 0)))
    box = (s[17:, 17:] - s[:-17, 17:] - s[17:, :-17] + s[:-17, :-17])[1:h + 1, 1:w + 1]
    gy, gx = np.gradient(box)                                     # points into the explored map
    ys, xs = np.nonzero(fog & grow1(cleared))
    order = sorted(range(len(xs)), key=lambda i: h32(int(xs[i]) + ox, int(ys[i]) + oy, salt))
    lumps = []
    for row, spec in enumerate(EDGE['rows']):
        taken = {}
        for i in order:
            x, y = int(xs[i]), int(ys[i])
            k = h32(x + ox, y + oy, salt + 1 + row)
            r = spec['sizes'][k % len(spec['sizes'])]
            L = math.hypot(gx[y, x], gy[y, x]) or 1
            back = spec['inset'] + (((k >> 8) % 5) - 2) * (r > 5) + max(r - 7, 0) * .35
            px, py = x - gx[y, x] / L * back, y - gy[y, x] / L * back
            cell = (int(px) // 24, int(py) // 24)
            near = (q for a in (-1, 0, 1) for b in (-1, 0, 1) for q in taken.get((cell[0] + a, cell[1] + b), ()))
            if any(math.hypot(px - qx, py - qy) < (r + qr) * spec['space'] * .7 for qx, qy, qr in near):
                continue
            taken.setdefault(cell, []).append((px, py, r))
            lumps.append((row, py, px, r))
            if r >= 7:                                            # a cumulus, not a ball: shoulders and a crown
                flip = 1 if k & 2048 else -1
                lumps.append((row, py + r * .22, px - r * .95, max(int(r * .62), 3)))
                lumps.append((row, py + r * .3, px + r * .9, max(int(r * .52), 3)))
                lumps.append((row, py - r * .5, px + flip * r * .4, max(int(r * .55), 4)))
    fog = fog.copy()
    cols = {k: (*C(EDGE[k]), EDGE['alpha']) for k in ('lit', 'body', 'warm', 'shade')}
    for row, py, px, r in sorted(lumps, key=lambda t: (-t[0], t[1])):
        x0, x1 = max(int(px - r - 3), 0), min(int(px + r + 4), w)
        y0, y1 = max(int(py - r - 3), 0), min(int(py + r + 4), h)
        if x1 <= x0 or y1 <= y0:
            continue
        Y, X = np.mgrid[y0:y1, x0:x1]
        d = ellipse(X, Y, px, py, r)
        k = max(2, int(round(r * .22)))
        sub = buf[y0:y1, x0:x1]
        sub[d] = cols['shade']
        sub[d & ellipse(X, Y, px - 1, py - k, r)] = cols['warm']
        sub[d & ellipse(X, Y, px - 1, py - k - max(1, r // 6), r)] = cols['body']
        sub[d & ellipse(X, Y, px - 1, py - k - max(1, r // 6), r) & ~ellipse(X, Y, px + 1, py + 2 + r * .3, r)] = cols['lit']
        fog[y0:y1, x0:x1] |= d
    return fog


def compose(cleared, t=0.0, ox=0, oy=0):
    """RGBA fog for the window of the map whose top-left world pixel is (ox, oy). t = seconds (drift)."""
    pad = 40                                                      # so clouds and lumps cross the window edges
    big = np.pad(cleared, pad, mode='edge')
    h, w = big.shape
    wx, wy = ox - pad, oy - pad
    buf = np.zeros((h, w, 4), np.uint8)
    buf[:] = (*C(BASE[0]), BASE[1])
    for L in LAYERS:
        scatter(buf, L, wx - int(L['drift'] * t), wy)
    buf[big] = 0
    fog = edge_bank(buf, big, wx, wy)
    buf[fog & ~shift(fog, 0, -1) & big] = (*C(UNDERSIDE), EDGE['alpha'])
    name, alpha, (dx, dy) = GROUND_SHADOW
    buf[(shift(fog, dx, dy) | shift(fog, dx - 1, dy - 2)) & ~fog] = (*C(name), alpha)
    return Image.fromarray(buf[pad:h - pad, pad:w - pad])


def over(base, fog, night=False):
    out = base.convert('RGBA').copy()
    out.alpha_composite(pix.tint(fog, 'night', strength=.8) if night else fog)
    return out


# ---------------------------------------------------------------- previews
def preview():
    data = json.load(open(HERE + '/data.json'))
    route = [tuple(p) for p in data['route']]
    w, h = 300, 380
    cx, cy = route[len(route) // 2]
    ox, oy = max(min(cx - w // 2, data['W'] - w), 0), max(min(cy - h // 2, data['H'] - h), 0)
    cleared = reveal(w, h, [(x - ox, y - oy) for x, y in route[:int(len(route) * .62)]])
    fog = compose(cleared, 0, ox, oy)
    panels = []
    for name, night in (('day', False), ('night', True), ('winter', False)):
        base = Image.open(f'{HERE}/{name}.png').convert('RGBA').crop((ox, oy, ox + w, oy + h))
        panels.append(over(base, fog, night))
    sheet = Image.new('RGB', (w * 3 * 3 + 40, h * 3 + 20), C('paper.cream'))
    for i, im in enumerate(panels):
        sheet.paste(im.convert('RGB').resize((w * 3, h * 3), Image.NEAREST), (10 + i * (w * 3 + 10), 10))
    sheet.save(ART + '/out/world_fog.png', optimize=True)
    ys, xs = np.nonzero(cleared & grow1(~cleared))
    i = int(np.argsort(xs - ys)[len(xs) // 8])
    x0, y0 = max(min(int(xs[i]) - 80, w - 160), 0), max(min(int(ys[i]) - 60, h - 120), 0)
    panels[0].crop((x0, y0, x0 + 160, y0 + 120)).convert('RGB').resize((1120, 840), Image.NEAREST).save(
        ART + '/out/world_fog_edge_zoom.png', optimize=True)
    # the whole map half size, to judge repetition
    full = Image.open(HERE + '/day.png').convert('RGBA')
    cleared = reveal(data['W'], data['H'], route)
    over(full, compose(cleared)).convert('RGB').resize((data['W'] // 2, data['H'] // 2), Image.NEAREST).save(
        ART + '/out/world_fog_full.png', optimize=True)
    print('previews written')


if __name__ == '__main__':
    {'stamps': make_stamps, 'preview': preview}[sys.argv[1] if len(sys.argv) > 1 else 'preview']()
