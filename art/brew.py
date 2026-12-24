"""The Brew: builder's strength, bag left in, mug from work."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
P = Piece('brew'); R = .335
def mug(p):
    d = join(can(p, (0, 0, .43), R, .76, .05), can(p, (0, 0, .06), R - .03, .06, .02), .03); d = carve(d, can(p, (0, 0, .60), R - .045, .96, .05), .015)
    q = p - V(-R - .03, 0, .43); h = np.hypot(np.hypot(q[:, 0] / .92, q[:, 2] / 1.12) - .185, q[:, 1] * .80) - .040; h = np.maximum(h, -(np.hypot(p[:, 0], p[:, 1]) * -1 + R - .02)); d = join(d, h, .035)
    q = p - V(.23, -.245, .815); return carve(d, np.linalg.norm(q, axis=1) - .040, .006) # somebody chipped it
def glaze(p):
    x, y, z = p.T; r = np.hypot(x, y); a = np.arctan2(y, x); chip = step(.050, .040, np.linalg.norm(p - V(.23, -.245, .815), axis=1)); inn = (r < R - .02) & (z > .09); band = np.maximum(step(.026, .022, np.abs(z - .70)), step(.026, .022, np.abs(z - .16))) * (r > R - .02) * (r < R + .03); thin_ = step(.006, .003, np.abs(np.abs(z - .43) - .225)) * (r > R - .02) * (r < R + .02)
    col = flat(p, '#f6ecd6') * (1 + .04 * noise(p, 5, 1))[:, None]; col = mix(col, flat(p, '#a8432e'), np.maximum(band, thin_)); col = mix(col, flat(p, '#a8663a'), inn * step(.62, .74, z) * step(.80, .72, z) * (.35 + .3 * noise(p, 16, 2)))
    A = .55; run = step(.026, .018, np.abs((a - A) * R + .012 * np.sin(z * 30))) * (r > R - .01) * step(.47, .50, z) + step(.030, .022, np.hypot((a - A) * R, (z - .47) * .8)) * (r > R - .01); col = mix(col, flat(p, '#a35f2b'), run.clip(0, 1) * .85); col = mix(col, flat(p, '#8f7f6c'), chip); speck = step(.72, .80, noise(p, 60, 9)); col = mix(col, flat(p, '#8a6b4a'), speck * .4); return col, .14 + .7 * chip, .0015 * noise(p, 8, 4) + .003 * run.clip(0, 1)
P.soft(mug, (-.62, -.38, .0), (.38, .38, .86), glaze, 'hips', 2300, .0058, .015)
def tea(p): a = np.arctan2(p[:, 1], p[:, 0]); r = np.hypot(p[:, 0], p[:, 1]); foam = step(.255, .285, r + .012 * noise(p, 30, 3)); swirl = np.sin(a * 2 + r * 26) * .5 + .5; return mix(mix(flat(p, '#a45a22'), flat(p, '#c27a38'), swirl * .5), flat(p, '#e0ab6c'), foam * .8), .06
P.soft(lambda p: can(p, (0, 0, .67), R - .035, .05, .008), (-.32, -.32, .63), (.32, .32, .71), tea, 'tea', 150, .005, .014)
s = [(.10, -.10, .69), (.20, -.22, .80), (.238, -.255, .842), (.262, -.282, .79), (.270, -.290, .60)]
P.soft(lambda p: rope(p, curve(s, 6), [.0085] * 40), (.05, -.34, .55), (.33, -.05, .88), lambda p: (flat(p, '#fbf8ee'), .8), lambda p: {'tag': step(.80, .74, p[:, 2]) * (np.hypot(p[:, 0], p[:, 1]) > .34), 'hips': 1 - step(.80, .74, p[:, 2]) * (np.hypot(p[:, 0], p[:, 1]) > .34)}, 150, .0035, .008)
def label(p): q = turn(p, (.290, -.303, .53), rz=-.81); return slab(q, (0, 0, 0), (.011, .075, .085), .010)
def print_(p): q = turn(p, (.290, -.303, .53), rz=-.81); y, z = q[:, 1], q[:, 2]; h = np.maximum(np.abs(z) * .866 + np.abs(y) * .5, np.abs(y)); hexa = step(.052, .049, h) * step(.036, .039, h); b = (np.hypot(y / .014, z / .028) < 1) & (np.mod(z + .1, .016) < .009); c = mix(flat(p, '#f5b91d'), flat(p, '#1d1a17'), np.maximum(hexa, b.astype(float))); return c, .7
P.soft(label, (.18, -.42, .42), (.40, -.19, .64), print_, 'tag', 70, .003, .009)
for n, x, y, h, k in (('A', -.07, .06, .36, 0), ('B', .08, .02, .27, 2)):
    c = curve([(x + .035 * math.sin(k + i * 1.5), y + .012 * math.cos(i), .74 + h * i / 4, .030 * math.sin(math.pi * (.16 + .84 * i / 4.3))) for i in range(5)], 5); P.soft(lambda p, c=c: rope(p, c[:, :3], np.maximum(c[:, 3], .004)), (x - .12, y - .08, .69), (x + .12, y + .08, .78 + h), lambda p: (flat(p, '#f7f8f6'), .9), 'steam' + n, 170, .005, .011)
P.done({'hips': ((0, 0, .02), (.2, 0, .02), None), 'tea': ((0, 0, .67), (.2, 0, .67), 'hips'), 'tag': ((.262, -.282, .80), (.27, -.29, .5), 'hips'), 'steamA': ((-.07, .06, .74), (-.07, .06, 1.1), 'hips'), 'steamB': ((.08, .02, .74), (.08, .02, 1.0), 'hips')}, reach=.02, view=(35, 24))
