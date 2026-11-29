"""Allied Medium Tank: an original polygon model built in Blender from approved_concept.png (voxels/mtank/), rendered
offline into the game's sprites. Pilot of the offline 3D pipeline (docs/NOTES.md, "Offline 3D vehicles").

  python3 -I tools/blender/mtank.py <out_dir> preview        8 directions and the concept's view (whole tank + shadow)
  python3 -I tools/blender/mtank.py <out_dir> concept        only the concept's view (look tuning)
  add --hi for 3x the game sprite's resolution (close-ups)
Needs `pip install bpy pillow` (Blender 5.x as a Python module); Cycles on the CPU.

Scale: one Blender unit = one game (world) pixel. The model is designed in "design units" (the hull 96 long) under a root
scaled 0.25, so the hull is 24 game px long, the Medium Tank's size in data.js.
Camera: the game's (voxel.js VIEW): orthographic, the world turned 45 degrees and seen from 33.4 degrees up; a world point
(x, y, z) shows at (x c - y s, (x s + y c) sin(33.4) - z cos(33.4)). Game y runs south (down the screen); Blender y = -game y.
Facing a (game radians, 0 east, clockwise on screen) is a rotation of -a about Blender z. The picture's centre is the
unit's ground position.
Look: a high key sun from the upper left and a dim sky for the metal to reflect, AgX tone mapping; brushed silver armour
with edge wear found from the geometry (a Bevel normal against the true normal) and ambient occlusion in the material, fine
grain; rendered at SS times the size and brought down with a light unsharp mask (crisp, not blurred, not pixelated).
The cast shadow is a separate layer: the scene's sun (voxel.js LIGHT) at a compact length, like the concept's.
"""
import math, os, sys
import bpy, bmesh
from mathutils import Vector, Matrix
from PIL import Image, ImageFilter

OUT = sys.argv[1] if len(sys.argv) > 1 else 'mtank-out'
MODE = sys.argv[2] if len(sys.argv) > 2 else 'preview'
HI = '--hi' in sys.argv
R = 12 if HI else 4                       # rendered pixels per game pixel (4: the game's HD detail for this model)
SS = 2                                    # supersampling before the downsample and sharpen
os.makedirs(OUT, exist_ok=True)
ELEV = math.radians(33.4)
DU = 0.25                                 # game px per design unit
ENV = lambda k, d: float(os.environ.get(k, d))   # (look tuning from outside)

# ---- Scene ----------------------------------------------------------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.samples = int(ENV('MT_SAMPLES', 96))
sc.cycles.use_denoising = True
sc.cycles.filter_width = 1.0
sc.render.film_transparent = True
sc.view_settings.view_transform = os.environ.get('MT_VT', 'AgX')
sc.view_settings.look = os.environ.get('MT_LOOK', 'None')
sc.view_settings.exposure = ENV('MT_EXPO', 0.0)
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'

def view_vec(vx, vy, vz):
    """A direction in the game's view space (x right, y toward the camera on the ground, z up) in Blender's world."""
    right = Vector((1, 1, 0)).normalized(); toward = Vector((1, -1, 0)).normalized()
    return (right * vx + toward * vy + Vector((0, 0, 1)) * vz).normalized()

world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True
wn = world.node_tree.nodes; wl = world.node_tree.links
bg = wn['Background']; tc = wn.new('ShaderNodeTexCoord'); sep = wn.new('ShaderNodeSeparateXYZ'); mr = wn.new('ShaderNodeMapRange'); mix = wn.new('ShaderNodeMix')
mix.data_type = 'RGBA'; mr.inputs['From Min'].default_value = -0.3; mr.inputs['From Max'].default_value = 0.8
mix.inputs['A'].default_value = (0.03, 0.03, 0.028, 1); mix.inputs['B'].default_value = (0.40, 0.44, 0.50, 1)
wl.new(tc.outputs['Generated'], sep.inputs[0]); wl.new(sep.outputs['Z'], mr.inputs['Value']); wl.new(mr.outputs['Result'], mix.inputs['Factor'])
wl.new(mix.outputs['Result'], bg.inputs['Color']); WORLD = ENV('MT_WORLD', 0.2); bg.inputs['Strength'].default_value = WORLD

