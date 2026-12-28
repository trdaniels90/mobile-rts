"""Portrait studio: the finish and the extra detail for structures rendered from the normal game's Blender models (Phase 2.2).

Offline only, for HUD portraits: nothing here changes a battlefield asset. The game's own .blend models (block models built
on the voxel grid, flat colours) are appended read-only; this module gives them
  - a weathered physical finish (make_mat): tonal mottling, grime in recesses (ambient occlusion), rain streaks down the
    walls, worn and dusty edges, dust rising from the ground, rust on bare steel, cracks and stains in concrete, the ribs
    of corrugated sheet, roughness that varies;
  - industrial detail and faction markings placed on the model's own coordinates (detail_power, detail_factory): pipe
    runs, cabinets, a caged ladder, lamps, stowage and clutter, and the faction's insignia painted on (decals; the Rebels' from insignia/ only, Phase 2.3).
Model units are the .blend's own (one voxel each; the Soviet Power Plant's pad is 48 x 48, the Vehicle Works' 72 x 48).
"""
import math
import bpy, bmesh
from mathutils import Vector, Matrix


def lin(h): return tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5))


# ---- The weathered finish -----------------------------------------------------------------------------------------------
def make_mat(c, name, kind, is_team=False, corrugate=None, k_age=1.0, soot=None):
    """A physically based material of base colour c (linear) and kind: metal, paint, wall, glass, lamp, rubber, cloth, wood,
    ground. corrugate: None, or the axis ('X' or 'Y') across which corrugated sheet's ribs repeat."""
    m = bpy.data.materials.new('studio_' + name); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links
    b = N['Principled BSDF']
    def nd(t, **kw):
        n = N.new(t)
        for k, v in kw.items(): setattr(n, k, v)
        return n
    def math_(op, a, k=None):
        n = nd('ShaderNodeMath', operation=op)
        for i, v in enumerate((a, k)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: L.new(v, n.inputs[i])
        return n.outputs[0]
    def rng(v, a, b_, c_=0.0, d=1.0):
        n = nd('ShaderNodeMapRange'); n.clamp = True; L.new(v, n.inputs['Value'])
        n.inputs['From Min'].default_value, n.inputs['From Max'].default_value, n.inputs['To Min'].default_value, n.inputs['To Max'].default_value = a, b_, c_, d
        return n.outputs['Result']
    def mixc(f, a, b_, mode='MIX'):
        n = nd('ShaderNodeMix', data_type='RGBA', blend_type=mode); n.clamp_result = True
        for i, v in (('Factor', f), ('A', a), ('B', b_)):
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            elif isinstance(v, tuple): n.inputs[i].default_value = (*v[:3], 1)
            else: L.new(v, n.inputs[i])
        return n.outputs['Result']
    def noise(vec, scale, detail=4, rough=0.55):
        n = nd('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = rough; L.new(vec, n.inputs['Vector']); return n.outputs['Fac']
    geo = nd('ShaderNodeNewGeometry'); pos = geo.outputs['Position']
    plain = kind in ('glass', 'lamp')
    # tonal mottling, broad and fine
    big, fine = noise(pos, 0.06, 4), noise(pos, 0.9, 8)
    tone = rng(math_('MULTIPLY_ADD', fine, 0.35) if False else math_('ADD', math_('MULTIPLY', fine, 0.35), big), 0.45, 1.25, 0.8, 1.12)
    amt = {'metal': 0.6, 'paint': 0.55, 'wall': 0.7, 'cloth': 0.7, 'wood': 0.8, 'ground': 0.9, 'rubber': 0.4}.get(kind, 0.0)
    comb = nd('ShaderNodeCombineColor'); [L.new(tone, comb.inputs[i]) for i in range(3)]
    col = mixc(amt, c, comb.outputs['Color'], 'MULTIPLY')
    if not plain:
        ao = nd('ShaderNodeAmbientOcclusion', samples=8); ao.inputs['Distance'].default_value = 2.2
        col = mixc(rng(ao.outputs['AO'], 0.0, 1.0, 0.5 + 0.12 * (1 - k_age), 1.0), (0, 0, 0), col, 'MIX')   # grime in recesses
        # rain streaks: noise stretched down the walls (fine across, long downward), darkening
        sv = nd('ShaderNodeVectorMath', operation='MULTIPLY'); L.new(pos, sv.inputs[0]); sv.inputs[1].default_value = (2.4, 2.4, 0.11)
        streak = rng(noise(sv.outputs[0], 1.0, 6, 0.6), 0.46, 0.78, 0.0, {'wall': 0.26, 'metal': 0.22, 'paint': 0.2, 'ground': 0.0}.get(kind, 0.08) * k_age)
        col = mixc(streak, col, tuple(v * 0.35 for v in c), 'MIX')
        # worn, dusty edges: where the rounded-edge normal leaves the true normal, broken up by noise
        bv = nd('ShaderNodeBevel', samples=6); bv.inputs['Radius'].default_value = 0.22
        dot = nd('ShaderNodeVectorMath', operation='DOT_PRODUCT'); L.new(bv.outputs['Normal'], dot.inputs[0]); L.new(geo.outputs['Normal'], dot.inputs[1])
        edge = math_('MULTIPLY', rng(dot.outputs['Value'], 0.995, 0.9, 0.0, 1.0), rng(noise(pos, 1.6, 6), 0.42, 0.62))
        lite = tuple(min(1.0, v * 1.7 + 0.03) for v in c)
        col = mixc(math_('MULTIPLY', edge, 0.55 * k_age), col, lite, 'MIX')
        # dust rising from the ground
        sz = nd('ShaderNodeSeparateXYZ'); L.new(pos, sz.inputs[0])
        dust = math_('MULTIPLY', rng(sz.outputs['Z'], 0.6, 4.0, 1.0, 0.0), rng(noise(pos, 0.5, 5), 0.3, 0.7, 0.35, 1.0))
        col = mixc(math_('MULTIPLY', dust, 0.5 * k_age), col, lin('#6d6150'), 'MIX')
        if soot:                              # soot and weather staining toward the top (a cooling tower's lip)
            sz2 = nd('ShaderNodeSeparateXYZ'); L.new(pos, sz2.inputs[0])
            sf = math_('MULTIPLY', rng(sz2.outputs['Z'], soot[0], soot[1], 0.0, 0.7), rng(math_('ADD', noise(pos, 0.35, 5), math_('MULTIPLY', streak, 2.0)), 0.3, 0.75, 0.45, 1.0))
            col = mixc(sf, col, lin('#2b2824'), 'MIX')
        if kind == 'metal' and not is_team:   # rust on bare steel, in patches and down from them
            rust = rng(math_('ADD', noise(pos, 0.32, 5), math_('MULTIPLY', streak, 1.2)), 0.6, 0.72, 0.0, 0.6 * k_age)
            col = mixc(rust, col, lin('#5a2e16'), 'MIX')
        if kind == 'ground':                  # concrete: cracks and stains
            vo = nd('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE'); vo.inputs['Scale'].default_value = 0.22; L.new(pos, vo.inputs['Vector'])
            crack = math_('MULTIPLY', rng(vo.outputs['Distance'], 0.0, 0.035, 1.0, 0.0), rng(noise(pos, 0.4, 4), 0.45, 0.6))
            col = mixc(math_('MULTIPLY', crack, 0.7), col, tuple(v * 0.3 for v in c), 'MIX')
            stain = rng(noise(pos, 0.11, 4), 0.55, 0.72, 0.0, 0.45)
            col = mixc(stain, col, lin('#2a2620'), 'MIX')
    L.new(col, b.inputs['Base Color'])
    rough = {'metal': 0.46 if is_team else 0.52, 'paint': 0.55, 'wall': 0.82, 'glass': 0.06, 'lamp': 0.3, 'rubber': 0.85, 'cloth': 0.9, 'wood': 0.8, 'ground': 0.95}[kind]
    metal = {'metal': 0.3 if is_team else 0.55}.get(kind, 0.0)
    if plain: b.inputs['Roughness'].default_value = rough
    else: L.new(rng(fine, 0.3, 0.7, rough - 0.08, min(1.0, rough + 0.1)), b.inputs['Roughness'])
    b.inputs['Metallic'].default_value = metal
    if kind == 'lamp': b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = 3.0
    # surface: rounded edges, fine grain, corrugated ribs
    bv2 = nd('ShaderNodeBevel', samples=6); bv2.inputs['Radius'].default_value = 0.16
    bump = nd('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.05 if kind == 'metal' else 0.22; bump.inputs['Distance'].default_value = 0.05
    h = fine
    if corrugate:
        wv = nd('ShaderNodeTexWave', wave_type='BANDS', bands_direction=corrugate); wv.inputs['Scale'].default_value = 1.2; wv.inputs['Distortion'].default_value = 0.0
        L.new(pos, wv.inputs['Vector']); h = math_('ADD', math_('MULTIPLY', wv.outputs['Fac'], 1.0), math_('MULTIPLY', fine, 0.15))
        bump.inputs['Strength'].default_value = 0.35; bump.inputs['Distance'].default_value = 0.12
    L.new(h, bump.inputs['Height']); L.new(bv2.outputs['Normal'], bump.inputs['Normal']); L.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m


def kind_of(name):
    n = name.lower()
    if any(k in n for k in ('glass', 'window', 'screen', 'visor')): return 'glass'
    if any(k in n for k in ('lamp', 'light', 'glow', 'beacon', 'finial')): return 'lamp' if 'pole' not in n else 'metal'
    if any(k in n for k in ('tyre', 'tire', 'rubber')): return 'rubber'
    if any(k in n for k in ('canvas', 'tarp', 'cloth', 'strap', 'bag', 'rope', 'net', 'flag')): return 'cloth'
    if any(k in n for k in ('crate', 'wood', 'plank', 'bench', 'pallet')): return 'wood'
    if any(k in n for k in ('bib', 'ground', 'pad', 'gravel', 'dirt', 'concrete', 'slab', 'steps', 'base', 'foot')): return 'ground'
    if any(k in n for k in ('hall', 'pediment', 'pilaster', 'cornice', 'sill', 'portico', 'shell', 'arch', 'gable')): return 'wall'
    return 'metal'


# ---- Geometry helpers: new meshes (each its own object, its own material), decals -----------------------------------------
class Kit:
    def __init__(self, parent, faction):
        self.parent, self.faction, self.objs, self.mats = parent, faction, [], {}
    def mat(self, key, hexc, kind, **kw):
        if key not in self.mats: self.mats[key] = make_mat(lin(hexc), key, kind, **kw)
        return self.mats[key]
    def _obj(self, bm, name, m, bevel=0.08):
        me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.parent = self.parent; me.materials.append(m)
        if bevel:
            bv = o.modifiers.new('bevel', 'BEVEL'); bv.width = bevel; bv.segments = 2; bv.limit_method = 'ANGLE'; bv.use_clamp_overlap = True
        self.objs.append(o); return o
    def box(self, c, size, m, rz=0.0, ry=0.0, rx=0.0, name='kit', bevel=0.08):
        bm = bmesh.new()
        M = Matrix.Translation(Vector(c)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Diagonal((*size, 1))
        bmesh.ops.create_cube(bm, size=1.0, matrix=M); return self._obj(bm, name, m, bevel)
    def cyl(self, c, r, length, m, axis='Z', seg=20, name='kit', r2=None, F=None, bevel=0.05):
        bm = bmesh.new(); rot = {'X': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'Y': Matrix.Rotation(math.pi / 2, 4, 'X'), 'Z': Matrix.Identity(4)}[axis]
        M = Matrix.Translation(Vector(c)) @ rot
        if F is not None: M = F @ M
        bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=length, matrix=M)
        for f in bm.faces: f.smooth = len(f.verts) == 4
        return self._obj(bm, name, m, bevel)
    def rod(self, p0, p1, r, m, seg=10, name='rod'):
        p0, p1 = Vector(p0), Vector(p1); d = p1 - p0
        F = Matrix.Translation((p0 + p1) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        return self.cyl((0, 0, 0), r, d.length, m, 'Z', seg=seg, name=name, F=F, bevel=0)
    def decal(self, pil_rgba, name, at, normal, size, rough=0.6, aspect=1.0):
        """A painted marking: an image (PIL RGBA) on a plane square to normal, never an occluder (so no false shadow)."""
        w, h = pil_rgba.size; img = bpy.data.images.new(name, w, h, alpha=True)
        img.pixels = [v / 255 for p in pil_rgba.transpose(0 + 1).getdata() for v in p]   # (1: flip top to bottom)
        m = bpy.data.materials.new(name); m.use_nodes = True; m.blend_method = 'HASHED'
        N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']; t = N.new('ShaderNodeTexImage'); t.image = img
        # worn paint: the alpha broken up by noise, the colour darkened in the recesses as the wall is
        nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 18.0; nz.inputs['Detail'].default_value = 8
        mr = N.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.3; mr.inputs['From Max'].default_value = 0.42; L.new(nz.outputs['Fac'], mr.inputs['Value'])
        mul = N.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; L.new(t.outputs['Alpha'], mul.inputs[0]); L.new(mr.outputs['Result'], mul.inputs[1])
        L.new(t.outputs['Color'], b.inputs['Base Color']); L.new(mul.outputs[0], b.inputs['Alpha']); b.inputs['Roughness'].default_value = rough
        bpy.ops.mesh.primitive_plane_add(size=1); o = bpy.context.active_object; o.name = name
        o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector(normal).normalized().to_track_quat('Z', 'Y')
        o.scale = (size * aspect, size, 1); o.location = at; o.data.materials.append(m); o.parent = self.parent
        o.visible_diffuse = o.visible_glossy = o.visible_shadow = o.visible_transmission = o.visible_volume_scatter = False
        self.objs.append(o); return o


def star_rgba(n=256, red='#b3261e', edge='#d9b25a'):
    from PIL import Image, ImageDraw
    def pts(r1, r0, c): return [(c + math.cos(-math.pi / 2 + k * math.pi / 5) * (r1 if k % 2 == 0 else r0), c + math.sin(-math.pi / 2 + k * math.pi / 5) * (r1 if k % 2 == 0 else r0)) for k in range(10)]
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im); c = n / 2
    d.polygon(pts(n * 0.49, n * 0.19, c), fill=edge); d.polygon(pts(n * 0.43, n * 0.165, c), fill=red); return im


JACKAL = [(-30, 46), (-36, 14), (-30, -14), (-24, -22), (-30, -60), (-12, -30), (-4, -31), (4, -58), (10, -27), (18, -19), (34, -12), (48, -6), (54, 0), (52, 6),
          (38, 8), (26, 12), (16, 18), (8, 30), (6, 46)]
def jackal_rgba(n=256, fill='#c9b07a', ground=None, border=None):
    """The Rebels' temporary jackal (the HUD's insignia, original), stencil-cut. Not used on any model since Phase 2.3 (owner:
    the jackal is temporary and must not become part of a vehicle, structure or portrait); kept only to compare old proofs."""
    from PIL import Image, ImageDraw
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    if ground: d.rectangle((0, 0, n - 1, n - 1), fill=border or ground); bw = n * 0.05; d.rectangle((bw, bw, n - 1 - bw, n - 1 - bw), fill=ground)
    k = n / 140; c = n / 2; cut = ground or (0, 0, 0, 0)
    d.polygon([(c + x * k, c + y * k) for x, y in JACKAL], fill=fill)
    d.polygon([(c + 10 * k, c - 14 * k), (c + 22 * k, c - 11 * k), (c + 11 * k, c - 8 * k)], fill=cut)
    d.rectangle((c - 27 * k, c - 31 * k, c - 14 * k, c - 28 * k), fill=cut); d.rectangle((c - 2 * k, c - 34 * k, c + 10 * k, c - 31 * k), fill=cut)
    d.rectangle((c - 36 * k, c + 28 * k, c + 10 * k, c + 31 * k), fill=cut); d.rectangle((c - 34 * k, c + 50 * k, c + 10 * k, c + 54 * k), fill=fill)
    return im


def plate_rgba(n=256, ground='#4f5233', border='#3f7570', aspect=1.0):
    """A painted sign plate with a border and nothing on it (the insignia, if any, is its own decal on top)."""
    from PIL import Image, ImageDraw
    w = round(n * aspect); im = Image.new('RGBA', (w, n), border); d = ImageDraw.Draw(im); bw = n * 0.05
    d.rectangle((bw, bw, w - 1 - bw, n - 1 - bw), fill=ground); return im


def hazard_rgba(n=128):
    from PIL import Image, ImageDraw
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.polygon([(n / 2, n * 0.06), (n * 0.96, n * 0.9), (n * 0.04, n * 0.9)], fill='#151515')
    d.polygon([(n / 2, n * 0.16), (n * 0.86, n * 0.84), (n * 0.14, n * 0.84)], fill='#d8b12a')
    d.polygon([(n * 0.56, n * 0.3), (n * 0.42, n * 0.56), (n * 0.52, n * 0.56), (n * 0.44, n * 0.78), (n * 0.6, n * 0.48), (n * 0.5, n * 0.48)], fill='#151515')
    return im


# ---- Soviet Power Plant (power_soviets.blend): the pad 48 x 48; the tower centred (14, 14), radius about 11, 39 high;
# the hall x 2..46, y 28..46, 14 high under a roof to 19.5; the transformer x 31..45, y 8..16; pylons x 32..44, y 20..24.
# Seen from the game's direction (+x, -y): the tower, the hall's -y wall right of the tower, its +x end, the transformer yard.
def detail_power(parent, objs):
    K = Kit(parent, 'soviets')
    steel = K.mat('pp_steel', '#5d625c', 'metal'); dark = K.mat('pp_dark', '#33352f', 'metal'); green = K.mat('pp_green', '#4a5544', 'paint')
    red = K.mat('pp_red', '#8f2a20', 'paint', is_team=True); conc = K.mat('pp_conc', '#8a857a', 'ground'); lamp = K.mat('pp_lamp', '#ffd590', 'lamp')
    yellow = K.mat('pp_yellow', '#c9a232', 'paint'); rub = K.mat('pp_rub', '#1d1d1c', 'rubber'); ins = K.mat('pp_ins', '#d8d2c2', 'paint')
    # the Soviet star (red, a gold edge) on the hall's end wall, a red band under the cornice along both seen walls
    K.decal(star_rgba(), 'pp_star', (46.08, 37.0, 7.6), (1, 0, 0), 8.6)
    K.box((46.1, 37.0, 12.2), (0.25, 18.0, 0.9), red, bevel=0.03); K.box((37.0, 27.9, 12.2), (18.0, 0.25, 0.9), red, bevel=0.03)
    # the steam main: two insulated pipes along the hall's seen wall on brackets, flanged every few units, down into the yard
    for (z, r) in ((5.2, 0.75), (7.4, 0.55)):
        K.cyl((37.0, 27.0, z), r, 18.0, steel, 'X', seg=18)
        for x in range(29, 46, 3): K.cyl((x, 27.0, z), r + 0.22, 0.35, dark, 'X', seg=18)
    for x in (30.0, 36.0, 42.0): K.box((x, 27.5, 6.3), (0.4, 1.2, 4.0), dark)
    K.cyl((46.0, 27.0, 3.2), 0.75, 4.0, steel, 'Z', seg=18); K.cyl((46.0, 27.0, 1.4), 1.0, 0.4, dark, 'Z', seg=18)
    # electrical cabinets by the transformer, with a hazard sign; cable trench covers from the transformer to the pylons
    for (x, y) in ((28.0, 10.5), (28.0, 14.0)):
        K.box((x, y, 3.2), (2.0, 3.0, 4.4), green); K.box((x + 1.02, y, 3.4), (0.06, 2.6, 4.0), dark, bevel=0.02)
    K.decal(hazard_rgba(), 'pp_hazard', (29.1, 10.5, 4.0), (1, 0, 0), 1.6)
    for k in range(6): K.box((38.0, 16.8 + k * 0.62, 1.06), (6.0, 0.56, 0.12), steel, bevel=0.02)
    # painted safety lines round the transformer yard
    for (c, s) in (((38.0, 6.8, 1.02), (16.0, 0.5, 0.04)), ((38.0, 17.2, 1.02), (16.0, 0.5, 0.04)), ((29.8, 12.0, 1.02), (0.5, 10.8, 0.04)), ((46.2, 12.0, 1.02), (0.5, 10.8, 0.04))):
        K.box(c, s, yellow, bevel=0)
    # drums and a cable reel in the yard's front corner
    for (x, y) in ((44.5, 3.0), (46.3, 3.4), (45.4, 5.0)): K.cyl((x, y, 2.4), 0.85, 2.8, dark if x > 45 else red, 'Z', seg=18)
    K.cyl((40.0, 3.0, 2.6), 2.2, 1.6, K.mat('pp_wood', '#6a4a2c', 'wood'), 'Y', seg=24); K.cyl((40.0, 3.0, 2.6), 1.4, 1.7, rub, 'Y', seg=24)
    # the tower's caged ladder on its seen side (+x, -y), following the shell's profile
    rings = []
    for o in objs:
        if o.name.split('.')[0] != 'shell': continue
        ws = [o.matrix_world @ v.co for v in o.data.vertices]
        rings.append((sum(v.z for v in ws) / len(ws), max(math.hypot(v.x - 14.0, v.y - 14.0) for v in ws)))
    rings.sort()
    if rings:
        a = -math.pi / 4 + 0.32; u = Vector((math.cos(a), math.sin(a), 0)); side = Vector((-u.y, u.x, 0))
        rail = [(z, r + 0.55) for z, r in rings]; last = None
        for z, r in rail:
            p = Vector((14.0, 14.0, z)) + u * r
            if last is not None:
                for sgn in (1, -1): K.rod(last + side * 0.55 * sgn, p + side * 0.55 * sgn, 0.09, dark)
                K.rod(last + u * 0.9, p + u * 0.9, 0.06, dark)   # the cage's spine
            K.rod(p + side * 0.55, p - side * 0.55, 0.07, dark)
            last = p
        top = Vector((14.0, 14.0, rings[-1][0])) + u * (rings[-1][1] + 0.55)
        K.box(tuple(top + Vector((0, 0, 0.2))), (2.2, 2.2, 0.15), dark, rz=a, bevel=0.02)
        # soot round the tower's lip and a red aviation light on it
        K.cyl((14.0 + u.x * rings[-1][1], 14.0 + u.y * rings[-1][1], rings[-1][0] + 2.0), 0.35, 0.6, K.mat('pp_avn', '#ff3020', 'lamp'), 'Z', seg=10)
        open_tower(K, objs, rings)
    # lamps on the hall's end wall and the seen wall
    for (x, y, nx, ny) in ((46.2, 31.0, 1, 0), (46.2, 43.0, 1, 0), (33.0, 27.8, 0, -1), (41.0, 27.8, 0, -1)):
        K.box((x + nx * 0.4, y + ny * 0.4, 10.6), (0.4 + 0.4 * abs(nx), 0.4 + 0.4 * abs(ny), 0.4), dark); K.box((x + nx * 0.9, y + ny * 0.9, 10.3), (0.9, 0.9, 0.3), lamp, bevel=0.02)
    return K.objs


def open_tower(K, objs, rings, cx=14.0, cy=14.0, z_open=28.0, wall=0.75, seg=64):
    """Phase 2.3: the cooling tower open at the top (the game's voxel tower is a stack of solid discs, which reads as a capped
    tower at portrait size): the shell rings' caps above z_open are cut away, a concrete wall lines the throat (a hollow
    hyperboloid, wall thick) down to a dark floor, and a concrete rim sits on the lip. The game's model is not changed."""
    import bmesh as _bm
    for o in objs:
        if not o.name.startswith('shell') or o.name.startswith('shell_foot'): continue
        ws = [o.matrix_world @ v.co for v in o.data.vertices]
        if min(v.z for v in ws) < z_open - 0.5: continue
        bm = _bm.new(); bm.from_mesh(o.data)
        _bm.ops.delete(bm, geom=[f for f in bm.faces if abs(f.normal.z) > 0.9], context='FACES')
        bm.to_mesh(o.data); bm.free()
    def r_out(z):   # the shell's outer radius at height z, from the rings (centre z, radius)
        if z <= rings[0][0]: return rings[0][1]
        for (z0, r0), (z1, r1) in zip(rings, rings[1:]):
            if z <= z1: return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
        return rings[-1][1]
    top = max(z for z, _ in rings) + 1.05
    zs = [z_open + (top - z_open) * k / 12 for k in range(13)]
    def tube(prof, name, m, cap_lo=False):
        bm = _bm.new(); loops = []
        for (z, r) in prof: loops.append([bm.verts.new((cx + r * math.cos(2 * math.pi * i / seg), cy + r * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)])
        for a, b in zip(loops, loops[1:]):
            for i in range(seg): bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
        if cap_lo: bm.faces.new(loops[0])
        _bm.ops.recalc_face_normals(bm, faces=bm.faces)
        for f in bm.faces: f.smooth = True
        return K._obj(bm, name, m, bevel=0)
    inner = K.mat('pp_throat', '#2a2622', 'wall', k_age=2.4, soot=(z_open, top + 0.5))
    rim = K.mat('pp_rim', '#8e897e', 'wall', k_age=1.9, soot=(top - 3.0, top + 1.0))
    floor = K.mat('pp_floor', '#0d0c0b', 'ground')
    # the throat: the inner face, down from the lip; a dark floor deep below the lip (seen only near the far wall)
    tube([(z, r_out(z) - wall) for z in reversed(zs)], 'throat', inner)
    bm = _bm.new(); _bm.ops.create_circle(bm, cap_ends=True, segments=seg, radius=r_out(z_open) - wall + 0.05,
                                           matrix=Matrix.Translation((cx, cy, z_open + 0.02))); K._obj(bm, 'throat_floor', floor, bevel=0)
    # the rim: a concrete lip, a little proud of the shell, its top flat, its inner edge rounded down into the throat
    ro, ri = r_out(top - 1.0) + 0.3, r_out(top - 1.0) - wall
    tube([(top - 0.9, ro), (top + 0.25, ro), (top + 0.55, ro - 0.25), (top + 0.55, ri + 0.25), (top + 0.25, ri), (top - 0.6, ri)], 'rim', rim)


# ---- Rebel Vehicle Works (vehicleworks.blend): the pad 72 x 48; the hall x 4..60, y 6..46, 17 high, gables to 24; the
# canvas lean-to x 60..72 on posts; stiffeners on the -y wall (y 5..6) every 8 units. Seen from (+x, -y): the long -y wall
# and the lean-to end.
def detail_factory(parent, objs):
    K = Kit(parent, 'rebels')
    olive = K.mat('vw_olive', '#5b5a3a', 'paint'); rust = K.mat('vw_rust', '#6b3a1c', 'metal'); steel = K.mat('vw_steel', '#4d4d47', 'metal')
    dark = K.mat('vw_dark', '#2a2a26', 'metal'); sand = K.mat('vw_sand', '#a89060', 'cloth'); wood = K.mat('vw_wood', '#7a5a34', 'wood')
    teal = K.mat('vw_teal', '#4e8580', 'paint', is_team=True); lamp = K.mat('vw_lamp', '#ffcf80', 'lamp'); brass = K.mat('vw_brass', '#9a7a3a', 'metal')
    red = K.mat('vw_red', '#8a2c22', 'paint'); green = K.mat('vw_green', '#3d5a44', 'paint')
    # the workshop's sign: a steel plate bolted across the stiffeners, olive with a teal border, and the insignia slot (Phase 2.3:
    # no mark is part of the model; a picture in insignia/, rebels-sign.png or rebels.png, is painted on, else the plate is bare)
    K.box((30.0, 4.7, 10.0), (12.0, 0.25, 9.6), olive, bevel=0.05)
    K.decal(plate_rgba(512, ground='#4f5233', border='#3f7570', aspect=1.25), 'vw_plate', (30.0, 4.56, 10.0), (0, -1, 0), 9.0, aspect=1.25)
    from insignia import insignia_rgba
    mark = insignia_rgba('rebels', 'sign')
    if mark is not None: K.decal(mark, 'vw_insignia', (30.0, 4.5, 10.0), (0, -1, 0), 7.2, aspect=mark.size[0] / mark.size[1])
    for x in (24.4, 35.6):
        for z in (5.6, 14.4): K.cyl((x, 4.5, z), 0.25, 0.3, brass, 'Y', seg=8)
    # patched panels with rivets, rust run down from the roof edge (the material streaks), a teal stripe along the foot
    for (x, z, w, h, m) in ((12.0, 12.0, 4.0, 3.2, rust), (47.0, 6.0, 3.6, 4.2, olive), (52.5, 13.5, 3.0, 2.4, rust)):
        K.box((x, 5.7, z), (w, 0.2, h), m, bevel=0.03)
        for dx in (-w / 2 + 0.4, w / 2 - 0.4):
            for dz in (-h / 2 + 0.4, h / 2 - 0.4): K.cyl((x + dx, 5.55, z + dz), 0.14, 0.2, steel, 'Y', seg=6, bevel=0)
    K.box((32.0, 4.85, 1.6), (54.0, 0.2, 0.9), teal, bevel=0.03)
    # wall lamps (goosenecks) over the sign and the corner, lit
    for x in (22.0, 38.0, 56.0):
        K.rod((x, 5.0, 15.0), (x, 3.8, 15.6), 0.12, dark); K.cyl((x, 3.6, 15.3), 0.7, 0.5, dark, 'Z', seg=14, r2=0.3); K.cyl((x, 3.6, 15.02), 0.55, 0.06, lamp, 'Z', seg=14)
    # stores along the wall: gas bottles chained to it, jerry cans, crates, a sandbag wall at the corner, a tyre leaning
    for (x, m) in ((44.0, green), (45.2, red)):
        K.cyl((x, 4.4, 3.2), 0.5, 4.4, m, 'Z', seg=16); K.cyl((x, 4.4, 5.6), 0.28, 0.5, brass, 'Z', seg=10)
    K.box((44.6, 4.0, 4.2), (2.4, 0.12, 0.16), dark, bevel=0)
    for k in range(4): K.box((50.0 + k * 1.3, 3.8, 1.9), (1.1, 2.0, 1.8), olive if k % 2 else red)
    for (x, y, z, s) in ((9.0, 3.0, 2.0, 2.0), (11.4, 3.2, 2.0, 2.0), (10.2, 3.0, 4.0, 1.8)):
        K.box((x, y, z), (s, s, s), wood); K.box((x, y - s / 2 - 0.02, z), (s * 0.9, 0.05, 0.2), dark, bevel=0)
    for k in range(5):
        for j in range(2 if k % 2 == 0 else 1):
            K.box((58.0 + k * 1.5 + (0.75 if j else 0), 1.6, 1.5 + j * 0.9), (1.6, 1.0, 0.9), sand, bevel=0.3)
    K.cyl((62.4, 4.0, 2.6), 1.8, 0.9, K.mat('vw_tyre', '#262420', 'rubber'), 'Y', seg=24, F=Matrix.Translation((62.4, 4.0, 2.6)) @ Matrix.Rotation(0.25, 4, 'X') @ Matrix.Translation((-62.4, -4.0, -2.6)))
    # under the lean-to: an engine block on a stand, a chain hoist from the beam
    K.box((66.0, 20.0, 3.0), (3.0, 2.2, 2.0), steel); K.box((66.0, 20.0, 4.3), (2.4, 1.8, 0.6), dark)
    for dy in (-1.4, 1.4): K.box((66.0, 20.0 + dy, 1.5), (0.3, 0.3, 2.2), dark)
    K.rod((66.0, 20.0, 5.0), (66.0, 20.0, 11.8), 0.08, dark); K.box((66.0, 20.0, 9.0), (0.8, 0.6, 1.0), K.mat('vw_yel', '#c9a232', 'paint'))
    return K.objs


DETAIL = {'power': detail_power, 'factory': detail_factory}


# Phase 2.4: the Priority 1 structures (models/bldg24.py), looked up when a subject asks for one
def _p24(name):
    def run(parent, objs):
        import bldg24
        return bldg24.DETAIL[name](parent, objs)
    return run
for _n in ('refinery_allies', 'refinery_soviets', 'tesla', 'ftur', 'aagun', 'remp'): DETAIL[_n] = _p24(_n)



# Phase 2.5 (agent T): Soviet Barracks, War Factory, SAM Site; Rebel Barracks and Ore Yard (models/bldg25b.py)
def _p25b(name):
    def run(parent, objs):
        import bldg25b
        return bldg25b.DETAIL[name](parent, objs)
    return run
for _n in ('barracks_soviets', 'factory_soviets', 'sam', 'barracks_rebels', 'oreyard_rebels'): DETAIL[_n] = _p25b(_n)


# Phase 2.5 (agent S): models/bldg25a.py (the battlefield-oriented Power Plant and Vehicle Works, the Flame Tower's pass, the
# Allied Priority 1 structures)
def _p25a(name):
    def run(parent, objs):
        import bldg25a
        return bldg25a.DETAIL[name](parent, objs)
    return run
for _n in ('power25', 'factory25', 'ftur25', 'allies_power', 'allies_barracks', 'allies_factory', 'allies_turret', 'allies_pillbox'): DETAIL[_n] = _p25a(_n)


# Phase 2.6 (agent C): the Rebels' Operations Compound, Service Depot, Trade Depot and Tunnel Network (models/bldg26c.py)
def _p26c(name):
    def run(parent, objs):
        import bldg26c
        return bldg26c.DETAIL[name](parent, objs)
    return run
for _n in ('ops', 'depot_rebels', 'tradedepot', 'route26'): DETAIL[_n] = _p26c(_n)


# Phase 2.6 (agent A): the Allied Priority 2 structures (models/bldg26a.py)
def _p26a(name):
    def run(parent, objs):
        import bldg26a
        return bldg26a.DETAIL[name](parent, objs)
    return run
for _n in ('allies_dome', 'allies_depot', 'allies_helipad', 'allies_airfield', 'allies_apower'): DETAIL[_n] = _p26a(_n)


# Phase 2.6 (agent B): the Soviet Priority 2 structures (models/bldg26b.py)
def _p26b(name):
    def run(parent, objs):
        import bldg26b
        return bldg26b.DETAIL[name](parent, objs)
    return run
for _n in ('dome26', 'depot26', 'helipad26', 'airfield26', 'apower26'): DETAIL[_n] = _p26b(_n)


# Phase 2.7 (agent F): the Rebels' Operations Compound, revision 2 (models/bldg27f.py)
def _p27f(name):
    def run(parent, objs):
        import bldg27f
        return bldg27f.DETAIL[name](parent, objs)
    return run
for _n in ('ops27',): DETAIL[_n] = _p27f(_n)


# Phase 2.7 (agent H): the Soviet Tech Center, Signals Bureau and Submarine Pen (models/bldg27h.py)
def _p27h(name):
    def run(parent, objs):
        import bldg27h
        return bldg27h.DETAIL[name](parent, objs)
    return run
for _n in ('tech27', 'sigbureau27', 'subpen27'): DETAIL[_n] = _p27h(_n)


# Phase 2.7 (agent G): the Allied Tech Center, Supply Drop Pad and Naval Yard (models/bldg27g.py)
def _p27g(name):
    def run(parent, objs):
        import bldg27g
        return bldg27g.DETAIL[name](parent, objs)
    return run
for _n in ('allies_tech', 'allies_supplypad', 'allies_navyard'): DETAIL[_n] = _p27g(_n)


def detail_mbship(parent, objs):
    import mbship_hd
    return mbship_hd.build(parent, objs)
DETAIL['mbship'] = detail_mbship
