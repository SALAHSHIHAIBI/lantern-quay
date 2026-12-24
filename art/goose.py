"""The Goose: a Canada goose that has seen you, and does not like you."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
SHOW = os.environ.get('SHOW'); fresh()
NECK = curve([(.13, 0, .50, .150), (.27, 0, .62, .108), (.33, 0, .76, .082), (.315, 0, .90, .074), (.375, 0, 1.03, .080)], 6); HEAD = V(.425, 0, 1.07)

def torso(p):
    d = egg(p, (-.10, 0, .43), (.40, .245, .225), ry=.10); d = join(d, egg(p, (.13, 0, .40), (.205, .195, .20)), .10); d = join(d, egg(p, (-.46, 0, .485), (.20, .13, .085), ry=.20), .10)
    return join(d, np.minimum(egg(p, (-.05, .115, .27), (.115, .085, .115)), egg(p, (-.05, -.115, .27), (.115, .085, .115))), .06)
def neck(p): return rope(p, NECK[:, :3], NECK[:, 3])
def head(p):
    d = egg(p, HEAD, (.120, .088, .090), ry=.12); d = join(d, egg(p, HEAD + V(.055, 0, -.028), (.075, .058, .050)), .05)
    for s in (-1, 1): d = join(d, bone(p, HEAD + V(.010, s * .070, .062), HEAD + V(.094, s * .040, .030), .016, .013), .022) # the frown
    for s in (-1, 1): d = carve(d, np.linalg.norm(p - (HEAD + V(.060, s * .073, .015)), axis=1) - .030, .012)
    return d
body = lambda p: join(join(torso(p), neck(p), .09), head(p), .05)

def scales(p, along, round_, size):
    """Overlapping feathers: how high each point lies (0 to 1), how near a tip it is, and a number for its feather. `along` runs from root to tip."""
    u, v = along / size, round_ / size; r0 = np.floor(u); best = np.zeros(len(p), np.float32); tip = np.zeros(len(p), np.float32); who = np.zeros(len(p), np.float32); done = np.zeros(len(p), bool)
    for k in (2, 1, 0): # the feather that starts furthest forward lies on top, as far as its rounded tip
        r = r0 - k; vv = v + .5 * np.mod(r, 2); c = np.floor(vv); t = vv - c - .5; end = 1.15 + 1.0 * np.sqrt(np.clip(1 - (t / .5) ** 2, 0, 1)); d = u - r; on = ~done & (d < end)
        best = np.where(on, d / 2.15 - .18 * np.abs(t), best); tip = np.where(on, step(.45, .08, end - d), tip); who = np.where(on, np.mod(np.sin(r * 12.9898 + c * 78.233) * 43758.5453, 1), who); done |= on
    return np.clip(best, 0, 1), tip, who

def feather(name, L, W, tone, edge, n=11, m=5, hug=0):
    """One long feather, lying along -x with its root at 0: cupped, with a shaft and a pale edge."""
    s = np.linspace(0, 1, n); t = np.linspace(-1, 1, m); S, T = np.meshgrid(s, t, indexing='ij'); w = W * np.minimum(1, (S * 5) ** .5) * np.clip(1 - np.maximum(0, (S - .72) / .28) ** 2.2, 0, 1) ** .5
    P = np.stack([-L * S, w * T, .010 * (1 - T * T) + .003 * (np.abs(T) < .2) - hug * S * S], -1).reshape(-1, 3); F = [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(n - 1) for j in range(m - 1)]
    B = P - [0, 0, .006]; k = len(P); o = mesh(name, np.vstack([P, B]), F + [tuple(k + x for x in f[::-1]) for f in F]); e = np.maximum(step(.72, 1, np.abs(T)), step(.88, 1, S)).ravel(); c = mix(np.tile(lin(tone), (k, 1)), lin(edge), e * .85); paint(o, np.vstack([c, c]), .62); return o

# ---- The detailed bird ----
fine = .0052
big = skin('big', body, (-.72, -.32, .12), (.62, .32, 1.22), fine); p = spots(big); nk, hd, to = neck(p), head(p), torso(p); isneck = step(.028, -.012, np.minimum(nk, hd) - np.maximum(to, -.02) * .0 - .0) * step(.50, .56, p[:, 2] + (p[:, 0] - .13) * .35); isneck = np.maximum(isneck, step(.72, .78, p[:, 2]))
a = np.arctan2(p[:, 1], p[:, 2] - .43); h, tip, who = scales(p, -(p[:, 0] - .5), a * .24, .050); h2, tip2, who2 = scales(p, -(p[:, 2] - 1.2), np.arctan2(p[:, 1], p[:, 0] - .3) * .09, .026)
soft = noise(p, 60, 2) * .4 + noise(p, 140, 3) * .3; lift(big, (1 - isneck) * (h * .0105) + isneck * (h2 * .0018 + soft * .0008))
back, chest, belly = lin('#7d6650'), lin('#c9b698'), lin('#f1eadb'); c = mix(np.tile(back, (len(p), 1)), chest, step(.47, .33, p[:, 2] - np.maximum(0, p[:, 0]) * .45)); c = mix(c, belly, step(.31, .22, p[:, 2]) * step(.16, .0, p[:, 0])); c = mix(c, belly, step(-.40, -.47, p[:, 0]) * step(.50, .43, p[:, 2]))
c = c * (.86 + .24 * who[:, None]); c = mix(c, lin('#efe3cc'), tip * .5); black = lin('#1d1b1f') * (1 + .5 * tip2[:, None] + .25 * who2[:, None]); line = isneck + noise(p, 34, 5) * .16; c = mix(c, black, step(.40, .55, line))
q = p - HEAD; cheek = np.sqrt(((q[:, 0] + .018) / .046) ** 2 + ((q[:, 2] + .032 + (np.abs(q[:, 1]) - .07) * .7) / .072) ** 2); under = step(-.045, -.062, q[:, 2]) * step(-.075, -.05, q[:, 0]) * step(.045, .02, q[:, 0]); c = mix(c, lin('#f7f3ea') * (.93 + .1 * who2[:, None]), np.maximum(step(1.06, .90, cheek), under) * step(-.13, -.10, q[:, 2]))
paint(big, c, .72 - .22 * step(.4, .6, isneck))

high = [big]; rnd = np.random.default_rng(4)
def fold(p, s, fat=0):
    """A folded wing: round at the shoulder, running out to a point over the tail."""
    d = egg(p, (-.08, s * .218, .485), (.27, .058 + fat, .150), ry=.10, rx=-s * .16); d = join(d, bone(p, (-.24, s * .200, .490), (-.47, s * .130, .515), .085, .042), .06); return join(d, bone(p, (-.44, s * .135, .515), (-.66, s * .055, .545), .040, .012), .04)
def wing(s):
    """Rows of feathers over each other: small ones at the shoulder, long dark ones towards the point."""
    o = skin('wing', lambda p: fold(p, s), (-.72, -.34, .28), (.27, .34, .70), .0045); p = spots(o); x = .20 - p[:, 0]; z = p[:, 2] - .485 - .10 * step(.1, .8, x)
    u = 7.5 * np.log1p(np.maximum(x, 0) * 4.2) / math.log(4.6); wide = np.interp(x, [0, .25, .5, .85], [.036, .036, .030, .022]); h, tip, who = scales(p, u, z / wide, 1.0)
    lift(o, (h - .35) * np.interp(u, [0, 3, 8], [.010, .015, .013]) * step(0, .03, x)); f = np.clip((u - (1 - .6) + 0) / 7, 0, 1); keys = [lin(k) for k in ('#8f7760', '#7b634e', '#5f4c3d', '#3f352e', '#2a2623')]; c = np.stack([np.interp(f, np.linspace(0, .85, 5), [k[i] for k in keys]) for i in range(3)], 1)
    c = c * (.86 + .26 * who[:, None]) * (.80 + .3 * h[:, None]); c = mix(c, lin('#eadcc2'), tip * np.interp(f, [0, .55, .8], [.72, .62, .14])); return [paint(o, c, .64)]
wings = [wing(-1), wing(1)]
for i in range(9): # tail
    t = i / 4 - 1; f = feather('t', .20, .042, '#28231f', '#4a4038'); f.matrix_world = Matrix.Translation((-.52, t * .062, .515 - abs(t) * .012 + (i % 2) * .004)) @ Matrix.Rotation(-t * .42, 4, 'Z') @ Matrix.Rotation(-.20, 4, 'Y') @ Matrix.Rotation(-t * .35, 4, 'X'); high.append(f)
for w in wings: high += w

# Bill, tongue, eyes and legs are shapes of their own, so that they keep a clean edge.
M = HEAD + V(.085, 0, -.022)
def upper(p): d = egg(p, M + V(.040, 0, .012), (.105, .042, .030), ry=.20); d = np.maximum(d, -(p[:, 2] - (M[2] - .004 - (p[:, 0] - M[0]) * .17))); return join(d, egg(p, M + V(.122, 0, -.013), (.022, .020, .014)), .012)
def lower(p): d = egg(p, M + V(.030, 0, -.012), (.092, .034, .020), ry=.30); return np.maximum(d, p[:, 2] - (M[2] - .008 - (p[:, 0] - M[0]) * .24))
def toes(p, s):
    f = V(-.02, s * .115, .0); d = bone(p, f + V(0, 0, .27), f + V(0, 0, .035), .026, .020); d = join(d, egg(p, f + V(0, 0, .11), (.027, .026, .024)), .02); tips = [f + V(.165, k * .078 + s * .012, .013) for k in (-1, 0, 1)]
    for t in tips: d = join(d, bone(p, f + V(0, 0, .026), t, .021, .014), .012)
    q = p - f; web = np.maximum(np.maximum(np.abs(q[:, 2] - .013) - .006, q[:, 0] - .125 - .03 * np.cos(q[:, 1] * 80 - s)), np.abs(q[:, 1] - q[:, 0] * s * .07) - .47 * np.maximum(q[:, 0], 0)); return join(d, web, .008)
def nose(st, tag):
    a = skin(tag + 'u', upper, (.42, -.08, .95), (.70, .08, 1.15), st); b = skin(tag + 'l', lower, (.42, -.08, .92), (.70, .08, 1.12), st); return a, b
def feet(st, tag): return [skin(tag + str(s), lambda p, s=s: toes(p, s), (-.08, s * .115 - .14, -.01), (.20, s * .115 + .14, .32), st) for s in (-1, 1)]
hu, hl = nose(.003, 'h'); hf = feet(.004, 'h')
q = spots(hu); paint(hu, mix(np.tile(lin('#26242a'), (len(q), 1)), lin('#0b0a0c'), step(.013, .006, np.hypot(q[:, 0] - M[0] - .055, (q[:, 2] - M[2] - .020) * 1.7))), .34); paint(hl, '#201e23', .36)
for f in hf: q = spots(f); lift(f, noise(q, 90, 7) * .0012); paint(f, mix(np.tile(lin('#2b2a2f'), (len(q), 1)), lin('#4b494f'), step(.2, .8, noise(q, 70, 8))), .5)
def eyeballs(seg):
    out = []
    for s in (-1, 1): bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg * 2 // 3, radius=.0275, location=HEAD + V(.058, s * .066, .013)); e = bpy.context.object; bpy.ops.object.shade_smooth(); bpy.ops.object.transform_apply(); out.append(e)
    return out
he = [paint(e, '#120c08', .05) for e in eyeballs(24)]; high += [hu, hl, *hf, *he]

if SHOW:
    for h_ in high: h_.data.materials.clear(); h_.data.materials.append(study())
    look(SHOW + '-high.png', high, 40, 10, 700, 12); look(SHOW + '-high2.png', high, 115, 25, 700, 12)
    if os.environ.get('STOP'): sys.exit()

# ---- The light bird the game draws ----
def full(p):
    d = body(p)
    for s in (-1, 1): d = join(d, fold(p, s, .003), .025)
    return join(d, egg(p, (-.60, 0, .535), (.135, .085, .016), ry=.20), .03)
small = skin('goose', full, (-.80, -.36, .10), (.62, .36, 1.22), .013); thin(small, 5200)
lu, ll = nose(.007, 'l'); thin(lu, 260); thin(ll, 200); lf = feet(.0085, 'l'); [thin(f, 420) for f in lf]
parts = [small, lu, ll, *lf, *eyeballs(12)]
for i, o in enumerate(parts): g = o.data.attributes.new('part', 'INT', 'POINT'); g.data.foreach_set('value', [i] * len(o.data.vertices))
goose = fuse('goose', parts); unwrap(goose, .004); bake(high, goose, 1024, .032, keep=dict(dull=512))

# ---- Bones ----
N = [tuple(map(float, NECK[i, :3])) for i in (0, 8, 16, len(NECK) - 1)]; H = tuple(map(float, HEAD)); arm = rig('bones', {
    'hips': ((-.2, 0, .43), (.0, 0, .43), None), 'neck1': (N[0], N[1], 'hips'), 'neck2': (N[1], N[2], 'neck1'), 'neck3': (N[2], N[3], 'neck2'), 'head': (N[3], (.55, 0, 1.09), 'neck3'), 'jaw': (tuple(map(float, M + V(-.02, 0, -.02))), tuple(map(float, M + V(.1, 0, -.04))), 'head'), 'tail': ((-.42, 0, .5), (-.7, 0, .56), 'hips'),
    'wingL': ((.12, .2, .56), (-.3, .25, .5), 'hips'), 'wingR': ((.12, -.2, .56), (-.3, -.25, .5), 'hips'), **{f'{k}{n}': v for n, y in (('L', .115), ('R', -.115)) for k, v in (('leg', ((-.02, y, .27), (-.02, y, .04), 'hips')), ('foot', ((-.02, y, .035), (.14, y, .015), 'leg' + n)))}})
p = spots(goose); part = np.empty(len(p), np.int32); goose.data.attributes['part'].data.foreach_get('value', part); W = {b.name: np.zeros(len(p), np.float32) for b in arm.data.bones}
i0 = part == 0; d = np.linalg.norm(p[:, None] - curve(NECK, 8)[None, :, :3], axis=2); t = d.argmin(1) / (d.shape[1] - 1) # how far up the neck
t = t + (1.25 - t) * step(.015, -.02, head(p) - neck(p)) * (p[:, 2] > .85); t = np.where(i0, t, -1); t = np.where(step(.07, .0, neck(p)) * i0 + (p[:, 2] > .7) > .02, t * np.maximum(step(.08, .0, neck(p)), p[:, 2] > .7), 0) # the body keeps still
at = [-.12, .20, .52, .82, 1.16]; hats = [np.interp(t, at, [float(j == k) for j in range(5)]) for k in range(5)]
for k, nm in enumerate(('neck1', 'neck2', 'neck3')): W[nm] = i0 * hats[k + 1]
W['head'] = np.maximum(i0 * hats[4], (part == 1) | (part > 4)); W['jaw'][part == 2] = 1; W['tail'] = i0 * step(-.50, -.60, p[:, 0]) * (np.abs(p[:, 1]) < .13)
for n, s in (('L', 1), ('R', -1)):
    w = i0 * step(.188, .222, s * p[:, 1] + .10 * step(-.30, -.55, p[:, 0])) * step(.33, .38, p[:, 2]) * (p[:, 2] < .72); W['wing' + n] = w * (1 - W['tail']); f = part == (3 if s < 0 else 4); W['leg' + n] = f * step(.03, .06, p[:, 2]); W['foot' + n] = f * (1 - step(.03, .06, p[:, 2]))
W['hips'] = np.clip(1 - sum(v for k, v in W.items() if k != 'hips'), 0, 1); goose.data.attributes.remove(goose.data.attributes['part']); bind(goose, arm, W)
if SHOW: look(SHOW + '-low.png', [goose], 40, 10)
save([arm, goose])
