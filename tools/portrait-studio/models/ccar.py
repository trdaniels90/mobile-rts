"""Soviet Command Carrier, HUD portrait design proof (not a model of record; awaiting the owner's approval).

Built by the portrait studio on the approved, locked Soviet wheeled APC (btr_hd.py on the RA2 branch, read-only): the
btr's eight-wheeled hull is kept whole, its gun mount (turret and barrel layers) is left out (the Command Carrier is
unarmed), and a command superstructure goes on the troop roof. Design units are btr_hd's: the roof at z 30 runs from x -40
to 24 (half width 15.6), the shoulder ledge at z 24 (half width 20.4).

Revision 1 (Phase 2.1): a low radio cabin, a mast stowed along the roof, a folded dish, three whips, a generator.
Revision 2 (Phase 2.2, the owner's list): a raised command compartment (clearly taller than the btr), a folding
communications dish on a hinged arm (raised, its empty travel cradle in front), several radio antennas and a raised
telescopic mast, external radio sets with their cables and antenna tuners, stowage bins on the ledges, a tarpaulin and
jerry cans on the rear deck, and Soviet markings (red bands, red stars on the compartment's sides). No weapon.
"""
import math
import bpy, bmesh
from mathutils import Vector, Matrix

R0 = 30.0          # the btr's troop roof
LEDGE, YL = 24.0, 20.4


def _idx(RH, name, default):
    for i, m in enumerate(RH.MATS):
        if m.name.startswith(name): return i
    return default


def star_image(name, n=256, red=(0.33, 0.011, 0.009)):
    """A five-pointed red star with a thin white edge (the Soviet marking), as a Blender image with alpha."""
    from PIL import Image, ImageDraw
    def pts(r1, r0, c):
        return [(c + math.cos(-math.pi / 2 + k * math.pi / 5) * (r1 if k % 2 == 0 else r0), c + math.sin(-math.pi / 2 + k * math.pi / 5) * (r1 if k % 2 == 0 else r0)) for k in range(10)]
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im); c = n / 2
    d.polygon(pts(n * 0.49, n * 0.19, c), fill=(235, 232, 222, 255))
    rs = tuple(round(255 * v ** (1 / 2.2)) for v in red)
    d.polygon(pts(n * 0.405, n * 0.155, c), fill=rs + (255,))
    im = im.transpose(Image.FLIP_TOP_BOTTOM)
    img = bpy.data.images.new(name, n, n, alpha=True)
    img.pixels = [v / 255 for p in im.getdata() for v in p]
    return img


def decal(img, name, at, rot, size, parent, rough=0.55):
    m = bpy.data.materials.new(name); m.use_nodes = True; m.blend_method = 'HASHED'
    N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']; t = N.new('ShaderNodeTexImage'); t.image = img
    L.new(t.outputs['Color'], b.inputs['Base Color']); L.new(t.outputs['Alpha'], b.inputs['Alpha']); b.inputs['Roughness'].default_value = rough
    bpy.ops.mesh.primitive_plane_add(size=1); o = bpy.context.active_object; o.name = name
    o.rotation_mode = 'XYZ'; o.rotation_euler = rot; o.scale = (size, size, 1); o.location = at; o.data.materials.append(m); o.parent = parent
    o.visible_diffuse = o.visible_glossy = o.visible_shadow = o.visible_transmission = o.visible_volume_scatter = False   # (a decal: seen, never an occluder)
    return o


def dish(P, c, r, depth, normal, mi, seg=36, rings=6, thick=0.5):
    """A parabolic dish shell (front and back faces, a closed rim), centred c, facing along normal, added to Part P.
    Returns its frame (local z: the axis)."""
    n = Vector(normal).normalized(); M = Matrix.Translation(Vector(c)) @ n.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    bm = P.bm; new = []
    def ring(i, off):
        rr = r * i / rings; z = depth * (rr / r) ** 2 - off
        vs = [bm.verts.new(M @ Vector((rr * math.cos(2 * math.pi * k / seg), rr * math.sin(2 * math.pi * k / seg), z))) for k in range(seg)]
        new.extend(vs); return vs
    cf = bm.verts.new(M @ Vector((0, 0, 0))); cb = bm.verts.new(M @ Vector((0, 0, -thick))); new += [cf, cb]
    F = [ring(i, 0) for i in range(1, rings + 1)]; Bk = [ring(i, thick) for i in range(1, rings + 1)]
    for k in range(seg):
        j = (k + 1) % seg
        bm.faces.new((cf, F[0][k], F[0][j])); bm.faces.new((cb, Bk[0][j], Bk[0][k]))
        for i in range(rings - 1):
            bm.faces.new((F[i][k], F[i + 1][k], F[i + 1][j], F[i][j])); bm.faces.new((Bk[i][k], Bk[i][j], Bk[i + 1][j], Bk[i + 1][k]))
        bm.faces.new((F[-1][k], Bk[-1][k], Bk[-1][j], F[-1][j]))
    P._tag(new, mi, smooth=True)
    return M


