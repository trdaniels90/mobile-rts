"""Inspection renders of any vehicle model script, without changing the script (the approved vehicles' sources stay as they
are): the script is run with no render mode (it builds its model and rig only), then the views asked for are rendered
with the standard's camera, light and finishing (tools/blender/rh_vehicle.py).

  /tmp/bvenv/bin/python -I tools/blender/preview/parts_render.py <vehicle script> <out> [--hi] [--canvas N] VIEW [VIEW ...]
    VIEW = name:facing:parts:camera[:clay][:shadow]
      facing  game direction index of 8 (0 east = "facing down-right", 1 down, 3 left (profile), 5 up-left (rear 3/4))
      parts   'all', or '+'-joined layer names: hull, turret, barrel (and barrel2 ... on a twin-gun vehicle), 'guns' = every gun
      camera  game (the game camera, 30 degrees since V12 Phase 1C), or front, rear, side, top (true elevations: the camera and its whole light rig
              turned together, as ltank_hd.py elev; not game views; facing is then ignored)
      clay    untextured: every material replaced by one plain grey
      shadow  also the view's shadow layer (<name>_shadow.png; game camera only)
  e.g.  parts_render.py tools/blender/htank_hd.py out --hi chassis_e:0:hull:game chassis_front:0:hull:front chassis_top:0:hull:top
Parts left out are hidden completely (no shadow, no occlusion): a chassis-only view shows the hull as if the turret were off.
"""
import math, os, runpy, sys

a = sys.argv[1:]
script, out = a[0], a[1]
hi = '--hi' in a
if '--canvas' in a: os.environ['MT_CANVAS'] = a[a.index('--canvas') + 1]
views = [v for i, v in enumerate(a[2:], 2) if ':' in v and a[i - 1] != '--canvas']
os.makedirs(out, exist_ok=True)
sys.argv = [script, out, 'none'] + (['--hi'] if hi else [])
sys.path.insert(0, os.path.dirname(os.path.abspath(script)))
runpy.run_path(script, run_name='__main__')
import rh_vehicle as RH
import bpy
from mathutils import Vector, Quaternion

piv = bpy.data.objects.new('inspectpivot', None); RH.sc.collection.objects.link(piv); piv.rotation_mode = 'QUATERNION'
for o in [RH.cam] + RH.LIGHTS: o.parent = piv
RIGHT = Vector((1, 1, 0)).normalized(); E0 = RH.ELEV   # (the template camera's elevation: 30 degrees since V12 Phase 1C)
def tilt(elev):   # turn the camera and its light rig about the camera's right axis so the camera looks down at `elev`
    if elev is None: piv.rotation_quaternion = Quaternion(); return
    for sgn in (1, -1):
        q = Quaternion(RIGHT, sgn * (elev - E0)); look = q @ RH.cam.location.normalized()
        if abs(look.z - math.sin(elev)) < 1e-3: piv.rotation_quaternion = q; return
CAMS = {'game': (None, None), 'side': (0.0, 3 * math.pi / 4), 'front': (0.0, math.pi / 4), 'rear': (0.0, 5 * math.pi / 4), 'top': (math.radians(89.9), -math.pi / 4)}
clay = RH.pbr('clay', (0.42, 0.42, 0.43), 0.0, 0.55, ao=RH.ST['ao'])
for v in views:
    f = v.split(':'); name, k, parts, camera = f[0], int(f[1]), f[2], f[3]; flags = f[4:]
    layers = tuple(RH.PARTS) if parts == 'all' else tuple(sum(([g for g in RH.PARTS if g.startswith('barrel')] if p == 'guns' else [p] for p in parts.split('+')), []))
    elev, face = CAMS[camera]
    tilt(elev); RH.pose(face if face is not None else k * math.pi / 4); bpy.context.view_layer.update()
    restore = RH._swap_mats(lambda m: clay) if 'clay' in flags else None
    RH.render(os.path.join(out, name + '.png'), RH.S, RH.S, layers=layers)
    if 'shadow' in flags and camera == 'game': RH.render(os.path.join(out, name + '_shadow.png'), RH.S, RH.S, layers=layers, shadow=True)
    if restore: restore()
    print('rendered', name)
