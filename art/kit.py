"""Tools for making the models of the Blender look. Run with: blender -b --factory-startup -P art/<model>.py -- <outfile.glb>

Soft shapes are described as distances and joined smoothly, which gives one closed skin. A detailed version of a model is
baked onto a light one, so that the game draws few triangles and still shows every feather. Blender looks up: z is up, x is ahead.
"""
import math, os, sys
import bmesh, bpy, numpy as np, openvdb
from mathutils import Matrix, Vector

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'out.glb'
V = lambda *a: np.array(a, dtype=np.float32)

def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = 48; s.view_settings.view_transform = 'Standard'
    s.world = bpy.data.worlds.new('w'); return s

def lin(h):
    """'#rrggbb' as the linear colour Blender works with."""
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], dtype=np.float32); return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)

# ---- Soft shapes: each takes points (n, 3) and gives how far they are from the surface, below 0 inside ----
def turn(p, at, rx=0, ry=0, rz=0):
    m = np.array((Matrix.Rotation(rz, 3, 'Z') @ Matrix.Rotation(ry, 3, 'Y') @ Matrix.Rotation(rx, 3, 'X')), dtype=np.float32); return (p - V(*at)) @ m
def egg(p, at, r, rx=0, ry=0, rz=0):
    q = turn(p, at, rx, ry, rz); r = V(*r); a = np.linalg.norm(q / r, axis=1); b = np.linalg.norm(q / (r * r), axis=1); return a * (a - 1) / np.maximum(b, 1e-6)
def bone(p, a, b, ra, rb):
    """A round stick that may get thinner."""
    a, b = V(*a), V(*b); d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(p - a - t[:, None] * d, axis=1) - (ra + (rb - ra) * t)
def rope(p, pts, rs):
    d = bone(p, pts[0], pts[1], rs[0], rs[1])
    for i in range(1, len(pts) - 1): d = np.minimum(d, bone(p, pts[i], pts[i + 1], rs[i], rs[i + 1]))
    return d
def curve(pts, n=14):
    """Points along a smooth line through `pts` (any number of columns)."""
    P = np.array(pts, dtype=np.float32); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for i in range(1, len(P) - 2):
        for t in np.linspace(0, 1, n, endpoint=i == len(P) - 3): a, b, c, d = P[i - 1:i + 3]; out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)
def join(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def carve(a, b, k): return -join(-a, b, k)

def skin(name, f, lo, hi, step):
    """The surface of `f` as a mesh of even little squares."""
    n = [int(math.ceil((hi[i] - lo[i]) / step)) for i in range(3)]; ax = [lo[i] + step * np.arange(n[i], dtype=np.float32) for i in range(3)]
    a = np.empty(n, dtype=np.float32); yz = np.stack(np.meshgrid(ax[1], ax[2], indexing='ij'), -1).reshape(-1, 2); far = 4 * step
    for s in range(0, n[0], 8):
        xs = ax[0][s:s + 8]; p = np.concatenate([np.repeat(xs, len(yz))[:, None], np.tile(yz, (len(xs), 1))], 1); a[s:s + 8] = np.clip(f(p), -far, far).reshape(len(xs), n[1], n[2])
    g = openvdb.FloatGrid(far); g.copyFromArray(a); g.transform = openvdb.createLinearTransform(step); g.gridClass = openvdb.GridClass.LEVEL_SET
    pts, quads = g.convertToQuads(); return mesh(name, pts + np.array(lo), quads[:, ::-1])
def mesh(name, pts, faces):
    m = bpy.data.meshes.new(name); m.from_pydata(np.asarray(pts).tolist(), [], np.asarray(faces).tolist() if isinstance(faces, np.ndarray) else faces); m.validate(); m.update(); o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o)
    m.polygons.foreach_set('use_smooth', [True] * len(m.polygons)); return o
