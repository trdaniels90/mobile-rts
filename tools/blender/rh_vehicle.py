"""Red Horizon vehicle art template: the approved look for offline-rendered vehicle sprites (Blender, Cycles), set by the
owner's approval of the Allied Medium Tank (revision 7, 2026-11-29). A vehicle script imports this module, builds its
model from Parts with the palette below, calls rig() with its hull / turret / gun parts and run() for the pictures.
See docs/vehicle-art-template.md for the settings and how to make a new vehicle.

  The camera: the game's (voxel.js VIEW), orthographic, the world turned 45 degrees and seen from 30 degrees up (true 2:1;
  33.4 until V12 Phase 1C); 1
  Blender unit = 1 game px; models are designed in design units under a root scaled DU (0.25: 4 design units a game px).
  Facing a (game radians, 0 east, clockwise on screen) is a rotation of -a about Blender z; picture centre = the unit's
  ground position. R pixels per game px (4: the HD sprite; --hi 12 for close-ups); rendered at SS x and finished.
  The light: a rig fixed in view space (key upper left, soft front fill, rim from behind right, a studio dome), so every
  facing is lit alike. Materials: pbr() (stylised Principled BSDF: plate variation, mottling, grit, grain, broad metallic
  gradient, key-facing edge highlights, seams, directional edge wear, hammered relief, short and broad AO).
  The shadow layer: alpha is darkness; the cast shadow (the scene's sun, compact), the gun's at a fraction, and a contact
  shadow under the hull. The finishing: Lanczos down, light local contrast, light sharpen, colour and contrast.
Command line (from a vehicle script): <out_dir> <mode> [--hi]; env MT_STYLE picks a look (default the approved 'R7');
MT_ELEV is a diagnostic camera override only. Needs `pip install bpy pillow` (Blender 5.x as a Python module).
"""
import math, os, sys, random
import bpy, bmesh
from mathutils import Vector, Matrix
from PIL import Image, ImageFilter, ImageEnhance, ImageChops

