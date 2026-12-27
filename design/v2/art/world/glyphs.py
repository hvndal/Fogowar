"""Which font can draw each place name. Names are set in Jersey 15 (UX_SPEC); any part it cannot draw
(for example the Skwxwu7mesh park name with U+04D9 and theta) is set whole in GNU Unifont, also a pixel font.

    python3 glyphs.py            check every name in data.json; exit 1 if any character has no font
    python3 glyphs.py "a name"   the same for the text you give

In the app: the same rule with a font cascade or one attributed-string run per part.
"""
import json, os, re, struct, sys
HERE = os.path.dirname(os.path.abspath(__file__))
PRIMARY = os.path.join(HERE, 'fonts', 'Jersey15-Regular.ttf')
FALLBACK = os.path.join(HERE, 'fonts', 'Unifont.otf')
_cmaps = {}


def codepoints(path):
    """set of code points a TTF / OTF maps to a glyph (cmap formats 4 and 12), no font library needed"""
    if path in _cmaps:
        return _cmaps[path]
    d = open(path, 'rb').read()
    u16 = lambda o: struct.unpack_from('>H', d, o)[0]
    u32 = lambda o: struct.unpack_from('>I', d, o)[0]
    cmap = next(u32(12 + 16 * i + 8) for i in range(u16(4)) if d[12 + 16 * i:16 + 16 * i] == b'cmap')
    out = set()
    for i in range(u16(cmap + 2)):
        platform, encoding, off = u16(cmap + 4 + 8 * i), u16(cmap + 6 + 8 * i), u32(cmap + 8 + 8 * i)
        if not (platform == 0 or (platform == 3 and encoding in (1, 10))):
            continue
        t = cmap + off
        fmt = u16(t)
        if fmt == 12:
            for g in range(u32(t + 12)):
                start, end, glyph = u32(t + 16 + 12 * g), u32(t + 20 + 12 * g), u32(t + 24 + 12 * g)
                out.update(range(start + (1 if glyph == 0 else 0), end + 1))
        elif fmt == 4:
            n = u16(t + 6) // 2
            ends, starts = t + 14, t + 16 + 2 * n
            deltas, ranges = starts + 2 * n, starts + 4 * n
            for s in range(n):
                start, end, delta, ro = u16(starts + 2 * s), u16(ends + 2 * s), u16(deltas + 2 * s), u16(ranges + 2 * s)
                for c in range(start, min(end, 0xfffe) + 1):
                    if ro:
                        glyph = u16(ranges + 2 * s + ro + 2 * (c - start))
                        glyph = (glyph + delta) & 0xffff if glyph else 0
                    else:
                        glyph = (c + delta) & 0xffff
                    if glyph:
                        out.add(c)
    _cmaps[path] = out
    return out


def missing(text, path):
    return sorted({c for c in text if not c.isspace() and ord(c) not in codepoints(path)})


def label_lines(name):
    """'Rainbow Park (sθ...)' -> two lines, each set in one font; a plain name stays one line"""
    m = re.match(r'^(.*?)\s*\((.+)\)\s*$', name)
    return [m.group(1), m.group(2)] if m else [name]


def font_for(line):
    """the whole line in one font, so no word changes face half way"""
    return FALLBACK if missing(line, PRIMARY) else PRIMARY


def names(data):
    """every place name in data.json"""
    out = [n[2] for n in data['names']] + [p[2] for p in data['parks']]
    out += [c['name'] for c in data['cafes']] + [l['name'] for l in data['landmarks']]
    return sorted(set(out))


def check(texts):
    """[(name, characters Jersey 15 lacks)] and [(name, characters neither font has)]"""
    fell_back, lost = [], []
    for name in texts:
        for line in label_lines(name):
            gap = missing(line, PRIMARY)
            if not gap:
                continue
            fell_back.append((line, gap))
            bad = missing(line, FALLBACK)
            if bad:
                lost.append((line, bad))
    return fell_back, lost


if __name__ == '__main__':
    texts = sys.argv[1:] or names(json.load(open(os.path.join(HERE, 'data.json'), encoding='utf-8')))
    fell_back, lost = check(texts)
    show = lambda cs: ', '.join(f'{c} U+{ord(c):04X}' for c in cs)
    print(f'{len(texts)} names checked; {len(fell_back)} set in the fallback font; {len(lost)} with no glyph at all')
    for line, gap in fell_back:
        print(f'  fallback: {line!r}  (Jersey 15 lacks {show(gap)})')
    for line, bad in lost:
        print(f'  MISSING : {line!r}  ({show(bad)})')
    sys.exit(1 if lost else 0)
