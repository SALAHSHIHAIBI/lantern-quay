"""A cotton mill, ten times its size on the board. Its parts stay apart, so that it can put itself together: see `PARTS` for the order."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
SHOW = os.environ.get('SHOW'); fresh()
W, D, F, FLOORS = 7.4, 2.7, 1.18, 4; TX, TW, TD = 2.95, 1.55, 3.0; CX, CY = -2.75, .35
PARTS = ['yard', *[f'floor{k}' for k in range(FLOORS)], 'cornice', 'roof', *[f'tower{k}' for k in range(3)], 'dome', *[f'stack{k}' for k in range(3)]]
brick = stuff('brick', '#ffc4ae', photo='factory_brick', scale=2.6, bump=.9); dark = stuff('dark brick', '#ee9c88', photo='factory_brick', scale=2.6, bump=.9); stone = stuff('stone', '#f3e6cd', photo='large_sandstone_blocks_01', scale=3.4, bump=.5); slate = stuff('slate', '#aab6c4', photo='roof_slates_02', scale=2.2, bump=.8)
glass = stuff('lit glass', '#c07a24', .3, glow='#f2a236'); dim = stuff('dark glass', '#33454f', .12); frame = stuff('frame', '#2e4a44', .5); copper = stuff('copper', '#5fa694', .55, mottle=.3); iron = stuff('iron', '#25282b', .45); paint_ = stuff('paint', '#f4ead2', .8); door = stuff('door', '#1f5a55', .45); soot = stuff('soot', '#3a2f2b', .9); cobble = stuff('cobble', '#8a8781', photo='large_sandstone_blocks_01', scale=1.3)
high, low, rnd = [], [], np.random.default_rng(11); H = lambda *o: high.extend(o); L = lambda part, *o: low.extend(tag(x, PARTS.index(part)) for x in o)

def arch(x, z, w, h, y, deep, rise=.09, n=6):
    """The outline of a window with a slightly curved top, as a block going into the wall."""
    P = [(-w / 2, 0), (w / 2, 0), *[(w / 2 - w * k / n, h - rise + rise * math.sin(math.pi * k / n) ** .8) for k in range(n + 1)]]; k = len(P); pts = [(x + a, y + e, z + b) for e in (-deep / 2, deep / 2) for a, b in P]
    return pts, [tuple(range(k)), tuple(range(2 * k - 1, k - 1, -1))] + [((i + 1) % k, i, k + i, k + (i + 1) % k) for i in range(k)]
def windows(wall, spots, w, h, side):
    """Real holes with a pane, bars, a sill and a stone over each one. `side` is 1 for the back."""
    cut(wall, [solid('hole', *arch(x, z, w, h, y, .34)) for x, y, z in spots])
    for x, y, z in spots:
        s = 1 if y > 0 else -1; H(solid('pane', *arch(x, z, w, h, y - s * .15, .04), mat=glass if rnd.random() < .68 else dim)); H(block('sill', x, y + s * .05, z - .09, w + .16, .2, .1, stone, .02))
        for k in range(3): H(block('bar', x + (k - 1) * w / 3.2, y - s * .11, z, .035, .05, h - .04, frame))
        for k in range(1, 4): H(block('bar', x, y - s * .11, z + k * h / 4 - .015, w, .05, .03, frame))
        for k in range(7): t = (k - 3) / 3; b = block('stone', 0, 0, 0, .11, .10, .17, stone, .015); b.matrix_world = Matrix.Translation((x + t * w * .5, y + s * .005, z + h - .075 + .09 * (1 - t * t))) @ Matrix.Rotation(-t * .34, 4, 'Y') @ Matrix.Translation((0, 0, 0)); H(b)

L('yard', tray('l', W + .5, D + .7, 0, .16, .42, 0, False)); H(block('yard', 0, 0, 0, W + .5, D + .7, .16, cobble, .04))
bays = [-3.15 + k * .93 for k in range(6)]
for f in range(FLOORS):
    z = .16 + f * F; wall = block('wall', 0, 0, z, W, D, F, brick); L(f'floor{f}', block('l', -.2, 0, z, W - .4, D, F, skip='btr')); windows(wall, [(x, s * D / 2, z + .24) for x in bays for s in (-1, 1)], .60, .76, 0); ends = []
    H(block('band', 0, 0, z + F - .07, W + .07, D + .07, .07, stone, .015))
    for x in [bays[0] - .465 + k * .93 for k in range(1, 7)]: H(block('pier', x, 0, z, .17, D + .10, F - .07, dark, .02))
    for y in (-.75, 0, .75):
        q = arch(0, z + .28, .46, .68, 0, .34); ends.append(solid('hole', [(b - W / 2, y - a, c) for a, b, c in q[0]], q[1])); q = arch(0, z + .28, .46, .68, .15, .04); H(solid('pane', [(b - W / 2, y - a, c) for a, b, c in q[0]], q[1], glass if rnd.random() < .6 else dim)); H(block('sill', -W / 2 - .05, y, z + .2, .2, .62, .09, stone, .02), block('lintel', -W / 2 - .03, y, z + .93, .12, .62, .10, stone, .02))
        for k in (-1, 1): H(block('bar', -W / 2 + .11, y + k * .09, z + .28, .05, .03, .62, frame))
        for k in (1, 2, 3): H(block('bar', -W / 2 + .11, y, z + .28 + k * .17, .05, .46, .03, frame))
    cut(wall, ends); H(wall)
top = .16 + FLOORS * F
L('cornice', tray('l', W + .26, D + .26, top, .56, .16, .23)); H(block('c1', 0, 0, top, W + .18, D + .18, .14, stone, .03), block('c2', 0, 0, top + .14, W + .3, D + .3, .12, stone, .03), cut(block('c3', 0, 0, top + .26, W + .22, D + .22, .30, brick), [block('h', 0, 0, top + .34, W - .1, D - .1, .5)]), block('lead', 0, 0, top + .26, W, D, .07, slate))
for k in range(30): H(block('dentil', -W / 2 + .13 + k * (W - .26) / 29, 0, top + .07, .12, D + .26, .08, stone, .01))
# North lights: slate on the sunny side, glass on the other, as over every weaving shed.
for k in range(5):
    x = -2.98 + k * 1.02; a, b, y, z, h = x - .5, x + .5, D / 2 - .14, top + .33, .52; pts = [(a, -y, z), (b, -y, z), (b - .22, -y, z + h), (a, y, z), (b, y, z), (b - .22, y, z + h)]; L('roof', solid('l', pts, [(0, 1, 2), (5, 4, 3), (0, 2, 5, 3), (1, 4, 5, 2)])); H(solid('saw', pts, [(0, 1, 2), (5, 4, 3), (0, 2, 5, 3), (1, 4, 5, 2), (0, 3, 4, 1)], slate, .02))
    n = Vector((h, 0, .22)).normalized()
    for j in range(5): yy = -y + .27 + j * (2 * y - .54) / 4; g = block('light', 0, 0, 0, .03, .38, .44, glass if j % 2 or k % 2 else dim, .01); g.matrix_world = Matrix.Translation((b - .10, yy, z + .07)) @ Matrix.Rotation(-math.atan2(.22, h), 4, 'Y') @ Matrix.Translation((.10 - .08, 0, 0)); H(g)
    H(block('ridge', b - .22, 0, z + h - .03, .1, 2 * y + .06, .07, stone, .02))
# The stair tower, with the name of the firm and a clock that is always five minutes slow.
for k in range(3):
    z, h = .16 + k * 2.1, 2.1; t = block('tower', TX, 0, z, TW, TD, h, dark, .02); L(f'tower{k}', block('l', TX, 0, z, TW, TD, h, skip='btl' if k < 2 else 'bt'))
    if k == 0: windows(t, [(TX, s * TD / 2, .2) for s in (1,)], .8, 1.4, 0); H(solid('door', *arch(TX, .18, .92, 1.5, -TD / 2 - .02, .08, .3), mat=door)); H(solid('surround', *arch(TX, .16, 1.24, 1.72, -TD / 2 + .01, .08, .34), mat=stone)); [H(block('plank', TX - .36 + i * .18, -TD / 2 - .065, .2, .012, .02, 1.2, iron)) for i in range(5)]; H(block('step', TX, -TD / 2 - .16, .14, 1.3, .32, .1, stone, .02)); H(pole('knob', TX + .1, -TD / 2 - .1, .8, .04, .04, copper, n=10))
    else: windows(t, [(TX, s * TD / 2, z + .42) for s in (-1, 1)] if k == 1 else [(TX, TD / 2, z + .42)], .62, 1.25, 0)
    H(t)
    for sx in (-1, 1):
        for sy in (-1, 1): H(block('corner', TX + sx * (TW / 2 - .1), sy * (TD / 2 - .1), z, .26, .26, h, brick, .03))
    H(block('band', TX, 0, z + h - .12, TW + .12, TD + .12, .12, stone, .02))
z = .16 + 4.2 + 1.12; face = pole('clock', 0, 0, 0, .52, .08, paint_, n=40); face.matrix_world = Matrix.Translation((TX, -TD / 2 + .01, z)) @ Matrix.Rotation(math.pi / 2, 4, 'X'); ring = pole('ring', 0, 0, -.02, .60, .07, stone, n=40, round_=.02); ring.matrix_world = face.matrix_world; H(face, ring)
for k in range(12): b = block('hour', 0, 0, .36, .05 if k % 3 else .08, .02, .10, iron); b.matrix_world = Matrix.Translation((TX, -TD / 2 - .08, z)) @ Matrix.Rotation(k * math.pi / 6, 4, 'Y'); H(b)
for a, l, w in ((-2 * math.pi * 4.92 / 12, .26, .07), (-2 * math.pi * 55 / 60, .38, .05)): b = block('hand', 0, 0, -.05, w, .02, l, iron); b.matrix_world = Matrix.Translation((TX, -TD / 2 - .095, z)) @ Matrix.Rotation(-a, 4, 'Y'); H(b)
tz = .16 + 6.3; L('dome', block('l', TX, 0, tz, TW + .34, TD + .34, .22, skip='b')); H(block('c', TX, 0, tz, TW + .34, TD + .34, .12, stone, .03), block('c', TX, 0, tz + .1, TW + .2, TD + .2, .12, stone, .03))
def cap(n, m): # a square copper roof that swells like a bell
    prof = [(1, 0), (.93, .12), (.80, .34), (.70, .62), (.50, .92), (.20, 1.14), (.05, 1.24)]; prof = prof if m else prof[::2]; P, Q = [], []
    for r, h in prof: P += [(TX + sx * r * TW / 2, sy * r * TD / 2, tz + .22 + h) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for i in range(len(prof) - 1): Q += [(i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + (j + 1) % 4, i * 4 + 4 + j) for j in range(4)]
    return solid(n, P, Q + [tuple(range(len(P) - 4, len(P)))], copper if m else None, .03 if m else 0)
L('dome', cap('l', 0), pole('l', TX, 0, tz + 1.42, .05, .75, n=4, r2=.02, skip='b')); H(cap('dome', 1), pole('spike', TX, 0, tz + 1.4, .05, .75, iron, .02, 10), pole('ball', TX, 0, tz + 1.62, .10, .12, copper, .10, 14, .04))
for k in range(9): H(block('seam', TX, 0, tz + .23 + k * .001, .035, TD * .99 - k * .3, .10 + k * .11, copper))
# The chimney: eight sides, thinner towards the top, with a crown and the name painted down it.
sh = [(0, 3.4), (3.4, 2.2), (5.6, 3.6)]; R = lambda z: .62 - .24 * z / 9.2
for k, (a, h) in enumerate(sh): L(f'stack{k}', pole('l', CX, CY, a + .16, R(a), h, r2=R(a + h), n=8, skip='bt' if k < 2 else 'b')); H(pole('stack', CX, CY, a + .16, R(a), h, brick, R(a + h), 8, .02))
for a in (3.4, 5.6): H(pole('hoop', CX, CY, a + .1, R(a) + .05, .12, stone, n=8, round_=.02))
L('stack2', pole('l', CX, CY, 8.72, R(8.6) + .16, .46, n=8)); H(pole('crown', CX, CY, 8.74, R(8.6) + .06, .14, stone, R(8.6) + .16, 8, .02), pole('crown', CX, CY, 8.88, R(8.6) + .16, .16, stone, n=8, round_=.02), pole('lip', CX, CY, 9.04, R(8.6) + .06, .14, dark, n=8, round_=.02), pole('hole', CX, CY, 9.17, R(8.6) - .08, .02, soot, n=8))
for i, ch in enumerate('DODGY'): H(words(ch, (CX, CY - R(8.1 - i * .5) * math.cos(math.pi / 8) - .004, 8.42 - i * .5), .5, paint_, deep=.02))
H(words('DODGY & SONS', (-.55, -D / 2 - .06, .16 + 2 * F - .035), .27, paint_, deep=.03))

for o in high: only(o); [bpy.ops.object.modifier_apply(modifier=m.name) for m in list(o.modifiers)]; wrap(o)
if SHOW: look(SHOW + '-high.png', high, 62, 22, 900, 16)
if os.environ.get('STOP'): sys.exit()
one = fuse('mill', low); bpy.ops.object.transform_apply(); unwrap(one, .004, 50); hi = fuse('detail', high); bake([hi], one, 1024, .20, .55, own=True, glow=True, keep=dict(bump=512, dull=256, glow=256))
if SHOW: look(SHOW + '-low.png', [one], 62, 22, 900, 16)
parts = split(one, PARTS); save(parts)