OUT = sys.argv[1] if len(sys.argv) > 1 else 'vehicle-out'
MODE = sys.argv[2] if len(sys.argv) > 2 else 'preview'
HI = '--hi' in sys.argv
R = 12 if HI else 4                       # rendered pixels per game pixel (4: the game's HD detail for this model)
SS = 2                                    # supersampling before the downsample and sharpen
os.makedirs(OUT, exist_ok=True)
ELEV = math.radians(ENV_ELEV) if (ENV_ELEV := float(os.environ.get('MT_ELEV', 30))) else 0   # the game's camera: 30 degrees (V12 Phase 1C, owner-approved standard; was 33.4); MT_ELEV: diagnosis only
DU = 0.25                                 # game px per design unit
ENV = lambda k, d: float(os.environ.get(k, d))   # (look tuning from outside)
STYLE_NAME = os.environ.get('MT_STYLE', 'R7')   # R7: the approved Red Horizon vehicle look; earlier ones kept for reference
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
    # Revision 7 (owner: the final finishing pass, geometry approved at revision 6): grittier, irregular tonal variation
    # (a distorted noise, 'grit'), directional wear on exposed edges (bare steel chips on edges facing up, 'wear'),
    # less shine (metallic 0.62, roughness 0.42) with the crisp key-facing highlights kept, deeper occlusion under the
    # armour (broad AO 0.9), lighter finishing (sharpen 70, local contrast 30, silhouette rim 0.18), and a compact
    # shadow: the gun's cast shadow drawn at 0.4 of the hull's.
    'R7': dict(key=2.95, fill=0.85, rim=0.95, world=0.27, metal=0.62, rough=0.42, edge=0.48, dark=0.4, mottle=0.2, grain=0.12,
               ao=1.0, sharp=70, clarity=30, sat=1.12, contrast=1.16, erad=0.42, outline=0.18, grad=0.2,
               armour=(0.385, 0.375, 0.47), team=(0.03, 0.042, 0.52), ao2=0.9, blotch=0.18, esel=1, cast=0.95, contact=(0.3, 0.12),
               panel=0.12, aod=2.2, bump=0.26, grit=0.16, wear=0.55, gunshadow=0.3),   # (gunshadow 0.4 in the approved previews; 0.3 for
}                                                                      #  production: the owner's 'slightly reduce' the gun's shadow)
ST = dict(dict(grad=0.0, armour=(0.46, 0.47, 0.53), team=None, ao2=0.0, blotch=0.0, esel=0, cast=0.6, contact=(0.5, 0.35), panel=0.07, aod=3.0, bump=0.0, grit=0.0, wear=0.0, gunshadow=1.0), **STYLES[STYLE_NAME])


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
def pbr(name, rgb, metal=0.0, rough=0.5, brushed=0.0, edge=0.0, mottle=0.0, grain=0.0, ao=0.85, emit=None, panel=0.0, dark=0.0, grad=0.0, bump=0.0, wear=0.0):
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
    if mottle and ST['grit']:   # irregular metallic tonal variation: a distorted noise pushed to patches (grit, not fuzz)
        gt = N.new('ShaderNodeTexNoise'); gt.inputs['Scale'].default_value = 0.16; gt.inputs['Detail'].default_value = 6
        gt.inputs['Roughness'].default_value = 0.62; gt.inputs['Distortion'].default_value = 2.2; Lk.new(tco.outputs['Object'], gt.inputs['Vector'])
        gm = N.new('ShaderNodeMapRange'); gm.inputs['From Min'].default_value = 0.3; gm.inputs['From Max'].default_value = 0.7; Lk.new(gt.outputs['Fac'], gm.inputs['Value'])
        terms.append(around1(gm.outputs['Result'], ST['grit'] * (mottle / max(ST['mottle'], 1e-6))))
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
    if edge > 0 or dark > 0 or wear > 0:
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
        if wear > 0:   # directional wear: bare steel chips on exposed edges facing up (broken up by a noise mask)
            sx = N.new('ShaderNodeSeparateXYZ'); Lk.new(bev.outputs['Normal'], sx.inputs[0])
            up = math_('MAXIMUM', math_('MULTIPLY_ADD', sx.outputs['Z'], 1.2, -0.2), 0.0)
            wn = N.new('ShaderNodeTexNoise'); wn.inputs['Scale'].default_value = 0.9; wn.inputs['Detail'].default_value = 3; Lk.new(tco.outputs['Object'], wn.inputs['Vector'])
            wm = N.new('ShaderNodeMapRange'); wm.inputs['From Min'].default_value = 0.47; wm.inputs['From Max'].default_value = 0.6; Lk.new(wn.outputs['Fac'], wm.inputs['Value'])
            wf = math_('MINIMUM', math_('MULTIPLY', math_('MULTIPLY', math_('MULTIPLY', ef, up), wm.outputs['Result']), wear * 1.6), 1.0)
            wx = N.new('ShaderNodeMix'); wx.data_type = 'RGBA'; Lk.new(wf, wx.inputs['Factor']); Lk.new(out, wx.inputs['A'])
            wx.inputs['B'].default_value = (0.6, 0.6, 0.64, 1); out = wx.outputs['Result']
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
    pbr('armour', ST['armour'], S_['metal'], S_['rough'], brushed=1, edge=S_['edge'], dark=S_['dark'], mottle=S_['mottle'], grain=S_['grain'], ao=S_['ao'], panel=ST['panel'], grad=ST['grad'], bump=ST['bump'], wear=ST['wear']),  # 0 silver-grey armour
    pbr('gunmetal', (0.07, 0.075, 0.085), 0.75, 0.45, edge=S_['edge'] * 0.5, ao=S_['ao'], grain=S_['grain']),   # 1 recessed and mechanical parts
    pbr('team', TEAM_RGB, 0.35, 0.32, edge=S_['edge'] * 0.8, dark=S_['dark'], mottle=S_['mottle'] * 0.6, grain=S_['grain'] * 0.6, ao=S_['ao'], panel=0.05, grad=ST['grad'] * 0.7, wear=ST['wear'] * 0.8),  # 2 cobalt blue (team mask)
    pbr('rubber', (0.05, 0.05, 0.055), 0.3, 0.6, ao=0.6, edge=S_['edge'] * 0.4),                   # 3 tyres (dark steel-rubber)
    pbr('track', (0.13, 0.12, 0.105), 0.75, 0.42, edge=S_['edge'] * 0.7, dark=S_['dark'], grain=S_['grain'] * 1.5, ao=S_['ao']),   # 4 heavy steel links
    pbr('white', (0.9, 0.91, 0.93), 0.0, 0.45, ao=0.3),                                             # 5 emblem
    pbr('lamp', (1.0, 0.9, 0.62), 0.0, 0.3, ao=0, emit=(1.0, 0.82, 0.45) if ST['team'] else (0.42, 0.3, 0.1)),                            # 6 headlights
    pbr('black', (0.008, 0.008, 0.009), 0.0, 0.8, ao=0),                                            # 7 grille floors, gaps, holes
    pbr('glass', (0.03, 0.07, 0.09), 0.2, 0.08, ao=0),                                              # 8 vision blocks
    pbr('rim', (0.62, 0.63, 0.66), 0.85, 0.25, edge=S_['edge'], ao=S_['ao'] * 0.7, grain=S_['grain']),   # 9 bright wheel rims and hubs
    pbr('steel', (0.3, 0.28, 0.25), 0.85, 0.3, edge=S_['edge'], ao=S_['ao'] * 0.7),               # 10 track grousers, bright steel
    pbr('gun', (0.82, 0.83, 0.87) if ST['bump'] else (0.6, 0.61, 0.65), 0.9 if ST['bump'] else 1.0, 0.24 if ST['bump'] else 0.22, edge=S_['edge'] * 0.6, mottle=S_['mottle'] * 0.5, grain=S_['grain'] * 0.5, ao=S_['ao'] * 0.6),  # 11 the polished barrel
    pbr('wheel', (0.105, 0.105, 0.12), 0.7, 0.45, edge=S_['edge'] * 0.6, dark=S_['dark'], grain=S_['grain'], ao=S_['ao']),   # 12 wheel discs: dark heavy steel
]
TEAM_IDX = 2; GUN = 11; WHEEL = 12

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


