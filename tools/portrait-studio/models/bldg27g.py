"""Portrait studio, Phase 2.7 (agent G): the Allied Tech Center, Supply Drop Pad and Naval Yard, new portrait models on the
game's own designs.

Offline only, for HUD portraits: nothing here changes a battlefield asset.

Each structure is built on its voxel model in src/models.js (read-only: STRUCTURES.tech for the Allies, supplyPadModel,
STRUCTURES.navyard), on the same coordinates (one unit a voxel, 24 to a cell), so it keeps its battlefield silhouette and
layout. Orientation as in bldg24.py / bldg25a.py / bldg26a.py: the root is mirrored in y (bldg24.mirror), so the faces the
battlefield shows (+x on the right, +y, the front, on the left) are the faces the studio camera sees. Checked against the
game's baked sprites (sprites-hd/allies0.webp). Finishes and parts follow the approved Allied structures (bldg25a.allied_mats,
plinth, window, flood; bldg26a grid_mat, paint_decal, dish, lattice_mast, ac_unit, bollard, crate): precast concrete, blue
identification, clean engineering.

The Naval Yard stands in a small patch of calm, dark water (water_mat: low roughness, fine ripples, the edge fading out into
the studio floor), its back quay the harbour edge (owner's brief, Phase 2.7).
"""
import math, random
import bpy, bmesh
from mathutils import Vector, Matrix
from PIL import Image, ImageDraw, ImageFilter
from buildings import Kit, make_mat, lin, hazard_rgba
from bldg24 import (mirror, ring_pts, railing, ladder, drum, bolt_row, cable, pipe_run, stripes, glow, sphere, torus, rock,
                    net_rgba, net_mat, handwheel)
from bldg26a import (Mesh, grid_mat, outline_prism, paint_decal, gable_prism, lamp_glow, bollard, crate, ac_unit, dish,
                     lattice_mast)


def _b25():
    import bldg25a
    return bldg25a


DETAIL = {}
FR = '#e6e4dc'        # the white frames (the game's FR)


# ======================================================================================================================
# Shared parts
# ======================================================================================================================
def glass_mats(K):
    """Curtain-wall glass: dark and mid reflective panes, a few with a cool or warm interior glow, blinds half down."""
    G = type('G', (), {})()
    G.dark = K.mat('tc_gdark', '#1f3442', 'glass'); G.mid = K.mat('tc_gmid', '#2c4a5c', 'glass')
    G.sky = K.mat('tc_gsky', '#4a7086', 'glass')
    for m, r, mt in ((G.dark, 0.03, 0.55), (G.mid, 0.05, 0.5), (G.sky, 0.08, 0.45)):
        b = m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = mt
    G.cool = glow(K.mat('tc_gcool', '#22394a', 'glass'), '#a9d2e8', 0.45)
    G.warm = glow(K.mat('tc_gwarm', '#2a2c2a', 'glass'), '#ffd2a0', 0.4)
    for m in (G.cool, G.warm): m.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = 0.4
    G.blind = K.mat('tc_blind', '#6c767a', 'paint')
    G.frame = K.mat('tc_frame', FR, 'paint', k_age=0.7)
    G.spandrel = K.mat('tc_spand', '#c9ccc8', 'paint', k_age=0.8)
    G.core = K.mat('tc_core', '#15191c', 'ground')
    return G


def curtain(K, G, x0, y0, x1, y1, z0, z1, floor, col=4.0, rnd=None, faces=('x', 'y'), lit=0.18, band=0.7):
    """A glass block with a full curtain wall on its seen faces (+x at x1, +y at y1): a dark core, panes between white
    mullions every `col`, a white spandrel band at every floor (`floor` apart), a thicker post at each corner."""
    rnd = rnd or random.Random(1); A = _b25()
    A.bx(K, x0 + 0.25, y0 + 0.25, z0, x1 - 0.25, y1 - 0.25, z1, G.core, bevel=0, name='core')
    panes = {k: Mesh() for k in ('dark', 'mid', 'sky', 'cool', 'warm')}; fr = Mesh(); sp = Mesh(); bl = Mesh()
    nf = max(1, round((z1 - z0) / floor))
    for face in faces:
        if face == 'y': a0, a1, at = x0, x1, y1
        else: a0, a1, at = y0, y1, x1
        n = max(1, round((a1 - a0) / col)); w = (a1 - a0) / n
        def put(M_, u, v, z, su, sv, sz):   # u along the face, v out of it
            if face == 'y': M_.box((u, at + v, z), (su, sv, sz))
            else: M_.box((at + v, u, z), (sv, su, sz))
        for f in range(nf):
            za = z0 + f * floor + band; zb = min(z1, z0 + (f + 1) * floor)
            for i in range(n):
                ua = a0 + i * w
                r = rnd.random(); key = 'cool' if r < lit * 0.7 else 'warm' if r < lit else 'sky' if r < lit + 0.08 else 'mid' if r < lit + 0.5 else 'dark'
                put(panes[key], ua + w / 2, -0.02, (za + zb) / 2, w - 0.1, 0.06, zb - za)
                if key in ('mid', 'dark') and rnd.random() < 0.15:   # a blind part way down behind the glass
                    d = rnd.uniform(0.2, 0.6) * (zb - za); put(bl, ua + w / 2, -0.12, zb - d / 2, w - 0.4, 0.04, d)
                if (f + i) % 2 == 0 and zb - za > 3.0:                  # a transom on alternate panes
                    put(fr, ua + w / 2, 0.06, za + (zb - za) * 0.3, w, 0.14, 0.14)
            put(sp, (a0 + a1) / 2, 0.12, z0 + f * floor + band / 2, a1 - a0 + 0.2, 0.3, band)   # the floor's spandrel band
        put(sp, (a0 + a1) / 2, 0.12, z1 - 0.2, a1 - a0 + 0.2, 0.3, 0.4)
        for i in range(1, n): put(fr, a0 + i * w, 0.16, (z0 + z1) / 2, 0.26, 0.34, z1 - z0)   # mullions
        for u in (a0, a1): put(fr, u, 0.16, (z0 + z1) / 2, 0.6, 0.6, z1 - z0)                # corner posts
    for k, Mh in panes.items():
        if len(Mh.bm.faces): Mh.done(K, 'pane', getattr(G, k))
    fr.done(K, 'mullions', G.frame, bevel=0.03); sp.done(K, 'spandrels', G.spandrel, bevel=0.03)
    if len(bl.bm.faces): bl.done(K, 'blinds', G.blind)


def roof_edge(K, M, x0, y0, x1, y1, z, roofm, h=1.0):
    """The flat roof of a glass block: the side's colour on the edge (the game's pal.main layer), a light roof inside."""
    A = _b25()
    A.bx(K, x0 - 0.3, y0 - 0.3, z, x1 + 0.3, y1 + 0.3, z + h, M.blue, bevel=0.06)
    A.bx(K, x0 - 0.35, y0 - 0.35, z + 0.05, x1 + 0.35, y1 + 0.35, z + 0.2, M.bdark, bevel=0)
    A.bx(K, x0 + 0.6, y0 + 0.6, z + h - 0.05, x1 - 0.6, y1 - 0.6, z + h + 0.02, roofm, bevel=0)
    A.bx(K, x0 + 0.3, y0 + 0.3, z + h, x1 - 0.3, y1 - 0.3, z + h + 0.3, K.mat('tc_cope', '#b9b7ae', 'paint', k_age=0.9), bevel=0.04)
    A.bx(K, x0 + 0.7, y0 + 0.7, z + h + 0.25, x1 - 0.7, y1 - 0.7, z + h + 0.32, roofm, bevel=0)


