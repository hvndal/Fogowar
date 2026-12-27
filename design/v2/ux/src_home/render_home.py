#!/usr/bin/env python3
"""Renders the home screen exactly as UX_SPEC.md section 2.5 lays it out (area chip, Walk or walk bar,
Satchel, map credit) in control styles A, C, D (pixel art only: no frosted glass), plus the walk button states and a long-language fit check.
Reuses the map and pixel helpers from ../src/build.py (not modified).
Run:  python3 -B render_home.py <scratch dir for pages>     Output: ../home_v2_*.png
"""
import base64, json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
UX = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(UX, 'src'))
import build as B
from PIL import Image, ImageDraw, ImageFont

WORK = sys.argv[1]
os.makedirs(WORK, exist_ok=True)
pix, C, U = B.pix, B.C, B.U
ICN = pix.load(os.path.join(B.ART, 'icons.json'))

# Pixel font: Jersey 15 (SIL OFL 1.1). size-adjust gives it the cap height the layout was drawn for.
_J = base64.b64encode(open(os.path.join(UX, 'fonts', 'Jersey15-Regular.ttf'), 'rb').read()).decode()
FONTS = (f"@font-face{{font-family:'Pix';font-weight:100 900;size-adjust:130%;src:url(data:font/ttf;base64,{_J})}}"
         + ''.join(B.font(f'/usr/share/fonts/opentype/inter/Inter-{n}.otf', 'UI', w)
                   for n, w in (('Regular', 400), ('Medium', 500), ('SemiBold', 600))))
STR = {l: json.load(open(os.path.join(UX, f'strings.{l}.json'), encoding='utf-8')) for l in ('fr-CA', 'es-US', 'pt-BR')}

PAGE_W, PAGE_H = 390, 844
CHIP = (68, 54, 254, 54)            # centred, under the status bar
WALK = (96, 734, 198, 60)           # centred
SATCH = (314, 734, 60, 60)          # bottom right
BAR = (16, 732, 290, 66)            # Walk button while recording: left margin to Satchel - 8
CREDIT = 'OpenFreeMap &copy; OpenMapTiles Data from OpenStreetMap &middot; City of Vancouver'

TXT = {
    'en': dict(area='Gastown', walk='Walk', rec='Recording', hold='Hold to finish', keep='Keep holding', find='Finding you',
               cancel='Hold to cancel',
               title='The clock keeper', body=['That "antique" steam clock? It was', 'built in 1977 to cover a steam vent', 'in the sidewalk.'],
               read='Read the story', go='Keep walking'),
}
for _l, _d in STR.items():
    TXT[_l] = dict(hold=_d['home.finish'], keep=_d['home.finish.holding'])

def rows_icon(rows, colours):
    im = Image.new('RGBA', (len(rows[0]), len(rows)))
    for j, r in enumerate(rows):
        for i, ch in enumerate(r):
            if ch in colours:
                im.putpixel((i, j), C(colours[ch]))
    return im

# satchel: a bag carrying a magnifier
BAG = ['..kkkk........', '.k....k.......', '.k....k.......', 'kkkkkkkkk.....', 'kbbbbbbbk.....', 'kbbbbkkkk.....',
       'kbbbkwwwwk....', 'kbbkwwgggwk...', 'kbbkwgggggk...', 'kbbkwgggggk...', 'kkkkkwgggwk...', '.....kwwwkkk..',
       '......kkk.kkk.', '...........kk.']
SPARK = ['.....kk.....', '.....kk.....', '....kyyk....', '....kyyk....', '..kkkyykkk..', 'kkyyyyyyyykk',
         'kkyyyyyyyykk', '..kkkyykkk..', '....kyyk....', '....kyyk....', '.....kk.....', '.....kk.....']
GLASS = ['.kkkkkkkkkk.', '.kssssssssk.', '..kggggggk..', '..kggggggk..', '...kggggk...', '....kggk....',
         '....kggk....', '...kggggk...', '..kggggggk..', '..kggggggk..', '.kssssssssk.', '.kkkkkkkkkk.']
LANTERN = ['....kkkk....', '...k....k...', '...kkkkkk...', '..kmmmmmmk..', '..kgyyyygk..', '..kgywwygk..',
           '..kgywwygk..', '..kgyyyygk..', '..kgyyyygk..', '..kmmmmmmk..', '...kkkkkk...', '............']
