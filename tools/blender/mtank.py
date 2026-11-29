"""Allied Medium Tank: an original polygon model built in Blender from approved_concept.png (voxels/mtank/), rendered
offline into the game's sprites. Pilot of the offline 3D pipeline (docs/NOTES.md, "Offline 3D vehicles").

  python3 -I tools/blender/mtank.py <out_dir> preview        8 directions and the concept's view (whole tank + shadow)
  python3 -I tools/blender/mtank.py <out_dir> concept        only the concept's view (look tuning)
  add --hi for 3x the game sprite's resolution (close-ups); MT_STYLE=A|B|C picks the look (see STYLES)
Needs `pip install bpy pillow` (Blender 5.x as a Python module); Cycles on the CPU.

Scale: one Blender unit = one game (world) pixel. The model is designed in "design units" (the hull 96 long) under a root
scaled 0.25, so the hull is 24 game px long, the Medium Tank's size in data.js.
Camera: the game's (voxel.js VIEW): orthographic, the world turned 45 degrees and seen from 33.4 degrees up; a world point
(x, y, z) shows at (x c - y s, (x s + y c) sin(33.4) - z cos(33.4)). Game y runs south (down the screen); Blender y = -game y.
Facing a (game radians, 0 east, clockwise on screen) is a rotation of -a about Blender z. The picture's centre is the
unit's ground position.
The concept's view: its long hull edges (slope -0.35 on the picture) match facing 1.78 at the game's camera. The concept is
drawn as if from about 24 degrees up (its front edge, slope 0.47, is flatter than the game's camera can show: 0.85 at that
facing), so the front always looks steeper here than in the painting; the game camera is kept (revision 3 notes).

Revision 3 (owner, 2026-11-29): match the concept, studio lighting fixed in world space (key upper left, soft front fill,
controlled ambient, rim from behind), stylised shading (edge highlights toward the key light, panel-to-panel variation,
visible mottling and grain at game size, baked occlusion) and three looks to choose from:
  A  metallic military miniature (reflective silver, studio reflections, restrained finishing)
  B  classic pre-rendered RTS sprite (bright readable faces, crisp edge highlights, dark seams)
  C  higher contrast, hand-finished (strong edge paint, deeper recesses, visible grain, punchier blue)
"""
import math, os, sys, random
import bpy, bmesh
from mathutils import Vector, Matrix
from PIL import Image, ImageFilter, ImageEnhance, ImageChops

OUT = sys.argv[1] if len(sys.argv) > 1 else 'mtank-out'
MODE = sys.argv[2] if len(sys.argv) > 2 else 'preview'
HI = '--hi' in sys.argv
R = 12 if HI else 4                       # rendered pixels per game pixel (4: the game's HD detail for this model)
SS = 2                                    # supersampling before the downsample and sharpen
os.makedirs(OUT, exist_ok=True)
ELEV = math.radians(ENV_ELEV) if (ENV_ELEV := float(os.environ.get('MT_ELEV', 33.4))) else 0   # MT_ELEV: diagnosis only; the game is 33.4
DU = 0.25                                 # game px per design unit
CONCEPT_FACE = float(os.environ.get('MT_FACE', 1.78))                      # the concept's hull facing at the game's camera (measured, see above)
CONCEPT_TURRET = float(os.environ.get('MT_TFACE', 1.92))                    # its turret and barrel (the barrel's slope, -0.26, gives 1.92)
ENV = lambda k, d: float(os.environ.get(k, d))   # (look tuning from outside)
STYLE_NAME = os.environ.get('MT_STYLE', 'R6')
STYLES = {
    # key, fill, rim, world (ambient), metal (armour), rough, edge (painted highlight), dark (seam darkening), mottle,
    # grain, ao, sharp (unsharp %), clarity (large-radius local contrast %), sat (colour), contrast
    'A': dict(key=3.2, fill=0.9, rim=1.4, world=0.35, metal=0.85, rough=0.30, edge=0.18, dark=0.25, mottle=0.08, grain=0.05,
              ao=0.75, sharp=60, clarity=15, sat=1.0, contrast=1.0, erad=0.25, outline=0.0),
    'B': dict(key=2.8, fill=1.0, rim=0.8, world=0.32, metal=0.55, rough=0.42, edge=0.28, dark=0.45, mottle=0.11, grain=0.07,
              ao=0.9, sharp=80, clarity=25, sat=1.08, contrast=1.06, erad=0.35, outline=0.25),
    'C': dict(key=3.0, fill=0.8, rim=1.0, world=0.26, metal=0.6, rough=0.40, edge=0.55, dark=0.85, mottle=0.22, grain=0.18,
              ao=1.0, sharp=120, clarity=45, sat=1.18, contrast=1.16, erad=0.45, outline=0.45),
    # Revision 4 (owner: 65% C, 35% B, from C): C's contrast, cobalt and metal; edge highlights 28% lower than C; seams
    # only where an edge truly turns from the light (no outline round every plate); smoother metal (lower roughness and a
    # broad gradient across the armour toward the key); darker silver; a softer silhouette rim.
    'R4': dict(key=2.95, fill=0.87, rim=0.95, world=0.28, metal=0.68, rough=0.34, edge=0.33, dark=0.4, mottle=0.17, grain=0.13,
               ao=1.0, sharp=105, clarity=40, sat=1.18, contrast=1.16, erad=0.42, outline=0.35, grad=0.14,
               armour=(0.40, 0.41, 0.46)),
    # Revision 5 (owner): R4 with a deeper royal blue, a cool grey-purple tint in the silver, broader occlusion (under the
    # turret, between plates, round the running gear), a coarser industrial texture that survives downsampling, edge
    # highlights a little stronger but only where an edge faces the key, and a tighter, darker shadow.
    'R5': dict(key=2.95, fill=0.85, rim=0.95, world=0.27, metal=0.68, rough=0.33, edge=0.42, dark=0.4, mottle=0.17, grain=0.13,
               ao=1.0, sharp=105, clarity=40, sat=1.12, contrast=1.16, erad=0.42, outline=0.35, grad=0.14,
               armour=(0.385, 0.375, 0.47), team=(0.03, 0.042, 0.52), ao2=0.6, blotch=0.12, esel=1, cast=0.85, contact=(0.3, 0.2)),
    # Revision 6 (owner): R5 with selective metallic highlights +15%, deeper shadows between plates (tighter, stronger
    # short AO and more broad AO), stronger tonal variation across each plate (panel, blotch, gradient), a fine hammered
    # relief in the armour (bump) so it reads as textured steel, less sharpening, a darker crisper ground shadow.
    'R6': dict(key=2.95, fill=0.85, rim=0.95, world=0.27, metal=0.68, rough=0.36, edge=0.48, dark=0.4, mottle=0.19, grain=0.14,
               ao=1.0, sharp=90, clarity=38, sat=1.12, contrast=1.16, erad=0.42, outline=0.3, grad=0.2,
               armour=(0.385, 0.375, 0.47), team=(0.03, 0.042, 0.52), ao2=0.75, blotch=0.16, esel=1, cast=0.95, contact=(0.3, 0.12),
               panel=0.12, aod=2.2, bump=0.22),
}
ST = dict(dict(grad=0.0, armour=(0.46, 0.47, 0.53), team=None, ao2=0.0, blotch=0.0, esel=0, cast=0.6, contact=(0.5, 0.35), panel=0.07, aod=3.0, bump=0.0), **STYLES[STYLE_NAME])