def half_sphere(K, c, rx, rz, m, seg=64, rings=20, name='dome'):
    bm = bmesh.new(); top = bm.verts.new((c[0], c[1], c[2] + rz)); rows = []
    for i in range(1, rings + 1):
        t = (math.pi / 2) * i / rings; r = rx * math.sin(t); z = c[2] + rz * math.cos(t)
        rows.append([bm.verts.new((c[0] + r * math.cos(2 * math.pi * j / seg), c[1] + r * math.sin(2 * math.pi * j / seg), z)) for j in range(seg)])
    for j in range(seg): bm.faces.new((top, rows[0][j], rows[0][(j + 1) % seg]))
    for i in range(rings - 1):
        for j in range(seg): bm.faces.new((rows[i][j], rows[i][(j + 1) % seg], rows[i + 1][(j + 1) % seg], rows[i + 1][j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces: f.smooth = True
    return K._obj(bm, name, m, bevel=0)


def planter(K, M, x0, y0, x1, y1, h=1.2):
    A = _b25(); A.bx(K, x0, y0, 1.0, x1, y1, 1.0 + h, M.cap, bevel=0.1)
    A.bx(K, x0 + 0.3, y0 + 0.3, 1.0 + h - 0.2, x1 - 0.3, y1 - 0.3, 1.0 + h - 0.05, K.mat('tc_soil', '#3a2e22', 'ground'), bevel=0)
    hedge = K.mat('tc_hedge', '#3e5a2c', 'cloth'); hedge2 = K.mat('tc_hedge2', '#4f6a34', 'cloth')
    rnd = random.Random(int(x0 * 7 + y0)); Mh = [Mesh(), Mesh()]
    nx, ny = max(1, int((x1 - x0) / 1.1)), max(1, int((y1 - y0) / 1.1))
    for i in range(nx):
        for j in range(ny):
            x = x0 + 0.55 + (i + 0.5) * (x1 - x0 - 1.1) / nx; y = y0 + 0.55 + (j + 0.5) * (y1 - y0 - 1.1) / ny
            bmesh.ops.create_icosphere(Mh[(i + j) % 2].bm, subdivisions=2, radius=1.0,
                                       matrix=Matrix.Translation((x + rnd.uniform(-0.2, 0.2), y + rnd.uniform(-0.2, 0.2), 1.0 + h + 0.35))
                                       @ Matrix.Diagonal((rnd.uniform(0.6, 0.8), rnd.uniform(0.6, 0.8), rnd.uniform(0.5, 0.75), 1)))
    Mh[0].done(K, 'hedge', hedge, smooth=True); Mh[1].done(K, 'hedge', hedge2, smooth=True)


def lamp_post(K, M, x, y, h=6.0, z=1.0, arm=(0, 1)):
    K.cyl((x, y, z + 0.3), 0.45, 0.6, M.steeld, 'Z', seg=14)
    K.rod((x, y, z + 0.5), (x, y, z + h), 0.14, M.steel2)
    tip = (x + arm[0] * 0.9, y + arm[1] * 0.9, z + h + 0.1); K.rod((x, y, z + h), tip, 0.08, M.steel2)
    K.box(tip, (0.9, 0.9, 0.3), M.steeld, bevel=0.05); K.box((tip[0], tip[1], tip[2] - 0.18), (0.7, 0.7, 0.06), M.lamp, bevel=0)


# ======================================================================================================================
# Tech Center (STRUCTURES.tech, the Allies): the pad 72 x 72. The glass tower x 6..28, y 8..30 to z 36 (floors every 5, mullions
# every 4), its crown x 10..24, y 12..26 to 39, the mast at (17, 19) to 47, the red light at 48; the main hall x 4..68, y 30..64
# to 13 (floors every 6), glass roof lights x 7..33 at y 33, 38 .. 58 (3 wide, to 15); the laboratory wing x 30..66, y 12..30
# to 9 (floors every 4); the geodesic glass dome at (46, 46) on a drum r 12, z 14..17, the dome 11.5 across and 13 high, ribs
# every 30 degrees and rings every 4, a lantern r 1.6 at 29..31 with a cyan light; the entrance canopy x 24..49, y 64..69 at
# z 9..10 on columns at x 26 and 46, its blue fascia, the doors x 32..40 at y 64; the annex x 52..68, y 4..11 to 7; the
# dish on the wing's roof at (60, 20) on a post 10..13, the dish at 15, 4.5 across.
# ======================================================================================================================
def detail_allies_tech(root, objs):
    A = _b25(); mirror(root); K = Kit(root, 'allies'); M = A.allied_mats(K); G = glass_mats(K); rnd = random.Random(27)
    A.plinth(K, M, 0, 0, 72, 72, 1.0)
    roofm = grid_mat('#a9a79e', 'tc_roof', cell=4.0, k_age=1.2)
    # the paved forecourt in front of the hall (light stone flags), kerbs, the steps up to the doors
    A.bx(K, 2.0, 64.6, 0.98, 70.0, 71.0, 1.06, grid_mat('#b4b0a5', 'tc_flags', cell=2.0, joint=0.06, k_age=1.0), bevel=0)
    A.bx(K, 30.0, 63.8, 1.0, 42.0, 66.2, 1.35, M.cap, bevel=0.05); A.bx(K, 31.0, 63.8, 1.3, 41.0, 65.0, 1.6, M.cap, bevel=0.05)
    # the laboratory wing and the annex behind it
    curtain(K, G, 30, 12, 66, 30, 1.0, 9.0, 4.0, col=4.0, rnd=rnd, lit=0.1)
    roof_edge(K, M, 30, 12, 66, 30, 9.0, roofm)
    A.bx(K, 52.0, 4.0, 1.0, 68.0, 11.6, 7.0, A.panels(make_mat(lin('#d9d6cc'), 'tc_annex', 'wall', k_age=0.9), 8.0, 3.0), bevel=0.08)
    A.bx(K, 51.6, 3.6, 7.0, 68.4, 12.0, 7.6, M.blue, bevel=0.05)
    A.window(K, (68.0, 7.8, 4.4), (1, 0, 0), 2.4, 1.8, M.gl, M.frame, sill=M.cap, lit=M.lit)
    ac_unit(K, M, (68.9, 6.0, 1.0), (1, 0, 0), w=2.6, h=1.8, d=1.2)
    # the main hall
    curtain(K, G, 4, 30, 68, 64, 1.0, 13.0, 6.0, col=4.0, rnd=rnd, lit=0.09)
    roof_edge(K, M, 4, 30, 68, 64, 13.0, roofm)
    # the glass roof lights: six glazed ridges with white glazing bars, their kerbs
    rl = K.mat('tc_rlight', '#8fb0c2', 'glass'); rl.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.22
    glow(rl, '#cfe6f2', 0.12)
    for y in range(33, 62, 5):
        A.bx(K, 6.6, y - 0.4, 14.0, 33.4, y + 3.4, 14.6, M.cap, bevel=0.05)
        gable_prism(K, 7.0, 33.0, y, y + 3.0, 14.6, 1.6, rl, axis='X', name='rooflight', bevel=0)
        for x in range(7, 34, 2):
            for (ya, yb) in ((y, y + 1.5), (y + 3.0, y + 1.5)): K.rod((x, ya, 14.65), (x, yb, 16.25), 0.07, G.frame)
        K.rod((7.0, y + 1.5, 16.25), (33.0, y + 1.5, 16.25), 0.12, G.frame)
        for ya in (y, y + 3.0): K.rod((7.0, ya, 14.65), (33.0, ya, 14.65), 0.1, G.frame)
    # the dome over the laboratory: a white drum with a blue band, the geodesic glass (lit softly from within), white ribs and
    # rings, the lantern with its cyan light; a service catwalk round its foot
    DX, DY = 46.0, 46.0
    K.cyl((DX, DY, 14.5), 12.6, 1.0, M.cap, 'Z', seg=96)
    K.cyl((DX, DY, 16.0), 12.0, 2.2, K.mat('tc_drum', '#dcdad2', 'paint', k_age=0.9), 'Z', seg=96)
    K.cyl((DX, DY, 16.4), 12.06, 0.6, M.blue, 'Z', seg=96, bevel=0)
    for k in range(24):
        a = 2 * math.pi * (k + 0.5) / 24; K.box((DX + 12.05 * math.cos(a), DY + 12.05 * math.sin(a), 15.6), (0.25, 1.4, 0.8), G.dark, rz=a, bevel=0)
    inner = glow(K.mat('tc_dome_in', '#1c2a30', 'ground'), '#9fd4ea', 0.35)
    half_sphere(K, (DX, DY, 17.0), 11.2, 12.7, inner, name='dome_in')
    dg = K.mat('tc_domeg', '#5b8aa0', 'glass'); b = dg.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = 0.03; b.inputs['Alpha'].default_value = 0.55; dg.blend_method = 'BLEND'
    try: b.inputs['Transmission Weight'].default_value = 0.0
    except KeyError: pass
    half_sphere(K, (DX, DY, 17.0), 11.5, 13.0, dg, name='dome_glass')
    rz = lambda z: 11.5 * math.sqrt(max(0.0, 1 - ((z - 17.0) / 13.0) ** 2))
    for k in range(12):
        a = 2 * math.pi * k / 12; prev = None
        for i in range(19):
            t = (math.pi / 2) * i / 18 * 0.93; p = (DX + 11.62 * math.sin(t) * math.cos(a), DY + 11.62 * math.sin(t) * math.sin(a), 17.0 + 13.12 * math.cos(t))
            if prev: K.rod(prev, p, 0.16, G.frame, seg=8)
            prev = p
    for z in (21.0, 25.0, 29.0): torus(K, (DX, DY, z), rz(z) + 0.1, 0.13, G.frame, seg=72, rseg=6)
    torus(K, (DX, DY, 17.05), 11.55, 0.22, G.frame, seg=96, rseg=8)
    K.cyl((DX, DY, 29.9), 1.9, 0.6, G.frame, 'Z', seg=24); K.cyl((DX, DY, 30.6), 1.3, 0.9, K.mat('tc_lant', '#2c4352', 'glass'), 'Z', seg=24, bevel=0)
    K.cyl((DX, DY, 30.6), 1.1, 0.85, K.mat('tc_cyan', '#7fd0ff', 'lamp'), 'Z', seg=24, bevel=0)
    K.cyl((DX, DY, 31.25), 1.6, 0.4, G.frame, 'Z', seg=24, r2=0.6)
    railing(K, ring_pts((DX, DY), 13.6, 40), 14.0, M.yel, h=0.9, step=3.0, closed=True)
    # roof plant on the hall: air units, vents, a hatch, a cable tray to the dome
    for (x, y) in ((40.0, 34.0), (64.0, 34.0)): ac_unit(K, M, (x, y, 14.3), (1, 0, 0), w=3.0, h=1.6, d=2.2)
    for (x, y) in ((62.0, 60.0), (64.0, 56.0), (36.0, 61.0)): K.cyl((x, y, 14.9), 0.35, 1.6, M.galv, 'Z', seg=12); K.cyl((x, y, 15.8), 0.55, 0.25, M.steeld, 'Z', seg=12, r2=0.3)
    A.bx(K, 60.0, 40.0, 14.3, 63.0, 43.0, 14.9, M.steeld, bevel=0.04)
    A.bx(K, 58.4, 45.5, 14.3, 66.0, 46.5, 14.7, M.steel2, bevel=0.02)
    # the tower: a curtain wall of seven floors, the blue roof edge, a railing, the crown (louvred plant room), the mast
    curtain(K, G, 6, 8, 28, 30, 1.0, 36.0, 5.0, col=4.0, rnd=rnd, lit=0.1)
    roof_edge(K, M, 6, 8, 28, 30, 36.0, roofm)
    railing(K, [(6.8, 8.8), (27.2, 8.8), (27.2, 29.2), (6.8, 29.2)], 37.3, M.galv, h=1.0, step=2.6, closed=True)
    crown = A.panels(make_mat(lin('#e2e0d8'), 'tc_crown', 'wall', k_age=0.8), 7.0, 2.0)
    A.bx(K, 10.0, 12.0, 37.3, 24.0, 26.0, 39.6, crown, bevel=0.08)
    A.bx(K, 9.7, 11.7, 39.3, 24.3, 26.3, 39.75, M.blue, bevel=0.05)
    A.bx(K, 9.8, 11.8, 39.75, 24.2, 26.2, 40.15, crown, bevel=0.05)
    for (face, a0, a1) in (('y', 11.0, 23.0), ('x', 13.0, 25.0)):
        for k in range(5):
            z = 37.8 + k * 0.36
            if face == 'y': A.bx(K, a0, 25.95, z, a1, 26.25, z + 0.16, M.steeld, bevel=0)
            else: A.bx(K, 23.95, a0, z, 24.25, a1, z + 0.16, M.steeld, bevel=0)
    A.star(K, (17.0, 26.32, 38.4), (0, 1, 0), 1.6)
    K.cyl((17.0, 19.0, 40.4), 0.7, 0.6, M.steeld, 'Z', seg=14)
    lattice_mast(K, 17.0, 19.0, 40.1, 46.5, 0.45, M.galv, legs=3, step=1.4)
    K.rod((17.0, 19.0, 46.5), (17.0, 19.0, 48.0), 0.08, M.galv); lamp_glow(K, (17.0, 19.0, 48.2), 0.4)
    for (x, y, h) in ((12.0, 14.0, 3.6), (22.5, 24.0, 2.6)): K.rod((x, y, 40.1), (x, y, 40.1 + h), 0.06, M.galv)
    dish(K, (21.5, 14.0, 41.6), 1.3, 0.45, (0.5, 0.9, 0.5), K.mat('tc_dishw', '#e9e7df', 'paint'), M.steeld)
    K.rod((21.5, 14.0, 40.1), (21.5, 14.0, 41.2), 0.12, M.steeld)
    # the wing's roof: the dish on its post (the game's), air units, a cable run
    K.cyl((60.0, 20.0, 10.6), 1.8, 0.8, M.cap, 'Z', seg=24)
    K.cyl((60.0, 20.0, 12.0), 1.0, 2.4, M.steel2, 'Z', seg=20)
    K.cyl((60.0, 20.0, 13.4), 1.4, 0.6, M.steeld, 'Z', seg=20)
    dish(K, (60.0, 20.6, 15.6), 4.4, 1.2, (0.45, 0.85, 0.75), K.mat('tc_dish', '#e9e7df', 'paint'), M.steeld)
    for (x, y) in ((40.0, 16.0), (48.0, 16.0)): ac_unit(K, M, (x, y, 10.3), (1, 0, 0), w=2.6, h=1.4, d=2.0)
    cable(K, [(60.0, 18.6, 10.5), (63.0, 14.0, 10.4)], 0.1, M.blk, sag=0.1)
    # the entrance: slim round columns, the glazed canopy with white glazing bars, the blue fascia, glass doors on a lit lobby
    for x in (26.5, 46.5, 36.5):
        if x == 36.5: continue
        K.cyl((x, 66.5, 5.0), 0.42, 8.0, G.frame, 'Z', seg=20); K.cyl((x, 66.5, 1.2), 0.65, 0.4, M.steeld, 'Z', seg=20)
    A.bx(K, 24.0, 64.0, 9.0, 49.0, 69.0, 9.35, G.frame, bevel=0.04)
    A.bx(K, 24.3, 64.3, 9.35, 48.7, 68.7, 9.55, G.sky, bevel=0)
    for x in range(24, 50, 5): A.bx(K, x - 0.12, 64.0, 9.35, x + 0.12, 69.0, 9.75, G.frame, bevel=0)
    A.bx(K, 24.0, 68.2, 9.3, 49.0, 69.2, 11.0, M.blue, bevel=0.05); A.bx(K, 24.0, 69.15, 9.4, 49.0, 69.25, 9.6, M.bdark, bevel=0)
    for x in (25.0, 48.0): K.rod((x, 64.0, 12.0), (x, 68.4, 10.9), 0.08, M.galv)
    A.bx(K, 31.6, 63.9, 1.6, 40.4, 64.15, 8.2, G.frame, bevel=0.03)
    for (xa, xb) in ((32.0, 35.9), (36.1, 40.0)):
        A.bx(K, xa, 63.95, 1.6, xb, 64.18, 7.8, G.warm, bevel=0)
        A.bx(K, xa, 64.15, 1.6, xb, 64.28, 1.9, G.frame, bevel=0)
    for x in (35.6, 36.4): A.bx(K, x - 0.06, 64.2, 3.4, x + 0.06, 64.45, 5.6, M.galv, bevel=0)
    A.point_light(K, (36.0, 66.5, 8.6), 90.0, '#ffe0b8', radius=0.8)
    for x in (30.0, 42.0): K.cyl((x, 67.0, 8.9), 0.45, 0.12, M.lamp, 'Z', seg=16, bevel=0)
    # the forecourt: planters with clipped hedges, lamp posts, bollards, a bench row, a bicycle rack's hoops
    for (x0, x1) in ((6.0, 20.0), (52.0, 66.0)): planter(K, M, x0, 66.0, x1, 68.6)
    for x in (22.0, 50.0): lamp_post(K, M, x, 70.0, h=6.0, arm=(0, -1))
    for x in (28.0, 30.5, 41.5, 44.0): K.cyl((x, 70.4, 1.7), 0.32, 1.4, M.steel2, 'Z', seg=14); K.cyl((x, 70.4, 2.44), 0.36, 0.1, M.steeld, 'Z', seg=14)
    for x in (9.0, 15.0): A.bx(K, x - 1.6, 69.6, 1.6, x + 1.6, 70.4, 1.8, M.wood, bevel=0.04); [A.bx(K, x + dx - 0.15, 69.8, 1.0, x + dx + 0.15, 70.2, 1.6, M.steeld, bevel=0) for dx in (-1.3, 1.3)]
    for k in range(4): torus(K, (57.0 + k * 1.2, 70.0, 1.6), 0.6, 0.06, M.galv, seg=20, rseg=6, F=Matrix.Translation((57.0 + k * 1.2, 70.0, 1.6)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Translation((-(57.0 + k * 1.2), -70.0, -1.6)))
    # the east side: a loading door with a canopy on the wing, a cabinet, drums, the cable riser up the hall
    A.bx(K, 66.0, 20.0, 1.0, 66.3, 26.0, 6.4, M.steeld, bevel=0.03)
    for z in range(2, 6): A.bx(K, 66.25, 20.3, z, 66.4, 25.7, z + 0.8, M.steel2, bevel=0.02)
    A.bx(K, 66.0, 19.5, 6.6, 68.6, 26.5, 7.0, M.steeld, bevel=0.04); A.flood(K, M, (66.4, 23.0, 7.4), (1, 0, 0), 0.7)
    A.bx(K, 68.6, 34.0, 1.0, 70.4, 38.0, 5.0, M.green, bevel=0.06); A.bx(K, 70.38, 34.3, 1.4, 70.45, 37.7, 4.6, M.dark, bevel=0)
    A.mdecal(K, hazard_rgba(), 'tc_haz', (70.5, 36.0, 4.0), (1, 0, 0), 0.9)
    for (x, y) in ((69.4, 28.6), (70.6, 30.0)): drum(K, (x, y, 1.0), K.mat('al_drum', '#3d5a74', 'paint'), M.dark, r=0.6, h=1.9)
    for x in (3.4, 68.6): K.rod((x, 64.6, 13.6), (x, 64.6, 1.2), 0.18, M.galv)
    return K.objs
DETAIL['allies_tech'] = detail_allies_tech


# ======================================================================================================================
# Supply Drop Pad (supplyPadModel, the Allies): the apron 72 x 72 (z 0..1, joints every 18); the landing square x 16..56,
# y 22..62: a white edge, the white cross at (35.5, 41.5) (arms 12, 2.4 wide), yellow corner chevrons; hazard kerbs x 16..56 at
# y 20..22 and 62..64, 1.6 high; floodlight masts at (5, 22), (66, 22), (66, 66) (to 24, a head of three lamps at 23..26 turned
# to the square); pallets along the back (y 3..12) at x 4, 16, 26, 38 (9 square) with crates stacked 3, 2, 3, 2 (3.6 high
# each), a cargo net over the stack at x 26; fuel drums at (4, 14), (7.5, 14), (4, 17.5) (r 1.6, to 7); the cargo office
# x 50..70, y 2..16 to 10 under a roof in the side's colour, its window on the front (y 16) x 53..66, z 4..7, the aerial at
# (66, 5) to 22; the windsock pole at (4, 68) to 16, the sock pointing +x.
# ======================================================================================================================
WHITE, YEL = (0xe2, 0xe0, 0xd6), (0xd0, 0xa4, 0x26)


def _pad_marks(S=8):
    n = 72 * S; im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im); w = WHITE + (240,)
    R = lambda x0, y0, x1, y1, c: d.rectangle((S * x0, S * y0, S * x1 - 1, S * y1 - 1), fill=c)
    R(16.6, 22.0, 55.4, 62.0, (0x80, 0x83, 0x85, 120))                         # the square's lighter, smoother surface
    for (x0, y0, x1, y1) in ((16.6, 22.6, 17.6, 61.4), (54.4, 22.6, 55.4, 61.4), (16.6, 22.6, 55.4, 23.6), (16.6, 60.4, 55.4, 61.4)): R(x0, y0, x1, y1, w)
    R(34.3, 29.5, 36.7, 53.5, w); R(23.5, 40.3, 47.5, 42.7, w)                  # the cross
    for (cx, cy, dx, dy) in ((19, 25, 1, 1), (53, 25, -1, 1), (19, 58, 1, -1), (53, 58, -1, -1)):   # chevrons into the corners
        for off in (0.0, 2.2):
            p = [(cx + dx * (4 + off), cy), (cx + dx * (5.4 + off), cy), (cx, cy + dy * (5.4 + off)), (cx, cy + dy * (4 + off))]
            d.polygon([(S * x, S * y) for x, y in p], fill=YEL + (235,))
    # the touchdown circle round the cross and skid marks from the crates' cradles
    d.ellipse((S * 27.5, S * 33.5, S * 43.5, S * 49.5), outline=YEL + (220,), width=int(S * 0.7))
    grime = Image.new('RGBA', (n, n), (0, 0, 0, 0)); dg = ImageDraw.Draw(grime); rg = random.Random(6)
    for _ in range(26):
        x, y = rg.uniform(22, 50), rg.uniform(28, 56); L = rg.uniform(2, 6); a = rg.uniform(0, math.pi)
        dg.line([(S * (x - L * math.cos(a)), S * (y - L * math.sin(a))), (S * (x + L * math.cos(a)), S * (y + L * math.sin(a)))], fill=(24, 22, 20, rg.randint(40, 90)), width=int(S * rg.uniform(0.4, 1.0)))
    for _ in range(9):   # tyre tracks of the forklifts from the square to the stacks
        x = rg.uniform(8, 46); dg.line([(S * x, S * 13), (S * (x + rg.uniform(-4, 4)), S * 24)], fill=(26, 24, 22, 50), width=int(S * 0.6))
    grime = grime.filter(ImageFilter.GaussianBlur(S * 0.4))
    return Image.alpha_composite(im, grime)


def crate_stack(K, M, x, y, n, col, rnd, net=None):
    """A pallet (deck boards on bearers) with n layers of crates (each 4 slats, banded), on the game's 9 x 9 footprint."""
    A = _b25(); wood = K.mat('sp_pallet', '#6a5238', 'wood')
    for dy in (0.6, 4.5, 8.4): A.bx(K, x + 0.2, y + dy - 0.5, 1.0, x + 8.8, y + dy + 0.5, 1.6, wood, bevel=0.03)
    for k in range(7): A.bx(K, x + 0.2, y + 0.2 + k * 1.33, 1.6, x + 8.8, y + 1.2 + k * 1.33, 2.0, wood, bevel=0.03)
    cm = K.mat('sp_crate_' + col, col, 'paint', k_age=1.4); cd = K.mat('sp_crated_' + col, '#%02x%02x%02x' % tuple(int(int(col[i:i + 2], 16) * 0.8) for i in (1, 3, 5)), 'paint', k_age=1.4)
    for k in range(n):
        z0 = 2.0 + k * 3.6
        for (i, j) in ((0, 0), (1, 0), (0, 1), (1, 1)):
            cx, cy = x + 0.5 + i * 4.0 + 2.0, y + 0.5 + j * 4.0 + 2.0; m = cm if (i + j + k) % 2 else cd
            if k == n - 1 and (i, j) == (1, 1) and n > 2 and rnd.random() < 0.5: continue
            K.box((cx, cy, z0 + 1.75), (3.9, 3.9, 3.5), m, rz=rnd.uniform(-0.02, 0.02), bevel=0.1)
            for s in (-1, 1):   # the battens on the seen faces
                K.box((cx + s * 1.3, cy + 1.97, z0 + 1.75), (0.35, 0.1, 3.4), M.steeld if False else cd, bevel=0.02)
                K.box((cx + 1.97, cy + s * 1.3, z0 + 1.75), (0.1, 0.35, 3.4), cd, bevel=0.02)
            K.box((cx, cy + 1.98, z0 + 2.6), (3.6, 0.06, 0.8), K.mat('sp_stencil', '#d8d4c4', 'paint'), bevel=0) if rnd.random() < 0.4 else None
        for zz in (z0 + 0.9, z0 + 2.6): A.bx(K, x + 0.4, y + 0.4, zz - 0.08, x + 8.6, y + 8.6, zz + 0.08, M.blk, bevel=0)   # the straps
    if net is not None:
        h = 2.0 + n * 3.6
        A.bx(K, x - 0.1, y - 0.1, 1.4, x + 9.1, y + 9.1, h + 0.15, net, bevel=0)


def detail_allies_supplypad(root, objs):
    A = _b25(); mirror(root); K = Kit(root, 'allies'); M = A.allied_mats(K); rnd = random.Random(31)
    # the apron: a dark base, the concrete in 18-square bays (saw-cut joints), the markings painted on
    A.bx(K, -0.3, -0.3, 0.0, 72.3, 72.3, 0.55, M.padd, bevel=0.15)
    A.bx(K, 0.4, 0.4, 0.5, 71.6, 71.6, 1.0, grid_mat('#7a7d7e', 'sp_apron', cell=9.0, k_age=1.4, tone=0.9), bevel=0.12)
    paint_decal(K, _pad_marks(), 'sp_marks', 0.0, 0.0, 72.0, 72.0, 1.025, wear=(0.3, 0.36), noise_scale=60.0)
    # tie-down rings round the square, drain gratings
    for (x, y) in [(x, y) for x in (22.0, 35.5, 50.0) for y in (28.0, 55.0)] + [(22.0, 41.5), (50.0, 41.5)]:
        K.cyl((x, y, 1.06), 0.5, 0.1, M.steeld, 'Z', seg=16, bevel=0); torus(K, (x, y, 1.15), 0.35, 0.07, M.galv, seg=16, rseg=6)
    for (x0, y0) in ((14.0, 40.0), (57.6, 40.0)):
        A.bx(K, x0, y0, 0.98, x0 + 0.9, y0 + 4.0, 1.08, M.dark, bevel=0)
        for k in range(6): A.bx(K, x0 + 0.08, y0 + 0.2 + k * 0.65, 1.06, x0 + 0.82, y0 + 0.45 + k * 0.65, 1.12, M.steel2, bevel=0)
    # edge lights round the square (amber), flush domes
    la = K.mat('sp_amber', '#ffb040', 'lamp')
    for (x, y) in [(x, y) for x in (16.0, 56.0) for y in (26.0, 34.0, 42.0, 50.0, 58.0)]:
        K.cyl((x, y, 1.1), 0.42, 0.2, M.steeld, 'Z', seg=14, bevel=0); sphere(K, (x, y, 1.2), 0.3, la, seg=12, rings=6, scale=(1, 1, 0.7))
    # the hazard kerbs (the game's hazardV): precast kerb units in yellow and black, chamfered
    for (y0, y1) in ((20.0, 22.0), (62.0, 64.0)):
        n = 20
        for k in range(n):
            x0 = 16.0 + k * 2.0
            K.box((x0 + 1.0, (y0 + y1) / 2, 1.0 + 0.8), (1.96, y1 - y0, 1.6), M.yel if k % 2 == 0 else M.blk, bevel=0.18)
    # floodlight masts: a footing, a tapered steel pole, a cross-arm with three hooded lamps turned to the square, a ladder, cable
    for (x, y) in ((5.0, 22.0), (66.0, 22.0), (66.0, 66.0)):
        A.bx(K, x - 1.6, y - 1.6, 1.0, x + 1.6, y + 1.6, 1.9, M.cap, bevel=0.1)
        for (dx, dy) in ((-1.1, -1.1), (1.1, -1.1), (-1.1, 1.1), (1.1, 1.1)): K.cyl((x + dx, y + dy, 2.0), 0.16, 0.25, M.steeld, 'Z', seg=6, bevel=0)
        K.cyl((x, y, 12.9), 0.55, 22.0, M.galv, 'Z', seg=20, r2=0.32)
        K.cyl((x, y, 2.4), 0.8, 1.0, M.galv, 'Z', seg=20)
        to = Vector((35.5 - x, 41.5 - y, 0)).normalized(); side = Vector((-to.y, to.x, 0))
        hz = 24.2; rzs = math.atan2(side.y, side.x); K.box((x, y, hz), (6.2, 0.4, 0.4), M.steeld, rz=rzs, bevel=0.03)
        K.box(tuple(Vector((x, y, hz + 1.6))), (6.2, 0.3, 0.3), M.steeld, rz=rzs, bevel=0.03)
        for s in (-2.1, 0.0, 2.1):
            p = Vector((x, y, hz)) + side * s + to * 0.6
            K.rod(tuple(p - to * 0.6), tuple(p - to * 0.6 + Vector((0, 0, 1.6))), 0.07, M.steeld)
            K.box(tuple(p + Vector((0, 0, 0.8))), (1.8, 1.0, 1.4), M.steeld, rz=rzs, rx=-0.35, bevel=0.1)
            K.box(tuple(p + to * 0.52 + Vector((0, 0, 0.72))), (1.6, 0.06, 1.1), M.lamp, rz=rzs, rx=-0.35, bevel=0)
        A.bx(K, x - 0.5, y + (0.6 if y < 40 else -1.0), 2.2, x + 0.5, y + (1.0 if y < 40 else -0.6), 3.4, M.green, bevel=0.03)
        K.rod((x, y, 24.0), (x, y, 26.0), 0.05, M.galv); lamp_glow(K, (x, y, 26.15), 0.2)
    # the stacks of supplies along the back: pallets, crates (olive and tan, banded and strapped), a cargo net over one stack
    net = net_mat('sp_net', net_rgba(256, seed=12))
    for (x, y, n, col) in ((4.0, 3.0, 3, '#56603b'), (16.0, 3.0, 2, '#9a8458'), (26.0, 3.0, 3, '#56603b'), (38.0, 3.0, 2, '#7a6a4a')):
        crate_stack(K, M, x, y, n, col, rnd)
    # the net over the third stack, draped (a sheet over a box, sagging between the corners)
    sx, sy, h = 26.0, 3.0, 2.0 + 3 * 3.6
    grid = []
    for i in range(13):
        row = []
        for j in range(13):
            u, v = i / 12, j / 12; x = sx - 0.3 + u * 9.6; y = sy - 0.3 + v * 9.6
            edge = min(u, 1 - u, v, 1 - v)
            z = h + 0.25 - 0.25 * math.sin(u * math.pi * 3) * math.sin(v * math.pi * 3) * 0.3 if edge > 0.06 else h - 3.0 * (0.06 - edge) / 0.06
            row.append((x, y, z))
        grid.append(row)
    from bldg24 import sheet
    sheet(K, grid, net, name='net')
    # fuel drums by the stacks (the game's three, upright, banded), a drum trolley
    for (x, y) in ((4.0, 14.0), (7.5, 14.0), (4.0, 17.5)):
        drum(K, (x, y, 1.0), K.mat('sp_drum', '#4a5a3a', 'paint', k_age=1.5), M.dark, r=1.55, h=5.6)
    # a forklift by the stacks, forks down, turned toward the square
    fl = K.mat('sp_fork', '#c9a232', 'paint', k_age=1.5); fx, fy = 20.0, 17.0
    A.bx(K, fx - 1.6, fy - 2.4, 1.7, fx + 1.6, fy + 1.4, 3.6, fl, bevel=0.2)
    A.bx(K, fx - 1.5, fy - 2.6, 1.7, fx + 1.5, fy - 1.6, 4.4, M.steeld, bevel=0.12)                 # counterweight
    for (dx, dy) in ((-1.5, -1.6), (1.5, -1.6), (-1.5, 1.0), (1.5, 1.0)): K.cyl((fx + dx, fy + dy, 2.2), 0.75, 0.6, M.rub, 'X', seg=16)
    for dx in (-1.3, 1.3):
        K.rod((fx + dx, fy - 1.4, 3.6), (fx + dx, fy - 0.4, 7.4), 0.1, M.steeld); K.rod((fx + dx, fy + 0.8, 3.6), (fx + dx, fy + 0.8, 7.4), 0.1, M.steeld)
    A.bx(K, fx - 1.4, fy - 1.4, 7.3, fx + 1.4, fy + 0.9, 7.5, M.steeld, bevel=0.03)
    A.bx(K, fx - 1.2, fy + 1.4, 1.2, fx + 1.2, fy + 1.7, 6.6, M.steeld, bevel=0.03)                 # the mast
    for dx in (-0.7, 0.7): A.bx(K, fx + dx - 0.2, fy + 1.7, 1.1, fx + dx + 0.2, fy + 4.6, 1.3, M.steeld, bevel=0.02)   # the forks
    A.bx(K, fx - 0.8, fy - 1.0, 3.6, fx + 0.8, fy - 0.1, 4.6, M.blk, bevel=0.1)                       # the seat
    # a delivered load waiting on the square's edge: a crate in its drop cradle, the folded canopy beside it
    cx, cy = 26.0, 52.0
    A.bx(K, cx - 2.6, cy - 2.6, 1.05, cx + 2.6, cy + 2.6, 1.6, M.steeld, bevel=0.06)
    for (dx, dy) in ((-2.3, -2.3), (2.3, -2.3), (-2.3, 2.3), (2.3, 2.3)): K.rod((cx + dx, cy + dy, 1.6), (cx, cy, 7.0), 0.06, M.blk)
    K.box((cx, cy, 3.6), (4.2, 4.2, 4.0), K.mat('sp_drop', '#56603b', 'paint', k_age=1.6), rz=0.1, bevel=0.12)
    for dz in (2.4, 4.8): K.box((cx, cy, dz), (4.3, 4.3, 0.22), M.blk, rz=0.1, bevel=0)
    canopy = K.mat('sp_chute', '#8a8466', 'cloth')
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0, matrix=Matrix.Translation((cx + 5.0, cy + 1.0, 1.4)) @ Matrix.Diagonal((2.6, 1.8, 0.9, 1)))
    for v in bm.verts: v.co.z = max(v.co.z, 1.0); v.co += Vector((0.2 * math.sin(v.co.y * 3.1), 0.2 * math.cos(v.co.x * 2.7), 0.12 * math.sin(v.co.x * 4 + v.co.y * 3)))
    for f in bm.faces: f.smooth = True
    K._obj(bm, 'chute', canopy, bevel=0)
    # the cargo office: precast walls, the blue roof edge, a window (lit), a door, an air unit, the aerial, a beacon, steps
    A.concrete_block(K, M, 50, 2, 70, 16, 1.0, 2.2, 9.4, batter=0.6, wall=M.wall2)
    A.band(K, M.blue, 50, 2, 70, 16, 8.0, 9.4, d=0.12)
    A.bx(K, 49.6, 1.6, 9.4, 70.4, 16.4, 9.9, M.cap, bevel=0.08); A.bx(K, 49.5, 1.5, 9.9, 70.5, 16.5, 10.4, M.blue, bevel=0.06)
    A.bx(K, 50.2, 2.2, 10.35, 69.8, 15.8, 10.42, grid_mat('#8f8c84', 'sp_roof', cell=3.0, k_age=1.4), bevel=0)
    A.window(K, (59.5, 16.0, 5.5), (0, 1, 0), 12.6, 3.0, M.gl, M.frame, sill=M.cap, mull=3, lit=M.lit)
    A.bx(K, 66.8, 15.9, 1.0, 69.0, 16.15, 7.0, M.steeld, bevel=0.03); K.cyl((67.2, 16.25, 4.0), 0.1, 0.3, M.brass, 'Y', seg=8, bevel=0)
    A.bx(K, 66.4, 16.0, 7.0, 69.4, 17.6, 7.3, M.steeld, bevel=0.04); A.flood(K, M, (67.9, 16.2, 6.6), (0, 1, 0), 0.6)
    A.window(K, (70.0, 9.0, 5.5), (1, 0, 0), 3.0, 2.4, M.gl, M.frame, sill=M.cap, lit=M.lit)
    A.star(K, (53.0, 16.14, 8.7), (0, 1, 0), 1.2)
    ac_unit(K, M, (55.0, 6.0, 10.4), (1, 0, 0), w=2.6, h=1.4, d=2.0)
    K.cyl((66.0, 5.0, 10.8), 0.5, 0.8, M.steeld, 'Z', seg=12); K.rod((66.0, 5.0, 10.8), (66.0, 5.0, 22.0), 0.1, M.galv)
    for z in (15.0, 18.5): K.rod((66.0, 5.0, z), (67.6, 5.0, z), 0.05, M.galv)
    lamp_glow(K, (66.0, 5.0, 22.2), 0.22)
    K.cyl((61.0, 11.0, 10.9), 0.5, 0.6, M.steeld, 'Z', seg=14); K.cyl((61.0, 11.0, 11.5), 0.42, 0.6, K.mat('sp_beacon', '#ffb040', 'lamp'), 'Z', seg=14)
    for x in (64.0, 56.0): bollard(K, M, x, 18.4)
    # the windsock: a hinged mast, the frame ring, the orange-and-white sock filled by the wind (the game's, pointing +x)
    K.cyl((4.0, 68.0, 1.5), 1.0, 1.0, M.cap, 'Z', seg=20)
    K.cyl((4.0, 68.0, 8.5), 0.28, 14.0, M.galv, 'Z', seg=14, r2=0.18)
    K.rod((4.0, 68.0, 15.4), (4.0, 68.0, 16.6), 0.08, M.galv); lamp_glow(K, (4.0, 68.0, 16.75), 0.2)
    orange = K.mat('sp_sock', '#e05a1a', 'cloth'); white = K.mat('sp_sockw', '#e8e4da', 'cloth')
    for k in range(5):
        r0 = 0.9 - k * 0.11; r1 = 0.9 - (k + 1) * 0.11
        K.cyl((4.4 + k * 1.2 + 0.6, 68.0, 15.4 - k * 0.12), r0, 1.2, orange if k % 2 == 0 else white, 'X', seg=20, r2=r1, bevel=0)
    torus(K, (4.4, 68.0, 15.4), 0.9, 0.05, M.galv, seg=20, rseg=6, F=Matrix.Translation((4.4, 68.0, 15.4)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Translation((-4.4, -68.0, -15.4)))
    # odds and ends: a fire point, a pallet jack, a few loose empty pallets stacked by the office
    red = K.mat('hp_red', '#a02a22', 'paint')
    A.bx(K, 46.0, 14.0, 1.0, 47.6, 16.0, 4.6, red, bevel=0.06); A.bx(K, 47.6, 14.4, 1.6, 47.7, 15.6, 4.0, M.white, bevel=0)
    for k in range(4): A.bx(K, 44.0, 19.0 + 0.0, 1.0 + k * 0.62, 48.0, 23.0, 1.5 + k * 0.62, K.mat('sp_pallet', '#6a5238', 'wood'), bevel=0.04)
    return K.objs
DETAIL['allies_supplypad'] = detail_allies_supplypad


# ======================================================================================================================
# Naval Yard (STRUCTURES.navyard, the Allies), in the water: the back quay x 2..70, y 2..18 and the two piers x 2..18 and
# 54..70, y 18..70, all z 0..5 (wet and weedy below z 2, joints every 8 on the deck); the slip between them open to the south
# (+y); slip edges striped at x 18 and 53; bollards at x 16.5 / 55.5, y 24, 40, 56 (to 7); the yard office on the quay x 24..48,
# y 4..15, z 5..16, glazed along its front (y 15) at z 9..13, its roof in the side's colour (16..17, dark ribs every 6), the mast
# at (44, 8) to 30 with the red light; the gantry crane: legs at x 8 / 62, y 30 / 44 to 32, the beams x 8..64 at y 30..32 and
# 44..46, z 32..35, the trolley x 33..39, y 32..44, the hook block (36, 38) at 12..14; stores on the left pier (crates 4 square
# at (5, 22), (10, 22), (5, 28), (5, 48), (10, 52)); the fuel tank at (63, 60), r 4.5, to 14 with its platform; the pier-head
# lights at (4, 66) and (66, 66).
# ======================================================================================================================
WATER_Z = 1.4


def water_mat(name, x0, y0, x1, y1, fade=5.0):
    """Calm harbour water: deep blue-green, nearly black, glossy; a fine ripple and a long swell in the bump; the patch's edge
    fades out into the studio floor (transparent toward x0..x1, y0..y1 over `fade`)."""
    m = bpy.data.materials.new('studio_' + name); m.use_nodes = True; m.blend_method = 'HASHED'; N = m.node_tree.nodes; L = m.node_tree.links
    b = N['Principled BSDF']; out = N['Material Output']
    b.inputs['Base Color'].default_value = (*lin('#0b1c22'), 1); b.inputs['Metallic'].default_value = 0.0
    try: b.inputs['Specular IOR Level'].default_value = 0.45
    except KeyError: pass
    b.inputs['IOR'].default_value = 1.33
    tc = N.new('ShaderNodeTexCoord'); obj = tc.outputs['Object']
    def nz(scale, det, stretch=(1, 1, 1)):
        v = N.new('ShaderNodeVectorMath'); v.operation = 'MULTIPLY'; v.inputs[1].default_value = stretch; L.new(obj, v.inputs[0])
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = det; L.new(v.outputs[0], n.inputs['Vector']); return n.outputs['Fac']
    def op(o, a, k):
        n = N.new('ShaderNodeMath'); n.operation = o
        for i, v in enumerate((a, k)):
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: L.new(v, n.inputs[i])
        return n.outputs[0]
    ripple = nz(0.9, 4, (1.0, 2.6, 1.0)); fine = nz(4.0, 3); swell = nz(0.09, 2, (0.5, 1.0, 1.0))
    h = op('ADD', op('ADD', op('MULTIPLY', ripple, 0.5), op('MULTIPLY', fine, 0.12)), op('MULTIPLY', swell, 1.6))
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.3; bump.inputs['Distance'].default_value = 0.25
    L.new(h, bump.inputs['Height']); L.new(bump.outputs['Normal'], b.inputs['Normal'])
    # roughness: very smooth, a little rougher in slicks and toward the patch's edge
    L.new(op('ADD', 0.04, op('MULTIPLY', nz(0.25, 3), 0.08)), b.inputs['Roughness'])
    # colour: a faint lighter green-grey in slicks (a tone change, not a texture)
    mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs['A'].default_value = (*lin('#0c2028'), 1); mix.inputs['B'].default_value = (*lin('#163038'), 1)
    mr = N.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.45; mr.inputs['From Max'].default_value = 0.7; L.new(swell, mr.inputs['Value'])
    L.new(mr.outputs['Result'], mix.inputs['Factor']); L.new(mix.outputs['Result'], b.inputs['Base Color'])
    # the edge fade
    sep = N.new('ShaderNodeSeparateXYZ'); L.new(obj, sep.inputs[0])
    dx = op('MINIMUM', op('SUBTRACT', sep.outputs['X'], x0), op('SUBTRACT', x1, sep.outputs['X']))
    dy = op('MINIMUM', op('SUBTRACT', sep.outputs['Y'], y0), op('SUBTRACT', y1, sep.outputs['Y']))
    d = op('MINIMUM', dx, dy)
    wob = op('MULTIPLY', nz(0.35, 2), 3.0)
    f = N.new('ShaderNodeMapRange'); f.interpolation_type = 'SMOOTHSTEP'; f.inputs['From Min'].default_value = 0.0; f.inputs['From Max'].default_value = fade
    L.new(op('SUBTRACT', d, op('SUBTRACT', wob, 1.5)), f.inputs['Value'])
    tr = N.new('ShaderNodeBsdfTransparent'); ms = N.new('ShaderNodeMixShader')
    L.new(f.outputs['Result'], ms.inputs['Fac']); L.new(tr.outputs[0], ms.inputs[1]); L.new(b.outputs[0], ms.inputs[2]); L.new(ms.outputs[0], out.inputs['Surface'])
    return m


def water_patch(K, x0, y0, x1, y1, z, m, n=90):
    """The water: a dense grid (so the studio's framing keeps the whole patch in the picture), flat."""
    bm = bmesh.new(); nx, ny = n, max(2, round(n * (y1 - y0) / (x1 - x0)))
    vs = [[bm.verts.new((x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny, z)) for j in range(ny + 1)] for i in range(nx + 1)]
    for i in range(nx):
        for j in range(ny): bm.faces.new((vs[i][j], vs[i + 1][j], vs[i + 1][j + 1], vs[i][j + 1]))
    o = K._obj(bm, 'water', m, bevel=0); o.visible_shadow = False
    return o


def pier_mats(K):
    P = type('P', (), {})()
    P.deck = grid_mat('#8e8a80', 'ny_deck', cell=8.0, joint=0.14, k_age=1.6, tone=0.92)
    P.side = _b25().formwork(make_mat(lin('#7f7b71'), 'ny_side', 'wall', k_age=1.8), step=1.2, darken=0.22)
    P.wet = make_mat(lin('#3b3d36'), 'ny_wet', 'wall', k_age=2.0)
    P.weed = make_mat(lin('#3a4a2c'), 'ny_weed', 'cloth', k_age=1.6)
    P.kerb = make_mat(lin('#a29d90'), 'ny_kerb', 'wall', k_age=1.4)
    P.fender = K.mat('ny_fender', '#1e1e1c', 'rubber')
    return P


def pier(K, M, P, x0, y0, x1, y1, sides):
    """A concrete pier, deck at z 5: the deck slab (joints), a kerb along the water edges, the board-marked face down into the
    water with a wet, weedy band at the waterline. sides: the water edges to finish ('x0', 'x1', 'y0', 'y1')."""
    A = _b25()
    A.bx(K, x0, y0, -2.0, x1, y1, 4.6, P.side, bevel=0.1)
    A.bx(K, x0, y0, 4.5, x1, y1, 5.0, P.deck, bevel=0.06)
    for s in sides:
        if s == 'x0': a = (x0 - 0.08, y0, x0 + 0.02, y1)
        elif s == 'x1': a = (x1 - 0.02, y0, x1 + 0.08, y1)
        elif s == 'y0': a = (x0, y0 - 0.08, x1, y0 + 0.02)
        else: a = (x0, y1 - 0.02, x1, y1 + 0.08)
        A.bx(K, a[0], a[1], WATER_Z - 0.6, a[2], a[3], WATER_Z + 0.55, P.weed, bevel=0)          # the weed at the waterline
        A.bx(K, a[0], a[1], WATER_Z + 0.55, a[2], a[3], WATER_Z + 1.6, P.wet, bevel=0)           # wet above it
        if s in ('x0', 'x1'): A.bx(K, a[0] - (0.3 if s == 'x0' else 0), y0, 5.0, a[2] + (0.3 if s == 'x1' else 0), y1, 5.45, P.kerb, bevel=0.06)
        else: A.bx(K, x0, a[1] - (0.3 if s == 'y0' else 0), 5.0, x1, a[3] + (0.3 if s == 'y1' else 0), 5.45, P.kerb, bevel=0.06)


def mooring_bollard(K, M, x, y, z=5.0):
    """A cast mooring bollard: a base plate, the barrel with a cap that overhangs, black."""
    bm_ = K.mat('ny_bollard', '#1d1e1d', 'paint', k_age=1.4)
    K.cyl((x, y, z + 0.12), 0.95, 0.25, bm_, 'Z', seg=20)
    K.cyl((x, y, z + 0.9), 0.62, 1.4, bm_, 'Z', seg=24, r2=0.55)
    K.cyl((x, y, z + 1.72), 0.85, 0.3, bm_, 'Z', seg=24)
    for a in range(4): K.cyl((x + 0.85 * math.cos(a * math.pi / 2 + 0.78), y + 0.85 * math.sin(a * math.pi / 2 + 0.78), z + 0.28), 0.1, 0.1, M.steeld, 'Z', seg=6, bevel=0)


def detail_allies_navyard(root, objs):
    A = _b25(); mirror(root); K = Kit(root, 'allies'); M = A.allied_mats(K); P = pier_mats(K); rnd = random.Random(37)
    # the water: a patch round the yard, in the slip and out in front of it, its edge fading out
    WX0, WY0, WX1, WY1 = -9.0, -3.0, 81.0, 84.0
    water_patch(K, WX0, WY0, WX1, WY1, WATER_Z, water_mat('ny_water', WX0, WY0, WX1, WY1, fade=7.0))
    # the piers and the back quay: the back of the quay is the harbour wall (y 2): a kerb only on the water edges
    pier(K, M, P, 2.0, 2.0, 70.0, 18.0, ('x0', 'x1', 'y0'))
    pier(K, M, P, 2.0, 18.0, 18.0, 70.0, ('x0', 'x1', 'y1'))
    pier(K, M, P, 54.0, 18.0, 70.0, 70.0, ('x0', 'x1', 'y1'))
    A.bx(K, 18.0, 17.4, WATER_Z - 0.6, 54.0, 18.08, WATER_Z + 0.55, P.weed, bevel=0); A.bx(K, 18.0, 17.4, WATER_Z + 0.55, 54.0, 18.08, WATER_Z + 1.6, P.wet, bevel=0)
    A.bx(K, 18.0, 17.7, 5.0, 54.0, 18.3, 5.45, P.kerb, bevel=0.06)
    # the slip's edges: hazard stripes along the kerbs (the game's), fenders hung on chains, ladders down into the water
    for (x, sgn) in ((18.0, 1), (54.0, -1)):
        stripes(K, (x - sgn * 0.6, 44.0, 5.47), (52.0, 1.0, 0.04), math.pi / 2, M.yel, M.blk, n=26)
        for y in range(22, 69, 6):
            K.cyl((x + sgn * 0.75, y, 3.0), 0.7, 2.6, P.fender, 'Z', seg=18)
            for dy in (-0.4, 0.4): K.rod((x + sgn * 0.6, y + dy, 4.3), (x + sgn * 0.1, y + dy, 5.3), 0.05, M.steeld)
        for y in (32.0, 50.0): ladder(K, (x + sgn * 0.25, y, WATER_Z - 0.5), (x + sgn * 0.25, y, 5.4), M.steeld, w=0.9, normal=(sgn, 0, 0))
    for x in range(24, 51, 8): K.cyl((x, 18.75, 3.0), 0.7, 2.6, P.fender, 'Z', seg=18)
    for (x, y) in ((70.75, 30.0), (70.75, 48.0), (70.75, 64.0), (10.0, 70.75), (62.0, 70.75)):
        K.box((x, y, 3.0), (0.6 if x > 70 else 3.0, 3.0 if x > 70 else 0.6, 2.6), P.fender, bevel=0.2)
    # bollards (the game's six) and a few more along the quay
    for (x, y) in ((16.5, 24.0), (16.5, 40.0), (16.5, 56.0), (55.5, 24.0), (55.5, 40.0), (55.5, 56.0), (68.5, 36.0), (68.5, 52.0), (3.5, 36.0)):
        mooring_bollard(K, M, x, y)
    # rails for the gantry along both piers (x 9 and 63), on sleepers in the deck
    for x in (9.0, 63.0):
        for dx in (-0.8, 0.8): A.bx(K, x + dx - 0.12, 20.0, 5.0, x + dx + 0.12, 68.0, 5.25, M.steel2, bevel=0.02)
    # the yard office on the quay: a precast ground floor, the glazed front (lit), the roof in the side's colour with dark ribs,
    # the mast; a door, stairs to the deck, an air unit, a lamp
    A.concrete_block(K, M, 24, 4, 48, 15, 5.0, 6.4, 16.0, batter=0.5, wall=M.wall2)
    A.band(K, M.bdark, 24, 4, 48, 15, 8.4, 8.8, d=0.14)
    A.bx(K, 24.6, 14.85, 9.0, 47.4, 15.05, 13.0, M.gl, bevel=0)
    A.bx(K, 25.0, 14.7, 9.2, 47.0, 14.8, 12.8, M.lit, bevel=0)
    for x in range(25, 48, 2): A.bx(K, x - 0.1, 14.95, 9.0, x + 0.1, 15.25, 13.0, M.frame, bevel=0)
    for z in (9.0, 11.0, 13.0): A.bx(K, 24.5, 14.95, z - 0.12, 47.5, 15.3, z + 0.12, M.frame, bevel=0)
    A.bx(K, 24.2, 15.0, 8.5, 47.8, 15.9, 8.9, M.cap, bevel=0.03)
    A.bx(K, 23.0, 3.0, 16.0, 49.0, 16.0, 16.5, M.cap, bevel=0.06)
    rf = make_mat(lin('#5b7fb0'), 'ny_roof', 'paint', is_team=True, corrugate='X', k_age=1.4)
    A.bx(K, 23.0, 3.0, 16.5, 49.0, 16.0, 17.2, rf, bevel=0.06)
    for x in range(24, 49, 6): A.bx(K, x - 0.15, 3.0, 17.15, x + 0.15, 16.0, 17.4, M.bdark, bevel=0)
    A.bx(K, 22.9, 2.9, 16.95, 49.1, 16.1, 17.05, M.bdark, bevel=0)
    A.window(K, (48.0, 10.0, 11.0), (1, 0, 0), 4.0, 3.0, M.gl, M.frame, sill=M.cap, lit=M.lit)
    A.bx(K, 26.0, 14.9, 5.0, 28.6, 15.2, 8.2, M.steeld, bevel=0.03); A.flood(K, M, (27.3, 15.1, 8.0), (0, 1, 0), 0.6)
    A.star(K, (36.0, 15.3, 15.0), (0, 1, 0), 1.4)
    ac_unit(K, M, (49.2, 6.0, 5.0), (1, 0, 0), w=2.4, h=1.6, d=1.2)
    K.cyl((44.0, 8.0, 17.7), 0.6, 0.8, M.steeld, 'Z', seg=14)
    lattice_mast(K, 44.0, 8.0, 17.4, 29.6, 0.45, M.galv, legs=3, step=1.5)
    K.rod((44.0, 8.0, 29.6), (44.0, 8.0, 30.4), 0.07, M.galv); lamp_glow(K, (44.0, 8.0, 30.6), 0.35)
    K.rod((44.0, 8.0, 25.0), (46.2, 8.0, 25.0), 0.05, M.galv); K.rod((44.0, 8.0, 27.0), (41.8, 8.0, 27.0), 0.05, M.galv)
    # the gantry crane: yellow box-section legs on bogies on the rails, braced; the two girders, stiffened, end carriages; the
    # trolley with its hoist drum and cab, the ropes and the hook block
    yel = make_mat(lin('#d0a630'), 'ny_yel', 'paint', k_age=1.3); yeld = K.mat('ny_yeld', '#8a6c12', 'paint')
    for x in (9.0, 63.0):
        A.bx(K, x - 1.6, 28.0, 5.25, x + 1.6, 48.0, 6.6, yel, bevel=0.12)                              # the sill beam on the rails
        for y in (29.0, 47.0):
            for dx in (-0.8, 0.8): K.cyl((x + dx, y, 5.9), 0.55, 0.5, M.steeld, 'X', seg=14)
        for y in (31.0, 45.0):
            A.bx(K, x - 1.0, y - 1.0, 6.6, x + 1.0, y + 1.0, 32.0, yel, bevel=0.1)
            for z in range(10, 32, 5): A.bx(K, x - 1.05, y - 1.05, z, x + 1.05, y + 1.05, z + 0.18, yeld, bevel=0)
        for z0, z1 in ((7.0, 18.0), (18.0, 29.0)):                                                   # the leg bracing (X)
            K.rod((x, 31.6, z0), (x, 44.4, z1), 0.22, yel); K.rod((x, 44.4, z0), (x, 31.6, z1), 0.22, yel)
        A.bx(K, x - 0.6, 31.6, 17.6, x + 0.6, 44.4, 18.4, yel, bevel=0.05)
        ladder(K, (x + 1.25, 45.0, 6.6), (x + 1.25, 45.0, 32.0), M.dark, w=0.8, normal=(1 if x > 30 else -1, 0, 0), cage=True)
    for y in (31.0, 45.0):
        A.bx(K, 7.5, y - 1.2, 32.0, 64.5, y + 1.2, 35.0, yel, bevel=0.1)
        for x in range(10, 64, 3): A.bx(K, x - 0.1, y + (1.2 if y > 38 else -1.35), 32.2, x + 0.1, y + (1.35 if y > 38 else -1.2), 34.8, yeld, bevel=0)
        for x in (7.5, 64.5):
            for k in range(3): A.bx(K, x - 0.02, y - 1.2 + k * 0.8, 32.0, x + 0.02, y - 0.4 + k * 0.8, 35.0, M.blk if k % 2 else yel, bevel=0)
        A.bx(K, 7.5, y - 0.15, 35.0, 64.5, y + 0.15, 35.25, M.steel2, bevel=0)                         # the trolley's rail
    railing(K, [(8.0, 44.0), (64.0, 44.0)], 35.0, M.yel, h=1.0, step=3.0)
    A.bx(K, 32.6, 30.0, 35.2, 39.4, 46.0, 37.0, K.mat('ny_trolley', '#3d3c37', 'metal'), bevel=0.1)
    K.cyl((36.0, 38.0, 36.2), 1.3, 5.0, M.steel2, 'X', seg=20)
    A.bx(K, 33.0, 30.5, 32.6, 36.0, 33.0, 35.0, yel, bevel=0.08); A.bx(K, 33.3, 30.4, 33.4, 35.7, 30.5, 34.6, M.gl, bevel=0)   # the crane cab
    for dx in (-0.45, 0.45):
        for dy in (-0.45, 0.45): K.rod((36.0 + dx, 38.0 + dy, 35.2), (36.0 + dx * 0.6, 38.0 + dy * 0.6, 14.4), 0.05, M.dark)
    A.bx(K, 34.4, 36.4, 12.8, 37.6, 39.6, 14.6, yel, bevel=0.08); A.bx(K, 35.0, 37.0, 12.2, 37.0, 39.0, 12.8, M.steeld, bevel=0.03)
    torus(K, (36.0, 38.0, 10.9), 0.7, 0.2, M.steeld, seg=20, rseg=8, F=Matrix.Translation((36.0, 38.0, 10.9)) @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Translation((-36.0, -38.0, -10.9)))
    for k in range(4): A.bx(K, 34.4 + k * 0.8, 36.38, 13.0, 34.8 + k * 0.8, 36.42, 14.4, M.blk if k % 2 else yel, bevel=0)
    A.flood(K, M, (20.0, 45.8, 31.6), (0, 1, 0), 0.8); A.flood(K, M, (52.0, 45.8, 31.6), (0, 1, 0), 0.8)
    # stores on the left pier: crates (olive and tan, banded) on pallets, a tarp over one, a coil of rope, drums
    for (x, y, h) in ((5.0, 22.0, 5.0), (10.0, 22.0, 4.0), (5.0, 28.0, 4.0), (5.0, 48.0, 5.0), (10.0, 52.0, 3.0)):
        col = '#4b4d3a' if (int(x) + int(y)) % 3 else '#5a4a32'
        A.bx(K, x - 0.1, y - 0.1, 5.0, x + 4.1, y + 4.1, 5.4, K.mat('ny_pallet', '#6a5238', 'wood'), bevel=0.03)
        crate(K, (x + 2.0, y + 2.0, 5.4), (3.9, 3.9, h - 0.4), K.mat('ny_crate' + col, col, 'paint', k_age=1.5), M.steeld, rz=rnd.uniform(-0.05, 0.05))
    tarp = K.mat('ny_tarp', '#5c6248', 'cloth')
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((7.0, 50.0, 8.2)) @ Matrix.Diagonal((5.0, 5.4, 6.6, 1)))
    o = K._obj(bm, 'tarp', tarp, bevel=0); sd = o.modifiers.new('sub', 'SUBSURF'); sd.levels = 2; sd.render_levels = 2
    torus(K, (13.0, 30.0, 5.35), 1.0, 0.35, K.mat('ny_rope', '#8a7a58', 'cloth'), seg=28, rseg=8)
    torus(K, (13.0, 30.0, 5.95), 0.8, 0.32, K.mat('ny_rope', '#8a7a58', 'cloth'), seg=28, rseg=8)
    for (x, y) in ((12.5, 60.0), (14.2, 60.6), (13.2, 62.2)): drum(K, (x, y, 5.0), K.mat('al_drum', '#3d5a74', 'paint'), M.dark, r=0.75, h=2.3)
    # the fuel tank on the right pier: a bund, the tank, banded, the blue platform with a rail, a ladder, the fuel line to a
    # hose reel at the pier's edge; a fire point
    K.cyl((63.0, 60.0, 5.4), 5.6, 0.8, M.cap, 'Z', seg=56)
    tk = make_mat(lin('#8c9294'), 'ny_tank', 'paint', k_age=1.5)
    K.cyl((63.0, 60.0, 9.6), 4.5, 8.6, tk, 'Z', seg=56); sphere(K, (63.0, 60.0, 13.9), 4.5, tk, seg=56, rings=24, scale=(1, 1, 0.14))
    for z in (7.4, 10.4, 12.8): K.cyl((63.0, 60.0, z), 4.56, 0.16, M.steeld, 'Z', seg=56, bevel=0)
    A.bx(K, 59.0, 58.0, 14.0, 67.0, 62.0, 14.6, M.blue, bevel=0.05)
    railing(K, [(59.2, 61.8), (66.8, 61.8), (66.8, 58.2)], 14.6, M.yel, h=1.0, step=2.4)
    ladder(K, (67.65, 60.0, 5.6), (67.65, 60.0, 14.6), M.dark, w=0.8, normal=(1, 0, 0), cage=True)
    pipe_run(K, [(58.4, 62.0, 6.4), (56.0, 64.0, 6.4), (56.0, 66.0, 6.4)], 0.25, M.steel2, flange=M.steeld)
    handwheel(K, (57.0, 63.2, 7.2), 0.45, M.red, 'Z')
    torus(K, (56.0, 67.6, 6.8), 0.9, 0.3, M.rub, seg=24, rseg=8, F=Matrix.Translation((56.0, 67.6, 6.8)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Translation((-56.0, -67.6, -6.8)))
    A.bx(K, 55.6, 66.4, 5.0, 56.6, 68.8, 6.0, M.steeld, bevel=0.03)
    A.mdecal(K, hazard_rgba(), 'ny_haz', (63.0 + 4.55 * 0.7, 60.0 + 4.55 * 0.7, 9.0), (0.7, 0.7, 0), 1.3)
    red = K.mat('hp_red', '#a02a22', 'paint')
    A.bx(K, 68.0, 44.0, 5.0, 69.4, 45.6, 8.4, red, bevel=0.06); A.bx(K, 69.4, 44.3, 5.6, 69.5, 45.3, 7.8, M.white, bevel=0)
    # life-ring posts on the piers' edges, lamp posts along the quay, the pier-head lights (the game's, blue-white)
    orange = K.mat('ny_ring', '#e0601a', 'paint')
    for (x, y, a) in ((17.0, 46.0, 0.0), (55.0, 32.0, 0.0), (36.0, 17.4, math.pi / 2)):
        A.bx(K, x - 0.15, y - 0.15, 5.0, x + 0.15, y + 0.15, 8.0, M.galv, bevel=0)
        torus(K, (x, y, 7.4), 0.9, 0.28, orange, seg=24, rseg=8, F=Matrix.Translation((x, y, 7.4)) @ Matrix.Rotation(math.pi / 2, 4, 'Y' if a == 0 else 'X') @ Matrix.Translation((-x, -y, -7.4)))
    for (x, y, arm) in ((13.0, 64.0, (1, 0)), (59.0, 40.0, (-1, 0)), (8.0, 12.0, (0, 1)), (60.0, 12.0, (0, 1))):
        lamp_post(K, M, x, y, h=6.0, z=5.0, arm=arm)
    lb = glow(K.mat('ny_navlt', '#cfe0f4', 'paint'), '#9fc4f0', 4.0)
    for x in (5.0, 67.0):
        K.cyl((x, 67.0, 5.6), 1.2, 1.2, M.cap, 'Z', seg=20)
        K.cyl((x, 67.0, 7.4), 0.6, 2.6, M.white, 'Z', seg=16)
        K.cyl((x, 67.0, 9.3), 0.75, 1.2, lb, 'Z', seg=16, bevel=0); K.cyl((x, 67.0, 10.1), 0.85, 0.35, M.steeld, 'Z', seg=16, r2=0.3)
    return K.objs
DETAIL['allies_navyard'] = detail_allies_navyard