def sun(name, d, strength, shadow=True):
    L = bpy.data.lights.new(name, 'SUN'); L.energy = strength; L.angle = math.radians(0.5); L.use_shadow = shadow
    o = bpy.data.objects.new(name, L); sc.collection.objects.link(o)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('Z', 'Y')
    return o
KEY_DIR = [float(v) for v in os.environ.get('MT_L', '-0.5,0.3,0.81').split(',')]
KEY = sun('key', view_vec(*KEY_DIR), ENV('MT_KEY', 7.5))
L0 = Vector(view_vec(-0.62, 0.22, 0.75)); SH = Vector((L0.x, L0.y, L0.z * ENV('MT_SHADOW', 2.6))).normalized()   # the scene's sun, a compact shadow
SHADOW_SUN = sun('shadowsun', SH, 4.0); SHADOW_SUN.hide_render = True

cam_d = bpy.data.cameras.new('cam'); cam_d.type = 'ORTHO'; cam_d.clip_start = 1; cam_d.clip_end = 1000
cam = bpy.data.objects.new('cam', cam_d); sc.collection.objects.link(cam); sc.camera = cam
look = Vector((1, -1, 0)).normalized() * math.cos(ELEV) + Vector((0, 0, math.sin(ELEV)))
cam.location = look * 300
cam.rotation_mode = 'QUATERNION'; cam.rotation_quaternion = (-look).to_track_quat('-Z', 'Y')

