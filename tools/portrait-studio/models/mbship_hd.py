"""Soviet Missile Battleship. Studio detail model in the coordinates of missileBattleshipModel.
Render with studio.py soviets/mbship <out> --samples 16. No external vehicle library required.
"""
import math
import bmesh
from mathutils import Matrix
from buildings import Kit
from bldg24 import railing, ladder, torus
from bldg25a import frustum, window
from bldg26a import lattice_mast
from bldg27h import water


def build(root, objs):
    K = Kit(root, 'soviets')
    hull = K.mat('armour', '#515961', 'paint')
    deck = K.mat('deck', '#787f80', 'metal', k_age=0.45)
    dark = K.mat('graphite', '#262b30', 'metal', k_age=0.4)
    steel = K.mat('steel', '#a9b2b6', 'metal', k_age=0.3)
    grey = K.mat('bridge', '#a3a8a5', 'paint')
    white = K.mat('rim', '#e4e2d8', 'paint')
    black = K.mat('bore', '#0a0c0e', 'rubber')
    red = K.mat('roof', '#ad3128', 'paint', is_team=True)
    glass = K.mat('windows', '#203545', 'glass')
    light = K.mat('beacon', '#ef634d', 'lamp')

    # Frames from transom to stem. The upper plating flares out and rises at the bow.
    frames = [(-25, 6, 0), (-22, 7.5, 0), (-16, 8, 0), (7, 8, 0), (11, 7.8, 0),
              (15, 7, 0.2), (19, 5.4, 0.6), (22, 3.3, 1.1), (25, 0.12, 1.6)]
    def plate(z0, z1, mat):
        bm = bmesh.new()
        last = None
        for x, w, rise in frames:
            ring = [bm.verts.new((x - (5 - z) * rise * 0.23, s * w * (0.85 + 0.03 * z), z + rise * z / 5))
                    for s, z in [(-1, z0), (1, z0), (1, z1), (-1, z1)]]
            if last:
                for i in range(4):
                    bm.faces.new((last[i-1], last[i], ring[i], ring[i-1]))
            else:
                bm.faces.new(ring)
            last = ring
        bm.faces.new(last)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        K._obj(bm, 'plating', mat, bevel=0.045)

    plate(-0.3, 0.7, dark)
    plate(0.7, 3.7, hull)
    plate(3.7, 4.16, red)
    plate(4.16, 4.8, hull)
    plate(4.8, 5, deck)
    for s in (-1, 1):
        railing(K, [(x, s * (w - 0.25)) for x, w, rise in frames[:5]], 5, steel, h=0.72, step=1.7, post=0.045)
        for x in range(-15, 8, 3):
            K.cyl((x, s * 7.54, 3.1), 0.23, 0.14, black, 'Y')
        for x in (-23, -21):
            K.cyl((x, s * 4.6, 5.45), 0.45, 0.9, dark)
            K.cyl((x, s * 4.6, 5.9), 0.58, 0.14, steel)
        K.cyl((20.8, s * 1.45, 6.2), 0.57, 0.85, dark)
        K.rod((20.8, s * 1.45, 6.3), (23.6, s * 0.6, 6.48), 0.11, steel)

    # Two bridge decks with window bands, overhanging red visors and side galleries.
    for x, w, d, floor, roof in [(-5.5, 11, 12, 5, 11), (-6, 8, 8, 11.8, 16.6)]:
        K.box((x, 0, (floor + roof) / 2), (w, d, roof - floor), grey, bevel=0.35)
        K.box((x, 0, roof + 0.4), (w + 1.6, d + 1.5, 0.8), red, bevel=0.14)
        window(K, (x + w / 2 + 0.16, 0, roof - 1.12), (1, 0, 0), d - 1, 1.4, glass, dark, mull=6)
        for s in (-1, 1):
            y = s * (d / 2 + 0.16)
            window(K, (x + 0.4, y, roof - 1.12), (0, s, 0), w - 2, 1.4, glass, dark, mull=4)
            K.box((x, y, roof - 2.3), (w, 1.1, 0.16), hull)
            railing(K, [(x - w / 2, y + s * 0.48), (x + w / 2, y + s * 0.48)], roof - 2.22, steel, h=0.65, post=0.04)
    lattice_mast(K, -7, 0, 17.4, 22.9, 1.1, steel, step=1.5)
    K.box((-7, 0, 23), (1, 7.5, 0.65), grey)
    for i in range(-3, 4):
        K.box((-6.48, i, 23), (0.08, 0.88, 0.48), hull)
    K.cyl((-7, 0, 23.68), 0.19, 0.78, steel)
    K.cyl((-7, 0, 24.16), 0.23, 0.34, light)

    # Raked funnel, two exhausts under a black cap.
    K.box((-15.5, 0, 6.5), (9, 10, 3), hull, bevel=0.3)
    for s in (-1, 1):
        ladder(K, (-9.5, s * 6.4, 5), (-9.5, s * 6.4, 8.7), steel, normal=(0, s, 0))
        for i in range(5):
            K.box((-15, s * 5, 5.72 + i * 0.38), (6.5, 0.24, 0.2), dark, rx=s * 0.3)
    def rim(z):
        x = -15 - (z - 8) * 0.27
        return x - 2.8, -2.4, x + 2.8, 2.4
    for a, b, mat in [(8, 12, grey), (12, 13, red), (13, 14, grey), (14, 15.6, dark)]:
        frustum(K, rim(a), rim(b), a, b, mat, bevel=0.18)
    for s in (-1, 1):
        K.cyl((-17, s * 1.12, 15.94), 1, 0.7, dark)
        K.cyl((-17, s * 1.12, 16.3), 0.84, 0.04, black)

    # Fixed cradles. Local +X is the launch axis, with the origin on the mouth.
    for x, dy, z in [(20, 3, 13), (11, 5, 16)]:
        for y in (-dy, dy):
            F = Matrix.Translation((x, y, z)) @ Matrix.Rotation(-math.atan(0.5), 4, 'Y')
            K.box((x - 6, y, 5.38), (7, 4.6, 0.8), hull)
            for a in (4, 8):
                top = z - a * 0.5 - 1.55
                K.box((x - a, y, (5.6 + top) / 2), (1.2, 3.4, top - 5.6), dark)
                K.cyl((x - a, y, top), 0.52, 4.4, steel, 'Y')
            K.cyl((-5.8, 0, 0), 1.98, 9.8, steel, 'X', seg=36, F=F)
            for a, r, width, mat in [(-10.5, 2.1, 0.65, dark), (-9.2, 2.1, 0.65, red),
                                     (-7.8, 2.06, 0.32, hull), (-4.2, 2.06, 0.32, hull),
                                     (-2.2, 2.1, 0.78, red), (-0.94, 2.12, 1.32, white),
                                     (-0.24, 1.86, 0.16, dark), (-0.15, 1.54, 0.06, black)]:
                K.cyl((a, 0, 0), r, width, mat, 'X', seg=36, F=F)
            torus(K, (0, 0, 0), 1.68, 0.16, steel, F=F @ Matrix.Rotation(math.pi / 2, 4, 'Y'))
    # Keep the pool outside the studio's camera fit.
    water(Kit(root, 'soviets'), 0, 0, 31, 15, 0)
    return K.objs