# ---- Scene ----------------------------------------------------------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.samples = int(ENV('MT_SAMPLES', 96))
sc.cycles.use_denoising = True
sc.cycles.filter_width = 1.0
sc.render.film_transparent = True
sc.view_settings.view_transform = os.environ.get('MT_VT', 'Standard')
sc.view_settings.look = os.environ.get('MT_LOOK', 'None')
sc.view_settings.exposure = ENV('MT_EXPO', 0.0)
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'

def view_vec(vx, vy, vz):
    """A direction in the game's view space (x right, y toward the camera on the ground, z up) in Blender's world."""
    right = Vector((1, 1, 0)).normalized(); toward = Vector((1, -1, 0)).normalized()
    return (right * vx + toward * vy + Vector((0, 0, 1)) * vz).normalized()

# Ambient: a studio dome, dim below and light above, a soft brighter band toward the upper left (what the metal reflects).
world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True
wn = world.node_tree.nodes; wl = world.node_tree.links
bg = wn['Background']; tc = wn.new('ShaderNodeTexCoord'); sep = wn.new('ShaderNodeSeparateXYZ'); mr = wn.new('ShaderNodeMapRange'); mix = wn.new('ShaderNodeMix')
mix.data_type = 'RGBA'; mr.inputs['From Min'].default_value = -0.4; mr.inputs['From Max'].default_value = 0.9
mix.inputs['A'].default_value = (0.16, 0.16, 0.15, 1); mix.inputs['B'].default_value = (0.78, 0.82, 0.9, 1)
wl.new(tc.outputs['Generated'], sep.inputs[0]); wl.new(sep.outputs['Z'], mr.inputs['Value']); wl.new(mr.outputs['Result'], mix.inputs['Factor'])
wl.new(mix.outputs['Result'], bg.inputs['Color']); WORLD = ENV('MT_WORLD', ST['world']); bg.inputs['Strength'].default_value = WORLD

def sun(name, d, strength, shadow=True, angle=0.5):
    L = bpy.data.lights.new(name, 'SUN'); L.energy = strength; L.angle = math.radians(angle); L.use_shadow = shadow
    o = bpy.data.objects.new(name, L); sc.collection.objects.link(o)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('Z', 'Y')
    return o
# The rig is fixed in world (view) space: the tank turns under it, so all 32 facings are lit alike.
KEY_V = view_vec(*[float(v) for v in os.environ.get('MT_L', '-0.55,0.25,0.80').split(',')])
KEY = sun('key', KEY_V, ENV('MT_KEY', ST['key']), angle=2.0)
FILL = sun('fill', view_vec(0.2, 0.9, 0.45), ST['fill'], shadow=False, angle=30)        # soft, from the front (the camera's side)
RIM = sun('rim', view_vec(0.6, -0.75, 0.35), ST['rim'], shadow=False, angle=8)          # from behind on the right: edges
LIGHTS = [KEY, FILL, RIM]
L0 = Vector(view_vec(-0.62, 0.22, 0.75)); SH = Vector((L0.x, L0.y, L0.z * ENV('MT_SHADOW', 2.6))).normalized()   # the scene's sun, a compact shadow
SHADOW_SUN = sun('shadowsun', SH, 4.0); SHADOW_SUN.hide_render = True
CONTACT_SUN = sun('contactsun', Vector((0, 0, 1)), 4.0, angle=4); CONTACT_SUN.hide_render = True   # (straight down: the contact shadow)

cam_d = bpy.data.cameras.new('cam'); cam_d.type = 'ORTHO'; cam_d.clip_start = 1; cam_d.clip_end = 1000
cam = bpy.data.objects.new('cam', cam_d); sc.collection.objects.link(cam); sc.camera = cam
look = Vector((1, -1, 0)).normalized() * math.cos(ELEV) + Vector((0, 0, math.sin(ELEV)))
cam.location = look * 300
cam.rotation_mode = 'QUATERNION'; cam.rotation_quaternion = (-look).to_track_quat('-Z', 'Y')

