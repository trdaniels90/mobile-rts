"""Naval kit for the studio's own ship portraits (Phase 2.7, agent I). Offline only: the portrait models never go into the game.
Built on kit.py / dkit.py (read, never changed) and the RA2 branch's rh_vehicle.py (Part, pbr, MATS).

The studio's water, defined once here for every naval subject (owner, Phase 2.7: ships are shown afloat, not as museum models):
  water()   a modest patch of calm, dark water under the hull: an ellipse a little larger than the ship, subtle wind ripples
            and a faint swell, glossy (it reflects the ship and the studio's dome), its rim fading out to the faction backdrop
            so it always sits inside the frame. It is never part of the camera's fit (studio.py frames the ship alone) and
            casts no shadow.
  foam()    a thin broken ring of foam where the hull meets the water (more at the bow and the stern)
The hull's wet boot-top (a dark, glossier band just above the waterline) is part of hull().

Ships:
  hull()    a lofted steel ship's hull: a fine bow with a raked stem and flare, parallel midbody, a transom stern, a round bilge
            below the waterline, sheer toward the bow; the boot-top, a band in the side's colour under the deck edge and a
            non-skid deck. Returns a Hull with deck_z(x), half(x, z) (the half-breadth) and edge(x0, x1) (points on the deck edge).
  fittings: railing, stanchions, bollards, cleat, capstan, anchor, life raft canisters, life ring, ventilators, door, ladder,
            portholes, window band, searchlight, lattice mast, radar dish / array, whip aerials, rigid inflatable boat on davits.
Design units as kit.py: x forward (the bow), +y the ship's port (left) side, z up, the waterline at z 0.
"""
import math, os, random
import bpy, bmesh
from mathutils import Vector, Matrix
import rh_vehicle as RH
from rh_vehicle import pbr, ST
from dkit import strut, tube, ring

_rng = random.Random(27)


def lin(h): return tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5))


def add_mat(name, *a, **k):
    RH.MATS.append(pbr(name, *a, **k)); return len(RH.MATS) - 1


def ship_mats(M, faction):
    """The naval finish (the game's SHIP colours, models.js): haze-grey hull steel, the darker hull grey, the light deckhouse
    paint, the non-skid deck, the boot-top (wet: darker and glossier), weathering (rust streaks), and the side's colours."""
    M.HULL = add_mat('nav_hull', tuple(v * 0.78 for v in lin('#5d656b')), 0.42, 0.5, edge=ST['edge'] * 0.75, dark=ST['dark'], mottle=ST['mottle'] * 1.2,
                     grain=ST['grain'], ao=ST['ao'], panel=0.1, grad=ST['grad'], wear=ST['wear'] * 0.5)
    M.HULLD = add_mat('nav_hulld', tuple(v * 0.8 for v in lin('#454c51')), 0.42, 0.52, edge=ST['edge'] * 0.7, dark=ST['dark'], mottle=ST['mottle'] * 1.2,
                      grain=ST['grain'], ao=ST['ao'], panel=0.1, grad=ST['grad'], wear=ST['wear'] * 0.5)
    M.HOUSE = add_mat('nav_house', tuple(v * 0.52 for v in lin('#d6d3c9')), 0.2, 0.55, edge=ST['edge'] * 0.6, dark=ST['dark'], mottle=ST['mottle'] * 0.9,
                      grain=ST['grain'] * 0.8, ao=ST['ao'], panel=0.07, grad=ST['grad'], wear=ST['wear'] * 0.35)
    M.HOUSED = add_mat('nav_housed', tuple(v * 0.5 for v in lin('#b9b6ac')), 0.2, 0.56, edge=ST['edge'] * 0.6, dark=ST['dark'], mottle=ST['mottle'] * 0.9,
                       grain=ST['grain'] * 0.8, ao=ST['ao'], panel=0.08, grad=ST['grad'], wear=ST['wear'] * 0.35)
    M.DECK = add_mat('nav_deck', tuple(v * 0.62 for v in lin('#8b8f86')), 0.05, 0.86, edge=ST['edge'] * 0.4, mottle=ST['mottle'] * 1.6, grain=ST['grain'] * 2.2,
                     ao=ST['ao'], panel=0.08)
    M.DECKD = add_mat('nav_deckd', tuple(v * 0.6 for v in lin('#74786f')), 0.05, 0.88, edge=ST['edge'] * 0.4, mottle=ST['mottle'] * 1.6, grain=ST['grain'] * 2.2,
                      ao=ST['ao'], panel=0.1)
    M.BOOT = add_mat('nav_boot', tuple(v * 0.7 for v in lin('#2e3438')), 0.3, 0.22, edge=ST['edge'] * 0.4, mottle=ST['mottle'] * 1.4, grain=ST['grain'], ao=ST['ao'])
    M.SOOTN = add_mat('nav_soot', (0.025, 0.022, 0.02), 0.3, 0.75, edge=ST['edge'] * 0.3, mottle=ST['mottle'] * 2.2, grain=ST['grain'] * 2, ao=ST['ao'])
    M.STREAK = add_mat('nav_streak', (0.085, 0.034, 0.014), 0.3, 0.7, mottle=ST['mottle'] * 2.2, grain=ST['grain'] * 2, ao=ST['ao'])
    M.HAZY = add_mat('nav_yellow', lin('#c9a227'), 0.1, 0.5, edge=ST['edge'] * 0.5, mottle=ST['mottle'] * 1.2, ao=ST['ao'], wear=ST['wear'] * 0.8)
    M.PAINTW = add_mat('nav_white', (0.5, 0.5, 0.48), 0.0, 0.6, mottle=ST['mottle'] * 1.5, grain=ST['grain'] * 1.5, ao=ST['ao'])
    M.ORANGE = add_mat('nav_orange', (0.62, 0.15, 0.02), 0.0, 0.55, edge=ST['edge'] * 0.4, mottle=ST['mottle'], ao=ST['ao'])
    M.ROPE = add_mat('nav_rope', (0.22, 0.17, 0.09), 0.0, 0.9, grain=ST['grain'] * 2, ao=ST['ao'])
    M.GLOWT = add_mat('nav_glow', (0.9, 0.82, 0.55), 0.0, 0.3, ao=0, emit=(0.95, 0.8, 0.45))
    M.GRNL = add_mat('nav_greenl', (0.03, 0.6, 0.12), 0.0, 0.3, ao=0, emit=(0.05, 0.85, 0.2))
    return M


# ---- The hull ----------------------------------------------------------------------------------------------------------
class Hull:
    pass


