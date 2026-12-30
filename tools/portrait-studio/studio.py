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
if '--draft' in args: W, H, SAMPLES = 800, 500, min(SAMPLES, 16)   # (quick looks while working; masters are never drafts)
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
B_ = dict(az=-45, el=24, fill=(0.86, 0.82), face=0.0, bldg=True)
# trim: frame the body, not thin parts that stand above it (whip antennas, masts): the highest slices of the subject
# narrower than this share of its widest are left out of the fit (they may run out of the top of the picture).
SUBJECTS = {
    # Phase 2.1, kept as they are (owner, Phase 2.2)
    'soviets/htank':   dict(V, rh='htank_hd'),
    'soviets/mammoth': dict(V, rh='mammoth_hd', fill=(0.8, 0.7)),
    'allies/mtank':    dict(V, rh='mtank'),
    'soviets/harv':    dict(V, rh='harv_sov_hd', az=38),
    'allies/apc':      dict(V, rh='apc_hd'),
    # Phase 2.2
    'allies/ranger':   dict(V, rh='ranger_hd', az=34, fill=(0.8, 0.72), trim=0.12),   # larger: the antenna no longer sets the size
    'allies/ltank':    dict(V, rh='ltank_hd', trim=0.12),
    'allies/harv':     dict(V, rh='harv_hd', az=38, trim=0.12),
    'allies/harvbf':   dict(V, model='harvbf_hd', az=38, trim=0.12),   # Phase 2.7 Ore Truck comparison, battlefield design: ARCHIVED (owner chose the HD truck, Phase 2.8; art/portraits/archive/allies-harv-battlefield-design.png)
    'allies/mcv':      dict(V, rh='mcv_hd', az=38, trim=0.12),        # Phase 2.7: Gate 3 comparison proof (owner to decide)
    'soviets/mcv':     dict(V, rh='mcv_sov_hd', az=38, trim=0.12),    # Phase 2.7: Gate 3 comparison proof (owner to decide)
    'soviets/btr':     dict(V, rh='btr_hd', trim=0.12),
    'soviets/ccar':    dict(V, rh='btr_hd', ccar=2, az=36, el=16, fill=(0.86, 0.7), trim=0.12, fitz=12.6),   # design proof, revision 2 (unarmed)
    'soviets/ccar1':   dict(V, rh='btr_hd', ccar=1, az=34),                     # (the Phase 2.1 proof, for comparison)
    'rebels/skirm':    dict(V, model='skirm_hd', az=46, el=20, tface=-2.0, fill=(0.8, 0.7), trim=0.12),   # the portrait model; gun turned across the view
    'soviets/power':   dict(B_, blend=['tools/blender/saved/refinery/power_soviets.blend'], hide=('steam',), detail='power25'),   # (the voxel steam puffs read as white blocks; Phase 2.5: battlefield orientation, models/bldg25a.py)
    'rebels/factory':  dict(B_, blend=['tools/blender/rebels/vehicleworks.blend'], detail='factory25'),   # (Phase 2.5: battlefield orientation, models/bldg25a.py)
    # Phase 2.3: the next batch, the standard vehicle menus (the studio's own portrait models, models/*_hd.py on kit.py)
    'soviets/msam':    dict(V, model='msam_hd', tface=0.0, pitch=0.32),
    'soviets/v2rl':    dict(V, model='v2rl_hd', trim=0.12, az=40, el=18),   # (Phase 2.4: a little higher, the erector and bed show)
    'soviets/hind':    dict(V, model='hind_hd', az=46, el=17, fill=(0.8, 0.56), trim=0.01, fitz=11.4),   # hovering: framed on the body, the rotor runs out
    'soviets/mig':     dict(V, model='mig_hd', az=40, el=20, fill=(0.84, 0.7)),   # Phase 2.6 (agent D): the MiG Fighter in level flight, wings swept, gear up (Phase 2.7 agent E: revision 2, wide blended body)
    'soviets/rbat':    dict(V, model='rbat_hd', trim=0.12, az=40, el=18),   # Phase 2.7 (agent E): the Rocket Battery, six-tube rack raised over the bed
    'allies/tdest':    dict(V, model='tdest_hd', trim=0.12),
    'allies/arty':     dict(V, model='arty_hd', tface=0.0, pitch=0.31, az=54, el=19),   # (Phase 2.4: more from the side, so the open mount and its crew positions show)
    'allies/heli':     dict(V, model='heli_hd', az=48, el=17, fill=(0.8, 0.56), trim=0.01, fitz=9.0),   # (trim on so fitz applies: the body fills the frame)
    'allies/comanche': dict(V, model='comanche_hd', az=48, el=17, fill=(0.8, 0.56), trim=0.01, fitz=8.4),   # Phase 2.6 (agent D): hovering, bays open; framed on the body, the rotor and T-tail checked in frame
    'allies/jet':      dict(V, model='jet_hd', az=40, el=20, fill=(0.84, 0.7)),   # Phase 2.6 (agent D): the Strike Jet in level flight, gear up
    'soviets/fob':     dict(V, model='fob_soviets_hd', fill=(0.84, 0.7), trim=0.01, fitz=14.6),   # Phase 2.4: the heavy Soviet command truck
    'allies/fob':      dict(V, model='fob_allies_hd', fill=(0.84, 0.7), trim=0.01, fitz=13.4),   # Phase 2.4: one model per faction (the Western field command vehicle)
    'rebels/fob':      dict(V, model='fob_rebels_hd', fill=(0.84, 0.66), trim=0.01, fitz=11.6),   # Phase 2.4: the converted civilian truck; framed on the body, the scavenged mast above
    'rebels/scrapjaw': dict(V, model='scrapjaw_hd', trim=0.12, tface=0.0),
    'rebels/sentinel_tracked': dict(V, model='sentinel_hd', trim=0.12, tface=0.0, pitch=0.9),   # archived (owner, Phase 2.5): the old tracked design, kept for possible future use
    'rebels/sentinel': dict(V, model='sentinel_truck_hd', az=44, el=18, tface=0.0, pitch=0.35, fill=(0.84, 0.7), trim=0.01, fitz=11.2),   # approved Phase 2.5: the game's Rebel Sentinel (six-wheeled gun truck)
    'rebels/mortar':   dict(V, model='mortar_hd', az=50, el=24, fill=(0.78, 0.72)),   # higher: the mortar in its sandbag ring shows over the cab
    'rebels/rtruck':   dict(V, model='rtruck_hd', az=48, el=18, tface=0.5, fill=(0.86, 0.62), trim=0.01, fitz=13.4),   # Phase 2.4: larger, framed on the truck's body; the array rises above it
    'rebels/harv':     dict(V, model='rbharv_hd', az=38),
    'rebels/mcv':      dict(V, model='rbmcv_hd', az=50, el=18, fill=(0.84, 0.76), trim=0.12),   # Phase 2.7 (agent J): the game's Rebel MCV (tractor, container low-loader, folded lattice crane)
    'rebels/skirm1':   dict(V, blend=['tools/blender/rebels/skirmisher_hull.blend', ('tools/blender/rebels/skirmisher_gun.blend', (-6, 0, 4), 2.4)], az=48, el=24),   # (the Phase 2.1 voxel-source render)
    # Phase 2.4: Priority 1 structures (models/bldg24.py: mirrored to the battlefield's side, the game's models read-only)
    'allies/refinery': dict(B_, blend=['tools/blender/saved/refinery/refinery_allies.blend'], detail='refinery_allies'),
    'soviets/refinery': dict(B_, blend=['tools/blender/saved/refinery/refinery_soviets.blend'], hide=('chim1_smoke', 'chim2_smoke'), detail='refinery_soviets'),
    'soviets/tesla':   dict(B_, blend=[], detail='tesla', fill=(0.6, 0.86)),
    'soviets/ftur':    dict(B_, blend=[], detail='ftur25', fill=(0.66, 0.86)),   # (Phase 2.5: the quality pass, models/bldg25a.py)
    'allies/aagun':    dict(B_, blend=[], detail='aagun', el=26),
    'rebels/remp':     dict(B_, blend=[], detail='remp', el=28),
    # Phase 2.5 (agent S): the Allied Priority 1 structures, new portrait models on the game's designs (models/bldg25a.py)
    'allies/power':    dict(B_, blend=[], detail='allies_power'),
    'allies/barracks': dict(B_, blend=[], detail='allies_barracks'),
    'allies/factory':  dict(B_, blend=[], detail='allies_factory', el=34),   # (higher: the saw-tooth roof's slopes, which face away, still catch the light)
    'allies/turret':   dict(B_, blend=[], detail='allies_turret', el=26, fill=(0.8, 0.8)),
    'allies/pillbox':  dict(B_, blend=[], detail='allies_pillbox', el=28, fill=(0.8, 0.8)),
    # Phase 2.5 (agent T): structures built from the game's own designs (models/bldg25b.py, mirrored to the battlefield's side), the Tesla Tank
    'soviets/barracks': dict(B_, blend=[], detail='barracks_soviets'),
    'soviets/factory': dict(B_, blend=[], detail='factory_soviets'),
    'soviets/sam':     dict(B_, blend=[], detail='sam', el=28),
    'rebels/barracks': dict(B_, blend=[], detail='barracks_rebels'),
    'rebels/refinery': dict(B_, blend=[], detail='oreyard_rebels'),
    'soviets/ttank':   dict(V, model='ttank_hd', tface=0.0, fill=(0.8, 0.7), trim=0.01, fitz=15.2),   # framed on the hull and dome; the emitter rises into the margin
    # Phase 2.6 (agent C): the Rebels' Priority 2 structures (models/bldg26c.py, mirrored to the battlefield's side) and the Sandstorm Launcher
    'rebels/ops':      dict(B_, blend=[], detail='ops27', el=26),   # (Phase 2.7 revision 2: models/bldg27f.py; Phase 2.6's was 'ops' in bldg26c.py)
    'rebels/depot':    dict(B_, blend=[], detail='depot_rebels'),
    'rebels/tradedepot': dict(B_, blend=[], detail='tradedepot'),
    'rebels/route':    dict(B_, blend=[], detail='route26', el=26),   # (the game's routepost_*.blend appended read-only inside the detail)
    'rebels/sandstorm': dict(V, model='sandstorm_hd', az=40, el=17, tface=0.0, fill=(0.84, 0.74)),   # the erector two-thirds raised, as the game's cameo
    # Phase 2.7 (agent I): the naval units, afloat in the studio's water (models/navkit.py: water, foam, hulls and fittings)
    'allies/cvship':   dict(V, model='cvship_hd', az=53, el=25, fill=(0.76, 0.68)),
    'allies/destroyer': dict(V, model='destroyer_hd', az=50, el=20, fill=(0.74, 0.58), trim=0.01, fitz=15.0),   # framed on the hull and bridge; the mast rises into the margin
    'allies/gunboat':  dict(V, model='gunboat_hd', az=48, el=20, fill=(0.74, 0.58), trim=0.01, fitz=9.0),
    'allies/lst':      dict(V, model='lst_hd', az=46, el=24, fill=(0.74, 0.6), trim=0.01, fitz=12.0),   # (higher: the open well deck reads)
    'soviets/sub':     dict(V, model='sub_hd', az=48, el=18, fill=(0.76, 0.5), trim=0.01, fitz=9.0, xrim=[(0.95, -0.7, 0.3, 3.3, 2, (0.7, 0.83, 1.0))]),   # surfaced, decks awash; the masts rise into the margin
    'soviets/mbship':  dict(V, blend=[], detail='mbship', az=52, el=19, fill=(0.71, 0.59), trim=0.01, fitz=18, denoise=False, bounces=2),
    'soviets/lcu':     dict(V, model='lcu_hd', az=44, el=24, fill=(0.7, 0.56), trim=0.01, fitz=14.0),   # (higher: the well deck reads)
    # Phase 2.6 (agent A): the Allied Priority 2 structures (models/bldg26a.py, on STRUCTURES in src/models.js, mirrored to the battlefield's side)
    'allies/dome':     dict(B_, blend=[], detail='allies_dome', el=26, fill=(0.8, 0.78)),
    'allies/depot':    dict(B_, blend=[], detail='allies_depot', el=28),
    'allies/helipad':  dict(B_, blend=[], detail='allies_helipad', el=32, fill=(0.78, 0.74)),   # (higher: the four pads on the flat apron read)
    'allies/airfield': dict(B_, blend=[], detail='allies_airfield', el=32, fill=(0.78, 0.74)),
    'allies/apower':   dict(B_, blend=[], detail='allies_apower'),
    # Phase 2.6 (agent B): the Soviet Priority 2 structures (models/bldg26b.py, on the game's designs, mirrored to the battlefield's side)
    'soviets/dome':    dict(B_, blend=[], detail='dome26', el=26),
    'soviets/depot':   dict(B_, blend=[], detail='depot26', el=28),
    'soviets/helipad': dict(B_, blend=[], detail='helipad26', el=32, fill=(0.88, 0.84)),   # (higher: the four pads on the flat apron read)
    'soviets/airfield': dict(B_, blend=[], detail='airfield26', el=32, fill=(0.88, 0.84)),
    'soviets/apower':  dict(B_, blend=['tools/blender/saved/refinery/apower_soviets.blend'], hide=('ct1_steam', 'ct2_steam', 'ct1_shell', 'ct2_shell', 'ct1_band', 'ct2_band', 'ct1_foot', 'ct2_foot', 'flag'), detail='apower26'),   # (the game's scene read-only; smooth open cooling towers and cloth flags here)
    # Phase 2.7 (agent H): Soviet Tech Center, Signals Bureau, Submarine Pen (models/bldg27h.py, mirrored to the battlefield's side)
    'soviets/tech':    dict(B_, blend=[], detail='tech27', el=26),
    'soviets/sigbureau': dict(B_, blend=[], detail='sigbureau27', el=26, fill=(0.88, 0.86)),   # (the mast sets the height: a little fuller)
    'soviets/subpen':  dict(B_, blend=[], detail='subpen27', el=28),   # (at a quay edge, a little calm dark water)
    # Phase 2.7 (agent G): Allied Tech Center, Supply Drop Pad, Naval Yard (models/bldg27g.py, mirrored to the battlefield's side)
    'allies/tech':     dict(B_, blend=[], detail='allies_tech', el=26),
    'allies/supplypad': dict(B_, blend=[], detail='allies_supplypad', el=32, fill=(0.82, 0.78)),   # (higher: the painted square on the flat apron reads)
    'allies/navyard':  dict(B_, blend=[], detail='allies_navyard', el=30),   # (in a small patch of calm dark water, its edge fading out)
}
C = SUBJECTS[subject]; faction, utype = subject.split('/')
if 'model' in C: C['rh'] = C['model']
os.makedirs(outdir, exist_ok=True); tmp = os.path.join(outdir, '_studio_tmp_' + utype); os.makedirs(tmp, exist_ok=True)

