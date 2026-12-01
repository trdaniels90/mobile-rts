"""Layer renders for gate3_sheet.py --layers made the way production makes them (rh_vehicle.py production): each layer seen
alone while every other part stays in the scene unseen, casting its shadows and occluding (the gun's shadow on the roof is
in the hull frame, the mount's on the gun, and so on), plus the whole vehicle. Unlike parts_render.py (parts left out are
removed completely), stacking these in art.js's order should give back the whole render except where a part is hidden
behind another part that art.js draws in front of it. All four pictures share one framing (centred on the unit), so they
stack pixel for pixel. Runs any vehicle script unchanged.

  /tmp/bvenv/bin/python -I tools/blender/preview/prod_layers_render.py <vehicle script> <out> [--hi] [--dirs 0,1,...]
    writes h<k>.png (hull), t<k>.png (turret), g<k>.png (every gun layer together), a<k>.png (whole) for the 8 directions
"""
import math, os, runpy, sys

a = sys.argv[1:]
script, out = a[0], a[1]
hi = '--hi' in a
dirs = [int(v) for v in a[a.index('--dirs') + 1].split(',')] if '--dirs' in a else list(range(8))
os.makedirs(out, exist_ok=True)
sys.argv = [script, out, 'none'] + (['--hi'] if hi else [])
sys.path.insert(0, os.path.dirname(os.path.abspath(script)))
runpy.run_path(script, run_name='__main__')
import rh_vehicle as RH
import bpy

RH.catcher.hide_render = True; RH.SHADOW_SUN.hide_render = True; RH.CONTACT_SUN.hide_render = True
for L in RH.LIGHTS: L.hide_render = False
RH.bg.inputs['Strength'].default_value = RH.WORLD
guns = RH.GUNS(); allp = tuple(RH.PARTS)
others = lambda *seen: tuple(k for k in RH.PARTS if k not in seen)
for k in dirs:
    RH.pose(k * math.pi / 4); bpy.context.view_layer.update(); RH._camat((0, 0, 0))
    f = lambda c: os.path.join(out, '%s%d.png' % (c, k))
    RH._vis(('hull',), others('hull')); RH._shot(f('h'))
    RH._vis(('turret',), others('turret')); RH._shot(f('t'))
    RH._vis(tuple(guns), others(*guns)); RH._shot(f('g'))
    RH._vis(allp, ()); RH._shot(f('a'))
    print('direction', k, 'done', flush=True)
