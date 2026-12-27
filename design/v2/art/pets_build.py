"""Pets (dog, cat, raccoon: 16x16, anchor 8,14) and pet FX (12x12). Writes pets.json + out/pets_*.png.

Names: pet.<species>.<anim>.<dir>   anim = idle walk sit sniff sleep happy ; dir = down right up (left = mirrored right)
Art rows are colour pixels only (16 wide). done() adds the 1 px ink.0 outline. layer() draws a part with its own
outline, which is the inner line that separates a body, tail or head from what is behind it.

Rules this file keeps (art critique, revision 2):
  heads are 10 px wide (the player's is 12), eyes are 2x2 with an upper-left white glint, legs are solid 2 px."""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pix

OUT = os.path.join(HERE, 'out')


# ------------------------------------------------------------------ grid helpers
def grid(n=16):
    return [['.'] * n for _ in range(n)]


def stamp(g, rows, y0=0, x0=0):
    n = len(g)
    for j, r in enumerate(rows):
        for i, c in enumerate(r):
            if c != '.' and 0 <= x0 + i < n and 0 <= y0 + j < n:
                g[y0 + j][x0 + i] = c


def pts(g, plist, c=None, dy=0, dx=0):
    for p in plist:
        g[p[1] + dy][p[0] + dx] = c or p[2]


def ring(rows):
    """4-neighbour outline grown from colour pixels only (never from an inner layer's outline)."""
    h, w = len(rows), len(rows[0])
    full = lambda i, j: 0 <= i < w and 0 <= j < h and rows[j][i] not in '.#'
    return [''.join('#' if rows[j][i] == '.' and (full(i - 1, j) or full(i + 1, j) or full(i, j - 1) or full(i, j + 1))
                    else rows[j][i] for i in range(w)) for j in range(h)]


def done(g):
    n = len(g)
    for y in range(n):
        for x in range(n):
            if g[y][x] not in '.#' and not (1 <= x <= n - 2 and 1 <= y <= n - 2):
                raise ValueError(f'colour pixel in the margin at {x},{y}')
    return ring([''.join(r) for r in g])


def layer(g, rows, y0=0, x0=0):
    """Draw rows on g with their own outline (an inner separating line)."""
    lay = grid(len(g))
    stamp(lay, rows, y0, x0)
    stamp(g, ring([''.join(r) for r in lay]))


def check16(*groups):
    for rows in groups:
        for r in rows:
            assert len(r) == 16, f'row is {len(r)} wide: {r!r}'
    return groups[0]


# ================================================================== shared legs
# front/back view, rows 12 and 13. lift: -1 = left foot up, 1 = right foot up
LEGS_F = {0: ['....mm....mm....', '....cc....cc....'],
          -1: ['....cc....mm....', '..........cc....'],
          1: ['....mm....cc....', '....cc..........']}
# side view (facing right). m = near leg, L = far leg, c = near paw. Two groups: hind and front.
LEGS_S = {
    'stand':   (11, ['..mmLL...mmLL...', '..mmLL...mmLL...', '..ccLL...ccLL...']),
    'fwd':     (11, ['..LLmm....LLmm..', '.LL.mm...LL.mm..', '.LL.cc...LL.cc..']),     # near legs reach forward
    'back':    (11, ['..mmLL....mmLL..', '.mm.LL...mm.LL..', '.cc.LL...cc.LL..']),     # near legs trail behind
    'pass_a':  (10, ['...mmL....mmL...', '...mmL....mmL...', '...mmL....mmL...', '...cc.....cc....']),  # body up 1
    'pass_b':  (10, ['...Lmm....Lmm...', '...Lmm....Lmm...', '...Lcc....Lcc...', '...L......L.....']),
    'tuck':    (9,  ['..mmLL....LLmm..', '.cc..........cc.']),                            # in the air
}


# ================================================================== species
BALL = ['....hhhhhhh.....', '...hhhhmmmmmm...', '..hhmmmmmmmmmm..', '..hmmmmmmmmmmm..', '..mmmmmmmmmmmm..',
        '..mmmmmmmmmmmm..', '..mmmmmmmmmmmm..', '...mmmmmmmmmm...']


