"""Phone-size proofs on the new map (reads the other artists' sprite files, writes only world_* images).

    python3 mock.py screen    -> ../out/world_mock_screen[_night].png   home at rest: area chip, Walk, Satchel, credit
                                 ../out/world_mock_card[_night].png     the same place with the story card open
    python3 mock.py labels    -> ../out/world_labels_k6.png (1170x2532 @3x), world_labels_k4.png (750x1334 @2x),
                                 world_labels_fallback.png (the park name that needs the second font)
    python3 mock.py actors    -> ../out/world_char_on_map.png, world_incontext_day.png, world_incontext_night.png

The home screen is UX_SPEC.md section 2.5 (night skin: section 7). The controls are pixel pills, the spec's
recommended style C: PROVISIONAL, the owner has not chosen it. Every run checks that nothing covers the steam clock.
"""
import json, math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.dirname(HERE)
OUT = os.path.join(ART, 'out')
sys.path[:0] = [ART, os.path.join(ART, 'char'), HERE]
sys.dont_write_bytecode = True
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import pix, loader, fog, glyphs
from export import on_road
from people import PEOPLE

P = pix.palette()
C = P.rgb
data = json.load(open(HERE + '/data.json', encoding='utf-8'))
live = json.load(open(HERE + '/live.json'))
props = pix.load(HERE + '/props.json')
pets, icons, ref = (pix.load(os.path.join(ART, n)) for n in ('pets.json', 'icons.json', 'ref.json'))
CHAR = loader.load()
FONT = glyphs.PRIMARY                                   # Jersey 15
SYSTEM = '/usr/share/fonts/opentype/inter/Inter-%s.otf'  # stands in for the iOS system font
W, H = data['W'], data['H']
# the player in the character sheet's default colours; never a red cap (nobody else's hero)
ME = dict(hatStyle='cap', bagStyle='backpack', shoes='snow')
if loader.DEFAULT['hat'] == 'tomato':
    ME['hat'] = 'sun'
STORY = ('The clock keeper', 'That "antique" steam clock? It was built in 1977 to cover a steam vent in the sidewalk.')
CREDIT = ('OpenFreeMap © OpenMapTiles Data from', 'OpenStreetMap · City of Vancouver')
_maps = {}


def base(name):
    if name not in _maps:
        _maps[name] = Image.open(f'{HERE}/{name}.png').convert('RGBA')
    return _maps[name]


def _clock_box():
    """the steam clock's pixels in map coordinates (nothing may cover it)"""
    s = props['sprites']['landmark.steamclock']
    l = next(l for l in data['landmarks'] if l['id'] == 'steamclock')
    x0, y0, x1, y1 = pix.render(props, 'landmark.steamclock', 0).getbbox()
    ax, ay = s['anchor']
    return (l['x'] - ax + x0, l['y'] - ay + y0, l['x'] - ax + x1, l['y'] - ay + y1)


CLOCK = _clock_box()


def hits(a, b):
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


def spr_box(sheet, name, x, y):
    ax, ay = sheet['sprites'][name]['anchor']
    x0, y0, x1, y1 = pix.render(sheet, name, 0).getbbox()
    return (x - ax + x0, y - ay + y0, x - ax + x1, y - ay + y1)


def put(im, sheet, name, x, y, frame=0, flip=False, night=False, strength=1.0, choice=None):
    s = sheet['sprites'].get(name)
    if not s:
        return
    spr = pix.render(sheet, name, frame, choice, flip=flip)
    if night:
        lit = pix.mask_of(spr, s.get('emissive', [])) if s.get('emissive') else None
        spr = pix.tint(spr, 'night', lit, strength)
    ax, ay = s['anchor']
    if flip:
        ax = spr.width - ax
    X, Y = int(x) - ax, int(y) - ay
    if X < im.width and Y < im.height and X + spr.width > 0 and Y + spr.height > 0:
        im.alpha_composite(spr, (max(X, 0), max(Y, 0)), (max(-X, 0), max(-Y, 0)))


def along(path, d, loop=False):
    q = path + path[:1] if loop else path
    L = [math.dist(a, b) for a, b in zip(q, q[1:])]
    d %= sum(L)
    for (a, b), l in zip(zip(q, q[1:]), L):
        if d <= l and l:
            return a[0] + (b[0] - a[0]) * d / l, a[1] + (b[1] - a[1]) * d / l, b[0] - a[0], b[1] - a[1]
        d -= l
    return q[-1][0], q[-1][1], 1, 0


