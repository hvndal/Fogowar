#!/usr/bin/env python3
"""Builds proto/index.html: one self-contained file, no network requests at run time.

    python3 build.py
"""
import base64, io, json, os, re, sys, zlib

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'py'))
V2 = os.path.dirname(HERE)
ART = os.path.join(V2, 'art')
WORLD = os.path.join(ART, 'world')
UX = os.path.join(V2, 'ux')
SRC = os.path.join(HERE, 'src')

from PIL import Image
from fontTools import subset
from fontTools.ttLib import TTFont

LANGS = ['en-US', 'en-CA', 'ja', 'es-US', 'pt-BR', 'fr-CA']
JS_FILES = ['util.js', 'i18n.js', 'art.js', 'audio.js', 'fog.js', 'world.js', 'plan.js', 'map.js', 'walk.js', 'ui.js',
            'screens.js', 'satchel.js', 'main.js']


def read(path, mode='r'):
    with open(path, mode, **({} if 'b' in mode else {'encoding': 'utf-8'})) as f:
        return f.read()


def load(path):
    return json.loads(read(path))


def b64(data):
    return base64.b64encode(data).decode('ascii')


def image_uri(path):
    """lossless WebP: every pixel stays exactly as drawn (cached, the encoder is slow)"""
    cache = os.path.join(HERE, '.cache', os.path.basename(path) + f'.{int(os.path.getmtime(path))}.uri')
    if os.path.exists(cache):
        return read(cache)
    uri = encode_image(path)
    os.makedirs(os.path.dirname(cache), exist_ok=True)
    with open(cache, 'w') as f:
        f.write(uri)
    return uri


def encode_image(path):
    im = Image.open(path)
    if im.mode not in ('RGB', 'RGBA'):
        im = im.convert('RGBA' if (im.mode in ('P', 'LA') and 'transparency' in im.info) else 'RGB')
    buf = io.BytesIO()
    im.save(buf, 'WEBP', lossless=True, quality=80, method=4, exact=True)
    png = read(path, 'rb')
    if len(png) < buf.tell():
        return 'data:image/png;base64,' + b64(png)
    return 'data:image/webp;base64,' + b64(buf.getvalue())


def font_uri(path, text=None):
    font = TTFont(path)
    opts = subset.Options()
    opts.layout_features = ['*']
    opts.name_IDs = ['*']
    opts.notdef_outline = True
    try:
        import brotli  # noqa: F401
        opts.flavor = 'woff2'
    except ImportError:
        opts.flavor = 'woff'
    if text is not None:
        sub = subset.Subsetter(opts)
        sub.populate(text=text)
        sub.subset(font)
    font.flavor = opts.flavor
    buf = io.BytesIO()
    font.save(buf)
    return f'data:font/{opts.flavor};base64,' + b64(buf.getvalue()), font


def main():
    strings = {l: load(f'{UX}/strings.{l}.json') for l in LANGS}
    ja_text = ''.join(v for v in strings['ja'].values() if isinstance(v, str))
    ja_text += ''.join(chr(c) for c in list(range(0x20, 0x7f)) + list(range(0xa0, 0x100)))
    ja_text += '“”‘’…—–•「」『』、。・（）？！：％〜￥日本語→←↑↓×≡'
    ja_text += re.search(r"'ja': '([^']*)'", read(f'{SRC}/js/i18n.js')).group(1)     # the price placeholder
    dot_uri, dot = font_uri(f'{UX}/fonts/DotGothic16-Regular.ttf', ja_text)
    jer_uri, jer = font_uri(f'{UX}/fonts/Jersey15-Regular.ttf')
    cmap = dot.getBestCmap()
    missing = sorted({c for c in ''.join(strings['ja'].values()) if c not in '\n' and ord(c) not in cmap})
    if missing:
        print('WARNING glyphs missing from DotGothic16:', ''.join(missing))

    data = load(f'{WORLD}/data.json')
    live = load(f'{WORLD}/live.json')
    pal = load(f'{ART}/palette.json')
    payload = {
        'strings': strings,
        'palette': {k: pal[k] for k in ('ramps', 'roles', 'swaps', 'times')},
        'char': load(f'{ART}/character.json'),
        'pets': load(f'{ART}/pets.json'),
        'icons': load(f'{ART}/icons.json'),
        'props': load(f'{WORLD}/props.json'),
        'data': {k: data[k] for k in ('W', 'H', 'names', 'parks', 'route', 'spots', 'cafes', 'landmarks')},
        'live': live,
        'fog': load(f'{WORLD}/fog_clouds.json'),
    }
    raw = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    packed = b64(zlib.compress(raw, 9))

    images = {n: image_uri(f'{WORLD}/{n}.png') for n in
              ('day', 'dusk', 'night', 'winter', 'water_0', 'water_1', 'water_2', 'water_3', 'lights',
               'lights_winter', 'fog_clouds', 'water_mask', 'road_mask')}

    css = read(f'{SRC}/style.css').replace('/*FONT_JERSEY*/', jer_uri).replace('/*FONT_DOT*/', dot_uri)
    js = '\n'.join(f'// ==== {n}\n' + read(f'{SRC}/js/{n}') for n in JS_FILES)
    img_js = 'window.__IMG=' + json.dumps(images) + ';window.__PACK="' + packed + '";'
    html = read(f'{SRC}/index.html')
    for key, val in (('/*CSS*/', css), ('/*DATA*/', img_js), ('/*JS*/', js)):
        assert key in html, key
        html = html.replace(key, val)
    assert '</script' not in js.lower(), 'script end tag inside JS'
    out = os.path.join(HERE, 'index.html')
    with open(out, 'w', encoding='utf-8') as f:
        f.write(html)
    mb = os.path.getsize(out) / 1e6
    print(f'index.html {mb:.2f} MB | fonts jersey {len(jer_uri) // 1024} KB, dot {len(dot_uri) // 1024} KB | '
          f'images {sum(map(len, images.values())) // 1024} KB | data {len(packed) // 1024} KB (raw {len(raw) // 1024} KB)')


if __name__ == '__main__':
    main()
