"""The Trolley: straight out of the Rochdale Canal, weed and all. One wheel has its own plans."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
P = Piece('trolley'); lo, hi = .37, .82
X = lambda t, z: (t - .5) * (.70 + (z - .38) * .55) + .08; Y = lambda t, z: (t - .5) * (.42 + (z - .38) * .40)
def rust(p):
    n = noise(p, 13, 3) * .6 + noise(p, 40, 4) * .4; wet = step(.60, .30, p[:, 2]); r = step(.10, .42, n + wet * .38 - .06); green = step(.25, .55, noise(p, 9, 7)) * step(.62, .40, p[:, 2]) * .8
    return mix(mix(flat(p, '#c4ccd0'), mix(flat(p, '#8a4a22'), flat(p, '#5e2f18'), .5 + noise(p, 60, 5)), r), flat(p, '#4d6b2c'), green)
def bar(a, b, r=.010, on='hips', low=4, rgb=rust, dull=.42):
    n = max(2, int((Vector(b) - Vector(a)).length / .03)); P.hard(tube('h', a, b, r, 10, n), tube('l', a, b, r * 1.12, low), rgb, dull, on)
c = lambda t, u, z: (X(t, z), Y(u, z), z)
for k in range(9): [bar(c(k / 8, s, lo), c(k / 8, s, hi)) for s in (0, 1)]
for k in range(1, 6): [bar(c(s, k / 6, lo), c(s, k / 6, hi)) for s in (0, 1)]; bar(c(0, k / 6, lo), c(1, k / 6, lo))
for k in (2, 4, 6): bar(c(k / 8, 0, lo), c(k / 8, 1, lo))
for z in (lo, .50, .65, hi):
    r = .019 if z == hi else .012
    for s in (0, 1): bar(c(0, s, z), c(1, s, z), r); bar(c(s, 0, z), c(s, 1, z), r)
W = {}
for s in (-1, 1):
    bar((-.42, s * .25, .95), (-.33, s * .20, .19), .018, low=5); bar((-.33, s * .20, .19), (.42, s * .155, .17), .018, low=5); bar((.42, s * .155, .17), (.36, s * .19, lo), .015); bar((-.36, s * .215, .44), (-.24, s * .19, lo), .014)
bar((-.33, -.20, .19), (-.33, .20, .19), .016); bar((.42, -.155, .17), (.42, .155, .17), .016)
bar((-.42, -.27, .955), (-.42, .27, .955), .034, low=8, rgb=lambda p: mix(flat(p, '#c8322b'), flat(p, '#7c1d18'), step(.2, .7, noise(p, 18, 2))), dull=.35)
P.soft(lambda p: slab(p, (-.445, 0, .875), (.035, .075, .055), .015), (-.50, -.1, .80), (-.39, .1, .95), lambda p: (mix(flat(p, '#c8322b'), flat(p, '#e8c35a'), step(.030, .026, np.hypot(p[:, 1], p[:, 2] - .88))), .35), 'hips', 70, .004, .010) # somebody's pound
for n, x, y in (('FL', .42, .155), ('FR', .42, -.155), ('BL', -.33, .20), ('BR', -.33, -.20)):
    def wheel(p, x=x, y=y): d = can(p, (x - .02, y, .072), .072, .045, .010, 1); d = np.minimum(d, slab(p, (x - .010, y, .115), (.030, .034, .050), .008)); return np.minimum(d, bone(p, (x, y, .14), (x, y, .19), .014, .014))
    P.soft(wheel, (x - .13, y - .06, -.01), (x + .09, y + .06, .21), lambda p, x=x: (mix(flat(p, '#22262a'), flat(p, '#8d8f8a'), np.maximum(step(.034, .028, np.hypot(p[:, 0] - x + .02, p[:, 2] - .072)), step(.146, .15, p[:, 2]))), .6, .002 * noise(p, 30, 1)), 'wheel' + n, 230, .0045, .011)
weeds = [([(.46, .10, .845), (.53, .12, .70), (.50, .10, .52), (.54, .13, .36)], 'weedF'), ([(.43, -.04, .845), (.50, -.05, .74), (.49, -.03, .60)], 'weedF'), ([(.05, -.27, .845), (.08, -.33, .68), (.04, -.30, .50), (.09, -.31, .30)], 'weedR'), ([(-.06, -.26, .84), (-.08, -.31, .70), (-.05, -.29, .56)], 'weedR'), ([(-.10, .26, .845), (-.12, .33, .66), (-.08, .29, .46)], 'weedL'), ([(.16, .28, .845), (.18, .33, .72), (.15, .30, .60)], 'weedL')]
leaf = lambda p: (mix(flat(p, '#3f6b22'), flat(p, '#93b545'), noise(p, 24, 6) * .5 + .45), .28, .004 * noise(p, 60, 3))
for pts, on in weeds:
    q = curve(pts, 8); r = .030 * np.sin(np.linspace(.5, 2.9, len(q))) + .008; b = q[:, :3]; P.soft(lambda p, b=b, r=r: rope(p, b, r) - .007 * np.sin(p[:, 2] * 90), tuple(b.min(0) - .06), tuple(b.max(0) + .06), leaf, on, 110, .005, .012)
def pile(p): d = egg(p, (.12, .02, .43), (.27, .16, .075)); d = join(d, egg(p, (.24, -.06, .48), (.12, .09, .07)), .05); return d
def mess(p): col, dull, l = leaf(p); return mix(col, flat(p, '#5b4a30'), step(.1, .5, noise(p, 11, 9)) * .7), .4, .014 * noise(p, 26, 5) + .006 * noise(p, 60, 2)
P.soft(pile, (-.2, -.2, .33), (.42, .22, .58), mess, 'hips', 260, .006, .016)
def boot(p): d = bone(p, (-.10, .02, .50), (-.13, .05, .68), .062, .070); d = join(d, bone(p, (-.10, .02, .47), (.04, -.02, .46), .058, .052), .03); return np.maximum(carve(d, bone(p, (-.115, .035, .60), (-.14, .06, .80), .050, .056), .01), p[:, 2] - .70)
P.soft(boot, (-.24, -.10, .38), (.12, .15, .73), lambda p: (mix(flat(p, '#d9722e'), flat(p, '#4b3a24'), np.maximum(step(.45, .42, p[:, 2]), step(.2, .6, noise(p, 15, 2)) * .7)), .45, .002 * noise(p, 40, 3)), 'hips', 260, .005, .013) # one wellington
P.done({'hips': ((0, 0, .17), (.3, 0, .17), None), **{f'wheel{n}': ((x, y, .19), (x, y, .07), 'hips') for n, x, y in (('FL', .42, .155), ('FR', .42, -.155), ('BL', -.33, .20), ('BR', -.33, -.20))}, 'weedF': ((.45, .05, .84), (.5, .05, .4), 'hips'), 'weedR': ((.0, -.265, .84), (0, -.3, .4), 'hips'), 'weedL': ((.0, .265, .84), (0, .3, .4), 'hips')}, reach=.012, view=(35, 22))