def traffic(im, ox, oy, night, t=3.0, keep_clear=()):
    """cars, buses and boats from live.json, as the app would draw them"""
    import random
    r = random.Random(5)
    for kind, lst in (('car', live['cars']), ('bus', live['buses'])):
        for c in lst:
            x, y, dx, dy = along(c['path'], r.random() * 4000 + c['speed'] * t)
            if kind == 'car' and r.random() > .5:
                continue
            if any(b[0] - 8 <= x <= b[2] + 8 and b[1] - 8 <= y <= b[3] + 8 for b in keep_clear):
                continue
            stem = f'car.{c["colour"]}' if kind == 'car' else 'bus'
            if abs(dx) >= abs(dy):
                put(im, props, f'{stem}.e', x - ox, y - oy, flip=dx < 0, night=night)
            else:
                put(im, props, f'{stem}.{"s" if dy > 0 else "n"}', x - ox, y - oy, night=night)
    for b in live['boats']:
        x, y, dx, dy = along(b['path'], b['speed'] * t + 40, True)
        put(im, props, b['sprite'], x - ox, y - oy, flip=dx < 0, night=night)


def scaled(name, k):
    return name.resize((name.width * k, name.height * k), Image.NEAREST)


def world_view(ox, oy, w, h, walks, night=False, hero=None):
    """map + water + traffic + fog + player and pet, at world resolution.
    walks = list of polylines already explored (map coordinates), or None for no fog."""
    day = base('day').crop((ox, oy, ox + w, oy + h))
    im = base('night' if night else 'day').crop((ox, oy, ox + w, oy + h))
    water = base('water_0').crop((ox, oy, ox + w, oy + h))
    im.alpha_composite(pix.tint(water, 'night') if night else water)
    traffic(im, ox, oy, night, keep_clear=[CLOCK] + ([(hero[0] - 24, hero[1] - 30, hero[0] + 12, hero[1] + 6)] if hero else []))
    if hero and night:
        im = loader.lantern_pool(im, day, hero[0] - ox, hero[1] - oy, CHAR)
    if walks is None:
        cleared = np.ones((h, w), bool)
    else:
        cleared = np.zeros((h, w), bool)
        for walk in walks:
            cleared |= fog.reveal(w, h, [(x - ox, y - oy) for x, y in walk])
        veil = fog.compose(cleared, 0, ox, oy)
        im.alpha_composite(pix.tint(veil, 'night', strength=.8) if night else veil)
    if hero:
        hx, hy = hero[0] - ox, hero[1] - oy
        d = ImageDraw.Draw(im)
        d.ellipse((hx - 7, hy - 2, hx + 7, hy + 2), fill=C('ink.1'))
        d.ellipse((hx - 21, hy + 1, hx - 10, hy + 4), fill=C('ink.1'))
        spr = loader.compose(CHAR, ME, 'down', 'idle', 0)
        if night:
            spr = pix.tint(spr, 'night', loader.emissive_mask(CHAR, ME), strength=.45)
        loader.here_ring(im, hx, hy, CHAR, 1, player=spr)
        put(im, pets, 'pet.dog.idle.down', hx - 16, hy + 3, 0, night=night, strength=.45)
        im.alpha_composite(spr, (int(hx) - 12, int(hy) - 30))
    return im, cleared