def species(name, legend, **kw):
    d = dict(name=name, legend=legend, **kw)
    for k in ('head', 'back_head', 'side_head', 'sleep_head', 'sniff_head', 'body', 'back_body', 'side_body'):
        check16(d[k])
    return d


# ---------------------------------------------------- DOG: shiba pup, floppy ears, blue collar with gold tag
DOG = species(
    'dog',
    {'L': 'fur.lo', 'h': 'fur.hi', 'm': 'fur.mid', 'c': 'paper.cream', 'e': 'ink.0', 'w': 'paper.white', 'r': 'rose.hi',
     'B': 'water.hi', 'b': 'blue.mid', 'y': 'gold.mid', '#': 'ink.0'},
    head=['.....hhhhmm.....',
          '...LLhhhhmmLL...',
          '...LLhcmmcmLL...',
          '...LLmmmmmmLL...',        # eyes
          '...LLmmccmmLL...',
          '...LLcceeccLL...',
          '....LccrrccL....'],
    eyes=((5, 9), 5), joy='e',
    body=['.....BByyBb.....', '....mmccccmm....', '....mmccccmm....'],
    back_head=['.....hhhhmm.....',
               '...LLhhhhmmLL...',
               '...LLhhmmmmLL...',
               '...LLmmmmmmLL...',
               '...LLmmmmmmLL...',
               '....LmmmmmmL....'],
    back_body=['.....BBBBBb.....',
               '....mmhhhhmm....',
               '....mmmmmmmm....',
               '....mmmmmmmm....'],
    # tail seen from behind: the shiba curl hooks up over the rump; frames sway it
    back_tail=[(6, ['.cc.', 'chcc', 'hhmc', '.mm.', 'mm..', 'mm..'], 9),
               (6, ['cc..', 'hccc', 'hmmc', '.mm.', 'mm..', 'mm..'], 9),
               (6, ['..cc', '.chc', 'hhmc', '.mm.', 'mm..', 'mm..'], 9)],
    front_tail=[[(12, 11, 'm'), (13, 11, 'm'), (13, 10, 'm'), (13, 9, 'c')],
                [(12, 11, 'm'), (13, 11, 'm'), (14, 10, 'm'), (14, 9, 'c')],
                [(12, 12, 'm'), (13, 12, 'm'), (14, 12, 'm'), (14, 11, 'c')]],
    side_head=['.........hhhh...',
               '........LLhhhm..',
               '.......LLLhwem..',
               '.......LLLmeecc.',
               '........LLmccce.',
               '..........ccc...'],
    side_shut={2: '.......LLLhmmm..', 3: '.......LLLeeecc.'},
    side_joy={2: '.......LLLhmem..', 3: '.......LLLememc.'},
    side_body=['..mhhhhhBByc....', '..mmmmmmmccc....', '..mmccccccc.....'],
    side_tail=[(5, ['.cc', 'chm', 'hm.', 'mm.', '.mm'], 1), (5, ['cc.', 'chm', '.hm', '.mm', '.mm'], 1)],
    tongue=[(13, 7, 'r'), (13, 8, 'r')],
    sleep_head=['...........LL...',
                '.......hhhhLL...',
                '......LhhhhmLL..',
                '......LLmmmmLL..',
                '......LeemmeeL..',
                '......mccceecm..',
                '.......cccccc...'],
    sniff_head=['.........LLhh...',
                '........LLLhmm..',
                '........LLmwem..',
                '.......LLLmeecc.',
                '........LLmmccc.',
                '..........cccee.'],
    wrap=['.mm.............', '..mmmmmmmmcc....', '...mmmmmmcc.....'],
)

