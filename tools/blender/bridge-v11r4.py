"""Red Horizon V11 bridge revision 4 (Gate 2): the bridge built as a textured 3D model in Blender and rendered into the
modular five-layer PNGs of docs/v11-bridge-production-spec.md (canvases, origins and module lengths unchanged).

Run with Blender's Python module (pip install bpy; no Blender window needed):
  python tools/blender/bridge-v11r4.py <out dir> [samples]       modules: bridge-{x,y}-{module}-{layer}.png, manifest
  python tools/blender/bridge-v11r4.py <out dir> [samples] review  also the review renders (assembled, close-ups)

Original work, made procedurally here from the owner's approved revision 4 concept (2026-12-01); no external textures.
Coordinates: game world units (1 = 1/24 of a map cell). Blender X = game x, Blender Y = -game y, Z up. The camera is the
game's: orthographic, 30 degrees above the ground, the map turned 45 degrees, 4 px a view pixel (the delivery scale).
Materials are in world space and periodic along the bridge every 96 units (4 cells), the repeat of the module sequence
(START, MID1, MIDP1, MID2, MIDP2, MID1, ...), so each module drawn anywhere joins its neighbours exactly."""
import bpy, addon_utils, math, sys, os, json
from mathutils import Vector, Matrix

OUT = sys.argv[1] if len(sys.argv) > 1 else 'out'
SAMPLES = int(sys.argv[2]) if len(sys.argv) > 2 else 192
REVIEW = len(sys.argv) > 3 and sys.argv[3] == 'review'
os.makedirs(OUT, exist_ok=True)

K = 4                      # delivery px per view px
W = 81.6                   # bridge width, outside of parapet to outside of parapet
HW = W / 2
PAR_H, PAR_T = 5.2, 2.4    # parapet height above the deck and thickness
FASCIA = 3.2               # deck slab / edge beam depth
WATER = -8.0               # water surface (revision 3: -10; the owner: a little less pier showing than the concept)
PERIOD = 96.0              # the materials' repeat along the bridge (4 modules)
CELL = 24.0
MODS = [('start', 0, 36), ('mid1', 36, 24), ('midp1', 60, 24), ('mid2', 84, 24), ('midp2', 108, 24), ('end', 204, 36)]
SEQ = ['start', 'mid1', 'midp1', 'mid2', 'midp2', 'mid1', 'midp1', 'mid2', 'end']
CANVAS = {'x': {'start': (350, 240, 124, 80), 'end': (350, 240, 124, 80), 'mid': (316, 222, 124, 80)},
          'y': {'start': (350, 240, 226, 80), 'end': (350, 240, 226, 80), 'mid': (316, 222, 192, 80)}}
LAYERS = ['supports', 'shadow', 'deck', 'railfar', 'railnear']
TOTAL = 240.0

addon_utils.enable('cycles', default_set=True)
sc = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.samples = SAMPLES
sc.cycles.use_denoising = False
sc.cycles.max_bounces = 4
sc.render.film_transparent = True
sc.view_settings.view_transform = 'Standard'
sc.view_settings.look = 'None'
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'
sc.render.filter_size = 1.2

# ---------------------------------------------------------------------------------------------------------------- materials
def nodes_mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return m, nt, bsdf

def math_node(nt, op, a, b=None):
    n = nt.nodes.new('ShaderNodeMath'); n.operation = op
    for i, v in enumerate([a, b]):
        if v is None: continue
        if isinstance(v, (int, float)): n.inputs[i].default_value = v
        else: nt.links.new(v, n.inputs[i])
    return n.outputs[0]

def periodic_coords(nt, axis_u):
    """A 3D vector that is periodic along the bridge (u, every PERIOD) and continuous across it, plus W: noise sampled on
    a cylinder (R cos, R sin of u's angle; v; z) is seamless where a module's end meets the next one's start."""
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(geo.outputs['Position'], sep.inputs[0])
    u = sep.outputs['X'] if axis_u == 'x' else sep.outputs['Y']
    v = sep.outputs['Y'] if axis_u == 'x' else sep.outputs['X']
    if axis_u == 'y': u = math_node(nt, 'MULTIPLY', u, -1.0)   # (Blender -Y is game +y)
    ang = math_node(nt, 'MULTIPLY', u, 2 * math.pi / PERIOD)
    R = PERIOD / (2 * math.pi)
    cx = math_node(nt, 'MULTIPLY', math_node(nt, 'COSINE', ang), R)
    cy = math_node(nt, 'MULTIPLY', math_node(nt, 'SINE', ang), R)
    comb = nt.nodes.new('ShaderNodeCombineXYZ')
    nt.links.new(cx, comb.inputs[0]); nt.links.new(cy, comb.inputs[1]); nt.links.new(v, comb.inputs[2])
    return comb.outputs[0], sep.outputs['Z'], u, v

def noise4(nt, vec, w, scale, detail=6, rough=0.55):
    n = nt.nodes.new('ShaderNodeTexNoise'); n.noise_dimensions = '4D'
    n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough
    nt.links.new(vec, n.inputs['Vector']); nt.links.new(w, n.inputs['W'])
    return n.outputs['Fac']