# ---------------------------------------------------------------- names on the map
def name_image(lines, angle, dev, pt=18):
    """paper.white with a 4 pt ink stroke (2 pt shows outside the glyph), turned to the street's screen angle.
    Each line is set whole in Jersey 15, or in Unifont when Jersey 15 lacks a character."""
    ss = 4
    sw = int(round(2 * dev * ss))
    set_ = []
    for ln in lines:
        path = glyphs.font_for(ln)
        size = pt * dev if path == glyphs.PRIMARY else max(round(pt * dev * 48 / 54 / 16), 1) * 16
        set_.append((ln, ImageFont.truetype(path, int(size * ss))))
    probe = ImageDraw.Draw(Image.new('L', (1, 1)))
    boxes = [probe.textbbox((0, 0), ln, font=f, stroke_width=sw, anchor='ls') for ln, f in set_]
    width = max(b[2] - b[0] for b in boxes)
    heights = [b[3] - b[1] for b in boxes]
    im = Image.new('RGBA', (width + 2 * ss, sum(heights) + 2 * ss * len(set_)))
    d = ImageDraw.Draw(im)
    y = ss
    for (ln, f), b, hh in zip(set_, boxes, heights):
        d.text(((im.width - (b[2] - b[0])) // 2 - b[0], y - b[1]), ln, font=f, anchor='ls', fill=C('paper.white'),
               stroke_width=sw, stroke_fill=C('ink.0'))
        y += hh + 2 * ss
    if angle:
        im = im.rotate(-angle, resample=Image.BICUBIC, expand=True)
    pad = Image.new('RGBA', (-(-im.width // ss) * ss, -(-im.height // ss) * ss))
    pad.paste(im, (0, 0))
    out = pad.reduce(ss)
    return out.crop(out.getbbox())


_road = None


def labels(screen, ox, oy, k, dev, cleared, keep_out=()):
    """street names: only where the whole name lies on visible road, explored, clear of chrome, markers,
    the player and the clock. Returns [(name, box)]."""
    global _road
    if _road is None:
        _road = np.array(Image.open(HERE + '/road_mask.png').convert('L')) > 0
    h, w = cleared.shape
    taken = list(keep_out)
    drawn = []
    by_name = {}
    for x, y, name, vert, ang in data['names']:
        by_name.setdefault(name, []).append((x, y, ang))
    target = (w / 2, h * .5)
    for name in sorted(by_name, key=lambda n: min(math.dist((x - ox, y - oy), target) for x, y, _ in by_name[n])):
        cands = []
        for x, y, ang in by_name[name]:
            ux, uy = math.cos(math.radians(ang)), math.sin(math.radians(ang))
            for slide in range(-66, 67, 6):
                cx, cy = x + ux * slide, y + uy * slide
                if 0 <= cx - ox < w and 0 <= cy - oy < h:
                    cands.append((math.dist((cx - ox, cy - oy), target), cx, cy, ang))
        if not cands:
            continue
        im = None
        for _, cx, cy, ang in sorted(cands):
            if im is None or im[0] != ang:
                im = (ang, name_image([name], ang, dev))
            pic = im[1]
            sx, sy = int((cx - ox) * k - pic.width / 2), int((cy - oy) * k - pic.height / 2)
            if sx < 0 or sy < 0 or sx + pic.width > screen.width or sy + pic.height > screen.height:
                continue
            length = glyphs_width(name) / k * dev + 2
            mid, band = on_road(_road, cx, cy, ang, length)
            if mid < .97 or band < .9:
                continue
            ux, uy = math.cos(math.radians(ang)), math.sin(math.radians(ang))
            ends = [(cx - ox + ux * t - uy * o, cy - oy + uy * t + ux * o)
                    for t in np.linspace(-length / 2, length / 2, 9) for o in (-4, 4)]
            if not all(0 <= int(a) < w and 0 <= int(b) < h and cleared[int(b), int(a)] for a, b in ends):
                continue
            # boxes along the slanted name, so a diagonal label does not claim its whole bounding square
            r = 6 * dev
            parts = [(px - r, py - r, px + r, py + r) for px, py in
                     (((cx - ox + ux * t) * k, (cy - oy + uy * t) * k) for t in np.arange(-length / 2, length / 2 + 1, 4))]
            if any(hits(a, b) for a in parts for b in taken):
                continue
            taken += parts
            screen.alpha_composite(pic, (sx, sy))
            drawn.append((name, (sx, sy, sx + pic.width, sy + pic.height), parts))
            break
    return drawn


def glyphs_width(name, pt=18):
    """advance width of a name in screen points"""
    return ImageFont.truetype(glyphs.font_for(name), pt * 3).getlength(name) / 3


# ---------------------------------------------------------------- markers
def marker(screen, name, x, y, ox, oy, k, dev):
    """fixed screen size (2 pt per marker pixel), whatever the map zoom"""
    m = 2 * dev
    spr = scaled(pix.render(icons, name, 0), m)
    ax, ay = icons['sprites'][name]['anchor']
    screen.alpha_composite(spr, (int((x - ox) * k - ax * m), int((y - oy) * k - ay * m)))


def marker_box(name, x, y, ox, oy, k, dev):
    m = 2 * dev
    x0, y0, x1, y1 = pix.render(icons, name, 0).getbbox()
    ax, ay = icons['sprites'][name]['anchor']
    X, Y = int((x - ox) * k - ax * m), int((y - oy) * k - ay * m)
    return (X + x0 * m, Y + y0 * m, X + x1 * m, Y + y1 * m)


# ---------------------------------------------------------------- chrome (screen space, in points)
def nine(name, w, h):
    s = pix.render(ref, name, 0)
    im = Image.new('RGBA', (w, h))
    xs = [(0, 4, 0, 4), (4, s.width - 4, 4, w - 4), (s.width - 4, s.width, w - 4, w)]
    ys = [(0, 4, 0, 4), (4, s.height - 4, 4, h - 4), (s.height - 4, s.height, h - 4, h)]
    for sx0, sx1, dx0, dx1 in xs:
        for sy0, sy1, dy0, dy1 in ys:
            im.paste(s.crop((sx0, sy0, sx1, sy1)).resize((dx1 - dx0, dy1 - dy0), Image.NEAREST), (dx0, dy0))
    return im


def capsule(w, h, face, glint, bevel, rim=None):
    """stair-stepped pill in UI pixels: 1U ink outline, 1U highlight on top, 2U edge underneath"""
    r = h / 2
    yy, xx = np.mgrid[0:h, 0:w] + .5
    m = (xx - np.clip(xx, r, w - r)) ** 2 + (yy - r) ** 2 <= r * r

    def inside(mask, dy, dx):
        p = np.pad(mask, 3)
        return p[3 + dy:3 + dy + h, 3 + dx:3 + dx + w]
    inner = m & inside(m, -1, 0) & inside(m, 1, 0) & inside(m, 0, -1) & inside(m, 0, 1)
    a = np.zeros((h, w, 4), np.uint8)
    a[inner] = (*C(face), 255)
    a[inner & ~(inside(inner, 1, 0) & inside(inner, 2, 0)) & (yy > h * .5)] = (*C(bevel), 255)
    a[inner & ~(inside(inner, -1, 0) & inside(inner, -1, -1)) & (yy < h * .45) & (xx < w - r * .7)] = (*C(glint), 255)
    if rim:
        core = inner & inside(inner, -1, 0) & inside(inner, 1, 0) & inside(inner, 0, -1) & inside(inner, 0, 1)
        a[inner & ~core] = (*C(rim), 255)
    a[m & ~inner] = (*C('ink.0'), 255)
    return Image.fromarray(a)


def rows_art(rows, colours):
    im = Image.new('RGBA', (len(rows[0]), len(rows)))
    for j, r in enumerate(rows):
        for i, ch in enumerate(r):
            if ch in colours:
                im.putpixel((i, j), (*C(colours[ch]), 255))
    return im


# the Satchel art UX_SPEC asks for: a bag with a magnifier on it (1 px margin for the night skin's light outline)
BAG = ['...............',
       '....kkkk.......',
       '...k....k......',
       '.kkkkkkkkkk....',
       '.kmmmmmmmmk....',
       '.kmmyymkkkk....',
       '.kbbyykggggk...',
       '.kbbbkgwwgggk..',
       '.kbbbkgwggggk..',
       '.kbbbkggggggk..',
       '.kbbbbkggggk...',
       '.kkkkkkkkkkkk..',
       '...........kkk.',
       '............kk.',
       '...............']


class Chrome:
    """draws the controls at @dev device pixels per point; UI pixel U = 3 pt"""
    def __init__(self, size, dev, night):
        self.im = Image.new('RGBA', size)
        self.d = ImageDraw.Draw(self.im)
        self.dev, self.U, self.night = dev, 3 * dev, night
        self.boxes = []

    def p(self, v):
        return int(round(v * self.dev))

    def paste(self, spr, x, y, k=None, shadow=False, solid=True):
        """spr is in UI pixels; (x, y) in points"""
        big = scaled(spr, k or self.U)
        X, Y = self.p(x), self.p(y)
        if shadow:
            sh = Image.new('RGBA', big.size, (*C('ink.0'), 0))
            sh.putalpha(big.getchannel('A').point(lambda v: 102 if v else 0))
            self.im.alpha_composite(sh, (X, Y + self.U))
        self.im.alpha_composite(big, (X, Y))
        if solid:
            self.boxes.append((X, Y, X + big.width, Y + big.height + (self.U if shadow else 0)))

    def text(self, x, y, s, pt, fill, anchor='la'):
        self.d.text((self.p(x), self.p(y)), s, font=ImageFont.truetype(FONT, self.p(pt)), fill=C(fill), anchor=anchor)

    def width(self, s, pt):
        return ImageFont.truetype(FONT, self.p(pt)).getlength(s) / self.dev

    @property
    def ink(self):
        return 'paper.cream' if self.night else 'ink.0'

    def pill(self, x, y, wu, hu, go=False):
        if go:
            face = capsule(wu, hu, 'mint.mid', 'leaf.hi', 'mint.lo')
        elif self.night:
            face = capsule(wu, hu, 'ink.0', 'paper.cream', 'ink.1', 'sand.trim')
        else:
            face = capsule(wu, hu, 'paper.cream', 'paper.white', 'sand.trim')
        self.paste(face, x, y, shadow=True)

    def status_bar(self):
        col = (255, 255, 255) if self.night else (17, 17, 17)
        d, p = self.d, self.p
        d.text((p(36), p(15)), '9:41', font=ImageFont.truetype(SYSTEM % 'SemiBold', p(17)), fill=col)
        for i, hh in enumerate((4, 6.5, 9, 12)):
            d.rounded_rectangle((p(296 + i * 5), p(31 - hh), p(299 + i * 5), p(31)), p(1), fill=col)
        for r in (11, 7, 3):
            d.arc((p(328 - r), p(31 - r), p(328 + r), p(31 + r)), 228, 312, fill=col, width=p(2.4))
        d.rounded_rectangle((p(340), p(19), p(364), p(31)), p(3.5), outline=col, width=p(1))
        d.rounded_rectangle((p(342), p(21), p(359), p(29)), p(2), fill=col)
        d.rectangle((p(365.5), p(23), p(367), p(27)), fill=col)

    def area_chip(self, area='Gastown', percent=31):
        x, y = 69, 54
        self.pill(x, y, 84, 18)
        face = capsule(14, 14, 'water.sky', 'paper.white', 'water.sky')
        a = np.array(face)
        head = np.array(loader.compose(CHAR, ME, 'down', 'idle', 0).crop((5, 6, 19, 20)))
        yy, xx = np.mgrid[0:14, 0:14] + .5
        m = ((xx - 7) ** 2 + (yy - 7) ** 2 <= 36) & (head[..., 3] > 0)
        a[m] = head[m]
        self.paste(Image.fromarray(a), x + 9, y + 6, solid=False)
        self.text(x + 58, y + 6, f'{area} {percent}%', 24, self.ink)
        bar = Image.new('RGBA', (56, 4), (*C('sand.trim' if self.night else 'ink.0'), 255))
        d = ImageDraw.Draw(bar)
        d.rectangle((1, 1, 54, 2), fill=C('ink.1' if self.night else 'sand.hi'))
        d.rectangle((1, 1, max(1, round(54 * percent / 100)), 2), fill=C('orange.hi'))
        self.paste(bar, x + 58, y + 34, solid=False)

    def walk_button(self):
        """at rest the button wears the walk boot (icons.json). UX_SPEC's lantern means "recording", and a small
        unlit lantern read as a tin can, so no lantern is drawn until it can be a lit one."""
        x, y = 96, 734
        self.pill(x, y, 66, 20, go=True)
        tw = self.width('Walk', 30)
        sx = x + (198 - 36 - 10 - tw) / 2
        self.paste(pix.render(icons, 'icon.walk', 0), sx, y + 12, solid=False)
        self.text(sx + 46, y + 29, 'Walk', 30, 'ink.0', anchor='lm')

    def satchel(self):
        x, y = 314, 734
        self.pill(x, y, 20, 20)
        cols = {'k': 'ink.0', 'm': 'orange.mid', 'b': 'orange.lo', 'y': 'gold.mid', 'w': 'paper.white', 'g': 'water.shine'}
        art_ = rows_art(BAG, cols)
        if self.night:                                    # a light outline, so the bag reads on the ink button
            a = np.array(art_)
            on = np.pad(a[..., 3] > 0, 1)
            halo = (on[:-2, 1:-1] | on[2:, 1:-1] | on[1:-1, :-2] | on[1:-1, 2:]) & ~on[1:-1, 1:-1]
            a[halo] = (*C('paper.cream'), 255)
            art_ = Image.fromarray(a)
        self.paste(art_, x + 6, y + 6, solid=False)

    def credit(self, bottom=826):
        f = ImageFont.truetype(SYSTEM % 'Regular', self.p(11))
        wpt = max(f.getlength(s) for s in CREDIT) / self.dev + 10
        x, y = 8, bottom - 29
        box = (self.p(x), self.p(y), self.p(x + wpt), self.p(y + 29))
        self.d.rectangle(box, fill=C('ink.0' if self.night else 'paper.cream'))
        for i, s in enumerate(CREDIT):
            self.d.text((self.p(x + 5), self.p(y + 2 + i * 13)), s, font=f, fill=C(self.ink))
        self.boxes.append(box)

    def home_indicator(self):
        col = (255, 255, 255) if self.night else (17, 17, 17)
        self.d.rounded_rectangle((self.p(125), self.p(831), self.p(265), self.p(836)), self.p(2.5), fill=col)

    def story_card(self, top=540):
        x = 9
        plate = nine('ui.window', 124, 90)
        if self.night:                                    # night skin: ink fill, sand-trim frame
            a = np.array(plate)
            for src, dst in (('paper.cream', 'ink.0'), ('paper.white', 'ink.1')):
                m = (a[..., :3] == C(src)).all(-1) & (a[..., 3] > 0)
                a[m, :3] = C(dst)
            plate = Image.fromarray(a)
        self.paste(plate, x, top, shadow=True)
        self.paste(pix.render(icons, 'icon.story', 0), x + 17, top + 15, solid=False)
        self.text(x + 62, top + 33, STORY[0], 30, self.ink, anchor='lm')
        words, lines, cur = STORY[1].split(), [], ''
        for wd in words:
            t = (cur + ' ' + wd).strip()
            if self.width(t, 24) > 330 and cur:
                lines.append(cur)
                cur = wd
            else:
                cur = t
        lines.append(cur)
        for i, ln in enumerate(lines):
            self.text(x + 21, top + 66 + i * 27, ln, 24, self.ink)
        self.text(x + 21, top + 70 + len(lines) * 27 + 6, 'Read the story >', 24, 'violet.hi' if self.night else 'violet.lo')
        self.paste(capsule(110, 17, 'mint.mid', 'leaf.hi', 'mint.lo'), x + 21, top + 201, shadow=True, solid=False)
        self.text(x + 21 + 165, top + 201 + 25, 'Keep walking', 30, 'ink.0', anchor='mm')


# ---------------------------------------------------------------- the two screens
def route_at(i, d):
    """the point d metres past route point i"""
    a, b = data['route'][i], data['route'][i + 1]
    L = math.dist(a, b)
    return (round(a[0] + (b[0] - a[0]) * d / L), round(a[1] + (b[1] - a[1]) * d / L))


# No campfire is drawn: every bit of ground around this spot is road, roof or rail yard.


def the_walk():
    """today's walk up Water St past the clock to the player, and two streets walked before"""
    route = [tuple(p) for p in data['route']]
    at = next(i for i in range(len(route) - 1) if math.dist(route[i], (1111, 1019)) < 3 and route[i + 1][1] > 1100)
    hero = route_at(at, 52)                  # well below the clock: the whole clock shows above the cap
    walks = [route[:at + 1] + [hero], [hero] + route[at + 1:at + 7], [(1111, 1019), (1062, 1047), (1030, 1064)]]
    return walks, hero


def screen(night=False, card=False, size=(1170, 2532), dev=3, k=6):
    walks, hero = the_walk()
    w, h = size[0] // k, size[1] // k
    ox, oy = hero[0] - w // 2 - 2, hero[1] - int(h * .47)
    im, cleared = world_view(ox, oy, w, h, walks, night, hero)
    out = scaled(im, k)

    ui = Chrome(size, dev, night)
    ui.status_bar()
    ui.boxes.append((0, 0, size[0], 54 * dev))
    ui.area_chip()
    if card:
        ui.story_card()
        ui.credit(bottom=540 - 8)
    else:
        ui.walk_button()
        ui.satchel()
        ui.credit()
    ui.home_indicator()

    def to_screen(b):
        return ((b[0] - ox) * k, (b[1] - oy) * k, (b[2] - ox) * k, (b[3] - oy) * k)
    clock = to_screen(CLOCK)
    actors = [to_screen((hero[0] - 12, hero[1] - 30, hero[0] + 12, hero[1] + 5)),
              to_screen((hero[0] - 24, hero[1] - 10, hero[0] - 8, hero[1] + 5))]

    # markers: highest priority first; anything that would touch another thing is left out
    blocked = ui.boxes + [clock] + actors
    shown = []

    def add(name, x, y):
        b = marker_box(name, x, y, ox, oy, k, dev)
        if b[0] < 12 or b[1] < 0 or b[2] > size[0] - 12 or b[3] > size[1] or any(hits(b, o) for o in blocked):
            return False
        marker(out, name, x, y, ox, oy, k, dev)
        blocked.append(b)
        shown.append((name, b))
        return True

    def seen(x, y):
        X, Y = int(x - ox), int(y - oy)
        return 0 <= X < w and 0 <= Y < h and cleared[Y, X]
    story = next(l for l in data['landmarks'] if l['id'] == 'steamclock')
    add('marker.story', story['x'], CLOCK[1] - 2)                         # found: the story at the clock
    hidden = []
    for c in data['cafes']:
        x, y = c['patio'] or (c['x'], c['y'])
        if seen(x, y):
            add('marker.cafe', x, y - 8)
        else:
            hidden.append((x, y))
    hidden += [tuple(s) for s in data['spots'][1:]] + [(hero[0] - 58, hero[1] + 62), (hero[0] + 62, hero[1] - 92)]
    add('marker.quest', hero[0] + 62, hero[1] + 26)                       # quest flags are never hidden
    n = 0
    for x, y in sorted(hidden, key=lambda p: math.dist(p, hero)):
        if not seen(x, y) and n < 3:                                      # only the 3 nearest hidden things show '?'
            n += add('marker.secret', x, y)

    player_zone = [to_screen((hero[0] - 26, hero[1] - 34, hero[0] + 15, hero[1] + 9))]
    drawn = labels(out, ox, oy, k, dev, cleared, ui.boxes + [b for _, b in shown] + [clock] + player_zone)
    out.alpha_composite(ui.im)

    covered = [('control', b) for b in ui.boxes if hits(b, clock)] + [(n_, b) for n_, b in shown if hits(b, clock)] + \
              [('player or pet', b) for b in actors if hits(b, clock)] + \
              [(n_, b) for n_, b, parts in drawn if any(hits(p_, clock) for p_ in parts)]
    on_screen = clock[0] >= 0 and clock[1] >= 0 and clock[2] <= size[0] and clock[3] <= size[1]
    path = f'{OUT}/world_mock_{"card" if card else "screen"}{"_night" if night else ""}.png'
    out.convert('RGB').save(path, optimize=True)
    print(os.path.basename(path), '| clock whole:', on_screen and not covered, covered or '',
          '| names:', [n_ for n_, *_ in drawn], '| markers:', [n_.split('.')[1] for n_, _ in shown])
    assert on_screen and not covered


# ---------------------------------------------------------------- label proofs
def label_checks():
    """the same streets at the two default zoom steps, without fog; then the park whose name needs Unifont"""
    _, hero = the_walk()
    for k, dev, size, name in ((6, 3, (1170, 2532), 'world_labels_k6'), (4, 2, (750, 1334), 'world_labels_k4')):
        w, h = size[0] // k + 1, size[1] // k + 1
        ox, oy = int(hero[0] - w * .6), int(hero[1] - h * .5)
        im, cleared = world_view(ox, oy, w, h, None, False, hero)
        out = scaled(im, k).crop((0, 0, *size))
        keep = [tuple((v - (ox, oy)[i % 2]) * k for i, v in enumerate(b))
                for b in (CLOCK, (hero[0] - 26, hero[1] - 34, hero[0] + 15, hero[1] + 9))]
        drawn = labels(out, ox, oy, k, dev, cleared, keep)
        out.convert('RGB').save(f'{OUT}/{name}.png', optimize=True)
        print(name, [n for n, *_ in drawn])
    px, py, park = next(p for p in data['parks'] if glyphs.check(glyphs.label_lines(p[2]))[0])
    k, dev, w, h = 6, 3, 195, 130
    ox, oy = px - w // 2, py - h // 2
    im, _ = world_view(ox, oy, w, h, None)
    out = scaled(im, k)
    pic = name_image(glyphs.label_lines(park), 0, dev)
    out.alpha_composite(pic, ((out.width - pic.width) // 2, (out.height - pic.height) // 2))
    out.convert('RGB').save(f'{OUT}/world_labels_fallback.png', optimize=True)
    print('world_labels_fallback', park)


# ---------------------------------------------------------------- actors against the map
def actor_checks():
    """character, pets and markers against the busy new map, day and night"""
    who = {n: l for n, _, l in PEOPLE}
    crops = (1040, 940)
    cast = [('Scout', 32, 110, 'down', 'idle'), ('Mei', 36, 52, 'right', 'walk'), ('Kofi', 118, 96, 'down', 'walk'),
            ('Nia', 150, 66, 'down', 'idle'), ('Walter', 92, 122, 'left', 'walk'), ('Sol', 148, 128, 'up', 'idle')]
    for n, x, y, *_ in cast:                                          # nobody stands in front of the steam clock
        assert not hits((crops[0] + x - 12, crops[1] + y - 30, crops[0] + x + 12, crops[1] + y + 2), CLOCK), n
    pair = []
    for night in (False, True):
        im = base('night' if night else 'day').crop((*crops, crops[0] + 180, crops[1] + 140))
        d = ImageDraw.Draw(im)
        for n, x, y, view, state in cast:
            look = dict(who[n])
            if n == 'Scout':
                look = dict(ME)
            d.ellipse((x - 7, y - 3, x + 7, y + 1), fill=C('ink.1'))
            spr = loader.compose(CHAR, look, view, state, 0)
            if night:
                spr = pix.tint(spr, 'night', loader.emissive_mask(CHAR, look, view, state, 0), strength=.45)
            im.alpha_composite(spr, (x - 12, y - 30))
        pair.append(im)
    out = Image.new('RGB', (180 * 2 * 6 + 36, 140 * 6 + 24), C('paper.cream'))
    for i, im in enumerate(pair):
        out.paste(scaled(im, 6).convert('RGB'), (12 + i * (180 * 6 + 12), 12))
    out.save(f'{OUT}/world_char_on_map.png', optimize=True)
    print(f'{OUT}/world_char_on_map.png')
    walks, hero = the_walk()
    for night, name in ((False, 'day'), (True, 'night')):
        ox, oy, w, h = hero[0] - 122, hero[1] - 140, 240, 240
        im, _ = world_view(ox, oy, w, h, walks, night, hero)
        for sp, x, y, fl, anim in (('cat', hero[0] + 26, hero[1] + 4, True, 'idle.down'),
                                   ('raccoon', hero[0] + 8, hero[1] + 36, False, 'idle.down')):
            ImageDraw.Draw(im).ellipse((x - ox - 6, y - oy - 2, x - ox + 6, y - oy + 1), fill=C('ink.1'))
            put(im, pets, f'pet.{sp}.{anim}', x - ox, y - oy, 1, flip=fl, night=night, strength=.45)
        out = scaled(im, 4)
        # markers keep one screen size: 2 px per marker pixel on this 4x sheet, as at k=4 on a 2x phone
        taken = [tuple((v - (ox, oy)[i % 2]) * 4 for i, v in enumerate(b)) for b in
                 (CLOCK, (hero[0] - 24, hero[1] - 30, hero[0] + 34, hero[1] + 8))]
        for mk, x, y in (('marker.story', 1110, CLOCK[1] - 2), ('marker.food', hero[0] - 52, hero[1] - 34),
                         ('marker.cafe', hero[0] + 24, hero[1] + 74), ('marker.spot', hero[0] - 28, hero[1] - 78),
                         ('marker.quest', hero[0] + 66, hero[1] + 20), ('marker.secret', hero[0] - 72, hero[1] + 56),
                         ('marker.memory', hero[0] + 46, hero[1] + 52)):
            b = marker_box(mk, x, y, ox, oy, 4, 2)
            if not any(hits(b, o) for o in taken):
                marker(out, mk, x, y, ox, oy, 4, 2)
                taken.append(b)
        out.convert('RGB').save(f'{OUT}/world_incontext_{name}.png', optimize=True)
        print(f'{OUT}/world_incontext_{name}.png')


if __name__ == '__main__':
    what = sys.argv[1] if len(sys.argv) > 1 else 'screen'
    if what == 'screen':
        for night in (False, True):
            screen(night, False)
            screen(night, True)
    elif what == 'labels':
        label_checks()
    else:
        actor_checks()
