"""Portrait studio, Phase 2.6 (agent A): the Allied Priority 2 structures (Radar Dome, Service Depot, Helicopter Base, Airfield,
Advanced Power Plant), new portrait models on the game's own designs, and the material pass on the Allied Pillbox's turf roof.

Offline only, for HUD portraits: nothing here changes a battlefield asset.

The structures have no Blender source: each is built here on its voxel model in src/models.js (STRUCTURES.dome, depot, helipad,
airfield, apower; read-only), on the same coordinates (one unit a voxel, 24 to a cell), so it keeps its battlefield silhouette
and layout. Orientation as in bldg24.py / bldg25a.py: the root is mirrored in y (bldg24.mirror), so the faces the battlefield
shows (+x on the right, +y, the front, on the left) are the faces the studio camera sees. Checked against the game's baked
sprites (sprites-hd/allies0.webp). Finishes and parts follow the approved Allied Power Plant, Barracks and War Factory
(bldg25a.allied_mats, panels, window, fan, flood, ...): precast concrete, blue identification, clean engineering.
"""
import math, random
import bpy, bmesh
from mathutils import Vector, Matrix, noise as mnoise
from PIL import Image, ImageDraw, ImageFilter
from buildings import Kit, make_mat, lin, hazard_rgba
from bldg24 import (mirror, ring_pts, railing, ladder, drum, sandbag, bolt_row, cable, pipe_run, glow, sphere, torus, tank, heap,
                    rock, sheet, net_rgba, net_mat, brick, handwheel)


def _b25():
    import bldg25a
    return bldg25a


# ======================================================================================================================
# Shared: merged scatter meshes (many small parts in one object), the turf material
# ======================================================================================================================
class Mesh:
    """Many small parts in one mesh (blades of grass, leaves, rivets): far cheaper than an object each."""
    def __init__(self): self.bm = bmesh.new()
    def tri(self, a, b, c): self.bm.faces.new([self.bm.verts.new(p) for p in (a, b, c)])
    def quad(self, a, b, c, d): self.bm.faces.new([self.bm.verts.new(p) for p in (a, b, c, d)])
    def box(self, c, size, rz=0.0, rx=0.0, ry=0.0):
        M = Matrix.Translation(Vector(c)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Diagonal((*size, 1))
        bmesh.ops.create_cube(self.bm, size=1.0, matrix=M)
    def done(self, K, name, m, smooth=False, bevel=0):
        if smooth:
            for f in self.bm.faces: f.smooth = True
        return K._obj(self.bm, name, m, bevel=bevel)


def turf_mat(name, seed=0.0):
    """Turf on an earth-covered roof: clumped grass in several greens, mossy and dry patches, bare soil showing through,
    roughness that changes with each, and a clumpy surface (Voronoi clumps and fine noise in the bump)."""
    m = bpy.data.materials.new('studio_' + name); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links
    b = N['Principled BSDF']
    geo = N.new('ShaderNodeNewGeometry'); pos = geo.outputs['Position']
    if seed:
        off = N.new('ShaderNodeVectorMath'); off.operation = 'ADD'; off.inputs[1].default_value = (seed * 13.1, seed * 7.3, seed * 3.7)
        L.new(pos, off.inputs[0]); pos = off.outputs[0]
    def noise(scale, detail=6, rough=0.6):
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = rough; L.new(pos, n.inputs['Vector']); return n.outputs['Fac']
    def ramp(v, stops):
        r = N.new('ShaderNodeValToRGB'); L.new(v, r.inputs['Fac']); el = r.color_ramp.elements
        el[0].position, el[0].color = stops[0][0], (*stops[0][1], 1); el[1].position, el[1].color = stops[1][0], (*stops[1][1], 1)
        for p, c in stops[2:]: e = el.new(p); e.color = (*c, 1)
        return r.outputs['Color']
    def rng(v, a, b_, c=0.0, d=1.0):
        n = N.new('ShaderNodeMapRange'); n.clamp = True; L.new(v, n.inputs['Value'])
        n.inputs['From Min'].default_value, n.inputs['From Max'].default_value, n.inputs['To Min'].default_value, n.inputs['To Max'].default_value = a, b_, c, d
        return n.outputs['Result']
    def mix(f, a, b_, mode='MIX'):
        n = N.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = mode; n.clamp_result = True
        for k, v in (('Factor', f), ('A', a), ('B', b_)):
            if isinstance(v, (int, float)): n.inputs[k].default_value = v
            elif isinstance(v, tuple): n.inputs[k].default_value = (*v, 1)
            else: L.new(v, n.inputs[k])
        return n.outputs['Result']
    def mul(a, k):
        n = N.new('ShaderNodeMath'); n.operation = 'MULTIPLY'; L.new(a, n.inputs[0])
        if isinstance(k, (int, float)): n.inputs[1].default_value = k
        else: L.new(k, n.inputs[1])
        return n.outputs[0]
    def add(a, b_):
        n = N.new('ShaderNodeMath'); n.operation = 'ADD'; L.new(a, n.inputs[0]); L.new(b_, n.inputs[1]); return n.outputs[0]
    vo = N.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = 3.2; vo.inputs['Randomness'].default_value = 0.9; L.new(pos, vo.inputs['Vector'])
    clump = vo.outputs['Distance']                       # 0 at a clump's heart, rising to its edge
    fine, mid, big, patch = noise(9.0, 8), noise(1.6, 6), noise(0.32, 5), noise(0.7, 6, 0.55)
    # grass: three greens through the fine and mid noise, a little lighter at clump hearts (the blade tips catch the light)
    grass = ramp(add(mul(fine, 0.45), mul(mid, 0.55)), [(0.3, lin('#2f3f1e')), (0.5, lin('#3f5229')), (0.62, lin('#4e6230')), (0.75, lin('#5b6a34'))])
    grass = mix(rng(clump, 0.15, 0.75, 0.0, 0.35), grass, lin('#26331a'))
    # moss (yellow-green, smoother), dry grass (straw), bare soil and its darker damp edges
    moss = rng(big, 0.56, 0.64); grass = mix(mul(moss, 0.7), grass, lin('#5f6b2c'))
    dry = rng(patch, 0.6, 0.68); grass = mix(mul(dry, 0.75), grass, lin('#77704a'))
    soil_f = rng(add(mul(noise(0.55, 5), 0.8), mul(fine, 0.25)), 0.66, 0.72)
    soil = mix(rng(fine, 0.3, 0.7), lin('#3a2e1f'), lin('#55452e'))
    col = mix(soil_f, grass, soil)
    col = mix(mul(rng(soil_f, 0.0, 0.25, 0.0, 1.0), rng(soil_f, 0.6, 1.0, 0.5, 0.0)), col, lin('#2b2418'))   # a damp rim round soil
    ao = N.new('ShaderNodeAmbientOcclusion'); ao.samples = 8; ao.inputs['Distance'].default_value = 1.2
    col = mix(rng(ao.outputs['AO'], 0.0, 1.0, 0.45, 1.0), (0, 0, 0), col)
    L.new(col, b.inputs['Base Color'])
    # roughness: grass 0.86, moss smoother 0.72, soil 0.97, varied by the fine noise
    r = add(rng(fine, 0.3, 0.7, 0.82, 0.92), add(mul(moss, -0.14), mul(soil_f, 0.08)))
    L.new(r, b.inputs['Roughness']); b.inputs['Metallic'].default_value = 0.0
    try: b.inputs['Specular IOR Level'].default_value = 0.35
    except KeyError: pass
    sh = b.inputs.get('Sheen Weight')
    if sh is not None: sh.default_value = 0.25
    # surface: clumps raised, soil sunk, fine grain
    h = add(add(mul(clump, -0.9), mul(fine, 0.5)), mul(soil_f, -0.6))
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.65; bump.inputs['Distance'].default_value = 0.12
    L.new(h, bump.inputs['Height']); L.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m


def _n2(x, y, s, o=0.0):
    return mnoise.noise(Vector((x * s + o, y * s - o, 0.37 + o)))


def grass_tufts(K, pts, mats, rnd, h=(0.45, 1.0), blades=(6, 10), lean=0.35, w=0.07):
    """Tufts of grass at pts (x, y, z): thin tapered blades leaning out, in one mesh per material."""
    meshes = [Mesh() for _ in mats]
    for (x, y, z) in pts:
        Mh = meshes[rnd.randrange(len(mats))]; hh = rnd.uniform(*h)
        for _ in range(rnd.randint(*blades)):
            a = rnd.uniform(0, 2 * math.pi); r0 = rnd.uniform(0, 0.18); ln = hh * rnd.uniform(0.55, 1.0); lean_ = rnd.uniform(0.05, lean)
            bx_, by_ = x + r0 * math.cos(a), y + r0 * math.sin(a)
            t = Vector((-math.sin(a), math.cos(a), 0)) * w
            tip = Vector((bx_ + math.cos(a) * ln * lean_ * 1.6, by_ + math.sin(a) * ln * lean_ * 1.6, z + ln))
            mid = Vector((bx_ + math.cos(a) * ln * lean_ * 0.5, by_ + math.sin(a) * ln * lean_ * 0.5, z + ln * 0.55))
            base = Vector((bx_, by_, z - 0.06))
            Mh.quad(base - t, base + t, mid + t * 0.6, mid - t * 0.6); Mh.tri(mid - t * 0.6, mid + t * 0.6, tip)
    return [Mh.done(K, 'tufts', m) for Mh, m in zip(meshes, mats) if len(Mh.bm.faces)]


# ======================================================================================================================
# Allied Pillbox: the camouflage roof's material pass (owner, Phase 2.6: "reduce the smooth appearance"). The design is kept:
# the earth heaped on the slab and turfed, the blue disc and the broken ring at the centre, the periscope and the vent. New:
# a lumpy mound with an irregular sod edge (turf lip over the earth, cut sods and soil crumbs where it meets the concrete), the
# turf material above (clumps, moss, dry grass, bare soil, varied roughness), finer tufts, scattered stones and leaf litter,
# and a small camouflage net pegged over the back of the mound.
# ======================================================================================================================
def pillbox_roof(K, M, CX, CY, R, turf, turf2, earth):
    rnd = random.Random(26)
    TOP = 9.6; RR = R - 2.0          # the old mound: base z 9.6, radius 8.6, 1.4 high
    tm = turf_mat('pb_turf26'); tm2 = turf_mat('pb_turf26b', seed=3.0)
    soil = K.mat('pb_soil26', '#4a3a26', 'ground')
    def edge_r(a): return RR + 0.35 * mnoise.noise(Vector((math.cos(a) * 2.1, math.sin(a) * 2.1, 1.3))) + 0.2 * math.sin(a * 7 + 1.0)
    def surf(x, y):
        dx, dy = x - CX, y - CY; r = math.hypot(dx, dy); a = math.atan2(dy, dx); re = edge_r(a); t = min(1.0, r / re)
        base = TOP + 1.45 * max(0.0, 1 - t * t) ** 0.5
        lump = 0.22 * _n2(x, y, 0.45, 1.7) + 0.1 * _n2(x, y, 1.3, 4.1) + 0.04 * _n2(x, y, 3.7, 9.2)
        k = max(0.0, min(1.0, (r - 4.6) / 1.8)) * (1 - max(0.0, (t - 0.9) / 0.1))   # (the centre stays level for the disc and ring)
        return base + lump * (0.35 + 0.65 * k) - 0.32 * max(0.0, t - 0.94) / 0.06
    # the mound: a polar grid, its rim the irregular sod edge, turned down a little into the earth
    NR, NA = 34, 180; bm = bmesh.new(); rows = []
    for i in range(NR + 1):
        row = []
        for j in range(NA):
            a = 2 * math.pi * j / NA; s = i / NR
            r = edge_r(a) * (s if i < NR else 1.0) + (0.12 if i == NR else 0.0)
            x, y = CX + r * math.cos(a), CY + r * math.sin(a); z = surf(x, y) if i < NR else TOP - 0.35
            row.append(bm.verts.new((x, y, z)))
        rows.append(row)
    for i in range(NR):
        for j in range(NA):
            f = bm.faces.new((rows[i][j], rows[i][(j + 1) % NA], rows[i + 1][(j + 1) % NA], rows[i + 1][j])); f.smooth = True
    dense = [K._obj(bm, 'mound', tm, bevel=0)]
    def hexr(rc, a):   # the earth hexagon's radius at angle a (corners on the axes)
        return rc * math.cos(math.pi / 6) / math.cos(((a % (math.pi / 3)) - math.pi / 6))
    def earth_z(r, a):  # the earth band's surface: z 10.2 at the hexagon r 8.0, falling to 8.9 at r 10.4
        k = (r - hexr(R - 2.6, a)) / max(0.1, hexr(R - 0.2, a) - hexr(R - 2.6, a)); return 10.2 - 1.3 * max(0.0, min(1.0, k))
    # the sod edge: lumps of turf rolled over the rim (soft, irregular), soil crumbs and clods on the earth band
    sods = Mesh()
    for k in range(56):
        a = 2 * math.pi * (k + rnd.uniform(-0.4, 0.4)) / 56; r = edge_r(a) + rnd.uniform(-0.3, 0.0)
        x, y = CX + r * math.cos(a), CY + r * math.sin(a); s = rnd.uniform(0.45, 0.7)
        bmesh.ops.create_icosphere(sods.bm, subdivisions=2, radius=1.0, matrix=Matrix.Translation((x, y, min(surf(x, y), earth_z(r, a)) - 0.12))
                                   @ Matrix.Rotation(a + math.pi / 2 + rnd.uniform(-0.3, 0.3), 4, 'Z') @ Matrix.Diagonal((s * rnd.uniform(1.4, 2.0), s * 0.8, s * rnd.uniform(0.28, 0.4), 1)))
    dense.append(sods.done(K, 'sods', tm, smooth=True))
    def band_pt():   # a point on the exposed earth between the sod edge and the slab's rim
        a = rnd.uniform(0, 2 * math.pi); r = rnd.uniform(edge_r(a) + 0.15, hexr(R - 0.2, a) - 0.6)
        return CX + r * math.cos(a), CY + r * math.sin(a), a, r
    for _ in range(46):
        x, y, a, r = band_pt(); rock(K, (x, y, earth_z(r, a) + 0.02), rnd.uniform(0.1, 0.24), soil, rnd)
    # stones: grey and ochre, half sunk in the turf and lying on the earth band
    st1 = K.mat('pb_stone', '#5e5c55', 'wall'); st2 = K.mat('pb_stone2', '#6a6150', 'wall')
    for k in range(30):
        a = rnd.uniform(0, 2 * math.pi)
        if k < 18: r = rnd.uniform(5.2, RR - 0.6); x, y = CX + r * math.cos(a), CY + r * math.sin(a); z = surf(x, y) - 0.06
        else: x, y, a, r = band_pt(); z = earth_z(r, a)
        rock(K, (x, y, z), rnd.uniform(0.12, 0.3), st1 if k % 3 else st2, rnd)
    # leaf litter: small curled leaves in browns and ochres, drifted toward the rim and in the hollows
    litter = [Mesh(), Mesh()]
    for k in range(170):
        a = rnd.uniform(0, 2 * math.pi); r = RR * math.sqrt(rnd.uniform(0.12, 1.0)) ** 0.6
        if r < 4.9 and rnd.random() < 0.7: continue
        x, y = CX + r * math.cos(a), CY + r * math.sin(a)
        litter[k % 2].box((x, y, surf(x, y) + 0.03), (rnd.uniform(0.12, 0.2), rnd.uniform(0.07, 0.12), 0.02), rz=rnd.uniform(0, 6.3), rx=rnd.uniform(-0.4, 0.4))
    dense += [litter[0].done(K, 'leaves', K.mat('pb_leaf', '#58452c', 'cloth')), litter[1].done(K, 'leaves', K.mat('pb_leaf2', '#6a5a3a', 'cloth'))]
    # tufts: fine blades, denser toward the rim; a few taller dry ones
    pts = []
    for k in range(330):
        a = rnd.uniform(0, 2 * math.pi); r = RR * (1 - rnd.random() ** 1.8) * 0.98
        if 4.0 < r < 4.9 or r < 2.4: continue
        if min(math.hypot(CX + r * math.cos(a) - px, CY + r * math.sin(a) - py) for px, py in ((CX - 2.6, CY + 1.8), (CX + 2.2, CY - 2.8))) < 0.8: continue
        x, y = CX + r * math.cos(a), CY + r * math.sin(a); pts.append((x, y, surf(x, y)))
    blade1 = K.mat('pb_blade', '#4a5e2a', 'cloth'); blade2 = K.mat('pb_blade2', '#5e6a34', 'cloth'); blade3 = K.mat('pb_blade3', '#857a4c', 'cloth')
    dense += grass_tufts(K, pts, [blade1, blade2, blade1, blade3], rnd, h=(0.25, 0.6), blades=(5, 9), w=0.05)
    # the camouflage net: a small piece pegged over the back of the mound, its edge lifting, frayed scrim
    nm = net_mat('pb_net26', net_rgba(256, seed=12))
    grid = []
    for i in range(9):
        row = []
        for j in range(13):
            u, v = j / 12, i / 8; a = math.radians(196) + (u - 0.5) * 1.15; r = 2.9 + v * (RR - 2.2)
            x, y = CX + r * math.cos(a), CY + r * math.sin(a)
            lift = 0.08 + 0.18 * max(0.0, v - 0.85) / 0.15 + 0.06 * math.sin(u * 9 + v * 5)
            row.append((x, y, surf(x, y) + lift))
        grid.append(row)
    dense.append(sheet(K, grid, nm, name='net'))
    for (u, v) in ((0.0, 1.0), (1.0, 1.0), (0.0, 0.0), (1.0, 0.0)):   # pegs at the corners
        a = math.radians(196) + (u - 0.5) * 1.15; r = 2.9 + v * (RR - 2.2) - 0.1
        x, y = CX + r * math.cos(a), CY + r * math.sin(a); K.rod((x, y, surf(x, y) - 0.2), (x, y, surf(x, y) + 0.3), 0.06, M.wood)
    # (the dense meshes render but stay out of the camera's fit: their many vertices would pull the framing onto the roof. In
    # their place the fit sees the approved proof's roof, never rendered, so the framing stays as approved)
    for o in dense: K.objs.remove(o)
    _old_roof_proxy(K, CX, CY, R)
    return surf


def _old_roof_proxy(K, CX, CY, R):
    """The Phase 2.5 roof's mound and tufts (the same vertices), invisible: only for the camera's fit."""
    m = K.mat('pb_proxy', '#000000', 'ground'); objs = []
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0)
    for v in bm.verts:
        x, y, z = v.co; z = max(z, 0.0); n = 1 + 0.05 * math.sin(x * 9 + y * 7) * math.sin(y * 11)
        v.co = Vector((CX + x * (R - 2.0) * n, CY + y * (R - 2.0) * n, 9.6 + z * 1.4 * n))
    objs.append(K._obj(bm, 'fitproxy', m, bevel=0))
    rnd = random.Random(3)
    for k in range(26):
        a = rnd.uniform(0, 2 * math.pi); r = rnd.uniform(2.5, R - 1.8)
        x, y = CX + r * math.cos(a), CY + r * math.sin(a); z = 9.6 + 1.4 * max(0.0, 1 - (r / (R - 2.0)) ** 2) ** 0.5
        for j in range(4):
            b = rnd.uniform(0, 6.3); objs.append(K.rod((x, y, z - 0.1), (x + 0.4 * math.cos(b), y + 0.4 * math.sin(b), z + rnd.uniform(0.4, 0.9)), 0.05, m, name='fitproxy'))
    for o in objs:
        o.visible_camera = o.visible_diffuse = o.visible_glossy = o.visible_shadow = o.visible_transmission = o.visible_volume_scatter = False