# ---------------------------------------------------- CAT: pointed ears, tabby stripes, red collar with bell
CAT = species(
    'cat',
    {'L': 'fur.lo', 'h': 'fur.hi', 'm': 'fur.mid', 'c': 'paper.cream', 'e': 'ink.0', 'w': 'paper.white',
     'k': 'rose.pale', 'r': 'rose.hi', 'R': 'rose.mid', 'D': 'rose.lo', 'y': 'gold.mid', '#': 'ink.0'},
    head=['...m........m...',
          '...mkmhhhhmkm...',
          '...mhhLmmLmmm...',
          '...mmmmmmmmmm...',        # eyes
          '...mmmmccmmmm...',
          '...mcccrrcccm...',
          '....mccccccm....'],
    eyes=((4, 10), 5), joy='e',
    body=['.....RRyyRD.....', '....mmccccmm....', '....mmccccmm....'],
    back_head=['...m........m...',
               '...mmmhhhhmmm...',
               '...mhhLmmLmmm...',
               '...mhmLmmLmmm...',
               '...mmmmmmmmmm...',
               '....mmmmmmmm....'],
    back_body=['.....RRyRRD.....',
               '....mmmmmmmm....',
               '....mLLmmLLm....',
               '....mmmmmmmm....'],
    # tail up and out to one side, beside the head, so it never reads as a moth's body
    back_tail=[(6, ['....c', '....c', '....m', '....L', '...mm', '..mm.', 'mmm..'], 10),
               (5, ['...cc', '....c', '....m', '....L', '....m', '...mm', '..mm.', 'mmm..'], 10),
               (7, ['...cc', '....m', '....L', '...mm', '..mm.', 'mmm..'], 10)],
    front_tail=[[(12, 12, 'm'), (13, 12, 'm'), (14, 11, 'm'), (14, 10, 'L'), (14, 9, 'm'), (14, 8, 'm')],
                [(12, 12, 'm'), (13, 12, 'm'), (13, 11, 'm'), (14, 10, 'L'), (14, 9, 'm'), (14, 8, 'm'), (13, 7, 'm')],
                [(12, 12, 'm'), (13, 12, 'm'), (14, 12, 'm'), (14, 11, 'L'), (14, 10, 'm')]],
    side_head=['........m...m...',
               '........mkmmkm..',
               '........mhhhhm..',
               '.......mhmmwemm.',
               '.......mmmmeecr.',
               '........mccccc..'],
    side_shut={3: '.......mhmmmmmm.', 4: '.......mmmeeecr.'},
    side_joy={3: '.......mhmmmemm.', 4: '.......mmmmememr'[:15] + '.'},
    side_body=['..mhhhhhRRyc....', '..mLmLmLmccc....', '..mmccccccc.....'],
    side_tail=[(3, ['.mm', 'mm.', 'mL.', 'mm.', '.mm', '.mm'], 1), (3, ['mm.', 'mm.', '.L.', '.mm', '.mm', '.mm'], 1)],
    tongue=[],
    sleep_head=['.......m....m...',
                '.......mk..km...',
                '.......mmhhmm...',
                '......mmLmmLmm..',
                '......meemmeem..',
                '......mcccrrcm..',
                '.......cccccc...'],
    sniff_head=['.........m...m..',
                '.........mkmkm..',
                '........mhhhhhm.',
                '........mmmwemm.',
                '........mmmeecr.',
                '.........cccccc.'],
    wrap=['.mm.............', '..mLmLmLmm......', '...mmLmLmm......'],
)