# ---- Rig, shadow catcher, finishing and rendering ----------------------------------------------------------------------
PARTS = {}
def rig(hull_objs, turret_objs, barrel_objs, turret_at, gun_at):
    """Parent a vehicle's parts: a root scaled DU, the hull turning with the facing, the turret about turret_at (design
    units, on the hull), the gun about gun_at (on the turret). Then pose() turns them."""
    global root, hroot, troot, broot, GUN_AT, catcher
    GUN_AT = Vector(gun_at)
    root = bpy.data.objects.new('root', None); sc.collection.objects.link(root); root.scale = (DU, DU, DU)
    hroot = bpy.data.objects.new('hroot', None); sc.collection.objects.link(hroot); hroot.parent = root
    troot = bpy.data.objects.new('troot', None); sc.collection.objects.link(troot); troot.parent = hroot; troot.location = Vector(turret_at)
    broot = bpy.data.objects.new('broot', None); sc.collection.objects.link(broot); broot.parent = troot; broot.location = GUN_AT
    for o in hull_objs: o.parent = hroot
    for o in turret_objs: o.parent = troot
    for o in barrel_objs: o.parent = broot
    PARTS.update(hull=list(hull_objs), turret=list(turret_objs), barrel=list(barrel_objs))
    bpy.ops.mesh.primitive_plane_add(size=400); catcher = bpy.context.active_object; catcher.is_shadow_catcher = True; catcher.hide_render = True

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