# ======================================================================================================================
# Shared parts for the Priority 2 structures
# ======================================================================================================================
def grid_mat(hexc, name, cell=8.0, joint=0.12, kind='ground', k_age=1.2, tone=0.93):
    """A cast slab seen from above: make_mat with saw-cut joints on a square grid (x, y) of `cell`, a slight tone change bay to bay."""
    A = _b25(); m = make_mat(lin(hexc), name, kind, k_age=k_age); N = m.node_tree.nodes; L = m.node_tree.links; b, src = A._sock(m, 'Base Color')
    geo = N.new('ShaderNodeNewGeometry'); bt = N.new('ShaderNodeTexBrick'); bt.offset = 0.0; bt.inputs['Scale'].default_value = 1.0 / cell
    bt.inputs['Mortar Size'].default_value = joint / cell; bt.inputs['Brick Width'].default_value = 1.0; bt.inputs['Row Height'].default_value = 1.0
    bt.inputs['Color1'].default_value = (1, 1, 1, 1); bt.inputs['Color2'].default_value = (tone, tone, tone * 0.99, 1)
    bt.inputs['Mortar'].default_value = (0.5, 0.5, 0.49, 1); L.new(geo.outputs['Position'], bt.inputs['Vector'])
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1.0
    L.new(src, mx.inputs['A']); L.new(bt.outputs['Color'], mx.inputs['B']); L.new(mx.outputs['Result'], b.inputs['Base Color'])
    bump = b.inputs['Normal'].links[0].from_node
    hb = N.new('ShaderNodeMath'); hb.operation = 'MULTIPLY'; L.new(bt.outputs['Fac'], hb.inputs[0]); hb.inputs[1].default_value = -0.4
    old = bump.inputs['Height'].links[0].from_socket if bump.inputs['Height'].links else None
    if old is not None:
        ad = N.new('ShaderNodeMath'); ad.operation = 'ADD'; L.new(old, ad.inputs[0]); L.new(hb.outputs[0], ad.inputs[1]); L.new(ad.outputs[0], bump.inputs['Height'])
    else: L.new(hb.outputs[0], bump.inputs['Height'])
    bump.inputs['Strength'].default_value = max(bump.inputs['Strength'].default_value, 0.3); bump.inputs['Distance'].default_value = 0.08
    return m