# ---- Materials ------------------------------------------------------------------------------------------------------
def pbr(name, rgb, metal=0.0, rough=0.5, brushed=0.0, wear=0.0, grain=0.04, ao=0.85, emit=None, var=0.06):
    """Principled BSDF with: colour variation (brushed: streaks along the part's x), fine grain, worn bright edges (a Bevel
    normal against the true normal finds them), and ambient occlusion darkening crevices between plates."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; Lk = nt.links
    b = N['Principled BSDF']
    b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    tco = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); Lk.new(tco.outputs['Object'], mp.inputs['Vector'])
    mp.inputs['Scale'].default_value = (0.15, 2.5, 2.5) if brushed else (0.6, 0.6, 0.6)
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.6; nz.inputs['Detail'].default_value = 8; Lk.new(mp.outputs['Vector'], nz.inputs['Vector'])
    gr = N.new('ShaderNodeTexNoise'); gr.inputs['Scale'].default_value = 9.0; gr.inputs['Detail'].default_value = 2; Lk.new(tco.outputs['Object'], gr.inputs['Vector'])
    # colour = rgb * (1 + var * (noise - 0.5) * 2) * (1 + grain * (grain noise - 0.5) * 2), then edge wear, then AO
    def scal(a, k): n = N.new('ShaderNodeMath'); n.operation = 'MULTIPLY_ADD'; n.inputs[1].default_value = k; n.inputs[2].default_value = 1 - k / 2; Lk.new(a, n.inputs[0]); return n.outputs[0]
    v1 = scal(nz.outputs['Fac'], var * 2); v2 = scal(gr.outputs['Fac'], grain * 2)
    vm = N.new('ShaderNodeMath'); vm.operation = 'MULTIPLY'; Lk.new(v1, vm.inputs[0]); Lk.new(v2, vm.inputs[1])
    col = N.new('ShaderNodeMix'); col.data_type = 'RGBA'; col.blend_type = 'MULTIPLY'; col.inputs['Factor'].default_value = 1
    col.inputs['A'].default_value = (*rgb, 1)
    cmb = N.new('ShaderNodeCombineXYZ'); Lk.new(vm.outputs[0], cmb.inputs[0]); Lk.new(vm.outputs[0], cmb.inputs[1]); Lk.new(vm.outputs[0], cmb.inputs[2])
    Lk.new(cmb.outputs[0], col.inputs['B'])
    out = col.outputs['Result']
    if wear > 0:   # bright worn edges
        bev = N.new('ShaderNodeBevel'); bev.inputs['Radius'].default_value = 0.12
        geo = N.new('ShaderNodeNewGeometry'); dot = N.new('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'
        Lk.new(bev.outputs['Normal'], dot.inputs[0]); Lk.new(geo.outputs['Normal'], dot.inputs[1])
        mr2 = N.new('ShaderNodeMapRange'); mr2.inputs['From Min'].default_value = 0.995; mr2.inputs['From Max'].default_value = 0.93
        Lk.new(dot.outputs['Value'], mr2.inputs['Value'])
        w = N.new('ShaderNodeMix'); w.data_type = 'RGBA'; w.blend_type = 'SCREEN'; w.inputs['B'].default_value = (wear, wear, wear, 1)
        Lk.new(mr2.outputs['Result'], w.inputs['Factor']); Lk.new(out, w.inputs['A']); out = w.outputs['Result']
        Lk.new(bev.outputs['Normal'], b.inputs['Normal'])
        rr = N.new('ShaderNodeMath'); rr.operation = 'MULTIPLY_ADD'; rr.inputs[1].default_value = -0.18; rr.inputs[2].default_value = rough
        Lk.new(mr2.outputs['Result'], rr.inputs[0]); Lk.new(rr.outputs[0], b.inputs['Roughness'])
    if ao > 0:
        a = N.new('ShaderNodeAmbientOcclusion'); a.inputs['Distance'].default_value = 1.2; a.samples = 16
        am = N.new('ShaderNodeMix'); am.data_type = 'RGBA'; am.blend_type = 'MULTIPLY'; am.inputs['Factor'].default_value = ao
        Lk.new(out, am.inputs['A']); Lk.new(a.outputs['AO'], am.inputs['B'])   # (AO's 0-1 into a colour: grey)
        Lk.new(out, a.inputs['Color']); out = am.outputs['Result']
    Lk.new(out, b.inputs['Base Color'])
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 6.0
    return m
MATS = [
    pbr('armour', (0.60, 0.62, 0.66), 0.8, 0.38, brushed=1, wear=0.3, grain=0.05, var=0.07),   # 0 brushed silver-grey armour
    pbr('gunmetal', (0.055, 0.06, 0.068), 0.75, 0.5, wear=0.08),                                  # 1 recessed and mechanical parts
    pbr('team', (0.012, 0.05, 0.55), 0.45, 0.34, wear=0.18, grain=0.04, var=0.05),                # 2 deep royal blue (the team-colour mask)
    pbr('rubber', (0.018, 0.018, 0.02), 0.0, 0.85, ao=0.6),                                       # 3 tyres
    pbr('track', (0.09, 0.085, 0.078), 0.55, 0.55, wear=0.15),                                    # 4 track link plates
    pbr('white', (0.86, 0.87, 0.89), 0.0, 0.45, ao=0.3, var=0.0, grain=0.02),                     # 5 emblem
    pbr('lamp', (0.95, 0.9, 0.7), 0.0, 0.3, ao=0, emit=(1.0, 0.92, 0.62)),                        # 6 headlights
    pbr('black', (0.006, 0.006, 0.007), 0.0, 0.8, ao=0, var=0, grain=0),                          # 7 grille floors, gaps, holes
    pbr('glass', (0.02, 0.06, 0.08), 0.2, 0.08, ao=0, var=0, grain=0),                            # 8 vision blocks
    pbr('rim', (0.86, 0.88, 0.9), 0.55, 0.3, wear=0.2, var=0.03),                               # 9 bright wheel rims and hubs
    pbr('steel', (0.36, 0.365, 0.37), 0.7, 0.38, wear=0.3),                                       # 10 track grousers
]
TEAM_IDX = 2

# ---- Geometry ---------------------------------------------------------------------------------------------------------
class Part:
    def __init__(self, name):
        self.name = name; self.bm = bmesh.new()
    def _tag(self, verts, mi, smooth=False):
        for f in {f for v in verts for f in v.link_faces}: f.material_index = mi; f.smooth = smooth
    def box(self, c, size, mi, rz=0.0, ry=0.0, rx=0.0):
        M = Matrix.Translation(Vector(c)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Diagonal((*size, 1))
        self._tag(bmesh.ops.create_cube(self.bm, size=1.0, matrix=M)['verts'], mi)
    def cyl(self, c, r, length, mi, axis='X', seg=24, smooth=True):
        rot = {'X': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'Y': Matrix.Rotation(math.pi / 2, 4, 'X'), 'Z': Matrix.Identity(4)}[axis]
        res = bmesh.ops.create_cone(self.bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r, depth=length, matrix=Matrix.Translation(Vector(c)) @ rot)
        ax = (rot @ Vector((0, 0, 1, 0))).xyz
        for f in {f for v in res['verts'] for f in v.link_faces}:
            f.normal_update(); f.material_index = mi; f.smooth = smooth and abs(f.normal.dot(ax)) < 0.5
    def hull(self, pts, mi):
        t = bmesh.new()
        res = bmesh.ops.convex_hull(t, input=[t.verts.new(Vector(p)) for p in pts])
        bmesh.ops.delete(t, geom=list({g for g in res['geom_interior'] + res['geom_unused'] if isinstance(g, bmesh.types.BMVert)}), context='VERTS')
        bmesh.ops.dissolve_limit(t, angle_limit=math.radians(1), verts=t.verts[:], edges=t.edges[:])
        for f in t.faces: f.material_index = mi; f.smooth = False
        me = bpy.data.meshes.new('tmp'); t.to_mesh(me); t.free(); self.bm.from_mesh(me); bpy.data.meshes.remove(me)
    def finish(self, bevel=0.6):
        me = bpy.data.meshes.new(self.name); self.bm.normal_update(); self.bm.to_mesh(me); self.bm.free()
        o = bpy.data.objects.new(self.name, me); sc.collection.objects.link(o)
        for m in MATS: me.materials.append(m)
        b = o.modifiers.new('bevel', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(35); b.use_clamp_overlap = True
        return o

# ---- Hull (design units: x -48..48 forward, y -28..28 with +y the tank's left, z up) -----------------------------------
H = Part('hull'); W2 = 28.0; DECK = 26.0
# The hull's core: sponsons to z 23, a shoulder chamfer up to the deck, nose plate, lower and upper glacis, rear plate.
prof_full = [(47, 14), (47, 17), (42, 22), (40.5, 23), (-47, 14), (-47, 23)]
prof_deck = [(37, DECK), (-44, DECK)]
H.hull([(x, s * W2, z) for (x, z) in prof_full for s in (1, -1)] + [(x, s * (W2 - 3), z) for (x, z) in prof_deck for s in (1, -1)], 0)
H.hull([(x, s * 17, z) for (x, z) in [(44, 15), (39, 4), (-44, 4), (-46, 15)] for s in (1, -1)], 0)   # lower hull
# Thick skirt armour: four plates a side, each bevelled on its own, a heavy top rail over them.
for s in (1, -1):
    for x0, x1 in [(-36, -21), (-20, -5), (-4, 18), (19, 34)]:
        if (x0, x1) != (-4, 18): H.box(((x0 + x1) / 2, s * (W2 + 0.8), 18.6), (x1 - x0 - 0.9, 1.6, 7.4), 0)
    H.box((7, s * (W2 + 1.0), 18.6), (22, 2.0, 7.6), TEAM_IDX)                 # the emblem's royal-blue plate
    H.box((-1, s * (W2 + 0.9), 23.0), (94, 1.8, 1.4), 0)                       # top rail
    # Royal-blue fenders: big armoured blocks over the front of the tracks, smaller ones at the back.
    H.box((42.5, s * (W2 - 4.6), 18.4), (13, 12.8, 9.0), TEAM_IDX)
    H.box((-42.8, s * (W2 - 4.6), 18.4), (11, 12.8, 9.0), TEAM_IDX)
    # Raised headlights on the fenders: gunmetal housings, glowing lenses facing forward.
    H.box((45.2, s * (W2 - 7), 24.0), (4.0, 4.2, 3.2), 1); H.box((47.3, s * (W2 - 7), 24.0), (0.5, 3.0, 2.2), 6)
# The glacis in plates: a centre plate and two cheek plates, each its own bevelled slab along the 45 degree slope.
for yc, wd in [(0, 16), (12.5, 8), (-12.5, 8)]:
    H.box((44.6, yc, 19.4), (1.4, wd, 7.0), 0, ry=math.radians(-45))
# Deck plates, thick and bevelled, with dark seams between them.
for x0, x1 in [(-41, -20), (8, 35)]:
    for y0, y1 in [(-24, -9), (-8, 8), (9, 24)]:
        H.box(((x0 + x1) / 2, (y0 + y1) / 2, DECK + 0.5), (x1 - x0 - 1.2, y1 - y0 - 1.2, 1.0), 0)
# Engine grilles: recessed into a dark well, a gunmetal frame, dark slats.
def grille(cx, cy, lx, ly, z=DECK):
    H.box((cx, cy, z + 0.2), (lx, ly, 0.4), 7)
    for dx in (-lx / 2, lx / 2): H.box((cx + dx, cy, z + 0.9), (1.2, ly + 1.2, 1.8), 1)
    for dy in (-ly / 2, ly / 2): H.box((cx, cy + dy, z + 0.9), (lx + 1.2, 1.2, 1.8), 1)
    n = int(lx / 1.8)
    for i in range(n): H.box((cx - lx / 2 + (i + 0.5) * lx / n, cy, z + 0.8), (0.5, ly - 0.4, 1.2), 1, ry=math.radians(35))
grille(-31, -16, 18, 11); grille(-31, 16, 18, 11); grille(-8, 0, 10, 14); grille(29, -18.5, 8, 7); grille(29, 18.5, 8, 7)
for s in (1, -1): H.box((-47.8, s * 13, 19.5), (1.8, 7, 4.4), 1); H.box((-48.6, s * 13, 19.5), (0.4, 4.4, 1.8), 7)   # exhausts
# Tracks: thick links (a steel plate with a raised grouser bar) round the sprocket, road wheels and idler.
TR, TZ, TX0, TX1 = 8.6, 8.6, -38.0, 38.0
per = 2 * (TX1 - TX0) + 2 * math.pi * TR
nlinks = int(per / 3.0)
for s in (1, -1):
    yc = s * (W2 - 6)
    for i in range(nlinks):
        u = i * per / nlinks
        if u < TX1 - TX0: x, z, a = TX0 + u, TZ - TR, 0.0
        elif u < TX1 - TX0 + math.pi * TR: t = (u - (TX1 - TX0)) / TR; x, z, a = TX1 + TR * math.sin(t), TZ - TR * math.cos(t), t
        elif u < 2 * (TX1 - TX0) + math.pi * TR: x, z, a = TX1 - (u - (TX1 - TX0) - math.pi * TR), TZ + TR, math.pi
        else: t = (u - 2 * (TX1 - TX0) - math.pi * TR) / TR; x, z, a = TX0 - TR * math.sin(t), TZ + TR * math.cos(t), math.pi + t
        H.box((x, yc, z), (2.5, 12, 2.4), 4, ry=-a)
        nrm = Vector((-math.sin(-a), 0, -math.cos(-a)))   # (outward from the loop)
        H.box((x + nrm.x * 1.3, yc, z + nrm.z * 1.3), (0.9, 12.4, 0.8), 10, ry=-a)
    # Road wheels: large; dark tyre, bright metal rim, dark dish, bright hub cap with a dark centre; sprocket and idler.
    yo = s * (W2 - 0.4)
    for i in range(7):
        x = -33 + i * 11
        H.cyl((x, yo - s * 2.2, TZ), 6.1, 4.4, 3, 'Y')                                  # thin dark tyre round it
        H.cyl((x, yo + s * 0.15, TZ), 5.1, 0.8, 9, 'Y'); H.cyl((x, yo + s * 0.35, TZ), 4.1, 0.6, 9, 'Y')   # bright metal wheel, a raised rim ring
        H.cyl((x, yo + s * 0.7, TZ), 2.2, 1.0, 1, 'Y', seg=16); H.cyl((x, yo + s * 1.2, TZ), 1.0, 0.4, 9, 'Y', seg=8)   # dark hub, bright cap
    for x, r in ((TX1 + 0.5, 6.6), (TX0 - 0.5, 6.0)):
        H.cyl((x, yo - s * 2.2, TZ), r, 4.4, 1, 'Y'); H.cyl((x, yo + s * 0.15, TZ), r * 0.7, 0.8, 9, 'Y'); H.cyl((x, yo + s * 0.55, TZ), 1.8, 0.8, 1, 'Y', seg=12)
hull = H.finish(0.7)

# The emblem: a white winged star (an image made here, original), on the blue plates of both skirts.
def emblem_image():
    w, h = 160, 48
    img = bpy.data.images.new('emblem', w, h, alpha=True); px = [0.0] * (w * h * 4)
    star = [(math.cos(math.pi / 2 + i * math.pi / 5) * (1 if i % 2 == 0 else 0.42), math.sin(math.pi / 2 + i * math.pi / 5) * (1 if i % 2 == 0 else 0.42)) for i in range(10)]
    def in_star(u, v):
        ins = False; j = 9
        for i in range(10):
            (xi, yi), (xj, yj) = star[i], star[j]
            if (yi > v) != (yj > v) and u < (xj - xi) * (v - yi) / (yj - yi) + xi: ins = not ins
            j = i
        return ins
    for y in range(h):
        for x in range(w):
            u, v = (x + 0.5 - w / 2) / (h / 2), (y + 0.5 - h / 2) / (h / 2)   # (v -1..1, u in the same units)
            au = abs(u)
            wing = (1.2 < au < 3.0 - 0.0 and 0.28 < v < 0.52) or (1.25 < au < 2.6 and -0.06 < v < 0.18) or (1.3 < au < 2.15 and -0.42 < v < -0.18)
            if in_star(u / 0.95, v / 0.95) or wing:
                i = (y * w + x) * 4; px[i:i + 4] = [0.9, 0.91, 0.93, 1.0]
    img.pixels = px
    return img
EMB = emblem_image()
em = bpy.data.materials.new('emblem'); em.use_nodes = True; nt = em.node_tree
tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = EMB; tex.interpolation = 'Linear'
bs = nt.nodes['Principled BSDF']; nt.links.new(tex.outputs['Color'], bs.inputs['Base Color']); nt.links.new(tex.outputs['Alpha'], bs.inputs['Alpha'])
bs.inputs['Roughness'].default_value = 0.4
EMBLEMS = []
for s in (1, -1):
    bpy.ops.mesh.primitive_plane_add(size=1)
    p = bpy.context.active_object; p.name = 'emblem%d' % s
    p.scale = (20, 6.0, 1); p.location = (7, s * (W2 + 2.05), 18.6)
    p.rotation_euler = (math.pi / 2, 0, math.pi if s > 0 else 0)   # (facing out, the right way up)
    p.data.materials.append(em); EMBLEMS.append(p)

# ---- Turret (design units, about its pivot; +x forward): compact and sculpted, 22% taller than before -----------------
T = Part('turret'); WALL, ROOF = 8.5, 12.8
base = [(-19, 12), (-14, 17), (5, 17), (15, 9), (19, 9)]
roof = [(-16.5, 10.5), (-12, 14.5), (4, 14.5), (12.5, 7.5), (16, 7.5)]
T.hull([(x, s * y, 0) for (x, y) in base for s in (1, -1)] + [(x, s * y, WALL) for (x, y) in base for s in (1, -1)] + [(x, s * y, ROOF) for (x, y) in roof for s in (1, -1)], 0)
T.box((0, 0, 0.5), (36, 26, 1.0), 1)                                            # the dark turret ring
# The raised rectangular centre block, its hatch and periscope.
T.box((-1.5, 1.5, ROOF + 1.9), (15, 12, 3.8), 0)
T.box((-3, 3.5, ROOF + 3.9), (6.4, 5.6, 0.5), 1); T.box((-3, 3.5, ROOF + 4.15), (5.4, 4.6, 0.5), 0)
T.box((6.4, 1.5, ROOF + 2.6), (0.6, 7, 1.6), 8)
# Large royal-blue panels on the turret's sides (along the front cheeks and the sides), rear corner blocks.
for s in (1, -1):
    T.box((10.0, s * 13.2, 4.6), (12.6, 1.8, 7.2), TEAM_IDX, rz=-s * math.radians(38.66))
    T.box((-3.5, s * 17.6, 4.6), (12, 1.6, 7.2), TEAM_IDX)
    T.box((-16.8, s * 14.8, 4.6), (6.4, 1.6, 7.2), TEAM_IDX, rz=s * math.radians(45))
# Mantlet drum and the gun's collar (royal blue, a dark lip).
T.cyl((18.6, 0, 5.2), 4.8, 10.5, 1, 'Y'); T.cyl((21.6, 0, 5.2), 4.3, 3.2, TEAM_IDX, 'X'); T.cyl((23.4, 0, 5.2), 3.5, 0.8, 1, 'X')
# Commander's cupola with vision blocks (rear right, beside the block), a grille at the back, the antenna.
T.cyl((-11, -8.5, ROOF + 1.1), 3.9, 2.2, 1, 'Z'); T.cyl((-11, -8.5, ROOF + 2.4), 3.0, 0.6, 0, 'Z')
for k in range(6): a = k * math.pi / 3; T.box((-11 + math.cos(a) * 3.95, -8.5 + math.sin(a) * 3.95, ROOF + 1.4), (0.8, 1.3, 0.9), 8, rz=a)
T.box((-14, 4.5, ROOF + 0.2), (5, 7, 0.4), 7)
for i in range(3): T.box((-15.6 + i * 1.6, 4.5, ROOF + 0.55), (0.5, 6.6, 0.5), 1)
T.box((-14.5, -11.5, ROOF + 1.0), (2.8, 2.8, 2.2), 1); T.cyl((-14.5, -11.5, ROOF + 9), 0.45, 14, 9, 'Z', seg=8); T.cyl((-14.5, -11.5, ROOF + 16.4), 0.8, 1.0, 9, 'Z', seg=8)
turret = T.finish(0.6)

# ---- Barrel (design units, from its root at the collar; +x out along it) ---------------------------------------------
B = Part('barrel')
B.cyl((27, 0, 0), 2.6, 54, 0, 'X', seg=32)
B.cyl((2, 0, 0), 3.3, 4, 1, 'X', seg=32)                                         # root sleeve
B.cyl((25, 0, 0), 3.4, 6, 0, 'X', seg=32); B.cyl((21.8, 0, 0), 3.55, 0.6, 1, 'X', seg=32); B.cyl((28.2, 0, 0), 3.55, 0.6, 1, 'X', seg=32)   # fume extractor
B.cyl((14.5, 0, 0), 3.05, 5, TEAM_IDX, 'X', seg=32)                              # royal band
B.cyl((50.5, 0, 0), 3.7, 9, 1, 'X', seg=32); B.cyl((46.3, 0, 0), 3.95, 0.8, 9, 'X', seg=32); B.cyl((54.7, 0, 0), 3.95, 0.8, 9, 'X', seg=32)   # muzzle brake, bright lips
for x in (48.4, 50.6, 52.8):
    for s in (1, -1): B.box((x, s * 3.4, 0), (1.3, 1.0, 2.6), 7)                 # its ports
B.cyl((55.1, 0, 0), 1.7, 0.3, 7, 'X', seg=16)
barrel = B.finish(0.35)

# ---- Assembly ---------------------------------------------------------------------------------------------------------
TURRET_AT = Vector((2, 0, DECK + 0.6)); GUN_AT = Vector((20.5, 0, 5.2))
root = bpy.data.objects.new('root', None); sc.collection.objects.link(root); root.scale = (DU, DU, DU)
hroot = bpy.data.objects.new('hroot', None); sc.collection.objects.link(hroot); hroot.parent = root
troot = bpy.data.objects.new('troot', None); sc.collection.objects.link(troot); troot.parent = hroot; troot.location = TURRET_AT
broot = bpy.data.objects.new('broot', None); sc.collection.objects.link(broot); broot.parent = troot; broot.location = GUN_AT
for o in [hull] + EMBLEMS: o.parent = hroot
turret.parent = troot; barrel.parent = broot

def pose(face, tface=None, recoil=0.0, pitch=0.0):
    hroot.rotation_euler = (0, 0, -face)
    troot.rotation_euler = (0, 0, -((tface if tface is not None else face) - face))
    broot.location = GUN_AT + Vector((-recoil, 0, 0)); broot.rotation_euler = (0, -pitch, 0)

bpy.ops.mesh.primitive_plane_add(size=400); catcher = bpy.context.active_object; catcher.is_shadow_catcher = True; catcher.hide_render = True

def render(path, w, h, layers=('hull', 'turret', 'barrel'), shadow=False):
    """One picture of w x h: the visible parts (rendered at SS times and brought down with a light unsharp mask), or
    (shadow) only their cast shadow on the ground."""
    parts = {'hull': [hull] + EMBLEMS, 'turret': [turret], 'barrel': [barrel]}
    for k, objs in parts.items():
        for o in objs: o.hide_render = k not in layers; o.visible_camera = not shadow
    catcher.hide_render = not shadow; KEY.hide_render = shadow; SHADOW_SUN.hide_render = not shadow
    bg.inputs['Strength'].default_value = 0.0 if shadow else WORLD
    k = 1 if shadow else SS
    sc.render.resolution_x = w * k; sc.render.resolution_y = h * k; cam_d.ortho_scale = max(w, h) / R
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    if k > 1:
        im = Image.open(path).convert('RGBA').resize((w, h), Image.LANCZOS)
        a = im.getchannel('A'); rgb = im.convert('RGB').filter(ImageFilter.UnsharpMask(radius=0.7, percent=int(ENV('MT_SHARP', 70)), threshold=1))
        rgb.putalpha(a); rgb.save(path)

def views(names_faces, S):
    for nm, a in names_faces:
        pose(a)
        render(os.path.join(OUT, nm + '.png'), S, S)
        render(os.path.join(OUT, nm + '_shadow.png'), S, S, shadow=True)

S = 40 * R   # picture size (40 game px square): room for the whole tank, its antenna and its shadow
if MODE == 'concept':
    views([('concept_view', 1.95)], S)
if MODE == 'preview':
    views([('dir%d_%s' % (i, nm), i * math.pi / 4) for i, nm in enumerate(['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'])] + [('concept_view', 1.95)], S)
print('rendered', MODE, 'at R =', R, 'into', OUT)
