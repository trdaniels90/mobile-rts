"""HUD portrait studio, revision 2 (PC HUD round 4, Phase 2.1): one approved model, a second render configuration.

Sources, never changed here:
  - the approved HD vehicles on the RA2 branch (tools/blender/<unit>_hd.py with the shared rh_vehicle.py): studio.sh copies
    them read-only out of git (git show) into a scratch folder; the script runs in a mode that builds the model and renders
    nothing (rh_vehicle.run ignores an unknown mode);
  - the Blender models behind the normal game's voxel models on this branch (tools/blender/**/*.blend), appended read-only.
Only the camera, lights, finishing and background are the studio's own:

  a three-quarter front view from the left, low (about 14 degrees above for vehicles, 22 for buildings), a long lens; a
  strong warm key light from the upper left, a cool rim light behind on the right for metallic edges, a soft top light for a
  soft contact shadow; a restrained atmospheric faction backdrop (README.md colours, a haze behind the subject, a floor
  gradient, fine grain). Output: the 1600 x 1000 PNG master (opaque, sRGB) and the 640 x 400 WebP the game uses.

  <blender python> -I studio.py <subject> <out dir> [--samples N] [--src <dir with the RA2 scripts>] [--repo <repo>]
  subjects: see SUBJECTS below. Writes <out>/<faction>-<type>.png and .webp.
"""
import math, os, sys, runpy, random
args = sys.argv[1:]
subject, outdir = args[0], os.path.abspath(args[1])
opt = lambda k, d: type(d)(args[args.index(k) + 1]) if k in args else d
SAMPLES, SRC, REPO = opt('--samples', 48), opt('--src', ''), os.path.abspath(opt('--repo', '.'))
W, H = 1600, 1000
BACK = {'soviets': ((0x2a, 0x25, 0x22), (0x0d, 0x0b, 0x0a), (0x5a, 0x40, 0x34)),     # centre, edge, haze tint
        'allies': ((0x1e, 0x28, 0x36), (0x0a, 0x0e, 0x14), (0x3a, 0x52, 0x70)),
        'rebels': ((0x3a, 0x35, 0x26), (0x12, 0x11, 0x0c), (0x6a, 0x5e, 0x40))}
PAL = {'allies': {'main': '#5b7fb0', 'light': '#97b4da', 'dark': '#36547c', 'deep': '#1d2f48'},
       'soviets': {'main': '#ad3128', 'light': '#dd6c5c', 'dark': '#781d18', 'deep': '#45100c'},
       'rebels': {'main': '#4e8580', 'light': '#7fb2ab', 'dark': '#2f5a56', 'deep': '#183230'}}
# subject: source, and the camera (az: degrees round from the nose toward the left side; el: degrees above; fill: the
# subject's share of the picture's width and height; face: the model's facing in radians). Buildings are seen from the
# game's own direction (az -45, face 0: the side the battlefield shows), lower than the game's 33 degrees.
V = dict(az=36, el=14, fill=(0.78, 0.68), face=0.0)
SUBJECTS = {
    'soviets/htank':   dict(V, rh='htank_hd'),
    'soviets/mammoth': dict(V, rh='mammoth_hd', fill=(0.8, 0.7)),
    'allies/ranger':   dict(V, rh='ranger_hd', az=34, fill=(0.74, 0.7)),
    'allies/mtank':    dict(V, rh='mtank'),
    'soviets/harv':    dict(V, rh='harv_sov_hd', az=38),
    'allies/apc':      dict(V, rh='apc_hd'),
    'soviets/ccar':    dict(V, rh='btr_hd', comms=True, az=34),           # design proof: BTR chassis, unarmed comms superstructure
    'soviets/power':   dict(blend=['tools/blender/saved/refinery/power_soviets.blend'], az=-45, el=24, fill=(0.8, 0.76), face=0.0, bldg=True, hide=('steam',)),   # (the voxel steam puffs read as white blocks)
    'rebels/factory':  dict(blend=['tools/blender/rebels/vehicleworks.blend'], az=-45, el=24, fill=(0.8, 0.76), face=0.0, bldg=True),
    'rebels/skirm':    dict(V, blend=['tools/blender/rebels/skirmisher_hull.blend', ('tools/blender/rebels/skirmisher_gun.blend', (-6, 0, 4), 2.4)], az=48, el=24),   # (the gun turned across the view so the barrel shows)   # (higher: the gun on the open bed shows over the cab)
}
C = SUBJECTS[subject]; faction, utype = subject.split('/')
os.makedirs(outdir, exist_ok=True); tmp = os.path.join(outdir, '_studio_tmp_' + utype); os.makedirs(tmp, exist_ok=True)