GUNS = lambda: [k for k in PARTS if k.startswith('barrel')]   # the gun layers: 'barrel', and 'barrel2'... on a vehicle with more guns
def render(path, w, h, layers=None, shadow=False):
    """One picture of w x h: the visible parts (rendered at SS times and finished), or (shadow) only their cast shadow on
    the ground."""
    if layers is None: layers = tuple(PARTS)   # (every part: hull, turret and every gun)
    for k, objs in PARTS.items():
        for o in objs: o.hide_render = k not in layers; o.visible_camera = not shadow
    if shadow and shadow != 'cast':
        # The shadow layer: the cast shadow (the scene's sun) at 0.6 and a compact, darker contact shadow under the hull
        # and tracks (a sun straight down, the barrel left out, softened a little) at full strength; alpha = darkness.
        render(path, w, h, tuple(l for l in layers if not l.startswith('barrel')), shadow='cast')   # (hull and turret)
        castA = Image.open(path).getchannel('A')
        gl = tuple(l for l in layers if l.startswith('barrel'))
        if gl and ST['gunshadow'] < 1:   # the guns' shadow on its own, lighter: a compact, grounded shadow
            render(path, w, h, gl, shadow='cast'); gunA = Image.open(path).getchannel('A')
            castA = ImageChops.lighter(castA, Image.eval(gunA, lambda v: int(v * ST['gunshadow'] / ST['cast'])))
        elif gl:
            render(path, w, h, layers, shadow='cast'); castA = Image.open(path).getchannel('A')
        for k, objs in PARTS.items():
            for o in objs: o.hide_render = k not in layers or k.startswith('barrel')   # (the contact shadow leaves the guns out)
        SHADOW_SUN.hide_render = True; CONTACT_SUN.hide_render = False
        sc.render.filepath = path; bpy.ops.render.render(write_still=True)
        CONTACT_SUN.hide_render = True
        for k in GUNS():
            for o in PARTS[k]: o.hide_render = k not in layers
        con = Image.open(path).getchannel('A')
        con = con.filter(ImageFilter.MaxFilter(2 * round(ST['contact'][0] * R) + 1))     # (reaching a little past the tracks)
        con = ImageChops.offset(con, round(0.35 * R), round(0.2 * R)).filter(ImageFilter.GaussianBlur(ST['contact'][1] * R))   # (a little toward the cast side)
        al = ImageChops.lighter(Image.eval(castA, lambda v: int(v * ST['cast'])), con)
        al = al.point(lambda v: 0 if v < 12 else v)   # (drop the shadow catcher's faint noise: it filled the whole canvas)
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
    """Each (name, facing or (hull facing, turret facing)): the picture and its shadow layer."""
    for nm, a in names_faces:
        pose(*a) if isinstance(a, tuple) else pose(a)
        if not os.environ.get('MT_SHADOWS_ONLY'): render(os.path.join(OUT, nm + '.png'), S, S)
        render(os.path.join(OUT, nm + '_shadow.png'), S, S, shadow=True)


CANVAS = int(os.environ.get('MT_CANVAS', 56))
S = CANVAS * R   # picture size (56 game px square, centred on the unit): the Medium Tank reaches about 25 game px from its
                 # centre (the gun's shadow); production frames are trimmed with an offset, so the canvas costs no memory