def outline_prism(K, pts, z0, z1, m, name='slab', bevel=0.1):
    """A flat slab: the polygon pts (x, y; counter-clockwise) extruded from z0 to z1."""
    bm = bmesh.new(); A = [bm.verts.new((x, y, z0)) for x, y in pts]; Bv = [bm.verts.new((x, y, z1)) for x, y in pts]
    bm.faces.new(list(reversed(A))); bm.faces.new(Bv); n = len(pts)
    for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], Bv[(i + 1) % n], Bv[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return K._obj(bm, name, m, bevel)


def paint_decal(K, img, name, x0, y0, x1, y1, z, wear=(0.26, 0.34), noise_scale=0.9):
    """Painted markings over a slab (x0..x1, y0..y1) at height z: one picture drawn in the model's own coordinates (column = x,
    row = y, from x0, y0), so it lands where the game paints it whatever the mirror."""
    w = x1 - x0; h = y1 - y0
    o = K.decal(img.transpose(Image.FLIP_TOP_BOTTOM), name, ((x0 + x1) / 2, (y0 + y1) / 2, z), (0, 0, 1), h, aspect=w / h)
    for nd in o.data.materials[0].node_tree.nodes:   # (light wear only: a large slab's paint, not a wall's worn marking)
        if nd.type == 'MAP_RANGE': nd.inputs['From Min'].default_value = wear[0]; nd.inputs['From Max'].default_value = wear[1]
        if nd.type == 'TEX_NOISE': nd.inputs['Scale'].default_value = noise_scale
    return o


def gable_prism(K, x0, x1, y0, y1, z0, h, m, axis='X', name='gable', bevel=0.05):
    """A solid gable (a triangular prism): along `axis`, eaves at z0 on both long sides, the ridge h above."""
    bm = bmesh.new()
    if axis == 'X':
        ym = (y0 + y1) / 2; prof = [(y0, z0), (y1, z0), (ym, z0 + h)]
        A = [bm.verts.new((x0, y, z)) for y, z in prof]; Bv = [bm.verts.new((x1, y, z)) for y, z in prof]
    else:
        xm = (x0 + x1) / 2; prof = [(x0, z0), (x1, z0), (xm, z0 + h)]
        A = [bm.verts.new((x, y0, z)) for x, z in prof]; Bv = [bm.verts.new((x, y1, z)) for x, z in prof]
    bm.faces.new(A); bm.faces.new(list(reversed(Bv)))
    for i in range(3): bm.faces.new((A[i], A[(i + 1) % 3], Bv[(i + 1) % 3], Bv[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return K._obj(bm, name, m, bevel)


def slope_sheet(K, p0, p1, width_axis, x0, x1, t, m, name='roofsheet', bevel=0.03):
    """A roof sheet of thickness t from the line at p0 to the line at p1 (each (a, z) across the slope), spanning x0..x1 along
    width_axis ('X' or 'Y')."""
    (a0, z0), (a1, z1) = p0, p1; L = math.hypot(a1 - a0, z1 - z0); ang = math.atan2(z1 - z0, a1 - a0)
    if width_axis == 'X':
        return K.box(((x0 + x1) / 2, (a0 + a1) / 2, (z0 + z1) / 2 + t / 2), (x1 - x0, L, t), m, rx=ang, bevel=bevel, name=name)
    return K.box(((a0 + a1) / 2, (x0 + x1) / 2, (z0 + z1) / 2 + t / 2), (L, x1 - x0, t), m, ry=-ang, bevel=bevel, name=name)


def lamp_glow(K, c, r, col='#ff3020', name='avn'):
    return sphere(K, c, r, K.mat(name, col, 'lamp'), seg=12, rings=6)


def bollard(K, M, x, y, z=1.0, h=2.4):
    K.cyl((x, y, z + h / 2), 0.42, h, M.yel, 'Z', seg=14)
    for dz in (0.35, 0.7): K.cyl((x, y, z + h * dz), 0.44, 0.35, M.blk, 'Z', seg=14, bevel=0)
    K.cyl((x, y, z + h + 0.05), 0.3, 0.1, M.steeld, 'Z', seg=12, bevel=0)


def crate(K, c, size, m, band, rz=0.0):
    x, y, z = c; K.box((x, y, z + size[2] / 2), size, m, rz=rz, bevel=0.1)
    K.box((x, y, z + size[2] * 0.82), (size[0] + 0.08, size[1] + 0.08, 0.14), band, rz=rz, bevel=0)
    K.box((x, y, z + size[2] * 0.18), (size[0] + 0.08, size[1] + 0.08, 0.14), band, rz=rz, bevel=0)


def ac_unit(K, M, c, normal, w=3.0, h=2.0, d=1.4):
    """A packaged air unit on a wall or roof: a cabinet, louvres facing `normal`, a fan grille on top."""
    n = Vector(normal); x, y, z = c; rz = math.atan2(n.y, n.x)
    hv = K.mat('al_hvac', '#8a9090', 'metal')
    K.box((x, y, z + h / 2), (d, w, h), hv, rz=rz, bevel=0.08)
    for k in range(5):
        p = Vector((x, y, z + 0.3 + k * (h - 0.6) / 4)) + n * (d / 2 + 0.02)
        K.box(tuple(p), (0.06, w * 0.86, 0.12), M.steeld, rz=rz, bevel=0)
    K.cyl((x, y, z + h + 0.03), min(w, d) * 0.38, 0.06, M.dark, 'Z', seg=20, bevel=0)


def geodesic_dome(K, c, rx, rz_, m_panels, m_seam, freq=3, seam=0.09, seed=1):
    """A radome: a geodesic icosphere cut at its equator and scaled to (rx, rx, rz_), its panels in a few close tones (a
    material each, chosen per face), the panel seams a slightly proud wireframe."""
    rnd = random.Random(seed); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=freq, radius=1.0)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.02], context='VERTS')
    for v in bm.verts:
        if v.co.z < 0.0: v.co.z = 0.0
        v.co = Vector((c[0] + v.co.x * rx, c[1] + v.co.y * rx, c[2] + v.co.z * rz_))
    for f in bm.faces: f.material_index = rnd.randrange(len(m_panels)); f.smooth = False
    me = bpy.data.meshes.new('radome'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('radome', me); bpy.context.scene.collection.objects.link(o); o.parent = K.parent
    for mm in m_panels: me.materials.append(mm)
    K.objs.append(o)
    w = bpy.data.objects.new('radome_seams', me.copy()); bpy.context.scene.collection.objects.link(w); w.parent = K.parent
    w.data.materials.clear(); w.data.materials.append(m_seam)
    wf = w.modifiers.new('wf', 'WIREFRAME'); wf.thickness = seam; wf.use_even_offset = True; wf.use_boundary = True; wf.offset = 1.0
    K.objs.append(w); return o


def dish(K, c, r, depth, facing, m, m_back, name='dish'):
    """A parabolic reflector of radius r, `depth` deep, its open face toward `facing` (a vector), with a rim and a feed on struts."""
    f = Vector(facing).normalized(); q = f.to_track_quat('Z', 'Y').to_matrix().to_4x4(); T = Matrix.Translation(Vector(c)) @ q
    bm = bmesh.new(); NR, NA = 10, 48; rows = []
    centre = bm.verts.new(T @ Vector((0, 0, 0)))
    for i in range(1, NR + 1):
        rr = r * i / NR; z = depth * (rr / r) ** 2
        rows.append([bm.verts.new(T @ Vector((rr * math.cos(2 * math.pi * j / NA), rr * math.sin(2 * math.pi * j / NA), z))) for j in range(NA)])
    for j in range(NA): ff = bm.faces.new((centre, rows[0][j], rows[0][(j + 1) % NA])); ff.smooth = True
    for i in range(NR - 1):
        for j in range(NA): ff = bm.faces.new((rows[i][j], rows[i][(j + 1) % NA], rows[i + 1][(j + 1) % NA], rows[i + 1][j])); ff.smooth = True
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    K._obj(bm, name, m, bevel=0)   # (one surface: Cycles shades both sides)
    torus(K, (0, 0, 0), r, 0.12, m_back, seg=40, rseg=6, F=T @ Matrix.Translation((0, 0, depth)))
    feed = T @ Vector((0, 0, depth + r * 0.55))
    for k in range(3):
        a = 2 * math.pi * k / 3 + 0.5; K.rod(T @ Vector((r * 0.95 * math.cos(a), r * 0.95 * math.sin(a), depth)), feed, 0.05, m_back)
    K.cyl((0, 0, 0), 0.22, 0.6, m_back, 'Z', seg=12, F=Matrix.Translation(feed) @ q)
    K.cyl((0, 0, 0), r * 0.18, 0.5, m_back, 'Z', seg=16, F=T @ Matrix.Translation((0, 0, -0.1)))   # the hub behind


def lattice_mast(K, x, y, z0, z1, w, m, legs=3, step=2.0):
    """A braced lattice mast: `legs` legs on a circle of radius w, rings and zig-zag braces every `step`."""
    P = lambda k, z: (x + w * math.cos(2 * math.pi * k / legs + 0.3), y + w * math.sin(2 * math.pi * k / legs + 0.3), z)
    for k in range(legs): K.rod(P(k, z0), P(k, z1), 0.09, m)
    n = max(1, int((z1 - z0) / step))
    for i in range(n):
        za, zb = z0 + (z1 - z0) * i / n, z0 + (z1 - z0) * (i + 1) / n
        for k in range(legs):
            K.rod(P(k, za), P((k + 1) % legs, zb), 0.04, m); K.rod(P(k, zb), P((k + 1) % legs, zb), 0.045, m)


DETAIL = {}

# ======================================================================================================================
# Radar Dome (STRUCTURES.dome): the pad 48 x 48. The block x 4..44, y 10..44 to z 12, the blue roof edge 12..13; windows along
# the front (y 44) at z 5..7 (x 6, 12, 18, 24 and 42), the steel door x 30..38 to 9; the radome (22, 26) on the roof, 15 across
# and 13 high, its panel seams; the mast at (40, 14) from the roof to 30, the dish at 31, the red light at 35.
# ======================================================================================================================
def detail_allies_dome(root, objs):
    A = _b25(); mirror(root); K = Kit(root, 'allies'); M = A.allied_mats(K); rnd = random.Random(5)
    A.plinth(K, M, 0, 0, 48, 48, 1.0)
    A.concrete_block(K, M, 4, 10, 44, 44, 1.0, 3.6, 12.0, batter=1.4)
    for x in (4.0, 16.0, 28.0, 40.0): A.bx(K, x - 0.6 if x > 4 else 3.6, 43.9, 3.4, x + 0.6 if x > 4 else 4.8, 44.5, 12.0, M.wall2, bevel=0.06)   # pilasters
    for y in (10.0, 22.0, 34.0): A.bx(K, 43.9, y - 0.6 if y > 10 else 9.6, 3.4, 44.5, y + 0.6 if y > 10 else 10.8, 12.0, M.wall2, bevel=0.06)
    A.bx(K, 43.9, 43.4, 3.4, 44.5, 44.5, 12.0, M.wall2, bevel=0.06)
    A.band(K, M.blue, 4, 10, 44, 44, 9.8, 12.0, d=0.62); A.band(K, M.bdark, 4, 10, 44, 44, 9.5, 9.8, d=0.66)
    A.bx(K, 3.2, 9.2, 12.0, 44.8, 44.8, 12.7, M.cap, bevel=0.12)
    A.bx(K, 3.1, 9.1, 12.7, 44.9, 44.9, 13.0, M.blue, bevel=0.06)            # the blue roof edge (the game's pal.main layer)
    A.bx(K, 4.0, 10.0, 12.9, 44.0, 44.0, 13.05, grid_mat('#5b5a55', 'rd_roof', cell=6.0, k_age=1.5), bevel=0)
    railing(K, [(3.5, 9.5), (44.5, 9.5), (44.5, 44.5), (3.5, 44.5)], 13.0, M.yel, h=1.1, step=3.0, closed=True)
    # the front: a row of windows, the steel double door under a canopy with the blue plate and the star, lamps
    for x in (7.0, 13.0, 19.0, 25.0, 41.6): A.window(K, (x, 44.0, 6.2), (0, 1, 0), 2.0, 2.2, M.gl, M.frame, sill=M.cap, lit=M.lit)
    A.bx(K, 30.0, 43.7, 1.0, 38.0, 44.05, 9.0, M.steeld, bevel=0.03)
    for x in (31.9, 36.1):
        A.bx(K, x - 1.8, 43.95, 1.2, x + 1.8, 44.15, 8.6, M.steel2, bevel=0.03)
        for z in (2.6, 6.2): A.bx(K, x - 1.3, 44.1, z - 1.0, x + 1.3, 44.22, z + 1.0, M.steeld, bevel=0.03)
    A.bx(K, 33.95, 44.0, 1.2, 34.05, 44.25, 8.6, M.dark, bevel=0)
    for x in (33.5, 34.5): K.cyl((x, 44.3, 4.6), 0.11, 0.3, M.brass, 'Y', seg=8, bevel=0)
    A.bx(K, 29.2, 44.0, 9.0, 38.8, 46.8, 9.5, M.steeld, bevel=0.05)
    for x in (29.6, 38.4): K.rod((x, 46.6, 9.0), (x, 44.0, 11.4), 0.09, M.dark)
    A.bx(K, 31.0, 44.4, 1.0, 37.0, 47.5, 1.4, M.cap, bevel=0.06)
    A.star(K, (12.0, 44.66, 10.9), (0, 1, 0), 1.9); A.star(K, (44.66, 18.0, 10.9), (1, 0, 0), 1.9)
    A.flood(K, M, (29.0, 44.2, 8.0), (0, 1, 0), 0.8); A.flood(K, M, (39.0, 44.2, 8.0), (0, 1, 0), 0.8)
    for x in (4.6, 43.4): K.rod((x, 44.7, 12.6), (x, 44.7, 1.4), 0.22, M.galv)
    # the east face: a ladder to the roof, an equipment cabinet, the air units, the cable riser to the mast, a louvred vent
    ladder(K, (44.65, 28.0, 1.0), (44.65, 28.0, 14.0), M.dark, w=1.0, normal=(1, 0, 0), cage=True)
    for y in (13.5, 39.0): ac_unit(K, M, (45.3, y, 1.0), (1, 0, 0), w=3.2, h=2.2, d=1.4)
    A.bx(K, 44.0, 31.0, 1.0, 45.4, 35.0, 5.6, M.green, bevel=0.06); A.bx(K, 45.38, 31.3, 1.4, 45.45, 34.7, 5.2, M.dark, bevel=0)
    _b25().mdecal(K, hazard_rgba(), 'rd_haz', (45.5, 33.0, 4.6), (1, 0, 0), 1.1)
    K.rod((44.75, 15.0, 2.0), (44.75, 15.0, 13.2), 0.28, M.galv); K.rod((44.75, 15.5, 2.0), (44.75, 15.5, 13.2), 0.18, M.dark)
    A.bx(K, 43.9, 23.0, 5.0, 44.35, 26.0, 7.6, M.steeld, bevel=0.03)
    for z in (5.4, 6.1, 6.8): A.bx(K, 44.25, 23.2, z, 44.5, 25.8, z + 0.25, M.dark, bevel=0)
    for y in (38.0, 42.0): A.window(K, (44.0, y, 6.2), (1, 0, 0), 2.0, 2.2, M.gl, M.frame, sill=M.cap, lit=M.lit)
    # the radome: a ring beam and a drum on the roof, the geodesic shell of off-white panels, the seams, a service hatch, a rain
    # skirt; a hint of the antenna's glow at the top vent
    K.cyl((22.0, 26.0, 13.6), 16.0, 1.2, M.cap, 'Z', seg=72); K.cyl((22.0, 26.0, 14.8), 15.4, 1.4, K.mat('rd_drum', '#c9c6bb', 'paint'), 'Z', seg=72)
    for k in range(24):
        a = 2 * math.pi * k / 24; K.box((22 + 15.5 * math.cos(a), 26 + 15.5 * math.sin(a), 14.8), (0.3, 0.5, 1.5), M.steeld, rz=a, bevel=0.02)
    pan = [K.mat('rd_pan%d' % i, c, 'paint', k_age=0.8) for i, c in enumerate(('#dcdad2', '#d3d0c6', '#cbc8bd', '#e0ded7'))]
    geodesic_dome(K, (22.0, 26.0, 15.5), 15.0, 12.6, pan, K.mat('rd_seam', '#b7b4aa', 'paint'), freq=3, seam=0.12)
    torus(K, (22.0, 26.0, 15.55), 15.05, 0.22, M.steeld, seg=72, rseg=8)
    A.bx(K, 22.0 + 14.2 * math.cos(0.75) - 1.0, 26.0 + 14.2 * math.sin(0.75) - 1.0, 15.4, 22.0 + 14.2 * math.cos(0.75) + 1.0, 26.0 + 14.2 * math.sin(0.75) + 1.0, 17.6, M.steel2, bevel=0.05)
    sphere(K, (22.0, 26.0, 28.05), 0.8, M.steeld, seg=20, rings=10, scale=(1, 1, 0.4)); lamp_glow(K, (22.0, 26.0, 28.5), 0.25)
    # the mast and dish (the game's (40, 14)): a lattice mast from the roof, a platform, the dish facing the front, the red light
    A.bx(K, 37.6, 11.6, 13.0, 42.4, 16.4, 13.8, M.cap, bevel=0.08)
    lattice_mast(K, 40.0, 14.0, 13.8, 27.0, 1.3, M.galv, legs=3, step=2.2)
    K.cyl((40.0, 14.0, 27.2), 2.2, 0.3, M.steeld, 'Z', seg=24, bevel=0); railing(K, ring_pts((40.0, 14.0), 2.1, 10), 27.35, M.yel, h=0.9, step=3, closed=True)
    K.cyl((40.0, 14.0, 28.6), 0.6, 2.4, M.steel2, 'Z', seg=16)
    dish(K, (40.0, 14.6, 31.6), 3.8, 1.3, (0.35, 1.0, 0.22), K.mat('rd_dish', '#d8d6ce', 'paint'), M.steeld)
    K.rod((40.0, 13.2, 29.6), (40.0, 13.2, 35.0), 0.09, M.galv); lamp_glow(K, (40.0, 13.2, 35.2), 0.32)
    cable(K, [(40.0, 14.0, 13.8), (44.4, 15.2, 13.3)], 0.12, M.blk, sag=0.2)
    pipe_run(K, [(30.0, 18.0, 13.25), (36.5, 15.0, 13.25)], 0.2, M.dark, elbow=False)
    # roof furniture: a hatch, vent pipes, an air unit
    A.bx(K, 6.0, 40.0, 13.0, 9.0, 42.6, 13.6, M.steeld, bevel=0.05)
    for (x, y) in ((40.5, 40.0), (41.5, 36.0)): K.cyl((x, y, 13.9), 0.3, 1.8, M.galv, 'Z', seg=12); K.cyl((x, y, 14.9), 0.5, 0.25, M.steeld, 'Z', seg=12, r2=0.28)
    ac_unit(K, M, (40.0, 24.0, 13.0), (1, 0, 0), w=3.4, h=1.8, d=2.4)
    # around the block: a standby generator on a skid with its exhaust, drums, a bollard pair, a cable trench cover
    A.bx(K, 45.6, 2.0, 1.0, 47.2, 8.0, 1.3, M.steeld, bevel=0.03)
    A.bx(K, 38.5, 1.8, 1.0, 46.5, 7.6, 1.4, M.steeld, bevel=0.04)
    A.bx(K, 39.0, 2.2, 1.4, 46.0, 7.2, 5.0, K.mat('rd_gen', '#4c5a3e', 'paint', k_age=1.3), bevel=0.15)
    for k in range(6): A.bx(K, 46.0, 2.6 + k * 0.75, 1.8, 46.08, 2.9 + k * 0.75, 4.6, M.dark, bevel=0)
    K.rod((40.0, 4.7, 5.0), (40.0, 4.7, 7.4), 0.25, M.steel2); K.cyl((40.0, 4.7, 7.5), 0.34, 0.3, M.dark, 'Z', seg=12)
    cable(K, [(42.0, 7.2, 2.0), (44.0, 10.0, 1.4)], 0.14, M.blk, sag=0.1)
    for (x, y) in ((2.0, 46.0), (3.7, 46.4)): drum(K, (x, y, 1.0), K.mat('al_drum', '#3d5a74', 'paint'), M.dark, r=0.75, h=2.3)
    for x in (28.6, 39.4): bollard(K, M, x, 46.6)
    for k in range(5): A.bx(K, 45.2, 22.0 + k * 2.2, 0.98, 46.8, 24.0 + k * 2.2, 1.12, M.steeld, bevel=0.02)
    return K.objs
DETAIL['allies_dome'] = detail_allies_dome


# ======================================================================================================================
# Service Depot (STRUCTURES.depot): the pad 72 x 48. The repair shed x 14..58, y 2..40 to z 18 under a low gable roof (ridge
# along y at x 36, to 25) in the side's colour with dark laps every 6; the open door x 24..48 on the front (y 40) to 14 under a
# steel lintel, hazard posts either side (x 21..24, 48..51) to 16; the gantry crane over the door: legs x 18..20 and 54..56 at
# y 40..42 to 28, the yellow beam 28..30, the hook block at x 34..38, z 20..22; the parts store x 2..12, y 4..20 to 9 under a
# blue roof, olive crates by it; the fuel tank at (65, 12), r 5, to 14, a blue walkway on it; the control booth x 62..70,
# y 26..40 to 12, glazed on the front, a red light on its roof.
# ======================================================================================================================
def detail_allies_depot(root, objs):
    A = _b25(); mirror(root); K = Kit(root, 'allies'); M = A.allied_mats(K); rnd = random.Random(7)
    A.plinth(K, M, 0, 0, 72, 48, 1.0)
    # the shed: a footing, precast walls, the door cut through the front into a bay 13 deep
    foot = A.frustum(K, (13.0, 1.0, 59.0, 41.0), (14.0, 2.0, 58.0, 40.0), 1.0, 3.2, M.footing, name='footing')
    wall = A.bx(K, 14.0, 2.0, 3.1, 58.0, 40.0, 18.0, M.wall, bevel=0.1, name='wall')
    cutter = A.bx(K, 24.0, 27.0, 0.9, 48.0, 42.0, 14.0, K.mat('cutter', '#ff00ff', 'metal'), bevel=0); K.objs.remove(cutter)
    A.cut(wall, [cutter]); A.cut(foot, [cutter])
    for (x0, x1) in ((13.6, 14.6), (22.6, 24.0), (48.0, 49.4), (57.4, 58.4)): A.bx(K, x0, 39.8, 3.0, x1, 40.5, 18.0, M.wall2, bevel=0.06)   # pilasters
    for y in (2.0, 14.0, 26.0, 39.5): A.bx(K, 57.8, y - 0.5 if y > 2 else 1.6, 3.0, 58.5, y + 0.5 if y < 39 else 40.5, 18.0, M.wall2, bevel=0.06)
    A.band(K, M.bdark, 14, 2, 58, 40, 16.6, 17.0, d=0.5)
    # the roof: blue corrugated cladding on the gable ends, two sheets, laps every 6 (the game's dark lines), ridge cap, gutters
    clad = make_mat(lin('#5b7fb0'), 'dp_clad', 'paint', is_team=True, corrugate='X', k_age=1.2)
    for y in (2.0, 40.0):
        gable_prism(K, 14.0, 58.0, y - 0.25, y + 0.25, 18.0, 7.0, clad, axis='Y', name='gable', bevel=0.03)
    roofm = make_mat(lin('#5677a4'), 'dp_roof', 'paint', is_team=True, corrugate='Y', k_age=2.2)
    sl = 7.0 / 22.0
    for (xa, xb) in ((13.0, 36.0), (59.0, 36.0)):
        slope_sheet(K, (xa, 17.7), (xb, 25.05), 'Y', 1.0, 41.0, 0.32, roofm)
        for k in range(1, 4):
            x = 36.0 + (xa - 36.0) * k / 4; z = 25.05 + (17.7 - 25.05) * k / 4
            K.box((x, 21.0, z + 0.42), (0.35, 40.0, 0.1), M.bdark, ry=-math.atan2(25.05 - 17.7, 36.0 - xa), bevel=0)
    K.box((36.0, 21.0, 25.45), (1.4, 40.4, 0.35), M.steeld, bevel=0.05)
    for x in (13.2, 58.8): K.cyl((x, 21.0, 17.5), 0.3, 40.0, M.galv, 'Y', seg=12)
    for (x, y) in ((58.8, 40.6), (13.2, 40.6), (58.8, 1.4)): K.rod((x, y, 17.5), (x, y, 1.3), 0.24, M.galv)
    for (x, y) in ((28.0, 14.0), (44.0, 28.0)):
        z = 25.05 - abs(x - 36.0) * sl
        K.cyl((x, y, z + 0.9), 0.9, 1.8, M.steel2, 'Z', seg=20); K.cyl((x, y, z + 1.95), 1.3, 0.3, M.steeld, 'Z', seg=20, r2=0.5)
    A.star(K, (36.0, 40.3, 20.6), (0, 1, 0), 2.2)
    # the bay: a lintel, the rolled-up door's drum, the hazard posts, inside a lift with a vehicle's wheel ramps, benches, a tool
    # wall, lamps (lit), a chain hoist; oil on the floor
    A.bx(K, 23.4, 39.6, 14.0, 48.6, 40.6, 15.2, M.steeld, bevel=0.06)
    bolt_row(K, (24.0, 40.62, 14.6), (48.0, 40.62, 14.6), 16, M.dark, r=0.1)
    K.cyl((36.0, 39.2, 13.2), 0.75, 24.0, M.steel2, 'X', seg=20)
    for x in (21.0, 48.0):
        for k in range(15): A.bx(K, x, 39.8, 1.0 + k, x + 3.0, 41.2, 2.0 + k, M.haz if k % 2 == 0 else M.blk, bevel=0.03)
    inner = K.mat('dp_inner', '#6a675f', 'wall', k_age=1.6)
    A.bx(K, 24.05, 27.0, 1.0, 47.95, 27.3, 13.9, inner, bevel=0)
    for x in (24.05, 47.65): A.bx(K, x, 27.0, 1.0, x + 0.3, 39.6, 13.9, inner, bevel=0)
    A.bx(K, 24.05, 27.0, 13.7, 47.95, 39.6, 14.0, K.mat('dp_ceil', '#2a2926', 'metal'), bevel=0)
    for x in (30.0, 42.0):
        for dx in (-3.2, 3.2): A.bx(K, x + dx - 0.6, 29.5, 1.0, x + dx + 0.6, 30.7, 7.0, M.yel, bevel=0.05)
    A.bx(K, 25.6, 29.4, 6.6, 46.4, 30.8, 7.2, M.yel, bevel=0.05)
    for x in (30.0, 42.0):
        for dy in (0.0,): A.bx(K, x - 3.2, 30.6, 2.2, x + 3.2, 38.0, 2.6, M.steeld, bevel=0.04)
    for x in (26.0, 46.0): A.bx(K, x - 1.2, 27.3, 1.0, x + 1.2, 29.0, 4.2, K.mat('dp_bench', '#8a2a22', 'paint'), bevel=0.06)
    A.bx(K, 31.0, 27.3, 4.5, 41.0, 27.4, 9.5, K.mat('dp_board', '#5a5e52', 'paint'), bevel=0)
    for k in range(14): K.box((31.6 + k * 0.68, 27.45, rnd.uniform(5.8, 8.6)), (0.18, 0.1, rnd.uniform(0.8, 1.8)), M.steel2, bevel=0)
    glowm = K.mat('dp_lamp', '#ffe2b0', 'lamp')
    for x in (30.0, 42.0):
        K.rod((x, 33.0, 13.7), (x, 33.0, 12.0), 0.05, M.dark); K.cyl((x, 33.0, 11.8), 0.9, 0.4, M.dark, 'Z', seg=16, r2=0.4); K.cyl((x, 33.0, 11.58), 0.7, 0.05, glowm, 'Z', seg=16, bevel=0)
        A.point_light(K, (x, 33.0, 10.8), 420.0, '#ffd8a0', radius=0.6)
    A.bx(K, 24.2, 27.0, 0.98, 47.8, 40.0, 1.04, K.mat('dp_floor', '#55534c', 'ground', k_age=1.8), bevel=0)
    # the apron in front of the bay: hazard edges, a painted repair box, a drain, oil stains
    A.bx(K, 22.0, 40.6, 0.98, 50.0, 47.6, 1.06, M.padd, bevel=0)
    from bldg24 import stripes
    stripes(K, (36.0, 47.2, 1.1), (28.0, 0.7, 0.05), 0.0, M.yel, M.blk, n=14)
    for x in (22.4, 49.6): stripes(K, (x, 44.1, 1.1), (6.8, 0.7, 0.05), math.pi / 2, M.yel, M.blk, n=4)
    for (c, sz) in (((36.0, 41.4, 1.09), (20.0, 0.25, 0.03)), ((36.0, 46.2, 1.09), (20.0, 0.25, 0.03)), ((26.1, 43.8, 1.09), (0.25, 5.0, 0.03)), ((45.9, 43.8, 1.09), (0.25, 5.0, 0.03))):
        K.box(c, sz, M.white, bevel=0)
    A.bx(K, 34.0, 43.4, 1.0, 38.0, 44.2, 1.12, M.dark, bevel=0)
    for k in range(8): A.bx(K, 34.2 + k * 0.48, 43.45, 1.1, 34.35 + k * 0.48, 44.15, 1.14, M.steel2, bevel=0)
    stain = K.mat('dp_stain', '#26231e', 'ground')
    for _ in range(7):
        x, y = rnd.uniform(27, 45), rnd.uniform(30, 46); K.cyl((x, y, 1.09), rnd.uniform(0.5, 1.4), 0.02, stain, 'Z', seg=16, bevel=0)
    # the gantry crane: braced yellow legs on base plates, the box girder with stiffeners and end stops, the trolley and hoist,
    # cables to the hook block, hazard-striped ends
    for x in (19.0, 55.0):
        A.bx(K, x - 1.6, 39.4, 1.0, x + 1.6, 42.6, 1.5, M.steeld, bevel=0.04)
        A.bx(K, x - 1.0, 40.0, 1.5, x + 1.0, 42.0, 28.0, M.yel, bevel=0.08)
        for z in range(4, 27, 4): A.bx(K, x - 1.05, 40.6, z, x + 1.05, 41.4, z + 0.25, K.mat('dp_yeld', '#a08020', 'paint'), bevel=0)
        sgn = 1 if x < 36 else -1
        K.rod((x + sgn * 1.0, 41.0, 23.0), (x + sgn * 5.0, 41.0, 27.9), 0.18, M.yel)
        bolt_row(K, (x - 1.3, 42.62, 1.3), (x + 1.3, 42.62, 1.3), 4, M.dark, r=0.12)
    A.bx(K, 17.6, 39.8, 28.0, 56.4, 43.2, 30.4, M.yel, bevel=0.08)
    for x in range(20, 56, 3): A.bx(K, x - 0.1, 43.2, 28.2, x + 0.1, 43.35, 30.2, K.mat('dp_yeld', '#a08020', 'paint'), bevel=0)
    for x in (17.6, 56.4):
        for k in range(4): A.bx(K, x - 0.02 if x < 30 else x - 0.02, 39.8 + k * 0.85, 28.0, x + 0.02, 40.65 + k * 0.85, 30.4, M.blk if k % 2 else M.yel, bevel=0)
    A.bx(K, 33.6, 40.2, 26.0, 38.4, 42.8, 28.0, M.steeld, bevel=0.08)
    K.cyl((36.0, 41.5, 26.8), 0.8, 3.6, M.steel2, 'X', seg=16)
    for dx in (-0.5, 0.5): K.rod((36.0 + dx, 41.5, 26.0), (36.0 + dx, 41.5, 22.0), 0.06, M.dark)
    A.bx(K, 34.6, 40.6, 20.6, 37.4, 42.4, 22.0, M.yel, bevel=0.06); A.bx(K, 35.2, 40.8, 20.2, 36.8, 42.2, 20.6, M.steeld, bevel=0.03)
    torus(K, (36.0, 41.5, 19.2), 0.7, 0.18, M.steeld, seg=20, rseg=8, F=Matrix.Translation((36.0, 41.5, 19.2)) @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Translation((-36.0, -41.5, -19.2)))
    A.flood(K, M, (20.0, 42.1, 26.0), (0, 1, 0), 0.8); A.flood(K, M, (52.0, 42.1, 26.0), (0, 1, 0), 0.8)
    # the parts store: darker precast, a blue roof with a lip, a roller shutter and a lamp on its front, a window
    A.bx(K, 2.0, 4.0, 1.0, 12.0, 20.0, 9.0, A.panels(make_mat(lin('#837d71'), 'dp_store', 'wall', k_age=1.5)), bevel=0.1)
    A.bx(K, 1.4, 3.4, 9.0, 12.6, 20.6, 9.6, M.cap, bevel=0.08); A.bx(K, 1.3, 3.3, 9.6, 12.7, 20.7, 10.2, M.blue, bevel=0.06)
    for z in range(1, 7): A.bx(K, 3.6, 19.95, z, 10.4, 20.12, z + 0.85, M.steel2 if z % 2 else M.steeld, bevel=0.03)
    A.bx(K, 3.2, 19.9, 7.0, 10.8, 20.6, 7.6, M.steeld, bevel=0.04)
    A.flood(K, M, (7.0, 20.1, 8.4), (0, 1, 0), 0.7)
    A.window(K, (12.0, 9.0, 6.0), (1, 0, 0), 2.2, 1.6, M.gl, M.frame, sill=M.cap, lit=M.lit)
    for (x, y, rz) in ((3.0 + 2, 24.0 + 2, 0.05), (3.0 + 2, 31.0 + 2, -0.08), (8.0 + 2, 27.0 + 2, 0.1)):
        crate(K, (x, y, 1.0), (3.8, 3.8, 3.8), M.olive2, M.steeld, rz=rz)
    crate(K, (5.0, 26.0, 4.8), (2.6, 2.4, 2.0), M.wood, M.steeld, rz=0.3)
    # the fuel tank: a bund ring, the vertical tank, the blue walkway across its roof with a rail, a caged ladder, pipe to the bay
    K.cyl((65.0, 12.0, 1.5), 6.6, 1.0, M.cap, 'Z', seg=56); K.cyl((65.0, 12.0, 1.9), 6.0, 0.4, M.padd, 'Z', seg=56, bevel=0)
    tk = make_mat(lin('#8c9294'), 'dp_tank', 'paint', k_age=1.5)
    K.cyl((65.0, 12.0, 7.5), 5.0, 13.0, tk, 'Z', seg=56); sphere(K, (65.0, 12.0, 14.0), 5.0, tk, seg=56, rings=24, scale=(1, 1, 0.16))
    for z in (4.0, 7.5, 11.0): K.cyl((65.0, 12.0, z), 5.05, 0.16, M.steeld, 'Z', seg=56, bevel=0)
    A.bx(K, 60.0, 10.6, 14.6, 70.0, 13.4, 15.0, M.blue, bevel=0.04)
    railing(K, [(60.2, 13.3), (69.8, 13.3)], 15.0, M.yel, h=1.0, step=2.4)
    ladder(K, (70.15, 12.0, 2.0), (70.15, 12.0, 15.0), M.dark, w=0.9, normal=(1, 0, 0), cage=True)
    pipe_run(K, [(65.0, 17.0, 2.6), (65.0, 22.0, 2.6), (59.0, 22.0, 2.6)], 0.3, M.steel2, flange=M.steeld)
    handwheel(K, (65.0, 18.5, 3.6), 0.5, M.red, 'Y')
    _b25().mdecal(K, hazard_rgba(), 'dp_haz', (67.2, 16.75, 6.0), (0.4, 0.92, 0), 1.4)
    # the control booth: precast, glazed front (lit), a door on its east side, the red beacon, an air unit and an aerial
    A.bx(K, 62.0, 26.0, 1.0, 70.0, 40.0, 12.0, M.wall2, bevel=0.1)
    A.bx(K, 61.6, 25.6, 12.0, 70.4, 40.4, 12.6, M.cap, bevel=0.08); A.band(K, M.blue, 62, 26, 70, 40, 10.6, 12.0, d=0.12)
    A.window(K, (66.0, 40.0, 7.3), (0, 1, 0), 7.0, 4.4, M.gl, M.frame, sill=M.cap, mull=2, lit=M.lit)
    A.bx(K, 69.95, 29.0, 1.0, 70.15, 32.0, 8.0, M.steeld, bevel=0.03); K.cyl((70.2, 31.4, 4.6), 0.1, 0.3, M.brass, 'X', seg=8, bevel=0)
    A.window(K, (70.0, 36.0, 7.3), (1, 0, 0), 3.0, 2.4, M.gl, M.frame, sill=M.cap, lit=M.lit)
    K.cyl((66.0, 33.0, 13.0), 0.7, 0.8, M.steeld, 'Z', seg=16); K.cyl((66.0, 33.0, 13.8), 0.55, 0.8, K.mat('dp_beacon', '#ff4a30', 'lamp'), 'Z', seg=16)
    ac_unit(K, M, (64.0, 29.0, 12.6), (1, 0, 0), w=2.4, h=1.3, d=2.0)
    K.rod((69.0, 27.0, 12.6), (69.0, 27.0, 19.0), 0.06, M.galv)
    # around the shed: a compressor and hose reel by the bay, a tyre stack, jerry cans, drums, bollards at the booth
    A.bx(K, 51.5, 41.0, 1.0, 55.0, 43.6, 3.6, K.mat('dp_comp', '#3d5a74', 'paint'), bevel=0.12)
    K.cyl((53.25, 42.3, 4.1), 0.9, 2.8, M.steel2, 'X', seg=16)
    torus(K, (57.6, 40.6, 5.0), 0.8, 0.25, M.rub, seg=24, rseg=8, F=Matrix.Translation((57.6, 40.6, 5.0)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Translation((-57.6, -40.6, -5.0)))
    for k in range(4): torus(K, (60.0, 44.5, 1.4 + k * 0.62), 1.1, 0.32, M.rub, seg=28, rseg=10)
    for k in range(3): A.bx(K, 15.0 + k * 1.1, 41.0, 1.0, 15.9 + k * 1.1, 42.4, 2.6, K.mat('dp_jerry', '#4c5235', 'paint'), bevel=0.08)
    for (x, y) in ((59.6, 37.4), (60.2, 35.6)): drum(K, (x, y, 1.0), K.mat('al_drum', '#3d5a74', 'paint'), M.dark, r=0.75, h=2.3)
    for x in (62.6, 69.4): bollard(K, M, x, 41.6)
    return K.objs
DETAIL['allies_depot'] = detail_allies_depot


# ======================================================================================================================
# Advanced Power Plant (STRUCTURES.apower, Allied): the pad 72 x 72. A big coal-fired station: the brick boiler house x 3..50,
# y 32..68 to z 20 under a pitched roof in the side's colour (ridge along x at y 50, 7 high, dark seams every 5), the glazed
# clerestory x 10..44, y 46..54, z 27..31 under a dark cap; tall windows along the front (y 68) at x 6, 12 .. 42, z 4..17; two
# dust filters behind (x 8..22 and 28..42, y 18..31, to 14), ribbed; the brick stacks at (15, 9) and (35, 9), r 4.4, to 50,
# sooty at the top, flues from the filters; the coal yard: heaps at (62, 20) and (62, 44), the track x 52..71, y 30..34, the
# conveyor gantry (legs at x 55, y 26 / 40, the gallery x 48..66, y 31..34, z 18..20) into the hall; the transformers x 54..70,
# y 56..70 to 7 with bushings at (58, 63) and (66, 63).
# ======================================================================================================================
def detail_allies_apower(root, objs):
    A = _b25(); mirror(root); K = Kit(root, 'allies'); M = A.allied_mats(K); rnd = random.Random(9)
    A.plinth(K, M, 0, 0, 72, 72, 1.0)
    brk = brick(make_mat(lin('#8a4b3a'), 'ap_brick', 'wall', k_age=1.4, soot=(15.5, 21.0)), 1.15, mortar='#6a5a4c')
    brk2 = brick(make_mat(lin('#7e4434'), 'ap_brick2', 'wall', k_age=1.6), 1.15, mortar='#6a5a4c')
    # the boiler house: a concrete base course, brick walls, piers between the windows, a stone string course and cornice
    A.bx(K, 2.6, 31.6, 1.0, 50.4, 68.4, 3.0, M.footing, bevel=0.1)
    A.bx(K, 3.0, 32.0, 2.9, 50.0, 68.0, 20.0, brk, bevel=0.08, name='hall')
    for x in list(range(4, 48, 6)) + [49.0]:
        A.bx(K, x - 0.7 if x < 49 else 48.6, 67.9, 3.0, x + 0.7 if x < 49 else 50.4, 68.7, 19.0, brk2, bevel=0.06)
    for y in range(36, 68, 6): A.bx(K, 49.9, y - 0.7, 3.0, 50.7, y + 0.7, 19.0, brk2, bevel=0.06)
    A.band(K, M.cap, 3, 32, 50, 68, 18.6, 20.0, d=0.8); A.band(K, M.blue, 3, 32, 50, 68, 17.4, 18.2, d=0.3)
    A.band(K, M.cap, 3, 32, 50, 68, 10.4, 10.9, d=0.25)
    # the tall windows (steel, many panes, lit warm) with concrete lintels and sills
    for x0 in range(6, 48, 6):
        x = x0 + 1.5
        A.bx(K, x - 1.55, 67.9, 4.0, x + 1.55, 68.06, 17.0, K.mat('ap_reveal', '#1a1a1a', 'ground'), bevel=0)   # the reveal
        A.window(K, (x, 68.28, 10.5), (0, 1, 0), 2.6, 12.6, M.gl, M.frame, sill=M.cap, mull=1, lit=M.lit)
        for z in (6.0, 8.5, 12.5, 15.0): A.bx(K, x - 1.3, 68.2, z - 0.06, x + 1.3, 68.32, z + 0.06, M.frame, bevel=0)
        A.bx(K, x - 1.8, 67.9, 16.9, x + 1.8, 68.6, 17.5, M.cap, bevel=0.04)
    # the east gable end (x 50): brick, a louvred round vent, a door with a canopy, windows, a lamp
    gable_prism(K, 3.0, 50.0, 32.0, 68.0, 20.0, 7.0, brk, axis='X', name='gable', bevel=0.04)
    K.cyl((50.15, 50.0, 23.4), 1.8, 0.3, M.cap, 'X', seg=32); K.cyl((50.3, 50.0, 23.4), 1.4, 0.1, M.dark, 'X', seg=32, bevel=0)
    for k in range(5): K.box((50.36, 50.0, 22.3 + k * 0.55), (0.06, 2.4 - abs(k - 2) * 0.4, 0.12), M.steeld, bevel=0)
    A.bx(K, 49.9, 58.5, 1.0, 50.4, 62.5, 8.0, M.steeld, bevel=0.03)
    for y in (59.4, 61.6):
        for z in (3.0, 6.0): A.bx(K, 50.35, y - 0.8, z - 1.1, 50.5, y + 0.8, z + 1.1, M.steel2, bevel=0.03)
    A.bx(K, 50.0, 57.8, 8.0, 52.4, 63.2, 8.4, M.steeld, bevel=0.04); A.flood(K, M, (50.2, 64.5, 9.6), (1, 0, 0), 0.8)
    for y in (40.0, 46.0):
        A.bx(K, 49.9, y - 1.55, 9.3, 50.06, y + 1.55, 14.7, K.mat('ap_reveal', '#1a1a1a', 'ground'), bevel=0)
        A.window(K, (50.28, y, 12.0), (1, 0, 0), 2.6, 5.0, M.gl, M.frame, sill=M.cap, mull=1, lit=M.lit)
    # the roof: corrugated sheets in the side's colour, standing seams every 5 (the game's dark lines), ridge, gutters, downpipes
    roofm = make_mat(lin('#5677a4'), 'ap_roof', 'paint', is_team=True, corrugate='X', k_age=2.0)
    for (ya, yb) in ((30.8, 50.0), (69.2, 50.0)):
        slope_sheet(K, (ya, 19.7), (yb, 27.2), 'X', 2.0, 51.0, 0.32, roofm)
        ang = math.atan2(27.2 - 19.7, yb - ya)
        for x in range(5, 51, 5):
            K.box((x, (ya + yb) / 2, (19.7 + 27.2) / 2 + 0.42), (0.14, math.hypot(yb - ya, 7.5), 0.14), M.bdark, rx=ang, bevel=0)
    K.box((26.5, 50.0, 27.6), (49.6, 1.2, 0.35), M.steeld, bevel=0.05)
    for y in (30.8, 69.2): K.cyl((26.5, y, 19.5), 0.3, 49.0, M.galv, 'X', seg=12)
    for x in (2.4, 26.0, 50.6): K.rod((x, 69.3, 19.5), (x, 69.3, 1.3), 0.24, M.galv)
    # the clerestory along the ridge: glazed sides with mullions, end walls, its dark cap
    A.bx(K, 10.0, 46.0, 25.8, 44.0, 54.0, 27.2, M.cap, bevel=0.06)
    for y in (46.0, 54.0):
        K.box((27.0, y, 29.1), (34.0, 0.12, 3.8), M.gl, bevel=0)
        K.box((27.0, y + (-0.5 if y > 50 else 0.5), 29.1), (33.0, 0.05, 3.4), K.mat('ap_clin', '#1c2024', 'ground'), bevel=0)
        for x in range(10, 45, 2): A.bx(K, x - 0.1, y - 0.12, 27.2, x + 0.1, y + 0.12, 31.0, M.frame, bevel=0)
        A.bx(K, 10.0, y - 0.14, 29.0, 44.0, y + 0.14, 29.2, M.frame, bevel=0)
    for x in (10.0, 44.0): A.bx(K, x - 0.2, 46.0, 27.2, x + 0.2, 54.0, 31.0, M.steel2, bevel=0.03)
    A.bx(K, 9.2, 45.2, 31.0, 44.8, 54.8, 31.6, M.bdark, bevel=0.06); A.bx(K, 10.0, 46.0, 31.6, 44.0, 54.0, 32.0, M.bdark, bevel=0.06)
    # the dust filters: ribbed steel casings over hoppers on legs, a walkway with rails on top, inspection doors, ducts from the hall
    filt = make_mat(lin('#7a7c76'), 'ap_filt', 'paint', k_age=1.6)
    for x0 in (8.0, 28.0):
        x1 = x0 + 14.0
        for (lx, ly) in ((x0 + 1, 19.0), (x1 - 1, 19.0), (x0 + 1, 30.0), (x1 - 1, 30.0)): A.bx(K, lx - 0.5, ly - 0.5, 1.0, lx + 0.5, ly + 0.5, 6.0, M.steeld, bevel=0.03)
        for k in range(2):
            cx = x0 + 3.5 + k * 7.0; A.frustum(K, (cx - 1.0, 23.5, cx + 1.0, 25.5), (cx - 3.4, 18.6, cx + 3.4, 30.4), 2.6, 6.0, filt, name='hopper')
            K.cyl((cx, 24.5, 2.2), 0.6, 0.8, M.steeld, 'Z', seg=12)
        A.bx(K, x0, 18.0, 6.0, x1, 31.0, 14.0, filt, bevel=0.1)
        for x in range(int(x0), int(x1) + 1, 5 if x0 == 8 else 5): A.bx(K, x - 0.15 if x > x0 else x0 - 0.15, 30.95, 6.0, x + 0.15 if x < x1 else x1 + 0.15, 31.25, 14.0, M.steeld, bevel=0)
        for x in (x1,): 
            for y in range(19, 31, 3): A.bx(K, x - 0.05, y - 0.15, 6.0, x + 0.25, y + 0.15, 14.0, M.steeld, bevel=0)
        A.bx(K, x0, 30.95, 9.8, x1, 31.25, 10.1, M.steeld, bevel=0)
        for dx in (3.5, 10.5): A.bx(K, x0 + dx - 1.0, 31.0, 7.2, x0 + dx + 1.0, 31.35, 9.2, M.steel2, bevel=0.03)
        A.bx(K, x0 - 0.3, 17.7, 14.0, x1 + 0.3, 31.3, 14.4, M.steeld, bevel=0.04)
        railing(K, [(x0, 18.0), (x1, 18.0), (x1, 31.0), (x0, 31.0)], 14.4, M.yel, h=1.1, step=2.8, closed=True)
        pipe_run(K, [(x0 + 7.0, 31.0, 12.0), (x0 + 7.0, 32.0, 12.0)], 1.2, M.steel2, flange=M.steeld, elbow=False)
        for dx in (3.0, 7.0, 11.0): K.cyl((x0 + dx, 24.5, 14.9), 0.6, 1.0, M.steel2, 'Z', seg=14)
    ladder(K, (42.2, 22.0, 1.0), (42.2, 22.0, 14.4), M.dark, w=0.9, normal=(1, 0, 0), cage=True)
    # the stacks: brick, tapering, banded in steel, sooty toward the black top, a cap, a caged ladder, the aviation lamps; the flues
    for (x, y) in ((15.0, 9.0), (35.0, 9.0)):
        sbrk = brick(make_mat(lin('#8a4b3a'), 'ap_stack%d' % int(x), 'wall', k_age=1.6, soot=(34.0, 46.0)), 1.15, mortar='#6a5a4c')
        A.frustum(K, (x - 6.0, y - 6.0, x + 6.0, y + 6.0), (x - 5.0, y - 5.0, x + 5.0, y + 5.0), 1.0, 3.0, M.footing)
        r0, r1 = 4.4, 4.4 * 0.82
        K.cyl((x, y, 26.5), r0, 47.0, sbrk, 'Z', seg=48, r2=r1)
        rz = lambda z: r0 + (r1 - r0) * (z - 3.0) / 47.0
        for z in range(9, 48, 6): K.cyl((x, y, z), rz(z) + 0.12, 0.3, M.steeld, 'Z', seg=48, bevel=0)
        K.cyl((x, y, 48.7), rz(48.7) + 0.2, 2.6, K.mat('ap_stacktop', '#2b2724', 'wall'), 'Z', seg=48, r2=rz(50) + 0.2)
        torus(K, (x, y, 50.05), rz(50) + 0.05, 0.45, M.dark, seg=48, rseg=10)
        K.cyl((x, y, 50.06), rz(50) - 0.3, 0.05, K.mat('al_throat', '#0c0b0a', 'ground'), 'Z', seg=40, bevel=0)
        a = 0.55; u = Vector((math.cos(a), math.sin(a), 0))
        ladder(K, tuple(Vector((x, y, 3.2)) + u * (r0 + 0.35)), tuple(Vector((x, y, 49.0)) + u * (r1 + 0.35)), M.dark, w=0.9, normal=tuple(u), cage=True)
        K.box(tuple(Vector((x, y, 50.6)) + u * (r1 + 0.1)), (0.45, 0.45, 0.45), M.avn, bevel=0)
        K.cyl((x, 13.5, 10.0), 1.6, 9.0, M.steel2, 'Y', seg=24)
        for yy in (13.0, 17.4): K.cyl((x, yy, 10.0), 1.85, 0.3, M.steeld, 'Y', seg=24, bevel=0)
        for yy in (14.0,): A.bx(K, x - 0.4, yy - 0.3, 1.0, x + 0.4, yy + 0.3, 8.4, M.steeld, bevel=0.03)
    # the coal yard: two heaps, a rail track on ballast (rails, sleepers), a hopper wagon on it, a push dozer's tracks in the coal
    coal = coal_mat('ap_coal'); coalc = coal_mat('ap_coalc', chunk=True)
    heap(K, (62.0, 20.0, 1.0), 7.5, 6.4, 7.0, coal, seed=3, chunks=coalc, nchunk=60, rough=0.09)
    heap(K, (62.0, 44.0, 1.0), 6.5, 5.5, 6.0, coal, seed=5, chunks=coalc, nchunk=50, rough=0.09)
    A.bx(K, 51.5, 29.4, 1.0, 71.6, 34.6, 1.7, K.mat('ap_ballast', '#4a4640', 'ground'), bevel=0.3)
    for x in range(52, 72, 1): A.bx(K, x + 0.1, 29.8, 1.65, x + 0.6, 34.2, 1.9, M.wood, bevel=0.02)
    for y in (30.9, 33.1): A.bx(K, 51.6, y - 0.12, 1.9, 71.6, y + 0.12, 2.3, M.steel2, bevel=0.02)
    wag = make_mat(lin('#4a4f4c'), 'ap_wagon', 'paint', k_age=2.0)
    A.frustum(K, (62.0, 30.2, 70.0, 33.8), (60.8, 29.2, 71.2, 34.8), 3.4, 7.2, wag, name='wagon')
    A.bx(K, 61.6, 30.0, 2.4, 70.4, 34.0, 3.5, M.dark, bevel=0.05)
    for x in (63.0, 69.0):
        for y in (30.7, 33.3): K.cyl((x, y, 2.9), 0.8, 0.3, M.dark, 'Y', seg=16)
    sphere(K, (66.0, 32.0, 7.0), 3.2, coal, seg=24, rings=12, scale=(1.4, 0.7, 0.3))
    # the conveyor: trestles, the covered gallery from the yard into the hall (corrugated, a walkway rail), a chute to the heap
    for y in (27.0, 41.0):
        for dx in (-0.8, 0.8): K.rod((56.0 + dx, y, 1.0), (56.0 + dx * 0.4, 32.5 + (y - 32.5) * 0.15, 18.0), 0.28, M.steel2)
    for z in (6.0, 12.0): K.rod((56.0, 27.6, z), (56.0, 37.4 + 3.0, z), 0.12, M.steeld)
    A.bx(K, 54.6, 27.0, 17.6, 57.4, 41.0, 18.1, M.steeld, bevel=0.04)
    gal = make_mat(lin('#7f8588'), 'ap_gal', 'paint', corrugate='X', k_age=1.6)
    A.bx(K, 48.0, 31.0, 18.0, 66.0, 34.0, 20.6, gal, bevel=0.06)
    A.bx(K, 47.8, 30.6, 20.6, 66.2, 34.4, 21.0, M.steeld, bevel=0.04)
    for x in range(49, 66, 3): A.bx(K, x - 0.12, 33.95, 18.0, x + 0.12, 34.2, 20.6, M.steeld, bevel=0)
    A.bx(K, 64.0, 31.0, 12.0, 67.0, 34.0, 18.0, gal, bevel=0.06); A.frustum(K, (64.8, 31.6, 66.2, 33.4), (64.0, 31.0, 67.0, 34.0), 9.0, 12.0, gal, name='chute')
    # the transformers: two finned tanks on a gravel bed, the bushings (porcelain sheds) and conservators, cables to the hall
    A.bx(K, 53.5, 55.5, 0.98, 70.5, 70.5, 1.1, K.mat('al_gravel', '#615d55', 'ground'), bevel=0)
    tcol = K.mat('al_tx', '#4c5235', 'paint', k_age=1.4); por = K.mat('al_por', '#6b4a32', 'paint'); pw = K.mat('al_porw', '#cfcabd', 'paint')
    for x0 in (54.5, 62.5):
        A.bx(K, x0, 57.0, 1.0, x0 + 7.0, 69.0, 7.0, tcol, bevel=0.15)
        A.bx(K, x0 - 0.3, 56.7, 6.7, x0 + 7.3, 69.3, 7.2, M.steeld, bevel=0.05)
        for k in range(9): A.bx(K, x0 + 0.6 + k * 0.72, 69.0, 2.0, x0 + 0.9 + k * 0.72, 70.4, 6.2, tcol, bevel=0.02)
        for k in range(8): A.bx(K, x0 + 7.0, 57.8 + k * 1.35, 2.0, x0 + 8.3, 58.15 + k * 1.35, 6.2, tcol, bevel=0.02)
        cx = x0 + 3.5
        for dy in (-3.0, 0.0, 3.0):
            for j in range(9): K.cyl((cx, 63.0 + dy, 7.6 + j * 0.62), 0.6 if j % 2 == 0 else 0.4, 0.32, por, 'Z', seg=16, bevel=0)
            K.rod((cx, 63.0 + dy, 7.2), (cx, 63.0 + dy, 13.6), 0.16, pw); K.cyl((cx, 63.0 + dy, 13.7), 0.3, 0.3, M.galv, 'Z', seg=10)
        K.cyl((cx, 58.0, 9.0), 1.0, 6.0, tcol, 'X', seg=24)
        cable(K, [(cx, 60.0, 13.8), (50.4, 56.0, 17.0)], 0.12, M.blk, sag=0.8)
    _b25().mdecal(K, hazard_rgba(), 'ap_haz', (69.2, 63.0, 4.5), (1, 0, 0), 1.3)
    for (a, b) in (((53.2, 70.8), (71.0, 70.8)), ((71.0, 70.8), (71.0, 55.2))):
        A_, B_ = Vector((*a, 1.0)), Vector((*b, 1.0)); d = B_ - A_; n = max(1, round(d.length / 3.0))
        for k in range(n + 1): p = A_ + d * (k / n); K.rod(p, p + Vector((0, 0, 3.6)), 0.1, M.galv)
        K.rod(A_ + Vector((0, 0, 3.5)), B_ + Vector((0, 0, 3.5)), 0.07, M.galv); K.rod(A_ + Vector((0, 0, 1.8)), B_ + Vector((0, 0, 1.8)), 0.05, M.galv)
    # stores: drums and a lamp post by the hall's west end, a bench of cable drums
    for (x, y) in ((1.6, 70.0), (3.3, 70.4), (1.8, 68.4)): drum(K, (x, y, 1.0), K.mat('al_drum', '#3d5a74', 'paint'), M.dark, r=0.75, h=2.3)
    K.rod((51.6, 70.6, 1.0), (51.6, 70.6, 12.0), 0.15, M.steeld); A.flood(K, M, (51.6, 70.6, 12.0), (0, 1, 0), 0.8)
    return K.objs
DETAIL['allies_apower'] = detail_allies_apower


def coal_mat(name, chunk=False):
    """Coal: near black, a little blue-grey sheen on facets, faceted grain in the bump, dust in the hollows."""
    m = bpy.data.materials.new('studio_' + name); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']
    geo = N.new('ShaderNodeNewGeometry'); vo = N.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = 2.6 if not chunk else 1.2
    L.new(geo.outputs['Position'], vo.inputs['Vector'])
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.4; nz.inputs['Detail'].default_value = 6; L.new(geo.outputs['Position'], nz.inputs['Vector'])
    r = N.new('ShaderNodeValToRGB'); L.new(nz.outputs['Fac'], r.inputs['Fac']); e = r.color_ramp.elements
    e[0].position, e[0].color = 0.35, (*lin('#121110'), 1); e[1].position, e[1].color = 0.7, (*lin('#2a2826'), 1)
    L.new(r.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.42 if chunk else 0.55; b.inputs['Metallic'].default_value = 0.0
    try: b.inputs['Specular IOR Level'].default_value = 0.6
    except KeyError: pass
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.8; bump.inputs['Distance'].default_value = 0.2
    L.new(vo.outputs['Distance'], bump.inputs['Height']); L.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m


# ======================================================================================================================
# Helicopter Base (STRUCTURES.helipad, the Allies): the apron 96 x 96 to z 2 (light concrete, corners clipped 6 x 6), four
# pads centred at (24, 24), (72, 24), (24, 72), (72, 72): a blue ring r 17..19, a white ring 14.5..16, the dark blue disc with
# the white H (legs along y); light lanes between them (x, y 44..52); the light-blue edge; blue lane lights along both lanes
# and at the corners; the slim control tower at the centre (shaft r 4 to 15, the glass cab r 6.5 to 21, the blue roof r 7.5 to
# 23, the mast to 31 with the radar bar, the red light); fuel tanks at (48, 10) and (48, 86), r 5, to 9; the windsock mast at
# (11, 47) to 18, the orange sock pointing west.
# ======================================================================================================================
BLUE, BDARK, BLIGHT, WHITE = (0x5b, 0x7f, 0xb0), (0x36, 0x54, 0x7c), (0x97, 0xb4, 0xda), (0xe4, 0xe2, 0xd8)


def _helipad_marks(S=8):
    n = 96 * S; im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for (cx, cy) in ((24, 24), (72, 24), (24, 72), (72, 72)):
        e = lambda r: (S * (cx - r), S * (cy - r), S * (cx + r), S * (cy + r))
        d.ellipse(e(19), fill=BLUE + (255,)); d.ellipse(e(17), fill=(0, 0, 0, 0))
        d.ellipse(e(16), fill=WHITE + (255,)); d.ellipse(e(14.5), fill=BDARK + (255,))
        for dx in (-5, 5): d.rectangle((S * (cx + dx - 1.5), S * (cy - 8), S * (cx + dx + 1.5), S * (cy + 8)), fill=WHITE + (255,))
        d.rectangle((S * (cx - 5), S * (cy - 1.2), S * (cx + 5), S * (cy + 1.2)), fill=WHITE + (255,))
        for k in range(12):   # tie-down points round the H
            a = 2 * math.pi * k / 12; x, y = cx + 11.5 * math.cos(a), cy + 11.5 * math.sin(a); d.ellipse((S * (x - 0.35), S * (y - 0.35), S * (x + 0.35), S * (y + 0.35)), fill=(40, 44, 50, 255))
    grime = Image.new('RGBA', (n, n), (0, 0, 0, 0)); dg = ImageDraw.Draw(grime); rg = random.Random(4)
    for (cx, cy) in ((24, 24), (72, 24), (24, 72), (72, 72)):   # skid marks and exhaust soot over each pad: soft, dark, faint
        for _ in range(7):
            a = rg.uniform(0, 2 * math.pi); r = rg.uniform(3, 10); x, y = cx + r * math.cos(a), cy + r * math.sin(a); L = rg.uniform(2, 5); b = rg.uniform(0, math.pi)
            dg.line([(S * (x - L * math.cos(b)), S * (y - L * math.sin(b))), (S * (x + L * math.cos(b)), S * (y + L * math.sin(b)))], fill=(20, 20, 22, rg.randint(40, 80)), width=int(S * 0.7))
        dg.ellipse((S * (cx - 6), S * (cy - 6), S * (cx + 6), S * (cy + 6)), fill=(20, 20, 22, 26))
    grime = grime.filter(ImageFilter.GaussianBlur(S * 0.5))
    lane = Image.new('RGBA', (n, n), (0, 0, 0, 0)); dl = ImageDraw.Draw(lane)
    for y in range(96):   # the lanes: diagonal bands, a little lighter and darker than the apron
        for x in range(96):
            if (44 <= x < 52 or 44 <= y < 52) and not any(math.hypot(x + 0.5 - cx, y + 0.5 - cy) < 19 for cx, cy in ((24, 24), (72, 24), (24, 72), (72, 72))):
                c = (0xc9, 0xce, 0xd3, 70) if (x + y) % 8 < 4 else (0x9c, 0xa2, 0xa8, 60)
                dl.rectangle((S * x, S * y, S * (x + 1) - 1, S * (y + 1) - 1), fill=c)
    lane = lane.filter(ImageFilter.GaussianBlur(1.2)); im = Image.alpha_composite(lane, im); d = ImageDraw.Draw(im)
    for (x0, y0, x1, y1) in ((6, 0.3, 90, 1.3), (6, 94.7, 90, 95.7), (0.3, 6, 1.3, 90), (94.7, 6, 95.7, 90)):
        d.rectangle((S * x0, S * y0, S * x1, S * y1), fill=BLIGHT + (255,))
    return Image.alpha_composite(im, grime)


def detail_allies_helipad(root, objs):
    A = _b25(); mirror(root); K = Kit(root, 'allies'); M = A.allied_mats(K); rnd = random.Random(11)
    out = [(6, 0), (90, 0), (90, 6), (96, 6), (96, 90), (90, 90), (90, 96), (6, 96), (6, 90), (0, 90), (0, 6), (6, 6)]
    outline_prism(K, out, 0.0, 1.2, M.padd, name='apron_base', bevel=0.2)
    inner = [(x + (0.5 if x == 0 else -0.5 if x == 96 else 0), y + (0.5 if y == 0 else -0.5 if y == 96 else 0)) for x, y in out]
    outline_prism(K, inner, 1.1, 2.0, grid_mat('#a7adb2', 'hp_apron', cell=8.0, k_age=1.3), name='apron', bevel=0.15)
    paint_decal(K, _helipad_marks(), 'hp_marks', 0.0, 0.0, 96.0, 96.0, 2.025, wear=(0.3, 0.36), noise_scale=60.0)   # (fine, light wear)
    # lights: blue lane lights (flush domes) along both lanes, at the corners and round the edge
    lightb = K.mat('hp_light', '#97b4da', 'lamp'); rim = M.steeld
    pts = []
    for i in range(6):
        p = 4 + i * 15 + (12 if i > 2 else 0)
        for t in (44.5, 50.5): pts += [(p + 0.5, t), (t, p + 0.5)]
    pts += [(6, 6), (86, 6), (6, 86), (86, 86)]
    pts += [(x, 1.6) for x in range(14, 90, 16)] + [(x, 94.4) for x in range(14, 90, 16)] + [(1.6, y) for y in range(14, 90, 16)] + [(94.4, y) for y in range(14, 90, 16)]
    for (x, y) in pts:
        K.cyl((x, y, 2.1), 0.55, 0.2, rim, 'Z', seg=16, bevel=0); sphere(K, (x, y, 2.2), 0.4, lightb, seg=16, rings=8, scale=(1, 1, 0.6))
    # the control tower: a concrete shaft (formwork, a door, slit windows), a deck with a railing, the faceted glass cab with
    # mullions and a dark band, the blue roof, the mast with the radar bar and the red light; a cable trench to the fuel tanks
    shaft = A.formwork(make_mat(lin('#c7c3b8'), 'hp_shaft', 'wall', k_age=1.4), step=1.0, darken=0.2)
    K.cyl((48.0, 48.0, 2.8), 5.4, 1.6, M.cap, 'Z', seg=48)
    K.cyl((48.0, 48.0, 9.0), 4.0, 11.0, shaft, 'Z', seg=48)
    A.bx(K, 46.6, 51.6, 2.0, 49.4, 52.3, 7.6, M.steeld, bevel=0.03); A.bx(K, 46.2, 51.7, 7.6, 49.8, 53.2, 8.0, M.steeld, bevel=0.03)
    A.flood(K, M, (48.0, 52.2, 9.4), (0, 1, 0), 0.6)
    for a in (0.3, 1.9, 3.5, 5.1): K.box((48 + 4.0 * math.cos(a), 48 + 4.0 * math.sin(a), 11.0), (0.2, 0.6, 2.2), M.gl, rz=a, bevel=0)
    K.cyl((48.0, 48.0, 14.75), 7.4, 0.5, M.cap, 'Z', seg=48)
    K.cyl((48.0, 48.0, 15.4), 6.1, 0.8, M.steel2, 'Z', seg=12)
    K.cyl((48.0, 48.0, 18.1), 6.0, 4.6, M.gl, 'Z', seg=12, r2=6.9, bevel=0)
    K.cyl((48.0, 48.0, 18.1), 5.6, 4.4, K.mat('hp_cabin', '#2a2e30', 'ground'), 'Z', seg=12, r2=6.5, bevel=0)
    for k in range(12):
        a = 2 * math.pi * (k + 0.5) / 12
        K.rod((48 + 6.0 * math.cos(a), 48 + 6.0 * math.sin(a), 15.8), (48 + 6.9 * math.cos(a), 48 + 6.9 * math.sin(a), 20.4), 0.13, M.frame)
    K.cyl((48.0, 48.0, 16.1), 6.1, 0.3, M.frame, 'Z', seg=12, bevel=0)
    K.cyl((48.0, 48.0, 20.6), 7.6, 0.6, M.blue, 'Z', seg=48); K.cyl((48.0, 48.0, 21.9), 7.5, 2.0, M.blue, 'Z', seg=48, r2=6.2)
    K.cyl((48.0, 48.0, 20.95), 7.65, 0.12, M.bdark, 'Z', seg=48, bevel=0)
    K.cyl((48.0, 48.0, 23.1), 1.0, 0.6, M.steeld, 'Z', seg=16)
    K.rod((48.0, 48.0, 23.0), (48.0, 48.0, 29.0), 0.3, M.galv)
    K.cyl((48.0, 48.0, 29.2), 0.8, 0.6, M.steeld, 'Z', seg=16)
    K.box((48.0, 48.0, 30.0), (12.0, 0.7, 1.4), K.mat('hp_radar', '#c8d4e4', 'paint'), rz=0.35, bevel=0.1)
    for k in range(11): K.box((48.0 + (k - 5) * 1.05 * math.cos(0.35), 48.0 + (k - 5) * 1.05 * math.sin(0.35), 30.0), (0.12, 0.74, 1.2), M.steeld, rz=0.35, bevel=0)
    K.rod((48.0, 48.0, 30.7), (48.0, 48.0, 32.0), 0.08, M.galv); lamp_glow(K, (48.0, 48.0, 32.2), 0.32)
    ac_unit(K, M, (44.0, 44.0, 2.0), (-0.7, -0.7, 0), w=2.4, h=1.6, d=1.4)
    # fuel: two squat tanks in bunds, a dispenser cabinet and hose reel each, hazard plates
    tk = make_mat(lin('#8c9294'), 'hp_tank', 'paint', k_age=1.5)
    for (x, y, s) in ((48.0, 10.0, 1), (48.0, 86.0, -1)):
        K.cyl((x, y, 2.3), 6.6, 0.6, M.cap, 'Z', seg=48); K.cyl((x, y, 2.5), 6.1, 0.3, M.padd, 'Z', seg=48, bevel=0)
        K.cyl((x, y, 5.5), 5.0, 6.6, tk, 'Z', seg=48); sphere(K, (x, y, 8.8), 5.0, tk, seg=48, rings=24, scale=(1, 1, 0.22))
        for z in (4.0, 7.0): K.cyl((x, y, z), 5.05, 0.16, M.steeld, 'Z', seg=48, bevel=0)
        K.cyl((x, y, 10.0), 0.6, 0.6, M.steeld, 'Z', seg=14); K.rod((x + 2.0, y, 9.6), (x + 2.0, y, 11.4), 0.1, M.galv)
        K.cyl((x, y, 8.1), 5.12, 0.5, M.blue, 'Z', seg=48, bevel=0)
        ladder(K, (x + 5.3, y, 2.4), (x + 5.3, y, 9.4), M.dark, w=0.8, normal=(1, 0, 0))
        A.bx(K, x + 7.0, y + s * 4.0 - 1.0, 2.0, x + 9.0, y + s * 4.0 + 1.0, 5.4, M.white, bevel=0.06)
        A.bx(K, x + 9.0, y + s * 4.0 - 0.8, 3.0, x + 9.1, y + s * 4.0 + 0.8, 4.8, M.dark, bevel=0)
        torus(K, (x + 8.0, y + s * 4.0 + s * 1.2, 4.0), 0.7, 0.2, M.rub, seg=20, rseg=8, F=Matrix.Translation((x + 8.0, y + s * 5.2, 4.0)) @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Translation((-(x + 8.0), -(y + s * 5.2), -4.0)))
        _b25().mdecal(K, hazard_rgba(), 'hp_haz', (x + 5.03, y + 1.6, 6.2), (0.95, 0.3, 0), 1.2)
        pipe_run(K, [(x + 5.0, y, 3.0), (x + 7.0, y + s * 4.0, 3.0)], 0.2, M.steel2, elbow=False)
    # the windsock: a lattice mast, a frame ring, the orange-and-white sock, filled by the wind, pointing west
    lattice_mast(K, 11.0, 47.0, 2.0, 17.0, 0.5, M.galv, legs=3, step=1.6)
    K.cyl((11.0, 47.0, 2.4), 1.2, 0.8, M.cap, 'Z', seg=20)
    K.rod((11.0, 47.0, 17.0), (11.0, 47.0, 18.6), 0.08, M.galv); lamp_glow(K, (11.0, 47.0, 18.8), 0.22)
    orange = K.mat('hp_sock', '#e8742a', 'cloth'); white = K.mat('hp_sockw', '#e8e4da', 'cloth')
    for k in range(5):
        x0 = 10.6 - k * 1.3; r0 = 1.1 - k * 0.14; r1 = 1.1 - (k + 1) * 0.14
        K.cyl((x0 - 0.65, 47.0, 16.0 - k * 0.12), r0, 1.3, orange if k % 2 == 0 else white, 'X', seg=20, r2=r1, bevel=0)
    torus(K, (11.0, 47.0, 16.0), 1.1, 0.06, M.galv, seg=20, rseg=6, F=Matrix.Translation((10.6, 47.0, 16.0)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Translation((-11.0, -47.0, -16.0)))
    # ground equipment by the pads: fire extinguisher trolleys, a ground power unit, wheel chocks, a fire point
    red = K.mat('hp_red', '#a02a22', 'paint')
    for (x, y) in ((40.0, 36.0), (56.0, 60.0)):
        K.cyl((x, y, 3.4), 0.55, 2.6, red, 'Z', seg=14); K.rod((x - 0.6, y, 2.4), (x + 0.6, y, 2.4), 0.06, M.dark)
        for dy in (-0.6, 0.6): K.cyl((x - 0.5, y + dy, 2.4), 0.4, 0.2, M.rub, 'Y', seg=12)
    A.bx(K, 56.0, 30.0, 2.0, 60.0, 33.0, 4.4, K.mat('hp_gpu', '#c9a232', 'paint'), bevel=0.12)
    for (x, y) in ((56.6, 30.0), (59.4, 30.0), (56.6, 33.0), (59.4, 33.0)): K.cyl((x, y, 2.4), 0.45, 0.3, M.rub, 'Y', seg=12)
    cable(K, [(58.0, 33.0, 3.0), (62.0, 36.0, 2.1)], 0.1, M.blk, sag=0.3)
    A.bx(K, 2.6, 52.0, 2.0, 4.2, 55.0, 6.0, red, bevel=0.06); A.bx(K, 4.2, 52.4, 2.6, 4.3, 54.6, 5.6, M.white, bevel=0)
    return K.objs
DETAIL['allies_helipad'] = detail_allies_helipad


# ======================================================================================================================
# Airfield (STRUCTURES.airfield, the Allies): the asphalt apron 96 x 72 (z 0..1) with the game's markings (airfieldMarks:
# yellow taxi lines at y 16 and 52 east of x 26, the four stands' white boxes round (40, 16), (74, 16), (40, 52), (74, 52),
# the dashed centre line at y 33..35, threshold bars at x 91..95); the control tower x 2..20, y 2..22 to 16, its glass cab to
# 21 under the blue roof (21..22), the mast at (10, 10) to 30 with the red light; the hangar x 2..24, y 28..68: walls to 10,
# the arched roof across y (10 high at y 48) in the side's colour with dark seams every 6, its doors on the east face
# (x 24, y 34..62, z 1..9).
# ======================================================================================================================
YEL = (0xd0, 0xa4, 0x26)


def _airfield_marks(S=8):
    W, H = 96, 72; im = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); white = WHITE + (235,)
    for sy in (16, 52):
        d.rectangle((S * 27, S * sy + 2, S * 96, S * (sy + 1) - 2), fill=YEL + (235,))
        for sx in (40, 74):   # the stand boxes (|x - sx| = 11.5, |y - sy| < 10; |y - sy| = 9.5, |x - sx| < 12)
            for (x0, y0, x1, y1) in ((sx - 12, sy - 10, sx - 11, sy + 10), (sx + 11, sy - 10, sx + 12, sy + 10), (sx - 12, sy - 10, sx + 12, sy - 9), (sx - 12, sy + 9, sx + 12, sy + 10)):
                d.rectangle((S * x0 + 2, S * y0 + 2, S * x1 - 2, S * y1 - 2), fill=white)
            d.ellipse((S * (sx - 0.6), S * (sy - 0.6), S * (sx + 0.6), S * (sy + 0.6)), fill=YEL + (235,))   # the nose-wheel mark
    for x in range(31, 90):
        if x % 10 < 5: d.rectangle((S * x, S * 33 + 2, S * (x + 1), S * 35 - 2), fill=white)
    for y in range(5, 68):
        if y % 3 == 0 and (y < 26 or y > 44): d.rectangle((S * 91, S * y + 1, S * 95, S * (y + 1) - 1), fill=white)
    d.rectangle((S * 25.4, S * 1, S * 25.8, S * 71), fill=YEL + (200,))   # the apron's edge line by the buildings
    return im


def detail_allies_airfield(root, objs):
    A = _b25(); mirror(root); K = Kit(root, 'allies'); M = A.allied_mats(K); rnd = random.Random(13)
    asph = make_mat(lin('#46464a'), 'af_asphalt', 'ground', k_age=1.2)
    A.bx(K, 0.0, 0.0, 0.0, 96.0, 72.0, 0.6, M.padd, bevel=0.15)
    A.bx(K, 0.4, 0.4, 0.55, 95.6, 71.6, 1.0, asph, bevel=0.1)
    A.bx(K, 0.6, 0.6, 0.98, 25.4, 71.4, 1.06, grid_mat('#8f8d84', 'af_conc', cell=6.0, k_age=1.4), bevel=0)   # the concrete by the buildings
    paint_decal(K, _airfield_marks(), 'af_marks', 0.0, 0.0, 96.0, 72.0, 1.025, wear=(0.3, 0.36), noise_scale=60.0)
    stain = K.mat('af_stain', '#202022', 'ground')
    for (sx, sy) in ((40, 16), (74, 16), (40, 52), (74, 52)):
        for dx in (-1.4, 1.4): A.bx(K, sx + dx - 0.25, sy + 3.6, 1.0, sx + dx + 0.25, sy + 4.4, 1.4, M.yel, bevel=0.05)   # chocks
        K.cyl((sx - 8.0, sy - 6.0, 1.08), 0.6, 0.12, M.steeld, 'Z', seg=16, bevel=0)   # the fuel hydrant pit
    # edge lights: blue taxiway lights along the north and south edges, green and red at the threshold end
    lb = K.mat('af_lb', '#7fa6e0', 'lamp'); lg = K.mat('af_lg', '#7fe0a0', 'lamp')
    for x in range(30, 92, 8):
        for y in (1.4, 70.6): K.cyl((x, y, 1.1), 0.4, 0.2, M.steeld, 'Z', seg=12, bevel=0); sphere(K, (x, y, 1.2), 0.3, lb, seg=12, rings=6, scale=(1, 1, 0.7))
    for y in range(28, 45, 4): K.cyl((94.8, y, 1.1), 0.4, 0.2, M.steeld, 'Z', seg=12, bevel=0); sphere(K, (94.8, y, 1.2), 0.3, lg, seg=12, rings=6, scale=(1, 1, 0.7))
    # the control tower: a precast block with a door and windows, the blue band, the glass cab (raked panes, mullions), its blue
    # roof, the mast and red light; an air unit, a stair to the cab level on the east face
    A.concrete_block(K, M, 2, 2, 20, 22, 1.0, 3.0, 15.6, batter=1.0)
    A.band(K, M.blue, 2, 2, 20, 22, 13.6, 15.6, d=0.14)
    A.bx(K, 1.5, 1.5, 15.6, 20.5, 22.5, 16.2, M.cap, bevel=0.08)
    A.frustum(K, (3.0, 3.0, 19.0, 21.0), (2.4, 2.4, 19.6, 21.6), 16.2, 21.0, M.gl, name='cab', bevel=0)
    A.frustum(K, (3.6, 3.6, 18.4, 20.4), (3.0, 3.0, 19.0, 21.0), 16.2, 21.0, K.mat('af_cabin', '#262a2c', 'ground'), name='cabin', bevel=0)
    for k in range(5):
        t = k / 4
        for (p0, p1) in ((((3.0 + 16 * t, 21.0, 16.2)), ((2.4 + 17.2 * t, 21.6, 21.0))), (((19.0, 3.0 + 18 * t, 16.2)), ((19.6, 2.4 + 19.2 * t, 21.0)))):
            K.rod(p0, p1, 0.14, M.frame)
    for (a, b) in ((((3.0, 21.0, 16.4)), ((19.0, 21.0, 16.4))), (((19.0, 3.0, 16.4)), ((19.0, 21.0, 16.4)))): K.rod(a, b, 0.18, M.frame)
    A.bx(K, 1.6, 1.6, 21.0, 20.4, 22.4, 21.6, M.blue, bevel=0.08); A.bx(K, 2.2, 2.2, 21.6, 19.8, 21.8, 22.0, M.blue, bevel=0.06)
    A.bx(K, 1.55, 1.55, 21.0, 20.45, 22.45, 21.1, M.bdark, bevel=0)
    K.cyl((10.0, 10.0, 22.4), 0.7, 0.8, M.steeld, 'Z', seg=14); K.rod((10.0, 10.0, 22.4), (10.0, 10.0, 30.0), 0.18, M.galv)
    for z in (25.0, 27.5): K.rod((10.0, 10.0, z), (11.6, 10.0, z), 0.05, M.galv)
    lamp_glow(K, (10.0, 10.0, 30.25), 0.32)
    K.rod((16.0, 6.0, 22.0), (16.0, 6.0, 25.5), 0.08, M.galv); K.box((16.0, 6.0, 25.8), (3.2, 0.4, 0.6), K.mat('hp_radar', '#c8d4e4', 'paint'), rz=0.5, bevel=0.06)
    A.bx(K, 9.0, 21.7, 1.0, 13.0, 22.1, 8.0, M.steeld, bevel=0.03); A.bx(K, 8.4, 21.8, 8.0, 13.6, 24.0, 8.4, M.steeld, bevel=0.03)
    A.star(K, (5.6, 22.16, 14.6), (0, 1, 0), 1.6)
    for x in (5.0, 16.5): A.window(K, (x, 22.0, 9.6), (0, 1, 0), 2.6, 2.4, M.gl, M.frame, sill=M.cap, lit=M.lit)
    for y in (6.0, 11.0, 16.5): A.window(K, (20.0, y, 9.6), (1, 0, 0), 2.6, 2.4, M.gl, M.frame, sill=M.cap, lit=M.lit)
    A.flood(K, M, (11.0, 22.2, 12.0), (0, 1, 0), 0.8)
    ac_unit(K, M, (21.2, 18.5, 1.0), (1, 0, 0), w=2.6, h=1.8, d=1.4)
    for x in (2.4, 19.6): K.rod((x, 22.6, 15.6), (x, 22.6, 1.4), 0.2, M.galv)
    # the hangar: precast side walls, the arched roof (ribbed sheets in the side's colour, dark seams every 6 along the barrel),
    # arched steel end frames, the east end's cladding over the doors, the doors (one leaf slid open on the dark hangar)
    A.concrete_block(K, M, 2, 28, 24, 68, 1.0, 2.6, 10.0, batter=0.8, wall=M.wall2)
    for x in (2.0, 8.0, 14.0, 20.0):
        for y in (27.7, 67.7): A.bx(K, x - (0.4 if x > 2 else 0.6), y, 2.4, x + 0.4, y + 0.6, 10.0, M.wall, bevel=0.05)
    roofm = make_mat(lin('#6288bb'), 'af_roof', 'paint', is_team=True, corrugate='X', k_age=1.5)
    NA = 40; bm = bmesh.new(); prof = []
    for i in range(NA + 1):
        t = math.pi * i / NA; prof.append((48.0 - 20.6 * math.cos(t), 10.0 + 10.6 * math.sin(t)))
    rows = [[bm.verts.new((x, y, z)) for (y, z) in prof] for x in (1.2, 24.8)]
    for i in range(NA): f = bm.faces.new((rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i])); f.smooth = True
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:   # (outward: away from the barrel's axis, so the roof's shading and grime read from outside)
        c = f.calc_center_median()
        if f.normal.dot(Vector((0, c.y - 48.0, c.z - 10.0))) < 0: f.normal_flip()
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=-0.35); K._obj(bm, 'hangar_roof', roofm, bevel=0)
    for y in range(28, 69, 6):
        t = math.acos(max(-1, min(1, (48.0 - y) / 20.6))); z = 10.0 + 10.6 * math.sin(t)
        K.box((13.0, y, z + 0.32), (23.6, 0.18, 0.14), M.bdark, rx=-(math.pi / 2 - t) if y > 48 else (math.pi / 2 - t), bevel=0)
    for x in (2.0, 24.0):   # the end walls inside the arch (cladding), the arched end frames
        bm = bmesh.new(); vs = [bm.verts.new((x, y, z)) for (y, z) in prof]; f = bm.faces.new(vs)
        if f.normal.x * (1 if x > 10 else -1) < 0: f.normal_flip()
        bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=-0.3); K._obj(bm, 'end', make_mat(lin('#8a9096'), 'af_end', 'paint', corrugate='Y', k_age=1.4), bevel=0)
        for (p0, p1) in zip(prof, prof[1:]): K.rod((x + (0.35 if x > 10 else -0.35), p0[0], p0[1]), (x + (0.35 if x > 10 else -0.35), p1[0], p1[1]), 0.22, M.steeld)
    hd = make_mat(lin('#55595a'), 'af_door', 'paint', k_age=1.4)
    A.bx(K, 23.6, 34.0, 1.0, 24.0, 62.0, 9.2, K.mat('af_dark', '#0d0e0e', 'ground'), bevel=0)
    for k, (y0, y1) in enumerate(((34.0, 41.0), (41.0, 48.0), (55.0, 62.0), (51.0, 58.0))):
        off = 0.25 + 0.3 * (k % 2) + (0.5 if k == 3 else 0)
        A.bx(K, 24.0 + off - 0.15, y0 + 0.05, 1.1, 24.0 + off + 0.15, y1 - 0.05, 9.4, hd, bevel=0.04)
        for z in (3.0, 5.6, 8.2): A.bx(K, 24.0 + off + 0.1, y0 + 0.3, z, 24.0 + off + 0.22, y1 - 0.3, z + 0.12, M.steeld, bevel=0)
    A.bx(K, 23.8, 33.4, 9.4, 25.6, 62.6, 10.2, M.steeld, bevel=0.04)
    A.bx(K, 24.1, 33.6, 0.98, 26.4, 62.4, 1.1, M.dark, bevel=0)
    for k in range(10): A.bx(K, 24.1, 34.6 + k * 2.8, 1.06, 26.2, 35.1 + k * 2.8, 1.14, M.haz, bevel=0)
    A.star(K, (24.5, 48.0, 15.0), (1, 0, 0), 2.6)
    A.flood(K, M, (24.6, 33.0, 9.0), (1, 0, 0), 0.8); A.flood(K, M, (24.6, 63.0, 9.0), (1, 0, 0), 0.8)
    A.point_light(K, (21.0, 52.5, 6.0), 60.0, '#ffd8a0', radius=1.0)
    # apron equipment: a tow tractor and a fuel bowser by the hangar, a fire point, a floodlight mast, a windsock
    trac = K.mat('af_trac', '#c9a232', 'paint', k_age=1.4)
    A.bx(K, 27.0, 64.0, 1.6, 31.0, 66.4, 3.2, trac, bevel=0.15); A.bx(K, 27.4, 64.4, 3.2, 29.0, 66.0, 4.4, trac, bevel=0.1)
    for (x, y) in ((27.8, 64.0), (30.2, 64.0), (27.8, 66.4), (30.2, 66.4)): K.cyl((x, y, 1.6), 0.6, 0.45, M.rub, 'Y', seg=14)
    bw = make_mat(lin('#d6d3c9'), 'af_bowser', 'paint', k_age=1.4)
    A.bx(K, 27.0, 4.0, 1.6, 30.0, 7.0, 4.4, K.mat('af_cabw', '#5b7fb0', 'paint', is_team=True), bevel=0.15)
    K.cyl((35.0, 5.5, 3.6), 1.6, 9.0, bw, 'X', seg=24); A.bx(K, 30.2, 4.2, 1.6, 39.8, 6.8, 2.2, M.dark, bevel=0.05)
    for x in (28.5, 33.0, 37.5):
        for y in (4.0, 7.0): K.cyl((x, y, 1.6), 0.6, 0.45, M.rub, 'Y', seg=14)
    A.bx(K, 27.6, 7.0, 2.8, 29.4, 7.06, 3.9, M.gl, bevel=0)
    K.rod((22.6, 26.0, 1.0), (22.6, 26.0, 15.0), 0.18, M.galv)
    for dy in (-0.8, 0.8): A.flood(K, M, (22.6, 26.0 + dy, 15.0), (1, 0, 0), 0.9)
    red = K.mat('hp_red', '#a02a22', 'paint')
    A.bx(K, 26.0, 24.0, 1.0, 27.6, 26.0, 4.6, red, bevel=0.06); A.bx(K, 27.6, 24.4, 1.6, 27.7, 25.6, 4.0, M.white, bevel=0)
    return K.objs
DETAIL['allies_airfield'] = detail_allies_airfield