# ---- Materials ------------------------------------------------------------------------------------------------------
def pbr(name, rgb, metal=0.0, rough=0.5, brushed=0.0, edge=0.0, mottle=0.0, grain=0.0, ao=0.85, emit=None, panel=0.0, dark=0.0, grad=0.0, bump=0.0):
    """Stylised Principled BSDF. Colour: rgb x panel variation (a random value per plate, the 'panel' face attribute) x
    mottling (noise about 1.5 game px across) x grain (about one HD pixel); x ambient occlusion. Edges: a Bevel node's
    normal against the true normal finds them; those turned toward the key light get a painted highlight (emission, so it
    reads whatever the metal reflects), those turned away are darkened (seams)."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; Lk = nt.links
    b = N['Principled BSDF']
    b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    tco = N.new('ShaderNodeTexCoord')
    def math_(op, a, k=None, c=None):
        n = N.new('ShaderNodeMath'); n.operation = op
        for i, v in enumerate((a, k, c)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: Lk.new(v, n.inputs[i])
        return n.outputs[0]
    def around1(v, k):   # 1 + k * (v - 0.5) * 2
        return math_('MULTIPLY_ADD', v, 2 * k, 1 - k)
    fac = 1.0
    terms = []
    if mottle:
        mp = N.new('ShaderNodeMapping'); Lk.new(tco.outputs['Object'], mp.inputs['Vector'])
        mp.inputs['Scale'].default_value = (0.35, 1.0, 1.0) if brushed else (1.0, 1.0, 1.0)
        nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 0.22; nz.inputs['Detail'].default_value = 4; nz.inputs['Roughness'].default_value = 0.6
        Lk.new(mp.outputs['Vector'], nz.inputs['Vector']); terms.append(around1(nz.outputs['Fac'], mottle))
    if mottle and ST['blotch']:   # coarse industrial blotching, about 3 game px across (survives the 1x downsample)
        bl = N.new('ShaderNodeTexNoise'); bl.inputs['Scale'].default_value = 0.075; bl.inputs['Detail'].default_value = 3; bl.inputs['Roughness'].default_value = 0.55
        Lk.new(tco.outputs['Object'], bl.inputs['Vector']); terms.append(around1(bl.outputs['Fac'], ST['blotch'] * (mottle / max(ST['mottle'], 1e-6))))
    if grain:
        gr = N.new('ShaderNodeTexNoise'); gr.inputs['Scale'].default_value = 1.1; gr.inputs['Detail'].default_value = 1
        Lk.new(tco.outputs['Object'], gr.inputs['Vector']); terms.append(around1(gr.outputs['Fac'], grain))
    if panel:
        at = N.new('ShaderNodeAttribute'); at.attribute_name = 'panel'; at.attribute_type = 'GEOMETRY'
        terms.append(around1(at.outputs['Fac'], panel))
    if grad:   # a broad metallic gradient: brighter toward the key light's side and the top (world space, so every facing alike)
        kh = Vector((KEY_V.x, KEY_V.y, 0)).normalized(); gv = N.new('ShaderNodeVectorMath'); gv.operation = 'DOT_PRODUCT'
        gv.inputs[1].default_value = (kh.x / 12, kh.y / 12, 1 / 10); Lk.new(N.new('ShaderNodeNewGeometry').outputs['Position'], gv.inputs[0])
        t = math_('MAXIMUM', math_('MINIMUM', math_('SUBTRACT', gv.outputs['Value'], 0.4), 1.0), -1.0)
        terms.append(math_('MULTIPLY_ADD', t, grad, 1.0))
    out = None
    col = N.new('ShaderNodeRGB'); col.outputs[0].default_value = (*rgb, 1); out = col.outputs[0]
    for t in terms:
        mm = N.new('ShaderNodeMix'); mm.data_type = 'RGBA'; mm.blend_type = 'MULTIPLY'; mm.inputs['Factor'].default_value = 1
        cx = N.new('ShaderNodeCombineXYZ'); [Lk.new(t, cx.inputs[i]) for i in range(3)]
        Lk.new(out, mm.inputs['A']); Lk.new(cx.outputs[0], mm.inputs['B']); out = mm.outputs['Result']
    if edge > 0 or dark > 0:
        bev = N.new('ShaderNodeBevel'); bev.inputs['Radius'].default_value = ST['erad']; bev.samples = 8
        geo = N.new('ShaderNodeNewGeometry'); dot = N.new('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'
        Lk.new(bev.outputs['Normal'], dot.inputs[0]); Lk.new(geo.outputs['Normal'], dot.inputs[1])
        e = N.new('ShaderNodeMapRange'); e.inputs['From Min'].default_value = 0.995; e.inputs['From Max'].default_value = 0.90
        Lk.new(dot.outputs['Value'], e.inputs['Value']); ef = e.outputs['Result']          # 0 flat .. 1 on an edge
        if bump:   # a fine hammered relief (about one HD pixel to a game px across): textured steel, not smooth paint
            bn = N.new('ShaderNodeTexNoise'); bn.inputs['Scale'].default_value = 0.55; bn.inputs['Detail'].default_value = 4; bn.inputs['Roughness'].default_value = 0.6
            Lk.new(tco.outputs['Object'], bn.inputs['Vector'])
            bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = 0.08
            Lk.new(bn.outputs['Fac'], bp.inputs['Height']); Lk.new(bev.outputs['Normal'], bp.inputs['Normal']); Lk.new(bp.outputs['Normal'], b.inputs['Normal'])
        else: Lk.new(bev.outputs['Normal'], b.inputs['Normal'])
        kd = N.new('ShaderNodeVectorMath'); kd.operation = 'DOT_PRODUCT'; kd.inputs[1].default_value = KEY_V
        Lk.new(bev.outputs['Normal'], kd.inputs[0])
        lit = math_('MAXIMUM', kd.outputs['Value'], 0.0)
        if edge > 0:   # painted highlight: edge x (0.25 + 0.75 x facing the key), added as emission in the plate's tint
            sel = math_('MULTIPLY_ADD', math_('MULTIPLY', lit, lit), 0.92, 0.08) if ST['esel'] else math_('MULTIPLY_ADD', lit, 0.75, 0.25)
            w = math_('MULTIPLY', math_('MULTIPLY', ef, sel), edge)   # (esel: mostly on edges facing the key)
            em = N.new('ShaderNodeMix'); em.data_type = 'RGBA'; em.inputs['Factor'].default_value = 0.6
            em.inputs['A'].default_value = (*rgb, 1); em.inputs['B'].default_value = (1, 1, 1, 1)
            Lk.new(em.outputs['Result'], b.inputs['Emission Color']); Lk.new(w, b.inputs['Emission Strength'])
            rr = math_('MULTIPLY_ADD', ef, -0.15, rough); Lk.new(rr, b.inputs['Roughness'])
        if dark > 0:   # seams: edges turned away from the key darkened
            away = math_('SUBTRACT', 1.0, math_('MINIMUM', math_('MULTIPLY', lit, 4.0), 1.0))   # (only edges turned well away from the key)
            dk = math_('SUBTRACT', 1.0, math_('MULTIPLY', math_('MULTIPLY', ef, away), dark))
            cx = N.new('ShaderNodeCombineXYZ'); [Lk.new(dk, cx.inputs[i]) for i in range(3)]
            mm = N.new('ShaderNodeMix'); mm.data_type = 'RGBA'; mm.blend_type = 'MULTIPLY'; mm.inputs['Factor'].default_value = 1
            Lk.new(out, mm.inputs['A']); Lk.new(cx.outputs[0], mm.inputs['B']); out = mm.outputs['Result']
    if ao > 0:
        a = N.new('ShaderNodeAmbientOcclusion'); a.inputs['Distance'].default_value = ST['aod']; a.samples = 16
        am = N.new('ShaderNodeMix'); am.data_type = 'RGBA'; am.blend_type = 'MULTIPLY'; am.inputs['Factor'].default_value = ao
        Lk.new(out, a.inputs['Color']); Lk.new(out, am.inputs['A']); Lk.new(a.outputs['AO'], am.inputs['B']); out = am.outputs['Result']
        if ST['ao2']:   # broad occlusion: under the turret, between plates, round the running gear
            a2 = N.new('ShaderNodeAmbientOcclusion'); a2.inputs['Distance'].default_value = 9.0; a2.samples = 16
            am2 = N.new('ShaderNodeMix'); am2.data_type = 'RGBA'; am2.blend_type = 'MULTIPLY'; am2.inputs['Factor'].default_value = ao * ST['ao2']
            Lk.new(out, a2.inputs['Color']); Lk.new(out, am2.inputs['A']); Lk.new(a2.outputs['AO'], am2.inputs['B']); out = am2.outputs['Result']
    Lk.new(out, b.inputs['Base Color'])
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 1.5 if ST['team'] else 6.0
    return m
S_ = ST
TEAM_RGB = ST['team'] or ((0.02, 0.07, 0.75) if STYLE_NAME in ('C', 'R4') else (0.025, 0.08, 0.68))
MATS = [
    pbr('armour', ST['armour'], S_['metal'], S_['rough'], brushed=1, edge=S_['edge'], dark=S_['dark'], mottle=S_['mottle'], grain=S_['grain'], ao=S_['ao'], panel=ST['panel'], grad=ST['grad'], bump=ST['bump']),  # 0 silver-grey armour
    pbr('gunmetal', (0.07, 0.075, 0.085), 0.75, 0.45, edge=S_['edge'] * 0.5, ao=S_['ao'], grain=S_['grain']),   # 1 recessed and mechanical parts
    pbr('team', TEAM_RGB, 0.35, 0.32, edge=S_['edge'] * 0.8, dark=S_['dark'], mottle=S_['mottle'] * 0.6, grain=S_['grain'] * 0.6, ao=S_['ao'], panel=0.05, grad=ST['grad'] * 0.7),  # 2 cobalt blue (team mask)
    pbr('rubber', (0.05, 0.05, 0.055), 0.3, 0.6, ao=0.6, edge=S_['edge'] * 0.4),                   # 3 tyres (dark steel-rubber)
    pbr('track', (0.13, 0.12, 0.105), 0.75, 0.42, edge=S_['edge'] * 0.7, dark=S_['dark'], grain=S_['grain'] * 1.5, ao=S_['ao']),   # 4 heavy steel links
    pbr('white', (0.9, 0.91, 0.93), 0.0, 0.45, ao=0.3),                                             # 5 emblem
    pbr('lamp', (1.0, 0.9, 0.62), 0.0, 0.3, ao=0, emit=(1.0, 0.82, 0.45) if ST['team'] else (0.42, 0.3, 0.1)),                            # 6 headlights
    pbr('black', (0.008, 0.008, 0.009), 0.0, 0.8, ao=0),                                            # 7 grille floors, gaps, holes
    pbr('glass', (0.03, 0.07, 0.09), 0.2, 0.08, ao=0),                                              # 8 vision blocks
    pbr('rim', (0.62, 0.63, 0.66), 0.85, 0.25, edge=S_['edge'], ao=S_['ao'] * 0.7, grain=S_['grain']),   # 9 bright wheel rims and hubs
    pbr('steel', (0.3, 0.28, 0.25), 0.85, 0.3, edge=S_['edge'], ao=S_['ao'] * 0.7),               # 10 track grousers, bright steel
    pbr('gun', (0.82, 0.83, 0.87) if ST['bump'] else (0.6, 0.61, 0.65), 0.9 if ST['bump'] else 1.0, 0.24 if ST['bump'] else 0.22, edge=S_['edge'] * 0.6, mottle=S_['mottle'] * 0.5, grain=S_['grain'] * 0.5, ao=S_['ao'] * 0.6),  # 11 the polished barrel
]
TEAM_IDX = 2; GUN = 11

# ---- Geometry ---------------------------------------------------------------------------------------------------------
rng = random.Random(7)
class Part:
    def __init__(self, name):
        self.name = name; self.bm = bmesh.new(); self.pl = self.bm.faces.layers.float.new('panel')
    def _tag(self, verts, mi, smooth=False):
        p = rng.random()
        for f in {f for v in verts for f in v.link_faces}: f.material_index = mi; f.smooth = smooth; f[self.pl] = p
    def box(self, c, size, mi, rz=0.0, ry=0.0, rx=0.0, F=None):
        M = Matrix.Translation(Vector(c)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Diagonal((*size, 1))
        if F is not None: M = F @ M
        self._tag(bmesh.ops.create_cube(self.bm, size=1.0, matrix=M)['verts'], mi)
    def cyl(self, c, r, length, mi, axis='X', seg=24, smooth=True, F=None, r2=None):
        rot = {'X': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'Y': Matrix.Rotation(math.pi / 2, 4, 'X'), 'Z': Matrix.Identity(4)}[axis]
        M = Matrix.Translation(Vector(c)) @ rot
        if F is not None: M = F @ M
        res = bmesh.ops.create_cone(self.bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=length, matrix=M)
        ax = (M.to_3x3() @ Vector((0, 0, 1))).normalized(); p = rng.random()
        for f in {f for v in res['verts'] for f in v.link_faces}:
            f.normal_update(); f.material_index = mi; f.smooth = smooth and abs(f.normal.dot(ax)) < 0.5; f[self.pl] = p
    def hull(self, pts, mi):
        t = bmesh.new()
        res = bmesh.ops.convex_hull(t, input=[t.verts.new(Vector(p)) for p in pts])
        bmesh.ops.delete(t, geom=list({g for g in res['geom_interior'] + res['geom_unused'] if isinstance(g, bmesh.types.BMVert)}), context='VERTS')
        bmesh.ops.dissolve_limit(t, angle_limit=math.radians(1), verts=t.verts[:], edges=t.edges[:])
        me = bpy.data.meshes.new('tmp'); t.to_mesh(me); t.free()
        old = set(self.bm.faces); self.bm.from_mesh(me); bpy.data.meshes.remove(me); p = rng.random()
        for f in self.bm.faces:
            if f not in old: f.material_index = mi; f.smooth = False; f[self.pl] = p
    def finish(self, bevel=0.6):
        me = bpy.data.meshes.new(self.name); self.bm.normal_update(); self.bm.to_mesh(me); self.bm.free()
        o = bpy.data.objects.new(self.name, me); sc.collection.objects.link(o)
        for m in MATS: me.materials.append(m)
        b = o.modifiers.new('bevel', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(30); b.use_clamp_overlap = True
        return o

def slope_frame(x0, z0, ang):
    """A frame on a plate sloping down toward +x: origin (x0, 0, z0), local x down the slope, local z the plate's normal."""
    return Matrix.Translation((x0, 0, z0)) @ Matrix.Rotation(ang, 4, 'Y')