# ---------------------------------------------------- RACCOON: bandit mask, white brows, ringed tail, dark paws
RACCOON = species(
    'raccoon',
    {'L': 'ink.1', 'h': 'mist.mid', 'm': 'stone.hi', 'c': 'paper.cream', 'w': 'paper.white', 'e': 'ink.0',
     'r': 'rose.hi', 'y': 'gold.mid', 'Y': 'gold.hi', '#': 'ink.0'},
    head=['...mm......mm...',
          '...mwwmLLmwwm...',
          '...mLLLwwLLLm...',
          '...LLLLwwLLLL...',        # eyes sit in the mask
          '...LLLLwwLLLL...',
          '...mwwweewwwm...',
          '....mwwwwwwm....'],
    eyes=((4, 10), 5), joy='w',
    body=['.....mmwwmm.....', '....mmhcchmm....', '....mmhcchmm....'],
    back_head=['...mm......mm...',
               '...mcmhhhhmcm...',
               '...mhhhLLhhmm...',
               '...mhmmLLmmmm...',
               '...mmmmLLmmmm...',
               '....mmmmmmmm....'],
    back_body=['.....mmmmmm.....',
               '....mhhhhhhm....',
               '....mmmmmmmm....',
               '....mmmmmmmm....'],
    # thick ringed tail sweeping out to one side
    back_tail=[(7, ['...LL', '..LLL', '..hhh', '..LLL', '.hhh.', 'LLL..'], 10),
               (6, ['...LL', '..LLL', '..hhh', '..LLL', '..hhh', '.LLL.', 'hhh..'], 10),
               (8, ['...LL', '..LLL', '.hhh.', '.LLL.', 'hhh..'], 10)],
    front_tail=[[(12, 12, 'm'), (13, 12, 'h'), (13, 11, 'h'), (14, 11, 'h'), (13, 10, 'L'), (14, 10, 'L'), (13, 9, 'h'),
                 (14, 9, 'h'), (14, 8, 'L')],
                [(12, 12, 'm'), (13, 12, 'h'), (13, 11, 'h'), (14, 11, 'h'), (13, 10, 'L'), (14, 10, 'L'), (14, 9, 'h'),
                 (14, 8, 'L'), (14, 7, 'L')],
                [(12, 12, 'm'), (13, 12, 'h'), (13, 11, 'L'), (14, 12, 'L'), (14, 11, 'L'), (13, 13, 'h'), (14, 13, 'L')]],
    side_head=['........mm..mm..',
               '.......mmcmmmcm.',
               '.......mhwwwwww.',
               '.......mLLLweLw.',
               '.......mLLLeewe.',
               '........mwwwww..'],
    side_shut={3: '.......mLLLLLLw.', 4: '.......mLLhhhwe.'},
    side_joy={3: '.......mLLLLwLw.', 4: '.......mLLLwLwe.'},
    side_body=['..mhhhhhhmww....', '..mmmmmmmmmm....', '..mmmcccccm.....'],
    side_tail=[(5, ['.LL.', 'hhhh', 'LLLL', 'hhhh', '.LLL'], 1), (4, ['LL..', 'hhh.', 'LLLL', 'hhhh', '.LLL', '..hh'], 1)],
    tongue=[],
    sleep_head=['......mm....mm..',
                '......mcmmmmcm..',
                '......wwwLLwww..',
                '......LLLwwLLL..',
                '......LhhwwhhL..',
                '......mwweewwm..',
                '.......wwwwww...'],
    sniff_head=['.........mm..mm.',
                '........mmcmmcm.',
                '........mhwwwww.',
                '........mLLweLw.',
                '........mLLeewe.',
                '.........wwwww..'],
    wrap=['.LL.............', '..hhLLhhLL......', '...hhLLhhL......'],
)
for _r in (RACCOON,):
    _r['legs_f'] = {k: [v[0].replace('c', 'L'), v[1].replace('c', 'L')] for k, v in LEGS_F.items()}
    _r['legs_s'] = {k: (y, [r.replace('c', 'e') for r in v]) for k, (y, v) in LEGS_S.items()}
for _s in (DOG, CAT):
    _s['legs_f'], _s['legs_s'] = LEGS_F, LEGS_S


# ================================================================== poses
def put_eyes(g, sp, state, dy=0):
    """open = 2x2 with an upper-left glint; shut = a line; joy = ^ ^"""
    (xl, xr), y = sp['eyes']
    y += dy
    for i, x in enumerate((xl, xr)):
        if state == 'open':
            pts(g, [(x, y, 'w'), (x + 1, y, 'e'), (x, y + 1, 'e'), (x + 1, y + 1, 'e')])
        elif state == 'shut':
            ink = 'h' if sp['name'] == 'raccoon' else 'e'
            pts(g, [(x, y + 1), (x + 1, y + 1)], ink)
        else:
            cx = 5 if i == 0 else 10
            pts(g, [(cx - 1, y + 1), (cx, y), (cx + 1, y + 1)], sp['joy'])


def front(sp, tail=0, lift=0, bob=0, eyes='open', air=False):
    g = grid()
    dy = -bob
    if bob >= 0:
        pts(g, sp['front_tail'][tail], dy=dy)
    else:
        pts(g, [p for p in sp['front_tail'][tail] if p[1] < 13], dy=1)
    if air:
        stamp(g, [sp['legs_f'][0][1]], 11)                         # paws tucked: air underneath
    else:
        stamp(g, sp['legs_f'][lift], 12)
        if bob > 0:
            stamp(g, [sp['body'][-1]], 11)
    stamp(g, sp['head'], 2 + dy)
    put_eyes(g, sp, eyes, dy)
    stamp(g, sp['body'][:2 if bob < 0 else 3], 9 + dy)
    if bob < 0:                                                    # crouch: the body dips onto the paws
        stamp(g, [sp['legs_f'][0][1]], 13)
    return done(g)