def ramp(nt, fac, stops):
    r = nt.nodes.new('ShaderNodeValToRGB'); cr = r.color_ramp
    while len(cr.elements) > 1: cr.elements.remove(cr.elements[-1])
    cr.elements[0].position = stops[0][0]; cr.elements[0].color = stops[0][1]
    for p, c in stops[1:]:
        e = cr.elements.new(p); e.color = c
    nt.links.new(fac, r.inputs[0])
    return r.outputs[0]

def srgb(r, g, b, a=1.0):
    f = lambda c: (c / 255) ** 2.2
    return (f(r), f(g), f(b), a)

def mix_col(nt, fac, a, b):
    n = nt.nodes.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = 'MIX'
    for v, slot in [(fac, 0), (a, 6), (b, 7)]:
        if isinstance(v, tuple): n.inputs[slot].default_value = v
        elif isinstance(v, (int, float)): n.inputs[slot].default_value = v
        else: nt.links.new(v, n.inputs[slot])
    return n.outputs[2]

def clamp01(nt, x): return math_node(nt, 'MINIMUM', math_node(nt, 'MAXIMUM', x, 0.0), 1.0)

def concrete_mat(name, axis_u, base, dark, stain=0.55, scale=0.06, joints=0.0, base_grime=0.0, waterline=0.0):
    """Aged concrete, a warm-neutral grey (Gate 2B): broad irregular blotches (not fine speckle, which vanishes when the
    sprite is shrunk), vertical water stains, grime in the block joints (joints > 0: blocks every 12 units along the
    bridge) and along the base of a face (base_grime: the parapets' foot on the deck), dark damp at the water line (piers),
    and restrained moss in the damp, recessed places."""
    m, nt, b = nodes_mat(name)
    vec, z, u, v = periodic_coords(nt, axis_u)
    big = noise4(nt, vec, math_node(nt, 'MULTIPLY', z, 0.12), scale, 4, 0.55)
    mid = noise4(nt, vec, math_node(nt, 'ADD', math_node(nt, 'MULTIPLY', z, 0.3), 3.0), scale * 3, 4, 0.5)
    c = ramp(nt, big, [(0.28, srgb(*dark)), (0.58, srgb(*base)), (0.8, srgb(base[0] + 10, base[1] + 10, base[2] + 9))])
    c = mix_col(nt, clamp01(nt, math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', mid, 0.52), 1.6)), c, srgb(dark[0] - 8, dark[1] - 8, dark[2] - 8))
    fine = noise4(nt, vec, math_node(nt, 'MULTIPLY', z, 1.1), scale * 10, 5, 0.6)
    c = mix_col(nt, math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', fine, 0.5), 0.25), c, srgb(80, 78, 74))
    # vertical water stains: fast across the face, slow down it; strongest under the top edge, fading downward
    streak = noise4(nt, vec, math_node(nt, 'ADD', math_node(nt, 'MULTIPLY', z, 0.012), 7.0), scale * 7, 2, 0.3)
    st = clamp01(nt, math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', streak, 0.55), 5.0))
    c = mix_col(nt, math_node(nt, 'MULTIPLY', st, stain), c, srgb(66, 65, 60))
    recess = None
    if joints:
        mu = math_node(nt, 'MODULO', math_node(nt, 'ADD', u, 1200.0), 12.0)
        jd = math_node(nt, 'MINIMUM', mu, math_node(nt, 'SUBTRACT', 12.0, mu))
        jg = clamp01(nt, math_node(nt, 'SUBTRACT', 1.0, math_node(nt, 'DIVIDE', jd, 1.1)))
        c = mix_col(nt, math_node(nt, 'MULTIPLY', jg, joints), c, srgb(48, 47, 43))
        recess = jg
    if base_grime:
        bg = clamp01(nt, math_node(nt, 'SUBTRACT', 1.0, math_node(nt, 'DIVIDE', z, 1.4)))
        c = mix_col(nt, math_node(nt, 'MULTIPLY', bg, base_grime), c, srgb(58, 55, 48))
        recess = bg if recess is None else math_node(nt, 'MAXIMUM', recess, bg)
    if waterline:
        wl = clamp01(nt, math_node(nt, 'SUBTRACT', 1.0, math_node(nt, 'DIVIDE', math_node(nt, 'SUBTRACT', z, WATER), 2.6)))
        c = mix_col(nt, math_node(nt, 'MULTIPLY', wl, waterline), c, srgb(50, 55, 46))
        recess = wl if recess is None else math_node(nt, 'MAXIMUM', recess, wl)
    # grime low on faces under the deck
    low = clamp01(nt, math_node(nt, 'DIVIDE', math_node(nt, 'SUBTRACT', -0.5, z), 10.0))
    c = mix_col(nt, math_node(nt, 'MULTIPLY', low, 0.4), c, srgb(62, 64, 58))
    # moss: only in damp, recessed places (joints, bases, the water line) and sparse there
    moss = noise4(nt, vec, math_node(nt, 'ADD', math_node(nt, 'MULTIPLY', z, 0.2), 13.0), scale * 4, 3, 0.5)
    mm = clamp01(nt, math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', moss, 0.5), 4.0))
    if recess is not None: mm = math_node(nt, 'MULTIPLY', mm, recess)
    else: mm = math_node(nt, 'MULTIPLY', mm, 0.25)
    c = mix_col(nt, math_node(nt, 'MULTIPLY', mm, 0.55), c, srgb(84, 94, 62))
    nt.links.new(c, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.9
    bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.3
    nt.links.new(math_node(nt, 'ADD', math_node(nt, 'MULTIPLY', mid, 0.6), math_node(nt, 'MULTIPLY', fine, 0.4)), bump.inputs['Height'])
    nt.links.new(bump.outputs[0], b.inputs['Normal'])
    return m

def asphalt_mat(axis_u):
    """Weathered dark asphalt (Gate 2B): broad tonal variation, worn lighter wheel paths broken up by wear, rectangular
    repaired patches, irregular cracks, dirt along the parapet bases; the faded broken centre line (12 on, 12 off).
    Broad, readable detail first: it is seen shrunk to a quarter at gameplay zoom."""
    m, nt, b = nodes_mat('asphalt_' + axis_u)
    vec, z, u, v = periodic_coords(nt, axis_u)
    w0 = math_node(nt, 'MULTIPLY', z, 0.0)
    broad = noise4(nt, vec, w0, 0.07, 3, 0.5)
    c = ramp(nt, broad, [(0.3, srgb(38, 39, 40)), (0.5, srgb(54, 55, 56)), (0.72, srgb(74, 74, 73))])
    grain = noise4(nt, vec, math_node(nt, 'ADD', w0, 2.0), 1.2, 4, 0.6)
    c = mix_col(nt, math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', grain, 0.5), 0.35), c, srgb(30, 31, 32))
    av = math_node(nt, 'ABSOLUTE', v)
    def band(c0, wdt):
        d = math_node(nt, 'ABSOLUTE', math_node(nt, 'SUBTRACT', av, c0))
        return clamp01(nt, math_node(nt, 'SUBTRACT', 1.0, math_node(nt, 'DIVIDE', d, wdt)))
    wear = noise4(nt, vec, math_node(nt, 'ADD', w0, 17.0), 0.25, 3, 0.5)
    wheel = math_node(nt, 'MULTIPLY', math_node(nt, 'ADD', band(9.5, 4.5), band(27, 4.5)), clamp01(nt, math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', wear, 0.3), 1.6)))
    c = mix_col(nt, math_node(nt, 'MULTIPLY', clamp01(nt, wheel), 0.42), c, srgb(108, 106, 100))
    # repaired patches: rectangles on a 16 x 12 grid, about 1 cell in 9, inset by a random amount, a little darker and smoother
    # with a sealed dark rim
    um = math_node(nt, 'MODULO', math_node(nt, 'ADD', u, 960.0), 96.0)
    cu = math_node(nt, 'FLOOR', math_node(nt, 'DIVIDE', um, 16.0)); cv = math_node(nt, 'FLOOR', math_node(nt, 'DIVIDE', math_node(nt, 'ADD', v, 60.0), 12.0))
    wn = nt.nodes.new('ShaderNodeTexWhiteNoise'); wn.noise_dimensions = '2D'
    cc = nt.nodes.new('ShaderNodeCombineXYZ'); nt.links.new(cu, cc.inputs[0]); nt.links.new(cv, cc.inputs[1]); nt.links.new(cc.outputs[0], wn.inputs['Vector'])
    pick = math_node(nt, 'GREATER_THAN', wn.outputs['Value'], 0.89)
    fu = math_node(nt, 'DIVIDE', math_node(nt, 'MODULO', um, 16.0), 16.0); fv = math_node(nt, 'DIVIDE', math_node(nt, 'MODULO', math_node(nt, 'ADD', v, 60.0), 12.0), 12.0)
    inr = math_node(nt, 'MULTIPLY', math_node(nt, 'MULTIPLY', math_node(nt, 'GREATER_THAN', fu, 0.12), math_node(nt, 'LESS_THAN', fu, 0.9)),
                    math_node(nt, 'MULTIPLY', math_node(nt, 'GREATER_THAN', fv, 0.15), math_node(nt, 'LESS_THAN', fv, 0.85)))
    rim = math_node(nt, 'MULTIPLY', math_node(nt, 'MULTIPLY', math_node(nt, 'GREATER_THAN', fu, 0.08), math_node(nt, 'LESS_THAN', fu, 0.94)),
                    math_node(nt, 'MULTIPLY', math_node(nt, 'GREATER_THAN', fv, 0.1), math_node(nt, 'LESS_THAN', fv, 0.9)))
    road = math_node(nt, 'LESS_THAN', av, HW - PAR_T - 2.0)
    patch = math_node(nt, 'MULTIPLY', math_node(nt, 'MULTIPLY', pick, inr), road)
    prim = math_node(nt, 'MULTIPLY', math_node(nt, 'MULTIPLY', pick, math_node(nt, 'SUBTRACT', rim, inr)), road)
    c = mix_col(nt, math_node(nt, 'MULTIPLY', prim, 0.6), c, srgb(30, 30, 30))
    c = mix_col(nt, math_node(nt, 'MULTIPLY', patch, 0.6), c, srgb(42, 43, 45))
    # cracks: warped Voronoi edges, irregular, in about half the deck
    vor = nt.nodes.new('ShaderNodeTexVoronoi'); vor.voronoi_dimensions = '4D'; vor.feature = 'DISTANCE_TO_EDGE'
    vor.inputs['Scale'].default_value = 0.14
    warp = nt.nodes.new('ShaderNodeVectorMath'); warp.operation = 'ADD'
    wn2 = nt.nodes.new('ShaderNodeTexNoise'); wn2.noise_dimensions = '4D'; wn2.inputs['Scale'].default_value = 0.45
    nt.links.new(vec, wn2.inputs['Vector']); nt.links.new(math_node(nt, 'ADD', w0, 9.0), wn2.inputs['W'])
    sw = nt.nodes.new('ShaderNodeVectorMath'); sw.operation = 'SCALE'; sw.inputs['Scale'].default_value = 3.5
    nt.links.new(wn2.outputs['Color'], sw.inputs[0])
    nt.links.new(vec, warp.inputs[0]); nt.links.new(sw.outputs[0], warp.inputs[1])
    nt.links.new(warp.outputs[0], vor.inputs['Vector']); nt.links.new(math_node(nt, 'ADD', w0, 3.0), vor.inputs['W'])
    crack = math_node(nt, 'LESS_THAN', vor.outputs['Distance'], 0.02)
    cmask = math_node(nt, 'GREATER_THAN', noise4(nt, vec, math_node(nt, 'ADD', w0, 11.0), 0.08, 2, 0.5), 0.56)
    crack = math_node(nt, 'MULTIPLY', math_node(nt, 'MULTIPLY', crack, cmask), math_node(nt, 'SUBTRACT', 1.0, patch))
    c = mix_col(nt, math_node(nt, 'MULTIPLY', crack, 0.72), c, srgb(24, 24, 24))
    # dirt and grime along the parapet bases (the outer 4 units of the roadway)
    curb = clamp01(nt, math_node(nt, 'DIVIDE', math_node(nt, 'SUBTRACT', av, HW - PAR_T - 4.0), 4.0))
    dn = noise4(nt, vec, math_node(nt, 'ADD', w0, 23.0), 0.4, 3, 0.5)
    c = mix_col(nt, math_node(nt, 'MULTIPLY', curb, math_node(nt, 'ADD', 0.35, math_node(nt, 'MULTIPLY', dn, 0.4))), c, srgb(74, 66, 52))
    # centre line: faded broken dashes
    on = math_node(nt, 'LESS_THAN', math_node(nt, 'MODULO', math_node(nt, 'ADD', u, 1000.0), 24.0), 12.0)
    line = math_node(nt, 'MULTIPLY', on, math_node(nt, 'LESS_THAN', av, 0.65))
    inside = math_node(nt, 'MULTIPLY', math_node(nt, 'GREATER_THAN', u, 14.0), math_node(nt, 'LESS_THAN', u, TOTAL - 14.0))
    lw = math_node(nt, 'GREATER_THAN', noise4(nt, vec, math_node(nt, 'ADD', w0, 5.0), 0.9, 4, 0.6), 0.38)
    line = math_node(nt, 'MULTIPLY', math_node(nt, 'MULTIPLY', line, inside), math_node(nt, 'MULTIPLY', lw, 0.7))
    c = mix_col(nt, line, c, srgb(170, 144, 66))
    nt.links.new(c, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.93
    bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.4
    nt.links.new(math_node(nt, 'SUBTRACT', math_node(nt, 'MULTIPLY', grain, 0.5), math_node(nt, 'ADD', crack, math_node(nt, 'MULTIPLY', patch, -0.2))), bump.inputs['Height'])
    nt.links.new(bump.outputs[0], b.inputs['Normal'])
    return m

def slab_mat(axis_u, outer_lo, outer_hi):
    """Pale worn approach slab: joints every 6 units, dirt from the road, and its outer end fading out (alpha) over 5 units
    into the dirt road it sits on (outer_lo..outer_hi: the u range of the fade, 0 at outer_lo)."""
    m, nt, b = nodes_mat('slab_%s_%d' % (axis_u, outer_lo))
    vec, z, u, v = periodic_coords(nt, axis_u)
    w0 = math_node(nt, 'MULTIPLY', z, 0.0)
    g = noise4(nt, vec, w0, 0.9, 7, 0.7)
    c = ramp(nt, g, [(0.3, srgb(150, 146, 136)), (0.7, srgb(178, 174, 164))])
    dirt = noise4(nt, vec, math_node(nt, 'ADD', w0, 4.0), 0.18, 4, 0.55)
    c = mix_col(nt, math_node(nt, 'MULTIPLY', math_node(nt, 'GREATER_THAN', dirt, 0.52), 0.55), c, srgb(150, 126, 92))
    joint = math_node(nt, 'LESS_THAN', math_node(nt, 'MODULO', math_node(nt, 'ADD', u, 1000.0), 6.0), 0.35)
    jv = math_node(nt, 'LESS_THAN', math_node(nt, 'MODULO', math_node(nt, 'ADD', v, 1000.0), 13.6), 0.35)
    c = mix_col(nt, math_node(nt, 'MULTIPLY', math_node(nt, 'MAXIMUM', joint, jv), 0.5), c, srgb(104, 100, 92))
    # Gate 2B: broad discoloration, worn darker edges along the sides, sparse cracks
    disc = noise4(nt, vec, math_node(nt, 'ADD', w0, 8.0), 0.09, 3, 0.5)
    c = mix_col(nt, clamp01(nt, math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', disc, 0.5), 1.4)), c, srgb(128, 122, 110))
    side = clamp01(nt, math_node(nt, 'DIVIDE', math_node(nt, 'SUBTRACT', math_node(nt, 'ABSOLUTE', v), HW - 4.0), 4.0))
    c = mix_col(nt, math_node(nt, 'MULTIPLY', side, 0.55), c, srgb(118, 104, 82))
    vor = nt.nodes.new('ShaderNodeTexVoronoi'); vor.voronoi_dimensions = '4D'; vor.feature = 'DISTANCE_TO_EDGE'; vor.inputs['Scale'].default_value = 0.2
    nt.links.new(vec, vor.inputs['Vector']); nt.links.new(math_node(nt, 'ADD', w0, 6.0), vor.inputs['W'])
    ck = math_node(nt, 'MULTIPLY', math_node(nt, 'LESS_THAN', vor.outputs['Distance'], 0.02), math_node(nt, 'GREATER_THAN', disc, 0.55))
    c = mix_col(nt, math_node(nt, 'MULTIPLY', ck, 0.7), c, srgb(92, 88, 80))
    nt.links.new(c, b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.92
    # alpha: 0 at the outer end, 1 five units in, ragged
    t = math_node(nt, 'DIVIDE', math_node(nt, 'ABSOLUTE', math_node(nt, 'SUBTRACT', u, outer_lo)), abs(outer_hi - outer_lo))
    t = math_node(nt, 'ADD', t, math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', dirt, 0.5), 0.5))
    a = math_node(nt, 'MINIMUM', math_node(nt, 'MAXIMUM', t, 0.0), 1.0)
    nt.links.new(a, b.inputs['Alpha'])
    return m

def shadow_catcher_mat():
    m, nt, b = nodes_mat('catcher'); b.inputs['Base Color'].default_value = (0.2, 0.25, 0.3, 1); return m

# --------------------------------------------------------------------------------------------------------------- geometry
def box(name, run, u0, u1, v0, v1, z0, z1, mat, col):
    """A box in bridge coordinates (u along, v across: far side negative, z up), placed for the run (x: u = game x,
    v = game y; y: u = game y, v = game x)."""
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.active_object; o.name = name
    cu, cv, cz = (u0 + u1) / 2, (v0 + v1) / 2, (z0 + z1) / 2
    su, sv, sz = abs(u1 - u0), abs(v1 - v0), abs(z1 - z0)
    if run == 'x': gx, gy, dx, dy = cu, cv, su, sv
    else: gx, gy, dx, dy = cv, cu, sv, su
    o.location = (gx, -gy, cz); o.scale = (dx, dy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(mat)
    for c in o.users_collection: c.objects.unlink(o)
    col.objects.link(o)
    return o

def bevel(o, w=0.25, seg=2):
    md = o.modifiers.new('bv', 'BEVEL'); md.width = w; md.segments = seg; md.limit_method = 'ANGLE'

def build(run, overlap=True):
    """The whole 10-cell bridge for one run, every part tagged with its module and layer."""
    root = bpy.data.collections.new('bridge_' + run); sc.collection.children.link(root)
    M = {k: concrete_mat('conc_%s_%s' % (run, k), run, **kw) for k, kw in {
        # (Gate 2B: darker, aged warm-neutral greys; the caps clearly lighter than the faces; the ledge darker than the fascia)
        'par': dict(base=(118, 115, 108), dark=(80, 78, 72), stain=0.6, joints=0.85, base_grime=0.75),
        'cap': dict(base=(150, 146, 137), dark=(108, 105, 98), stain=0.25, joints=0.6),
        'beam': dict(base=(112, 109, 102), dark=(76, 74, 69), stain=0.7),
        'ledge': dict(base=(84, 82, 77), dark=(56, 55, 51), stain=0.5),
        'pier': dict(base=(116, 113, 106), dark=(78, 76, 70), stain=0.75, waterline=0.8),
        'abut': dict(base=(118, 114, 106), dark=(82, 79, 73), stain=0.6, waterline=0.6),
        'joint': dict(base=(44, 43, 40), dark=(32, 31, 29), stain=0.0)}.items()}
    asp = asphalt_mat(run)
    parts = []   # (object, module, layer)
    def add(o, mod, layer, bev=None):
        if bev: bevel(o, bev)
        parts.append((o, mod, layer)); return o
    def rnd(*a):   # deterministic 0..1 from numbers (positions taken modulo the 96-unit repeat, so chips repeat with it)
        x = math.sin(sum((v % PERIOD) * (12.9898 + 7.233 * j) for j, v in enumerate(a)) + 0.5) * 43758.5453
        return x - math.floor(x)
    def chip(o, u0c, u1c, v0c, v1c, z0c, z1c):   # a small notch knocked out of a block's edge (Gate 2B)
        c = box('cut', run, u0c, u1c, v0c, v1c, z0c, z1c, M['joint'], cutters)
        c.hide_render = True; c.display_type = 'WIRE'
        md = o.modifiers.new('chip', 'BOOLEAN'); md.object = c; md.operation = 'DIFFERENCE'
        cut_objs.append(c)
    cutters = bpy.data.collections.get('cutters') or bpy.data.collections.new('cutters')
    if cutters.name not in sc.collection.children: sc.collection.children.link(cutters)
    cut_objs = []
    seq_u, u = [], 0.0
    for m in SEQ:
        L = 36.0 if m in ('start', 'end') else 24.0; seq_u.append((m, u, u + L)); u += L
    for i, (m, u0, u1) in enumerate(seq_u):
        tag = '%s_%d' % (m, i)
        last = i == len(seq_u) - 1
        e1 = u1 + (0 if last or not overlap else 1.0)   # (1 unit, 4 px, of overlap under the next module; none for the review renders)
        d0 = u0 + 12.0 if m == 'start' else u0      # (the deck proper: after the start slab, before the end slab)
        d1 = u1 - 12.0 if m == 'end' else e1
        # deck slab: asphalt top between the curbs, concrete edge beam (fascia) all round
        add(box('deck_' + tag, run, d0, d1, -HW + PAR_T, HW - PAR_T, -0.4, 0.0, asp, root), i, 'deck')
        add(box('fascia_n_' + tag, run, d0, d1, HW - PAR_T, HW, -FASCIA, 0.0, M['beam'], root), i, 'deck', 0.12)
        add(box('fascia_f_' + tag, run, d0, d1, -HW, -HW + PAR_T, -FASCIA, 0.0, M['beam'], root), i, 'deck', 0.12)
        add(box('soffit_' + tag, run, d0, d1, -HW + PAR_T, HW - PAR_T, -FASCIA + 0.6, -0.4, M['beam'], root), i, 'deck')
        # longitudinal girders under the deck (visible in shade under the near fascia)
        for side in (1, -1):   # a ledge beam under each fascia, set well in, darker: a shadowed recess under the fascia
            v0, v1 = (HW - 4.0, HW - 1.6) if side > 0 else (-HW + 1.6, -HW + 4.0)
            add(box('ledge_%d_%s' % (side, tag), run, d0, d1, v0, v1, -FASCIA - 1.6, -FASCIA + 0.2, M['ledge'], root), i, 'supports', 0.12)
        # parapets: blocks 6 units long with a joint, on the deck's edge; a lighter cap on top
        for side, layer in ((1, 'railnear'), (-1, 'railfar')):
            v0, v1 = (HW - PAR_T, HW) if side > 0 else (-HW, -HW + PAR_T)
            pa, pb = d0, d1
            if m == 'start': pa = d0
            if m == 'end': pb = d1
            vin = v0 if side > 0 else v1            # (the parapet's inner face, toward the road)
            vout = v1 if side > 0 else v0
            inw = -side                             # (+v toward the road on the near side is -1)
            # a dark backing inside the run of blocks, so the joints read as deep recesses
            add(box('pback_%d_%s' % (side, tag), run, pa, pb, min(v0, v1) + 0.5, max(v0, v1) - 0.5, 0.0, PAR_H - 0.25, M['joint'], root), i, layer)
            k = pa
            while k < pb - 0.01:
                kb = min(pb, (math.floor(k / 12.0 + 1e-6) + 1) * 12.0)
                gap = 0.6 if abs(kb - pb) > 0.01 else 0.0
                ke = kb - gap
                blk = add(box('par_%d_%g_%s' % (side, k, tag), run, k, ke, v0, v1, 0.0, PAR_H - 0.9, M['par'], root), i, layer, 0.22)
                # a plinth course at the foot, 0.25 proud on the road side only (the outside stays on the footprint)
                pv = sorted([vin, vin + inw * 0.25]); pv = [min(pv[0], min(v0, v1)), max(pv[1], max(v0, v1))]
                add(box('plinth_%d_%g_%s' % (side, k, tag), run, k, ke, pv[0], pv[1], 0.0, 0.7, M['par'], root), i, layer, 0.15)
                # the cap: lighter, 0.3 proud on the road side
                cv = sorted([vin + inw * 0.3, vout])
                cap = add(box('cap_%d_%g_%s' % (side, k, tag), run, k, ke, cv[0], cv[1], PAR_H - 0.9, PAR_H, M['cap'], root), i, layer, 0.22)
                # edge damage: two notches on the cap's top edges, one on a block's vertical corner
                for n in range(2):
                    r = rnd(k, side, n); cu = k + 0.8 + r * max(0.1, ke - k - 2.4); ve = vin + inw * 0.3 if rnd(k, n, 3) > 0.45 else vout
                    chip(cap, cu, cu + 0.7 + 0.6 * rnd(k, n, 5), ve - 0.45, ve + 0.45, PAR_H - 0.45, PAR_H + 0.3)
                zc = 1.2 + 2.2 * rnd(k, side, 9); cu = ke - 0.5 if rnd(k, side, 7) > 0.5 else k - 0.1
                chip(blk, cu, cu + 0.6, vout - 0.4, vout + 0.4, zc, zc + 0.6)
                k = kb
            if m in ('start', 'end'):   # square end blocks where the parapets stop
                ue = d0 if m == 'start' else d1
                add(box('post_%d_%s' % (side, tag), run, ue - (0 if m == 'start' else 3.0), ue + (3.0 if m == 'start' else 0), v0 - 0.3, v1 + 0.3, 0.0, PAR_H + 0.8, M['cap'], root), i, layer, 0.25)
        # piers under MID-P modules, in the middle: a cap beam across and a wall pier with a footing in the water
        if m.startswith('midp'):
            pu = u0 + 12.0
            # (the wall pier stands proud of the deck on both sides, so its ends catch the light as in the concept: under the
            # deck everything is in the deck's shade)
            add(box('pcap_' + tag, run, pu - 3.4, pu + 3.4, -HW - 1.6, HW + 1.6, -FASCIA - 1.6, -FASCIA, M['pier'], root), i, 'supports', 0.25)
            add(box('pier_' + tag, run, pu - 2.4, pu + 2.4, -HW - 2.8, HW + 2.8, WATER - 1.0, -FASCIA - 1.6, M['pier'], root), i, 'supports', 0.6)
            add(box('pfoot_' + tag, run, pu - 3.2, pu + 3.2, -HW - 3.6, HW + 3.6, WATER - 1.5, WATER + 0.45, M['pier'], root), i, 'supports', 0.3)
        # abutments and approach slabs at the ends
        if m in ('start', 'end'):
            out_lo, out_hi = (u0, u0 + 5.0) if m == 'start' else (u1, u1 - 5.0)
            s0, s1 = (u0, u0 + 12.0) if m == 'start' else (u1 - 12.0, u1)
            add(box('slab_' + tag, run, s0, s1, -HW, HW, -0.05, 0.02, slab_mat(run, out_lo, out_hi), root), i, 'deck')   # (thin: it lies on the bank)
            wa = d0 - 4.0 if m == 'start' else d1
            add(box('abut_' + tag, run, wa, wa + 4.0, -HW - 1.5, HW + 1.5, WATER - 1.5, -0.3, M['abut'], root), i, 'supports', 0.3)
    build.cutters = cut_objs
    return parts, seq_u

# ---------------------------------------------------------------------------------------------------------------- lighting
def setup_light():
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.62, 0.68, 0.78, 1); bg.inputs[1].default_value = 0.8
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 3.0; sun.angle = math.radians(2.0); sun.color = (1.0, 0.97, 0.92)
    so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so)
    # light from the screen's upper left (game -x, +y, up): it travels toward game (+x, -y) and down, so lit faces look up and
    # to the left, the near (down-left) faces are lit at a slant, and shadows fall to the right and a little down
    d = Vector((1.0, 0.6, -1.25)).normalized()   # (Blender: game x, Blender +Y = game -y, down)
    so.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    # a soft fill from the camera's side, without shadows (as game sprites are lit): faces turned from the sun stay a
    # readable mid-dark grey instead of black
    fill = bpy.data.lights.new('fill', 'SUN'); fill.energy = 0.55; fill.angle = math.radians(30); fill.use_shadow = False
    fo = bpy.data.objects.new('fill', fill); sc.collection.objects.link(fo)
    fd = Vector((-0.55, 0.55, -0.6)).normalized()   # (travelling from the viewer's side, game (+x, +y), into the scene)
    fo.rotation_euler = fd.to_track_quat('-Z', 'Y').to_euler()

def camera():
    cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'; cam.sensor_fit = 'HORIZONTAL'
    co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
    # looking from game (+x, +y) (Blender +X, -Y), 30 degrees down
    d = Vector((math.cos(math.radians(30)) / math.sqrt(2), -math.cos(math.radians(30)) / math.sqrt(2), math.sin(math.radians(30))))
    co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    return co, d

def aim(co, d, target, wpx, hpx, ox, oy):
    """Frame: the canvas is wpx x hpx at 4 px a view px, and the game point `target` (Blender coords) lands at (ox, oy)."""
    cam = co.data; cam.ortho_scale = wpx / K
    sc.render.resolution_x, sc.render.resolution_y = wpx, hpx; sc.render.resolution_percentage = 100
    co.location = Vector(target) + d * 400.0
    cam.shift_x = (wpx / 2 - ox) / max(wpx, hpx)
    cam.shift_y = (oy - hpx / 2) / max(wpx, hpx)
    cam.clip_end = 2000
    bpy.context.view_layer.update()

def project(co, p):
    from bpy_extras.object_utils import world_to_camera_view
    r = world_to_camera_view(sc, co, Vector(p))
    return (r.x * sc.render.resolution_x, (1 - r.y) * sc.render.resolution_y)

def set_vis(parts, show):
    """show(module_index, layer) -> visible to the camera; everything else still casts shadows."""
    for o, i, layer in parts:
        o.hide_render = False
        o.visible_camera = bool(show(i, layer))
        o.visible_shadow = True

# ---------------------------------------------------------------------------------------------------------------- render
setup_light()
co, D = camera()
catcher_col = bpy.data.collections.new('catcher'); sc.collection.children.link(catcher_col)
manifest = {'revision': 4, 'delivery_scale': 4, 'files': [], 'sequence': SEQ, 'source': 'tools/blender/bridge-v11r4.py',
            'water_height_world': WATER, 'parapet_height_world': PAR_H}
checks = {}
for run in ('x', 'y'):
    parts, seq_u = build(run)
    # the shadow catcher: a plane at the water level under each module only (so each module's shadow layer holds the
    # shadow that falls on its own stretch, cast by the whole bridge)
    for name, u0, L in MODS:
        idx = SEQ.index(name) if name != 'end' else len(SEQ) - 1
        mu0 = seq_u[idx][1]
        cw, ch, ox, oy = CANVAS[run]['mid' if name.startswith('mid') else name]
        gx, gy = (mu0, 0.0) if run == 'x' else (0.0, mu0)
        aim(co, D, (gx, -gy, 0.0), cw, ch, ox, oy)
        if name == 'mid1':   # check the camera against the spec's corner table
            pts = [(mu0, -HW), (mu0, HW), (mu0 + 24, -HW), (mu0 + 24, HW)]
            got = [project(co, ((p[0], -p[1], 0) if run == 'x' else (p[1], -p[0], 0))) for p in pts]
            checks[run] = [[round(a, 1), round(b, 1)] for a, b in got]
        for layer in LAYERS:
            cp = None
            if layer == 'shadow':
                e1 = seq_u[idx][2]   # (no overlap: two shadows over one strip would double)
                cp = box('catch', run, mu0, e1, -HW - 10, HW + 8, WATER - 0.05, WATER, shadow_catcher_mat(), catcher_col)   # (only where shadow falls: a band reaching past the canvas would be cut at its edges)
                cp.is_shadow_catcher = True; cp.visible_camera = True
                set_vis(parts, lambda i, l: False)
            else:
                set_vis(parts, lambda i, l, idx=idx, layer=layer: i == idx and l == layer)
                for o, i, l in parts:   # (other modules' parts of this layer are left out: coplanar with this one's overlap, they
                    if i != idx and l == layer: o.hide_render = True   # darkened its joins through shadow and bounce rays)
            fn = 'bridge-%s-%s-%s.png' % (run, name, layer)
            sc.render.filepath = os.path.join(OUT, fn)
            bpy.ops.render.render(write_still=True)
            if cp:
                bpy.data.objects.remove(cp, do_unlink=True)
                # the shadow's darkness capped as the spec asks (55%), the sky's own occlusion under the deck included
                from PIL import Image
                im = Image.open(sc.render.filepath); r, g, b, a = im.split()
                a = a.point(lambda x: int(x * 0.58)); Image.merge('RGBA', (r, g, b, a)).save(sc.render.filepath)
            manifest['files'].append({'file': fn, 'canvas': [cw, ch], 'origin': [ox, oy], 'run': run, 'module': name, 'layer': layer, 'length_world': L})
    if REVIEW:
        for o, _, _ in parts: bpy.data.objects.remove(o, do_unlink=True)
        for c in build.cutters: bpy.data.objects.remove(c, do_unlink=True)
        parts, seq_u = build(run, overlap=False)   # (one piece end to end: the modules' overlaps would z-fight here)
        # the whole bridge, all layers, on a transparent ground with its shadow on the water, at 4x
        set_vis(parts, lambda i, l: True)
        cp = box('catch_all', run, -40, TOTAL + 40, -HW - 80, HW + 80, WATER - 0.05, WATER, shadow_catcher_mat(), catcher_col)
        cp.is_shadow_catcher = True
        mid = (TOTAL / 2, 0.0) if run == 'x' else (0.0, TOTAL / 2)
        aim(co, D, (mid[0], -mid[1], 0.0), 1100, 640, 550, 300)
        sc.render.filepath = os.path.join(OUT, 'review-assembled-%s.png' % run); bpy.ops.render.render(write_still=True)
        # close-ups at 12 px a view px (3x the delivery scale)
        for nm, pt, wv in [('asphalt', (110, -8), (300, 200)), ('parapet', (100, HW), (300, 200)), ('pier', (72, HW - 6), (300, 220)), ('approach', (226, 4), (320, 220)), ('fascia', (120, HW), (300, 200))]:
            u, v = pt
            gx, gy = (u, v) if run == 'x' else (v, u)
            cam = co.data; aim(co, D, (gx, -gy, -2.0 if nm in ('pier', 'fascia') else 0.0), wv[0] * 3, wv[1] * 3, wv[0] * 1.5, wv[1] * 1.5)
            cam.ortho_scale = wv[0] / 12 * 3 / 3 * 1.0
            cam.ortho_scale = (wv[0] * 3) / 12
            sc.render.filepath = os.path.join(OUT, 'review-close-%s-%s.png' % (nm, run)); bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(cp, do_unlink=True)
    for o, _, _ in parts: bpy.data.objects.remove(o, do_unlink=True)
    for c in build.cutters: bpy.data.objects.remove(c, do_unlink=True)
manifest['camera_check_mid1_corners'] = checks
json.dump(manifest, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1)
print('done', checks)