# ---- Hull (design units: x -48..50 forward, y -29.6..29.6 with +y the tank's left, z up) -------------------------------
# Revision 5: long, low and muscular. A lower deck; heavy side armour (sponsons) running the whole length and reaching
# down over the upper third of the road wheels; the cobalt front fenders and rear corner blocks are the ends of that same
# armour (one cross-section, so they read as part of the hull); one big glacis in front of the turret.
H = Part('hull'); W2 = 28.0; DECK = 26.5; SIDE = 23.0; SKIRT = 11.5
GX0, GZ0, GX1, GZ1 = 15.0, DECK, 44.0, 13.0                # glacis from the deck's front edge to the nose
GANG = math.atan2(GZ0 - GZ1, GX1 - GX0)                    # its slope (about 25 degrees)
H.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in
        [(-47, 21.5, 9), (-47, 28.2, SIDE), (-46, 24.5, DECK), (GX0, 24.5, DECK), (22, 28.2, SIDE), (GX1, 20, GZ1), (47, 18, 10),
         (45, 18, 5), (-45, 18, 5)]], 0)
def sponson(x0, x1, mi):
    """The side armour between x0 and x1: a long profile (flat top at SIDE, sloping down at the front to the fender's
    nose), a chamfered top outer edge, the bottom at SKIRT; clipped to [x0, x1] so its pieces join flush."""
    prof = [(-48, SKIRT), (-48, SIDE), (30, SIDE), (50.5, 17.5), (50.5, 12.5), (47, SKIRT)]
    def zt(x):   # top of the profile at x
        return SIDE if x <= 30 else SIDE + (x - 30) * (17.5 - SIDE) / 20.5
    xs = sorted({x0, x1} | {x for x, _ in prof if x0 < x < x1})
    for sgn in (1, -1):
        pts = []
        for x in xs:
            zb = SKIRT if x <= 47 else SKIRT + (x - 47) * 2.5 / 3.5
            zt_ = zt(x)
            pts += [(x, sgn * 21.5, zb), (x, sgn * 29.6, zb), (x, sgn * 29.6, zt_ - 1.6), (x, sgn * 28.0, zt_), (x, sgn * 21.5, zt_)]
        H.hull(pts, mi)
