"""Red Horizon: the steel-rail bridge for the contributor's reskinned maps (Twin Lakes, Rivergate City, Berlin; contributor's
change by JGFortanelli, 2026-12-15), built to the owner's concept picture for Copper Bluffs (docs/v11-bridge-target-crop.png on
claude/ra2-models): grey steel box-girder rails along both sides, steel trestle supports, a dark road with yellow edge lines
and pale paved approach slabs. Adapted from tools/blender/bridge-v11r4.py (the owner's revision 4 script, claude/ra2-models):
the same camera, lighting, canvases, origins, module lengths and five layers, so tpack.js assembles it the same way; the
concrete parapets and wall piers are replaced. Original work, procedural, no external textures.

Run with Blender's Python module (pip install bpy; no Blender window needed):
  python tools/blender/bridge-steel.py <out dir> [samples]          the modules and the END variants, with manifest.json
Then pack: python3 tools/pics/pack-bridge-v11.py <out dir> <repo> bridge-steel"""
import bpy, addon_utils, math, sys, os, json
from mathutils import Vector, Matrix

OUT = sys.argv[1] if len(sys.argv) > 1 else 'out'
SAMPLES = int(sys.argv[2]) if len(sys.argv) > 2 else 192
REVIEW = len(sys.argv) > 3 and sys.argv[3] == 'review'
ENDS_ONLY = False   # (Gate 3: only the END variants, added to an existing output's manifest)
os.makedirs(OUT, exist_ok=True)

K = 4                      # delivery px per view px
W = 81.6                   # bridge width, outside of parapet to outside of parapet
HW = W / 2
PAR_H, PAR_T = 9.0, 3.6    # rail height above the deck and thickness (the steel girder)
FASCIA = 5.6               # deck slab / edge beam depth (the steel side girder's lower part)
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

def vor4(nt, vec, w, scale, feature='F1', rand=1.0):
    n = nt.nodes.new('ShaderNodeTexVoronoi'); n.voronoi_dimensions = '4D'; n.feature = feature
    n.inputs['Scale'].default_value = scale; n.inputs['Randomness'].default_value = rand
    nt.links.new(vec, n.inputs['Vector']); nt.links.new(w, n.inputs['W'])
    return n

def cell_rand(nt, a, b):
    """A random 0..1 for an integer cell (a, b): per-block tones, patch picks."""
    wn = nt.nodes.new('ShaderNodeTexWhiteNoise'); wn.noise_dimensions = '2D'
    cc = nt.nodes.new('ShaderNodeCombineXYZ'); nt.links.new(a, cc.inputs[0])
    if isinstance(b, (int, float)): cc.inputs[1].default_value = b
    else: nt.links.new(b, cc.inputs[1])
    nt.links.new(cc.outputs[0], wn.inputs['Vector'])
    return wn.outputs['Value']

def smooth(nt, x, lo, hi):   # 0 below lo, 1 above hi, linear between
    return clamp01(nt, math_node(nt, 'DIVIDE', math_node(nt, 'SUBTRACT', x, lo), hi - lo))

