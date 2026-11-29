"""Allied Medium Tank: an original polygon model built in Blender from approved_concept.png (voxels/mtank/), rendered
offline into the game's sprites. Pilot of the offline 3D pipeline (docs/NOTES.md, "Offline 3D vehicles").

  python3 -I tools/blender/mtank.py <out_dir> preview        8 directions, the concept's view, and the gameplay-preview
                                                             pictures (whole tank, each facing), at R px a game pixel
  python3 -I tools/blender/mtank.py <out_dir> preview --hi   the same at 3x for close-ups
Needs `pip install bpy pillow` (Blender 5.x as a Python module); Cycles on the CPU.

Scale: one Blender unit = one game (world) pixel. The model is designed in "design units" (the voxel model's grid: the
hull 96 long) under a root scaled 0.25, so the hull is 24 game px long, the Medium Tank's size in data.js.
Camera: the game's (voxel.js VIEW): orthographic, the world turned 45 degrees and seen from 33.4 degrees up; a world point
(x, y, z) shows at (x c - y s, (x s + y c) sin(33.4) - z cos(33.4)). Game y runs south (down the screen); Blender y = -game y.
Facing a (game radians, 0 east, clockwise on screen) is a rotation of -a about Blender z. The picture's centre is the
unit's ground position (the turret's pivot for turret and barrel layers).
Light: a high key sun from the upper left (view space -0.5, 0.3, 0.81), a dim sky for the metal to reflect, AgX tone mapping, the cast shadow the scene's sun (voxel.js
LIGHT) at half length, as the game's other shadows; rendered as separate layers.
"""
import math, os, sys
import bpy, bmesh
from mathutils import Vector, Matrix, Quaternion

OUT = sys.argv[1] if len(sys.argv) > 1 else 'mtank-out'
MODE = sys.argv[2] if len(sys.argv) > 2 else 'preview'
HI = '--hi' in sys.argv
R = 12 if HI else 4                       # rendered pixels per game pixel (4: the game's HD detail for this model)
os.makedirs(OUT, exist_ok=True)
ELEV = math.radians(33.4)
DU = 0.25                                 # game px per design unit

# ---- Scene ----------------------------------------------------------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.samples = 64
sc.cycles.use_denoising = True
sc.cycles.filter_width = 1.0              # crisp, as pixel art (the default 1.5 softens)
sc.render.film_transparent = True
ENV = lambda k, d: float(os.environ.get(k, d))   # (look tuning from outside: MT_KEY, MT_WORLD, MT_EXPO, MT_VT)
sc.view_settings.view_transform = os.environ.get('MT_VT', 'AgX')
sc.view_settings.look = 'None'
sc.view_settings.exposure = ENV('MT_EXPO', 0.0)   # (AgX: bright plates stay metallic grey instead of clipping to white)
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'

def view_vec(vx, vy, vz):
    """A direction in the game's view space (x right, y toward the camera on the ground, z up) in Blender's world."""
    right = Vector((1, 1, 0)).normalized(); toward = Vector((1, -1, 0)).normalized()
    return (right * vx + toward * vy + Vector((0, 0, 1)) * vz).normalized()

# World: a dim sky over a darker ground, for the metal to reflect (not a flat ambient).
world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True
wn = world.node_tree.nodes; wl = world.node_tree.links
bg = wn['Background']; tc = wn.new('ShaderNodeTexCoord'); sep = wn.new('ShaderNodeSeparateXYZ'); mr = wn.new('ShaderNodeMapRange'); mix = wn.new('ShaderNodeMix')
mix.data_type = 'RGBA'; mr.inputs['From Min'].default_value = -0.3; mr.inputs['From Max'].default_value = 0.8
mix.inputs['A'].default_value = (0.04, 0.04, 0.035, 1); mix.inputs['B'].default_value = (0.36, 0.40, 0.46, 1)
wl.new(tc.outputs['Generated'], sep.inputs[0]); wl.new(sep.outputs['Z'], mr.inputs['Value']); wl.new(mr.outputs['Result'], mix.inputs['Factor'])
wl.new(mix.outputs['Result'], bg.inputs['Color']); bg.inputs['Strength'].default_value = ENV('MT_WORLD', 0.22)