def side_head_rows(sp, face='open'):
    head = list(sp['side_head'])
    for i, r in (sp['side_shut'] if face == 'shut' else sp['side_joy'] if face == 'joy' else {}).items():
        head[i] = r
    return head


def side(sp, legs='stand', dy=0, tail=0, face='open', tongue=False):
    """dy: whole-body offset, negative = up."""
    g = grid()
    y0, rows = sp['legs_s'][legs]
    stamp(g, sp['side_body'], 8 + dy)
    ly = y0 if legs != 'tuck' else 11 + dy
    if legs in ('stand', 'fwd', 'back') and dy < 0:
        for yy in range(11 + dy, 11):
            stamp(g, ['..mm.....mm.....'], yy)
    if legs.startswith('pass') and 8 + dy + 3 < y0:
        stamp(g, [rows[0]], y0 - 1)
    stamp(g, rows if not (legs in ('stand', 'fwd', 'back') and dy > 0) else rows[dy:], ly + (dy if dy > 0 and legs != 'tuck' else 0))
    stamp(g, side_head_rows(sp, face), 2 + dy)
    ty, trows, tx = sp['side_tail'][tail]
    layer(g, trows, ty + dy, tx)
    if tongue:
        pts(g, sp['tongue'], dy=dy)
    return done(g)


def back(sp, tail=0, lift=0, bob=0):
    g = grid()
    dy = -bob
    stamp(g, sp['back_head'], 2 + dy)
    lay = grid()                                                   # body overlaps the head: its line is the neck
    stamp(lay, sp['back_body'], 8 + dy)
    stamp(lay, sp['legs_f'][lift], 12)
    if bob > 0:
        stamp(lay, [sp['back_body'][-1]], 11)
    stamp(g, ring([''.join(r) for r in lay]))
    ty, trows, tx = sp['back_tail'][tail]
    layer(g, trows, ty + dy, tx)                                   # tail last, on top
    return done(g)


def sit_down(sp, k=0):
    g = grid()
    n = sp['name']
    pts(g, {'dog': [[(13, 12, 'm'), (14, 12, 'm'), (14, 11, 'c')], [(13, 12, 'm'), (14, 12, 'm'), (14, 11, 'm'), (14, 10, 'c')]],
            'cat': [[(13, 13, 'm'), (14, 13, 'm'), (14, 12, 'm'), (14, 11, 'L'), (14, 10, 'm')],
                    [(13, 13, 'm'), (14, 13, 'm'), (14, 12, 'm'), (14, 11, 'm'), (13, 10, 'L')]],
            'raccoon': [[(13, 13, 'h'), (14, 13, 'h'), (14, 12, 'L'), (14, 11, 'h'), (13, 12, 'L')],
                        [(13, 13, 'h'), (14, 13, 'h'), (14, 12, 'L'), (14, 11, 'h'), (14, 10, 'L')]]}[n][k])
    stamp(g, sp['head'], 2)
    put_eyes(g, sp, 'open')
    paw = 'L' if n == 'raccoon' else 'c'
    base = [sp['body'][0], sp['body'][1], '...mmmccccmmm...', '..mmm.mccm.mmm..', '..ppp.pp.pp.ppp.'.replace('p', paw)]
    stamp(g, base, 9)
    return done(g)


def sit_side(sp, k=0):
    g = grid()
    n = sp['name']
    stamp(g, side_head_rows(sp), 2)
    paw = 'e' if n == 'raccoon' else 'c'
    collar = sp['side_body'][0][8:12]
    stamp(g, ['.......mm' + collar + '...', '......mmmmccc...', '.....mmmmmmcc...', '....mmmmmmmcc...',
              '...mmmLLLm.mm...', '...mmLpppp.pp...'.replace('p', paw)], 8)
    if n == 'dog':
        layer(g, ['mm.', 'mmc'] if k == 0 else ['.c.', 'mm.', 'mm.'], 12 - k, 1)
    elif n == 'cat':
        layer(g, ['.m', 'mL', 'mm', 'mm'] if k == 0 else ['m.', 'mL', 'mm', 'mm'], 10, 1)
    else:
        layer(g, ['.LL', 'hhh', 'LLL', 'hhh'] if k == 0 else ['LL.', 'hhh', 'LLL', 'hhh'], 10, 1)
    return done(g)


