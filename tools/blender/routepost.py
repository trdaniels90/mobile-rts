"""Rebel Route Post: the mouth of a hidden route, modelled in Blender and voxelized for the game.
python3 -I tools/blender/routepost.py <out_dir>  ->  routepost.js (spliced into models.js: BLENDER:route), routepost_base.blend,
routepost_canopy<k>.blend (the editable sources).
Footprint 2 x 2 cells = 48 x 48 voxels, origin the top-left corner (structure models' layout), x east, y south, z up.
Base: a low rough-concrete entrance, a stepped opening running down to the south into a dark shaft, muted sandbags either side,
charcoal posts. Canopy (drawn on its own over the base, art.js drawRouteCanopy): an angular canvas sun cover in two pitched
panels, khaki with the team colour on the broad middle panel the camera sees; frames 0 (still) to 3 (the front lifted
furthest), used by the idle sway and by the cue for a squad about to arrive (world.js routeIn)."""
import math, os, sys, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from voxlib import Scene, greedy_boxes, emit

CONC, CONC_D, CONC_L = '#8d877a', '#6f6a5f', '#a39d8e'      # rough concrete
BAG, BAG_D = '#8e8466', '#6e654c'                          # muted sandbags
SHAFT, SHAFT_D = '#1d1a16', '#100e0c'                      # the dark interior
POST, CHAR = '#3a3833', '#2a2927'
CANVAS, CANVAS_D, ROPE = '#b4a47c', '#978763', '#5a4c34'
DIRT, DIRT_D = '#7c6c50', '#66583f'
out = sys.argv[1]
os.makedirs(out, exist_ok=True)

def B(sc, x0, y0, z0, x1, y1, z1, col, mat='rough', name=None):
    return sc.cube(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0, y1 - y0, z1 - z0), col, mat, name=name)

# ------------------------------------------------------------------ base
s = Scene()
B(s, 2, 2, 0, 46, 46, 1, DIRT, name='ground')                  # trodden earth under it
B(s, 8, 4, 0, 40, 34, 3, CONC_D, name='plinth')                # the low entrance block
for x0, x1 in ((8, 14), (34, 40)):                             # side walls of the cutting, stepping down to the front
    B(s, x0, 4, 3, x1, 26, 8, CONC, name='wall')
    B(s, x0, 26, 3, x1, 34, 6, CONC, name='wall_low')
B(s, 8, 4, 3, 40, 10, 9, CONC, name='back_wall')
B(s, 8, 4, 9, 40, 10, 10, CONC_L, name='back_coping')
B(s, 14, 10, 0, 34, 22, 3, SHAFT, name='shaft')                # the dark way down
B(s, 16, 10, 0, 32, 18, 3, SHAFT_D, name='shaft_deep')
for i, (y0, z) in enumerate(((22, 0.5), (26, 1.5), (30, 2.5))):   # the steps, rising to the front edge
    B(s, 14, y0, 0, 34, y0 + 4, z + 0.5, CONC_L if i % 2 else CONC, name='step')
B(s, 14, 34, 0, 34, 38, 1, CONC_D, name='apron')
for x0, x1 in ((2, 8), (40, 46)):                              # sandbags banked either side of the front
    for k, (y0, h) in enumerate(((26, 5), (32, 4), (38, 3))):
        B(s, x0, y0, 0, x1, y0 + 6, h, BAG if k % 2 == 0 else BAG_D, name='sandbags')
for x, y in ((9, 5), (38, 5), (9, 30), (38, 30)):              # the canopy's posts
    B(s, x, y, 3, x + 1, y + 1, 15, POST, 'metal', name='post')
grid = s.voxelize(0, 0, 48, 48, 16)
s.save_blend(os.path.join(out, 'routepost_base.blend'))

# ------------------------------------------------------------------ canopy frames: two pitched canvas panels, the front one lifting
def canopy(k):
    """Strips 2 voxels deep, each at its height on the slope: the back panel from z 15 at the back posts down to the ridge
    (z 14, y 19), the front panel from the ridge down to its front edge, which lifts with k."""
    c = Scene()
    zf = 11 + (0, 2, 4, 5.5)[k]   # (review 2026-12-04: a bigger lift, so the cue shows at gameplay zoom)
    def strip(y0, z):
        B(c, 7, y0, z, 41, y0 + 2, z + 1, CANVAS, name='canvas')
        B(c, 17, y0, z + 0.01, 31, y0 + 2, z + 1, 'main', 'matte', name='team_panel')
    for y0 in range(3, 19, 2):
        strip(y0, round(15 - (y0 - 3) / 16 * 1))
    for y0 in range(19, 33, 2):
        strip(y0, round(14 - (y0 - 19) / 14 * (14 - zf)))
    B(c, 7, 33, round(zf) - 1, 41, 34, round(zf) + 1, CANVAS_D, name='hem')   # the front hem hangs a little
    B(c, 7, 18, 14, 41, 20, 16, ROPE, name='ridge_rope')
    return c

frames = []
for k in range(4):
    c = canopy(k)
    frames.append(c.voxelize(0, 0, 48, 48, 17))
    c.save_blend(os.path.join(out, 'routepost_canopy%d.blend' % k))

# ------------------------------------------------------------------ paint: weathered concrete, bag seams, faded canvas (seeded)
def paint(grid, seed):
    """Weathering in patches (4 x 4 x 3 voxels), not per voxel, so the merged boxes stay few."""
    def n(x, y, z, sx=4, sy=4, sz=3):
        return random.Random(hash((seed, x // sx, y // sy, z // sz)) & 0xffffffff).random()
    out = {}
    for (x, y, z), (col, mat) in grid.items():
        v = n(x, y, z)
        if col in (CONC, CONC_L, CONC_D):
            col = CONC_D if v < 0.18 else CONC_L if v > 0.88 else col
            if z <= 1 and v < 0.5: col = DIRT                      # dust banked against the foot
        elif col in (BAG, BAG_D):
            col = BAG_D if z % 2 == 0 else BAG                     # courses of bags
        elif col == CANVAS:
            col = CANVAS_D if x % 8 == 0 or v < 0.15 else col      # seams and stains
        elif col == 'main':
            col = 'light' if v < 0.2 else col                      # sun-faded patches
        elif col == DIRT:
            col = DIRT_D if v < 0.35 else col
        out[(x, y, z)] = (col, mat)
    return out

bb = greedy_boxes(paint(grid, 5))
js = "function routeBaseModel(pal) {\n  const m = new VModel(0, 0, 48, 48, 17);\n" + '\n'.join('  ' + l for l in emit(bb).split('\n')) + "\n  return m;\n}\n"
js += "function routeCanopyModel(pal, k) {\n  const m = new VModel(0, 0, 48, 48, 17);\n"
for k, f in enumerate(frames):
    cb = greedy_boxes(paint(f, 9))
    js += "  if (k === %d) {\n" % k + '\n'.join('    ' + l for l in emit(cb).split('\n')) + "\n  }\n"
    print('canopy', k, 'boxes', len(cb))
js += "  return m;\n}\n"
open(os.path.join(out, 'routepost.js'), 'w').write("// Generated by tools/blender/routepost.py (Blender model, voxelized)\n" + js)
print('base boxes', len(bb))
