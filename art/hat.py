"""The Bucket hat: heavy green cotton, stitched round and round, and it has been to every gig since 1996."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
P = Piece('hat'); PROF = curve([(.0, .735), (.20, .728), (.295, .680), (.335, .56), (.385, .37), (.46, .27), (.58, .175), (.690, .105)], 5); T = .021
def polar(p): a = np.arctan2(p[:, 1], p[:, 0]); r = np.hypot(p[:, 0], p[:, 1]); far = step(.40, .70, r); return a, r, p[:, 2] - far * (.030 * np.cos(2 * a + .5) + .020 * np.sin(3 * a) + .012 * np.cos(5 * a + 1)) - step(.30, .0, r) * -.018 * np.cos(2 * a)
def cloth(p): a, r, z = polar(p); q = np.stack([r, z, np.zeros_like(r)], 1); return rope(q, [(x, y, 0) for x, y in PROF], [T] * len(PROF))
def cotton(p):
    a, r, z = polar(p); d = np.hypot(r[:, None] - PROF[None, :, 0], z[:, None] - PROF[None, :, 1]); s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(PROF, axis=0).T))]); i = np.clip(d.argmin(1), 1, len(s) - 2); t = PROF[i + 1] - PROF[i - 1]; t /= np.linalg.norm(t, axis=1, keepdims=True); u = s[i] + (r - PROF[i, 0]) * t[:, 0] + (z - PROF[i, 1]) * t[:, 1]; out = (r - PROF[i, 0]) * -t[:, 1] + (z - PROF[i, 1]) * t[:, 0]
    up = step(-.004, .004, out); brim = step(.40, .42, r); lines = np.abs(np.mod(r, .046) - .023); row = step(.007, .002, lines) * brim; dash = step(-.3, .3, np.sin(a * r * 260)) * row; seam = step(.010, .003, np.abs(np.mod(a + .3, math.pi / 2) - math.pi / 4) * np.maximum(r, .06)) * (1 - brim) * step(.05, .09, r); edge = step(.012, .004, np.abs(u - .36)) * step(.2, .25, r)
    band = step(.315, .325, r) * step(.455, .445, z) * step(.330, .340, z) ; w = np.sin(u * 700) * np.sin(a * np.maximum(r, .1) * 700); col = flat(p, '#3f8a52') * (1 + .10 * w + .10 * noise(p, 18, 3))[:, None]; col = mix(col, flat(p, '#5a9c62'), step(.1, .8, noise(p, 6, 8)) * .5); col = mix(col, flat(p, '#1d2b22') * (1 + .12 * w[:, None]), band); col = mix(col, flat(p, '#e6ecd2'), dash * .85); col = mix(col, flat(p, '#28583a'), np.maximum(seam, edge) * .8); col = mix(col, flat(p, '#2c5f3c'), (1 - up) * .7)
    return col, .85, -.005 * row + .003 * dash - .006 * seam + .004 * band + .0010 * w + .003 * noise(p, 11, 5) - .004 * edge
def hang(p): # the brim flaps in four quarters
    a, r, _ = polar(p); far = step(.38, .66, r); q = {n: far * np.maximum(0, np.cos(a - t)) ** 2 for n, t in (('brimF', 0), ('brimL', math.pi / 2), ('brimB', math.pi), ('brimR', -math.pi / 2))}; top = step(.36, .68, p[:, 2]) * (1 - far); return {**q, 'top': top, 'hips': 1 - far - top}
P.soft(cloth, (-.78, -.78, .0), (.78, .78, .80), cotton, hang, 3000, .0065, .015)
for s in (-1, 1):
    for x in (-.07, .07): h = ring_ = None; y = math.sqrt(.349 ** 2 - x * x); P.soft(lambda p, x=x, y=y, s=s: ring(p, (x, s * y, .585), .020, .0085, 1), (x - .04, s * y - .03, .54), (x + .04, s * y + .03, .63), lambda p: (flat(p, '#c9b27a'), .25), 'top', 60, .003, .009)
def badge(p): q = turn(p, (.352, .0, .53), ry=1.40); h = np.maximum(np.abs(q[:, 0]) * .866 + np.abs(q[:, 1]) * .5, np.abs(q[:, 1])) - .058; return np.maximum(h, np.abs(q[:, 2]) - .018)
def bee_(p): q = turn(p, (.352, .0, .53), ry=1.40); x, y = q[:, 0], q[:, 1]; b = (np.hypot(x / .036, y / .017) < 1) & (np.mod(x + .1, .019) < .010); w = np.hypot((x + .004) / .012, (np.abs(y) - .026) / .016) < 1; rim = np.maximum(np.abs(x) * .866 + np.abs(y) * .5, np.abs(y)) > .049; c = mix(flat(p, '#f6bd1f'), flat(p, '#1d1a17'), (b | rim).astype(float)); return mix(c, flat(p, '#fff8e0'), w.astype(float)), .25
P.soft(badge, (.28, -.09, .44), (.44, .09, .62), bee_, 'top', 90, .0025, .009)
P.done({'hips': ((0, 0, .15), (.2, 0, .15), None), 'top': ((0, 0, .4), (0, 0, .7), 'hips'), **{f'brim{n}': ((x * .40, y * .40, .32), (x * .7, y * .7, .1), 'hips') for n, x, y in (('F', 1, 0), ('B', -1, 0), ('L', 0, 1), ('R', 0, -1))}}, reach=.02, view=(28, 24))