sponson(-48, -37, TEAM_IDX); sponson(-37, 33, 0); sponson(33, 50.5, TEAM_IDX)
GF = slope_frame(GX0, GZ0, GANG)                            # (on the glacis: local x down it, z out of it)
GL = math.hypot(GX1 - GX0, GZ0 - GZ1)
def grille(F, cx, cy, lx, ly, z=0.0, slat=0):
    """A recessed vent: a dark well under a thick raised armour frame, thin light slats set low in it."""
    H.box((cx, cy, z + 0.3), (lx, ly, 0.4), 7, F=F)
    for dx in (-lx / 2, lx / 2): H.box((cx + dx, cy, z + 1.4), (2.0, ly + 2.0, 2.6), 0, F=F)
    for dy in (-ly / 2, ly / 2): H.box((cx, cy + dy, z + 1.4), (lx + 2.0, 2.0, 2.6), 0, F=F)
    n = max(3, int(lx / 1.7))
    for i in range(n): H.box((cx - lx / 2 + (i + 0.5) * lx / n, cy, z + 0.9), (0.5, ly - 0.1, 1.0), slat, ry=math.radians(30), F=F)
# Raised glacis panels (two slabs either side of a centre seam) with the front vent between them; headlights at its sides.
for yc in (-7.6, 7.6): H.box((GL * 0.5, yc, 0.9), (GL * 0.84, 14.2, 2.0), 0, F=GF)      # thick raised glacis plates
H.box((GL * 0.95, 0, 0.6), (GL * 0.12, 30, 1.6), 0, F=GF)                                  # a heavy nose plate across the front
grille(GF, GL * 0.36, 0, 9, 14, 1.5)
for s in (1, -1):
    LF = GF @ Matrix.Translation((GL * 0.66, s * 16.0, 0)) @ Matrix.Rotation(-GANG, 4, 'Y')   # (level again, on the plate)
    H.box((0, 0, 1.5), (4.4, 4.4, 3.4), 1, F=LF)                                    # lamp housing set in the plate
    H.box((1.9, 0, 2.2), (1.2, 3.4, 2.6), 6, ry=math.radians(-40), F=LF)             # its warm lens, tilted up toward the camera