BUS = ['............', '.kkkkkkkkkk.', '.kooooooook.', '.kwwkwwkwwk.', '.kwwkwwkwwk.', '.kooooooook.',
       '.kooooooook.', '.kyooooooyk.', '.kkkkkkkkkk.', '..kk....kk..', '............', '............']

def bag():
    return rows_icon(BAG, {'k': 'ink.0', 'b': 'orange.mid', 'w': 'paper.white', 'g': 'water.shine'})

def lantern(lit):
    return rows_icon(LANTERN, {'k': 'ink.0', 'm': 'sand.trim', 'g': 'gold.lo' if lit else 'stone.mid',
                               'y': 'gold.mid' if lit else 'stone.hi', 'w': 'gold.hi' if lit else 'stone.hi'})

def bus():
    return rows_icon(BUS, {'k': 'ink.0', 'o': 'orange.mid', 'w': 'water.sky', 'y': 'gold.hi'})

# ------------------------------------------------------------- map with the ring and an unfound "?"
def map_with_extras(night):
    base = B.map_layer(night)
    ring = pix.render(ICN, 'marker.here.ring', 0)
    B.paste(base, ring, ICN['sprites']['marker.here.ring']['anchor'], (B.HERO[0], B.HERO[1] - 1))
    hero = B.hero_sprite()
    if night:
        hero = pix.tint(hero, 'night', None, 0.45)
    B.paste(base, hero, [12, 30], B.HERO)
    q = pix.render(ICN, 'marker.secret', 0)
    B.paste(base, q, ICN['sprites']['marker.secret']['anchor'], (160, 100))
    return base

def panned_map(night, dx=150):
    """The view dragged dx world pixels to the east, so the player is off screen to the west."""
    keep = (B.CROP, B.HERO, B.PET, B.FIRE, B.STORY, B.walked, B.paste)
    crop, pts, paste = B.CROP, B.walked, B.paste
    B.CROP = (crop[0] + dx, crop[1], crop[2] + dx, crop[3])
    B.HERO, B.PET, B.FIRE, B.STORY = [(x - dx, y) for x, y in keep[1:5]]
    B.walked = lambda: [(x - dx, y) for x, y in pts()]
    def safe_paste(dst, spr, anchor, at):
        x, y = at[0] - anchor[0], at[1] - anchor[1]
        if x + spr.width > 0 and y + spr.height > 0 and x < dst.width and y < dst.height:
            paste(dst, spr, anchor, at)
    B.paste = safe_paste
    out = B.map_layer(night)
    B.CROP, B.HERO, B.PET, B.FIRE, B.STORY, B.walked, B.paste = keep
    return out

# ------------------------------------------------------------- control skins
def skin(kind):
    dark = kind == 'd'
    ink = B.hexc('paper.cream') if dark else B.hexc('ink.0')
    soft = B.hexc('paper.cream') if dark else B.hexc('ink.1')
    return dark, ink, soft

def face(kind, w_u, h_u, go=False):
    """A pixel button face in style a (framed), c (pill) or d (night pill). Sizes in UI pixels."""
    if kind == 'a':
        return B.with_shadow(B.nine('ui.button.go' if go else 'ui.window', w_u, h_u))
    if go:
        return B.with_shadow(B.capsule(w_u, h_u, 'mint.mid', 'leaf.hi', 'mint.lo'))
    if kind == 'd':
        return B.with_shadow(B.capsule(w_u, h_u, 'ink.0', 'paper.cream', 'ink.1', 'sand.trim'))
    return B.with_shadow(B.capsule(w_u, h_u, 'paper.cream', 'paper.white', 'sand.trim'))

def t(x, y, s, size, colour, extra=''):
    return B.text(x, y, s, size, colour, extra)