def build(RH, rev=2):
    """Hide the btr's gun mount, add the command superstructure (parented to the hull). Returns the new objects."""
    for k in [k for k in RH.PARTS if k != 'hull']:
        for o in RH.PARTS[k]: o.hide_render = True
    A, DK, TEAM, BLK, GL, RIM = 0, 1, 2, 7, 8, 9
    PARK = _idx(RH, 'parkerized_bt', 1); GMET = _idx(RH, 'gunmetal_bt', 1); AMB = _idx(RH, 'amber_bt', 6)
    if rev == 1:
        P = RH.Part('comms')
        P.box((-8, 0, R0 + 5), (40, 30, 10), A)
        P.hull([(14, -13, R0), (14, 13, R0), (20, -10, R0), (20, 10, R0), (14, -13, R0 + 8), (14, 13, R0 + 8)], A)
        P.box((-8, 0, R0 + 10.6), (36, 26, 1.2), GMET)
        P.box((-8, 15.2, R0 + 5), (34, 0.8, 3), TEAM); P.box((-8, -15.2, R0 + 5), (34, 0.8, 3), TEAM)
        for y in (-9, 9): P.box((15.5, y, R0 + 6), (0.6, 5, 2.4), GL)
        P.cyl((-22, 0, R0 + 13.5), 2.2, 30, GMET, axis='X')
        P.box((-36, 0, R0 + 13.5), (4, 6, 5), GMET); P.box((-6, 0, R0 + 12.2), (3, 5, 2.4), GMET)
        P.cyl((-26, 0, R0 + 15.5), 7.5, 1.4, RIM, axis='Z', seg=40)
        P.cyl((-26, 0, R0 + 16.6), 1.2, 3.5, GMET, axis='Z')
        for x, y in ((6, 12), (6, -12), (-22, 12)): P.cyl((x, y, R0 + 24), 0.45, 26, GMET, axis='Z', seg=8)
        P.box((-40, 0, R0 - 2), (10, 26, 8), A)
        for y in (-7, 0, 7): P.box((-45.2, y, R0 - 2), (0.6, 5, 5), BLK)
        P.cyl((-14, 17.5, R0 + 3), 3, 4, GMET, axis='Y'); P.cyl((-2, 17.5, R0 + 3), 3, 4, GMET, axis='Y')
        o = P.finish(bevel=0.5); o.parent = RH.hroot; return [o]

    P = RH.Part('command')
    # The raised command compartment: x -32..12 on the troop roof, 15 units tall, sides leaning in a little, a sloped front.
    X0, X1, Z1 = -32.0, 12.0, R0 + 15.0
    YB0, YB1 = 14.4, 13.0                                    # half width at its foot and at its roof
    P.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(X0, YB0, R0), (X1, YB0, R0), (X1, YB0, R0 + 5.0), (X1 - 5.0, YB1, Z1), (X0, YB1, Z1)]], A)
    P.hull([(x, s * y, z) for s in (1, -1) for (x, y, z) in [(X0 + 0.6, YB1 - 0.6, Z1), (X1 - 5.6, YB1 - 0.6, Z1), (X0 + 1.2, YB1 - 1.4, Z1 + 0.8), (X1 - 6.4, YB1 - 1.4, Z1 + 0.8)]], A)   # roof plate
    for s in (1, -1):                                         # the red band round the compartment, and its lower trim
        yb = lambda z: YB0 + (YB1 - YB0) * (z - R0) / (Z1 - R0)
        P.hull([(x, s * (yb(z) + 0.35), z) for x in (X0 + 0.8, X1 - 3.2) for z in (R0 + 10.6, R0 + 12.4)] + [(x, s * (yb(z) - 0.4), z) for x in (X0 + 0.8, X1 - 3.2) for z in (R0 + 10.6, R0 + 12.4)], TEAM)
        P.box(((X0 + X1) / 2, s * (YB0 + 0.2), R0 + 0.8), (X1 - X0, 0.6, 1.6), DK)
        for x in (1.0, 8.0):                                  # vision blocks in armoured surrounds
            P.box((x, s * (yb(R0 + 8.5) + 0.25), R0 + 8.5), (4.0, 0.8, 2.6), PARK); P.box((x, s * (yb(R0 + 8.5) + 0.6), R0 + 8.5), (3.2, 0.3, 1.8), GL)
    ang = -math.atan2(5.0, 10.0)                              # the sloped front: three armoured vision blocks, a hood over them
    for y in (-7.0, 0.0, 7.0):
        P.box((X1 - 2.0, y, R0 + 9.0), (1.2, 4.2, 2.4), PARK, ry=ang); P.box((X1 - 1.55, y, R0 + 9.2), (0.4, 3.2, 1.4), GL, ry=ang)
    P.box((X1 - 2.9, 0, R0 + 10.9), (1.4, 22.0, 0.7), PARK, ry=ang)
    # the rear door with hinges and a handle, grab rails, the commander's hatch with periscopes
    P.box((X0 - 0.3, 0, R0 + 6.8), (0.6, 10.0, 12.0), A); P.box((X0 - 0.7, 3.4, R0 + 6.8), (0.4, 1.2, 0.6), PARK)
    for z in (R0 + 2.4, R0 + 11.0): P.cyl((X0 - 0.7, -5.2, z), 0.5, 2.0, PARK, 'Z', seg=8)
    P.cyl((-4.0, 0, Z1 + 1.3), 4.0, 1.0, A, 'Z', seg=32); P.cyl((-4.0, 0, Z1 + 2.0), 3.4, 0.5, DK, 'Z', seg=32)
    for a in (0.6, 1.6, 2.6, -0.6, -1.6):
        P.box((-4.0 + 3.6 * math.cos(a), 3.6 * math.sin(a), Z1 + 1.9), (1.0, 1.6, 1.2), PARK, rz=a); P.box((-4.0 + 4.15 * math.cos(a), 4.15 * math.sin(a), Z1 + 1.9), (0.2, 1.1, 0.6), GL, rz=a)
    for s in (1, -1): P.cyl((-18.0, s * (YB1 + 0.2), Z1 - 1.2), 0.35, 10.0, PARK, 'X', seg=8)
    # external radio equipment: radio sets on the compartment's sides (knobs, connectors), cable runs up to the antennas
    for s in (1, -1):
        for (x, w) in ((-24.0, 7.0), (-15.5, 6.0)):
            y = s * (YB0 + 1.2); P.box((x, y, R0 + 3.0), (w, 2.4, 5.6), PARK); P.box((x, y + s * 1.25, R0 + 3.0), (w - 1.0, 0.2, 4.6), GMET)
            for k in range(3): P.cyl((x - w / 2 + 1.5 + k * 1.6, y + s * 1.45, R0 + 4.0), 0.35, 0.5, RIM, 'Y', seg=10)
            P.box((x + w / 2 - 1.2, y + s * 1.4, R0 + 1.6), (1.0, 0.4, 1.0), AMB)
        P.cyl((-20.0, s * (YB0 + 0.5), R0 + 9.8), 0.3, 26.0, BLK, 'X', seg=6)                            # cable run
        P.cyl((-31.5, s * (YB0 - 0.4), R0 + 7.0), 0.3, 6.0, BLK, 'Z', seg=6)
    # antennas: tuner boxes with insulators at the compartment's corners, whips of several lengths
    for (x, y, L) in ((X1 - 7.0, 11.0, 30.0), (X1 - 7.0, -11.0, 26.0), (X0 + 2.0, 11.6, 34.0), (X0 + 9.0, -11.6, 22.0)):
        P.box((x, y, Z1 + 1.0), (2.6, 2.6, 2.0), PARK); P.cyl((x, y, Z1 + 2.8), 0.8, 1.6, 5, 'Z', seg=10)
        P.cyl((x, y, Z1 + 3.6 + L / 2), 0.3, L, PARK, 'Z', seg=6)
    # the telescopic mast, raised part way at the compartment's rear right, a cross dipole at its head
    MX, MY = X0 + 3.0, -8.0
    P.box((MX, MY, Z1 + 1.4), (4.0, 4.0, 2.8), PARK)
    for k, (r, l) in enumerate(((1.3, 9.0), (1.0, 9.0), (0.75, 9.0))):
        P.cyl((MX, MY, Z1 + 2.8 + 9.0 * k + l / 2), r, l, GMET if k % 2 == 0 else PARK, 'Z', seg=12)
        P.cyl((MX, MY, Z1 + 2.8 + 9.0 * (k + 1)), r + 0.35, 0.6, PARK, 'Z', seg=12)
    TOP = Z1 + 2.8 + 27.0
    P.cyl((MX, MY, TOP + 0.6), 0.5, 1.2, PARK, 'Z', seg=8)
    for a in (0.0, math.pi / 2): P.cyl((MX, MY, TOP + 1.0), 0.22, 12.0, RIM, 'X', seg=6, F=Matrix.Translation((MX, MY, 0)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Translation((-MX, -MY, 0)))
    # the folding dish: a hinge block, a two-link arm raised to about 50 degrees, the dish facing up and to the rear left,
    # a feed horn on three struts; in front of it, the empty travel cradle it folds down into
    HX, HY = -14.0, 5.0
    P.box((HX, HY, Z1 + 1.4), (5.0, 5.0, 2.0), PARK); P.cyl((HX, HY, Z1 + 3.0), 1.4, 6.0, GMET, 'Y', seg=16)
    arm = Vector((-math.cos(math.radians(50)), 0.0, math.sin(math.radians(50))))
    a0 = Vector((HX, HY, Z1 + 3.0)); a1 = a0 + arm * 10.0
    for y in (-1.6, 1.6):
        mid = (a0 + a1) / 2 + Vector((0, y, 0))
        P.box(tuple(mid), (10.4, 0.8, 1.4), GMET, ry=math.radians(50))
    P.cyl(tuple(a1), 1.1, 4.4, PARK, 'Y', seg=14)
    n = Vector((-0.55, 0.35, 0.76)).normalized(); dc = a1 + n * 2.4
    M = dish(P, tuple(dc), 10.5, 3.2, n, 9, seg=40, rings=7, thick=0.45)
    q_ = n.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    P.cyl((0, 0, 0), 2.2, 2.0, PARK, 'Z', F=Matrix.Translation(a1 + n * 1.2) @ q_)                   # the dish's mount boss
    for k in range(3):
        a = k * 2 * math.pi / 3 + 0.3
        p0 = M @ Vector((8.6 * math.cos(a), 8.6 * math.sin(a), 3.2 * (8.6 / 10.5) ** 2)); p1 = M @ Vector((0, 0, 9.8))
        d = p1 - p0; c = (p0 + p1) / 2
        q = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        P.cyl((0, 0, 0), 0.22, d.length, PARK, 'Z', seg=6, F=Matrix.Translation(c) @ q)
    P.cyl((0, 0, 0), 0.9, 2.4, GMET, 'Z', seg=12, F=Matrix.Translation(M @ Vector((0, 0, 10.6))) @ q_)   # feed horn
    for y in (-3.5, 3.5): P.box((4.0, HY + y, Z1 + 1.6), (3.0, 1.0, 2.4), PARK)   # the dish's empty travel cradle
    P.box((4.0, HY, Z1 + 0.6), (3.6, 8.0, 0.6), PARK)
    # stowage: bins on both shoulder ledges (lids, latches), a tarpaulin roll and jerry cans on the rear deck
    for s in (1, -1):
        for (x, w) in ((-28.0, 12.0), (-12.0, 14.0), (8.0, 10.0)):
            y = s * (YL - 2.4)
            P.box((x, y, LEDGE + 2.6), (w, 4.2, 5.2), A); P.box((x, y, LEDGE + 5.4), (w + 0.4, 4.6, 0.5), DK)
            for dx in (-w / 3, w / 3): P.box((x + dx, y + s * 2.2, LEDGE + 4.4), (0.8, 0.4, 1.2), PARK)
    P.cyl((-37.0, 0, R0 + 2.6), 2.6, 26.0, 0, 'Y', seg=20)                     # tarpaulin roll (armour tone)
    for y in (-11.0, 11.0): P.cyl((-37.0, y, R0 + 2.6), 2.8, 1.0, BLK, 'Y', seg=20)
    for y in (-6.0, 6.0):
        P.box((-41.0, y, R0 + 3.5), (3.0, 4.4, 7.0), A); P.box((-41.0, y, R0 + 7.4), (1.0, 2.0, 0.8), PARK)
    o = P.finish(bevel=0.45); o.parent = RH.hroot
    # Soviet markings: a red star with a white edge on each side of the compartment
    star = star_image('ccar_star')
    out = [o]
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
    for s in (1, -1):   # placed on the wall where a ray meets it, square to its surface, the star upright
        ok, hit, nrm, _ = o.ray_cast(Vector((-7.0, s * 40.0, R0 + 6.6)), Vector((0, -s, 0)), depsgraph=dg)
        if not ok: continue
        out.append(decal(star, 'ccar_star_%d' % s, tuple(hit + nrm * 0.12), nrm.to_track_quat('Z', 'Y').to_euler(), 7.0, RH.hroot))
    return out