DIRS8 = [('dir%d_%s' % (i, nm), i * math.pi / 4) for i, nm in enumerate(['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'])]
def run(extra=(), prod=None):
    """MODE 'concept': only the extra views (e.g. a reference pose); 'preview': the 8 directions and the extra views."""
    if MODE == 'concept': views(list(extra), S)
    only = os.environ.get('MT_ONLY')   # (comma-separated picture names: re-render just those)
    pick = lambda vs: [v for v in vs if not only or v[0] in only.split(',')]
    if MODE == 'preview': views(pick(DIRS8 + list(extra)), S)
    if MODE == 'production': production(**(prod or {}))
    if MODE == 'cameo': cameo(**{k: v for k, v in (prod or {}).items() if k in ('team_index', 'emblem_team')})
    if MODE == 'combos':   # whole-vehicle pictures at hull and turret facings (indices of 32), MT_COMBOS='h:t,h:t' (checks)
        n = (prod or {}).get('n', 32)
        for c in os.environ.get('MT_COMBOS', '0:8').split(','):
            h, t = (int(v) for v in c.split(':'))
            pose(h * 2 * math.pi / n, t * 2 * math.pi / n); render(os.path.join(OUT, 'c%02d_%02d.png' % (h, t)), S, S)
    print('rendered', MODE, STYLE_NAME, 'at R =', R, 'into', OUT)

# ---- Production: the layers a game sheet is packed from (tools/blender/pack.py) -----------------------------------------
# For each of N facings (game radians i * 2 pi / N, as voxel.js facingIndex), into OUT/<layer>/<i>.png, every picture S x S:
#   hull/        the hull (and emblems), the turret and gun present but unseen (their shadows and occlusion on the deck);
#                picture centre = the unit's ground position
#   hull_sh/     the hull's ground shadow, the turret's (set on its pivot, facing with the hull) and the contact shadow in
#   turret/      the turret alone at that facing (the hull unseen but casting: occlusion at its foot); picture centre =
#                the point zc game px above the turret's pivot (art.js draws the turret at liftPt(turretZ) + its offset)
#   barrel/      the gun alone, the same centre; barrel_sh/ its ground shadow at ST gunshadow (relative to that centre)
#   <layer>_mask/  the team-colour mask (white where team colour shows), <layer>_nrm/ the lighting map (gl.js normal map:
#                red, green: the surface's direction in view space; blue: height x 3 + 1.5 in game px, 1 on lamps)
def _vis(seen=(), cast=()):
    for k, objs in PARTS.items():
        for o in objs:
            o.hide_render = k not in seen and k not in cast
            o.visible_camera = k in seen

def _camat(p):   # the camera's middle ray through world point p (orthographic: the picture centre is p's projection)
    cam.location = look * 300 + Vector(p)

def _emit(name, rgb=None, node=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; N.remove(N['Principled BSDF'])
    e = N.new('ShaderNodeEmission'); e.inputs['Strength'].default_value = 1.0
    if rgb: e.inputs['Color'].default_value = (*rgb, 1)
    if node: node(nt, e)
    nt.links.new(e.outputs[0], N['Material Output'].inputs['Surface'])
    return m

def _normal_mat():
    """Emits the gl.js normal-map encoding: view-space x (screen right) and y (toward the camera on the ground) of the
    shading normal as red and green (0.5 + n / 2), height as blue ((z x 3 + 1.5) / 255, at least 2 / 255)."""
    right = view_vec(1, 0, 0); toward = view_vec(0, 1, 0)
    def build(nt, e):
        N, L = nt.nodes, nt.links
        g = N.new('ShaderNodeNewGeometry')
        def comp(vec):
            d = N.new('ShaderNodeVectorMath'); d.operation = 'DOT_PRODUCT'; d.inputs[1].default_value = vec; L.new(g.outputs['Normal'], d.inputs[0])
            m = N.new('ShaderNodeMath'); m.operation = 'MULTIPLY_ADD'; m.inputs[1].default_value = 0.5; m.inputs[2].default_value = 0.5; L.new(d.outputs['Value'], m.inputs[0])
            return m.outputs[0]
        sx = N.new('ShaderNodeSeparateXYZ'); L.new(g.outputs['Position'], sx.inputs[0])
        hb = N.new('ShaderNodeMath'); hb.operation = 'MULTIPLY_ADD'; hb.inputs[1].default_value = 3 / 255; hb.inputs[2].default_value = 1.5 / 255; L.new(sx.outputs['Z'], hb.inputs[0])
        hm = N.new('ShaderNodeMath'); hm.operation = 'MAXIMUM'; hm.inputs[1].default_value = 2 / 255; L.new(hb.outputs[0], hm.inputs[0])
        c = N.new('ShaderNodeCombineColor'); L.new(comp(right), c.inputs[0]); L.new(comp(toward), c.inputs[1]); L.new(hm.outputs[0], c.inputs[2])
        L.new(c.outputs[0], e.inputs['Color'])
    return _emit('nrm', node=build)

def _swap_mats(mats_for):
    """Give every part's mesh the materials mats_for(original material) returns; gives back a restore function."""
    saved = []
    for objs in PARTS.values():
        for o in objs:
            me = o.data; saved.append((me, list(me.materials)))
            for i, m in enumerate(list(me.materials)): me.materials[i] = mats_for(m)
    def restore():
        for me, ms in saved:
            for i, m in enumerate(ms): me.materials[i] = m
    return restore

def _plain(path, w, h, ss):   # a render brought down to w x h with Lanczos only (masks: no finishing)
    sc.render.resolution_x = w * ss; sc.render.resolution_y = h * ss; cam_d.ortho_scale = max(w, h) / R
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)
    if ss > 1: Image.open(path).convert('RGBA').resize((w, h), Image.LANCZOS).save(path)