def hull(P, M, x0, x1, hw, deck, draft=4.0, bow=0.42, sheer=5.0, flare=0.14, transom=0.86, rake=0.55, q=2.6, nx=56,
         band=(3.4, 1.8), boot=2.2, deck_mi=None, side_mi=None, band_mi=None, box=False, well=None):
    """A ship's hull from the transom at x0 to the stem at x1 (at the deck), half-breadth hw at the deck amidships, deck height
    deck above the waterline (sheer more at the stem), draft below it. bow: the share of the length that narrows to the
    stem; flare: the deck's overhang of the waterline (more at the bow); rake: the stem's run forward per unit up.
    band: the side's colour from deck - band[0] to deck - band[1] (None: no band). box: a landing craft's square barge.
    well: (xa, xb, half-width, floor z, floor material): an open well deck sunk into the deck from xa to xb (a transport's
    vehicle deck), its inner walls in the hull's grey."""
    H = Hull(); L = x1 - x0
    deck_mi = M.DECK if deck_mi is None else deck_mi; side_mi = M.HULL if side_mi is None else side_mi
    band_mi = M.TEAMD if band_mi is None else band_mi
    def deck_z(x):
        s = min(1.0, max(0.0, (x - x0) / L)); return deck + sheer * max(0.0, (s - 0.45) / 0.55) ** 2
    zmax = deck + sheer
    def x_end(z): return x1 - rake * (zmax - z) if not box else x1
    def plan(s, z):   # the half-breadth's share at s along, height z
        if box:
            w = 1.0
            if s > 0.96: w = 1.0 - (s - 0.96) / 0.04 * 0.08
        else:
            k = max(0.0, (s - (1 - bow)) / bow)
            w = max(0.0, 1 - k ** 2.1) ** 0.62
            if s < 0.12: w *= transom + (1 - transom) * (3 * (s / 0.12) ** 2 - 2 * (s / 0.12) ** 3)
        if z < 0:   # the round bilge below the waterline (a V forward)
            kk = max(0.0, (s - (1 - bow)) / bow) if not box else 0.0
            qq = q * (1 - 0.55 * kk) if not box else 8.0
            w *= max(0.0, 1 - (-z / draft) ** qq) ** (1 / qq)
        else:
            kk = max(0.0, (s - (1 - bow)) / bow) if not box else 0.0
            fl = flare * (1 + 1.6 * kk) if not box else 0.02
            w *= 1 - fl * (1 - z / zmax)
        return w
    def half(x, z):
        xe = x_end(z); s = (x - x0) / (xe - x0)
        if s < 0 or s > 1: return 0.0
        return hw * plan(s, z)
    H.deck_z = deck_z; H.half = half; H.x0, H.x1 = x0, x1; H.x_end = x_end
    bm = P.bm
    rel = [-1.0, -0.82, -0.58, -0.3, -0.12, 0.0]           # (share of the draft, below the waterline)
    def levels(dz):
        zs = [r * draft for r in rel] + [boot * 0.5, boot]
        if band: zs += [dz - band[0], dz - band[1]]
        zs += [dz - 0.6, dz]
        out = []
        for z in zs:
            if not out or z > out[-1] + 0.05: out.append(z)
        return out
    nlev = len(levels(deck))
    rings = []; ss = [(i / nx) ** 1.0 for i in range(nx + 1)]
    # (more stations toward the bow, where the lines turn)
    ss = sorted(set([i / nx for i in range(nx + 1)] + [1 - bow * (j / 16) ** 1.5 for j in range(16)]
                    + ([(well[0] - x0) / L, (well[1] - x0) / L] if well else [])))
    ss = [v for v in ss if 0.0 <= v <= 1.0]
    for s in ss:
        xs = x0 + s * (x1 - x0); dz = deck_z(xs); zl = levels(dz)
        if len(zl) != nlev: zl = (zl + [zl[-1]] * nlev)[:nlev]
        port, stbd = [], []
        for z in zl:
            xe = x_end(z); x = x0 + s * (xe - x0); w = max(0.12, hw * plan(s, z))
            if z <= -draft + 1e-6: w = max(0.12, w * 0.15)
            port.append(Vector((x, w, z))); stbd.append(Vector((x, -w, z)))
        rings.append((port, stbd, zl))
    vr = []
    for port, stbd, zl in rings:
        vr.append(([bm.verts.new(p) for p in port], [bm.verts.new(p) for p in stbd], zl))
    faces = []; wells = []
    def tag(f, mi, smooth): f.material_index = mi; f.smooth = smooth; f[P.pl] = _rng.random() * 0.3; faces.append(f)
    for (pa, sa, za), (pb, sb, zb) in zip(vr, vr[1:]):
        for j in range(nlev - 1):
            zc = (za[j] + za[j + 1]) / 2; top = za[-1]
            mi = M.BOOT if zc < boot else band_mi if (band and top - band[0] - 0.01 < zc < top - band[1] + 0.01) else side_mi
            tag(bm.faces.new((pa[j], pb[j], pb[j + 1], pa[j + 1])), mi, True)
            tag(bm.faces.new((sa[j + 1], sb[j + 1], sb[j], sa[j])), mi, True)
        tag(bm.faces.new((pa[0], sa[0], sb[0], pb[0])), M.BOOT, True)                    # the keel
        xa_, xb_ = pa[-1].co.x, pb[-1].co.x
        if well and well[0] - 0.01 <= xa_ and xb_ <= well[1] + 0.01:   # the well: deck strips, inner walls, the floor
            wy, fz, fmi = well[2], well[3], well[4]
            ins = {}
            for key, (v, s_) in {'pa': (pa[-1], 1), 'pb': (pb[-1], 1), 'sa': (sa[-1], -1), 'sb': (sb[-1], -1)}.items():
                ins[key] = (bm.verts.new((v.co.x, s_ * wy, v.co.z)), bm.verts.new((v.co.x, s_ * wy, fz)))
            tag(bm.faces.new((pa[-1], pb[-1], ins['pb'][0], ins['pa'][0])), deck_mi, False)
            tag(bm.faces.new((ins['sa'][0], ins['sb'][0], sb[-1], sa[-1])), deck_mi, False)
            tag(bm.faces.new((ins['pa'][0], ins['pb'][0], ins['pb'][1], ins['pa'][1])), M.HULLD, False)
            tag(bm.faces.new((ins['sa'][1], ins['sb'][1], ins['sb'][0], ins['sa'][0])), M.HULLD, False)
            tag(bm.faces.new((ins['pa'][1], ins['pb'][1], ins['sb'][1], ins['sa'][1])), fmi, False)
            wells.append((xa_, xb_, ins))
        else:
            tag(bm.faces.new((pa[-1], pb[-1], sb[-1], sa[-1])), deck_mi, False)            # the deck
    if wells:   # the well's end walls (bulkheads), unless the well runs out to the stem or the transom
        (xa_, _, i0), (_, xb_, i1) = wells[0], wells[-1]
        if xa_ > x0 + 0.01: tag(bm.faces.new((i0['pa'][0], i0['pa'][1], i0['sa'][1], i0['sa'][0])), M.HULLD, False)
        if xb_ < x1 - 0.01: tag(bm.faces.new((i1['sb'][0], i1['sb'][1], i1['pb'][1], i1['pb'][0])), M.HULLD, False)
    # the transom and the stem's cap
    p0, s0, z0_ = vr[0]
    for j in range(nlev - 1):
        zc = (z0_[j] + z0_[j + 1]) / 2
        tag(bm.faces.new((p0[j + 1], s0[j + 1], s0[j], p0[j])), M.BOOT if zc < boot else side_mi, False)
    p1, s1, _ = vr[-1]
    for j in range(nlev - 1): tag(bm.faces.new((p1[j], s1[j], s1[j + 1], p1[j + 1])), side_mi, False)
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    def edge(xa, xb, n=24, inset=0.7, side=1):
        out = []
        for i in range(n + 1):
            x = xa + (xb - xa) * i / n; w = half(x, deck_z(x) - 0.01)
            out.append(Vector((x, side * max(0.0, w - inset), deck_z(x))))
        return out
    H.edge = edge
    H.draft = draft; H.boot = boot; H.hw = hw; H.deck = deck; H.box = box
    return H