def spots(o): a = np.empty(len(o.data.vertices) * 3, dtype=np.float32); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def outward(o): a = np.empty(len(o.data.vertices) * 3, dtype=np.float32); o.data.vertices.foreach_get('normal', a); return a.reshape(-1, 3)
def lift(o, d): p = spots(o) + outward(o) * np.asarray(d)[:, None]; o.data.vertices.foreach_set('co', p.astype(np.float32).ravel()); o.data.update()
def paint(o, rgb, rough=0.6):
    """Colour (one, or one for each corner) and roughness, kept with the mesh for baking."""
    n = len(o.data.vertices); c = np.ones((n, 4), dtype=np.float32); c[:, :3] = lin(rgb) if isinstance(rgb, str) else rgb; a = o.data.attributes.new('tone', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', c.ravel())
    r = o.data.attributes.new('dull', 'FLOAT', 'POINT'); r.data.foreach_set('value', np.broadcast_to(np.float32(rough), n).copy()); return o
def mix(a, b, t): t = np.clip(t, 0, 1)[:, None]; return a * (1 - t) + b * t
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def noise(p, f, seed=0):
    """Smooth random numbers from -1 to 1 for points in space."""
    q = p * f + seed * 17.3; i = np.floor(q).astype(np.int64); u = q - i; u = u * u * (3 - 2 * u); out = 0
    for k in range(8):
        d = np.array([k & 1, k >> 1 & 1, k >> 2 & 1]); j = i + d; h = (j[:, 0] * 374761393 + j[:, 1] * 668265263 + j[:, 2] * 2147483647 + seed * 9176) & 0xffffffff; h = ((h ^ h >> 13) * 1274126177) & 0xffffffff; w = np.prod(np.where(d, u, 1 - u), axis=1); out = out + w * ((h & 0xffff) / 32767.5 - 1)
    return out.astype(np.float32)

def only(*os_):
    bpy.ops.object.select_all(action='DESELECT')
    for o in os_: o.select_set(True)
    bpy.context.view_layer.objects.active = os_[-1]
def fuse(name, parts): only(*parts); bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = name; return o
def thin(o, faces):
    m = o.modifiers.new('d', 'DECIMATE'); n = sum(len(p.vertices) - 2 for p in o.data.polygons); m.ratio = min(1, faces / n); only(o); bpy.ops.object.modifier_apply(modifier='d')
def unwrap(o, gap=0.006, angle=66):
    only(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=gap); bpy.ops.object.mode_set(mode='OBJECT')

def study():
    """What the detailed version is made of while it is being baked."""
    m = bpy.data.materials.get('study')
    if m: return m
    m = bpy.data.materials.new('study'); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'tone'; r = t.nodes.new('ShaderNodeAttribute'); r.attribute_name = 'dull'
    t.links.new(a.outputs['Color'], b.inputs['Base Color']); t.links.new(r.outputs['Fac'], b.inputs['Roughness']); return m
TEXTURES = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.work', 'art', 'ph')
def stuff(name, tone='#ffffff', dull=.7, photo=None, scale=1.0, bump=1.0, glow=None, metal=0, mottle=0, gain=1):
    """What something is made of. `photo` is a Poly Haven texture, laid on from all sides and tinted; `scale` is how much of the model one tile covers."""
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; c = (*map(float, lin(tone)), 1); b.inputs['Base Color'].default_value = c; b.inputs['Roughness'].default_value = dull; b.inputs['Metallic'].default_value = 0
    geo = t.nodes.new('ShaderNodeNewGeometry'); uv = t.nodes.new('ShaderNodeUVMap'); uv.uv_map = 'wrap'
    if photo:
        k = t.nodes.new('ShaderNodeVectorMath'); k.operation = 'SCALE'; k.inputs['Scale'].default_value = 1 / scale; t.links.new(uv.outputs[0], k.inputs[0])
        def pic(kind):
            n = t.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(os.path.join(TEXTURES, f'{photo}-{kind}.jpg'), check_existing=True); t.links.new(k.outputs[0], n.inputs[0])
            if kind != 'diff': n.image.colorspace_settings.name = 'Non-Color'
            return n
        d = pic('diff'); x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; t.links.new(d.outputs[0], x.inputs[6]); x.inputs[7].default_value = (*[v * gain for v in c[:3]], 1); t.links.new(x.outputs[2], b.inputs['Base Color']); t.links.new(pic('rough').outputs[0], b.inputs['Roughness'])
        h = t.nodes.new('ShaderNodeBump'); h.inputs['Strength'].default_value = bump; h.inputs['Distance'].default_value = .03 * scale; g = t.nodes.new('ShaderNodeRGBToBW'); t.links.new(d.outputs[0], g.inputs[0]); t.links.new(g.outputs[0], h.inputs['Height']); t.links.new(h.outputs[0], b.inputs['Normal'])
    elif mottle:
        n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 5; n.inputs['Detail'].default_value = 6; t.links.new(geo.outputs['Position'], n.inputs['Vector']); x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; t.links.new(n.outputs[0], x.inputs[0]); x.inputs[6].default_value = (*[v * (1 - mottle) for v in c[:3]], 1); x.inputs[7].default_value = (*[min(1, v * (1 + mottle)) for v in c[:3]], 1); t.links.new(x.outputs[2], b.inputs['Base Color'])
    if glow: b.inputs['Emission Color'].default_value = (*map(float, lin(glow)), 1); b.inputs['Emission Strength'].default_value = 1
    return m
def solid(name, pts, faces, mat=None, round_=0, seg=2):
    """A hard-edged shape, with its edges rounded a little when it is part of a detailed version."""
    o = mesh(name, pts, faces); o.data.polygons.foreach_set('use_smooth', [False] * len(o.data.polygons))
    if mat: o.data.materials.append(mat)
    if round_: b = o.modifiers.new('b', 'BEVEL'); b.width = round_; b.segments = seg; b.limit_method = 'ANGLE'; b.harden_normals = False
    return o
def block(name, x, y, z, w, d, h, mat=None, round_=0, top=1.0, skip=''):
    """A box on z, centred on x and y. `top` narrows it upwards, `skip` leaves out faces that nobody sees ('b'ottom, 't'op, 'r'ight, 'l'eft)."""
    P = [(x + sx * w / 2 * k, y + sy * d / 2 * k, z + e * h) for e, k in ((0, 1), (1, top)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; F = [(0, 1, 5, 4), (2, 3, 7, 6)] + ([] if 'r' in skip else [(1, 2, 6, 5)]) + ([] if 'l' in skip else [(3, 0, 4, 7)]) + ([] if 'b' in skip else [(3, 2, 1, 0)]) + ([] if 't' in skip else [(4, 5, 6, 7)]); return solid(name, P, F, mat, round_)
def tray(name, w, d, z, h, rim, sink, floor=True):
    """A box with a sunken top. `rim` is how wide its edge is."""
    P = [(sx * a / 2, sy * b / 2, e) for a, b, e in ((w, d, z), (w, d, z + h), (w - 2 * rim, d - 2 * rim, z + h), (w - 2 * rim, d - 2 * rim, z + h - sink)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return solid(name, P, [(i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + (j + 1) % 4, i * 4 + 4 + j) for i in range(3 if sink else 2) for j in range(4)] + ([(12, 13, 14, 15)] if floor else []))
def pole(name, x, y, z, r, h, mat=None, r2=None, n=8, round_=0, skip='', smooth=False, off=.5):
    """A round or many-sided stick."""
    r2 = r if r2 is None else r2; a = [(k + off) * 2 * math.pi / n for k in range(n)]; P = [(x + q * math.cos(t), y + q * math.sin(t), z + e * h) for e, q in ((0, r), (1, r2)) for t in a]; F = [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)] + ([] if 'b' in skip else [tuple(range(n))[::-1]]) + ([] if 't' in skip else [tuple(range(n, 2 * n))]); o = solid(name, P, F, mat, round_)
    if smooth: o.data.polygons.foreach_set('use_smooth', [len(p.vertices) == 4 for p in o.data.polygons])
    return o
def cut(o, holes):
    """Takes the shapes in `holes` out of `o`."""
    h = fuse('holes', holes) if len(holes) > 1 else holes[0]; m = o.modifiers.new('cut', 'BOOLEAN'); m.object = h; m.solver = 'EXACT'; only(o); bpy.ops.object.modifier_move_to_index(modifier='cut', index=0); bpy.ops.object.modifier_apply(modifier='cut'); bpy.data.objects.remove(h); return o
def words(text, at, size, mat, rx=math.pi / 2, rz=0, deep=.01, font=None):
    c = bpy.data.curves.new('words', 'FONT'); c.body = text; c.size = size; c.align_x = c.align_y = 'CENTER'; c.extrude = deep; o = bpy.data.objects.new('words', c); bpy.context.scene.collection.objects.link(o); o.location = at; o.rotation_euler = (rx, 0, rz); only(o); bpy.ops.object.convert(target='MESH'); o = bpy.context.object; o.data.materials.clear(); o.data.materials.append(mat); return o
def wrap(o):
    """Lays photos on from the side each face looks at, in the model's own size."""
    m = o.data; u = m.uv_layers.get('wrap') or m.uv_layers.new(name='wrap'); w = np.array(o.matrix_world); co = spots(o) @ w[:3, :3].T + w[:3, 3]; k = len(m.loops); vi = np.empty(k, np.int32); m.loops.foreach_get('vertex_index', vi); out = np.empty((k, 2), np.float32)
    for f in m.polygons: n = np.abs(w[:3, :3] @ np.array(f.normal)); a = int(n.argmax()); i = slice(f.loop_start, f.loop_start + f.loop_total); p = co[vi[i]]; out[i] = p[:, [1, 2]] if a == 0 else p[:, [0, 2]] if a == 1 else p[:, [0, 1]]
    u.data.foreach_set('uv', out.ravel())
def tag(o, k): a = o.data.attributes.new('part', 'INT', 'FACE'); a.data.foreach_set('value', [k] * len(o.data.polygons)); return o
def split(o, names):
    """Takes a joined model apart again, by the numbers `tag` gave its faces. All parts keep the same picture."""
    out = []
    for k, n in enumerate(names):
        c = o.copy(); c.data = o.data.copy(); c.name = c.data.name = n; bpy.context.scene.collection.objects.link(c); b = bmesh.new(); b.from_mesh(c.data); l = b.faces.layers.int['part']; bmesh.ops.delete(b, geom=[f for f in b.faces if f[l] != k], context='FACES'); b.to_mesh(c.data); b.free(); out.append(c)
    return out

def bake(high, low, size=1024, reach=0.03, shade=0.75, own=False, glow=False, keep=None):
    """Colour with soft shade in it, bumps and roughness of `high` as pictures on `low`."""
    s = bpy.context.scene
    for h in high:
        if not own: h.data.materials.clear(); h.data.materials.append(study())
    m = bpy.data.materials.new(low.name); m.use_nodes = True; t = m.node_tree; low.data.materials.clear(); low.data.materials.append(m); px = {}
    b = s.render.bake; b.use_selected_to_active = True; b.cage_extrusion = reach; b.max_ray_distance = reach * 2.4; b.margin = 8; b.use_pass_direct = b.use_pass_indirect = False; b.use_pass_color = True
    for kind, how in (('tone', 'DIFFUSE'), ('bump', 'NORMAL'), ('dull', 'ROUGHNESS'), ('ao', 'AO'), *([('glow', 'EMIT')] if glow else [])):
        im = bpy.data.images.new(f'{low.name}-{kind}', size, size, float_buffer=False); im.colorspace_settings.name = 'sRGB' if kind in ('tone', 'glow') else 'Non-Color'; n = t.nodes.new('ShaderNodeTexImage'); n.image = im; t.nodes.active = n; n.name = kind
        s.cycles.samples = 64 if kind == 'ao' else 4; only(*high, low); bpy.ops.object.bake(type=how); a = np.empty(size * size * 4, dtype=np.float32); im.pixels.foreach_get(a); px[kind] = a.reshape(-1, 4)
    if os.environ.get('SHOW'):
        for kind in px: i = bpy.data.images[f'{low.name}-{kind}']; i.filepath_raw = os.path.abspath(os.environ['SHOW'] + f'-{kind}.png'); i.file_format = 'PNG'; i.save()
    dark = 1 - shade * (1 - np.clip(px['ao'][:, :1] * 1.12, 0, 1)); c = px['tone']; c[:, :3] = c[:, :3] * dark ** (1 / 2.2); im = t.nodes['tone'].image; im.pixels.foreach_set(np.clip(c, 0, 1).ravel()); im.update()
    p = t.nodes['Principled BSDF']; t.links.new(t.nodes['tone'].outputs[0], p.inputs['Base Color']); nm = t.nodes.new('ShaderNodeNormalMap'); t.links.new(t.nodes['bump'].outputs[0], nm.inputs['Color']); t.links.new(nm.outputs[0], p.inputs['Normal']); sep = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(t.nodes['dull'].outputs[0], sep.inputs[0]); t.links.new(sep.outputs['Green'], p.inputs['Roughness']); t.nodes.remove(t.nodes['ao'])
    if glow: t.links.new(t.nodes['glow'].outputs[0], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = 1
    for kind, n in (keep or {}).items(): t.nodes[kind].image.scale(n, n) # small pictures where nobody will look closely
    for i in bpy.data.images:
        if i.has_data and i.users: i.pack()
    return low

def look(path, objs, angle=35, high=12, size=900, samples=24, near=1.0):
    """A quick picture to judge a model by."""
    s = bpy.context.scene; hidden = {o: o.hide_render for o in s.objects}
    for o in s.objects: o.hide_render = o not in objs and o.type not in ('LIGHT', 'CAMERA')
    P = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]; lo = Vector([min(p[i] for p in P) for i in range(3)]); hi = Vector([max(p[i] for p in P) for i in range(3)]); mid = (lo + hi) / 2; r = (hi - lo).length / 2
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.lens = 70; d = r * 4.2 / near; a, e = math.radians(angle), math.radians(high); cam.location = mid + Vector((math.cos(a) * math.cos(e), -math.sin(a) * math.cos(e), math.sin(e))) * d; cam.rotation_euler = (mid - cam.location).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(cam); s.camera = cam
    made = [cam]
    for at, power, w, c in (((2, -2.5, 3.5), 260, 1.6, (1, .93, .82)), ((-3, -1, 2), 60, 3, (.8, .9, 1)), ((-1, 3, 2.5), 200, 1.5, (.85, .93, 1))):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = power * r * r; l.size = w * r; l.color = c; o = bpy.data.objects.new('l', l); o.location = mid + Vector(at) * r * 1.4; o.rotation_euler = (mid - o.location).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(o); made.append(o)
    s.world.use_nodes = True; s.world.node_tree.nodes['Background'].inputs[0].default_value = (.42, .45, .5, 1); s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.55
    s.cycles.samples = samples; s.cycles.use_denoising = True; s.render.resolution_x = s.render.resolution_y = size; s.render.filepath = os.path.abspath(path); bpy.ops.render.render(write_still=True)
    for o in made: bpy.data.objects.remove(o)
    for o, h in hidden.items(): o.hide_render = h

def rig(name, bones):
    """Bones as {name: (from, to, parent)}."""
    a = bpy.data.armatures.new(name); o = bpy.data.objects.new(name, a); bpy.context.scene.collection.objects.link(o); only(o); bpy.ops.object.mode_set(mode='EDIT')
    for k, (f, t, up) in bones.items():
        b = a.edit_bones.new(k); b.head, b.tail = f, t; b.roll = 0
        if up: b.parent = a.edit_bones[up]
    bpy.ops.object.mode_set(mode='OBJECT'); return o
def bind(o, arm, weights):
    """`weights` is {bone: one number for each corner}. They are made to add up to 1."""
    w = np.stack([np.asarray(x, dtype=np.float32) for x in weights.values()], 1); w[w < 0.02] = 0; keep = np.argsort(-w, 1)[:, 4:]; np.put_along_axis(w, keep, 0, 1); w /= np.maximum(w.sum(1, keepdims=True), 1e-6)
    for k, name in enumerate(weights):
        g = o.vertex_groups.new(name=name)
        for i in np.nonzero(w[:, k])[0]: g.add([int(i)], float(w[i, k]), 'REPLACE')
    m = o.modifiers.new('rig', 'ARMATURE'); m.object = arm; o.parent = arm

def save(objs, path=OUT, quality=80, tight=True):
    if tight and os.environ.get('LOOSE'): save(objs, os.environ['LOOSE'], quality, False) # one that needs no decoder
    only(*objs); bpy.ops.export_scene.gltf(filepath=os.path.abspath(path), export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=quality, export_yup=True, export_apply=False, export_skins=True, export_animations=False, export_tangents=False, export_attributes=False, export_vertex_color='NONE', export_meshopt_compression_enable=tight)
    print('SAVED', path, os.path.getsize(path) // 1024, 'KB', sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs if o.type == 'MESH'), 'triangles')

# ---- Pieces: soft or round parts, each hanging on a bone ----
def slab(p, at, half, r=.02, rx=0, ry=0, rz=0):
    """A box with round edges; `half` is from its middle to its sides."""
    q = np.abs(turn(p, at, rx, ry, rz)) - V(*half) + r; return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
def can(p, at, r, h, round_=.01, axis=2):
    """A round tin with its middle at `at`, `h` tall along an axis."""
    q = p - V(*at); o = [i for i in range(3) if i != axis]; d = np.stack([np.hypot(q[:, o[0]], q[:, o[1]]) - r + round_, np.abs(q[:, axis]) - h / 2 + round_], 1); return np.linalg.norm(np.maximum(d, 0), axis=1) + np.minimum(d.max(1), 0) - round_
def ring(p, at, R, r, axis=2):
    q = p - V(*at); o = [i for i in range(3) if i != axis]; return np.hypot(np.hypot(q[:, o[0]], q[:, o[1]]) - R, q[:, axis]) - r
def flat(p, rgb): return np.tile(lin(rgb), (len(p), 1))
def tube(name, a, b, r, n=10, m=1, r2=None):
    """A straight stick between two points, as a mesh."""
    a, b = Vector(a), Vector(b); q = (b - a).to_track_quat('Z', 'Y').to_matrix(); r2 = r if r2 is None else r2; P = [tuple(a + (b - a) * (i / m) + q @ Vector((math.cos(t), math.sin(t), 0)) * (r + (r2 - r) * i / m)) for i in range(m + 1) for t in [2 * math.pi * (k + .5) / n for k in range(n)]]
    return mesh(name, P, [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(m) for k in range(n)] + [tuple(range(n))[::-1], tuple(range(m * n, m * n + n))])
class Piece:
    """Collects the parts of a piece, twice: with every detail, and light. Then bakes, binds and saves it."""
    def __init__(self, name): fresh(); self.name, self.high, self.low = name, [], []
    def soft(self, f, lo, hi, coat, bone_, faces, fine=.006, rough=.014):
        """`coat` takes points and gives colour, dullness and, if wanted, how far to lift the skin. `bone_` is a name, or gives {bone: weight} for points."""
        h = skin('h', f, lo, hi, fine); c = coat(spots(h)); 
        if len(c) > 2: lift(h, c[2])
        paint(h, c[0], c[1]); self.high.append(h); l = skin('l', f, lo, hi, rough); thin(l, faces); self.low.append((l, bone_)); return h
    def hard(self, high, low, rgb, dull, bone_):
        """Two meshes made elsewhere; `low` may be None when the picture of it is enough."""
        q = spots(high); paint(high, rgb(q) if callable(rgb) else rgb, dull); self.high.append(high)
        if low: self.low.append((low, bone_))
    def done(self, bones, size=1024, reach=.02, shade=.75, keep=None, view=(40, 14)):
        show = os.environ.get('SHOW')
        if show:
            for h in self.high: h.data.materials.clear(); h.data.materials.append(study())
            look(show + '-high.png', self.high, *view, 640, 12)
            if os.environ.get('STOP'): sys.exit()
        for i, (o, _) in enumerate(self.low): o.data.attributes.new('part', 'INT', 'POINT').data.foreach_set('value', [i] * len(o.data.vertices))
        one = fuse(self.name, [o for o, _ in self.low]) if len(self.low) > 1 else self.low[0][0]; one.name = self.name; only(one); bpy.ops.object.transform_apply(); unwrap(one, .004)
        hi = fuse('detail', self.high); bake([hi], one, size, reach, shade, keep={'dull': 256, **(keep or {})}); arm = rig('bones', bones); p = spots(one); part = np.empty(len(p), np.int32); one.data.attributes['part'].data.foreach_get('value', part); W = {b.name: np.zeros(len(p), np.float32) for b in arm.data.bones}
        for i, (_, b) in enumerate(self.low):
            on = part == i
            for k, w in ({b: 1.0} if isinstance(b, str) else b(p[on])).items(): W[k][on] = w
        one.data.attributes.remove(one.data.attributes['part']); bind(one, arm, W)
        if show: look(show + '-low.png', [one], *view, 640, 12)
        save([arm, one])