import bpy
from mathutils import Vector, Matrix
from bpy_extras.object_utils import world_to_camera_view
from PIL import Image, ImageFilter, ImageEnhance, ImageChops

# ---- 1. The subject ----------------------------------------------------------------------------------------------------
if 'rh' in C:
    model = os.path.join(SRC, C['rh'] + '.py')
    sys.argv = [model, tmp, 'studio-build-only']; sys.path.insert(0, SRC)
    runpy.run_path(model, run_name='__main__')
    import rh_vehicle as RH
    RH.pose(C['face'])
    subject_objs = [o for objs in RH.PARTS.values() for o in objs]
    for o in subject_objs: o.hide_render = False; o.visible_camera = True
    if C.get('comms'):   # the Command Carrier proof: the btr's gun mount off, a communications superstructure on its roof
        for k in [k for k in RH.PARTS if k != 'hull']:
            for o in RH.PARTS[k]: o.hide_render = True
        subject_objs = list(RH.PARTS['hull'])
        P = RH.Part('comms'); A, GM, TEAM, BLK, GL, RIM = 0, 1, 2, 7, 8, 9
        R0 = 30.0                                                              # btr_hd's main roof (design units)
        P.box((-8, 0, R0 + 5), (40, 30, 10), A)                                # armoured radio cabin on the troop deck
        P.hull([(14, -13, R0), (14, 13, R0), (20, -10, R0), (20, 10, R0), (14, -13, R0 + 8), (14, 13, R0 + 8)], A)   # sloped cabin front
        P.box((-8, 0, R0 + 10.6), (36, 26, 1.2), GM)                           # roof plate
        P.box((-8, 15.2, R0 + 5), (34, 0.8, 3), TEAM); P.box((-8, -15.2, R0 + 5), (34, 0.8, 3), TEAM)   # red bands round the cabin
        for y in (-9, 9): P.box((15.5, y, R0 + 6), (0.6, 5, 2.4), GL)        # vision blocks
        P.cyl((-22, 0, R0 + 13.5), 2.2, 30, GM, axis='X')                      # telescopic mast, stowed along the roof
        P.box((-36, 0, R0 + 13.5), (4, 6, 5), GM); P.box((-6, 0, R0 + 12.2), (3, 5, 2.4), GM)   # mast cradle and pivot
        P.cyl((-26, 0, R0 + 15.5), 7.5, 1.4, RIM, axis='Z', seg=40)          # folded dish on top of the mast's base
        P.cyl((-26, 0, R0 + 16.6), 1.2, 3.5, GM, axis='Z')
        for x, y in ((6, 12), (6, -12), (-22, 12)): P.cyl((x, y, R0 + 24), 0.45, 26, GM, axis='Z', seg=8)   # whip antennas
        P.box((-40, 0, R0 - 2), (10, 26, 8), A)                                # generator box at the rear
        for y in (-7, 0, 7): P.box((-45.2, y, R0 - 2), (0.6, 5, 5), BLK)      # its vents
        P.cyl((-14, 17.5, R0 + 3), 3, 4, GM, axis='Y'); P.cyl((-2, 17.5, R0 + 3), 3, 4, GM, axis='Y')   # cable reels
        comms = P.finish(bevel=0.5); comms.parent = RH.hroot; subject_objs.append(comms)
    bgnode = RH.bg; catcher = RH.catcher
    for o in list(bpy.context.scene.objects):
        if o.type in ('LIGHT', 'CAMERA'): o.hide_render = True
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True; bgnode = world.node_tree.nodes['Background']
    root = bpy.data.objects.new('root', None); sc.collection.objects.link(root); root.rotation_euler = (0, 0, -C['face'])
    subject_objs = []
    rng = random.Random(3)
    def hexrgb(h): return tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5))
    team = {PAL['allies'][k]: PAL[faction][k] for k in PAL['allies']}   # the saved team colours are the Allied placeholders
    def studio_mat(src, name):
        c = tuple(src.diffuse_color[:3]); h = '#%02x%02x%02x' % tuple(round(v * 255) for v in c)
        if h in team: c = hexrgb(team[h]); is_team = True
        else: c = tuple(v ** 2.2 for v in c); is_team = False
        n = name.lower()
        kind = 'glass' if any(k in n for k in ('glass', 'window', 'screen', 'visor')) else 'lamp' if any(k in n for k in ('lamp', 'light', 'glow', 'beacon')) \
            else 'rubber' if any(k in n for k in ('tyre', 'tire', 'wheel', 'rubber')) \
            else 'cloth' if any(k in n for k in ('canvas', 'tarp', 'cloth', 'strap', 'bag', 'sand', 'rope', 'net')) \
            else 'wood' if any(k in n for k in ('crate', 'wood', 'plank', 'bench', 'pallet')) \
            else 'ground' if any(k in n for k in ('bib', 'ground', 'pad', 'gravel', 'dirt', 'concrete', 'base')) else 'metal'
        m = bpy.data.materials.new('studio_' + name); m.use_nodes = True; N = m.node_tree.nodes; L = m.node_tree.links
        bsdf = N['Principled BSDF']
        # tonal variation (a large and a fine noise), so the flat voxel colours read as painted, worn material
        tc = N.new('ShaderNodeTexCoord'); nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 0.35; nz.inputs['Detail'].default_value = 6
        nf = N.new('ShaderNodeTexNoise'); nf.inputs['Scale'].default_value = 4.0; nf.inputs['Detail'].default_value = 8
        L.new(tc.outputs['Object'], nz.inputs['Vector']); L.new(tc.outputs['Object'], nf.inputs['Vector'])
        mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'
        amt = {'metal': 0.35, 'cloth': 0.45, 'wood': 0.55, 'ground': 0.6, 'rubber': 0.25}.get(kind, 0.0)
        mx.inputs['Factor'].default_value = amt
        cr = N.new('ShaderNodeMapRange'); cr.inputs['To Min'].default_value = 0.78; cr.inputs['To Max'].default_value = 1.12
        add = N.new('ShaderNodeMath'); add.operation = 'MULTIPLY_ADD'; add.inputs[1].default_value = 0.35
        L.new(nf.outputs['Fac'], add.inputs[0]); L.new(nz.outputs['Fac'], add.inputs[2])
        L.new(add.outputs[0], cr.inputs['Value'])
        comb = N.new('ShaderNodeCombineColor'); [L.new(cr.outputs['Result'], comb.inputs[i]) for i in range(3)]
        mx.inputs['A'].default_value = (*c, 1); L.new(comb.outputs['Color'], mx.inputs['B']); L.new(mx.outputs['Result'], bsdf.inputs['Base Color'])
        rough = {'metal': 0.42 if is_team else 0.5, 'glass': 0.06, 'lamp': 0.3, 'rubber': 0.82, 'cloth': 0.9, 'wood': 0.8, 'ground': 0.95}[kind]
        metal = {'metal': 0.35 if is_team else 0.55}.get(kind, 0.0)
        bsdf.inputs['Roughness'].default_value = rough; bsdf.inputs['Metallic'].default_value = metal
        if kind == 'lamp': bsdf.inputs['Emission Color'].default_value = (*c, 1); bsdf.inputs['Emission Strength'].default_value = 2.0
        # edge definition: a small rounded-edge normal (Cycles bevel), so blocky parts catch the light along their edges
        bv = N.new('ShaderNodeBevel'); bv.inputs['Radius'].default_value = 0.18; bv.samples = 6
        bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.05 if kind in ('metal',) else 0.25; bump.inputs['Distance'].default_value = 0.05
        L.new(nf.outputs['Fac'], bump.inputs['Height']); L.new(bv.outputs['Normal'], bump.inputs['Normal']); L.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
        return m
    for item in C['blend']:
        path, at, turn = (tuple(item) + (0.0,))[:3] if isinstance(item, tuple) else (item, (0, 0, 0), 0.0)
        with bpy.data.libraries.load(os.path.join(REPO, path), link=False) as (src, dst): dst.objects = src.objects
        piv = bpy.data.objects.new('piv', None); sc.collection.objects.link(piv); piv.parent = root; piv.location = at; piv.rotation_euler = (0, 0, turn)
        for o in dst.objects:
            if o is None or o.type != 'MESH' or o.name.split('.')[0] in C.get('hide', ()): continue
            sc.collection.objects.link(o); o.parent = piv
            o.data.materials[0] = studio_mat(o.data.materials[0], o.name) if o.data.materials else None
            b = o.modifiers.new('bevel', 'BEVEL'); b.width = 0.12; b.segments = 2; b.limit_method = 'ANGLE'; b.use_clamp_overlap = True
            subject_objs.append(o)
    bpy.ops.mesh.primitive_plane_add(size=2000); catcher = bpy.context.active_object; catcher.is_shadow_catcher = True