def sniff_side(sp, k=0):
    """Rump up, tail high, nose to the ground; two frames of snuffling."""
    g = grid()
    n = sp['name']
    paw = 'e' if n == 'raccoon' else 'c'
    if n == 'raccoon':                                             # round arched back, ringed tail up, nose down
        stamp(g, ['.....hhhhh......', '....hhhhhhhm....', '...hhmmmmmmmm...', '...mmmmmmmmmm...', '...mmmcccmmm....',
                  '...mm....mm.....', '...mm....mm.....', '...LL....LL.....'], 6)
        layer(g, ['LL.', 'hh.', 'LLL', '.hh', '.LL', '..h'] if k == 0 else ['.LL', '.hh', 'LLL', '.hh', '.LL', '..h'],
              3, 1)
        layer(g, sp['sniff_head'], 8, -k)
        return done(g)
    stamp(g, ['..mhhh..........', '..mmhhhh........', '..mmmmmmmm......', '..mmccccmmm.....', '..mmL.ccmmL.....',
              '..mmL..mmL......', '..mmL..mmL......', '..pp...pp.......'.replace('p', paw)], 6)
    if n == 'cat':
        pts(g, [(5, 8), (7, 8), (5, 9)], 'L')
    ty, trows, tx = sp['side_tail'][k]
    layer(g, trows, max(ty - 3, 1), tx)
    layer(g, sp['sniff_head'], 8, -k)
    return done(g)


def sniff_down(sp, k=0):
    """Head right down to the ground, rump and tail up behind it."""
    g = grid()
    n = sp['name']
    if n == 'raccoon':                                             # the raccoon washes what it found
        stamp(g, sp['head'], 2)
        put_eyes(g, sp, 'open' if k == 0 else 'joy')
        stamp(g, ['....mmwwwwmm....', '...mmmmccmmmm...', '..mmmm.cc.mmmm..', '..mmm.cc..mmm...', '..LLL.....LLL...'], 9)
        dx = 0 if k == 0 else 1
        layer(g, ['.LL', 'LLL'], 10 + dx, 4)
        layer(g, ['LL.', 'LLL'], 11 - dx, 9)
        layer(g, ['Yy', 'yy'], 11, 7)
        return done(g)
    tip = ['.cc', 'cm.', 'mm.'] if k == 0 else ['cc.', '.mc', '.mm']
    layer(g, tip + (['mm.', 'mm.'] if k == 0 else ['.mm', 'mm.']), 2, 11)
    layer(g, ['....mmmmmmmm....', '..mmhhhhhhhhmm..', '..mhhmmmmmmmmm..', '..mmmmmmmmmmmm..', '..mmm......mmm..',
              '..mm........mm..'], 6)
    stamp(g, ['..mm........mm..', '..cc........cc..'], 12)
    head = [sp['head'][r] for r in ((0, 1, 2, 3, 4, 5, 6))]
    lay = grid()
    stamp(lay, head, 7)
    (xl, xr), ey = sp['eyes']
    ey = 7 + ey - 2
    for ex in (xl, xr):                                            # looking down at the find
        pts(lay, [(ex, ey + 1), (ex + 1, ey + 1)], 'e')
        if k == 0:
            pts(lay, [(ex, ey), (ex + 1, ey)], 'e')
            pts(lay, [(ex, ey)], 'w')
    stamp(g, ring([''.join(r) for r in lay]))
    return done(g)


def sleep(sp, k=0):
    """One curled ball: ears breaking the top, closed eyes, tail wrapped round the front. k = breathing (back rises)."""
    g = grid()
    ball = BALL[1:] if k else BALL
    stamp(g, ball, 14 - len(ball))
    if sp['name'] == 'cat':                                        # tabby bands over the back
        pts(g, [(3, 9), (4, 9), (4, 8), (3, 11), (4, 11)], 'L')
    layer(g, sp['wrap'], 11)
    head = grid()
    stamp(head, sp['sleep_head'], 5)
    stamp(g, ring([''.join(r) for r in head]))
    return done(g)


