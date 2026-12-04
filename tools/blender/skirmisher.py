"""Rebel Skirmisher: a short-wheelbase pickup adapted in a local workshop, modelled in Blender and voxelized for the game.
python3 -I tools/blender/skirmisher.py <out_dir>  ->  skirmisher.js (spliced into models.js: BLENDER:skirm), skirmisher.preview.js,
skirmisher_hull.blend, skirmisher_gun.blend (the editable sources; open them in Blender).
Hull box: x -8..8, y -6..6, z 0..10, front +x. Gun box: x -3..7, y -3..3, z 0..6, pivot on the bed floor 6 behind the middle
(models.js TURRET_Z.pickup, TURRET_OFF.pickup).
Look (Rebels art direction, 2026-12-04): squared cab, open dark-steel bed with a khaki canvas roll behind the cab, an empty stretch of
bed, then a low pedestal gun at the tail, so the open bed reads at gameplay zoom and it is not mistaken for the Ranger's closed
Humvee. Faded olive body, charcoal open bed and tailgate; the team colour concentrated on the cab (roof and doors) and the gun shield
(art review 2026-12-04).
The 'texture' is per voxel: after voxelizing, paint() fades the olive and team panels and dusts the tyres and lower body (seeded,
so the model is the same each run)."""
import math, os, sys, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from voxlib import Scene, greedy_boxes, emit

OLIVE, OLIVE_D, OLIVE_F = '#6b6a45', '#55543a', '#7b7954'       # faded olive paint: body, shade, sun-bleached
STEEL, STEEL_D, CHAR = '#43443f', '#33342f', '#2a2a27'          # the bed, its ribs, charcoal trim
CANVAS, CANVAS_D, STRAP = '#b2a27a', '#958562', '#4a3f2c'
TYRE, DUST, HUB = '#2c2a25', '#6f6450', '#56544b'
GLASS, LAMP = '#1b232a', '#e8dca0'
GUN, GUN_L = '#2f302b', '#5a5b54'
out = sys.argv[1]
os.makedirs(out, exist_ok=True)

# Parts are laid on whole-voxel edges (B: x0, y0, z0, x1, y1, z1), so thin panels land on a row instead of between two.
def B(sc, x0, y0, z0, x1, y1, z1, col, mat='metal', name=None):
    return sc.cube(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0, y1 - y0, z1 - z0), col, mat, name=name)

# ------------------------------------------------------------------ hull
h = Scene()
for x in (-4.5, 4.5):                                    # short wheelbase; tyres two voxels wide under squared arches
    for s in (-1, 1):
        h.tube((x, s * 4.0, 2.0), (x, s * 6.0, 2.0), 2.1, TYRE, 'rough', name='tyre')
        h.tube((x, s * 5.6, 2.0), (x, s * 6.0, 2.0), 0.9, HUB, 'metal', name='hub')
B(h, -8, -4, 2, 8, 4, 3, CHAR, name='chassis')
for x0 in (-7, 2):
    for s in (-1, 1):
        B(h, x0, 4 if s > 0 else -5, 4, x0 + 5, 5 if s > 0 else -4, 5, OLIVE_D, name='arch')
# Front: nose with the team-colour hood on top, charcoal grille, bumper, lamps
B(h, 4, -5, 3, 8, 5, 5, OLIVE, name='nose')
B(h, 4, -4, 5, 8, 4, 6, OLIVE_F, 'matte', name='hood')       # (review: teal off the hood, onto the cab)
B(h, 7, -3, 3, 8, 3, 5, CHAR, name='grille')
B(h, 7, -5, 2, 8, 5, 3, CHAR, name='bumper')
for y0 in (-4, 3):
    B(h, 7, y0, 4, 8, y0 + 1, 5, LAMP, 'glow', name='headlight')
# The cab: square and upright, olive sides, team-colour roof, glass
B(h, -1, -5, 3, 4, 5, 8, OLIVE, name='cab')
for y0 in (-5, 4):
    B(h, -1, y0, 4, 3, y0 + 1, 6, 'main', 'matte', name='cab_door')   # team colour on the cab doors, under the windows
B(h, -1, -5, 8, 4, 5, 9, 'main', 'matte', name='roof')
B(h, 3, -4, 6, 4, 4, 8, GLASS, 'glass', name='windscreen')
for y0 in (-5, 4):
    B(h, 0, y0, 6, 3, y0 + 1, 8, GLASS, 'glass', name='side_window')
