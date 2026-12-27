"""Tiny pixel-art helpers shared by every artist. Needs Pillow + numpy. Read ART_BIBLE.md first.

    import sys; sys.path.insert(0, '<this folder>'); import pix
    sheet = pix.new_sheet()
    pix.add(sheet, 'icon.heart', [pix.art('''
        .##.##.
        #rr#rr#
    ''')], {'#': 'ink.0', 'r': 'rose.mid'}, w=12, h=12, fps=1, anchor=[6, 6])
    pix.save(sheet, 'icons.json')                 # validates, raises on any rule break
    pix.sheet_png(sheet, 'out/icons.png')         # labelled contact sheet, then LOOK at it

'.' is always transparent. A legend maps one character to a palette name ('leaf.mid')
or a swappable role ('top.mid'). Every file has one merged legend; add() re-keys your
local legend into it, so two artists can both use 'a' for different colours.
"""
import json, os, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')
_KEYS = ('#+abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
         '*=-:;,!?@$%^&_~<>()[]{}|/')


# ---------------------------------------------------------------- palette
def _rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


class Palette:
    def __init__(self, path=None):
        d = json.load(open(path or os.path.join(HERE, 'palette.json')))
        self.data = d
        self.colors = {f'{r}.{s}': _rgb(h) for r, steps in d['ramps'].items() for s, h in steps.items()}
        self.roles, self.swaps = d['roles'], d['swaps']

    def mapping(self, choice=None, season=None, swaps=None):
        """name->name remap for a set of user choices ({'top':'sun'}) and/or a season."""
        m = {}
        if season:
            m.update(self.data['seasons'][season]['trees'])
        table = dict(self.swaps)
        table.update(swaps or {})
        for cat, opt in (choice or {}).items():
            m.update(table[cat][opt])
        return m

    def rgb(self, name, mapping=None):
        name = (mapping or {}).get(name, name)
        name = self.roles.get(name, name)
        return self.colors[name]


_PAL = None


def palette():
    global _PAL
    if _PAL is None:
        _PAL = Palette()
    return _PAL


# ---------------------------------------------------------------- authoring
def art(text):
    """Multi-line string -> list of rows. Blank lines and indentation are ignored."""
    return [ln.strip() for ln in text.strip('\n').split('\n') if ln.strip()]


def sym(half_rows):
    """Draw the left half, get a symmetric sprite (row + reversed row)."""
    return [r + r[::-1] for r in half_rows]


def place(rows, w, h, x=None, y=None):
    """Put small art on a w*h canvas. Default: centred, sitting 2 px above the bottom edge."""
    rw, rh = max(map(len, rows)), len(rows)
    x = (w - rw) // 2 if x is None else x
    y = h - rh - 2 if y is None else y
    g = [['.'] * w for _ in range(h)]
    for j, r in enumerate(rows):
        for i, c in enumerate(r):
            if c != '.' and 0 <= i + x < w and 0 <= j + y < h:
                g[j + y][i + x] = c
    return [''.join(r) for r in g]


def shift(rows, dx=0, dy=0):
    return place(rows, len(rows[0]), len(rows), dx, dy)


def overlay(*layers):
    """Stack same-size row lists, later wins."""
    g = [list(r) for r in layers[0]]
    for lay in layers[1:]:
        for j, r in enumerate(lay):
            for i, c in enumerate(r):
                if c != '.':
                    g[j][i] = c
    return [''.join(r) for r in g]


def outline(rows, key='#', over=None):
    """4-neighbour ink outline on empty pixels touching filled ones. Needs a 1 px empty margin.
    over=body rows for an overlay layer (hair, hat): no ink where the body already has a pixel."""
    h, w = len(rows), len(rows[0])
    full = lambda i, j: 0 <= i < w and 0 <= j < h and rows[j][i] != '.'
    free = lambda i, j: rows[j][i] == '.' and (over is None or over[j][i] == '.')
    return [''.join(key if free(i, j) and (full(i - 1, j) or full(i + 1, j) or full(i, j - 1) or full(i, j + 1))
                    else rows[j][i] for i in range(w)) for j in range(h)]


def new_sheet(swaps=None):
    return {'legend': {}, 'sprites': {}, 'swaps': palette().swaps if swaps is None else swaps}


