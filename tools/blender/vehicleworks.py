"""Rebel Vehicle Works (their War Factory): a workshop hall of corrugated steel on a concrete slab, modelled in Blender and voxelized.
python3 -I tools/blender/vehicleworks.py <out_dir>  ->  vehicleworks.js (spliced into models.js: BLENDER:vworks), vehicleworks.blend.
Footprint 3 x 2 cells = 72 x 48 voxels, origin the top-left corner, x east, y south, z up; the model box is -2..74 x -2..50 x 30
(as the War Factory's). The big door keeps the War Factory's opening (x 20-52, front face y 44-46, z 1-16) so art.js rolls the same
door (models.js factoryDoor) and units come out where they always have.
Look (Rebels art, 2026-12-04): a workshop that adapts civilian trucks: a pitched hall of faded olive corrugated sheet with the team
colour across the south roof slope (the broad panel the camera sees), a welded steel door frame, an open canvas lean-to on the east
with a workbench and drums, tyres stacked on the west, a short exhaust flue."""
import math, os, sys, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from voxlib import Scene, greedy_boxes, emit

CONC, CONC_D, CONC_L = '#8d877a', '#6f6a5f', '#a39d8e'
SHEET, SHEET_D, SHEET_F = '#6b6a45', '#55543a', '#7b7954'     # faded olive corrugated sheet
ROOF, ROOF_D = '#5d5f58', '#4b4d47'                            # galvanized roof, dulled
STEEL, CHAR = '#43443f', '#2a2a27'
CANVAS, CANVAS_D = '#b4a47c', '#978763'
DRUM, RUST, TYRE = '#4f5a4b', '#7a4a2c', '#2c2a25'
out = sys.argv[1]
os.makedirs(out, exist_ok=True)

def B(sc, x0, y0, z0, x1, y1, z1, col, mat='metal', name=None):
    return sc.cube(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0, y1 - y0, z1 - z0), col, mat, name=name)

s = Scene()
B(s, 0, 0, 0, 72, 48, 1, CONC_D, 'rough', name='slab')
# The hall: walls to z 17, the front wall's face on y 46 (where the door sits)
B(s, 4, 6, 1, 60, 46, 17, SHEET, name='hall')
for x0 in range(6, 60, 8):                                     # wall stiffeners (vertical channels) on the long sides
    B(s, x0, 5, 2, x0 + 1, 6, 17, SHEET_D, name='stiffener')
# Pitched roof, ridge along x at y 26: strips 2 voxels deep, z 17 at the eaves to z 23 at the ridge. Team colour on the south
# slope's middle (the camera sees the south slope), galvanized steel elsewhere.
for y0 in range(4, 48, 2):
    yc = y0 + 1
    z = round(17 + 6 * (1 - abs(yc - 26) / 21))
    B(s, 3, y0, z, 61, y0 + 2, z + 1, ROOF, name='roof')
    if yc > 27 and yc < 44:
        B(s, 14, y0, z + 0.01, 50, y0 + 2, z + 1, 'main', 'matte', name='team_roof')
B(s, 3, 25, 23, 61, 27, 24, CHAR, name='ridge_cap')
# Gable ends under the roof
for x0, x1 in ((4, 5), (59, 60)):
    for y0 in range(6, 46, 2):
        yc = y0 + 1
        z = round(17 + 6 * (1 - abs(yc - 26) / 21))
        if z > 17: B(s, x0, y0, 17, x1, y0 + 2, z, SHEET, name='gable')
# The door: the opening cut (the door itself is a separate sprite), a welded frame round it and a header beam
B(s, 18, 44, 1, 20, 47, 18, STEEL, name='jamb')
B(s, 52, 44, 1, 54, 47, 18, STEEL, name='jamb')
B(s, 18, 44, 16, 54, 47, 18, STEEL, name='header')
B(s, 24, 46, 18, 48, 47, 20, 'main', 'matte', name='sign')     # a painted plate over the door
# East lean-to: posts and a canvas roof sloping out, with a workbench and drums under it
for x, y in ((70, 10), (70, 26), (70, 42)):
    B(s, x, y, 1, x + 1, y + 1, 12, CHAR, name='post')
for x0 in range(60, 72, 2):
    z = round(15 - (x0 - 60) * 3 / 12)
    B(s, x0, 8, z, x0 + 2, 44, z + 1, CANVAS, 'rough', name='canvas')
    if x0 >= 64: B(s, x0, 22, z + 0.01, x0 + 2, 30, z + 1, 'main', 'matte', name='canvas_stripe')
B(s, 62, 14, 1, 68, 18, 5, STEEL, name='bench')
B(s, 63, 15, 5, 66, 17, 6, CHAR, name='vice')
for y in (32, 36):
    s.tube((65, y, 1), (65, y, 7), 1.9, DRUM, 'metal', name='drum')
s.tube((68.5, 34, 1), (68.5, 34, 7), 1.9, RUST, 'metal', name='drum')
# West: tyres stacked against the wall, and the exhaust flue on the roof
for i, (y, n) in enumerate(((12, 3), (20, 2), (30, 4))):
    for k in range(n):
        s.tube((2, y, 1 + k * 2), (2, y, 3 + k * 2), 1.9, TYRE, 'rough', name='tyre')
s.tube((46, 14, 20), (46, 14, 29), 1.4, CHAR, 'metal', name='flue')
B(s, 44, 12, 29, 48, 16, 30, STEEL, name='flue_cap')
grid = s.voxelize(-2, -2, 74, 50, 30)
# The door opening: nothing in x 20-52, y 44-46, z 1-16 (factoryDoor fills it)
grid = {k: v for k, v in grid.items() if not (20 <= k[0] < 52 and 44 <= k[1] < 46 and 1 <= k[2] < 16)}
s.save_blend(os.path.join(out, 'vehicleworks.blend'))

def paint(grid, seed):
    """Weathering in patches (6 x 6 x 4 voxels) so the merged boxes stay few; corrugation as alternate columns on the walls."""
    def n(x, y, z): return random.Random(hash((seed, x // 6, y // 6, z // 4)) & 0xffffffff).random()
    out = {}
    for (x, y, z), (col, mat) in grid.items():
        v = n(x, y, z)
        if col == SHEET:
            col = SHEET_F if v < 0.22 else SHEET_D if v > 0.9 else col
            if y == 45 and x % 4 == 0 and z > 2: col = SHEET_D                    # corrugation on the face the camera sees
            if z <= 2 and v < 0.6: col = '#6f6450'                              # dust up the foot
        elif col == ROOF:
            col = ROOF_D if v < 0.3 else RUST if v > 0.95 else col
        elif col == 'main':
            col = 'light' if v < 0.2 else col
        elif col == CONC_D:
            col = CONC if v < 0.3 else col
        elif col == CANVAS:
            col = CANVAS_D if v < 0.25 else col
        out[(x, y, z)] = (col, mat)
    return out

bb = greedy_boxes(paint(grid, 21))
js = "function vworksModel(pal) {\n  const m = new VModel(-2, -2, 74, 50, 30);\n" + '\n'.join('  ' + l for l in emit(bb).split('\n')) + "\n  return m;\n}\n"
open(os.path.join(out, 'vehicleworks.js'), 'w').write("// Generated by tools/blender/vehicleworks.py (Blender model, voxelized)\n" + js)
print('boxes', len(bb))