import bpy
from mathutils import Vector, Matrix
from bpy_extras.object_utils import world_to_camera_view
from PIL import Image, ImageFilter, ImageEnhance, ImageChops

# ---- 1. The subject ----------------------------------------------------------------------------------------------------
MODELS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'models')
if 'rh' in C:
    # an approved HD vehicle script from the RA2 branch, or one of the studio's own portrait models (models/), both on the
    # shared module rh_vehicle.py, run in a mode that builds the model and renders nothing
    model = os.path.join(MODELS, C['model'] + '.py') if 'model' in C else os.path.join(SRC, C['rh'] + '.py')
    os.environ['RH_SRC'] = SRC
    os.environ['RH_FACTION'] = faction   # (the studio's shared models, e.g. the Mobile Outpost, take the faction's finish)
    sys.argv = [model, tmp, 'studio-build-only']; sys.path.insert(0, SRC); sys.path.insert(0, MODELS)
    runpy.run_path(model, run_name='__main__')
    import rh_vehicle as RH
    RH.pose(C['face'], C['face'] + C['tface'] if 'tface' in C else None, pitch=C.get('pitch', 0.0))   # (pitch: the gun raised, radians)
    subject_objs = [o for objs in RH.PARTS.values() for o in objs]
    for o in subject_objs: o.hide_render = False; o.visible_camera = True
    if C.get('ccar'):   # the Command Carrier design proof: the btr unarmed, a command superstructure (models/ccar.py)
        import ccar
        subject_objs = list(RH.PARTS['hull']) + ccar.build(RH, C['ccar'])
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
    sys.path.insert(0, MODELS); import buildings
    def bldg_mat(src, name):   # structures: the weathered finish (models/buildings.py), team colours remapped
        c = tuple(src.diffuse_color[:3]); h = '#%02x%02x%02x' % tuple(round(v * 255) for v in c)
        is_team = h in team; c = hexrgb(team[h]) if is_team else tuple(v ** 2.2 for v in c)
        n = name.split('.')[0].lower(); kind = buildings.kind_of(n)
        if is_team and kind in ('wall', 'metal'): kind = 'paint'
        rib = 'X' if (n == 'roof' and faction == 'soviets') or (faction == 'rebels' and n in ('hall', 'gable')) else None
        age = dict(k_age=1.9, soot=(26.0, 39.5)) if n == 'shell' else {}
        return buildings.make_mat(c, name, kind, is_team=is_team, corrugate=rib, **age)
    for item in C['blend']:
        path, at, turn = (tuple(item) + (0.0,))[:3] if isinstance(item, tuple) else (item, (0, 0, 0), 0.0)
        with bpy.data.libraries.load(os.path.join(REPO, path), link=False) as (src, dst): dst.objects = src.objects
        piv = bpy.data.objects.new('piv', None); sc.collection.objects.link(piv); piv.parent = root; piv.location = at; piv.rotation_euler = (0, 0, turn)
        for o in dst.objects:
            if o is None or o.type != 'MESH' or o.name.split('.')[0] in C.get('hide', ()): continue
            sc.collection.objects.link(o); o.parent = piv
            o.data.materials[0] = (bldg_mat if C.get('bldg') else studio_mat)(o.data.materials[0], o.name) if o.data.materials else None
            b = o.modifiers.new('bevel', 'BEVEL'); b.width = 0.12; b.segments = 2; b.limit_method = 'ANGLE'; b.use_clamp_overlap = True
            subject_objs.append(o)
    if C.get('detail'):
        bpy.context.view_layer.update(); subject_objs += buildings.DETAIL[C['detail']](root, subject_objs)
    bpy.ops.mesh.primitive_plane_add(size=2000); catcher = bpy.context.active_object; catcher.is_shadow_catcher = True