def production(n=32, zc=0.0, team_index=2, glow_index=6, emblem_team=None):
    """zc: the height (game px) above the turret's pivot that art.js places turret pictures at (the unit's turretZ).
    team_index: the palette index of the team colour; emblem_team(material) -> the emblem's mask material, if any."""
    import json
    guns = GUNS(); others = lambda *seen: tuple(k for k in PARTS if k not in seen)
    for d in ['hull', 'hull_sh', 'turret', 'hull_mask', 'turret_mask', 'hull_nrm', 'turret_nrm'] + [g + x for g in guns for x in ('', '_sh', '_mask', '_nrm')]:
        os.makedirs(os.path.join(OUT, d), exist_ok=True)
    white = _emit('mask1', (1, 1, 1)); black = _emit('mask0', (0, 0, 0)); nrm = _normal_mat()
    lamp = _emit('nrmlamp', (0.5, 0.5, 1 / 255))
    team = MATS[team_index]; glow = MATS[glow_index]
    def mask_of(m):
        if m is team: return white
        if emblem_team and emblem_team(m) is not None: return emblem_team(m)
        return black
    only = os.environ.get('MT_ONLY_FACINGS')
    todo = [int(v) for v in only.split(',')] if only else range(n)
    tp = troot.matrix_world   # (worked out after each pose)
    for i in todo:
        a = i * 2 * math.pi / n
        pose(a)
        bpy.context.view_layer.update()
        piv = troot.matrix_world.translation.copy(); tc = (piv.x, piv.y, zc)     # (the turret's pivot, zc up: its picture centre)
        f = lambda d: os.path.join(OUT, d, '%02d.png' % i)
        # pictures (the look: lights on, finished)
        catcher.hide_render = True; SHADOW_SUN.hide_render = True; CONTACT_SUN.hide_render = True
        for L in LIGHTS: L.hide_render = False
        bg.inputs['Strength'].default_value = WORLD
        _camat((0, 0, 0)); _vis(('hull',), others('hull')); _shot(f('hull'))
        _camat(tc); _vis(('turret',), others('turret')); _shot(f('turret'))
        for gk in guns: _vis((gk,), others(gk)); _shot(f(gk))
        # shadows (alpha = darkness)
        _camat((0, 0, 0)); render(f('hull_sh'), S, S, layers=('hull', 'turret'), shadow=True)
        for gk in guns:
            _camat(tc); render(f(gk + '_sh'), S, S, layers=(gk,), shadow='cast')
            A = Image.open(f(gk + '_sh')).getchannel('A'); A = Image.eval(A, lambda v: int(v * ST['gunshadow'])).point(lambda v: 0 if v < 8 else v)
            o = Image.new('RGBA', (S, S), (0, 0, 0, 0)); o.putalpha(A); o.save(f(gk + '_sh'))
        for o2 in sum(PARTS.values(), []): o2.visible_camera = True
        catcher.hide_render = True; SHADOW_SUN.hide_render = True
        # masks and lighting maps (emission only: no lights, no world)
        for L in LIGHTS: L.hide_render = True
        bg.inputs['Strength'].default_value = 0.0
        keep = (sc.view_settings.view_transform, sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.filter_width)
        sc.view_settings.view_transform = 'Raw' if 'Raw' in [t.identifier for t in type(sc.view_settings).bl_rna.properties['view_transform'].enum_items] else 'Standard'
        sc.cycles.use_denoising = False
        sc.cycles.samples = 16; restore = _swap_mats(mask_of)
        for lay, cen, seen, cast in [('hull', (0, 0, 0), ('hull',), others('hull')), ('turret', tc, ('turret',), others('turret'))] + [(gk, tc, (gk,), others(gk)) for gk in guns]:
            _camat(cen); _vis(seen, cast); _plain(f(lay + '_mask'), S, S, SS)
        restore()
        sc.cycles.samples = 1; sc.cycles.filter_width = 0.01   # (one sample at each pixel's middle: directions are not averaged)
        restore = _swap_mats(lambda m: lamp if m is glow else nrm)
        for lay, cen, seen, cast in [('hull', (0, 0, 0), ('hull',), ()), ('turret', tc, ('turret',), ())] + [(gk, tc, (gk,), ()) for gk in guns]:
            _camat(cen); _vis(seen, cast); _plain(f(lay + '_nrm'), S, S, 1)
        restore()
        sc.view_settings.view_transform, sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.filter_width = keep
        _camat((0, 0, 0))
        print('facing', i, 'done', flush=True)
    json.dump({'n': n, 'R': R, 'S': S, 'zc': zc, 'style': STYLE_NAME, 'turret_xy': [0, 0], 'guns': guns}, open(os.path.join(OUT, 'layers.json'), 'w'))

