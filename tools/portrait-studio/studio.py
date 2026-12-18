"""HUD portrait studio (PC HUD round 4, Phase 2 proposal): one approved vehicle model, a second render configuration.

The approved HD vehicle models live on the RA2 branch (tools/blender/<unit>_hd.py with the shared rh_vehicle.py). This
script never changes them and never merges that branch: studio.sh copies them read-only out of git into a scratch folder,
and this script runs one of them in a mode that builds the model and renders nothing (the game's sprite configuration),
then replaces only the camera, lights and background with a studio set:

  three-quarter front view from the left, about 25 degrees above, a long perspective lens; a warm key light from the upper
  left, a cool rim light from the right, a soft fill; a soft ground shadow; the faction's dark studio backdrop with a
  vignette (portraits/README.md). Output: a 1600 x 1000 PNG master (opaque, sRGB), the subject inside the centred
  1150 x 760 safe box. tools/portraits.js then makes the 640 x 400 WebP the game uses.

  <blender python> -I studio.py <model.py> <out.png> <faction> [--face <radians>] [--samples N]
"""
import math, os, sys, runpy
args = sys.argv[1:]
model, out, faction = args[0], os.path.abspath(args[1]), args[2]
opt = lambda k, d: type(d)(args[args.index(k) + 1]) if k in args else d
FACE, SAMPLES = opt('--face', 0.0), opt('--samples', 64)
W, H, SAFE = 1600, 1000, (1150, 760)
BACK = {'soviets': ((0x2a, 0x25, 0x22), (0x0d, 0x0b, 0x0a)), 'allies': ((0x1e, 0x28, 0x36), (0x0a, 0x0e, 0x14)),
        'rebels': ((0x3a, 0x35, 0x26), (0x12, 0x11, 0x0c))}[faction]

# 1. The approved model, built by its own script in a mode that renders nothing (rh_vehicle.run ignores unknown modes).
tmp = os.path.join(os.path.dirname(out), '_studio_tmp'); os.makedirs(tmp, exist_ok=True)
sys.argv = [model, tmp, 'studio-build-only']
sys.path.insert(0, os.path.dirname(os.path.abspath(model)))
runpy.run_path(model, run_name='__main__')
import bpy, rh_vehicle as RH
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
from PIL import Image, ImageDraw, ImageFilter
sc = bpy.context.scene
RH.pose(FACE); bpy.context.view_layer.update()

# 2. The studio set: the sprite rig's lights, shadow suns and orthographic camera are switched off, not edited.
for o in list(sc.objects):
    if o.type in ('LIGHT', 'CAMERA'): o.hide_render = True
for k, objs in RH.PARTS.items():
    for o in objs: o.hide_render = False; o.visible_camera = True
pts = [o.matrix_world @ Vector(c) for objs in RH.PARTS.values() for o in objs if o.type == 'MESH' for c in o.bound_box]
lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
mid = (lo + hi) / 2
cam_d = bpy.data.cameras.new('studio'); cam_d.lens = 85; cam_d.sensor_width = 36; cam_d.clip_start = 0.5; cam_d.clip_end = 5000
cam = bpy.data.objects.new('studio', cam_d); sc.collection.objects.link(cam); sc.camera = cam
az, el = math.radians(38), math.radians(24)          # 38 degrees round from the nose toward the vehicle's left side
dirv = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
sc.render.resolution_x, sc.render.resolution_y = W, H
def place(dist):
    cam.location = mid + dirv * dist
    cam.rotation_mode = 'QUATERNION'; cam.rotation_quaternion = (-dirv).to_track_quat('-Z', 'Y'); bpy.context.view_layer.update()
    vs = [world_to_camera_view(sc, cam, p) for p in pts]
    return max(v.x for v in vs) - min(v.x for v in vs), max(v.y for v in vs) - min(v.y for v in vs), vs
d = (hi - lo).length * 3
for _ in range(30):   # fit the subject to the safe box
    fx, fy, vs = place(d); k = max(fx / (SAFE[0] / W), fy / (SAFE[1] / H)); d *= k ** 0.9
    if abs(k - 1) < 0.01: break
fx, fy, vs = place(d)
cx = (max(v.x for v in vs) + min(v.x for v in vs)) / 2 - 0.5; cy = (max(v.y for v in vs) + min(v.y for v in vs)) / 2 - 0.5
cam_d.shift_x, cam_d.shift_y = cx, cy * H / W   # centre it exactly

def sun(name, v, e, ang):
    L = bpy.data.lights.new(name, 'SUN'); L.energy = e; L.angle = math.radians(ang)
    o = bpy.data.objects.new(name, L); sc.collection.objects.link(o)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector(v).normalized().to_track_quat('Z', 'Y'); return L
right = dirv.cross(Vector((0, 0, 1))).normalized() * -1   # the camera's right on the ground
key = sun('s_key', -right * 0.8 + dirv * 0.5 + Vector((0, 0, 1.1)), 3.2, 3); key.color = (1.0, 0.95, 0.88)
rim = sun('s_rim', right * 1.0 - dirv * 0.9 + Vector((0, 0, 0.5)), 2.4, 6); rim.color = (0.78, 0.86, 1.0)
fil = sun('s_fill', dirv + Vector((0, 0, 0.3)), 0.55, 30); fil.color = (0.9, 0.92, 1.0); fil.use_shadow = False
catcher = RH.catcher; catcher.hide_render = False; catcher.location = (mid.x, mid.y, lo.z)
sc.render.film_transparent = True
sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True
RH.bg.inputs['Strength'].default_value = 0.35
sc.render.filepath = os.path.join(tmp, 'subject.png'); bpy.ops.render.render(write_still=True)

# 3. The backdrop (painted, not rendered: exactly the faction's colours) and the subject over it.
bgim = Image.new('RGB', (W, H)); px = bgim.load()
c0, c1 = BACK
small = Image.new('RGB', (160, 100)); sp = small.load()
for y in range(100):
    for x in range(160):
        r = min(1, math.hypot((x - 80) / 95, (y - 58) / 62))
        t = r * r * (3 - 2 * r)
        sp[x, y] = tuple(round(c0[i] + (c1[i] - c0[i]) * t) for i in range(3))
bgim = small.resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(6))
sub = Image.open(sc.render.filepath).convert('RGBA')
bgim.paste(sub, (0, 0), sub)
bgim.save(out)
print('studio portrait', out)