B(h, -1, -3, 6, 0, 3, 7, GLASS, 'glass', name='rear_window')
# The bed: open, dark steel floor with ribs, olive sides one voxel thick, tailgate; empty from the canvas roll to the gun
B(h, -8, -4, 3, -1, 4, 4, STEEL, name='bed_floor')
for y0 in (-3, 2):
    B(h, -6, y0, 4, -4, y0 + 1, 4.4, STEEL_D, name='bed_rib')
for y0 in (-5, 4):
    B(h, -8, y0, 3, -1, y0 + 1, 6, CHAR, name='bed_side')    # (review: the open bed reads charcoal)
B(h, -8, -4, 4, -7, 4, 6, CHAR, name='tailgate')
h.tube((-2.0, -4.0, 4.8), (-2.0, 4.0, 4.8), 1.0, CANVAS, 'rough', name='canvas_roll')
for y in (-2.0, 2.0):
    h.tube((-2.0, y - 0.5, 4.8), (-2.0, y + 0.5, 4.8), 1.15, STRAP, 'rough', name='strap')
B(h, -7, -1, 4, -5, 1, 5, GUN, name='mount_plate')       # the gun's pedestal foot, at the tail
B(h, 0, 4, 9, 1, 5, 9.99, CHAR, name='aerial_base')
grid = h.voxelize(-8, -6, 8, 6, 10)
h.save_blend(os.path.join(out, 'skirmisher_hull.blend'))

# ------------------------------------------------------------------ gun: a pedestal heavy machine gun with a welded shield
g = Scene()
g.tube((0, 0, 0), (0, 0, 2.0), 1.0, GUN, 'metal', name='pedestal')
B(g, -2, -1, 2, 3, 1, 4, GUN_L, name='receiver')
B(g, 3, -1, 2, 6, 0, 3, GUN, name='barrel')
B(g, 6, -1, 2, 7, 1, 4, CHAR, name='muzzle')
B(g, 1, -3, 2, 2, 3, 6, 'main', 'matte', name='shield')   # the welded shield: a broad team-colour panel (review: one voxel taller)
B(g, -1, -3, 1, 1, -1, 3, OLIVE_D, 'matte', name='ammo_can')
B(g, -3, -1, 3, -2, 1, 4, CHAR, name='grips')
ggrid = g.voxelize(-3, -3, 7, 3, 6)
g.save_blend(os.path.join(out, 'skirmisher_gun.blend'))

# ------------------------------------------------------------------ paint: faded paint, dust (seeded)
def paint(grid, seed):
    r = random.Random(seed)
    out = {}
    for (x, y, z), (col, mat) in sorted(grid.items()):
        n = r.random()
        if col == OLIVE:
            col = OLIVE_F if (z >= 6 and n < 0.45) or n < 0.12 else OLIVE_D if n > 0.93 else col
            if z <= 3 and n < 0.5: col = DUST                     # road dust up the lower body
        elif col == 'main':
            col = 'light' if n < 0.18 else 'dark' if n > 0.94 else col   # sun-faded team paint, a few chips
        elif col == TYRE and (z <= 1 or n < 0.3):
            col = DUST                                              # dusty tyres
        elif col == CANVAS and n < 0.3:
            col = CANVAS_D
        out[(x, y, z)] = (col, mat)
    return out

hb = greedy_boxes(paint(grid, 7))
gb = greedy_boxes(paint(ggrid, 11))
hull_js = "function pickupModel(pal) {\n  const m = new VModel(-8, -6, 8, 6, 10);\n" + '\n'.join('  ' + l for l in emit(hb).split('\n')) + "\n  return m;\n}\n"
gun_js = "function pickupGunModel(pal) {\n  const m = new VModel(-3, -3, 7, 3, 6);\n" + '\n'.join('  ' + l for l in emit(gb).split('\n')) + "\n  return m;\n}\n"
open(os.path.join(out, 'skirmisher.js'), 'w').write("// Generated by tools/blender/skirmisher.py (Blender model, voxelized)\n" + hull_js + gun_js)
open(os.path.join(out, 'skirmisher.preview.js'), 'w').write(hull_js.replace('function pickupModel', 'pickupModel = function') + ';\n' + gun_js.replace('function pickupGunModel(pal)', 'pickupGunModel = function (pal)') + ';\n')
print('hull boxes', len(hb), 'gun boxes', len(gb))
