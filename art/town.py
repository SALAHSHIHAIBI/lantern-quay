"""What towns are made of: walls, windows, roofs, shops and trees, ten times their size. `both` goes into the detailed version and the light one, `big` and `det` only
into the detailed one (`big` with rounded edges) and `low` only into the light one. `part` starts something that must stay a thing of its own.

Places are given as in the game: x to the right, z towards the camera, y up, one space of the board being 1."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
SHOW = os.environ.get('SHOW'); fresh(); rnd = np.random.default_rng(41); K = 10.0
B = dict(photo='factory_brick', scale=2.6, bump=.8, gain=1.25); S = dict(photo='large_sandstone_blocks_01', scale=3.0, bump=.5, gain=2.1)
MATS = [stuff('red', '#ffb8a0', **B), stuff('dark', '#d98872', **B), stuff('orange', '#ffc9a0', **B), stuff('buff', '#fff0cc', **B), stuff('stone', '#f6ead2', **S), stuff('sand', '#e8cf9c', **S), stuff('grey', '#c9ccca', **S), stuff('slate', '#9fabb9', photo='roof_slates_02', scale=2.2, bump=.8, gain=1.7), stuff('render', '#efe6d2', .85, mottle=.08), stuff('lit', '#c8852e', .3, glow='#f0a845'), stuff('lit2', '#cf9a4c', .3, glow='#ffcf86'), stuff('dim', '#2f414c', .10), stuff('blue', '#4f8199', .08), stuff('blue2', '#6ea3b5', .08), stuff('teal', '#3c6d7c', .08), stuff('frame', '#2b3a3c', .5), stuff('white', '#f3f0e6', .5), stuff('steel', '#aab4b8', .35), stuff('iron', '#25292c', .5), stuff('felt', '#7e8482', .95, mottle=.25), stuff('copper', '#5fa694', .55, mottle=.3), stuff('gold', '#e9b338', .25), stuff('scarlet', '#c2271f', .4), stuff('jade', '#2f8a5c', .35, mottle=.2), stuff('leaf', '#4f8a3c', .9, mottle=.45), stuff('leaf2', '#6ea24a', .9, mottle=.45), stuff('bark', '#5f4330', .9), stuff('hedge', '#40702f', .95, mottle=.5), stuff('c1', '#2d5a7a', .4), stuff('c2', '#7a2d2d', .4), stuff('c3', '#3c6b45', .4), stuff('c4', '#e0702a', .4), stuff('c5', '#7443a8', .4), stuff('c6', '#e0508c', .4), stuff('c7', '#2f6fc4', .4), stuff('board', '#b98f5c', .9, mottle=.2), stuff('pot', '#c9764a', .8), stuff('co', '#2f7fb8', .4), stuff('ale', '#a4501a', .08, mottle=.18), stuff('foam', '#fbf0d8', .5)]
ID = {m.name: i for i, m in enumerate(MATS)}
class Heap:
    def __init__(self): self.P, self.F, self.M, self.T, self.n = [], [], [], [], 0
    def add(self, g, mat, part): p, f = g; self.P.append(np.asarray(p, np.float32)); self.F += [tuple(i + self.n for i in q) for q in f]; self.M += [ID[mat]] * len(f); self.T += [part] * len(f); self.n += len(p)
    def mesh(self, name):
        o = mesh(name, np.concatenate(self.P), self.F); o.data.polygons.foreach_set('use_smooth', [False] * len(self.F)); [o.data.materials.append(m) for m in MATS]; o.data.polygons.foreach_set('material_index', self.M); o.data.attributes.new('part', 'INT', 'FACE').data.foreach_set('value', self.T); return o
BIG, FINE, LOW, PARTS = Heap(), Heap(), Heap(), []
def part(n): PARTS.append(n)
def both(g, mat): BIG.add(g, mat, len(PARTS) - 1); LOW.add(g, mat, len(PARTS) - 1)
def det(g, mat): FINE.add(g, mat, len(PARTS) - 1)
def big(g, mat): BIG.add(g, mat, len(PARTS) - 1)
def low(g): LOW.add(g, 'red', len(PARTS) - 1)

def spin(P, x, z, y, ry=0): P = np.asarray(P, np.float32) * K; c, s = math.cos(ry), math.sin(ry); return np.stack([P[:, 0] * c - P[:, 1] * s + x * K, P[:, 0] * s + P[:, 1] * c - z * K, P[:, 2] + y * K], 1)
BOXF = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)]
def bx(x, z, w, h, d, y=0, ry=0, top=1.0, under=False): return spin([(sx * w / 2 * k, sy * d / 2 * k, e * h) for e, k in ((0, 1), (1, top)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))], x, z, y, ry), BOXF + ([(3, 2, 1, 0)] if under else [])
def pan(x, z, w, h, d, rim=.022, sink=.03, y=0): # a block with a parapet round its flat roof
    P = [(sx * a / 2, sy * b / 2, e) for a, b, e in ((w, d, 0), (w, d, h), (w - 2 * rim, d - 2 * rim, h), (w - 2 * rim, d - 2 * rim, h - sink)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; return spin(P, x, z, y), [(i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + (j + 1) % 4, i * 4 + 4 + j) for i in range(3) for j in range(4)] + [(12, 13, 14, 15)]
def gab(x, z, w, h, d, y, ry=0, end=True): return spin([(-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (w / 2, d / 2, 0), (-w / 2, d / 2, 0), (-w / 2, 0, h), (w / 2, 0, h)], x, z, y, ry), [(0, 1, 5, 4), (2, 3, 4, 5), (0, 3, 2, 1)] + ([(1, 2, 5), (3, 0, 4)] if end else [])
def rd(x, z, r, h, y=0, r2=None, n=10, off=.5, under=False, sy=1): r2 = r if r2 is None else r2; a = [(k + off) * 2 * math.pi / n for k in range(n)]; return spin([(q * math.cos(t), q * math.sin(t) * sy, e) for e, q in ((0, r), (h, r2)) for t in a], x, z, y), [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)] + [tuple(range(n, 2 * n))] + ([tuple(range(n))[::-1]] if under else [])
def bell(x, z, prof, y, n, off=0): a = [(k + off) * 2 * math.pi / n for k in range(n)]; m = len(prof); return spin([(r * math.cos(t), r * math.sin(t), h) for r, h in prof for t in a], x, z, y), [(i * n + k, i * n + (k + 1) % n, i * n + n + (k + 1) % n, i * n + n + k) for i in range(m - 1) for k in range(n)] + [tuple(range((m - 1) * n, m * n))]
def cap(r, h, rings=5): return [(r * math.cos(t), h * math.sin(t)) for t in np.linspace(0, math.pi / 2 * .97, rings)]
def off(P, t, n, c): return [tuple(np.array(c) + a * t + b * n + np.array([0, 0, e])) for a, b, e in P]
def tile(c, a, w, h, deep, sink=0): # a thin box on a wall: `c` its middle, `a` the way the wall looks
    n = np.array([math.sin(a), -math.cos(a), 0]); t = np.array([math.cos(a), math.sin(a), 0]); P = [(sx * w / 2, e, sz * h / 2) for e in (-.01 - sink, deep) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; return np.asarray(off(P, t, n, (c[0], -c[2], c[1])), np.float32) * K, [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
def at_(c, a, u=0, v=0): return (c[0] + math.cos(a) * u, c[1] + v, c[2] - math.sin(a) * u)
def window(c, a, w, h, glow, kind='sash'):
    """`c` is its middle on the wall. Seen from the front (a = 0), the wall looks towards the camera."""
    lit = 'lit' if rnd.random() < .6 else 'lit2'; det(tile(c, a, w, h, .002), lit if glow else 'dim'); f = 'white' if kind in ('sash', 'shop') else 'frame'; b = min(.012, w * .11)
    for u in (-1, 1): det(tile(at_(c, a, u * (w - b) / 2), a, b, h, .008), f)
    for v in (-1, 1): det(tile(at_(c, a, 0, v * (h - b) / 2), a, w, b, .008), f)
    if kind in ('sash', 'mill'):
        det(tile(c, a, w, b * .8, .007), f); det(tile(at_(c, a, 0, -h / 2 - .007), a, w + .022, .014, .018), 'stone'); det(tile(at_(c, a, 0, h / 2 + .009), a, w + .022, .018, .010), 'stone')
        for u in ((0,) if kind == 'sash' else (-.17, .17)): det(tile(at_(c, a, u * w), a, b * .6, h, .006), f)
def windows(x, z, w, d, y, h, rows, gap, how, size=.62, kind='sash', sides=(0, 1, 2, 3), tall=.62, skip=None):
    for s in sides:
        long, a, out = (d if s % 2 else w), s * math.pi / 2, (w if s % 2 else d) / 2; n = max(1, round(long / gap))
        for r in range(rows):
            for k in range(n):
                u = ((k + .5) / n - .5) * long
                if skip and skip(s, r, k): continue
                window((x + math.cos(a) * u + math.sin(a) * out, y + (r + .5) * h / rows, z - math.sin(a) * u + math.cos(a) * out), a, long / n * size, h / rows * tall, rnd.random() < how, kind)
def roof(x, y, z, w, d): # what is up there: felt, a skylight, vents and a water tank
    det(bx(x, z, w - .05, .004, d - .05, y), 'felt'); both(bx(x - w * .2, z - d * .12, w * .22, .045, d * .26, y), 'steel'); big(bx(x + w * .2, z + d * .08, w * .18, .022, d * .36, y), 'white'); det(bx(x + w * .2, z + d * .08, w * .15, .026, d * .31, y), 'blue2')
    for k in range(3): det(rd(x + w * (.02 + .07 * k), z - d * .22, .012, .035, y, n=8), 'steel')
    for k in range(4): det(bx(x - w * .2, z - d * (.22 - .065 * k), w * .20, .008, .008, y + .044), 'iron')
def block(x, z, w, h, d, mat, rows=None, gap=.12, how=.55, kind='sash', trim='stone', size=.62, tall=.62, shop=None):
    low(pan(x, z, w + .012, h + .03, d + .012, .02, .03)); big(bx(x, z, w, h, d), mat); big(pan(x, z, w + .03, .03, d + .03, .022, .028, h), trim); roof(x, h + .004, z, w - .02, d - .02); rows = rows or max(1, round(h / .14)); base = .15 if shop else .03
    windows(x, z, w, d, base, h - base - .02, rows - (1 if shop else 0), gap, how, size, kind, tall=tall); det(pan(x, z, w + .014, .012, d + .014, .02, .01, h - .035), trim)
    if shop:
        windows(x, z, w, d, base + .0, .0001, 0, gap, 0)
        n = max(1, round(w / .2)); [window((x + ((k + .5) / n - .5) * (w - .04), .07, z + d / 2), 0, (w - .04) / n * .86, .10, True, 'shop') for k in range(n)]; det(tile((x, .138, z + d / 2), 0, w * .96, .026, .012), shop); windows(x, z, w, d, .03, .11, 1, gap, .2, sides=(1, 2, 3))
def glasshouse(x, z, w, h, d, mats, rows, gap): # a tower with glass for walls
    low(pan(x, z, w + .012, h + .03, d + .012, .02, .03)); big(bx(x, z, w, h, d), 'frame'); big(pan(x, z, w + .012, .03, d + .012, .02, .028, h), 'white'); roof(x, h + .004, z, w - .02, d - .02)
    for s in range(4):
        long, a, out = (d if s % 2 else w), s * math.pi / 2, (w if s % 2 else d) / 2; n = max(2, round(long / gap)); p = lambda u, y: (x + math.cos(a) * u + math.sin(a) * out, y, z - math.sin(a) * u + math.cos(a) * out)
        for r in range(rows):
            for k in range(n): det(tile(p(((k + .5) / n - .5) * long, (r + .5) * h / rows), a, long / n * .90, h / rows * .84, .003), ('lit2' if rnd.random() < .5 else 'lit') if rnd.random() < .26 else mats[int(rnd.integers(len(mats)))])
        for k in range(n + 1): det(tile(p((k / n - .5) * long, h / 2), a, .008, h, .010), 'white' if k % 2 == 0 else 'steel')
def terrace(x, z, n, wall, doors, rough=0, w=.4):
    h, d, wide = .34, .34, n * w; both(bx(x, z, wide, h, d), wall); low(gab(x, z, wide + .02, .18, d + .06, h)); big(gab(x, z, wide + .02, .18, d + .06, h), 'slate'); det(bx(x, z, wide + .03, .014, .025, h + .172), 'pot'); det(tile((x, .178, z + d / 2), 0, wide, .016, .010), 'stone'); det(tile((x, h - .012, z + d / 2), 0, wide, .02, .016), 'white')
    for k in range(n):
        X, f = x + (k - (n - 1) / 2) * w, z + d / 2; det(tile((X - .11, .085, f), 0, .085, .165, .006), doors[k % len(doors)]); det(tile((X - .11, .150, f), 0, .066, .026, .009), 'lit2'); det(tile((X - .11, .184, f), 0, .115, .022, .016), 'stone'); det(tile((X - .085, .09, f), 0, .009, .009, .013), 'gold'); det(bx(X - .11, f + .02, .11, .014, .04), 'stone')
        for u in (-1, 1): det(tile((X - .11 + u * .05, .085, f), 0, .013, .17, .012), 'stone')
        both(bx(X + .13, z, .08, .15, .075, h + .09), wall); det(bx(X + .13, z, .092, .014, .088, h + .226), 'stone')
        for s in (-.02, .02): both(rd(X + .13 + s, z, .013, .042, h + .24, .011, 6), 'pot')
        det(tile((X + .185, .17, f), 0, .009, .34, .012), 'iron')
        for px, py, pw, ph in ((.07, .092, .12, .105), (-.1, .255, .09, .095), (.09, .255, .09, .095)):
            if rnd.random() < rough: det(tile((X + px, py, f), 0, pw, ph, .008), 'board'); det(tile((X + px, py, f), 0, pw * 1.05, .012, .012), 'bark')
            else: window((X + px, py, f), 0, pw, ph, rnd.random() < .7)
        for px in (-.1, .09): window((X + px, .255, z - d / 2), math.pi, .09, .095, rnd.random() < .5); window((X + px, .1, z - d / 2), math.pi, .09, .095, rnd.random() < .5)
def shop(x, z, w, h, wall, sign, awning=None):
    d = .34; low(pan(x, z, w + .01, h + .03, d + .01, .02, .03)); big(bx(x, z, w, h, d), wall); big(pan(x, z, w + .02, .03, d + .02, .022, .028, h), 'stone'); roof(x, h + .004, z, w - .02, d - .02); f = z + d / 2
    for u, ww in ((-.27, .36), (.27, .36)): window((x + u * w, .085, f), 0, w * ww, .12, True, 'shop')
    det(tile((x, .078, f), 0, w * .15, .15, .005), 'iron'); det(tile((x, .09, f), 0, w * .10, .09, .008), 'lit2'); det(tile((x, .178, f), 0, w * .98, .04, .014), sign)
    for u in (-.24, .24): window((x + u * w, h - .075, f), 0, w * .24, .085, rnd.random() < .8)
    for u in (-.24, .24): window((x + u * w, h - .09, z - d / 2), math.pi, w * .24, .09, rnd.random() < .5)
    if awning:
        P, F = bx(0, 0, w * .98, .012, .12); P = P @ np.array(Matrix.Rotation(.45, 3, 'X')).T + [x * K, -(f + .05) * K, .185 * K]; LOW.add((P, F), 'red', len(PARTS) - 1)
        for k in range(8): Q, F = bx((k - 3.5) * w * .98 / 8, 0, w * .98 / 8, .012, .12); BIG.add((Q @ np.array(Matrix.Rotation(.45, 3, 'X')).T + [x * K, -(f + .05) * K, .185 * K], F), 'white' if k % 2 else awning, len(PARTS) - 1)
def villa(x, z, wall, roof_, door):
    both(bx(x, z, .5, .3, .36), wall); low(bx(x, z, .56, .2, .42, .3, top=.12)); big(bx(x, z, .56, .2, .42, .3, top=.12), roof_); both(bx(x - .12, z + .2, .17, .34, .07), 'render'); low(gab(x - .12, z + .15, .20, .11, .21, .34, math.pi / 2)); big(gab(x - .12, z + .15, .20, .11, .21, .34, math.pi / 2), roof_); both(bx(x + .16, z, .07, .2, .07, .33), 'dark'); det(bx(x + .16, z, .085, .014, .085, .52), 'stone')
    det(tile((x + .05, .08, z + .18), 0, .08, .155, .008), door); det(tile((x + .05, .166, z + .19), 0, .13, .016, .03), 'white')
    for px, py, o in ((-.12, .09, .235), (-.12, .25, .235)): window((x + px, py, z + o), 0, .13, .09, True)
    for px, py in ((.16, .09), (.12, .235)): window((x + px, py, z + .18), 0, .11, .08, rnd.random() < .8)
    windows(x, z, .5, .36, .03, .26, 2, .17, .6, sides=(1, 2, 3)); [both(bx(x + u, z + .33, w, .07, .05), 'hedge') for u, w in ((.2, .24), (-.17, .18))]
def tree(x, z, k, mat):
    both(rd(x, z, .024 * k, .26 * k, r2=.016 * k, n=5), 'bark')
    for i, (dx, dy, dz, r) in enumerate(((0, .36, 0, .19), (.09, .47, .04, .13), (-.09, .43, -.05, .12))):
        for n, heap in ((1, LOW), (3, BIG)):
            b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=n, radius=1); P = np.array([v.co[:] for v in b.verts], np.float32); F = [tuple(v.index for v in f.verts) for f in b.faces]; b.free(); s = noise(P * 1.0 + x * 7 + i * 3, 1.7, 5) * .16 + (noise(P + z * 5 + i, 6, 9) * .10 if n > 1 else .03); heap.add((spin(P * (r * k) * (1 + s)[:, None] * [1, 1, .88], x + dx * k, z + dz * k, dy * k), F), mat if i != 1 else 'leaf2', len(PARTS) - 1)
def sign(text, x, y, z, size, mat): o = words(text, (x * K, -z * K, y * K), size * K, bpy.data.materials[mat], deep=.05); EXTRA.append(tag(o, 0))
EXTRA = []
def finish(size, reach=.22, ground=False, angle=90):
    big_ = BIG.mesh('big'); m = big_.modifiers.new('b', 'BEVEL'); m.width = .05; m.segments = 1; m.limit_method = 'ANGLE'; only(big_); bpy.ops.object.modifier_apply(modifier='b'); fine_ = FINE.mesh('fine')
    for o in EXTRA: only(o); bpy.ops.object.transform_apply()
    high = [big_, fine_, *EXTRA]; [wrap(o) for o in high]; light = LOW.mesh('light'); print('TOWN', len(PARTS), 'parts', sum(len(o.data.polygons) for o in high), 'detailed faces')
    if SHOW: look(SHOW + '-high.png', high, angle, 48, 1100, 12, 1.25)
    if os.environ.get('STOP'): sys.exit()
    unwrap(light, .0012, 50); hi = fuse('detail', high); bake([hi], light, size, reach, .6, own=True, glow=True, keep=dict(bump=size // 2, dull=256, glow=size // 2)); more = []
    if ground: # how much sky the ground sees, for the soft dark around everything that stands on it
        g = mesh('ground', [(-45, -45, -.02), (45, -45, -.02), (45, 45, -.02), (-45, 45, -.02)], [(0, 1, 2, 3)]); g.data.uv_layers.new(name='uv').data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1]); s = bpy.context.scene; s.render.bake.use_selected_to_active = False; s.cycles.samples = 64; s.world.light_settings.distance = 4
        m = bpy.data.materials.new('shade'); m.use_nodes = True; im = bpy.data.images.new('shade', 1024, 1024); im.colorspace_settings.name = 'sRGB'; n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n; g.data.materials.append(m); hi.hide_render = True; only(g); bpy.ops.object.bake(type='AO'); m.node_tree.links.new(n.outputs[0], m.node_tree.nodes['Principled BSDF'].inputs['Base Color']); im.pack(); more = [g]
    if SHOW: look(SHOW + '-low.png', [light, *more], angle, 48, 1100, 12, 1.25)
    save([*split(light, PARTS), *more])