def add(sheet, name, frames, legend, w, h, fps=1, anchor=None, **extra):
    """Add a sprite. frames = list of row lists. extra: head=[[dx,dy],..], emissive=[names], attach='head'."""
    glob = sheet['legend']
    rev = {v: k for k, v in glob.items()}
    trans = {'.': '.'}
    for k, v in legend.items():
        if v not in rev:
            pref = [k] + list(_KEYS)
            nk = next(c for c in pref if c not in glob and c != '.')
            glob[nk] = v
            rev[v] = nk
        trans[k] = rev[v]
    out = []
    for n, fr in enumerate(frames):
        bad = {c for r in fr for c in r} - set(trans)
        if bad:
            raise ValueError(f'{name} frame {n}: keys {sorted(bad)} missing from legend')
        out.append([''.join(trans[c] for c in r) for r in fr])
    sheet['sprites'][name] = dict(w=w, h=h, fps=fps, anchor=anchor or [w // 2, h - 2], frames=out, **extra)
    return sheet


def validate(sheet):
    pal, errs = palette(), []
    for k, v in sheet['legend'].items():
        if len(k) != 1 or k == '.':
            errs.append(f'bad legend key {k!r}')
        if pal.roles.get(v, v) not in pal.colors:
            errs.append(f'legend {k!r}: {v!r} is not a palette colour or role')
    for n, s in sheet['sprites'].items():
        if not s['frames']:
            errs.append(f'{n}: no frames')
        for i, fr in enumerate(s['frames']):
            if len(fr) != s['h'] or any(len(r) != s['w'] for r in fr):
                errs.append(f'{n}[{i}]: size is not {s["w"]}x{s["h"]} (got {sorted({len(r) for r in fr})}x{len(fr)})')
            unk = {c for r in fr for c in r} - set(sheet['legend']) - {'.'}
            if unk:
                errs.append(f'{n}[{i}]: unknown keys {sorted(unk)}')
        if 'head' in s and len(s['head']) != len(s['frames']):
            errs.append(f'{n}: head offsets must match frame count')
    return errs


def save(sheet, path):
    errs = validate(sheet)
    if errs:
        raise ValueError('\n'.join(errs))
    rows = lambda f: '[' + ',\n    '.join(json.dumps(r) for r in f) + ']'
    sp = []
    for n, s in sheet['sprites'].items():
        meta = ','.join(f'{json.dumps(k)}:{json.dumps(v)}' for k, v in s.items() if k != 'frames')
        sp.append(f' {json.dumps(n)}:{{{meta},"frames":[\n   ' + ',\n   '.join(rows(f) for f in s['frames']) + ']}')
    open(path, 'w').write('{"legend":' + json.dumps(sheet['legend']) + ',\n"sprites":{\n' + ',\n'.join(sp)
                          + '},\n"swaps":' + json.dumps(sheet['swaps']) + '}\n')


def load(path):
    return json.load(open(path))


# ---------------------------------------------------------------- rendering
def render(sheet, name, frame=0, choice=None, season=None, scale=1, flip=False, auto_outline=False):
    """One frame as RGBA. choice={'top':'sun','skin':'deep'}. auto_outline bakes ink.0 round unoutlined art."""
    pal = palette()
    s = sheet['sprites'][name]
    rows = s['frames'][frame % len(s['frames'])]
    m = pal.mapping(choice, season, sheet.get('swaps'))
    lut = {k: (*pal.rgb(v, m), 255) for k, v in sheet['legend'].items()}
    a = np.zeros((s['h'], s['w'], 4), np.uint8)
    for j, r in enumerate(rows):
        for i, c in enumerate(r):
            if c != '.':
                a[j, i] = lut[c]
    if auto_outline:
        on = np.pad(a[..., 3] > 0, 1)
        near = (on[:-2, 1:-1] | on[2:, 1:-1] | on[1:-1, :-2] | on[1:-1, 2:]) & ~on[1:-1, 1:-1]
        a[near] = (*pal.colors['ink.0'], 255)
    im = Image.fromarray(a)
    if flip:
        im = im.transpose(Image.FLIP_LEFT_RIGHT)
    return im.resize((im.width * scale, im.height * scale), Image.NEAREST) if scale != 1 else im


def compose(sheet, body, layers=(), frame=0, choice=None, flip=False, under=()):
    """Character = under layers + body + overlay layers. Overlays move by body['head'][frame]."""
    b = sheet['sprites'][body]
    im = Image.new('RGBA', (b['w'], b['h']))
    dx, dy = b.get('head', [[0, 0]] * len(b['frames']))[frame % len(b['frames'])]
    for n in [*under, body, *layers]:
        lay = render(sheet, n, frame, choice)
        o = (dx, dy) if sheet['sprites'][n].get('attach') == 'head' else (0, 0)
        im.alpha_composite(lay, (max(o[0], 0), max(o[1], 0)), (max(-o[0], 0), max(-o[1], 0)))
    return im.transpose(Image.FLIP_LEFT_RIGHT) if flip else im


def contact_sheet(items, path, cols=8, scale=8, bg='sand.mid', title=None):
    """items = [(label, RGBA at 1x), ...] -> labelled PNG at integer scale on a flat palette background."""
    pal = palette()
    font = ImageFont.load_default(14)
    cw = max(max(i.width for _, i in items) * scale, max(int(font.getlength(l)) for l, _ in items)) + 16
    ch = max(i.height for _, i in items) * scale + 30
    cols = min(cols, len(items))
    top = 30 if title else 0
    sheet = Image.new('RGB', (cols * cw, -(-len(items) // cols) * ch + top), pal.colors['paper.cream'])
    d = ImageDraw.Draw(sheet)
    if title:
        d.text((8, 6), title, fill=pal.colors['ink.0'], font=ImageFont.load_default(18))
    for n, (label, im) in enumerate(items):
        x, y = n % cols * cw, n // cols * ch + top
        d.rectangle((x + 3, y + 3, x + cw - 4, y + ch - 22), fill=pal.rgb(bg))
        big = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
        sheet.paste(big, (x + (cw - big.width) // 2, y + 6 + (ch - 30 - big.height)), big)
        d.text((x + 6, y + ch - 19), label, fill=pal.colors['ink.0'], font=font)
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    sheet.save(path)
    return path


def sheet_png(sheet, path, scale=8, choice=None, bg='sand.mid', cols=8):
    items = [(f'{n} [{i}]', render(sheet, n, i, choice)) for n, s in sheet['sprites'].items() for i in range(len(s['frames']))]
    return contact_sheet(items, path, cols, scale, bg)


# ---------------------------------------------------------------- world colour treatments
def mask_of(img, names):
    """bool mask of pixels exactly matching palette names (e.g. lit windows)."""
    a = np.array(img.convert('RGB'))
    m = np.zeros(a.shape[:2], bool)
    for n in names:
        m |= (a == palette().rgb(n)).all(-1)
    return m


def snap(img):
    """Nearest palette colour for every pixel (alpha kept)."""
    a = np.array(img.convert('RGBA'))
    cols = np.array(list(palette().colors.values()), np.int32)
    flat = a[..., :3].reshape(-1, 3)
    uniq, inv = np.unique(flat, axis=0, return_inverse=True)
    d = uniq[:, None, :].astype(np.int32) - cols[None]
    rm = (uniq[:, None, 0].astype(np.int32) + cols[None, :, 0]) / 2
    dist = (2 + rm / 256) * d[..., 0] ** 2 + 4 * d[..., 1] ** 2 + (2 + (255 - rm) / 256) * d[..., 2] ** 2
    a[..., :3] = cols[dist.argmin(1)][inv.reshape(-1)].reshape(a.shape[0], a.shape[1], 3)
    return Image.fromarray(a)


def remap(img, mapping):
    """Exact palette-colour remap (seasons). Reads from the original so swaps never chain."""
    src = np.array(img.convert('RGB'))
    out = src.copy()
    for k, v in mapping.items():
        out[(src == palette().rgb(k)).all(-1)] = palette().rgb(v)
    return Image.fromarray(out)


def tint(img, time, emissive=None, strength=1.0):
    """out = src*mul/255 + add, lerped by strength. emissive mask keeps its day colour. See palette.json 'times'."""
    t = palette().data['times'][time]
    a = np.array(img.convert('RGBA')).astype(np.float32)
    lit = a[..., :3] * np.array(t['mul']) / 255 + np.array(t['add'])
    out = a.copy()
    out[..., :3] = a[..., :3] + (lit - a[..., :3]) * strength
    if emissive is not None:
        out[emissive, :3] = a[emissive, :3]
    return Image.fromarray(np.clip(out + .5, 0, 255).astype(np.uint8))


# ---------------------------------------------------------------- fog
# There is one fog and it lives in world/fog.py. These two names stay so that older scripts keep working.
def _fog():
    import importlib.util, sys
    mod = sys.modules.get('fog')
    if mod is None:
        spec = importlib.util.spec_from_file_location('fog', os.path.join(HERE, 'world', 'fog.py'))
        mod = sys.modules['fog'] = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
    return mod


def fog_layer(cleared, drift=0, seed=None):
    """world/fog.py compose() at the map origin. cleared = bool array (True = explored), drift = seconds."""
    return _fog().compose(cleared, drift)


def revealed(w, h, points, radius):
    """world/fog.py reveal_points(): cleared mask with one disc per point."""
    return _fog().reveal_points(w, h, points, radius)
