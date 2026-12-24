"""The Record: Val's own copy, still on the deck."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
P = Piece('record'); C = (-.10, 0); R = .385; Z = .30
def wood(p):
    x, y, z = p.T; g = noise(np.stack([x * .8, y * 9, z * 9], 1), 2.2, 3); fine_ = noise(np.stack([x * 3, y * 60, z * 60], 1), 1, 5); col = mix(flat(p, '#7a4522'), flat(p, '#b8763d'), .5 + g * .55 + fine_ * .2); top = step(.196, .200, z) * (np.abs(x) < .53) * (np.abs(y) < .42)
    brushed = noise(np.stack([x * 1.5, y * 120, z], 1), 1, 7); col = mix(col, flat(p, '#3a4146') * (1 + .10 * brushed[:, None]), top); return col, .42 - .08 * top, .0012 * fine_ * (1 - top) - .004 * top
P.soft(lambda p: slab(p, (0, 0, .125), (.57, .455, .080), .025), (-.62, -.5, .03), (.62, .5, .23), wood, 'hips', 160, .006, .018)
for x in (-.44, .44):
    for y in (-.33, .33): P.soft(lambda p, x=x, y=y: can(p, (x, y, .026), .062, .052, .012), (x - .08, y - .08, -.01), (x + .08, y + .08, .07), lambda p: (flat(p, '#1d2124'), .7), 'hips', 50, .005, .014)
def plate(p): return np.minimum(can(p, (*C, .225), .40, .06, .008), can(p, (*C, Z - .035), .37, .03, .005))
P.soft(plate, (-.53, -.43, .18), (.33, .43, .30), lambda p: (mix(flat(p, '#aab1b4'), flat(p, '#2a2e31'), step(-.1, .1, np.sin(np.arctan2(p[:, 1], p[:, 0] - C[0]) * 90)) * (np.abs(p[:, 2] - .225) < .018)), .3), 'disc', 220, .006, .018)
def vinyl(p): return can(p, (*C, Z), R, .034, .010)
def groove(p):
    x, y = p[:, 0] - C[0], p[:, 1]; r = np.hypot(x, y); a = np.arctan2(y, x); up = p[:, 2] > Z + .008; lab = step(.148, .144, r); song = sum(step(.005, .002, np.abs(r - q)) for q in (.205, .262, .318)); cut_ = up * step(.160, .166, r) * step(.374, .368, r) * (1 - np.clip(song, 0, 1)); w = np.sin(r * 720 + .8 * np.sin(a * 3))
    col = flat(p, '#101113') * (1 + .7 * cut_ * (w * .5 + .5) + .5 * song)[:, None]; shine = np.maximum(0, np.cos(a * 2 - .6)) ** 10 * cut_; col = mix(col, flat(p, '#6d6f7a'), shine * .55); L_ = mix(flat(p, '#8d5fc0'), flat(p, '#f4e6c4'), ((np.abs(r - .128) < .004) | ((y < -.035) & (y > -.043) & (np.abs(x) < .09))).astype(float)); L_ = mix(L_, flat(p, '#e9dcc0'), step(.020, .016, r)); wear = step(.35, .7, noise(p, 25, 3)) * .25
    return mix(col, mix(L_, flat(p, '#d9c8e8'), wear), lab * up), .26 + .35 * lab, .0016 * w * cut_ - .002 * song * up + .002 * lab
P.soft(vinyl, (-.52, -.42, .27), (.32, .42, .33), groove, 'disc', 420, .0042, .015)
for text, y, size in (('DODGY', .065, .062), ('SIDE A', -.075, .034)): t = words(text, (C[0], y, Z + .020), size, stuff('w'), rx=0, deep=.0015); only(t); bpy.ops.object.transform_apply(); P.hard(t, None, '#fff4d8', .6, 'disc')
P.soft(lambda p: np.minimum(can(p, (*C, Z + .03), .012, .06, .005), egg(p, (*C, Z + .058), (.014, .014, .010))), (-.13, -.03, .29), (-.07, .03, .38), lambda p: (flat(p, '#d5dadc'), .2), 'disc', 40, .003, .008)
AX, AY = .43, .29
P.soft(lambda p: np.minimum(can(p, (AX, AY, .24), .078, .08, .012), can(p, (AX, AY, .31), .040, .09, .010)), (AX - .1, AY - .1, .19), (AX + .1, AY + .1, .37), lambda p: (mix(flat(p, '#2a2f32'), flat(p, '#c5cacc'), step(.275, .28, p[:, 2])), .28), 'hips', 170, .005, .013)
def tone(p):
    d = rope(p, curve([(AX + .02, AY + .10, .352), (AX, AY, .352), (AX - .03, .10, .352), (.30, -.06, .350), (.195, -.165, .344)], 6), [.0125] * 40); d = np.minimum(d, can(p, (AX + .025, AY + .115, .352), .036, .07, .01, 1)); h = turn(p, (.165, -.19, .338), rz=.75); return np.minimum(d, slab(h, (0, 0, 0), (.055, .027, .016), .008))
P.soft(tone, (.08, -.27, .30), (.52, .46, .40), lambda p: (mix(flat(p, '#d3d8da'), flat(p, '#f2b61b'), step(-.125, -.135, p[:, 1])), .2), 'arm', 420, .0042, .011)
P.soft(lambda p: np.minimum(can(p, (.44, -.32, .215), .045, .05, .008), slab(p, (.44, -.16, .208), (.020, .055, .014), .006)), (.36, -.4, .18), (.52, -.08, .26), lambda p: (mix(flat(p, '#e2b13a'), flat(p, '#23282b'), step(.004, .002, np.abs(p[:, 0] - .44)) * step(.23, .235, p[:, 2])), .3), 'hips', 110, .004, .012)
P.done({'hips': ((0, 0, .03), (.3, 0, .03), None), 'disc': ((*C, .2), (*C, .4), 'hips'), 'arm': ((AX, AY, .33), (.3, 0, .33), 'hips')}, reach=.014, view=(25, 32))