def hull_seams(P, M, H, xs, z0=0.6, z1=None, t=0.14, w=0.22):
    """Plate butts down the hull's sides (thin dark strips following the hull's curve), and a strake seam along each side."""
    for x in xs:
        z1_ = (H.deck_z(x) - 0.5) if z1 is None else z1
        for sg in (1, -1):
            pts = []
            for k in range(7):
                z = z0 + (z1_ - z0) * k / 6; pts.append(Vector((x, sg * (H.half(x, z) + 0.04), z)))
            for a, b in zip(pts, pts[1:]):
                d = b - a; F = Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'X').to_matrix().to_4x4()
                P.box((0, 0, 0), (w, t, d.length + 0.05), M.BLK, F=F)


def strake(P, M, H, xa, xb, z, mi=None, t=0.3, h=0.35, n=30):
    """A strake (a rubbing strip or plating seam) along both sides at height z, from xa to xb."""
    for sg in (1, -1):
        pts = []
        for i in range(n + 1):
            x = xa + (xb - xa) * i / n; w = H.half(x, z)
            if w > 0.3: pts.append(Vector((x, sg * (w + t * 0.4), z)))
        for a, b in zip(pts, pts[1:]):
            d = b - a; F = Matrix.Translation((a + b) / 2) @ d.to_track_quat('X', 'Z').to_matrix().to_4x4()
            P.box((0, 0, 0), (d.length + 0.08, t, h), mi if mi is not None else M.HULLD, F=F)


def streaks(P, M, H, xs, side=1, top=None, length=(2.5, 6.0), seed=3):
    """Rust weeping from scuppers and hawse pipes: thin dark streaks a little proud of the hull side, running down."""
    r = random.Random(seed)
    for x in xs:
        zt = (H.deck_z(x) - 0.8) if top is None else top; L = r.uniform(*length); w = r.uniform(0.35, 0.7)
        zm = zt - L / 2
        P.box((x, side * (H.half(x, zm) + 0.06), zm), (w, 0.08, L), M.STREAK)
        for j in range(2):   # fainter, thinner runs beside it
            dx = r.uniform(-1.6, 1.6); L2 = L * r.uniform(0.35, 0.7); zm2 = zt - L2 / 2
            P.box((x + dx, side * (H.half(x + dx, zm2) + 0.05), zm2), (w * 0.4, 0.06, L2), M.STREAK)


# ---- The water ---------------------------------------------------------------------------------------------------------
SHEEN = {'allies': (0.03, 0.05, 0.085), 'soviets': (0.06, 0.048, 0.04), 'rebels': (0.06, 0.055, 0.04)}
WATER_TINT = {'allies': (0.010, 0.016, 0.022), 'soviets': (0.014, 0.014, 0.014), 'rebels': (0.016, 0.016, 0.012)}