def concrete_mat(name, axis_u, base, dark, stain=0.55, scale=0.06, joints=0.0, base_grime=0.0, waterline=0.0, under_cap=0.0):
    """Aged concrete, warm-neutral grey (Gate 2C): a cast surface rather than a smooth one. Layers, broad to fine:
    each block its own tone (joints > 0: blocks every 12 units along the bridge, seeded per block and side); irregular
    discoloration in two hues (warm dirt, cool damp); vertical water stains, darker and denser under the cap's drip edge
    (under_cap > 0) and on the piers; localized grime where water and dirt sit (joints, the foot of a face, under the cap,
    the water line), each broken up by noise rather than an even band; exposed aggregate and small pits (bump and colour);
    worn, slightly lighter edges where the surface turns (Cycles pointiness on the bevels). Moss only in damp corners."""
    m, nt, b = nodes_mat(name)
    vec, z, u, v = periodic_coords(nt, axis_u)
    zz = lambda k, o=0.0: math_node(nt, 'ADD', math_node(nt, 'MULTIPLY', z, k), o)
    # block tone: about +-7% per block
    tone = None
    if joints:
        um = math_node(nt, 'MODULO', math_node(nt, 'ADD', u, 960.0), 96.0)
        bid = math_node(nt, 'FLOOR', math_node(nt, 'DIVIDE', um, 12.0))
        side = math_node(nt, 'GREATER_THAN', v, 0.0)
        tone = cell_rand(nt, bid, side)
    big = noise4(nt, vec, zz(0.1), scale, 3, 0.5)
    c = ramp(nt, big, [(0.25, srgb(*dark)), (0.55, srgb(*base)), (0.78, srgb(base[0] + 9, base[1] + 9, base[2] + 8))])
    if tone is not None:
        # (darker blocks toward one end of the range, a few lighter ones)
        c = mix_col(nt, math_node(nt, 'MULTIPLY', math_node(nt, 'ABSOLUTE', math_node(nt, 'SUBTRACT', tone, 0.5)), 0.9), c,
                    srgb(dark[0] - 6, dark[1] - 6, dark[2] - 6))
        c = mix_col(nt, math_node(nt, 'MULTIPLY', math_node(nt, 'GREATER_THAN', tone, 0.72), 0.35), c, srgb(base[0] + 14, base[1] + 13, base[2] + 11))
    # discoloration: warm dirt and cool damp, irregular, mid scale
    d1 = noise4(nt, vec, zz(0.25, 3.0), scale * 3.2, 4, 0.55)
    d2 = noise4(nt, vec, zz(0.25, 31.0), scale * 2.4, 4, 0.55)
    c = mix_col(nt, math_node(nt, 'MULTIPLY', smooth(nt, d1, 0.56, 0.72), 0.45), c, srgb(104, 92, 74))
    c = mix_col(nt, math_node(nt, 'MULTIPLY', smooth(nt, d2, 0.58, 0.74), 0.4), c, srgb(80, 84, 84))
    # cast surface: exposed aggregate (small lighter and darker stones) and pits
    ag = vor4(nt, vec, zz(1.0, 41.0), scale * 22)
    agc = ag.outputs['Color']
    sep = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(agc, sep.inputs[0])
    stone = sep.outputs[0]
    c = mix_col(nt, math_node(nt, 'MULTIPLY', math_node(nt, 'GREATER_THAN', stone, 0.82), 0.22), c, srgb(base[0] + 22, base[1] + 21, base[2] + 18))
    c = mix_col(nt, math_node(nt, 'MULTIPLY', math_node(nt, 'LESS_THAN', stone, 0.12), 0.2), c, srgb(dark[0] - 14, dark[1] - 14, dark[2] - 14))
    pit = vor4(nt, vec, zz(1.0, 53.0), scale * 14)
    pits = math_node(nt, 'MULTIPLY', math_node(nt, 'LESS_THAN', pit.outputs['Distance'], 0.11),
                     math_node(nt, 'GREATER_THAN', noise4(nt, vec, zz(0.3, 57.0), scale * 5, 2, 0.5), 0.5))
    c = mix_col(nt, math_node(nt, 'MULTIPLY', pits, 0.6), c, srgb(52, 50, 46))
    # vertical water stains (fast across the face, slow down it)
    streak = noise4(nt, vec, zz(0.012, 7.0), scale * 7, 2, 0.3)
    st = smooth(nt, streak, 0.56, 0.68)
    if under_cap:   # denser under the cap's drip edge, fading over 2.5 units down the face
        dz = clamp01(nt, math_node(nt, 'SUBTRACT', 1.0, math_node(nt, 'DIVIDE', math_node(nt, 'SUBTRACT', PAR_H - 0.9, z), 2.5)))
        st = math_node(nt, 'MAXIMUM', st, math_node(nt, 'MULTIPLY', smooth(nt, streak, 0.42, 0.6), math_node(nt, 'MULTIPLY', dz, under_cap)))
    c = mix_col(nt, math_node(nt, 'MULTIPLY', st, stain), c, srgb(62, 60, 55))
    # localized grime, broken up
    blot = noise4(nt, vec, zz(0.2, 61.0), scale * 6, 3, 0.55)
    recess = None
    if joints:
        mu = math_node(nt, 'MODULO', math_node(nt, 'ADD', u, 1200.0), 12.0)
        jd = math_node(nt, 'MINIMUM', mu, math_node(nt, 'SUBTRACT', 12.0, mu))
        jg = math_node(nt, 'MULTIPLY', clamp01(nt, math_node(nt, 'SUBTRACT', 1.0, math_node(nt, 'DIVIDE', jd, 1.3))), smooth(nt, blot, 0.3, 0.6))
        c = mix_col(nt, math_node(nt, 'MULTIPLY', jg, joints), c, srgb(44, 42, 37))
        recess = jg
    if base_grime:
        bg = math_node(nt, 'MULTIPLY', clamp01(nt, math_node(nt, 'SUBTRACT', 1.0, math_node(nt, 'DIVIDE', z, 1.6))), smooth(nt, blot, 0.25, 0.55))
        c = mix_col(nt, math_node(nt, 'MULTIPLY', bg, base_grime), c, srgb(70, 60, 44))
        recess = bg if recess is None else math_node(nt, 'MAXIMUM', recess, bg)
    if waterline:
        h = math_node(nt, 'SUBTRACT', z, WATER)
        wet = clamp01(nt, math_node(nt, 'SUBTRACT', 1.0, math_node(nt, 'DIVIDE', h, 3.2)))
        wet = math_node(nt, 'MULTIPLY', wet, math_node(nt, 'ADD', 0.6, math_node(nt, 'MULTIPLY', blot, 0.5)))
        c = mix_col(nt, math_node(nt, 'MULTIPLY', clamp01(nt, wet), waterline), c, srgb(46, 50, 42))
        algae = math_node(nt, 'MULTIPLY', clamp01(nt, math_node(nt, 'SUBTRACT', 1.0, math_node(nt, 'DIVIDE', h, 1.2))), smooth(nt, blot, 0.35, 0.55))
        c = mix_col(nt, math_node(nt, 'MULTIPLY', algae, 0.6), c, srgb(58, 70, 44))
        recess = wet if recess is None else math_node(nt, 'MAXIMUM', recess, wet)
    low = clamp01(nt, math_node(nt, 'DIVIDE', math_node(nt, 'SUBTRACT', -0.5, z), 10.0))
    c = mix_col(nt, math_node(nt, 'MULTIPLY', math_node(nt, 'MULTIPLY', low, 0.45), smooth(nt, blot, 0.2, 0.6)), c, srgb(60, 62, 56))
    moss = noise4(nt, vec, zz(0.2, 13.0), scale * 4, 3, 0.5)
    mm = smooth(nt, moss, 0.55, 0.7)
    mm = math_node(nt, 'MULTIPLY', mm, recess) if recess is not None else math_node(nt, 'MULTIPLY', mm, 0.15)
    c = mix_col(nt, math_node(nt, 'MULTIPLY', mm, 0.5), c, srgb(82, 92, 60))
    # worn edges: where the bevels turn, a little lighter, chipped darker in places
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    edge = smooth(nt, geo.outputs['Pointiness'], 0.53, 0.6)
    c = mix_col(nt, math_node(nt, 'MULTIPLY', edge, 0.3), c, srgb(base[0] + 26, base[1] + 25, base[2] + 22))
    c = mix_col(nt, math_node(nt, 'MULTIPLY', math_node(nt, 'MULTIPLY', edge, smooth(nt, d2, 0.62, 0.7)), 0.5), c, srgb(70, 67, 61))
    nt.links.new(c, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.92
    bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.45; bump.inputs['Distance'].default_value = 0.15
    h = math_node(nt, 'ADD', math_node(nt, 'MULTIPLY', ag.outputs['Distance'], 0.6), math_node(nt, 'MULTIPLY', pits, -0.8))
    nt.links.new(h, bump.inputs['Height']); nt.links.new(bump.outputs[0], b.inputs['Normal'])
    return m

def asphalt_mat(axis_u):
    """Weathered asphalt (Gate 2C): an aggregate surface instead of cloudy shading. Layers: binder with stones of several
    sizes (Voronoi cells, each its own tone); restrained mid-scale variation (ravelled lighter areas, darker oil and tar
    along the wheel paths); thin, warped, broken cracks with fine side branches; repaired areas with ragged, warped
    outlines and their own finer, darker mix; ochre road dust near the entrances and along the parapet bases; the faded
    broken centre line. Detail is weighted toward what survives a shrink to gameplay zoom: tonal areas and dark lines."""
    m, nt, b = nodes_mat('asphalt_' + axis_u)
    vec, z, u, v = periodic_coords(nt, axis_u)
    w0 = math_node(nt, 'MULTIPLY', z, 0.0)
    av = math_node(nt, 'ABSOLUTE', v)
    W = lambda k: math_node(nt, 'ADD', w0, k)
    # binder and aggregate: stones about 0.35 and 0.9 units across
    a1 = vor4(nt, vec, W(1.0), 2.6); a2 = vor4(nt, vec, W(2.0), 1.1)
    s1 = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(a1.outputs['Color'], s1.inputs[0])
    s2 = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(a2.outputs['Color'], s2.inputs[0])
    st = math_node(nt, 'ADD', math_node(nt, 'MULTIPLY', s1.outputs[0], 0.6), math_node(nt, 'MULTIPLY', s2.outputs[0], 0.4))
    c = ramp(nt, st, [(0.15, srgb(76, 72, 64)), (0.55, srgb(96, 91, 82)), (0.9, srgb(118, 112, 101))])
    binder = math_node(nt, 'LESS_THAN', a1.outputs['Distance'], 0.12)
    c = mix_col(nt, math_node(nt, 'MULTIPLY', binder, 0.5), c, srgb(30, 31, 32))
    # mid-scale variation, restrained: ravelled (lighter, greyer) areas and darker oil and tar
    mv = noise4(nt, vec, W(5.0), 0.16, 3, 0.5)
    c = mix_col(nt, math_node(nt, 'MULTIPLY', smooth(nt, mv, 0.55, 0.75), 0.35), c, srgb(88, 87, 84))
    c = mix_col(nt, math_node(nt, 'MULTIPLY', smooth(nt, mv, 0.42, 0.25), 0.3), c, srgb(34, 34, 35))
    def band(c0, wdt):
        d = math_node(nt, 'ABSOLUTE', math_node(nt, 'SUBTRACT', av, c0))
        return clamp01(nt, math_node(nt, 'SUBTRACT', 1.0, math_node(nt, 'DIVIDE', d, wdt)))
    wear = noise4(nt, vec, W(17.0), 0.3, 3, 0.5)
    wheel = math_node(nt, 'MULTIPLY', math_node(nt, 'ADD', band(9.5, 4.5), band(27, 4.5)), smooth(nt, wear, 0.3, 0.7))
    c = mix_col(nt, math_node(nt, 'MULTIPLY', clamp01(nt, wheel), 0.32), c, srgb(98, 96, 90))
    oil = math_node(nt, 'MULTIPLY', math_node(nt, 'ADD', band(18.5, 3.0), band(0.0, 0.1)), smooth(nt, noise4(nt, vec, W(19.0), 0.35, 3, 0.5), 0.55, 0.7))
    c = mix_col(nt, math_node(nt, 'MULTIPLY', clamp01(nt, oil), 0.25), c, srgb(52, 50, 46))
    # repaired areas: on a 16 x 12 grid, about 1 cell in 9, outlines warped and ragged, finer darker mix inside
    um = math_node(nt, 'MODULO', math_node(nt, 'ADD', u, 960.0), 96.0)
    pw = noise4(nt, vec, W(27.0), 0.5, 3, 0.6)
    pw2 = noise4(nt, vec, W(29.0), 0.5, 3, 0.6)
    uu = math_node(nt, 'ADD', um, math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', pw, 0.5), 5.0))
    vv = math_node(nt, 'ADD', math_node(nt, 'ADD', v, 60.0), math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', pw2, 0.5), 4.0))
    cu = math_node(nt, 'FLOOR', math_node(nt, 'DIVIDE', uu, 16.0)); cv = math_node(nt, 'FLOOR', math_node(nt, 'DIVIDE', vv, 12.0))
    r = cell_rand(nt, cu, cv); r2 = cell_rand(nt, math_node(nt, 'ADD', cu, 37.0), cv)
    pick = math_node(nt, 'GREATER_THAN', r, 0.89)
    fu = math_node(nt, 'DIVIDE', math_node(nt, 'MODULO', uu, 16.0), 16.0); fv = math_node(nt, 'DIVIDE', math_node(nt, 'MODULO', vv, 12.0), 12.0)
    insu = math_node(nt, 'ADD', 0.08, math_node(nt, 'MULTIPLY', r2, 0.2))   # (random inset: patches of different sizes)
    inr = math_node(nt, 'MULTIPLY', math_node(nt, 'MULTIPLY', math_node(nt, 'GREATER_THAN', fu, insu), math_node(nt, 'LESS_THAN', fu, math_node(nt, 'SUBTRACT', 1.0, insu))),
                    math_node(nt, 'MULTIPLY', math_node(nt, 'GREATER_THAN', fv, 0.14), math_node(nt, 'LESS_THAN', fv, 0.86)))
    road = math_node(nt, 'LESS_THAN', av, HW - PAR_T - 2.0)
    patch = math_node(nt, 'MULTIPLY', math_node(nt, 'MULTIPLY', pick, inr), road)
    pm = ramp(nt, s1.outputs[0], [(0.2, srgb(30, 31, 32)), (0.8, srgb(44, 45, 46))])
    c = mix_col(nt, math_node(nt, 'MULTIPLY', patch, 0.0), c, pm)   # (no dark repairs: they read as blotches in game)
    # cracks: thin, warped, broken into lengths, with fainter side branches
    def cracks(scale, wk, thick, keep, warpk):
        vo = nt.nodes.new('ShaderNodeTexVoronoi'); vo.voronoi_dimensions = '4D'; vo.feature = 'DISTANCE_TO_EDGE'
        vo.inputs['Scale'].default_value = scale
        wn2 = nt.nodes.new('ShaderNodeTexNoise'); wn2.noise_dimensions = '4D'; wn2.inputs['Scale'].default_value = 0.6
        wn2.inputs['Detail'].default_value = 6.0
        nt.links.new(vec, wn2.inputs['Vector']); nt.links.new(W(wk + 1.0), wn2.inputs['W'])
        sw = nt.nodes.new('ShaderNodeVectorMath'); sw.operation = 'SCALE'; sw.inputs['Scale'].default_value = warpk
        nt.links.new(wn2.outputs['Color'], sw.inputs[0])
        wp = nt.nodes.new('ShaderNodeVectorMath'); wp.operation = 'ADD'
        nt.links.new(vec, wp.inputs[0]); nt.links.new(sw.outputs[0], wp.inputs[1])
        nt.links.new(wp.outputs[0], vo.inputs['Vector']); nt.links.new(W(wk), vo.inputs['W'])
        line = smooth(nt, vo.outputs['Distance'], thick, thick * 0.35)   # (1 in the crack's core, soft edge)
        brk = smooth(nt, noise4(nt, vec, W(wk + 2.0), 0.9, 2, 0.5), 0.34, 0.46)   # (broken into lengths)
        area = math_node(nt, 'GREATER_THAN', noise4(nt, vec, W(wk + 3.0), 0.08, 2, 0.5), keep)
        return math_node(nt, 'MULTIPLY', math_node(nt, 'MULTIPLY', line, brk), area)
    ck = math_node(nt, 'MAXIMUM', cracks(0.14, 3.0, 0.022, 0.46, 4.0), math_node(nt, 'MULTIPLY', cracks(0.42, 43.0, 0.016, 0.5, 2.0), 0.7))
    ck = math_node(nt, 'MULTIPLY', ck, math_node(nt, 'SUBTRACT', 1.0, patch))
    c = mix_col(nt, math_node(nt, 'MULTIPLY', ck, 0.85), c, srgb(20, 20, 20))
    # ochre road dust: near the entrances and along the parapet bases, patchy
    dust = noise4(nt, vec, W(23.0), 0.35, 4, 0.55)
    curb = clamp01(nt, math_node(nt, 'DIVIDE', math_node(nt, 'SUBTRACT', av, HW - PAR_T - 5.0), 5.0))
    ends = math_node(nt, 'MAXIMUM', smooth(nt, u, 40.0, 12.0), smooth(nt, u, TOTAL - 40.0, TOTAL - 12.0))
    dm = math_node(nt, 'MULTIPLY', math_node(nt, 'MAXIMUM', math_node(nt, 'MULTIPLY', curb, 0.75), math_node(nt, 'MULTIPLY', ends, 0.6)), smooth(nt, dust, 0.35, 0.65))
    c = mix_col(nt, math_node(nt, 'MULTIPLY', dm, 0.55), c, srgb(138, 116, 80))
    # centre line: faded broken dashes (unchanged)
    on = math_node(nt, 'LESS_THAN', math_node(nt, 'MODULO', math_node(nt, 'ADD', u, 1000.0), 24.0), 12.0)
    line = math_node(nt, 'MULTIPLY', on, math_node(nt, 'LESS_THAN', av, 0.65))
    inside = math_node(nt, 'MULTIPLY', math_node(nt, 'GREATER_THAN', u, 14.0), math_node(nt, 'LESS_THAN', u, TOTAL - 14.0))
    lw = math_node(nt, 'GREATER_THAN', noise4(nt, vec, W(5.5), 0.9, 4, 0.6), 0.3)
    line = math_node(nt, 'MULTIPLY', math_node(nt, 'MULTIPLY', line, inside), math_node(nt, 'MULTIPLY', lw, 0.7))
    c = mix_col(nt, line, c, srgb(170, 144, 66))
    # (the concept: a solid yellow line along each edge of the road, a little in from the rails)
    eline = math_node(nt, 'MULTIPLY', math_node(nt, 'MULTIPLY', math_node(nt, 'GREATER_THAN', av, HW - PAR_T - 3.6), math_node(nt, 'LESS_THAN', av, HW - PAR_T - 2.4)), inside)
    eline = math_node(nt, 'MULTIPLY', eline, math_node(nt, 'ADD', 0.55, math_node(nt, 'MULTIPLY', lw, 0.35)))
    c = mix_col(nt, math_node(nt, 'MULTIPLY', eline, 0.0), c, srgb(186, 152, 58))   # (off: the concept has the centre line only)
    nt.links.new(c, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.94
    bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.5; bump.inputs['Distance'].default_value = 0.12
    hgt = math_node(nt, 'SUBTRACT', math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', 1.0, binder), 0.6), ck)
    nt.links.new(hgt, bump.inputs['Height']); nt.links.new(bump.outputs[0], b.inputs['Normal'])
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

def steel_mat(name, axis_u, base, dark, rust=0.35):
    """Weathered painted steel (the concept's grey girders): a light blue-grey paint, darker grime in broad patches, rust
    streaks running down from the top and spots where the paint is chipped, a slight sheen."""
    m, nt, b = nodes_mat(name)
    vec, z, u, v = periodic_coords(nt, axis_u)
    zz = lambda k, o=0.0: math_node(nt, 'ADD', math_node(nt, 'MULTIPLY', z, k), o)
    big = noise4(nt, vec, zz(0.1), 0.08, 3, 0.5)
    c = ramp(nt, big, [(0.3, srgb(*dark)), (0.6, srgb(*base)), (0.8, srgb(base[0] + 12, base[1] + 12, base[2] + 12))])
    grime = noise4(nt, vec, zz(0.2, 9.0), 0.25, 4, 0.55)
    c = mix_col(nt, math_node(nt, 'MULTIPLY', smooth(nt, grime, 0.55, 0.75), 0.5), c, srgb(dark[0] - 18, dark[1] - 18, dark[2] - 16))
    streak = noise4(nt, vec, zz(0.02, 5.0), 0.6, 2, 0.3)
    c = mix_col(nt, math_node(nt, 'MULTIPLY', smooth(nt, streak, 0.6, 0.72), rust), c, srgb(112, 74, 48))
    chip = noise4(nt, vec, zz(1.0, 17.0), 1.6, 3, 0.6)
    c = mix_col(nt, math_node(nt, 'MULTIPLY', smooth(nt, chip, 0.72, 0.78), rust * 1.4), c, srgb(96, 60, 40))
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    edge = smooth(nt, geo.outputs['Pointiness'], 0.53, 0.6)
    c = mix_col(nt, math_node(nt, 'MULTIPLY', edge, 0.35), c, srgb(base[0] + 30, base[1] + 30, base[2] + 30))
    nt.links.new(c, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.55
    b.inputs['Metallic'].default_value = 0.35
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
        'par': dict(base=(118, 115, 108), dark=(80, 78, 72), stain=0.6, joints=0.85, base_grime=0.75, under_cap=0.8),
        'cap': dict(base=(150, 146, 137), dark=(108, 105, 98), stain=0.25, joints=0.6),
        'beam': dict(base=(112, 109, 102), dark=(76, 74, 69), stain=0.7),
        'ledge': dict(base=(84, 82, 77), dark=(56, 55, 51), stain=0.5),
        'pier': dict(base=(120, 117, 110), dark=(74, 72, 66), stain=0.8, waterline=0.9),
        'abut': dict(base=(118, 114, 106), dark=(82, 79, 73), stain=0.6, waterline=0.6),
        'joint': dict(base=(44, 43, 40), dark=(32, 31, 29), stain=0.0)}.items()}
    asp = asphalt_mat(run)
    ST = steel_mat('steel_%s' % run, run, (196, 200, 205), (140, 144, 150), 0.15)
    STD = steel_mat('steeld_%s' % run, run, (120, 124, 130), (78, 80, 86), 0.4)   # (the trestles under the deck, in shade)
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
        add(box('fascia_n_' + tag, run, d0, d1, HW - PAR_T, HW, -FASCIA, 0.0, ST, root), i, 'deck', 0.2)
        add(box('fascia_f_' + tag, run, d0, d1, -HW, -HW + PAR_T, -FASCIA, 0.0, ST, root), i, 'deck', 0.2)
        for side in (1, -1):   # (the side girder's face: vertical ribs every 6 units and a diagonal-looking shade between)
            vf = HW if side > 0 else -HW - 0.4
            k = math.ceil((d0 + 0.01) / 6.0) * 6.0
            while k < d1 - 0.3:
                add(box('frib_%d_%g_%s' % (side, k, tag), run, k - 0.45, k + 0.45, vf - 0.1, vf + 0.5, -FASCIA, -0.2, ST, root), i, 'deck', 0.1)
                if k + 6.0 < d1 + 0.3:   # (a Warren truss: a diagonal across each panel, alternating)
                    ln = math.hypot(6.0, FASCIA - 1.4)
                    dg = add(box('fdia_%d_%g_%s' % (side, k, tag), run, k + 3.0 - ln / 2, k + 3.0 + ln / 2, vf - 0.05, vf + 0.45, -FASCIA / 2 - 0.4, -FASCIA / 2 + 0.4, ST, root), i, 'deck', 0.1)
                    ang = math.atan2(FASCIA - 1.4, 6.0) * (1 if (round(k / 6.0) % 2) else -1)
                    if run == 'x': dg.rotation_euler[1] = ang
                    else: dg.rotation_euler[0] = ang
                k += 6.0
            # top and bottom chords of the truss along the face
            for zc0, zc1 in ((-FASCIA, -FASCIA + 0.7), (-0.9, -0.2)):
                add(box('fchord_%d_%g_%s' % (side, zc0, tag), run, d0, d1, vf - 0.1, vf + 0.5, zc0, zc1, ST, root), i, 'deck', 0.1)
        add(box('soffit_' + tag, run, d0, d1, -HW + PAR_T, HW - PAR_T, -FASCIA + 0.6, -0.4, M['beam'], root), i, 'deck')
        # longitudinal girders under the deck (visible in shade under the near fascia)
        for side in (1, -1):   # a ledge beam under each fascia, set well in, darker: a shadowed recess under the fascia
            v0, v1 = (HW - 4.0, HW - 1.6) if side > 0 else (-HW + 1.6, -HW + 4.0)
            add(box('ledge_%d_%s' % (side, tag), run, d0, d1, v0, v1, -FASCIA - 1.6, -FASCIA + 0.2, M['ledge'], root), i, 'supports', 0.12)
        # rails: a steel box girder along each edge (the concept's grey side beams), its web with a stiffener every 6 units,
        # a rounded top flange proud on both sides, a bottom flange on the deck
        for side, layer in ((1, 'railnear'), (-1, 'railfar')):
            v0, v1 = (HW - PAR_T, HW) if side > 0 else (-HW, -HW + PAR_T)
            pa, pb = d0, d1
            # (the concept's rails: a low steel girder along the deck's edge, then two round-topped guard rails above it
            # on posts every 12 units, light silver with dark gaps between)
            add(box('sill_%d_%s' % (side, tag), run, pa, pb, v0 + 0.2, v1 - 0.2, 0.0, 2.4, STD, root), i, layer, 0.2)
            vm = (v0 + v1) / 2
            for z0, z1 in ((3.2, 4.7), (5.4, 6.9)):   # two guard rails on the road side
                add(box('tube_%d_%g_%s' % (side, z0, tag), run, pa, pb, v0 - 0.1, v1 + 0.1, z0, z1, ST, root), i, layer, 0.6)
            for va, vb in ((v0 - 0.1, vm - 0.25), (vm + 0.25, v1 + 0.1)):   # two top tubes side by side: bright bars with a dark slit
                add(box('ttube_%d_%g_%s' % (side, va, tag), run, pa, pb, va, vb, 7.5, PAR_H, ST, root), i, layer, 0.7)
            k = math.ceil((pa + 0.01) / 12.0) * 12.0 - 6.0
            while k < pb - 0.5:
                if k > pa + 0.5:
                    add(box('rpost_%d_%g_%s' % (side, k, tag), run, k - 0.5, k + 0.5, v0 + 0.5, v1 - 0.5, 2.4, PAR_H - 0.2, STD, root), i, layer, 0.15)
                k += 12.0
            if m in ('start', 'end'):   # the girder's end: a sloped end plate down to the slab
                ue = d0 if m == 'start' else d1
                add(box('post_%d_%s' % (side, tag), run, ue - (0 if m == 'start' else 2.0), ue + (2.0 if m == 'start' else 0), v0 - 0.5, v1 + 0.5, 0.0, PAR_H + 0.3, ST, root), i, layer, 0.5)
        # piers under MID-P modules, in the middle: a cap beam across and a wall pier with a footing in the water
        if m.startswith('midp'):   # a steel trestle: a cross girder under the deck, two pairs of columns, X bracing, concrete footings
            pu = u0 + 12.0
            add(box('pcap_' + tag, run, pu - 1.6, pu + 1.6, -HW - 1.0, HW + 1.0, -FASCIA - 2.2, -FASCIA, STD, root), i, 'supports', 0.2)
            for vc in (-HW + 3.0, -HW + 14.0, HW - 14.0, HW - 3.0):
                add(box('col_%g_%s' % (vc, tag), run, pu - 1.1, pu + 1.1, vc - 1.1, vc + 1.1, WATER - 0.5, -FASCIA - 2.2, STD, root), i, 'supports', 0.15)
                add(box('ftg_%g_%s' % (vc, tag), run, pu - 2.0, pu + 2.0, vc - 2.0, vc + 2.0, WATER - 1.5, WATER + 0.5, M['pier'], root), i, 'supports', 0.25)
            for vc0, vc1 in ((-HW + 3.0, -HW + 14.0), (HW - 14.0, HW - 3.0)):
                add(box('brc_%g_%s' % (vc0, tag), run, pu - 0.35, pu + 0.35, vc0, vc1, (WATER + (-FASCIA - 2.2)) / 2 - 0.4, (WATER + (-FASCIA - 2.2)) / 2 + 0.4, STD, root), i, 'supports', 0.1)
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
manifest = {'revision': 'steel', 'delivery_scale': 4, 'files': [], 'sequence': SEQ, 'source': 'tools/blender/bridge-steel.py',
            'water_height_world': WATER, 'parapet_height_world': PAR_H}
checks = {}
def render_module(run, parts, seq_u, idx, name, L):
    """One module's five layers, at its place in the built bridge (idx), saved as bridge-<run>-<name>-<layer>.png."""
    mu0 = seq_u[idx][1]
    cw, ch, ox, oy = CANVAS[run]['mid' if name.startswith('mid') else ('end' if name.startswith('end') else name)]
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

def clear(parts):
    for o, _, _ in parts: bpy.data.objects.remove(o, do_unlink=True)
    for c in build.cutters: bpy.data.objects.remove(c, do_unlink=True)

def seq_for(n):   # the game's sequence for a bridge n cells long (tpack.js tpackV11BridgeSeq)
    return ['start'] + [('midp' if i % 2 else 'mid') + str(((i >> 1) % 2) + 1) for i in range(n - 2)] + ['end']

if ENDS_ONLY:
    # Gate 3: END variants. The materials repeat every 96 units, so an END joins its neighbour exactly only where it starts
    # at the same place in that repeat as where it was rendered (u 204, phase 12: bridges of 9, 13, 17 ... cells). For the
    # other lengths the END is rendered again, from the same model, at the other three phases: end-p36 (6, 10 ... cells),
    # end-p60 (3, 7 ...), end-p84 (4, 8 ...). Nothing else changes.
    old = json.load(open(os.path.join(OUT, 'manifest.json')))
    manifest['files'] = [f for f in old['files'] if not f['module'].startswith('end-p')]
    for run in ('x', 'y'):
        for phase, n in ((36, 6), (60, 3), (84, 4)):
            SEQ = seq_for(n); TOTAL = 24.0 * n + 24.0
            parts, seq_u = build(run)
            render_module(run, parts, seq_u, len(SEQ) - 1, 'end-p%d' % phase, 36)
            clear(parts)
    manifest['sequence'] = old['sequence']; manifest['end_variants'] = {'end': 12, 'end-p36': 36, 'end-p60': 60, 'end-p84': 84}
    manifest['camera_check_mid1_corners'] = old.get('camera_check_mid1_corners')
    json.dump(manifest, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1)
    print('done ends'); sys.exit(0)

for run in ('x', 'y'):
    parts, seq_u = build(run)
    for name, u0, L in MODS:
        idx = SEQ.index(name) if name != 'end' else len(SEQ) - 1
        render_module(run, parts, seq_u, idx, name, L)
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
# (the END variants for other lengths, as revision 4's Gate 3: the same END at the materials' three other phases)
for run in ('x', 'y'):
    for phase, n in ((36, 6), (60, 3), (84, 4)):
        SEQ = seq_for(n); TOTAL = 24.0 * n + 24.0
        parts, seq_u = build(run)
        render_module(run, parts, seq_u, len(SEQ) - 1, 'end-p%d' % phase, 36)
        clear(parts)
manifest['end_variants'] = {'end': 12, 'end-p36': 36, 'end-p60': 60, 'end-p84': 84}
manifest['camera_check_mid1_corners'] = checks
json.dump(manifest, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1)
print('done', checks)
