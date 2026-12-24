"""What is not a building in town: the terraced house that players build, everything that drives and sails, and what people left on the pub table."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from town import *

def car(x, w, h, d, y, mat, r=.0): both(bx(x, 0, w, h, d, y, top=1 - r), mat)
def wheels(X, xs, dz, r, wide):
    for x in xs:
        for s in (-1, 1):
            a = [k * math.pi / 5 for k in range(10)]; P = np.array([(X + x + r * math.cos(t), -(s * dz + e * wide / 2), r + r * math.sin(t)) for e in (-1, 1) for t in a], np.float32) * K; F = [(k, (k + 1) % 10, 10 + (k + 1) % 10, 10 + k) for k in range(10)] + [tuple(range(10))[::-1], tuple(range(10, 20))]; g = (P, F); big(g, 'iron'); low(tilt_low(X + x, s * dz, r, wide)); det(tile((X + x, r, s * (dz + wide / 2)), 0 if s > 0 else math.pi, r * .9, r * .9, .003), 'steel')
def tilt_low(x, z, r, wide): return bx(x, z, r * 1.8, r * 1.8, wide, .1 * r)
def sides(X, z, fn): [fn(lambda u, y, s=s: (X + u * s, y, s * z), 0 if s > 0 else math.pi) for s in (1, -1)] # the same on both flanks, seen from either
def place(k): return -4 + (k % 5) * 2, 0

# ---- One house of a row: four side by side close up into a terrace ----
hx = -5.0; part('house-walls'); both(bx(hx, 0, .234, .2, .2), 'red'); d2 = .1
det(tile((hx - .06, .055, d2), 0, .052, .11, .004), 'c1'); det(tile((hx - .06, .097, d2), 0, .036, .016, .006), 'lit2'); det(tile((hx - .06, .118, d2), 0, .072, .014, .012), 'stone'); det(tile((hx - .045, .055, d2), 0, .007, .007, .009), 'gold'); det(bx(hx - .06, d2 + .012, .07, .010, .026), 'stone'); det(tile((hx, .192, d2), 0, .234, .014, .012), 'white'); det(tile((hx - .108, .1, d2), 0, .006, .2, .008), 'iron'); det(tile((hx, .008, d2), 0, .234, .016, .004), 'stone')
window((hx + .045, .06, d2), 0, .078, .068, True); [window((hx + u, .152, d2), 0, .054, .056, True) for u in (-.055, .048)]; [window((hx + u, y, -d2), math.pi, .052, .056, True) for u in (-.055, .048) for y in (.055, .15)]
part('house-roof'); low(gab(hx, 0, .234, .105, .235, .2)); big(gab(hx, 0, .234, .105, .235, .2), 'slate'); det(bx(hx, 0, .234, .012, .018, .299), 'pot')
part('house-stack'); both(bx(hx + .088, 0, .05, .1, .052, .25), 'red'); det(bx(hx + .088, 0, .058, .012, .06, .338), 'stone'); [both(rd(hx + .088 + s, 0, .010, .03, .35, .009, 6), 'pot') for s in (-.012, .012)]

# ---- Everything on wheels, rails and water. All of it looks along x ----
X = -4.0; part('tram'); both(bx(X, 0, .4, .125, .165, .03), 'gold'); both(bx(X, 0, .4, .035, .165, .155, top=.9), 'gold'); both(bx(X, 0, .11, .025, .09, .19), 'steel'); det(bx(X, 0, .41, .02, .15, .018), 'iron')
def tram(at, a):
    [det(tile(at(u, .128), a, .075, .062, .003), 'dim') for u in (-.15, -.065, .065, .15)]; det(tile(at(.0, .10), a, .05, .13, .004), 'iron'); det(tile(at(-.011, .11), a, .020, .10, .006), 'blue2'); det(tile(at(.011, .11), a, .020, .10, .006), 'blue2'); det(tile(at(0, .045), a, .4, .012, .003), 'iron'); det(tile(at(0, .176), a, .38, .006, .004), 'white'); [det(tile(at(u, .072), a, .05, .008, .003), 'iron') for u in (-.12, .12)]
sides(X, .0825, tram); [(det(tile((X + s * .2, .12, 0), s * math.pi / 2, .135, .075, .004), 'dim'), det(tile((X + s * .2, .172, 0), s * math.pi / 2, .10, .018, .004), 'lit2'), [det(tile((X + s * .2, .055, z), s * math.pi / 2, .018, .014, .005), 'white') for z in (-.055, .055)]) for s in (-1, 1)]
X = -3.0; part('car') # white, so that the game can paint it
both(bx(X, 0, .26, .048, .125, .022), 'white'); g = spin([(-.095, -.056, 0), (.055, -.056, 0), (.055, .056, 0), (-.095, .056, 0), (-.07, -.047, .046), (.015, -.047, .046), (.015, .047, .046), (-.07, .047, .046)], X, 0, .07); both((g, BOXF), 'white'); wheels(X, (-.082, .082), .055, .028, .018)
sides(X, .056, lambda at, a: [det(tile(at(u, .092), a, w, .028, .001, .0), 'dim') for u, w in ((-.045, .05), (.012, .036))]); det((spin([(.055, -.050, .004), (.055, .050, .004), (.018, .043, .043), (.018, -.043, .043)], X + .004, 0, .072), [(0, 1, 2, 3)]), 'dim'); [(det(tile((X + .13, .05, z), math.pi / 2, .026, .014, .004), 'lit2'), det(tile((X - .13, .05, z), -math.pi / 2, .026, .012, .004), 'scarlet')) for z in (-.045, .045)]; det(tile((X + .13, .035, 0), math.pi / 2, .06, .012, .003), 'iron')
X = -2.0; part('bus'); both(bx(X, 0, .42, .225, .145, .025, top=.985), 'gold'); wheels(X, (-.13, .13), .064, .034, .02)
def bus(at, a): [det(tile(at(u, y), a, .056, .05, .003), 'dim' if (i + j) % 3 else 'lit2') for j, y in enumerate((.112, .205)) for i, u in enumerate((-.165, -.1, -.035, .03, .095, .16))]; det(tile(at(0, .158), a, .41, .018, .004), 'iron'); det(tile(at(-.02, .158), a, .16, .012, .006), 'white'); det(tile(at(0, .062), a, .41, .014, .003), 'iron')
sides(X, .0725, bus); [(det(tile((X + s * .209, .205, 0), s * math.pi / 2, .12, .055, .004), 'dim'), det(tile((X + s * .21, .107, 0), s * math.pi / 2, .12, .065, .004), 'dim'), det(tile((X + s * .21, .16, 0), s * math.pi / 2, .10, .022, .006), 'lit'), [det(tile((X + s * .21, .05, z), s * math.pi / 2, .02, .014, .004), 'white') for z in (-.05, .05)]) for s in (-1, 1)]; det(bx(X, 0, .38, .004, .11, .249), 'white')
X = -1.0; part('police'); both(bx(X - .025, 0, .27, .15, .145, .03, top=.97), 'white'); both(bx(X + .135, 0, .055, .07, .14, .03, top=.92), 'white'); wheels(X, (-.095, .1), .064, .032, .02); both(bx(X + .03, 0, .03, .018, .11, .178), 'steel')
sides(X - .025, .0725, lambda at, a: ([det(tile(at(-.115 + k * .0385, .062 + r * .026), a, .0385, .026, .003), 'c7' if (k + r) % 2 else 'jade' if False else 'gold') for k in range(7) for r in (0, 1)], det(tile(at(.09, .135), a, .06, .046, .003), 'dim'), det(tile(at(-.05, .135), a, .1, .04, .003), 'dim')))
det(tile((X + .11, .135, 0), math.pi / 2, .125, .055, .003), 'dim'); [det(tile((X + .162, .06, z), math.pi / 2, .026, .018, .004), 'lit2') for z in (-.045, .045)]
X = 0.0; part('train'); both(bx(X, 0, .46, .135, .165, .03), 'co'); both(bx(X, 0, .46, .028, .165, .165, top=.86), 'steel'); det(bx(X, 0, .40, .03, .12, .012), 'iron')
sides(X, .0825, lambda at, a: ([det(tile(at(u, .125), a, .045, .045, .003), 'lit2') for u in (-.13, -.07, .0, .07, .13)], [det(tile(at(u, .105), a, .034, .11, .004), 'c4') for u in (-.185, .185)], det(tile(at(0, .06), a, .46, .016, .003), 'white'))); [det(tile((X + s * .23, .125, 0), s * math.pi / 2, .11, .05, .003), 'dim') for s in (-1, 1)]
X = 1.0; part('barge'); hull = lambda x, L, W, H, m, tip=.10, y=0: both((lambda P: (spin(P, x, 0, y), [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)] + [(6, 7, 8, 9, 10, 11)]))([(a * k, b * k, h) for h, k in ((0, .9), (H, 1)) for a, b in ((-L / 2, -W / 2), (L / 2 - tip, -W / 2), (L / 2, 0), (L / 2 - tip, W / 2), (-L / 2, W / 2), (-L / 2 - .015, 0))]), m)
hull(X, .54, .13, .062, 'c3'); both(bx(X - .035, 0, .35, .058, .098, .06, top=.95), 'scarlet'); det(bx(X - .035, 0, .37, .008, .11, .117), 'white'); sides(X - .035, .048, lambda at, a: ([det(tile(at(u, .092), a, .034, .026, .004), 'lit2') for u in (-.13, -.075, .075, .13)], det(tile(at(0, .092), a, .075, .036, .004), 'gold'), det(tile(at(0, .092), a, .062, .024, .006), 'c3'))); both(rd(X + .08, 0, .012, .05, .117, n=6), 'iron'); [both(rd(X - .15 + .07 * k, .02 * (-1) ** k, .014, .02, .12, .018, 6), 'leaf') for k in range(3)]
X = 2.0; part('ferry'); hull(X, .48, .18, .075, 'white', .13); det(bx(X - .02, 0, .43, .014, .184, .03), 'scarlet'); both(bx(X - .035, 0, .3, .065, .135, .07, top=.96), 'white'); both(bx(X - .04, 0, .33, .012, .15, .135), 'white'); sides(X - .035, .0675, lambda at, a: [det(tile(at(u, .103), a, .034, .034, .003), 'blue') for u in (-.12, -.075, -.03, .015, .06, .105)]); det(tile((X + .112, .103, 0), math.pi / 2, .11, .036, .004), 'dim'); [det(bx(X - .15 + .05 * k, 0, .022, .006, .11, .147), 'c7') for k in range(5)]; both(rd(X + .06, 0, .02, .05, .147, .016, 7), 'scarlet')

# ---- On the pub table. A third of its size, so that it takes no more of the picture than it needs ----
X = 3.6; part('pint'); prof = [(0, .127), (.02, .127), (.12, .136), (.26, .152), (.36, .172), (.42, .178), (.47, .172), (.54, .168)]; P = [(r, h) for h, r in prof]; both(bell(X, 0, P, 0, 22), 'ale'); both(bell(X, 0, [(.161, .488), (.168, .54)][:0] or [(.158, .541), (.150, .553), (.08, .558)], 0, 22), 'foam'); det(bell(X, 0, [(r + .002, h) for h, r in ((.46, .172), (.50, .170), (.543, .168))], 0, 40), 'foam'); det(bell(X, 0, [(.128, 0), (.1285, .022)], 0, 40), 'white'); [det(tile((X + .1465 * math.sin(a), .20, .1465 * math.cos(a)), a, w, .010, .004), 'gold') for a, w in ()]
for k in range(46): a, h = rnd.random() * 6.28, .03 + rnd.random() * .40; r = np.interp(h, [p[0] for p in prof], [p[1] for p in prof]); det(tile((X + r * math.sin(a), h, r * math.cos(a)), a, .006, .006, .003), 'foam')
X = 5.0; part('crisps') # an open bag, on its back
n = 13; P = []; F = []
for side in (1, -1):
    for i in range(n):
        for j in range(n): u, v = i / (n - 1) * 2 - 1, j / (n - 1) * 2 - 1; puff = max(0, (1 - abs(u) ** 3) * (1 - abs(v) ** 6)) ** .6; P.append((X + u * .19 * (1 - .06 * (1 - v * v)) , -v * .27, .075 + side * puff * (.07 + .012 * math.sin(u * 9 + v * 3 + side))))
    o = 0 if side > 0 else n * n; F += [((o + i * n + j, o + i * n + n + j, o + i * n + n + j + 1, o + i * n + j + 1)[::-1 if side > 0 else 1]) for i in range(n - 1) for j in range(n - 1)]
both((np.array(P, np.float32) * K, F), 'scarlet'); [det(bx(X, s * .262, .37, .012, .012, .07), 'steel') for s in (-1, 1)]
X = 6.8; part('brolly') # rolled up, lying along x
prof = [(.004, 0), (.012, .03), (.03, .12), (.055, .35), (.075, .62), (.05, .70)]; m_ = 16; P = [(X - .45 + h, r * (1 + (.22 if k % 2 else -.05)) * math.cos(k * 2 * math.pi / m_ + h * 2.2), .085 + r * (1 + (.22 if k % 2 else -.05)) * math.sin(k * 2 * math.pi / m_ + h * 2.2)) for r, h in prof for k in range(m_)]; F = [(i * m_ + k, i * m_ + (k + 1) % m_, i * m_ + m_ + (k + 1) % m_, i * m_ + m_ + k)[::-1] for i in range(len(prof) - 1) for k in range(m_)]; both((np.array(P, np.float32) * K, F), 'iron')
def pipe(pts, r, mat, n=7):
    P = []; pts = [np.array(p, float) for p in pts]
    for i, p in enumerate(pts): d = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]; d /= np.linalg.norm(d); a = np.cross(d, (0, .3, 1) if abs(d[2]) < .9 else (0, 1, 0)); a /= np.linalg.norm(a); b = np.cross(d, a); P += [p + r * (a * math.cos(t) + b * math.sin(t)) for t in np.arange(n) * 2 * math.pi / n]
    m = len(pts); both((np.array(P, np.float32) * K, [(i * n + k, i * n + (k + 1) % n, i * n + n + (k + 1) % n, i * n + n + k) for i in range(m - 1) for k in range(n)] + [tuple(range(n))[::-1], tuple(range((m - 1) * n, m * n))]), mat)
pipe([(X - .53, 0, .085), (X - .43, 0, .085)], .010, 'steel'); pipe([(X + .2, 0, .085), (X + .34, 0, .085)], .012, 'steel'); pipe([(X + .33, 0, .085), (X + .44, 0, .085), *[(X + .44 + .055 * math.sin(t), -.055 + .055 * math.cos(t), .085) for t in np.linspace(.4, math.pi, 6)], (X + .40, -.11, .085)], .020, 'bark'); det(bx(X + .06, 0, .028, .15, .15, .012), 'gold')
finish(1024, .10, angle=62)
