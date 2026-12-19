"""Detail kit for the Phase 2.4 portrait quality pass (the studio's own portrait models; offline only, never in the game).
Additions on top of kit.py, kept in their own module so kit.py's helpers stay exactly as other models use them:

  sloft    a smooth lofted body (Catmull-Rom between key sections, super-ellipse cross-sections, smooth shading): fuselages,
           nacelles, canopies, rockets, without the flat-faceted look of kit.loft
  section  the interpolated key section at a given x (for canopy frames, bands, seams that follow a lofted body)
  band     a thin ring that follows a lofted body at x (canopy bows, panel joints, rocket bands)
  strut    a cylinder between two points; ram: a hydraulic ram (barrel, chrome rod, end eyes) between two points
  tube     a pipe along a polyline (hydraulic lines, hand rails, exhausts)
  plate    an applique plate with bolts round its edge; seam: a recessed joint line; weld: a bead of weld along a line
  rotor_hd a main rotor with a mast, swashplate, pitch links, blade grips and dampers, tapered blades with tip caps
  gear_wheel an aircraft wheel (tyre, hub, brake)
Design units as in kit.py: x forward, +y left, z up.
"""
import math
import bmesh
from mathutils import Vector, Matrix


def _cr(p0, p1, p2, p3, t):
    t2, t3 = t * t, t * t * t
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)


def _samples(keys, sub):
    keys = [tuple(list(k) + [2.0] * (6 - len(k))) for k in keys]
    out = []
    for i in range(len(keys) - 1):
        k0 = keys[max(0, i - 1)]; k1 = keys[i]; k2 = keys[i + 1]; k3 = keys[min(len(keys) - 1, i + 2)]
        for j in range(sub):
            t = j / sub
            out.append(tuple(_cr(k0[c], k1[c], k2[c], k3[c], t) for c in range(6)))
    out.append(keys[-1])
    return out


def section(keys, x, sub=24):
    """The lofted body's section (x, cz, ry, rt, rb, pe) nearest x."""
    ss = _samples(keys, sub)
    return min(ss, key=lambda s: abs(s[0] - x))


def _ring(s, n, grow=0.0, half=None):
    x, cz, ry, rt, rb, pe = s
    e = 2.0 / max(pe, 0.5); pts = []
    for k in range(n):
        t = 2 * math.pi * k / n; c, sn = math.cos(t), math.sin(t)
        y = (ry + grow) * math.copysign(abs(c) ** e, c)
        z = cz + ((rt if sn >= 0 else rb) + grow) * math.copysign(abs(sn) ** e, sn)
        pts.append((x, y, z))
    return pts


