"""The Tram: one of the old ones, a little dented, and late."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
P = Piece('tram'); L, W = .66, .235
def shell(p): d = slab(p, (0, 0, .385), (L, W, .245), .075); return join(d, slab(p, (0, 0, .60), (L - .05, W - .05, .05), .045), .03)
def dress(p):
    x, y, z = p.T; side = step(W - .03, W - .02, np.abs(y)); end = step(L - .035, L - .02, np.abs(x)) * (1 - side); roof = step(.575, .59, z)
    col = mix(flat(p, '#f3efe2'), flat(p, '#14807f'), step(.345, .341, z)); col = mix(col, flat(p, '#e9b52c'), step(.008, .005, np.abs(z - .352))); col = mix(col, flat(p, '#0e5b5c'), step(.185, .180, z)); col = mix(col, flat(p, '#c3c6c2'), roof)
    u = np.mod(x + .0775, .155) - .0775; door = np.abs(np.abs(x) - .31) < .072; r = lambda a, b, w, h: np.maximum(np.maximum(np.abs(a) - w, np.abs(b) - h), np.hypot(np.maximum(np.abs(a) - w + .018, 0), np.maximum(np.abs(b) - h + .018, 0)) - .018)
    win = np.where(door, r(np.abs(np.abs(x) - .31) - .034, z - .385, .029, .150), r(u, z - .455, .062, .072)); win = np.where(np.abs(x) < .60, win, 1); front = r(np.abs(y) - .083, z - .455, .074, .072); g = np.where(side > .5, win, np.where(end > .5, front, 1)); pane = step(.002, -.003, g); rim = step(.012, .008, g) * (1 - pane)
    col = mix(col, flat(p, '#2a3336'), rim); inside = mix(flat(p, '#223038'), flat(p, '#f6cf7c'), step(.47, .40, z) * step(-.2, .5, noise(p, 9, 4)) * .8 + .12); col = mix(col, inside, pane * (1 - roof)); dj = side * step(.004, .002, np.abs(np.abs(np.abs(x) - .31) - .076)) * step(.55, .54, z); col = mix(col, flat(p, '#1c2326'), dj)
    ribs = roof * step(.006, .002, np.abs(np.mod(x, .11) - .055)); dirt = step(.30, .14, z) * (.35 + .4 * noise(p, 22, 6)); col = mix(col, flat(p, '#4d4335'), np.clip(dirt, 0, .5) * (1 - pane)); return col, .30 + .35 * dirt.clip(0, 1) - .18 * pane + .3 * roof, -.010 * pane * (1 - roof) + .004 * ribs + .004 * rim + .0025 * noise(p, 7, 2) - .004 * dj
P.soft(shell, (-.72, -.29, .10), (.72, .29, .70), dress, 'body', 900, .0055, .016)
P.soft(lambda p: np.minimum(slab(p, (.30, 0, .675), (.17, .14, .045), .02), slab(p, (-.36, 0, .67), (.13, .15, .04), .02)), (-.55, -.2, .6), (.52, .2, .75), lambda p: (flat(p, '#8f9694') * (1 - .35 * step(.006, .002, np.abs(np.mod(p[:, 0], .035) - .017)) * (np.abs(p[:, 1]) < .11))[:, None], .6), 'body', 180, .005, .013)
for n, x in (('F', .38), ('B', -.38)):
    def truck(p, x=x):
        d = slab(p, (x, 0, .115), (.185, .19, .035), .015)
        for a in (-.105, .105):
            for s in (-1, 1): d = np.minimum(d, np.minimum(can(p, (x + a, s * .165, .085), .085, .045, .008, 1), can(p, (x + a, s * .19, .085), .028, .03, .008, 1)))
        return d
    P.soft(truck, (x - .22, -.24, -.01), (x + .22, .24, .18), lambda p, x=x: (mix(flat(p, '#23282b'), flat(p, '#8d9395'), step(.016, .008, np.abs(np.hypot(np.abs(p[:, 0] - x) - .105, p[:, 2] - .085) - .075)) * (np.abs(p[:, 1]) > .183)), .5), 'truck' + n, 520, .005, .013)
for e in (-1, 1):
    P.soft(lambda p, e=e: np.minimum(egg(p, (e * .655, .145, .255), (.022, .038, .038)), egg(p, (e * .655, -.145, .255), (.022, .038, .038))), (e * .655 - .04, -.2, .2), (e * .655 + .04, .2, .31), lambda p, e=e: (flat(p, '#fff0b8' if e > 0 else '#c33a2b'), .12), 'body', 90, .004, .010)
    P.soft(lambda p, e=e: slab(p, (e * .665, 0, .165), (.035, .17, .025), .015), (e * .665 - .06, -.2, .12), (e * .665 + .06, .2, .21), lambda p: (flat(p, '#20272a'), .6), 'body', 60, .005, .012)
    P.soft(lambda p, e=e: slab(p, (e * .635, 0, .565), (.035, .125, .028), .012), (e * .635 - .06, -.16, .52), (e * .635 + .06, .16, .61), lambda p: (flat(p, '#15191b'), .3), 'body', 70, .005, .012)
    t = words('DELAYED', (e * .669, 0, .565), .048, stuff('w'), rz=e * math.pi / 2, deep=.002); only(t); bpy.ops.object.transform_apply(); P.hard(t, None, '#ffb22e', .4, 'body')
def arm(p): d = np.minimum(rope(p, [(-.02, .07, .66), (-.20, .05, .80), (.0, .03, .945)], [.011] * 3), rope(p, [(-.02, -.07, .66), (-.20, -.05, .80), (.0, -.03, .945)], [.011] * 3)); return np.minimum(d, rope(p, [(.02, -.21, .925), (0, -.15, .95), (0, .15, .95), (.02, .21, .925)], [.014] * 4))
P.soft(arm, (-.26, -.25, .63), (.06, .25, .99), lambda p: (flat(p, '#39424a'), .4), 'arm', 420, .004, .009)
P.done({'hips': ((0, 0, .1), (.3, 0, .1), None), 'body': ((0, 0, .18), (.3, 0, .18), 'hips'), 'truckF': ((.38, 0, .1), (.5, 0, .1), 'hips'), 'truckB': ((-.38, 0, .1), (-.26, 0, .1), 'hips'), 'arm': ((-.02, 0, .66), (-.2, 0, .8), 'body')}, reach=.022)