sc = bpy.context.scene
bpy.context.view_layer.update()

# ---- 2. Camera: frame the subject's body (a few thin parts such as aerials are left out of the fit) -----------------------
pts = []
for o in subject_objs:
    if o.type != 'MESH' or o.hide_render: continue
    dg = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = dg.to_mesh()
    mw = o.matrix_world; pts += [mw @ v.co for v in me.vertices]; dg.to_mesh_clear()
if C.get('trim'):   # leave thin parts standing above the body (antennas, masts) out of the fit
    zs = sorted(p.z for p in pts); z0, z1 = zs[0], zs[-1]; nb = 60; span = [None] * nb
    for p in pts:
        i = min(nb - 1, int((p.z - z0) / (z1 - z0 + 1e-9) * nb)); b = span[i]
        span[i] = (min(b[0], p.x), max(b[1], p.x), min(b[2], p.y), max(b[3], p.y)) if b else (p.x, p.x, p.y, p.y)
    wid = [max(b[1] - b[0], b[3] - b[2]) if b else 0 for b in span]; top = nb
    while top > 1 and wid[top - 1] < C['trim'] * max(wid): top -= 1
    zcut = z0 + (z1 - z0) * top / nb
    if C.get('fitz'): zcut = min(zcut, C['fitz'])   # (or a set height: the body, with a dish or mast above it free to rise into the margin)
    fitpts = [p for p in pts if p.z <= zcut]
    print('trim: fit up to z', round(zcut, 2), 'of', round(z1, 2))
else: fitpts = pts
lo = Vector((min(p.x for p in fitpts), min(p.y for p in fitpts), min(p.z for p in fitpts)))
hi = Vector((max(p.x for p in fitpts), max(p.y for p in fitpts), max(p.z for p in fitpts)))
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
    vs = [world_to_camera_view(sc, cam, p) for p in fitpts]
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
for i, (vr, vd, vu, e, ang, col) in enumerate(C.get('xrim', ())):   # (opt-in per subject, Phase 2.8: an extra edge light on the subject alone)
    sun('xr%d' % i, right * vr + dirv * vd + Vector((0, 0, vu)), e, ang, col, False)
    rc = bpy.data.collections.new('xr_recv%d' % i); [rc.objects.link(o) for o in subject_objs if o.type == 'MESH']
    bpy.data.objects['xr%d' % i].light_linking.receiver_collection = rc   # (light linking: the water and floor get none of it)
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
sc.render.film_transparent = True; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = C.get('denoise', True)
if 'bounces' in C: sc.cycles.max_bounces = C['bounces']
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