def happy_down(sp, k):
    if k == 0:                                                     # crouch, ready
        return front(sp, tail=1, eyes='joy', bob=-1)
    if k in (1, 3):
        return front(sp, tail=0 if k == 1 else 2, eyes='joy', bob=1)
    return front(sp, tail=1, eyes='joy', bob=1, air=True)


def happy_side(sp, k):
    legs, dy, tail = [('stand', 1, 0), ('fwd', 0, 1), ('tuck', -1, 0), ('back', 0, 1)][k]
    return side(sp, legs, dy, tail, face='joy', tongue=True)


# ================================================================== FX (12x12, anchor 6,11)
FX = {'r': 'rose.mid', 'R': 'rose.pale', 'd': 'rose.lo', 'y': 'gold.mid', 'Y': 'gold.hi', 'g': 'gold.lo',
      'w': 'paper.white', 'W': 'mist.hi', 'M': 'mist.mid', '#': 'ink.0'}


def fx_frame(rows, dy=0, ink=True):
    g = grid(12)
    stamp(g, rows, 11 - len(rows) + dy, (12 - len(rows[0])) // 2)
    return ring([''.join(r) for r in g]) if ink else [''.join(r) for r in g]


def shadowed(items, n=12):
    """White letters with a 1 px ink drop shadow (no all-round outline: it fills a Z into an hourglass)."""
    g = grid(n)
    for art_, x, y in items:
        for j, r in enumerate(art_):
            for i, c in enumerate(r):
                if c != '.':
                    for dx, dy in ((1, 0), (0, 1), (1, 1)):
                        if 0 <= x + i + dx < n and 0 <= y + j + dy < n and g[y + j + dy][x + i + dx] == '.':
                            g[y + j + dy][x + i + dx] = '#'
        stamp(g, art_, y, x)
    return [''.join(r) for r in g]


def fx_add(sheet):
    heart = ['.rr.rr.', 'rRrrrrr', 'rrrrrrd', '.rrrrd.', '..rrd..', '...d...']
    small = ['r.r', 'rrr', '.d.']
    pix.add(sheet, 'fx.heart', [fx_frame(small, -1), fx_frame(heart, -1), fx_frame(heart, -3), fx_frame(heart, -3)],
            FX, 12, 12, fps=6, anchor=[6, 11], loop=False)
    bang = ['.YYg.', '.Yyg.', '.Yyg.', '..y..', '.....', '.Yyg.', '.ygg.']
    pix.add(sheet, 'fx.alert', [fx_frame(bang, 0), fx_frame(bang, -2), fx_frame(bang, -1), fx_frame(bang, -1)],
            FX, 12, 12, fps=8, anchor=[6, 11], loop=False)
    mid_z = ['wwww', '..w.', '.w..', 'wwww']
    big_z = ['wwwww', '...w.', '..w..', '.w...', 'wwwww']
    frames = [shadowed([(big_z, 1, 6)]),
              shadowed([(big_z, 2, 5)]),
              shadowed([(mid_z, 0, 7), (big_z, 6, 1)]),              # two letters, clear air between them
              shadowed([(mid_z, 1, 6), (big_z, 6, 0)])]
    pix.add(sheet, 'fx.zzz', frames, FX, 12, 12, fps=2, anchor=[2, 11])
    tw = [['.....', '.....', '..Y..', '.....', '.....'], ['.....', '..Y..', '.YwY.', '..Y..', '.....'],
          ['..y..', '..Y..', 'yYwYy', '..Y..', '..y..'], ['y...y', '.....', '..w..', '.....', 'y...y']]
    pix.add(sheet, 'fx.sparkle', [fx_frame(t, -2, ink=False) for t in tw], FX, 12, 12, fps=8, anchor=[6, 6])
    dust = [['..WW....', '.WWWW...', '.MWWM...'],
            ['.WW...WW.', 'WWWM.WWWM', '.MM...MM.'],
            ['.W.....W.', 'WMM...WMM', '.........']]
    pix.add(sheet, 'fx.dust', [fx_frame(d, 0, ink=False) for d in dust], FX, 12, 12, fps=8, anchor=[6, 11], loop=False)


# ================================================================== build
SPECIES = (DOG, CAT, RACCOON)


def build():
    sheet = pix.new_sheet(swaps={'fur': pix.palette().swaps['fur']})
    for sp in SPECIES:
        n = sp['name']

        def add(anim, d, frames, fps, **kw):
            pix.add(sheet, f'pet.{n}.{anim}.{d}', frames, sp['legend'], 16, 16, fps=fps, anchor=[8, 14], **kw)

        add('idle', 'down', [front(sp, 0), front(sp, 1)], 3)
        add('idle', 'right', [side(sp, 'stand', 0, 0), side(sp, 'stand', 0, 1)], 3)
        add('idle', 'up', [back(sp, 0), back(sp, 1)], 3)
        add('walk', 'down', [front(sp, 0, -1), front(sp, 1, 0, 1), front(sp, 0, 1), front(sp, 2, 0, 1)], 8)
        add('walk', 'right', [side(sp, 'fwd', 0, 0), side(sp, 'pass_a', -1, 1), side(sp, 'back', 0, 0),
                              side(sp, 'pass_b', -1, 1)], 8)
        add('walk', 'up', [back(sp, 0, -1), back(sp, 1, 0, 1), back(sp, 0, 1), back(sp, 2, 0, 1)], 8)
        add('sit', 'down', [sit_down(sp, 0), sit_down(sp, 1)], 2)
        add('sit', 'right', [sit_side(sp, 0), sit_side(sp, 1)], 2)
        add('sniff', 'down', [sniff_down(sp, 0), sniff_down(sp, 1)], 4)
        add('sniff', 'right', [sniff_side(sp, 0), sniff_side(sp, 1)], 4)
        add('sleep', 'down', [sleep(sp, 0), sleep(sp, 1)], 1)
        add('happy', 'down', [happy_down(sp, k) for k in range(4)], 8)
        add('happy', 'right', [happy_side(sp, k) for k in range(4)], 8)
    fx_add(sheet)
    return sheet


# ------------------------------------------------------------------ review renders
def species_sheet(sheet, sp, scale=10, choice=None, out=None, bg='sand.mid', cols=8):
    items = []
    for a in ('idle', 'walk', 'sit', 'sniff', 'sleep', 'happy'):
        for d in ('down', 'right', 'up'):
            n = f'pet.{sp}.{a}.{d}'
            if n in sheet['sprites']:
                for i in range(len(sheet['sprites'][n]['frames'])):
                    items.append((f'{a}.{d} {i}', pix.render(sheet, n, i, choice)))
    pix.contact_sheet(items, out or os.path.join(OUT, f'pets_{sp}.png'), cols=cols, scale=scale, bg=bg)


def swaps_sheet(sheet):
    items = []
    for sp in ('dog', 'cat'):
        for fur in pix.palette().swaps['fur']:
            items.append((f'{sp} {fur}', pix.render(sheet, f'pet.{sp}.idle.down', 0, {'fur': fur})))
            items.append((f'{sp} {fur} side', pix.render(sheet, f'pet.{sp}.idle.right', 0, {'fur': fur})))
            items.append((f'{sp} {fur} up', pix.render(sheet, f'pet.{sp}.idle.up', 0, {'fur': fur})))
            items.append((f'{sp} {fur} zz', pix.render(sheet, f'pet.{sp}.sleep.down', 0, {'fur': fur})))
    pix.contact_sheet(items, os.path.join(OUT, 'pets_fur_swaps.png'), cols=8, scale=6)


if __name__ == '__main__':
    sheet = build()
    errs = pix.validate(sheet)
    assert not errs, errs
    pix.save(sheet, os.path.join(HERE, 'pets.json'))
    for s in SPECIES:
        species_sheet(sheet, s['name'])
    swaps_sheet(sheet)
    fx = [(f'{n} {i}', pix.render(sheet, n, i)) for n, s in sheet['sprites'].items() if n.startswith('fx.')
          for i in range(len(s['frames']))]
    pix.contact_sheet(fx, os.path.join(OUT, 'pets_fx.png'), cols=4, scale=10)
    print('ok', len(sheet['sprites']), 'sprites,', sum(len(s['frames']) for s in sheet['sprites'].values()), 'frames')
