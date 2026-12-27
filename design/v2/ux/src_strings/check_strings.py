"""Check the language files against strings.en-US.json. Run: python3 -I check_strings.py"""
import json, os, re, struct, sys, collections

HERE = os.path.dirname(os.path.abspath(__file__))
UX = os.path.dirname(HERE)
LANGS = ['en-CA', 'ja', 'es-US', 'pt-BR', 'fr-CA']
PIXEL_LATIN = os.path.join(UX, 'fonts', 'Jersey15-Regular.ttf')
DOTGOTHIC = os.path.join(UX, 'fonts', 'DotGothic16-Regular.ttf')
fails = []

def load(lang):
    def hook(pairs):
        dup = [k for k, c in collections.Counter(k for k, _ in pairs).items() if c > 1]
        if dup: fails.append(f'{lang}: duplicate keys {dup}')
        return dict(pairs)
    with open(os.path.join(UX, f'strings.{lang}.json'), encoding='utf-8') as f:
        return json.load(f, object_pairs_hook=hook)

def cmap(path):
    b = open(path, 'rb').read()
    tables = {b[12+16*i:16+16*i]: struct.unpack('>II', b[20+16*i:28+16*i]) for i in range(struct.unpack('>H', b[4:6])[0])}
    base = tables[b'cmap'][0]
    found = set()
    for i in range(struct.unpack('>H', b[base+2:base+4])[0]):
        off = base + struct.unpack('>I', b[base+8+8*i:base+12+8*i])[0]
        fmt = struct.unpack('>H', b[off:off+2])[0]
        if fmt == 12:
            for g in range(struct.unpack('>I', b[off+12:off+16])[0]):
                s, e, _ = struct.unpack('>III', b[off+16+12*g:off+28+12*g])
                found.update(range(s, e+1))
        elif fmt == 4:
            n = struct.unpack('>H', b[off+6:off+8])[0] // 2
            ends = struct.unpack(f'>{n}H', b[off+14:off+14+2*n])
            starts = struct.unpack(f'>{n}H', b[off+16+2*n:off+16+4*n])
            deltas = struct.unpack(f'>{n}H', b[off+16+4*n:off+16+6*n])
            ro_at = off+16+6*n
            ros = struct.unpack(f'>{n}H', b[ro_at:ro_at+2*n])
            for k, (s, e, d, r) in enumerate(zip(starts, ends, deltas, ros)):
                for c in range(s, min(e, 0xFFFE)+1):
                    if r == 0: gid = (c + d) & 0xFFFF
                    else:
                        at = ro_at + 2*k + r + 2*(c-s)
                        gid = struct.unpack('>H', b[at:at+2])[0]
                    if gid: found.add(c)
    return found

en = load('en-US')
data = {l: load(l) for l in LANGS}
ph = lambda s: sorted(re.findall(r'\{[^{}]*\}', s))
for lang, d in data.items():
    if list(d) != list(en):
        fails.append(f'{lang}: keys differ; missing {sorted(set(en)-set(d))} extra {sorted(set(d)-set(en))} or order changed')
    for k in en:
        v = d.get(k, '')
        if not v.strip() or v != v.strip(): fails.append(f'{lang} {k}: empty or padded')
        if ph(v) != ph(en[k]): fails.append(f'{lang} {k}: placeholders {ph(v)} != {ph(en[k])}')
        if v.count('{') != len(ph(v)) or v.count('}') != len(ph(v)): fails.append(f'{lang} {k}: stray brace')
        if v.count('\n') != en[k].count('\n'): fails.append(f'{lang} {k}: line breaks differ')
    for k in d:
        if k.endswith('_one') and k[:-4] + '_other' not in d: fails.append(f'{lang} {k}: no _other')
    for k in ('app.name', 'map.attribution', 'map.attribution.city', 'postcard.credit'):
        if d[k] != en[k]: fails.append(f'{lang} {k}: legal or name string changed')
    # no two choices in one picker may share a label
    for group in ('face.', 'hair.', 'head.', 'top.', 'pants.', 'shoes.', 'bag.', 'acc.', 'color.', 'creator.tab.', 'place.category.', 'nearby.filter.', 'journal.tab.'):
        seen = collections.defaultdict(list)
        for k, v in d.items():
            if k.startswith(group): seen[v.casefold()].append(k)
        for v, ks in seen.items():
            if len(ks) > 1: fails.append(f'{lang}: same label "{v}" for {ks}')
    for a, b in (('common.cancel', 'common.undo'), ('common.delete', 'campfire.putOut'), ('common.delete', 'common.remove')):
        if d[a] == d[b]: fails.append(f'{lang}: {a} and {b} read the same')
    # text that quotes a button or set name must use the same words
    for k, ref in (('reveal.tip', 'home.walk'), ('auto.denied.body', 'home.walk'), ('settings.recording.button', 'home.walk'),
                   ('widget.walk', 'home.walk'), *((u, f'set.{s}.name') for u in ('unlock.appSet.body', 'unlock.appAll.body') for s in ('rain', 'trail', 'starlight'))):
        if d[ref] not in d[k]: fails.append(f'{lang} {k}: does not contain {ref} "{d[ref]}"')
    for k in ('creator.name.default', 'pet.name.default'):
        if len(d[k]) > (8 if lang == 'ja' else 14): fails.append(f'{lang} {k}: too long')

us = re.compile(r'\b(colou?rs?|neighbou?rhoods?|cent(er|re)s?|kilomet(er|re)s?|licens(es)?|mustache|sneakers?|beanie|cafe)\b', re.I)
for k, v in data['en-CA'].items():
    for m in us.finditer(v):
        w = m.group(0).lower()
        if (re.match(r'color|neighbor|center|kilometer|mustache|sneaker|beanie|cafe$', w) or (w.startswith('licens') and 'License' not in v)):
            fails.append(f'en-CA {k}: US form "{m.group(0)}"')

for k, v in data['ja'].items():
    if k in ('map.attribution', 'map.attribution.city', 'postcard.credit'): continue
    if re.search(r'[?!:,]', re.sub(r'\{[^}]*\}', '', v)): fails.append(f'ja {k}: half-width punctuation')
    for line in v.split('\n'):
        if line[0] in '、。！？」）ぁぃぅぇぉっゃゅょァィゥェォッャュョー': fails.append(f'ja {k}: line starts with {line[0]}')
for k, v in data['fr-CA'].items():
    if re.search(r'[ \u00a0][?!;]', v): fails.append(f'fr-CA {k}: space before ? ! ; (Quebec style has none)')
    if re.search(r'(?<!\u00a0):(?!/)', v) and k != 'map.attribution': fails.append(f'fr-CA {k}: colon without non-breaking space')

for lang in ['en-US'] + LANGS:
    path = DOTGOTHIC if lang == 'ja' else PIXEL_LATIN
    if not os.path.exists(path):
        print(f'{lang}: font not found, glyph check skipped'); continue
    have = cmap(path)
    d = en if lang == 'en-US' else data[lang]
    missing = collections.defaultdict(list)
    for k, v in d.items():
        for c in v:
            if c != '\n' and ord(c) not in have: missing[c].append(k)
    print(f'{lang}: {len(d)} keys; characters missing from {os.path.basename(path)}: ' +
          (', '.join(f'U+{ord(c):04X} {c!r} x{len(ks)} e.g. {ks[0]}' for c, ks in missing.items()) or 'none'))

print('FAILURES:', len(fails))
print('\n'.join(fails))
sys.exit(1 if fails else 0)