def sun(name, d, strength, shadow=True):
    L = bpy.data.lights.new(name, 'SUN'); L.energy = strength; L.angle = math.radians(0.5); L.use_shadow = shadow
    o = bpy.data.objects.new(name, L); sc.collection.objects.link(o)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('Z', 'Y')
    return o
KEY_DIR = [float(v) for v in os.environ.get('MT_L', '-0.5,0.3,0.81').split(',')]
KEY = sun('key', view_vec(*KEY_DIR), ENV('MT_KEY', 5.5))                       # the tank's light (model.json look.light)
L0 = Vector(view_vec(-0.62, 0.22, 0.75)); SH = Vector((L0.x, L0.y, L0.z * 2)).normalized()   # the scene's sun, half-length shadow
SHADOW_SUN = sun('shadowsun', SH, 4.0); SHADOW_SUN.hide_render = True

# Camera.
cam_d = bpy.data.cameras.new('cam'); cam_d.type = 'ORTHO'; cam_d.clip_start = 1; cam_d.clip_end = 1000
cam = bpy.data.objects.new('cam', cam_d); sc.collection.objects.link(cam); sc.camera = cam
look = Vector((1, -1, 0)).normalized() * math.cos(ELEV) + Vector((0, 0, math.sin(ELEV)))
cam.location = look * 300
cam.rotation_mode = 'QUATERNION'; cam.rotation_quaternion = (-look).to_track_quat('-Z', 'Y')
def frame(w, h):
    sc.render.resolution_x = w; sc.render.resolution_y = h; cam_d.ortho_scale = max(w, h) / R