sc = bpy.context.scene
bpy.context.view_layer.update()

# ---- 2. Camera: frame the subject's body (a few thin parts such as aerials are left out of the fit) -----------------------
pts = []
for o in subject_objs:
    if o.type != 'MESH' or o.hide_render: continue
    dg = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = dg.to_mesh()
    mw = o.matrix_world; pts += [mw @ v.co for v in me.vertices]; dg.to_mesh_clear()
lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
mid = (lo + hi) / 2
cam_d = bpy.data.cameras.new('studio'); cam_d.lens = 70; cam_d.sensor_width = 36; cam_d.clip_start = 0.1; cam_d.clip_end = 1e5
cam = bpy.data.objects.new('studio', cam_d); sc.collection.objects.link(cam); sc.camera = cam
az, el = math.radians(C['az']), math.radians(C['el'])
dirv = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
sc.render.resolution_x, sc.render.resolution_y = W, H
def q(vals, a): v = sorted(vals); return v[min(len(v) - 1, int(a * len(v)))]
def place(dist):
    cam.location = mid + dirv * dist
    cam.rotation_mode = 'QUATERNION'; cam.rotation_quaternion = (-dirv).to_track_quat('-Z', 'Y'); bpy.context.view_layer.update()
    vs = [world_to_camera_view(sc, cam, p) for p in pts]
    xs, ys = [v.x for v in vs], [v.y for v in vs]
    return (q(xs, 0.004), q(xs, 0.996), q(ys, 0.004), q(ys, 0.996))