def sloft(P, keys, mi, n=32, sub=4, F=None, caps=True, grow=0.0, smooth=True):
    """A smooth body through key sections [(x, cz, ry, rt, rb[, pe]), ...] (pe: the cross-section's super-ellipse power, 2 an
    ellipse, 3..5 a rounded box). Catmull-Rom between keys (sub samples each), n points round; shaded smooth."""
    bm = P.bm; ss = _samples(keys, sub)
    rings = []
    for s in ss:
        pts = _ring(s, n, grow)
        if F is not None: pts = [tuple(F @ Vector(p)) for p in pts]
        rings.append([bm.verts.new(p) for p in pts])
    faces = []
    for a, b in zip(rings, rings[1:]):
        for k in range(n):
            faces.append(bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k])))
    if caps:
        faces.append(bm.faces.new(rings[0][::-1])); faces.append(bm.faces.new(rings[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    p = __import__('random').random()
    for f in faces: f.material_index = mi; f.smooth = smooth; f[P.pl] = p
    if caps:
        faces[-1].smooth = faces[-2].smooth = False
    return faces


def band(P, keys, x, w, mi, grow=0.25, n=32, F=None):
    """A thin ring round a lofted body at x, w long (x - w/2 .. x + w/2), standing grow proud of it."""
    s0 = section(keys, x - w / 2); s1 = section(keys, x + w / 2)
    s0 = (x - w / 2,) + s0[1:]; s1 = (x + w / 2,) + s1[1:]
    sloft(P, [s0, s1], mi, n=n, sub=1, F=F, grow=grow, smooth=True)


def strut(P, a, b, r, mi, seg=12, r2=None):
    a, b = Vector(a), Vector(b); d = b - a
    F = Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    P.cyl((0, 0, 0), r, d.length, mi, 'Z', seg=seg, F=F, r2=r2)


def ram(P, M, a, b, r=0.9, ext=0.5):
    """A hydraulic ram from a (its barrel's end) to b (the rod's eye): the barrel, the chrome rod, eyes at both ends."""
    a, b = Vector(a), Vector(b); m = a.lerp(b, ext)
    strut(P, a, m, r, M.PARK, seg=16); strut(P, m - (b - a).normalized() * 0.4, b, r * 0.55, M.CHROME, seg=12)
    strut(P, m - (b - a).normalized() * 0.5, m + (b - a).normalized() * 0.3, r * 1.18, M.DK, seg=16)   # the gland
    for p in (a, b): P.cyl(tuple(p), r * 1.05, r * 1.6, M.DK, 'Y', seg=12)


def tube(P, pts, r, mi, seg=10):
    for a, b in zip(pts, pts[1:]): strut(P, a, b, r, mi, seg=seg)
    for p in pts[1:-1]: P.cyl(tuple(p), r * 1.02, r * 2.04, mi, 'Z', seg=seg)   # (a joint, hides the mitre)


def plate(P, M, c, size, mi, F=None, rz=0.0, ry=0.0, rx=0.0, nb=(4, 2), br=0.32, axis='Z'):
    """An applique plate: a box with a row of bolt heads round its face (its +z face by default; axis 'Y' / '-Y' for a side)."""
    x, y, z = c; lx, ly, lz = size
    P.box(c, size, mi, rz=rz, ry=ry, rx=rx, F=F)
    R = Matrix.Translation(Vector(c)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X')
    if F is not None: R = F @ R
    nx, ny = nb
    if axis == 'Z':
        pts = [((i / (nx - 1) - 0.5) * (lx - 1.2), s * (ly / 2 - 0.6), lz / 2 + 0.12) for i in range(nx) for s in (1, -1)]
        if ny > 2: pts += [(s * (lx / 2 - 0.6), (j / (ny - 1) - 0.5) * (ly - 1.2), lz / 2 + 0.12) for j in range(1, ny - 1) for s in (1, -1)]
        for p in pts: P.cyl(p, br, 0.4, M.DK, 'Z', seg=8, F=R)
    else:
        sg = 1 if axis == 'Y' else -1
        pts = [((i / (nx - 1) - 0.5) * (lx - 1.2), sg * (ly / 2 + 0.12), s * (lz / 2 - 0.6)) for i in range(nx) for s in (1, -1)]
        for p in pts: P.cyl(p, br, 0.4, M.DK, 'Y', seg=8, F=R)


def seam(P, M, a, b, w=0.35, d=0.22, mi=None):
    """A panel joint: a thin dark strip laid from a to b."""
    a, b = Vector(a), Vector(b); dd = b - a
    F = Matrix.Translation((a + b) / 2) @ dd.to_track_quat('X', 'Z').to_matrix().to_4x4()
    P.box((0, 0, 0), (dd.length, w, d), mi if mi is not None else M.BLK, F=F)


def weld(P, M, a, b, r=0.28, step=0.55, mi=None):
    """A weld bead: small overlapping lumps from a to b."""
    a, b = Vector(a), Vector(b); n = max(2, int((b - a).length / step))
    for i in range(n + 1):
        p = a.lerp(b, i / n); P.cyl(tuple(p), r * (0.85 + 0.3 * ((i * 7) % 3) / 2), r * 1.4, mi if mi is not None else M.GREY, 'Z', seg=6)


def gear_wheel(P, M, c, r, w, axis='Y', s=1):
    x, y, z = c
    P.cyl(c, r, w, M.RUB, axis, seg=36)
    o = Vector((0, s * (w / 2 + 0.05), 0)) if axis == 'Y' else Vector((s * (w / 2 + 0.05), 0, 0))
    P.cyl(tuple(Vector(c) + o * 0.9), r * 0.6, 0.5, M.RIM, axis, seg=28)
    P.cyl(tuple(Vector(c) + o * 1.1), r * 0.36, 0.6, M.GMET, axis, seg=20)
    for k in range(5):
        a = k * 2 * math.pi / 5
        d = Vector((r * 0.47 * math.cos(a), 0, r * 0.47 * math.sin(a))) if axis == 'Y' else Vector((0, r * 0.47 * math.cos(a), r * 0.47 * math.sin(a)))
        P.cyl(tuple(Vector(c) + o * 1.15 + d), 0.22, 0.4, M.DK, axis, seg=6)


def rotor_hd(P, M, c, r, blades, chord=2.6, phase=0.2, droop=0.035, mast=4.0, mi=None, tip=None):
    """A main rotor, stopped: the mast and its fairing, a swashplate (two discs) with pitch links up to each blade's horn, a
    hub with blade grips, elastomeric dampers, and tapered blades (a thin aerofoil with a darker leading edge) with tip caps."""
    x, y, z = c
    P.cyl((x, y, z - mast / 2 - 0.6), 1.25, mast, M.GMET, 'Z', seg=20)                       # the mast
    P.cyl((x, y, z - mast + 0.2), 2.9, 0.7, M.DK, 'Z', seg=28); P.cyl((x, y, z - mast + 0.8), 2.5, 0.5, M.CHROME, 'Z', seg=28)   # swashplate
    P.cyl((x, y, z - 0.2), 2.0, 1.6, M.GMET, 'Z', seg=24); P.cyl((x, y, z + 0.9), 1.3, 1.2, M.DK, 'Z', seg=16)   # the hub and its cap
    P.cyl((x, y, z + 1.7), 0.7, 0.6, M.CHROME, 'Z', seg=12)
    for k in range(blades):
        a = phase + k * 2 * math.pi / blades
        F = Matrix.Translation((x, y, z)) @ Matrix.Rotation(a, 4, 'Z')
        Fd = F @ Matrix.Rotation(droop, 4, 'Y')
        P.box((2.4, 0, 0), (2.6, 1.6, 1.3), M.GMET, F=F)                                      # the hub arm
        P.box((4.6, 0, 0), (2.6, 1.9, 1.1), M.DK, F=F)                                        # the grip (cuff)
        for dz in (0.75, -0.75): P.cyl((4.0, 0, dz), 0.3, 0.3, M.CHROME, 'Z', seg=8, F=F)
        P.cyl((3.0, 1.6, 0.2), 0.45, 2.4, M.PARK, 'X', seg=10, F=F)                          # the lead-lag damper
        P.box((3.2, -1.3, -0.3), (0.6, 1.2, 0.4), M.DK, F=F)                                  # pitch horn
        # pitch link: from the swashplate's rim up to the horn
        hp = F @ Vector((3.2, -1.7, -0.3)); bp = Matrix.Translation((x, y, z - mast + 0.8)) @ Matrix.Rotation(a, 4, 'Z') @ Vector((2.4, -1.7, 0.3))
        strut(P, bp, hp, 0.2, M.CHROME, seg=6)
        # the blade: a thin aerofoil, tapering a little, a dark leading-edge strip, the tip cap
        L = r - 5.6; x0 = 5.6
        prof = [(0.0, 0.0), (0.18, 0.16), (0.5, 0.12), (1.0, 0.0)]                          # (chord fraction, half thickness)
        pts = []
        for xx in (x0, x0 + L):
            ch = chord if xx == x0 else chord * 0.86
            for (u, t) in prof:
                for sg in (1, -1): pts.append((xx, ch * 0.3 - u * ch, sg * t * 1.4))   # (leading edge at +y: turning anticlockwise)
        P.hull([tuple(Fd @ Vector(p)) for p in pts], mi if mi is not None else M.PARK)
        P.box((x0 + L / 2, chord * 0.28, 0.0), (L, 0.32, 0.36), M.GREY, F=Fd)               # leading-edge strip
        P.box((x0 + L - 1.2, -chord * 0.08, 0.02), (2.2, chord * 0.92, 0.46), tip if tip is not None else M.HAZ, F=Fd)   # tip band
        P.box((x0 + L + 0.2, -chord * 0.1, 0.0), (0.5, chord * 0.82, 0.34), M.DK, F=Fd)     # tip cap


def slab(P, quad, t, mi, inset=0.0):
    """A plate laid on a face: the quad (four corners, in order round it) and the same quad t out along its normal (the side
    away from the origin's centre is not assumed: the normal follows the corners' winding, right-handed)."""
    q = [Vector(p) for p in quad]; n = (q[1] - q[0]).cross(q[3] - q[0]).normalized()
    c = sum(q, Vector()) / 4
    if inset: q = [p + (c - p).normalized() * inset for p in q]
    P.hull([tuple(p) for p in q] + [tuple(p + n * t) for p in q], mi)
    return n


def bolt_line(P, M, a, b, n, axis, r=0.3, mi=None):
    a, b = Vector(a), Vector(b)
    for i in range(n): P.cyl(tuple(a.lerp(b, (i + 0.5) / n)), r, 0.4, mi if mi is not None else M.DK, axis, seg=8)


def smoke_rack(P, M, c, rz, n=3, F=None):
    """Smoke dischargers: a bracket and n short tubes angled up and out."""
    x, y, z = c
    R = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z')
    if F is not None: R = F @ R
    P.box((0, 0, 0), (2.6, 1.2 * n + 0.6, 0.8), M.DK, F=R)
    for i in range(n):
        Fi = R @ Matrix.Translation((0.6, (i - (n - 1) / 2) * 1.25, 0.9)) @ Matrix.Rotation(-0.7, 4, 'Y')
        P.cyl((0, 0, 0), 0.55, 2.4, M.GMET, 'X', seg=12, F=Fi); P.cyl((1.25, 0, 0), 0.42, 0.1, M.BLK, 'X', seg=10, F=Fi)


# ---- Phase 2.5 additions (helicopters): points on a lofted body, curved panels that follow it, faceted framed canopies ----
def surf(keys, x, ang, grow=0.0, F=None):
    """The point on a lofted body's surface at x, round angle ang (0 = +y side, pi/2 = top, pi = -y side, 3pi/2 = bottom)."""
    x_, cz, ry, rt, rb, pe = section(keys, x, sub=48)
    e = 2.0 / max(pe, 0.5); c, s = math.cos(ang), math.sin(ang)
    p = Vector((x, (ry + grow) * math.copysign(abs(c) ** e, c), cz + ((rt if s >= 0 else rb) + grow) * math.copysign(abs(s) ** e, s)))
    return F @ p if F is not None else p


def patch(P, keys, x0, x1, a0, a1, mi, grow=0.1, t=0.22, F=None, nx=8, na=8):
    """A curved panel laid on a lofted body: x0..x1 along it, a0..a1 round it, standing grow off the skin, t thick. Its edges
    are square, so the bevel and the edge shading draw a clean panel outline (team panels, access doors, armour)."""
    bm = P.bm
    def grid(g):
        return [[bm.verts.new(tuple(surf(keys, x0 + (x1 - x0) * i / nx, a0 + (a1 - a0) * j / na, g, F))) for j in range(na + 1)] for i in range(nx + 1)]
    o = grid(grow + t); n = grid(grow)
    faces = []
    for i in range(nx):
        for j in range(na):
            faces.append(bm.faces.new((o[i][j], o[i + 1][j], o[i + 1][j + 1], o[i][j + 1])))
            faces.append(bm.faces.new((n[i][j + 1], n[i + 1][j + 1], n[i + 1][j], n[i][j])))
    for i in range(nx):
        faces.append(bm.faces.new((n[i][0], n[i + 1][0], o[i + 1][0], o[i][0])))
        faces.append(bm.faces.new((o[i][na], o[i + 1][na], n[i + 1][na], n[i][na])))
    for j in range(na):
        faces.append(bm.faces.new((o[0][j], o[0][j + 1], n[0][j + 1], n[0][j])))
        faces.append(bm.faces.new((n[nx][j], n[nx][j + 1], o[nx][j + 1], o[nx][j])))
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    p = __import__('random').random()
    for f in faces: f.material_index = mi; f.smooth = True; f[P.pl] = p
    return faces


def seam_line(P, M, keys, x0, x1, ang, grow=0.04, w=0.32, h=0.16, mi=None, F=None, n=8):
    """A panel joint along a lofted body at a fixed angle, from x0 to x1 (short dark strips laid on the skin)."""
    pts = [surf(keys, x0 + (x1 - x0) * i / n, ang, grow, F) for i in range(n + 1)]
    for i, (a, b) in enumerate(zip(pts, pts[1:])):
        d = b - a; c = (a + b) / 2
        nrm = c - surf(keys, x0 + (x1 - x0) * (i + 0.5) / n, ang, grow - 1.0, F)
        X = d.normalized(); Z = (nrm - X * nrm.dot(X)).normalized(); Y = Z.cross(X)
        Fm = Matrix.Translation(c) @ Matrix((X, Y, Z)).transposed().to_4x4()
        P.box((0, 0, 0), (d.length + 0.1, w, h), mi if mi is not None else M.BLK, F=Fm)


def rivets(P, M, keys, x0, x1, ang, n, grow=0.08, r=0.16, mi=None, F=None):
    """A row of flush rivet heads along a lofted body at angle ang."""
    for i in range(n):
        p = surf(keys, x0 + (x1 - x0) * (i + 0.5) / n, ang, grow, F)
        P.cyl(tuple(p), r, 0.25, mi if mi is not None else M.GMET, 'Z', seg=6)


def canopy(P, M, stations, glass, frame, fr=0.22, rails=None, bows=None):
    """A faceted glazed canopy: stations [(x, [(y, z), ...]), ...], each a cross-section polygon (open at the sill: listed
    from one sill over the top to the other). The glass is the convex hull of each pair of stations (flat panes); frames run
    round every station (the bows) and along every polygon vertex (the rails), fr thick. rails / bows: indices to frame
    (default all)."""
    for (xa, pa), (xb, pb) in zip(stations, stations[1:]):
        P.hull([(xa, y, z) for (y, z) in pa] + [(xb, y, z) for (y, z) in pb], glass)
    for k, (x, poly) in enumerate(stations):
        if bows is not None and k not in bows: continue
        for (ya, za), (yb, zb) in zip(poly, poly[1:]): strut(P, (x, ya, za), (x, yb, zb), fr, frame, seg=6)
        for (y, z) in poly: P.cyl((x, y, z), fr * 1.15, fr * 2.3, frame, 'X', seg=8)
    nv = len(stations[0][1])
    for j in range(nv):
        if rails is not None and j not in rails: continue
        for (xa, pa), (xb, pb) in zip(stations, stations[1:]):
            strut(P, (xa,) + tuple(pa[j]), (xb,) + tuple(pb[j]), fr, frame, seg=6)


# ---- Phase 2.6 additions (fixed-wing aircraft, the Comanche's faceted body); new helpers only, nothing above changes -------
def _aero_half(u, t):
    """Half thickness of a symmetric aerofoil (NACA 4-digit form) at chord fraction u, t the thickness ratio."""
    u = min(max(u, 0.0), 1.0)
    return 5 * t * (0.2969 * math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4)


def wing(P, root, tip, mi, t=0.06, n=9, F=None, te=0.12):
    """A straight tapered wing panel: root and tip are (x_le, y, z, chord) (x forward: the leading edge at x_le, the trailing
    edge at x_le - chord); t: thickness / chord; te: the trailing edge's thickness (design units). One convex hull. Returns
    top(u, v, grow=0): the point on the upper skin at chord fraction u (0 leading edge .. 1 trailing edge), span fraction v
    (0 root .. 1 tip), for laying seams, panels and markings on it."""
    us = [0.5 * (1 - math.cos(math.pi * k / n)) for k in range(n + 1)]
    pts = []
    for (x0, y, z, c) in (root, tip):
        for u in us:
            h = max(_aero_half(u, t) * c, te / 2)
            pts += [(x0 - u * c, y, z + h), (x0 - u * c, y, z - h)]
    if F is not None: pts = [tuple(F @ Vector(p)) for p in pts]
    P.hull(pts, mi)
    def top(u, v, grow=0.0, side=1):
        x0 = root[0] + (tip[0] - root[0]) * v; y = root[1] + (tip[1] - root[1]) * v; z = root[2] + (tip[2] - root[2]) * v
        c = root[3] + (tip[3] - root[3]) * v; h = max(_aero_half(u, t) * c, te / 2)
        p = Vector((x0 - u * c, y, z + side * (h + grow)))
        return F @ p if F is not None else p
    return top


def wing_line(P, M, top, u0, v0, u1, v1, w=0.28, h=0.14, mi=None, n=6, side=1):
    """A panel joint (or a control surface's hinge line) on a wing's skin from (u0, v0) to (u1, v1)."""
    pts = [top(u0 + (u1 - u0) * i / n, v0 + (v1 - v0) * i / n, 0.02, side) for i in range(n + 1)]
    for a, b in zip(pts, pts[1:]):
        d = b - a; X = d.normalized(); Z = Vector((0, 0, side)); Z = (Z - X * Z.dot(X)).normalized(); Y = Z.cross(X)
        Fm = Matrix.Translation((a + b) / 2) @ Matrix((X, Y, Z)).transposed().to_4x4()
        P.box((0, 0, 0), (d.length + 0.08, w, h), mi if mi is not None else M.BLK, F=Fm)


def faceted(P, stations, mi, F=None):
    """A faceted (stealth) body: stations [(x, [(y, z), ...]), ...], each a closed convex cross-section polygon; each pair of
    neighbouring stations is one convex hull, so every facet stays flat and its edges crisp."""
    for (xa, pa), (xb, pb) in zip(stations, stations[1:]):
        pts = [(xa, y, z) for (y, z) in pa] + [(xb, y, z) for (y, z) in pb]
        if F is not None: pts = [tuple(F @ Vector(p)) for p in pts]
        P.hull(pts, mi)


def ring(P, c, ri, ro, w, mi, n=24, axis='Y', a0=0.0, F=None):
    """A thick ring (a duct, a fan shroud) round axis at c: inner radius ri, outer ro, w deep; n flat segments."""
    cx, cy, cz = c
    for k in range(n):
        pts = []
        for a in (a0 + 2 * math.pi * k / n, a0 + 2 * math.pi * (k + 1) / n):
            for r in (ri, ro):
                for d in (-w / 2, w / 2):
                    u, v = r * math.cos(a), r * math.sin(a)
                    pts.append((cx + u, cy + d, cz + v) if axis == 'Y' else (cx + d, cy + u, cz + v) if axis == 'X' else (cx + u, cy + v, cz + d))
        if F is not None: pts = [tuple(F @ Vector(p)) for p in pts]
        P.hull(pts, mi)


def nozzle(P, M, c, r, L, n=14, mi=None, F=None):
    """A jet engine's exhaust nozzle pointing aft (-x) from c: the turkey-feather petals round a dark throat, a burner can and
    flame holder rings deep inside, a heat-tinted shroud ring at the front."""
    x, y, z = c
    G = Matrix.Translation((x, y, z)) if F is None else F @ Matrix.Translation((x, y, z))
    P.cyl((0.4, 0, 0), r * 1.03, 1.2, M.GMET, 'X', seg=32, F=G)                                     # the shroud ring
    for k in range(n):
        a = 2 * math.pi * k / n
        R = G @ Matrix.Rotation(a, 4, 'X')
        sw = math.sin(math.pi / n) * 1.08
        pet = [(0, -r * sw, r * 0.98), (0, r * sw, r * 0.98), (-L, -r * 0.86 * sw, r * 0.86), (-L, r * 0.86 * sw, r * 0.86), (0, 0, r * 0.84), (-L, 0, r * 0.74)]
        P.hull([tuple(R @ Vector(p)) for p in pet], mi if mi is not None else M.GMET)
        P.box((-L * 0.5, 0, r * 0.97), (L * 0.9, 0.16, 0.14), M.BLK, F=R @ Matrix.Rotation(math.pi / n, 4, 'X'))   # the gap between petals
    P.cyl((-L * 0.5, 0, 0), r * 0.8, L * 1.0, M.BLK, 'X', seg=28, F=G)                              # the throat
    P.cyl((-L + 0.3, 0, 0), r * 0.42, 0.4, M.SOOT if hasattr(M, 'SOOT') else M.DK, 'X', seg=20, F=G)   # the flame holder
    P.cyl((-L + 0.2, 0, 0), r * 0.2, 0.6, M.GMET, 'X', seg=12, F=G)


def missile_hd(P, M, c, L, r, body, nose=None, band_mi=None, fins=(0.785, 2.356, 3.927, 5.498), canards=False, F=None, seeker=None):
    """A finned missile pointing forward (+x), its tail at c: a body, an ogive nose (a seeker window when seeker), a coloured
    band, tail fins (and small canards up front when canards)."""
    x, y, z = c
    G = Matrix.Translation((x, y, z)) if F is None else F @ Matrix.Translation((x, y, z))
    keys = [(0.0, 0, r * 0.9, r * 0.9, r * 0.9, 2), (0.6, 0, r, r, r, 2), (L * 0.8, 0, r, r, r, 2), (L * 0.93, 0, r * 0.62, r * 0.62, r * 0.62, 2), (L, 0, r * 0.12, r * 0.12, r * 0.12, 2)]
    sloft(P, keys, body, n=18, sub=3, F=G)
    if seeker is not None: P.cyl((L * 0.86, 0, 0), r * 0.82, L * 0.06, seeker, 'X', seg=18, F=G)
    if band_mi is not None: band(P, keys, L * 0.62, r * 1.2, band_mi, grow=0.04, n=18, F=G)
    band(P, keys, L * 0.3, 0.18, M.DK, grow=0.04, n=18, F=G)
    for a in fins:
        R = G @ Matrix.Rotation(a, 4, 'X')
        fin = [(0.1, -0.07, r * 0.9), (0.1, 0.07, r * 0.9), (L * 0.16, -0.07, r * 0.9), (L * 0.16, 0.07, r * 0.9), (0.3, -0.06, r * 2.6), (0.3, 0.06, r * 2.6), (0.9, -0.06, r * 2.6), (0.9, 0.06, r * 2.6)]
        P.hull([tuple(R @ Vector(p)) for p in fin], body)
        if canards:
            cn = [(L * 0.7, -0.06, r * 0.9), (L * 0.7, 0.06, r * 0.9), (L * 0.78, -0.06, r * 0.9), (L * 0.78, 0.06, r * 0.9), (L * 0.72, -0.05, r * 1.9), (L * 0.72, 0.05, r * 1.9), (L * 0.74, -0.05, r * 1.9), (L * 0.74, 0.05, r * 1.9)]
            P.hull([tuple(R @ Vector(p)) for p in cn], body)
    return keys