# ---- Materials ------------------------------------------------------------------------------------------------------
def mat(name, rgb, metal=0.0, rough=0.5, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 3.0
    return m
MATS = [
    mat('armour', (0.46, 0.48, 0.51), 0.7, 0.54),     # 0 silver-grey armour
    mat('gunmetal', (0.07, 0.075, 0.085), 0.7, 0.5),  # 1 recessed parts
    mat('team', (0.035, 0.09, 0.62), 0.35, 0.32),     # 2 royal blue (the team-colour mask)
    mat('rubber', (0.025, 0.025, 0.028), 0.0, 0.85),  # 3 tyres
    mat('track', (0.06, 0.055, 0.05), 0.5, 0.6),      # 4 track links
    mat('white', (0.85, 0.86, 0.88), 0.0, 0.5),       # 5 emblem
    mat('lamp', (0.9, 0.8, 0.5), 0.0, 0.4, (1.0, 0.85, 0.5)),   # 6 headlights
    mat('black', (0.01, 0.01, 0.012), 0.0, 0.7),      # 7 holes, gaps
    mat('glass', (0.02, 0.05, 0.07), 0.2, 0.1),       # 8 vision blocks
    mat('rim', (0.72, 0.74, 0.77), 0.55, 0.35),       # 9 bright wheel rims (half metal: lit by the sun, not only the sky)
]
TEAM_IDX = 2

# ---- Building geometry into one bmesh per part ----------------------------------------------------------------------
class Part:
    def __init__(self, name):
        self.name = name; self.bm = bmesh.new()
    def _tag(self, verts, mi, smooth=False):
        fs = {f for v in verts for f in v.link_faces}
        for f in fs: f.material_index = mi; f.smooth = smooth
    def box(self, c, size, mi, rz=0.0, ry=0.0, rx=0.0):
        M = Matrix.Translation(Vector(c)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Diagonal((*size, 1))
        r = bmesh.ops.create_cube(self.bm, size=1.0, matrix=M); self._tag(r['verts'], mi)
    def cyl(self, c, r, length, mi, axis='X', seg=24, smooth=True):
        rot = {'X': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'Y': Matrix.Rotation(math.pi / 2, 4, 'X'), 'Z': Matrix.Identity(4)}[axis]
        M = Matrix.Translation(Vector(c)) @ rot
        res = bmesh.ops.create_cone(self.bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r, depth=length, matrix=M)
        fs = {f for v in res['verts'] for f in v.link_faces}
        for f in fs:
            f.normal_update(); f.material_index = mi
            f.smooth = smooth and abs(f.normal.dot((rot @ Vector((0, 0, 1, 0))).xyz)) < 0.5   # sides smooth, caps flat
    def hull(self, pts, mi):
        """A convex solid round the points, its coplanar triangles merged into flat facets."""
        t = bmesh.new()
        vs = [t.verts.new(Vector(p)) for p in pts]
        res = bmesh.ops.convex_hull(t, input=vs)
        bmesh.ops.delete(t, geom=list({g for g in res['geom_interior'] + res['geom_unused'] if isinstance(g, bmesh.types.BMVert)}), context='VERTS')
        bmesh.ops.dissolve_limit(t, angle_limit=math.radians(1), verts=t.verts[:], edges=t.edges[:])
        for f in t.faces: f.material_index = mi; f.smooth = False
        me = bpy.data.meshes.new('tmp'); t.to_mesh(me); t.free(); self.bm.from_mesh(me); bpy.data.meshes.remove(me)
    def finish(self, bevel=0.55):
        me = bpy.data.meshes.new(self.name); self.bm.normal_update(); self.bm.to_mesh(me); self.bm.free()
        o = bpy.data.objects.new(self.name, me); sc.collection.objects.link(o)
        for m in MATS: me.materials.append(m)
        b = o.modifiers.new('bevel', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(35); b.use_clamp_overlap = True
        return o

# ---- Hull (design units: x -48..48 forward, y -28..28 with +y the tank's left, z up) -----------------------------------
H = Part('hull')
W2 = 28.0
# Upper hull: vertical skirts to z 22, a shoulder chamfer to the deck (z 25), a nose plate, lower glacis (45 degrees), upper glacis.
prof_full = [(47, 14), (47, 16.5), (42, 21.5), (40.5, 22.5), (-47, 14), (-47, 22)]
prof_deck = [(37, 25), (-44, 25)]
H.hull([(x, s * W2, z) for (x, z) in prof_full for s in (1, -1)] + [(x, s * (W2 - 3), z) for (x, z) in prof_deck for s in (1, -1)], 0)
# Lower hull between the tracks, and its belly plate under the nose.
H.hull([(x, s * 17, z) for (x, z) in [(44, 15), (39, 4), (-44, 4), (-46, 15)] for s in (1, -1)], 1)
# Skirt armour panels: raised plates with gaps between them (the gaps read as recessed seams), both sides.
for s in (1, -1):
    for x0, x1 in [(-38, -22), (-21, -5), (-4, 12), (13, 29)]:
        H.box(((x0 + x1) / 2, s * (W2 + 0.35), 18), (x1 - x0 - 0.8, 0.7, 6.4), 0)
    # Royal-blue corner armour, front and rear, wrapping the corner.
    H.box((42.5, s * (W2 + 0.4), 18), (9, 1.2, 7.6), TEAM_IDX); H.box((-42.5, s * (W2 + 0.4), 18), (9, 1.2, 7.6), TEAM_IDX)
    H.box((47.4, s * (W2 - 4), 15.2), (1.2, 8.6, 2.6), TEAM_IDX); H.box((-47.4, s * (W2 - 4), 18), (1.2, 8.6, 7.6), TEAM_IDX)
# Deck armour plates: raised panels with recessed seams between them.
for x0, x1 in [(-41, -20), (8, 34)]:
    for y0, y1 in [(-24, -9), (-8, 8), (9, 24)]:
        H.box(((x0 + x1) / 2, (y0 + y1) / 2, 25.25), (x1 - x0 - 0.9, y1 - y0 - 0.9, 0.5), 0)
# Engine grilles on the rear deck: a gunmetal frame, a dark floor, parallel slats across it.
def grille(cx, cy, lx, ly, z=25.0):
    H.box((cx, cy, z + 0.15), (lx, ly, 0.3), 7)                                   # dark floor
    for dx in (-lx / 2, lx / 2): H.box((cx + dx, cy, z + 0.6), (0.9, ly + 0.9, 1.2), 1)
    for dy in (-ly / 2, ly / 2): H.box((cx, cy + dy, z + 0.6), (lx + 0.9, 0.9, 1.2), 1)
    n = int(lx / 1.6)
    for i in range(n): H.box((cx - lx / 2 + (i + 0.5) * lx / n, cy, z + 0.55), (0.55, ly - 0.4, 0.9), 0, ry=math.radians(30))
grille(-31, -16, 18, 11); grille(-31, 16, 18, 11); grille(-8, 0, 10, 14); grille(30, -19, 7, 6); grille(30, 19, 7, 6)
# Headlights in dark housings on the upper glacis, and the glacis' centre plate.
for s in (1, -1):
    H.box((41.2, s * 17, 22.2), (1.6, 4.4, 2.2), 1, ry=math.radians(-40)); H.box((41.9, s * 17, 22.1), (0.6, 2.6, 1.3), 6, ry=math.radians(-40))
H.box((44.3, 0, 19.2), (0.8, 20, 4.2), 0, ry=math.radians(-45))
# Rear: exhaust boxes and tow points.
for s in (1, -1): H.box((-47.6, s * 13, 19), (1.4, 7, 4), 1); H.box((-48.1, s * 13, 19), (0.4, 4, 1.6), 7)
# Tracks: a continuous loop of links (plate and dark gap) round the sprocket, road wheels and idler.
TR, TZ, TX0, TX1 = 7.5, 7.5, -40.0, 40.0
per = 2 * (TX1 - TX0) + 2 * math.pi * TR
nlinks = int(per / 2.6)
for s in (1, -1):
    yc = s * (W2 - 5.5)
    for i in range(nlinks):
        u = i * per / nlinks
        if u < TX1 - TX0: x, z, a = TX0 + u, TZ - TR, 0.0                          # bottom run, forward
        elif u < TX1 - TX0 + math.pi * TR: t = (u - (TX1 - TX0)) / TR; x, z, a = TX1 + TR * math.sin(t), TZ - TR * math.cos(t), t
        elif u < 2 * (TX1 - TX0) + math.pi * TR: x, z, a = TX1 - (u - (TX1 - TX0) - math.pi * TR), TZ + TR, math.pi
        else: t = (u - 2 * (TX1 - TX0) - math.pi * TR) / TR; x, z, a = TX0 - TR * math.sin(t), TZ + TR * math.cos(t), math.pi + t
        H.box((x, yc, z), (2.1, 11, 1.5), 4, ry=-a)
        H.box((x, yc, z), (0.7, 11.4, 1.9), 7, ry=-a)                              # the grouser bar
    # Road wheels: dark tyre, bright metal rim ring, gunmetal dish, dark hub; drive sprocket and idler.
    yo = s * (W2 - 0.5)
    for i in range(7):
        x = -31 + i * 10.3
        H.cyl((x, yo - s * 2, TZ), 5.3, 4, 3, 'Y'); H.cyl((x, yo - s * 0.1, TZ), 4.0, 0.6, 9, 'Y'); H.cyl((x, yo + s * 0.1, TZ), 3.0, 0.6, 1, 'Y')
        H.cyl((x, yo + s * 0.35, TZ), 1.5, 0.8, 1, 'Y', seg=12)
    for x, r in ((TX1 + 0.5, 6.0), (TX0 - 0.5, 5.6)):
        H.cyl((x, yo - s * 2, TZ), r, 4, 1, 'Y'); H.cyl((x, yo + s * 0.1, TZ), r * 0.55, 0.8, 9, 'Y'); H.cyl((x, yo + s * 0.4, TZ), 1.4, 0.6, 7, 'Y', seg=12)
hull = H.finish()

# The emblem: a white winged star on a royal roundel, a decal on each skirt (an image made here, original).
def emblem_image():
    w, h = 128, 40
    img = bpy.data.images.new('emblem', w, h, alpha=True); px = [0.0] * (w * h * 4)
    star = [(math.cos(math.pi / 2 + i * math.pi / 5) * (1 if i % 2 == 0 else 0.4), math.sin(math.pi / 2 + i * math.pi / 5) * (1 if i % 2 == 0 else 0.4)) for i in range(10)]
    def in_star(u, v):
        ins = False; j = 9
        for i in range(10):
            (xi, yi), (xj, yj) = star[i], star[j]
            if (yi > v) != (yj > v) and u < (xj - xi) * (v - yi) / (yj - yi) + xi: ins = not ins
            j = i
        return ins
    for y in range(h):
        for x in range(w):
            u, v = (x + 0.5 - w / 2) / (w / 2), (y + 0.5 - h / 2) / (h / 2)
            o = (u / 1.0) ** 2 + (v / 1.0) ** 2
            c = None
            if o <= 1: c = (0.02, 0.06, 0.45) if o > 0.8 else (0.035, 0.09, 0.62)
            su, sv = u * w / h / 1.15, v / 0.85
            au = abs(u)
            wing = (0.28 < au < 0.82 and 0.12 < v < 0.3) or (0.3 < au < 0.74 and -0.12 < v < 0.04) or (0.33 < au < 0.62 and -0.36 < v < -0.2)
            if o <= 1 and (in_star(su, sv) or wing): c = (0.9, 0.91, 0.93)
            if c: i = (y * w + x) * 4; px[i:i + 4] = [c[0], c[1], c[2], 1.0]
    img.pixels = px
    return img
EMB = emblem_image()
em = bpy.data.materials.new('emblem'); em.use_nodes = True; nt = em.node_tree
tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = EMB; tex.interpolation = 'Closest'
bs = nt.nodes['Principled BSDF']; nt.links.new(tex.outputs['Color'], bs.inputs['Base Color']); nt.links.new(tex.outputs['Alpha'], bs.inputs['Alpha'])
bs.inputs['Roughness'].default_value = 0.45; bs.inputs['Metallic'].default_value = 0.2
EMBLEMS = []
for s in (1, -1):
    bpy.ops.mesh.primitive_plane_add(size=1)
    p = bpy.context.active_object; p.name = 'emblem%d' % s
    p.scale = (26, 8.2, 1); p.location = (4.5, s * (W2 + 0.75), 18.2)
    p.rotation_euler = (math.pi / 2, 0, math.pi if s > 0 else 0)   # (facing out, the right way up)
    p.data.materials.append(em); EMBLEMS.append(p)

# ---- Turret (design units, about its pivot; +x forward) --------------------------------------------------------------
T = Part('turret')
base = [(-22, 13), (-16, 19), (6, 19), (17, 8), (21, 8)]
roof = [(-19, 11), (-14, 16), (5, 16), (14.5, 6), (18, 6)]
T.hull([(x, s * y, 0) for (x, y) in base for s in (1, -1)] + [(x, s * y, 7) for (x, y) in base for s in (1, -1)] + [(x, s * y, 10.5) for (x, y) in roof for s in (1, -1)], 0)
T.box((0, 0, 0.4), (40, 30, 0.8), 1)                                            # the dark turret ring line
# Royal-blue cheek plates on the front cheeks (along the 45 degree walls) and the rear corner plates.
for s in (1, -1):
    T.box((11.6, s * 13.9, 3.8), (13.2, 1.0, 5.6), TEAM_IDX, rz=-s * math.radians(45))
    T.box((-19.2, s * 16.1, 3.8), (7.0, 1.0, 5.6), TEAM_IDX, rz=s * math.radians(45))
# Mantlet: a gunmetal drum across the nose, the gun's royal-blue collar.
T.cyl((21.5, 0, 4.6), 4.3, 11, 1, 'Y'); T.cyl((24.4, 0, 4.6), 3.6, 2.4, TEAM_IDX, 'X')
# Commander's cupola with vision blocks (rear right), loader's hatch (rear left), periscope block, roof grille.
T.cyl((-9, -7, 11.6), 4.4, 2.2, 1, 'Z'); T.cyl((-9, -7, 12.9), 3.4, 0.6, 0, 'Z'); T.box((-9, -7, 13.5), (1.6, 3.2, 0.7), 1)
for k in range(6): a = k * math.pi / 3; T.box((-9 + math.cos(a) * 4.45, -7 + math.sin(a) * 4.45, 11.9), (0.9, 1.4, 0.9), 8, rz=a)
T.cyl((-6, 8, 11.0), 3.2, 1.0, 1, 'Z'); T.cyl((-6, 8, 11.6), 2.4, 0.4, 0, 'Z')
T.box((4, 0, 11.4), (6, 7, 2.0), 0); T.box((7.1, 0, 11.7), (0.3, 5.6, 1.0), 8)
T.box((-16, 0, 10.7), (6, 8, 0.4), 7)
for i in range(4): T.box((-18.2 + i * 1.5, 0, 11.0), (0.5, 7.6, 0.5), 0)
# The antenna at the rear right: a base, a thin mast and its tip.
T.box((-15, -11, 11.5), (2.6, 2.6, 2), 1); T.cyl((-15, -11, 20), 0.35, 16, 0, 'Z', seg=8); T.cyl((-15, -11, 28.4), 0.6, 1.0, 0, 'Z', seg=8)
turret = T.finish(0.45)

# ---- Barrel (design units, from its root at the mantlet; +x out along it) --------------------------------------------
B = Part('barrel')
B.cyl((27, 0, 0), 2.7, 54, 0, 'X', seg=32)                                       # the tube
B.cyl((25, 0, 0), 3.25, 6, 1, 'X', seg=32)                                       # fume extractor
B.cyl((15.5, 0, 0), 3.0, 5, TEAM_IDX, 'X', seg=32)                               # royal band
B.cyl((50, 0, 0), 3.5, 9, 1, 'X', seg=32)                                        # muzzle brake
for x in (48.2, 51.6):
    for s in (1, -1): B.box((x, s * 3.3, 0), (1.6, 0.8, 2.4), 7)                 # its ports
B.cyl((54.6, 0, 0), 1.6, 0.4, 7, 'X', seg=16)                                    # the bore
barrel = B.finish(0.3)

# ---- Assembly (design units): the turret turns on the hull 2 ahead of the middle, on the deck; the gun on its mantlet --
TURRET_AT = Vector((2, 0, 25.6)); GUN_AT = Vector((22.5, 0, 4.6))
root = bpy.data.objects.new('root', None); sc.collection.objects.link(root); root.scale = (DU, DU, DU)
hroot = bpy.data.objects.new('hroot', None); sc.collection.objects.link(hroot); hroot.parent = root
troot = bpy.data.objects.new('troot', None); sc.collection.objects.link(troot); troot.parent = hroot; troot.location = TURRET_AT
broot = bpy.data.objects.new('broot', None); sc.collection.objects.link(broot); broot.parent = troot; broot.location = GUN_AT
for o in [hull] + EMBLEMS: o.parent = hroot
turret.parent = troot; barrel.parent = broot

def pose(face, tface=None, recoil=0.0, pitch=0.0):
    """Facing (game radians) of the hull and turret; recoil (design units back along the gun); pitch (radians up)."""
    hroot.rotation_euler = (0, 0, -face)
    troot.rotation_euler = (0, 0, -((tface if tface is not None else face) - face))
    broot.location = GUN_AT + Vector((-recoil, 0, 0)); broot.rotation_euler = (0, -pitch, 0)

# Shadow catcher for the shadow layer.
bpy.ops.mesh.primitive_plane_add(size=400); catcher = bpy.context.active_object; catcher.is_shadow_catcher = True; catcher.hide_render = True

def render(path, w, h, layers=('hull', 'turret', 'barrel'), shadow=False):
    """One picture: the visible parts, or (shadow) only their cast shadow on the ground."""
    parts = {'hull': [hull] + EMBLEMS, 'turret': [turret], 'barrel': [barrel]}
    for k, objs in parts.items():
        for o in objs:
            o.hide_render = k not in layers
            o.visible_camera = not shadow
    catcher.hide_render = not shadow; KEY.hide_render = shadow; SHADOW_SUN.hide_render = not shadow
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.0 if shadow else ENV('MT_WORLD', 0.22)
    frame(w, h); sc.render.filepath = path
    bpy.ops.render.render(write_still=True)

if MODE == 'concept':   # only the concept's view (look tuning)
    pose(1.95); S = 40 * R
    render(os.path.join(OUT, 'concept_view.png'), S, S); render(os.path.join(OUT, 'concept_view_shadow.png'), S, S, shadow=True)
if MODE == 'preview':
    S = 40 * R   # picture size (40 game px square): room for the whole tank, its antenna and its shadow
    names = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne']
    for i, nm in enumerate(names):
        a = i * math.pi / 4
        pose(a)
        render(os.path.join(OUT, 'dir%d_%s.png' % (i, nm)), S, S)
        render(os.path.join(OUT, 'dir%d_%s_shadow.png' % (i, nm)), S, S, shadow=True)
    pose(1.95)   # the concept's view (facing 10 of 32)
    render(os.path.join(OUT, 'concept_view.png'), S, S); render(os.path.join(OUT, 'concept_view_shadow.png'), S, S, shadow=True)
    print('rendered previews at R =', R, 'into', OUT)