d = (hi - lo).length * 3
for _ in range(40):
    x0, x1, y0, y1 = place(d); k = max((x1 - x0) / C['fill'][0], (y1 - y0) / C['fill'][1]); d *= k ** 0.9
    if abs(k - 1) < 0.005: break
x0, x1, y0, y1 = place(d)
cam_d.shift_x = (x0 + x1) / 2 - 0.5; cam_d.shift_y = ((y0 + y1) / 2 - 0.47) * H / W   # centred, the ground a little low

# ---- 3. Lights: strong directional key, cool rim for metal edges, soft top light for the contact shadow -------------------
def sun(name, v, e, ang, col, shadow=True):
    L = bpy.data.lights.new(name, 'SUN'); L.energy = e; L.angle = math.radians(ang); L.color = col; L.use_shadow = shadow
    o = bpy.data.objects.new(name, L); sc.collection.objects.link(o)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector(v).normalized().to_track_quat('Z', 'Y'); return L
right = Vector((0, 0, 1)).cross(dirv).normalized()          # the camera's right on the ground
sun('k', -right * 0.95 + dirv * 0.35 + Vector((0, 0, 0.9)), 4.6, 6, (1.0, 0.94, 0.86))       # key: upper left, a little toward us
sun('r', right * 0.9 - dirv * 1.0 + Vector((0, 0, 0.45)), 3.4, 3, (0.74, 0.84, 1.0), False)  # rim: behind, right
sun('r2', -right * 0.7 - dirv * 1.0 + Vector((0, 0, 0.3)), 1.3, 3, (1.0, 0.9, 0.8), False)   # a weaker kicker behind left
sun('t', Vector((0.05, 0.05, 1)), 1.1, 40, (0.95, 0.97, 1.0))                              # soft top light: contact shadow
sun('f', dirv + Vector((0, 0, 0.2)), 0.35, 40, (0.85, 0.9, 1.0), False)                    # a faint fill from the camera
# reflections: a dim studio dome with a brighter horizon band for the metal to pick up
w = sc.world; wn = w.node_tree.nodes; wl = w.node_tree.links
for n in list(wn):
    if n.type not in ('BACKGROUND', 'OUTPUT_WORLD'): wn.remove(n)