def _water_mat(name, a, b, faction, fade=0.72, sheen_k=1.7):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links
    bs = N['Principled BSDF']
    bs.inputs['Base Color'].default_value = (*WATER_TINT.get(faction, WATER_TINT['allies']), 1)
    bs.inputs['Roughness'].default_value = 0.07; bs.inputs['IOR'].default_value = 1.333; bs.inputs['Metallic'].default_value = 0.0
    tc = N.new('ShaderNodeTexCoord')
    # the rim: an ellipse's radius 0 .. 1 from the object's coordinates; alpha fades from fade to 1 (smoothstep)
    mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / a, 1 / b, 0.0); L.new(tc.outputs['Object'], mp.inputs['Vector'])
    ln = N.new('ShaderNodeVectorMath'); ln.operation = 'LENGTH'; L.new(mp.outputs['Vector'], ln.inputs[0])
    # a soft wobble on the rim, so the patch's edge is not a perfect ellipse
    wn = N.new('ShaderNodeTexNoise'); wn.inputs['Scale'].default_value = 0.05; wn.inputs['Detail'].default_value = 2; L.new(tc.outputs['Object'], wn.inputs['Vector'])
    wb = N.new('ShaderNodeMath'); wb.operation = 'MULTIPLY_ADD'; wb.inputs[1].default_value = 0.16; wb.inputs[2].default_value = -0.08
    L.new(wn.outputs['Fac'], wb.inputs[0])
    rr = N.new('ShaderNodeMath'); rr.operation = 'ADD'; L.new(ln.outputs['Value'], rr.inputs[0]); L.new(wb.outputs[0], rr.inputs[1])
    al = N.new('ShaderNodeMapRange'); al.interpolation_type = 'SMOOTHSTEP'
    al.inputs['From Min'].default_value = fade; al.inputs['From Max'].default_value = 1.0
    al.inputs['To Min'].default_value = 1.0; al.inputs['To Max'].default_value = 0.0
    L.new(rr.outputs[0], al.inputs['Value']); L.new(al.outputs['Result'], bs.inputs['Alpha'])
    # ripples: a wind ripple stretched across the ship, a finer chop, and a faint swell ringing out from the hull
    m1 = N.new('ShaderNodeMapping'); m1.inputs['Scale'].default_value = (0.09, 0.26, 1.0); m1.inputs['Rotation'].default_value = (0, 0, 0.35)
    L.new(tc.outputs['Object'], m1.inputs['Vector'])
    n1 = N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 1.0; n1.inputs['Detail'].default_value = 3; n1.inputs['Roughness'].default_value = 0.5
    L.new(m1.outputs['Vector'], n1.inputs['Vector'])
    n2 = N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 0.5; n2.inputs['Detail'].default_value = 2; n2.inputs['Roughness'].default_value = 0.4
    L.new(tc.outputs['Object'], n2.inputs['Vector'])
    wv = N.new('ShaderNodeTexWave'); wv.wave_type = 'RINGS'; wv.inputs['Scale'].default_value = 0.018; wv.inputs['Distortion'].default_value = 3.0
    wv.inputs['Detail'].default_value = 1.5
    m3 = N.new('ShaderNodeMapping'); m3.inputs['Scale'].default_value = (1.0, 2.2, 1.0); L.new(tc.outputs['Object'], m3.inputs['Vector']); L.new(m3.outputs['Vector'], wv.inputs['Vector'])
    s1 = N.new('ShaderNodeMath'); s1.operation = 'MULTIPLY_ADD'; s1.inputs[1].default_value = 0.35; L.new(n2.outputs['Fac'], s1.inputs[0]); L.new(n1.outputs['Fac'], s1.inputs[2])
    s2 = N.new('ShaderNodeMath'); s2.operation = 'MULTIPLY_ADD'; s2.inputs[1].default_value = 0.22; L.new(wv.outputs['Fac'], s2.inputs[0]); L.new(s1.outputs[0], s2.inputs[2])
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.42; bp.inputs['Distance'].default_value = 0.6
    L.new(s2.outputs[0], bp.inputs['Height']); L.new(bp.outputs['Normal'], bs.inputs['Normal'])
    # the sky's sheen on the water: brighter where the ripples turn the surface away from the eye (a fresnel-like facing
    # term on the rippled normal), so the patch reads as water against the backdrop; strongest near the ship, gone at the rim
    lw = N.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = 0.5; L.new(bp.outputs['Normal'], lw.inputs['Normal'])
    fm = N.new('ShaderNodeMapRange'); fm.inputs['From Min'].default_value = 0.42; fm.inputs['From Max'].default_value = 0.96
    L.new(lw.outputs['Facing'], fm.inputs['Value'])
    fp = N.new('ShaderNodeMath'); fp.operation = 'POWER'; fp.inputs[1].default_value = 1.8; L.new(fm.outputs['Result'], fp.inputs[0])
    cf = N.new('ShaderNodeMapRange'); cf.inputs['From Min'].default_value = 0.15; cf.inputs['From Max'].default_value = 1.0
    cf.inputs['To Min'].default_value = 1.0; cf.inputs['To Max'].default_value = 0.2; L.new(rr.outputs[0], cf.inputs['Value'])
    es = N.new('ShaderNodeMath'); es.operation = 'MULTIPLY'; L.new(fp.outputs[0], es.inputs[0]); L.new(cf.outputs['Result'], es.inputs[1])
    es2 = N.new('ShaderNodeMath'); es2.operation = 'MULTIPLY_ADD'; es2.inputs[1].default_value = sheen_k; es2.inputs[2].default_value = 0.12 * sheen_k
    L.new(es.outputs[0], es2.inputs[0])
    es3 = N.new('ShaderNodeMath'); es3.operation = 'MULTIPLY'; L.new(es2.outputs[0], es3.inputs[0]); L.new(cf.outputs['Result'], es3.inputs[1])
    bs.inputs['Emission Color'].default_value = (*SHEEN.get(faction, SHEEN['allies']), 1)
    L.new(es3.outputs[0], bs.inputs['Emission Strength'])
    # a slight sheen variation (calm patches smoother)
    rm = N.new('ShaderNodeMapRange'); rm.inputs['To Min'].default_value = 0.04; rm.inputs['To Max'].default_value = 0.14
    L.new(n2.outputs['Fac'], rm.inputs['Value']); L.new(rm.outputs['Result'], bs.inputs['Roughness'])
    return m