for s in (1, -1):
    # Raised side panels on the armour and the emblem's cobalt plate.
    for x0, x1 in [(-36, -28.5), (6.5, 17.5), (18.5, 29)]:                            # thick raised side plates
        H.box(((x0 + x1) / 2, s * 30.3, (SKIRT + SIDE) / 2 - 0.3), (x1 - x0, 1.6, SIDE - SKIRT - 3.0), 0)
    H.hull([(x, s * y, z) for y in (29.0, 31.0) for (x, z) in [(-27.5, SKIRT + 0.7), (2.4, SKIRT + 0.7), (5.2, SIDE - 1.2), (-24.7, SIDE - 1.2)]], TEAM_IDX)
    for x0, x1 in [(-27, -14), (6, 13)]:                                                 # raised deck plates beside the turret ring
        H.box(((x0 + x1) / 2, s * 21.5, DECK + 0.7), (x1 - x0, 5.2, 1.4), 0)
# Rear deck: raised armour panels with deep vents between them.
for y0, y1 in [(-23, -19), (-3, 3), (19, 23)]:
    H.box((-35.5, (y0 + y1) / 2, DECK + 0.7), (19, y1 - y0, 1.4), 0)
TOP = Matrix.Translation((0, 0, DECK))
grille(TOP, -35.5, -11, 16, 14, 0.2); grille(TOP, -35.5, 11, 16, 14, 0.2); grille(TOP, -22, 15, 6, 8, 0.2); grille(TOP, -22, -15, 6, 8, 0.2)
for s in (1, -1): H.box((-47.8, s * 12, 17.5), (1.8, 7, 4.4), 1); H.box((-48.6, s * 12, 17.5), (0.4, 4.4, 1.8), 7)   # exhausts
# Running gear, set in under the armour: heavy dark steel links round seven big road wheels (the end ones carry the track).
WR, WX = 6.4, [-37.2 + i * 12.4 for i in range(7)]
TR, TZ, TX0, TX1 = WR + 1.4, WR + 1.4, WX[0], WX[-1]
per = 2 * (TX1 - TX0) + 2 * math.pi * TR
nlinks = int(per / 2.6)
for s in (1, -1):
    yc = s * 21.4
    for i in range(nlinks):
        u = i * per / nlinks
        if u < TX1 - TX0: x, z, a = TX0 + u, TZ - TR, 0.0
        elif u < TX1 - TX0 + math.pi * TR: t = (u - (TX1 - TX0)) / TR; x, z, a = TX1 + TR * math.sin(t), TZ - TR * math.cos(t), t
        elif u < 2 * (TX1 - TX0) + math.pi * TR: x, z, a = TX1 - (u - (TX1 - TX0) - math.pi * TR), TZ + TR, math.pi
        else: t = (u - 2 * (TX1 - TX0) - math.pi * TR) / TR; x, z, a = TX0 - TR * math.sin(t), TZ + TR * math.cos(t), math.pi + t
        H.box((x, yc, z), (2.55, 11.0, 2.8), 4, ry=-a)
        nrm = Vector((-math.sin(-a), 0, -math.cos(-a)))   # (outward from the loop)
        H.box((x + nrm.x * 1.45, yc, z + nrm.z * 1.45), (0.8, 8.0, 0.5), 10, ry=-a)
    yo = s * 26.8                                         # (the wheels' outer face, 2.8 inside the armour's face)
    for x in WX:   # thick dark tyre, bright outer rim, dark dished ring, bright raised hub with a dark cap
        H.cyl((x, yo - s * 2.6, TZ), WR, 5.2, 3, 'Y', seg=32)
        H.cyl((x, yo + s * 0.2, TZ), WR - 0.9, 1.0, 9, 'Y', seg=32)                      # bright rim band (its outer ring shows)
        H.cyl((x, yo + s * 0.45, TZ), WR - 1.9, 1.0, 1, 'Y', seg=28)                     # dark wheel interior, dished
        H.cyl((x, yo + s * 0.95, TZ), 2.5, 1.0, 9, 'Y', seg=20); H.cyl((x, yo + s * 1.5, TZ), 1.0, 0.5, 1, 'Y', seg=12)   # bright hub, dark cap
hull = H.finish(0.7)

# The emblem: a white winged star (an image made here, original) filling the cobalt plates on both sides.
def emblem_image():
    w, h = 200, 60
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
            u, v = (x + 0.5 - w / 2) / (h / 2), (y + 0.5 - h / 2) / (h / 2)
            au = abs(u)
            wing = any(1.3 < au < x1 and v0 < v - (au - 1.3) * 0.12 < v0 + 0.22 for (x1, v0) in ((3.2, 0.32), (2.85, 0.0), (2.45, -0.32)))
            if in_star(u / 0.9, v / 0.9) or wing:
                i = (y * w + x) * 4; px[i:i + 4] = [0.92, 0.93, 0.95, 1.0]
    img.pixels = px
    return img