bgn = [n for n in wn if n.type == 'BACKGROUND'][0]
tc = wn.new('ShaderNodeTexCoord'); sep = wn.new('ShaderNodeSeparateXYZ'); ramp = wn.new('ShaderNodeValToRGB')
wl.new(tc.outputs['Generated'], sep.inputs[0]); wl.new(sep.outputs['Z'], ramp.inputs['Fac'])
ramp.color_ramp.elements[0].position = 0.45; ramp.color_ramp.elements[0].color = (0.03, 0.03, 0.035, 1)
ramp.color_ramp.elements[1].position = 0.62; ramp.color_ramp.elements[1].color = (0.55, 0.58, 0.62, 1)
e = ramp.color_ramp.elements.new(0.85); e.color = (0.16, 0.17, 0.19, 1)
wl.new(ramp.outputs['Color'], bgn.inputs['Color']); bgn.inputs['Strength'].default_value = 0.42
catcher.hide_render = False; catcher.location = (mid.x, mid.y, lo.z); catcher.is_shadow_catcher = True
sc.render.film_transparent = True; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'   # (the approved materials were tuned in Standard)
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
sc.render.filepath = os.path.join(tmp, 'subject.png'); bpy.ops.render.render(write_still=True)

# ---- 4. The backdrop: the faction's dark studio colours, a haze behind the subject, a floor gradient, fine grain ----------
c0, c1, hz = BACK[faction]
rnd = random.Random(11)
sw, sh = 200, 125
small = Image.new('RGB', (sw, sh)); sp = small.load()
noise = Image.effect_noise((sw // 4, sh // 4), 40).resize((sw, sh), Image.BICUBIC).filter(ImageFilter.GaussianBlur(5)); npx = noise.load()
hy = 0.5   # the haze sits behind the subject, a little above the ground line
for y in range(sh):
    for x in range(sw):
        u, v = x / sw, y / sh
        r = min(1, math.hypot((u - 0.5) / 0.62, (v - 0.52) / 0.72)); t = r * r * (3 - 2 * r)
        col = [c0[i] + (c1[i] - c0[i]) * t for i in range(3)]
        haze = max(0, 1 - math.hypot((u - 0.5) / 0.42, (v - hy) / 0.16)) ** 1.6 * 0.22
        floor = max(0, (v - 0.62) / 0.38) * 0.35                     # the floor darkens toward the bottom
        n = (npx[x, y] - 128) / 128 * 0.05
        col = [(col[i] + (hz[i] - col[i]) * haze) * (1 - floor) * (1 + n) for i in range(3)]
        sp[x, y] = tuple(max(0, min(255, round(v_))) for v_ in col)
bgim = small.resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(4))
sub = Image.open(sc.render.filepath).convert('RGBA')
# finishing on the subject only: local contrast and a light sharpen (no outline, no saturation push)
rgb = sub.convert('RGB').filter(ImageFilter.UnsharpMask(radius=6, percent=22, threshold=0)).filter(ImageFilter.UnsharpMask(radius=1.0, percent=55, threshold=1))
rgb.putalpha(sub.getchannel('A')); sub = rgb
bgim.paste(sub, (0, 0), sub)
grain = Image.effect_noise((W, H), 6).convert('L')
bgim = ImageChops.add(bgim, Image.merge('RGB', [grain] * 3), scale=1.0, offset=-128)
png = os.path.join(outdir, f'{faction}-{utype}.png'); bgim.save(png)
bgim.resize((640, 400), Image.LANCZOS).save(os.path.join(outdir, f'{faction}-{utype}.webp'), quality=88, method=6)
print('studio portrait', png)