def chip(kind, night):
    w = TXT['en']
    x, y, cw, ch = CHIP
    label = f'{w["area"]} <b>31%</b>'
    dark, ink, soft = skin(kind)
    av = B.avatar_round(14) if kind != 'a' else B.avatar(12)
    s = B.px(face(kind, cw // U, ch // U), 0, 0) + B.px(av, 6 if kind != 'a' else 9, 6 if kind != 'a' else 9)
    s += t(55, 7, label, 19, ink)
    s += B.px(B.progress((cw - 84) // U, 0.31), 54, 33)
    return B.box((x, y, cw, ch), s, 'pix')

def stats(kind, night, resting=False):
    """Stats strip under the chip while recording: new streets, distance, time, each with its icon."""
    x, y, w, h = 56, 115, 278, 30
    items = [(rows_icon(SPARK, {'k': 'ink.0', 'y': 'gold.mid'}), '420 m', 14),
             (pix.render(ICN, 'icon.walk', 0), '1.2 km', 106),
             (rows_icon(GLASS, {'k': 'ink.0', 's': 'sand.trim', 'g': 'water.sky'}), '14 min', 200)]
    dark, ink, soft = skin(kind)
    s = B.px(face(kind, w // U, h // U), 0, 0)
    for ico, label, ix in items:
        s += f'<img class="abs px" src="{B.uri(ico)}" style="left:{ix}px;top:{(h - ico.height * 1.5) / 2}px;width:{ico.width * 1.5}px;height:{ico.height * 1.5}px">'
        s += t(ix + 23, 5, label, 16, ink)
    return B.box((x, y, w, h), s, 'pix')

def satchel(kind, night):
    s = B.px(face(kind, 20, 20), 0, 0) + B.px(bag(), 9, 9)
    return B.box(SATCH, s, 'pix')

def walk_button(kind, night):
    w = TXT['en']
    s = B.px(face(kind, 66, 20, go=True), 0, 0) + B.px(lantern(False), 42, 12) + t(94, 14, w['walk'], 26, B.hexc('ink.0'))
    return B.box(WALK, s, 'pix')

def walk_bar(kind, night, state, lang='en'):
    """The Walk button while working: a lantern plus words. state: finding | recording | holding | riding"""
    w = TXT[lang]
    x, y, bw, bh = BAR
    ico = {'finding': lantern(False), 'recording': lantern(True), 'holding': lantern(True), 'riding': bus()}[state]
    words = {'finding': [w.get('find'), w.get('cancel')], 'recording': [w['hold']], 'holding': [w['keep']],
             'riding': [w['hold']]}[state]
    dark, ink, soft = skin(kind)
    text_left, text_w = 58, bw - 70
    size = 20 if len(words) == 1 else 17
    lines = ''.join(f'<div style="font-size:{size if i == 0 else 15}px">{s}</div>' for i, s in enumerate(words))
    block = (f'<div class="abs" style="left:{text_left}px;top:0;width:{text_w}px;height:{bh}px;display:flex;flex-direction:column;'
             f'justify-content:center;align-items:center;text-align:center;line-height:1.15;color:{ink};'
             f'font-family:Pix;font-weight:500">{lines}</div>')
    ico_html = B.px(ico, 16, (bh - 36) // 2)
    plate = (B.with_shadow(B.nine('ui.window', bw // U, bh // U)) if kind == 'a' else face(kind, bw // U, bh // U))
    s = B.px(plate, 0, 0)
    if state == 'holding':                          # the fill sweeps the whole button
        shape = B.capsule(bw // U, bh // U, 'mint.mid', 'leaf.hi', 'mint.lo')
        fill = Image.new('RGBA', shape.size)
        fill.paste(shape.crop((0, 0, int(shape.width * 0.62), shape.height)), (0, 0))
        s += B.px(fill, 0, 0)
    return B.box(BAR, s + ico_html + block, 'pix')

def ribbon(kind, night, text):
    dark, ink, soft = skin(kind)
    s = B.px(face(kind, 112, 10), 0, 0)
    s += f'<span class="abs t" style="left:0;top:5px;width:336px;text-align:center;font-size:15px;color:{ink}">{text}</span>'
    return B.box((27, 152, 336, 33), s, 'pix')

def credit(night, above=None):
    bg = B.hexc('ink.0') if night else B.hexc('paper.cream')
    fg = B.hexc('paper.cream') if night else B.hexc('ink.0')
    pos = 'bottom:18px' if above is None else f'top:{above - 36}px'
    return (f'<div style="position:absolute;left:8px;{pos};width:314px;padding:1px 5px;background:{bg};color:{fg};'
            f'font-family:UI;font-size:11px;line-height:13px">{CREDIT}</div>')

def card(kind, night):
    w = TXT['en']
    x, y, cw, ch = 8, 540, 374, 270
    dark = kind == 'd'
    ink = B.hexc('paper.cream') if dark else B.hexc('ink.0')
    link = B.hexc('violet.hi') if dark else B.hexc('violet.lo')
    plate = B.nine('ui.window', cw // U, ch // U)
    if dark:                                        # night cards: ink fill, sand-trim frame
        swap = {C('paper.cream'): C('ink.0'), C('paper.white'): C('ink.1')}
        for xy in ((i, j) for i in range(plate.width) for j in range(plate.height)):
            plate.putpixel(xy, swap.get(plate.getpixel(xy), plate.getpixel(xy)))
    s = B.px(B.with_shadow(plate), 0, 0)
    s += B.px(pix.render(ICN, 'icon.story', 0), 18, 14) + t(64, 18, w['title'], 22, ink)
    s += ''.join(t(22, 66 + i * 24, line, 17, ink) for i, line in enumerate(w['body']))
    s += t(22, 146, w['read'] + ' &gt;', 17, link)
    btn = (B.with_shadow(B.nine('ui.button.go', 110, 17)) if kind == 'a'
           else B.with_shadow(B.capsule(110, 17, 'mint.mid', 'leaf.hi', 'mint.lo')))
    s += B.px(btn, 22, 196)
    s += f'<span class="abs t" style="left:22px;top:207px;width:330px;text-align:center;font-size:20px;color:{B.hexc("ink.0")}">{w["go"]}</span>'
    return B.box((x, y, cw, ch), s, 'pix')

def pet_head(night):
    """Back to me: the pet's head peeking from the screen edge."""
    head = pix.render(B.REF, 'pet.dog.idle', 0).crop((0, 1, 16, 12))
    b = B.with_shadow(B.capsule(20, 18, 'paper.cream', 'paper.white', 'sand.trim'))
    arrow = rows_icon(['..k', '.kk', 'kkk', '.kk', '..k'], {'k': 'ink.0'})
    s = B.px(b, 0, 0) + B.px(head, 11, 9) + B.px(arrow, 2, 20)
    return B.box((4, 420, 60, 54), s, 'pix')

def page(name, kind, night, mode, lang='en'):
    bg = panned_map(night) if mode == 'moved' else map_with_extras(night)
    k = 'd' if kind == 'd' else kind
    parts = [chip(k, night)]
    if mode in ('recording', 'holding', 'riding'):
        parts.append(stats(k, night))
    if mode == 'riding':
        parts.append(ribbon(k, night, 'Riding. Clouds stay for this stretch.'))
    if mode in ('resting', 'moved'):
        parts += [walk_button(k, night), satchel(k, night), credit(night)]
    elif mode == 'card':
        parts += [credit(night, above=540), card(k, night)]
    else:
        parts += [walk_bar(k, night, mode, lang), satchel(k, night), credit(night)]
    if mode == 'moved':
        parts.append(pet_head(night))
    html = (f'<!doctype html><meta charset="utf-8"><style>{FONTS}{B.CSS}*{{font-variant-ligatures:none}}</style><body>'
            f'<img class="abs px" src="{B.uri(bg)}" style="left:0;top:0;width:390px;height:844px">'
            f'{B.statusbar(night)}{"".join(parts)}</body>')
    open(os.path.join(WORK, name + '.html'), 'w').write(html)
    PAGES.append(name)

PAGES = []
for k in 'ac':
    for m in ('resting', 'recording', 'card'):
        page(f'day_{k}_{m}', k, False, m)
for k in 'acd':
    for m in ('resting', 'card'):
        page(f'night_{k}_{m}', k, True, m)
for m in ('resting', 'finding', 'recording', 'holding', 'riding', 'moved'):
    page(f'state_{m}', 'c', False, m)
for lang in ('fr-CA', 'es-US', 'pt-BR'):
    for m in ('recording', 'holding'):
        page(f'fit_{lang}_{m}', 'c', False, m, lang)

JS = """
const path=require('path');const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});
await c.route('**/*',r=>(/^(file|data):/.test(r.request().url())?r.continue():r.abort()));
const p=await c.newPage();const dir=process.argv[2];
for(const n of process.argv.slice(3)){await p.goto('file://'+path.join(dir,n+'.html'));await p.evaluate(()=>document.fonts.ready);
await p.waitForTimeout(120);await p.screenshot({path:path.join(dir,n+'.png')});}
await b.close();})();
"""
js = os.path.join(WORK, 'shot.js')
open(js, 'w').write(JS)
env = dict(os.environ)
env.setdefault('NODE_PATH', '/opt/node-tools/node_modules')
subprocess.run(['node', js, WORK] + PAGES, check=True, env=env)

# ------------------------------------------------------------- sheets
F = lambda w, s: ImageFont.truetype(f'/usr/share/fonts/opentype/inter/Inter-{w}.otf', s)
BG, INK, SOFT = (246, 243, 237), (33, 26, 48), (92, 84, 108)
PW, PH, GAP = 546, 1182, 36

def phone(name):
    im = Image.open(os.path.join(WORK, name + '.png')).convert('RGB').resize((PW, PH), Image.LANCZOS)
    mask = Image.new('L', (PW, PH), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, PW - 1, PH - 1), 64, fill=255)
    return im, mask

def sheet(out, title, note, cols, rows, cell):
    w = len(cols) * PW + (len(cols) + 1) * GAP
    top = 190
    h = top + len(rows) * (PH + 70) + 20
    img = Image.new('RGB', (w, h), BG)
    d = ImageDraw.Draw(img)
    d.text((GAP, 26), title, font=F('Bold', 40), fill=INK)
    d.text((GAP, 84), note, font=F('Regular', 26), fill=SOFT)
    for i, (_, head) in enumerate(cols):
        d.text((GAP + i * (PW + GAP), 138), head, font=F('Bold', 30), fill=INK)
    for j, (_, label) in enumerate(rows):
        y = top + j * (PH + 70)
        d.text((GAP, y), label, font=F('SemiBold', 26), fill=SOFT)
        for i, (ck, _) in enumerate(cols):
            p, m = phone(cell(ck, rows[j][0]))
            img.paste(p, (GAP + i * (PW + GAP), y + 44), m)
    img.save(os.path.join(UX, out), optimize=True)
    print(out, img.size)

sheet('home_v2_day.png', 'Home screen: three controls (day)',
      'Area chip, Walk, Satchel, map credit. Font: Jersey 15. C is recommended.',
      [('a', 'A. Pixel frames'), ('c', 'C. Pixel pills')],
      [('resting', 'At rest'), ('recording', 'Recording a walk'), ('card', 'A story card open')],
      lambda c, r: f'day_{c}_{r}')
sheet('home_v2_night.png', 'The same at night',
      'D is C in the night colours the spec uses for Dark Mode and for dusk and night.',
      [('a', 'A. Pixel frames'), ('c', 'C. Pixel pills'), ('d', 'D. C, night colours')],
      [('resting', 'At rest'), ('card', 'A story card open')],
      lambda c, r: f'night_{c}_{r}')

def strip(out, title, note, items, per_row=3):
    w = per_row * PW + (per_row + 1) * GAP
    n = (len(items) + per_row - 1) // per_row
    img = Image.new('RGB', (w, 140 + n * (PH + 64) + 20), BG)
    d = ImageDraw.Draw(img)
    d.text((GAP, 26), title, font=F('Bold', 40), fill=INK)
    d.text((GAP, 84), note, font=F('Regular', 26), fill=SOFT)
    for i, (name, label) in enumerate(items):
        x = GAP + (i % per_row) * (PW + GAP)
        y = 140 + (i // per_row) * (PH + 64)
        d.text((x, y), label, font=F('SemiBold', 27), fill=INK)
        p, m = phone(name)
        img.paste(p, (x, y + 44), m)
    img.save(os.path.join(UX, out), optimize=True)
    print(out, img.size)

strip('home_v2_states.png', 'The walk button in every state (style C)',
      'One button. A lit lantern means "recording"; the numbers sit in a strip under the area chip.',
      [('state_resting', '1. At rest'), ('state_finding', '2. Finding you (hold to cancel)'), ('state_recording', '3. Recording'),
       ('state_holding', '4. Holding to finish'), ('state_riding', '5. Riding: not counting'), ('state_moved', '6. View moved: pet = back to me')])

# fit check: only the lower part of the screen matters
crops = []
for lang in ('fr-CA', 'es-US', 'pt-BR'):
    for m in ('recording', 'holding'):
        im = Image.open(os.path.join(WORK, f'fit_{lang}_{m}.png')).convert('RGB').crop((0, 1400, 780, 1688))
        crops.append(im)
img = Image.new('RGB', (780 * 2 + 60, 308 * 3 + 120), BG)
d = ImageDraw.Draw(img)
d.text((20, 18), 'Long labels on the recording button: fr-CA, es-US, pt-BR', font=F('Bold', 34), fill=INK)
d.text((20, 66), 'Wording from the language files. A native speaker still has to check it.', font=F('Regular', 24), fill=SOFT)
for i, im in enumerate(crops):
    img.paste(im, (20 + (i % 2) * 800, 110 + (i // 2) * 308))
img.save(os.path.join(UX, 'home_v2_fit.png'), optimize=True)
print('home_v2_fit.png', img.size)