def water(a, b, cx=0.0, faction='allies', fade=0.72, n=72, rings=36, sheen_k=1.7):
    """The studio's water: an ellipse (semi-axes a along the ship, b across, design units) at the waterline, centred at cx.
    Parented to the model's root (so it scales with the design units); not in RH.PARTS, so the camera frames the ship."""
    bm = bmesh.new(); c = bm.verts.new((cx, 0, 0)); prev = None
    rs = [((k + 1) / rings) ** 0.85 for k in range(rings)]
    grid = []
    for r in rs:
        grid.append([bm.verts.new((cx + a * r * math.cos(2 * math.pi * i / n), b * r * math.sin(2 * math.pi * i / n), 0.0)) for i in range(n)])
    for i in range(n): bm.faces.new((c, grid[0][i], grid[0][(i + 1) % n]))
    for g0, g1 in zip(grid, grid[1:]):
        for i in range(n): bm.faces.new((g0[i], g1[i], g1[(i + 1) % n], g0[(i + 1) % n]))
    for f in bm.faces: f.smooth = True
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    for f in bm.faces:
        if f.normal.z < 0: f.normal_flip()
    me = bpy.data.meshes.new('studio_water'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('studio_water', me); bpy.context.scene.collection.objects.link(o)
    me.materials.append(_water_mat('studio_water', a, b, faction, fade, sheen_k))
    o.location = (0, 0, 0); o.parent = RH.root   # (local coordinates: design units; afloat() centres the ellipse on cx)
    o.visible_shadow = False
    return o


def _foam_mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links
    bs = N['Principled BSDF']; bs.inputs['Base Color'].default_value = (0.5, 0.54, 0.55, 1); bs.inputs['Roughness'].default_value = 0.55
    uv = N.new('ShaderNodeUVMap'); sp = N.new('ShaderNodeSeparateXYZ'); L.new(uv.outputs['UV'], sp.inputs[0])
    tc = N.new('ShaderNodeTexCoord')
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 0.55; nz.inputs['Detail'].default_value = 6; nz.inputs['Roughness'].default_value = 0.65
    L.new(tc.outputs['Object'], nz.inputs['Vector'])
    mk = N.new('ShaderNodeMapRange'); mk.inputs['From Min'].default_value = 0.36; mk.inputs['From Max'].default_value = 0.6; L.new(nz.outputs['Fac'], mk.inputs['Value'])
    fall = N.new('ShaderNodeMath'); fall.operation = 'POWER'; fall.inputs[1].default_value = 1.6
    inv = N.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0; L.new(sp.outputs['Y'], inv.inputs[1]); L.new(inv.outputs[0], fall.inputs[0])
    st = N.new('ShaderNodeAttribute'); st.attribute_name = 'foam'; st.attribute_type = 'GEOMETRY'
    a1 = N.new('ShaderNodeMath'); a1.operation = 'MULTIPLY'; L.new(fall.outputs[0], a1.inputs[0]); L.new(mk.outputs['Result'], a1.inputs[1])
    a2 = N.new('ShaderNodeMath'); a2.operation = 'MULTIPLY'; L.new(a1.outputs[0], a2.inputs[0]); L.new(st.outputs['Fac'], a2.inputs[1])
    a3 = N.new('ShaderNodeMath'); a3.operation = 'MULTIPLY'; a3.inputs[1].default_value = 1.0; a3.use_clamp = True; L.new(a2.outputs[0], a3.inputs[0])
    L.new(a3.outputs[0], bs.inputs['Alpha'])
    return m


def foam(H, width=2.2, bow=2.2, stern=2.0, strength=0.8, n=90, outline=None):
    """A broken ring of foam on the water round the hull's waterline: width out from the hull, wider (x bow / x stern) at the
    ends. outline: [(x, y), ...] round the hull at the waterline (counter-clockwise from the stern's port corner) when the
    hull is not a hull() (the submarine's casing)."""
    if outline is None:
        xs = [H.x0 + (H.x1 - H.x0) * i / n for i in range(n + 1)]
        side = [(x, H.half(x, 0.0)) for x in xs if H.half(x, 0.0) > 0.05]
        xe = side[-1][0] + 0.6
        outline = [(x, y) for (x, y) in side] + [(xe, 0.0)] + [(x, -y) for (x, y) in reversed(side)] + [(H.x0 - 0.2, 0.0)]
    pts = [Vector((x, y, 0)) for (x, y) in outline]; m = len(pts)
    xa = min(p.x for p in pts); xb = max(p.x for p in pts)
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap'); fl = bm.faces.layers.float.new('foam')
    inner, outer, us = [], [], []; acc = 0.0
    for i, p in enumerate(pts):
        a, b = pts[i - 1], pts[(i + 1) % m]; t = (b - a); t.z = 0; t.normalize(); nrm = Vector((t.y, -t.x, 0))
        if nrm.dot(p - Vector(((xa + xb) / 2, 0, 0))) < 0: nrm = -nrm
        u = (p.x - xa) / (xb - xa)
        k = 1.0 + (bow - 1) * max(0.0, (u - 0.8) / 0.2) ** 1.5 + (stern - 1) * max(0.0, (0.12 - u) / 0.12)
        inner.append(bm.verts.new(p + nrm * 0.02 + Vector((0, 0, 0.05)))); outer.append(bm.verts.new(p + nrm * width * k + Vector((0, 0, 0.05))))
        if i: acc += (p - pts[i - 1]).length
        us.append(acc / 10.0)
    for i in range(m):
        j = (i + 1) % m
        f = bm.faces.new((inner[i], inner[j], outer[j], outer[i]))
        for lp, (u, v) in zip(f.loops, ((us[i], 0.0), (us[j], 0.0), (us[j], 1.0), (us[i], 1.0))): lp[uvl].uv = (u, v)
        f[fl] = strength; f.smooth = True
    me = bpy.data.meshes.new('studio_foam'); bm.normal_update(); bm.to_mesh(me); bm.free()
    for poly in me.polygons:
        if poly.normal.z < 0: poly.flip()
    o = bpy.data.objects.new('studio_foam', me); bpy.context.scene.collection.objects.link(o)
    me.materials.append(_foam_mat('studio_foam')); o.parent = RH.root; o.visible_shadow = False
    return o


def afloat(H, faction, a=None, b=None, cx=None, fade=0.72, foam_w=2.0, foam_k=(2.4, 2.0), outline=None, strength=0.8, sheen_k=1.7):
    """The water and the foam for a ship: the patch about 1.3 x its length and 3 x its beam, unless given. sheen_k: the water's
    sheen (reflections), 1.7 as every approved ship (Phase 2.8: opt-in, the submarine's a little stronger)."""
    L = H.x1 - H.x0
    a = a if a is not None else L * 0.66; b = b if b is not None else max(H.hw * 3.2, L * 0.34)
    cx = cx if cx is not None else (H.x0 + H.x1) / 2
    w = water(a, b, cx, faction, fade, sheen_k=sheen_k)
    mw = w.data
    if cx:   # (the ellipse in the material is centred on the object's origin: move the mesh's verts back, the object forward)
        mw.transform(Matrix.Translation((-cx, 0, 0))); w.location = (cx, 0, 0)
    f = foam(H, foam_w, *foam_k, strength=strength, outline=outline)
    return w, f


# ---- Fittings ----------------------------------------------------------------------------------------------------------
def railing(P, M, pts, h=2.6, step=3.6, r=0.13, mi=None, mid=True, ends=True):
    """Guard rails along a deck edge: stanchions every step along the polyline pts (deck points), a top rail and a middle
    rail (wire: thin)."""
    mi = M.HOUSED if mi is None else mi
    pts = [Vector(p) for p in pts]
    seg = [(a, b) for a, b in zip(pts, pts[1:]) if (b - a).length > 1e-4]
    total = sum((b - a).length for a, b in seg)
    n = max(1, int(total / step)); posts = []
    for i in range(n + 1):
        d = total * i / n; acc = 0.0
        for a, b in seg:
            l = (b - a).length
            if acc + l >= d - 1e-6: posts.append(a.lerp(b, (d - acc) / l)); break
            acc += l
    for p in posts: P.cyl(tuple(p + Vector((0, 0, h / 2))), r * 1.15, h, mi, 'Z', seg=6)
    for zz, rr in ((h, r), (h * 0.5, r * 0.7)) if mid else ((h, r),):
        lp = [p + Vector((0, 0, zz)) for p in posts]
        for a, b in zip(lp, lp[1:]): strut(P, a, b, rr, mi, seg=6)


def bollard(P, M, c, rz=0.0, r=0.8, h=1.6, mi=None):
    """A double bitt: two short posts with caps on a base plate."""
    x, y, z = c; mi = M.GMET if mi is None else mi
    R = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z')
    P.box((0, 0, 0.12), (r * 5.2, r * 2.4, 0.25), M.DK, F=R)
    for dx in (-r * 1.4, r * 1.4):
        P.cyl((dx, 0, h / 2 + 0.2), r, h, mi, 'Z', seg=14, F=R); P.cyl((dx, 0, h + 0.3), r * 1.25, 0.35, mi, 'Z', seg=14, F=R)


def cleat(P, M, c, rz=0.0, s=1.0):
    x, y, z = c; R = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z')
    P.box((0, 0, 0.35 * s), (0.6 * s, 0.6 * s, 0.7 * s), M.GMET, F=R); P.box((0, 0, 0.75 * s), (2.4 * s, 0.5 * s, 0.3 * s), M.GMET, F=R)


def capstan(P, M, c, r=1.4):
    x, y, z = c
    P.cyl((x, y, z + 0.2), r * 1.4, 0.4, M.DK, 'Z', seg=20)
    P.cyl((x, y, z + 1.0), r, 1.4, M.GMET, 'Z', seg=20, r2=r * 0.82)
    P.cyl((x, y, z + 1.8), r * 1.1, 0.3, M.GMET, 'Z', seg=20)
    for k in range(8):
        a = k * math.pi / 4; P.box((x + math.cos(a) * r * 0.9, y + math.sin(a) * r * 0.9, z + 1.0), (0.25, 0.25, 1.2), M.DK, rz=a)


def chain(P, M, a, b, r=0.32, mi=None):
    """An anchor chain along the deck from a to b: alternating links."""
    a, b = Vector(a), Vector(b); d = b - a; n = max(2, int(d.length / (r * 2.6)))
    for i in range(n):
        p = a.lerp(b, (i + 0.5) / n); rot = math.atan2(d.y, d.x)
        if i % 2: P.box(tuple(p), (r * 3.0, r * 0.6, r * 1.6), mi if mi is not None else M.GMET, rz=rot)
        else: P.box(tuple(p), (r * 3.0, r * 1.6, r * 0.6), mi if mi is not None else M.GMET, rz=rot)


def anchor(P, M, H, x, side=1, z=None, s=1.0):
    """A stockless anchor housed in its hawse pipe on the bow's side: the pipe's lip, the crown and flukes, the shank."""
    z = (H.deck_z(x) - 2.6 * s) if z is None else z
    w = H.half(x, z); y = side * (w + 0.25)
    P.cyl((x, y, z + 0.8 * s), 1.3 * s, 0.6, M.DK, 'Y', seg=16)                                     # the hawse lip
    P.cyl((x, y + side * 0.15, z + 0.8 * s), 0.9 * s, 0.5, M.BLK, 'Y', seg=16)
    P.box((x, y + side * 0.35, z - 0.6 * s), (0.6 * s, 0.5 * s, 2.6 * s), M.GMET)                     # the shank
    P.hull([(x - 1.6 * s, y + side * 0.25, z - 2.1 * s), (x + 1.6 * s, y + side * 0.25, z - 2.1 * s), (x, y + side * 0.25, z - 1.4 * s),
            (x - 1.6 * s, y + side * 0.75, z - 2.1 * s), (x + 1.6 * s, y + side * 0.75, z - 2.1 * s), (x, y + side * 0.75, z - 1.4 * s),
            (x - 1.2 * s, y + side * 0.5, z - 2.7 * s), (x + 1.2 * s, y + side * 0.5, z - 2.7 * s)], M.GMET)   # the crown and flukes


def raft(P, M, c, rz=0.0, L=3.6, r=1.0):
    """A life raft canister in its cradle: a white drum with two bands, the cradle's feet."""
    x, y, z = c; R = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z')
    P.box((0, 0, 0.35), (L * 0.8, r * 1.8, 0.4), M.DK, F=R)
    for dx in (-L * 0.3, L * 0.3): P.box((dx, 0, 0.6), (0.4, r * 1.9, 1.0), M.GMET, F=R)
    P.cyl((0, 0, r + 0.55), r, L, M.PAINTW, 'X', seg=18, F=R)
    for dx in (-L * 0.5, L * 0.5): P.cyl((dx, 0, r + 0.55), r * 0.86, 0.3, M.PAINTW, 'X', seg=18, F=R)
    for dx in (-L * 0.22, L * 0.22): P.cyl((dx, 0, r + 0.55), r * 1.04, 0.3, M.DK, 'X', seg=18, F=R)


def life_ring(P, M, c, side=1, r=0.9):
    x, y, z = c
    ring(P, (x, y, z), r * 0.55, r, 0.3, M.ORANGE, n=14, axis='Y')
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4; P.box((x + math.cos(a) * r * 0.78, y + side * 0.05, z + math.sin(a) * r * 0.78), (0.4, 0.34, 0.4), M.PAINTW, ry=-a)


def vent(P, M, c, r=0.8, h=1.8, mi=None, goose=False, rz=0.0):
    """A ventilator: a mushroom head on a short trunk, or a gooseneck (goose)."""
    x, y, z = c; mi = M.HOUSE if mi is None else mi
    P.cyl((x, y, z + h / 2), r * 0.7, h, mi, 'Z', seg=14)
    if goose:
        R = Matrix.Translation((x, y, z + h)) @ Matrix.Rotation(rz, 4, 'Z')
        P.cyl((0.3 * r, 0, 0.3 * r), r * 0.7, r * 1.2, mi, 'X', seg=14, F=R @ Matrix.Rotation(0.6, 4, 'Y'))
        P.cyl((r * 0.9, 0, -0.1), r * 0.62, 0.15, M.BLK, 'X', seg=14, F=R @ Matrix.Rotation(1.2, 4, 'Y'))
    else:
        P.cyl((x, y, z + h + 0.25), r * 1.25, 0.5, mi, 'Z', seg=16, r2=r * 0.9)
        P.cyl((x, y, z + h - 0.05), r * 1.18, 0.12, M.BLK, 'Z', seg=16)


def door(P, M, c, face, w=1.6, h=3.0, mi=None):
    """A watertight door on a wall facing face ('+x', '-x', '+y', '-y'): a raised frame, the leaf, its dogs, a coaming."""
    x, y, z = c; mi = M.HOUSED if mi is None else mi
    ax = {'+x': (1, 0), '-x': (-1, 0), '+y': (0, 1), '-y': (0, -1)}[face]
    if ax[0]:
        P.box((x + ax[0] * 0.1, y, z + h / 2 + 0.3), (0.3, w + 0.5, h + 0.5), M.DK)
        P.box((x + ax[0] * 0.25, y, z + h / 2 + 0.3), (0.2, w, h), mi)
        for dz in (0.5, h - 0.4): P.box((x + ax[0] * 0.4, y - w * 0.3, z + dz + 0.3), (0.2, 0.5, 0.18), M.GMET)
        P.box((x + ax[0] * 0.4, y + w * 0.33, z + h * 0.55), (0.24, 0.18, 0.7), M.GMET)
    else:
        P.box((x, y + ax[1] * 0.1, z + h / 2 + 0.3), (w + 0.5, 0.3, h + 0.5), M.DK)
        P.box((x, y + ax[1] * 0.25, z + h / 2 + 0.3), (w, 0.2, h), mi)
        for dz in (0.5, h - 0.4): P.box((x - w * 0.3, y + ax[1] * 0.4, z + dz + 0.3), (0.5, 0.2, 0.18), M.GMET)
        P.box((x + w * 0.33, y + ax[1] * 0.4, z + h * 0.55), (0.18, 0.24, 0.7), M.GMET)


def vladder(P, M, c, h, along='y', w=1.2, mi=None, off=0.3, face=1):
    """A vertical ladder on a wall: rails and rungs, its foot at c, h high; the wall runs along `along`, the ladder stands
    off it toward face."""
    x, y, z = c; mi = M.STEEL if mi is None else mi
    for s in (-1, 1):
        p = (x + (s * w / 2 if along == 'x' else face * off), y + (s * w / 2 if along == 'y' else face * off), z)
        P.cyl((p[0], p[1], z + h / 2), 0.1, h, mi, 'Z', seg=6)
    for k in range(int(h / 0.75)):
        zz = z + 0.4 + k * 0.75
        if along == 'y': strut(P, (x + face * off, y - w / 2, zz), (x + face * off, y + w / 2, zz), 0.07, mi, seg=5)
        else: strut(P, (x - w / 2, y + face * off, zz), (x + w / 2, y + face * off, zz), 0.07, mi, seg=5)


def portholes(P, M, pts, axis='Y', r=0.42):
    """Round scuttles: a dark glass disc in a bright rim, at each point (on a wall facing along axis)."""
    for p in pts:
        P.cyl(p, r * 1.35, 0.18, M.GMET, axis, seg=14); P.cyl(p, r, 0.24, M.GLASS, axis, seg=14)


def window_band(P, M, x, y0, y1, z0, z1, n, rake=0.0, face=1, frame=0.22):
    """A row of n bridge windows on a wall facing +x (face 1) or -x: panes from z0 to z1 between y0 and y1, the top leaning
    out by rake; mullions between them; a sun visor (eyebrow) over them."""
    dy = (y1 - y0) / n
    for k in range(n):
        ya, yb = y0 + k * dy + frame / 2, y0 + (k + 1) * dy - frame / 2
        P.hull([(x + face * 0.05, ya, z0), (x + face * 0.05, yb, z0), (x + face * (0.05 + rake), ya, z1), (x + face * (0.05 + rake), yb, z1),
                (x - face * 0.3, ya, z0), (x - face * 0.3, yb, z0), (x + face * (rake - 0.3), ya, z1), (x + face * (rake - 0.3), yb, z1)], M.GLASS)
    for k in range(n + 1):
        yy = y0 + k * dy
        P.hull([(x + face * 0.2, yy - frame / 2, z0), (x + face * 0.2, yy + frame / 2, z0), (x + face * (0.2 + rake), yy - frame / 2, z1), (x + face * (0.2 + rake), yy + frame / 2, z1),
                (x - face * 0.2, yy - frame / 2, z0), (x - face * 0.2, yy + frame / 2, z0), (x + face * (rake - 0.2), yy - frame / 2, z1), (x + face * (rake - 0.2), yy + frame / 2, z1)], M.DK)
    P.box((x + face * (rake + 0.6), (y0 + y1) / 2, z1 + 0.35), (1.4, y1 - y0 + 0.6, 0.22), M.DK, ry=face * 0.18)   # the eyebrow


def side_windows(P, M, xa, xb, y, z0, z1, n, side=1, frame=0.2):
    """A row of windows on a side wall (facing +y when side 1)."""
    dx = (xb - xa) / n
    for k in range(n):
        P.box((xa + (k + 0.5) * dx, y + side * 0.05, (z0 + z1) / 2), (dx - frame, 0.3, z1 - z0), M.GLASS)
    P.box(((xa + xb) / 2, y + side * 0.25, z1 + 0.15), (xb - xa + 0.3, 0.3, 0.25), M.DK)
    P.box(((xa + xb) / 2, y + side * 0.25, z0 - 0.15), (xb - xa + 0.3, 0.3, 0.25), M.DK)


def searchlight(P, M, c, rz=0.0, r=0.9):
    x, y, z = c; R = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z')
    P.cyl((0, 0, 0.4), 0.35, 0.8, M.GMET, 'Z', seg=10, F=R)
    P.box((0, 0, 0.9), (0.6, r * 2.4, 0.3), M.GMET, F=R)
    P.cyl((0, 0, 0.9 + r), r, r * 1.6, M.HOUSED, 'X', seg=18, F=R)
    P.cyl((r * 0.82, 0, 0.9 + r), r * 0.85, 0.12, M.GLOWT, 'X', seg=18, F=R)


def lattice(P, M, base, top, w0, w1, levels=5, r=0.18, mi=None):
    """A lattice (tripod-quad) mast: four legs from a w0 square at base to w1 at top, braced with X's at each level."""
    base, top = Vector(base), Vector(top); mi = M.STEEL if mi is None else mi
    corners = lambda c, w: [c + Vector((sx * w / 2, sy * w / 2, 0)) for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
    lv = [corners(base.lerp(top, k / levels), w0 + (w1 - w0) * k / levels) for k in range(levels + 1)]
    for i in range(4):
        strut(P, lv[0][i], lv[-1][i], r, mi, seg=6)
    for k in range(levels):
        for i in range(4):
            a0, a1 = lv[k][i], lv[k][(i + 1) % 4]; b0, b1 = lv[k + 1][i], lv[k + 1][(i + 1) % 4]
            strut(P, a0, b1, r * 0.6, mi, seg=5); strut(P, a1, b0, r * 0.6, mi, seg=5)
        for i in range(4): strut(P, lv[k + 1][i], lv[k + 1][(i + 1) % 4], r * 0.7, mi, seg=5)
    return lv


def radar_array(P, M, c, w=8.0, h=1.6, rz=0.0, mi=None):
    """A rotating air-search array: a long, shallow lattice bar on a pedestal (stopped)."""
    x, y, z = c; mi = M.STEEL if mi is None else mi; R = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z')
    P.cyl((0, 0, 0.4), 0.6, 0.8, M.GMET, 'Z', seg=12, F=R)
    P.box((0, 0, 1.0 + h / 2), (0.5, w, h), M.DK, F=R)
    P.box((0.3, 0, 1.0 + h / 2), (0.15, w * 0.96, h * 0.8), M.GMET, F=R)
    for k in range(9):
        P.box((0.4, -w / 2 + w * (k + 0.5) / 9, 1.0 + h / 2), (0.18, 0.12, h * 0.85), M.STEEL, F=R)
    for s in (-1, 1): P.box((-0.3, s * w * 0.25, 1.0 + h / 2), (0.6, 0.2, h), M.GMET, F=R)


def dish(P, M, c, r=1.8, face=(1, 0, 0.3), mi=None):
    """A small radar / fire-control dish: a shallow cone facing face on a yoke."""
    c = Vector(c); f = Vector(face).normalized(); mi = M.HOUSE if mi is None else mi
    Q = f.to_track_quat('Z', 'Y').to_matrix().to_4x4(); R = Matrix.Translation(c) @ Q
    P.cyl((0, 0, 0), r, r * 0.55, mi, 'Z', seg=24, r2=r * 0.35, F=R @ Matrix.Translation((0, 0, -r * 0.1)))
    P.cyl((0, 0, r * 0.2), r * 0.92, 0.08, M.DK, 'Z', seg=24, F=R)
    P.cyl((0, 0, r * 0.35), 0.18, r * 0.9, M.GMET, 'Z', seg=8, F=R)
    P.box(tuple(c - Vector((0, 0, r * 0.8))), (0.5, 0.5, r * 1.0), M.GMET)


def whip(P, M, c, h, r=0.12, tilt=(0.0, 0.0)):
    x, y, z = c
    P.cyl((x, y, z + 0.4), 0.45, 0.8, M.GMET, 'Z', seg=10)
    strut(P, (x, y, z + 0.8), (x + tilt[0] * h, y + tilt[1] * h, z + 0.8 + h), r, M.DK, seg=6, r2=r * 0.4)


def rhib(P, M, c, L=8.0, w=3.0, rz=0.0):
    """A rigid inflatable boat in its cradle: a dark grey tube round a grey hull, a small console, the cradle's saddles."""
    x, y, z = c; F = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z')
    yt = w / 2 - 0.5
    path = [(-L / 2, yt, 1.0), (L * 0.15, yt, 1.0), (L * 0.36, yt * 0.8, 1.1), (L * 0.47, yt * 0.4, 1.25), (L / 2, 0, 1.35),
            (L * 0.47, -yt * 0.4, 1.25), (L * 0.36, -yt * 0.8, 1.1), (L * 0.15, -yt, 1.0), (-L / 2, -yt, 1.0)]
    tube(P, [tuple(F @ Vector(p)) for p in path], 0.5, M.DK, seg=12)
    for s_ in (1, -1): P.cyl(tuple(F @ Vector((-L / 2, s_ * yt, 1.0))), 0.5, 0.2, M.DK, 'X', seg=12)
    P.hull([tuple(F @ Vector(p)) for p in ((-L / 2 + 0.1, -yt, 0.9), (-L / 2 + 0.1, yt, 0.9), (L * 0.42, -yt * 0.5, 1.0), (L * 0.42, yt * 0.5, 1.0),
                                         (-L / 2 + 0.1, -yt * 0.7, 0.1), (-L / 2 + 0.1, yt * 0.7, 0.1), (L * 0.3, 0, 0.0))], M.HULLD)
    P.box(tuple(F @ Vector((-0.6, 0, 1.6))), (1.2, 1.0, 1.2), M.HOUSED, rz=rz)
    P.box(tuple(F @ Vector((-0.1, 0, 2.3))), (0.1, 0.9, 0.5), M.GLASS, rz=rz)
    for dx in (-L * 0.3, L * 0.25): P.box(tuple(F @ Vector((dx, 0, 0.0))), (0.5, w * 0.9, 0.8), M.GMET, rz=rz)


def davit(P, M, base, reach, h, side=1, mi=None):
    """A slewing davit: a post rising from base, an arm curving out over the side (toward side), a falls block."""
    x, y, z = base; mi = M.HOUSED if mi is None else mi
    P.cyl((x, y, z + 0.3), 0.8, 0.6, M.DK, 'Z', seg=12)
    pts = [Vector((x, y, z)), Vector((x, y, z + h * 0.7)), Vector((x, y + side * reach * 0.45, z + h)), Vector((x, y + side * reach, z + h * 0.92))]
    tube(P, pts, 0.42, mi, seg=10)
    strut(P, pts[-1], pts[-1] - Vector((0, 0, h * 0.35)), 0.06, M.DK, seg=4)
    P.box(tuple(pts[-1] - Vector((0, 0, h * 0.38))), (0.5, 0.4, 0.7), M.GMET)


def prism(P, pts2d, z0, z1, mi, top_scale=1.0, top_shift=(0.0, 0.0), smooth=True, cap_mi=None):
    """An upright solid from a closed plan outline [(x, y), ...] (counter-clockwise), z0 to z1: its top outline scaled by
    top_scale about the outline's centre and shifted by top_shift (a raked fin). Smooth sides (a sail, a rudder, a funnel)."""
    bm = P.bm; n = len(pts2d)
    cx = sum(p[0] for p in pts2d) / n; cy = sum(p[1] for p in pts2d) / n
    lo = [bm.verts.new((x, y, z0)) for (x, y) in pts2d]
    hi = [bm.verts.new((cx + (x - cx) * top_scale + top_shift[0], cy + (y - cy) * top_scale + top_shift[1], z1)) for (x, y) in pts2d]
    faces = [bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i])) for i in range(n)]
    caps = [bm.faces.new(hi), bm.faces.new(lo[::-1])]
    bmesh.ops.recalc_face_normals(bm, faces=faces + caps)
    p = _rng.random() * 0.3
    for f in faces: f.material_index = mi; f.smooth = smooth; f[P.pl] = p
    for f in caps: f.material_index = mi if cap_mi is None else cap_mi; f.smooth = False; f[P.pl] = p
    return lo, hi


def foil(x0, x1, t, n=24, y0=0.0):
    """A streamlined plan outline (a teardrop: rounded nose at x1, fine tail at x0), half thickness t, centred on y0."""
    pts = []
    for k in range(n + 1):
        u = k / n; x = x0 + (x1 - x0) * u
        y = t * 1.0 * (1.4845 * math.sqrt(max(0.0, 1 - u)) - 0.63 * (1 - u) - 1.758 * (1 - u) ** 2 + 1.4215 * (1 - u) ** 3 - 0.5075 * (1 - u) ** 4) / 0.5
        pts.append((x, y))
    # (a NACA-like thickness, its nose at x1: u runs from the tail to the nose)
    side = [(x, y0 + max(0.05, y)) for (x, y) in pts]
    return side + [(x, y0 - max(0.05, y)) for (x, y) in reversed(side[1:-1])]