EMB = emblem_image()
em = bpy.data.materials.new('emblem'); em.use_nodes = True; nt = em.node_tree
tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = EMB; tex.interpolation = 'Linear'
bs = nt.nodes['Principled BSDF']; emx = nt.nodes.new('ShaderNodeMix'); emx.data_type = 'RGBA'
emx.inputs['A'].default_value = (*TEAM_RGB, 1); emx.inputs['B'].default_value = (0.95, 0.96, 1.0, 1)
nt.links.new(tex.outputs['Alpha'], emx.inputs['Factor']); nt.links.new(emx.outputs['Result'], bs.inputs['Base Color'])
bs.inputs['Roughness'].default_value = 0.35; bs.inputs['Metallic'].default_value = 0.0
nt.links.new(emx.outputs['Result'], bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value = 0.25   # (reads white)
EMBLEMS = []
for s in (1, -1):
    bpy.ops.mesh.primitive_plane_add(size=1)
    p = bpy.context.active_object; p.name = 'emblem%d' % s
    p.scale = (29, 8.9, 1); p.location = (-10.9, s * 31.06, (SKIRT + SIDE) / 2)
    p.rotation_euler = (math.pi / 2, 0, math.pi if s > 0 else 0)   # (facing out, the right way up)
    p.data.materials.append(em); EMBLEMS.append(p)

# ---- Turret (design units, about its pivot; +x forward): smaller and lower, sculpted in two sloped tiers -------------
T = Part('turret'); WALL, MID, ROOF = 3.8, 7.8, 11.2          # (revision 6: halfway between revisions 4 and 5, a bit taller)
base = [(-21, 12), (-18, 17.3), (7.5, 17.3), (17.5, 10.2), (21, 6.5)]
foot = [(x * 0.96, y - 0.9) for (x, y) in base]                                  # (an undercut foot: the wall flares out, then slopes in)
mid = [(-19.8, 10.6), (-17.2, 15.3), (-6, 15.6), (6.5, 15.3), (16.3, 9.0), (19.8, 5.6)]
roof = [(-17.5, 8.6), (-14.5, 12.4), (5, 12.4), (13.3, 7.0), (16, 4.4)]
T.hull([(x, s * y, z) for s in (1, -1) for (ring, z) in ((foot, 0), (base, 2.0), (base, WALL), (mid, MID), (roof, ROOF)) for (x, y) in ring], 0)
for sgn in (1, -1):   # faceted cheek plates: raised slabs on the front corners of the sloped tier
    T.hull([(x, sgn * y, z) for (x, y, z) in [(6.5, 15.9, MID - 0.2), (15.9, 9.6, MID - 0.2), (8.5, 17.4, WALL + 0.2), (17.9, 10.5, WALL + 0.2),
                                                (6.0, 15.0, MID - 0.6), (15.0, 8.8, MID - 0.6), (8.0, 16.4, WALL), (17.0, 9.8, WALL)]], 0)
T.box((0, 0, 0.5), (38, 29, 1.0), 1)                                            # the dark turret ring
# Raised block on the roof (low, chamfered, an inset lid), an oval hatch with a handle, a two-step dome, periscope.
T.hull([(x, y, z) for (x, y, z) in [(x, y, ROOF - 0.5) for x in (-12, 3) for y in (-5, 7.5)] + [(x, y, ROOF + 2.6) for x in (-12, 3) for y in (-5, 7.5)]
        + [(x, y, ROOF + 4.0) for x in (-10.8, 1.6) for y in (-3.8, 6.3)]], 0)                  # prominent raised block, chamfered top
T.box((-4.6, 1.25, ROOF + 4.1), (8.4, 6.0, 0.5), 0); T.box((-1.0, 1.25, ROOF + 4.5), (2.4, 3.2, 0.6), 1)   # its lid and a sight
OV = Matrix.Translation((7.5, -6.5, 0)) @ Matrix.Diagonal((1.0, 0.7, 1.0, 1)) @ Matrix.Translation((-7.5, 6.5, 0))
T.cyl((7.5, -6.5, ROOF + 0.4), 2.7, 0.9, 0, 'Z', seg=24, F=OV); T.cyl((7.5, -6.5, ROOF + 0.9), 1.9, 0.3, 7, 'Z', seg=24, F=OV)
T.box((7.5, -6.5, ROOF + 1.1), (2.8, 0.45, 0.45), 0)
T.cyl((7.0, 5.0, ROOF + 0.6), 2.0, 1.4, 0, 'Z', seg=20); T.cyl((7.0, 5.0, ROOF + 1.4), 1.4, 0.4, 0, 'Z', seg=20)
T.box((3.4, 1.25, ROOF + 2.0), (0.6, 6.0, 1.4), 8)
# Cobalt armour: the gun's collar (below), a plate along the far top edge and one at the rear.
T.hull([(x, y, z) for x in (-9, 4) for (y, z) in [(-9.5, ROOF - 0.5), (-9.5, ROOF + 1.8), (-12.8, ROOF + 1.8), (-15.8, ROOF - 3.0), (-13.0, ROOF - 3.0)]], TEAM_IDX)
T.hull([(x, y, z) for y in (-1, 14) for (x, z) in [(-21.6, ROOF - 5.0), (-21.6, ROOF + 0.4), (-19.2, ROOF + 2.2), (-8.5, ROOF + 2.2), (-8.5, ROOF - 0.5)]], TEAM_IDX)   # (enlarged)
# Mantlet: a cobalt armoured collar round the gun (an octagonal block set into the turret's nose, bevelled), a dark bore ring.
T.hull([(x, y * k, 5.8 + z * k) for x, k in ((13.5, 1.0), (23.5, 1.0), (25.8, 0.8)) for (y, z) in
        [(3.2, 5.3), (5.9, 2.6), (5.9, -2.6), (3.2, -5.0), (-3.2, -5.0), (-5.9, -2.6), (-5.9, 2.6), (-3.2, 5.3)]], TEAM_IDX)   # (revision 4's size)
T.cyl((26.0, 0, 5.8), 3.3, 0.8, 1, 'X')
# Turret grille (rear, far side), a vision slit on the near wall, the antenna at the rear far corner.
T.box((-14, -1.5, ROOF + 0.1), (4.4, 6.0, 0.4), 7)
for i in range(3): T.box((-15.4 + i * 1.4, -1.5, ROOF + 0.45), (0.5, 5.8, 0.5), 1)
for s in (1, -1): T.box((2, s * 17.35, 3.0), (4.5, 0.6, 1.1), 7)
# Antenna: a substantial base (a block, a drum and a collar), a thicker mast, a knob on top.
T.box((-14.5, -8.0, ROOF + 0.8), (4.4, 4.4, 2.4), 0); T.cyl((-14.5, -8.0, ROOF + 2.9), 1.8, 2.0, 1, 'Z', seg=16)
T.cyl((-14.5, -8.0, ROOF + 4.3), 1.2, 1.0, 9, 'Z', seg=12)
T.cyl((-14.5, -8.0, ROOF + 12), 0.72, 15, 9, 'Z', seg=10); T.cyl((-14.5, -8.0, ROOF + 19.8), 1.15, 1.6, 9, 'Z', seg=12)
turret = T.finish(0.65)

# ---- Barrel (design units, from its root at the collar; +x out along it) ---------------------------------------------
B = Part('barrel')
BL = 56.0                                                                           # (revision 6: longer, reaching well past the hull)
GR = 2.75                                                                           # (17% thicker than revision 5's 2.35)
B.cyl((BL / 2, 0, 0), GR, BL, GUN, 'X', seg=48)
B.cyl((1.5, 0, 0), GR + 0.6, 3, 1, 'X', seg=32)                                     # root sleeve
B.cyl((BL * 0.45, 0, 0), GR + 0.45, 6.5, TEAM_IDX, 'X', seg=40)                      # cobalt band (the concept's: about mid-barrel)
B.cyl((BL + 4.4, 0, 0), GR * 1.3, 10, GUN, 'X', seg=48)                              # muzzle brake: a drum 1.3 x the barrel, 3.6 x as long
B.cyl((BL - 0.4, 0, 0), GR * 1.3 + 0.2, 0.6, 1, 'X', seg=48); B.cyl((BL + 9.2, 0, 0), GR * 1.3 + 0.2, 0.6, 1, 'X', seg=48)   # its dark end rings
for x in (BL + 1.9, BL + 4.4, BL + 6.9): B.box((x, 0, 0), (1.5, GR * 2.8, GR * 0.85), 7)   # three big ports a side, right through
B.cyl((BL + 9.55, 0, 0), GR * 0.7, 0.2, 7, 'X', seg=16)
barrel = B.finish(0.35)

# ---- Assembly ---------------------------------------------------------------------------------------------------------
TURRET_AT = Vector((-4, 0, DECK + 0.6)); GUN_AT = Vector((26.4, 0, 5.8))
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

def finish(path, w, h):
    """The sprite finishing: Lanczos down from the supersampled render, local contrast (a wide, light unsharp mask),
    a crisp small-radius sharpen, then colour and contrast per style. Alpha is kept as rendered."""
    im = Image.open(path).convert('RGBA').resize((w, h), Image.LANCZOS)
    a = im.getchannel('A'); rgb = im.convert('RGB')
    if ST['outline']:   # a dark rim just inside the silhouette (about one HD pixel), as in hand-finished sprites
        inner = a.filter(ImageFilter.MinFilter(2 * max(1, round(R / 4)) + 1))
        band = Image.eval(Image.composite(Image.new('L', a.size, 0), a, inner.point(lambda v: 255 if v > 128 else 0)), lambda v: int(v * ST['outline']))
        rgb = Image.composite(Image.new('RGB', a.size, (14, 15, 20)), rgb, band)
    if ST['clarity']: rgb = rgb.filter(ImageFilter.UnsharpMask(radius=2.0 * R / 4, percent=ST['clarity'], threshold=0))
    rgb = rgb.filter(ImageFilter.UnsharpMask(radius=0.7, percent=int(ENV('MT_SHARP', ST['sharp'])), threshold=1))
    if ST['sat'] != 1: rgb = ImageEnhance.Color(rgb).enhance(ST['sat'])
    if ST['contrast'] != 1: rgb = ImageEnhance.Contrast(rgb).enhance(ST['contrast'])
    rgb.putalpha(a); rgb.save(path)

def render(path, w, h, layers=('hull', 'turret', 'barrel'), shadow=False):
    """One picture of w x h: the visible parts (rendered at SS times and finished), or (shadow) only their cast shadow on
    the ground."""
    parts = {'hull': [hull] + EMBLEMS, 'turret': [turret], 'barrel': [barrel]}
    for k, objs in parts.items():
        for o in objs: o.hide_render = k not in layers; o.visible_camera = not shadow
    if shadow and shadow != 'cast':
        # The shadow layer: the cast shadow (the scene's sun) at 0.6 and a compact, darker contact shadow under the hull
        # and tracks (a sun straight down, the barrel left out, softened a little) at full strength; alpha = darkness.
        render(path, w, h, layers, shadow='cast')
        castA = Image.open(path).getchannel('A')
        SHADOW_SUN.hide_render = True; CONTACT_SUN.hide_render = False; barrel.hide_render = True
        sc.render.filepath = path; bpy.ops.render.render(write_still=True)
        CONTACT_SUN.hide_render = True; barrel.hide_render = 'barrel' not in layers
        con = Image.open(path).getchannel('A')
        con = con.filter(ImageFilter.MaxFilter(2 * round(ST['contact'][0] * R) + 1))     # (reaching a little past the tracks)
        con = ImageChops.offset(con, round(0.35 * R), round(0.2 * R)).filter(ImageFilter.GaussianBlur(ST['contact'][1] * R))   # (a little toward the cast side)
        al = ImageChops.lighter(Image.eval(castA, lambda v: int(v * ST['cast'])), con)
        out = Image.new('RGBA', (w, h), (0, 0, 0, 0)); out.putalpha(al); out.save(path)
        return
    catcher.hide_render = not shadow; SHADOW_SUN.hide_render = not shadow
    for L in LIGHTS: L.hide_render = bool(shadow)
    bg.inputs['Strength'].default_value = 0.0 if shadow else WORLD
    k = 1 if shadow else SS
    sc.render.resolution_x = w * k; sc.render.resolution_y = h * k; cam_d.ortho_scale = max(w, h) / R
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    if k > 1: finish(path, w, h)

def views(names_faces, S):
    for nm, a in names_faces:
        pose(*a) if isinstance(a, tuple) else pose(a)
        render(os.path.join(OUT, nm + '.png'), S, S)
        render(os.path.join(OUT, nm + '_shadow.png'), S, S, shadow=True)

S = 48 * R   # picture size (48 game px square): room for the whole tank, the long gun at any facing, the antenna and the shadow
if MODE == 'concept':
    views([('concept_view', (CONCEPT_FACE, CONCEPT_TURRET))], S)
if MODE == 'preview':
    views([('dir%d_%s' % (i, nm), i * math.pi / 4) for i, nm in enumerate(['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'])] + [('concept_view', (CONCEPT_FACE, CONCEPT_TURRET))], S)
print('rendered', MODE, STYLE_NAME, 'at R =', R, 'into', OUT)