def cameo(face=-0.55, team_index=2, emblem_team=None):
    """The build-menu picture (art.js makeCameo's view: facing -0.55, the turret with the hull): the whole vehicle, no ground
    shadow, finished as the sprites are, and its team-colour mask, into OUT/cameo.png and OUT/cameo_mask.png (run with --hi)."""
    pose(face); bpy.context.view_layer.update()
    catcher.hide_render = True; SHADOW_SUN.hide_render = True; CONTACT_SUN.hide_render = True
    for L in LIGHTS: L.hide_render = False
    bg.inputs['Strength'].default_value = WORLD
    _camat((0, 0, 0)); _vis(tuple(PARTS), ()); _shot(os.path.join(OUT, 'cameo.png'))
    for L in LIGHTS: L.hide_render = True
    bg.inputs['Strength'].default_value = 0.0
    keep = (sc.cycles.samples, sc.cycles.use_denoising); sc.cycles.samples = 16; sc.cycles.use_denoising = False
    white = _emit('cmask1', (1, 1, 1)); black = _emit('cmask0', (0, 0, 0)); team = MATS[team_index]
    restore = _swap_mats(lambda m: white if m is team else (emblem_team(m) if emblem_team and emblem_team(m) is not None else black))
    _plain(os.path.join(OUT, 'cameo_mask.png'), S, S, SS); restore()
    sc.cycles.samples, sc.cycles.use_denoising = keep

def _shot(path):   # a finished picture of what is seen (S x S)
    sc.render.resolution_x = S * SS; sc.render.resolution_y = S * SS; cam_d.ortho_scale = S / R
    sc.render.filepath = path; bpy.ops.render.render(write_still=True); finish(path, S, S)
