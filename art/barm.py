"""The Chip barm: buttered, overfilled, and it has opinions about what a barm is called."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
P = Piece('barm'); rnd = np.random.default_rng(6)
def under(p): d = egg(p, (0, 0, .20), (.535, .515, .185)); d = np.maximum(d, p[:, 2] - .255 - .010 * noise(p, 9, 2)); return join(d, can(p, (0, 0, .055), .40, .08, .03), .08)
def over(p): d = egg(p, (0, 0, .49), (.545, .525, .335)); d = join(d, egg(p, (-.04, .02, .60), (.38, .36, .24)), .1); return np.maximum(d, .485 - p[:, 2] - .012 * noise(p, 8, 5))
def crust(top):
    def f(p):
        z = p[:, 2]; n = noise(p, 7, 3); pore = noise(p, 55, 7) * .5 + noise(p, 110, 8) * .5; cutz = step(.494, .482, z) if top else step(.246, .258, z); side = step(.34, .66, z) if top else step(.03, .16, z)
        col = mix(flat(p, '#f0cf94'), flat(p, '#c9822f'), side * (.75 + .3 * n) if top else (1 - side) * .8 + .15 * n + .1); fl = step(.70, .84, z + .06 * n + .03 * noise(p, 30, 9)) * .75 if top else 0 * z; col = mix(col, flat(p, '#fdf6e4'), fl); crumb = mix(flat(p, '#fff3d6'), flat(p, '#e8cd97'), step(.0, .8, pore) * .7); col = mix(col, crumb, cutz)
        return col * (1 + .05 * pore[:, None]), .62 + .25 * np.maximum(fl, cutz), .0022 * pore + .005 * n - cutz * .008 * step(.1, .8, pore)
    return f
P.soft(under, (-.58, -.56, .0), (.58, .56, .30), crust(0), 'hips', 620, .0065, .018); P.soft(over, (-.60, -.58, .42), (.60, .58, .88), crust(1), 'lid', 1000, .0065, .018)
def butter(p):
    a = np.arctan2(p[:, 1], p[:, 0]); r = np.hypot(p[:, 0], p[:, 1]); d = can(p, (0, 0, .268), .505, .034, .014); 
    for t, l in ((-.5, .10), (.25, .07), (-1.5, .12), (1.3, .08), (2.6, .09)): x, y = math.cos(t), math.sin(t); d = join(d, bone(p, (x * .495, y * .48, .265), (x * .535, y * .515, .262 - l), .024, .030), .03)
    return d
P.soft(butter, (-.60, -.58, .12), (.60, .58, .31), lambda p: (mix(flat(p, '#ffd94f'), flat(p, '#ffe98c'), noise(p, 10, 1) * .5 + .4), .12), 'hips', 520, .006, .015)
C = []
for k in range(26):
    ring_ = k % 3; a = k * 2.399 + rnd.uniform(-.2, .2); r = (.40, .30, .43)[ring_] + rnd.uniform(-.03, .04) if k < 22 else .1; C.append(((r * math.cos(a), r * math.sin(a), .315 + ring_ * .055 + rnd.uniform(-.01, .01)), rnd.uniform(.15, .20), rnd.uniform(.036, .044), rnd.uniform(-.16, .16), a + rnd.uniform(-.45, .45), rnd.uniform(-.4, .4)))
def one(p, c, grow=0): at, l, w, up, yaw, roll = c; q = turn(p, at, roll, up, yaw); q = q - np.stack([0 * q[:, 0], .10 * w * np.sin(q[:, 0] * 9 + yaw), .5 * w * (q[:, 0] / l) ** 2 * math.sin(yaw * 3)], 1); return slab(q, (0, 0, 0), (l + grow, w + grow, w + grow), .012)
chips = lambda p: np.min([one(p, c) for c in C], 0)
def fried(p):
    d = np.array([one(p, c) for c in C]); i = d.argmin(0); tone_ = rnd.uniform(0, 1, len(C))[i]; e = np.zeros(len(p), np.float32); n = noise(p, 26, 4)
    for k, c in enumerate(C):
        on = i == k
        if on.any(): at, l, w, up, yaw, roll = c; q = np.abs(turn(p[on], at, roll, up, yaw)); e[on] = np.maximum(step(l - .035, l, q[:, 0]), step(w * .8, w, q[:, 1]) * step(w * .8, w, q[:, 2]))
    return mix(mix(flat(p, '#f7cf55'), flat(p, '#e9ab31'), tone_), flat(p, '#a85f16'), e * .65 + .25 * step(.25, .8, n)), .42, .003 * n + .0015 * noise(p, 90, 2)
P.soft(chips, (-.68, -.68, .24), (.68, .68, .52), fried, 'chips', 1700, .006, .016)
P.done({'hips': ((0, 0, .02), (.2, 0, .02), None), 'chips': ((0, 0, .3), (.2, 0, .3), 'hips'), 'lid': ((-.42, 0, .46), (.3, 0, .5), 'hips')}, reach=.024, view=(35, 18))
