"""Check live.json and the water frames by placing moving things on the day map the way the app would.
python3 preview.py  -> ../out/world_live_preview.png, ../out/world_paths_check.png, ../out/world_live.gif"""
import json, math, os, sys, random
HERE = os.path.dirname(os.path.abspath(__file__)); ART = os.path.dirname(HERE)
sys.path[:0] = [ART, HERE]
from PIL import Image, ImageDraw
import pix, props

live = json.load(open(HERE + '/live.json')); data = json.load(open(HERE + '/data.json'))
day = Image.open(HERE + '/day.png').convert('RGBA')
water = [Image.open(f'{HERE}/water_{i}.png').convert('RGBA') for i in range(4)]
S = props.sheet
_c = {}


def spr(n, f, flip=False):
    k = (n, f % len(S['sprites'][n]['frames']), flip)
    if k not in _c:
        _c[k] = (pix.render(S, n, k[1], flip=flip), S['sprites'][n]['anchor'])
    return _c[k]


def along(path, d, loop=False):
    q = path + path[:1] if loop else path
    L = [math.dist(a, b) for a, b in zip(q, q[1:])]
    d %= sum(L)
    for (a, b), l in zip(zip(q, q[1:]), L):
        if d <= l and l:
            return a[0] + (b[0] - a[0]) * d / l, a[1] + (b[1] - a[1]) * d / l, b[0] - a[0], b[1] - a[1]
        d -= l
    return q[-1][0], q[-1][1], 1, 0


def put(im, name, x, y, f=0, flip=False):
    s, (ax, ay) = spr(name, f, flip)
    if flip:
        ax = s.width - ax
    im.alpha_composite(s, (max(int(x) - ax, 0), max(int(y) - ay, 0)))


def frame(t):
    im = day.copy()
    im.alpha_composite(water[int(t) % 4])
    r = random.Random(5)
    for c in live['cars']:
        x, y, dx, dy = along(c['path'], r.random() * 4000 + c['speed'] * t)
        if r.random() > .5:
            continue
        col = c['colour']
        if abs(dx) >= abs(dy):
            put(im, f'car.{col}.e', x, y, flip=dx < 0) if 8 < x < data['W'] - 8 and 8 < y < data['H'] - 8 else None
        elif 8 < x < data['W'] - 8 and 12 < y < data['H'] - 12:
            put(im, f'car.{col}.{"s" if dy > 0 else "n"}', x, y)
    for b in live['buses']:
        x, y, dx, dy = along(b['path'], r.random() * 3000 + b['speed'] * t)
        if 14 < x < data['W'] - 14 and 14 < y < data['H'] - 14:
            if abs(dx) >= abs(dy):
                put(im, 'bus.e', x, y, flip=dx < 0)
            else:
                put(im, 'bus.s' if dy > 0 else 'bus.n', x, y)
    for b in live['bikes']:
        x, y, dx, dy = along(b['path'], r.random() * 2000 + b['speed'] * t)
        if 8 < x < data['W'] - 8 and 14 < y < data['H'] - 8:
            put(im, 'bike.e', x, y, int(t * 8), dx < 0)
    for b in live['boats']:
        x, y, dx, dy = along(b['path'], b['speed'] * t + 40, True)
        put(im, b['sprite'], x, y, int(t * 2), dx < 0)
    x, y, dx, dy = along(live['seaplane']['path'], 130 + 40 * t)
    put(im, 'seaplane.e', x, y, int(t * 8), dx < 0)
    for i, p in enumerate(live['birds']['paths']):
        x, y, *_ = along(p, 420 + i * 130 + 30 * t)
        for j, (ox, oy) in enumerate(((0, 0), (-8, 5), (-6, -7))):
            if 6 < x + ox < data['W'] - 6 and 6 < y + oy < data['H'] - 6:
                put(im, 'bird', x + ox, y + oy, int(t * 6) + j)
    for i, (x, y) in enumerate(live['smoke']['points']):
        if 8 < x < data['W'] - 8 and 12 < y:
            put(im, 'smoke', x, y - 2, int(t * 2) + i)
    for x, y in live['steam']['points']:
        put(im, 'steam', x, y, int(t * 4))
    for i, (x, y) in enumerate(live['fountains']['points']):
        put(im, 'fountain', x, y, int(t * 4) + i)
    return im


if __name__ == '__main__':
    out = os.path.join(ART, 'out')
    boxes = [(980, 880, 1240, 1080), (240, 1830, 500, 2030)]
    frames = [frame(k / 4) for k in range(8)]
    sheets = []
    for im in frames:
        sh = Image.new('RGB', (260 * 2 * 3 + 30, 200 * 3 + 20), pix.palette().rgb('paper.cream'))
        for i, bx in enumerate(boxes):
            sh.paste(im.crop(bx).convert('RGB').resize((780, 600), Image.NEAREST), (10 + i * 790, 10))
        sheets.append(sh)
    sheets[0].save(out + '/world_live_preview.png', optimize=True)
    sheets[0].save(out + '/world_live.gif', save_all=True, append_images=sheets[1:], duration=250, loop=0, optimize=True)
    check = day.convert('RGB').copy()
    d = ImageDraw.Draw(check)
    for c in live['cars']:
        d.line([tuple(p) for p in c['path']], fill=(255, 0, 255), width=1)
    for b in live['bikes']:
        d.line([tuple(p) for p in b['path']], fill=(0, 0, 0), width=2)
    for b in live['boats']:
        d.line([tuple(p) for p in b['path'] + b['path'][:1]], fill=(255, 255, 0), width=2)
    d.line([tuple(p) for p in live['seaplane']['path']], fill=(255, 0, 0), width=2)
    for x, y in data['route']:
        pass
    d.line([tuple(p) for p in data['route']], fill=(255, 0, 0), width=3)
    for x, y in data['spots']:
        d.ellipse((x - 9, y - 9, x + 9, y + 9), outline=(255, 0, 0), width=3)
    for c in data['cafes']:
        d.ellipse((c['x'] - 5, c['y'] - 5, c['x'] + 5, c['y'] + 5), fill=(255, 128, 0))
    for l in data['landmarks']:
        d.rectangle((l['x'] - 6, l['y'] - 6, l['x'] + 6, l['y'] + 6), outline=(0, 0, 0), width=3)
        d.text((l['x'] - 20, l['label_y']), l['name'], fill=(0, 0, 0))
    check.resize((800, 1130), Image.LANCZOS).save(out + '/world_paths_check.png')
    check.crop((820, 800, 1400, 1550)).resize((870, 1125), Image.LANCZOS).save(out + '/world_route_check.png')
    print('ok')


def times():
    """day / dusk / night / winter side by side: whole map and two close-ups"""
    names = ('day', 'dusk', 'night', 'winter')
    ims = [Image.open(f'{HERE}/{n}.png').convert('RGB') for n in names]
    W_, H_ = ims[0].size
    out = os.path.join(ART, 'out')
    for suffix, box, k in (('full', (0, 0, W_, H_), .5), ('harbour', (1060, 40, 1600, 740), 1), ('gastown', (900, 850, 1300, 1250), 2)):
        w, h = int((box[2] - box[0]) * k), int((box[3] - box[1]) * k)
        sheet = Image.new('RGB', (w * 4 + 30, h), pix.palette().rgb('paper.cream'))
        for i, im in enumerate(ims):
            sheet.paste(im.crop(box).resize((w, h), Image.NEAREST), (i * (w + 10), 0))
        sheet.save(f'{out}/world_times_{suffix}.png', optimize=True)
    print('times ok')


if __name__ == '__main__':
    times()
