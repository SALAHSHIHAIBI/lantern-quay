"""The Bee: a worker, furry in front and striped behind, on six legs."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
P = Piece('bee')
def tail(p): d = egg(p, (-.22, 0, .47), (.34, .235, .220), ry=-.16); return join(d, bone(p, (-.40, 0, .43), (-.62, 0, .37), .10, .015), .08)
def chest(p): return egg(p, (.17, 0, .56), (.205, .205, .195))
def face(p): d = egg(p, (.42, 0, .53), (.120, .155, .135)); return join(d, egg(p, (.50, 0, .46), (.055, .075, .060)), .04)
def body(p): return join(join(tail(p), chest(p), .05), face(p), .035)
def fur(p):
    x = p[:, 0] + .16 * (p[:, 2] - .47) * 1.0; t, c, f = tail(p), chest(p), face(p); back = step(-.01, .02, np.minimum(c, f) - t); q = p - V(.17, 0, .56); q = q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), .05); n = noise(q + p * .06, 34, 1) * .3 + noise(q + p * .05, 62, 2) * .7; n = np.where(back > .5, noise(p, 150, 2), n); wave = noise(p, 14, 3) * .012
    band = np.maximum(step(.026, .018, np.abs(np.mod(x + wave + .02, .128) - .064)) , step(-.47, -.50, x)); gold, black = flat(p, '#f0a81a'), flat(p, '#1c1713'); col = mix(gold, black, band * back); hair = mix(flat(p, '#d98f14'), flat(p, '#ffd36a'), .5 + n * .8); col = mix(hair, col, back)
    dark = step(.01, -.01, f - np.minimum(c, t)); col = mix(col, mix(mix(flat(p, '#c98512'), flat(p, '#ffcf62'), .5 + n * .7), black, np.maximum(step(.475, .455, p[:, 2]), step(.045, .02, np.abs(p[:, 1])) * step(.60, .52, p[:, 2]))), dark * step(.36, .39, p[:, 0])); return col * (1 + .16 * n[:, None]), .55 + .35 * (1 - back) - .1 * band * back, (1 - back) * (.012 + .014 * n) * (1 - dark) + back * (.004 * n - .010 * band + .006) + dark * (.004 + .007 * n)
P.soft(body, (-.72, -.32, .18), (.62, .32, .82), fur, lambda p: (lambda b: {'tail': b, 'head': (1 - b) * step(.33, .38, p[:, 0]), 'hips': (1 - b) * step(.38, .33, p[:, 0])})(step(.06, -.10, p[:, 0])), 2600, .0045, .014)
for s in (-1, 1):
    def eye(p, s=s): return egg(p, (.455, s * .115, .555), (.075, .052, .098), rz=-s * .25)
    P.soft(eye, (.36, s * .115 - .08, .43), (.56, s * .115 + .08, .68), lambda p: (mix(flat(p, '#0f0b0a'), flat(p, '#3a2115'), noise(p, 40, 5) * .5 + .4), .09), 'head', 160, .005, .012)
    def horn(p, s=s): return rope(p, [(.50, s * .045, .62), (.57, s * .075, .76), (.71, s * .125, .80)], [.017, .015, .023])
    P.soft(horn, (.46, s * .085 - .07, .58), (.75, s * .085 + .08, .85), lambda p: (flat(p, '#1d1815'), .4), 'horn' + ('L' if s > 0 else 'R'), 130, .004, .010)
    def legs(p, s=s):
        d = None
        for x, fx in ((.30, .44), (.17, .18), (.04, -.12)): q = rope(p, [(x, s * .12, .42), ((x + fx) / 2, s * .30, .36), (fx, s * .31, .13), (fx + .06, s * .34, .018)], [.030, .028, .022, .014]); d = q if d is None else np.minimum(d, q)
        return d
    P.soft(legs, (-.18, min(s * .06, s * .40), -.01), (.56, max(s * .06, s * .40), .47), lambda p: (mix(flat(p, '#1b1613'), flat(p, '#f0a81a'), step(.03, .012, np.abs(p[:, 2] - .25)) * .8), .5, noise(p, 120, 6) * .003), 'leg' + ('L' if s > 0 else 'R'), 620, .005, .010)
    def wing(p, s=s): # a big one in front and a small one behind, hooked together
        q = turn(p, (.12, s * .10, .735), rx=s * .35, rz=s * .42); u, v = s * q[:, 1], q[:, 0]; a = (np.hypot((u - .31) / .33, (v + .02) / .135) - 1) * .13; b = (np.hypot((u - .22) / .24, (v + .19) / .105) - 1) * .10; return np.maximum(join(a, b, .03), np.abs(q[:, 2]) - .010)
    def veins(p, s=s):
        q = turn(p, (.12, s * .10, .735), rx=s * .35, rz=s * .42); u, v = s * q[:, 1], q[:, 0]; line = np.zeros(len(p), np.float32)
        for k, (a, b) in enumerate(((.10, .02), (.04, -.03), (-.03, -.10), (-.10, -.20), (.0, -.27))): line = np.maximum(line, step(.0075, .003, np.abs(v - a * np.clip(u / .12, 0, 1) - (b - a) * np.clip(u / .5, 0, 1) - .02 * np.sin(u * 14 + k))))
        for x in (.20, .34, .46): line = np.maximum(line, step(.007, .003, np.abs(u - x - v * .5)))
        edge = step(-.014, -.004, wing(p, s)) * (np.abs(q[:, 2]) < .0085); return mix(mix(flat(p, '#dcecef'), flat(p, '#f6e3b4'), step(.25, .0, u) * .6), flat(p, '#6a5136'), np.maximum(line, edge) * .8), .22
    P.soft(wing, (-.42, min(s * .02, s * .74), .66), (.46, max(s * .02, s * .74), 1.02), veins, 'wing' + ('L' if s > 0 else 'R'), 260, .004, .007)
P.done({'hips': ((0, 0, .5), (.2, 0, .55), None), 'tail': ((.0, 0, .5), (-.5, 0, .42), 'hips'), 'head': ((.34, 0, .55), (.5, 0, .53), 'hips'), **{f'{k}{n}': v for n, s in (('L', 1), ('R', -1)) for k, v in (('horn', ((.50, s * .045, .62), (.6, s * .08, .77), 'head')), ('leg', ((.17, s * .12, .42), (.17, s * .3, .2), 'hips')), ('wing', ((.12, s * .10, .735), (0, s * .6, .9), 'hips')))}}, reach=.02)
