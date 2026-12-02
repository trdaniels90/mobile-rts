"""Gate 1 (concept) sheet for the Soviet tracked Ore Truck (harv for the Soviets), RA2 build (docs/vehicle-art-template.md,
section 5). No modelling: the proposed sizes as a plain shaded envelope at the game camera (a 2D drawing, not Blender), empty
and loaded, beside the finished Allied Ore Truck from its packed sheets (vehicle_compose.py: the hull, and the ore overlay when
loaded) and the locked Soviet btr (the Soviet red); an ore-path diagram (top view and right-side elevation with arrows); the
owner's concept (illustrative only: it shows wheels, the brief asks for tracks).
    python3 tools/blender/preview/harv_sov_gate1_sheet.py <repo> <concept.png> <out dir>
Scales as harv_gate1_sheet.py: PC 1440 x 900 at 1x, normal zoom 3 screen px a game px, furthest out 2; iPhone 13 normal zoom:
a canvas of 3 px a game px shown at 4.5 device px (the 3 px picture enlarged 1.5x, bilinear)."""
import json, math, os, sys
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vehicle_compose import compose, projection

repo, concept, outd = sys.argv[1:4]
os.makedirs(outd, exist_ok=True)
R = 4; BG, FG, DIM = (22, 23, 26), (236, 236, 236), (165, 165, 170)
F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
FB = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
E = math.radians(33.4)

# ---- the proposed envelope (game px; u forward, v to the truck's left, z up; the unit's ground point at 0, 0) ----------
RED, REDD, STEEL, STEELD, YEL, TRACK, DRUM, PIT, ORE, LAMP, GLASS, BELT = (
    (176, 36, 30), (118, 24, 22), (132, 132, 128), (84, 84, 82), (214, 168, 40), (40, 38, 36), (100, 96, 88), (46, 44, 42),
    (206, 154, 44), (255, 236, 170), (40, 52, 60), (58, 56, 52))
def circ(cu, cz, r, n=16): return [(cu + r * math.cos(i * 2 * math.pi / n), cz + r * math.sin(i * 2 * math.pi / n)) for i in range(n)]
def rect(u0, u1, z0, z1): return [(u0, z0), (u1, z0), (u1, z1), (u0, z1)]
def stadium(u0, u1, z0, z1, n=8):   # a track's side outline: straight runs, round ends
    r = (z1 - z0) / 2; zc = z0 + r
    return ([(u1 - r + r * math.cos(-math.pi / 2 + i * math.pi / n), zc + r * math.sin(-math.pi / 2 + i * math.pi / n)) for i in range(n + 1)]
            + [(u0 + r + r * math.cos(math.pi / 2 + i * math.pi / n), zc + r * math.sin(math.pi / 2 + i * math.pi / n)) for i in range(n + 1)])
TRK = (-11.6, 6.4, 0.0, 3.4, 4.0, 7.4)        # tracks: u from, u to, z bottom, z top, v inner, v outer (3.4 wide each)
DRUM_C, DRUM_R, DRUM_W = (9.5, 2.4), 2.4, 6.2  # cutter drum: axis 9.5 ahead, 2.4 up, teeth to 2.4; half width 6.2
CAB = (2.8, 7.4, -2.4, 4.6, 3.8, 7.0)          # low cab: u from, u to, v right, v left, floor, roof
HOP = (-11.8, -1.4, 3.8, 8.6)                  # hopper: u from, u to, floor, rim
TROUGH_V, BELT_V = (-6.0, -2.8), (-3.4, 0.2)   # intake trough (right of the cab) and the open elevator (behind the cab)
def parts(loaded):
    P = []
    u0, u1, z0, z1, vi, vo = TRK
    for s in (1, -1):
        va, vb = sorted((s * vi, s * vo))
        P.append((stadium(u0, u1, z0, z1), va, vb, TRACK))
        P.append((rect(u0 + 1.0, u1 - 0.6, z1 - 0.9, z1 + 0.5), va - 0.05, vb + 0.05, REDD))   # skirt over the top run
    P.append((rect(-11.6, 7.0, 2.4, 3.8), -4.0, 4.0, STEELD))                                    # hull between the tracks
    P.append((circ(*DRUM_C, DRUM_R), -DRUM_W, DRUM_W, DRUM))                                    # the spiked drum
    for s in (1, -1):
        va, vb = sorted((s * DRUM_W, s * 7.4))
        P.append(([(6.4, 0.6), (11.8, 0.8), (12.0, 4.2), (10.6, 5.2), (6.4, 5.2)], va, vb, RED))  # armoured cheeks
        P.append((rect(11.9, 12.05, 0.8, 1.8), va, vb, YEL))                                       # hazard stripe low
        P.append((rect(11.95, 12.1, 3.0, 3.8), va + 0.2, vb - 0.2, LAMP))                          # cheek lamps
    P.append(([(7.0, 4.4), (10.4, 4.4), (11.2, 5.0), (7.0, 5.0)], -6.2, 6.2, REDD))                # hood over the drum
    cu0, cu1, cv0, cv1, cz0, cz1 = CAB
    P.append((rect(cu0, cu1, cz0, cz1), cv0, cv1, RED))                                          # low cab
    P.append((rect(cu1 - 0.05, cu1 + 0.05, 5.4, 6.6), cv0 + 0.6, cv1 - 0.6, GLASS))              # windscreen
    P.append((rect(cu1 - 1.2, cu1 - 0.5, cz1, cz1 + 0.4), cv0 + 1.0, cv1 - 1.0, STEELD))         # roof lamp bar
    for vv in (3.6, 2.4): P.append((rect(2.0, 2.6, cz1 - 1.0, 9.2), vv - 0.3, vv + 0.3, STEEL))   # twin exhausts
    tv0, tv1 = TROUGH_V
    P.append(([(7.2, 2.6), (8.2, 3.6), (2.0, 5.4), (1.0, 4.4)], tv0, tv1, STEEL))                 # intake trough (drum to belt foot)
    bv0, bv1 = BELT_V
    P.append(([(2.4, 4.2), (2.8, 5.0), (-1.4, 10.0), (-2.0, 9.6)], bv0, bv1, STEEL))             # elevator frame
    P.append(([(2.4, 5.0), (2.7, 5.3), (-1.6, 10.2), (-1.9, 9.9)], bv0 + 0.4, bv1 - 0.4, BELT))  # its open belt
    hu0, hu1, hf, hr = HOP
    P.append((rect(hu0, hu1, 2.4, hf), -6.0, 6.0, STEELD))                                       # hopper floor
    P.append((rect(hu0 + 0.5, hu1 - 0.6, hf, hf + 0.2), -5.6, 5.6, PIT))                         # the pit's floor
    for s_ in (1, -1):
        lo_ = sorted((s_ * 5.6, s_ * 6.2)); up_ = sorted((s_ * 6.7, s_ * 7.3)); st_ = sorted((s_ * 5.6, s_ * 7.3))
        P.append((rect(hu0, hu1, hf, 6.3), *lo_, RED))                                           # lower side walls
        P.append((rect(hu0, hu1, 6.0, 6.4), *st_, REDD))                                         # the flare's step
        P.append((rect(hu0 - 0.2, hu1 + 0.2, 6.3, hr), *up_, RED))                               # flared upper walls (broad)
        P.append((rect(hu0 - 0.2, hu1 + 0.2, hr, hr + 0.3), *up_, STEEL))                        # steel lip
    P.append((rect(hu0, hu0 + 0.5, hf, hr + 0.3), -7.3, 7.3, RED))                               # tailgate
    P.append((rect(hu1 - 0.6, hu1, hf, 9.2), -7.3, 7.3, RED))                                    # front wall, higher
    if loaded:
        P.append(([(hu0 + 0.6, hr - 0.6), (hu1 - 0.7, hr - 0.6), (hu1 - 0.7, hr + 0.1), (hu1 - 3.6, hr + 1.1), (hu0 + 3.8, hr + 1.2), (hu0 + 0.6, hr - 0.1)],
                  -6.6, 6.6, ORE))                                                               # heap: crown 1.2 over the rim
        for k in range(4):                                                                       # ore riding the belt
            uu = 1.8 - k * 1.05; zz = 5.6 + (1.8 - uu) * (4.6 / 4.0)
            P.append((circ(uu, zz + 0.35, 0.42, 6), bv0 + 0.9, bv1 - 0.9, ORE))
    P.append((rect(-12.0, -11.6, 2.0, 3.6), -6.6, 6.6, YEL))                                     # rear bumper
    return P
L = (-0.6, -0.15, 0.78); Ln = math.sqrt(sum(c * c for c in L)); L = tuple(c / Ln for c in L)
def envelope(face, loaded, shadow=True):
    S = 64 * R; C = S // 2; im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    ca, sa = math.cos(face), math.sin(face)
    w = lambda u, v: (u * ca - v * sa, u * sa + v * ca)
    def P(u, v, z): x, y = w(u, v); px, py = projection(x, y, z); return (C + px * R, C + py * R)
    depth = lambda u, v, z: (lambda x, y: (x + y) * math.cos(E) + z * math.sin(E))(*w(u, v))
    if shadow:
        sh = Image.new('RGBA', (S, S)); ds = ImageDraw.Draw(sh)
        ds.polygon([P(u + 1.6, v - 1.0, 0) for u, v in ((12, -7.4), (12, 7.4), (-12, 7.4), (-12, -7.4))], fill=(0, 0, 0, 110)); im.alpha_composite(sh)
    faces = []
    for poly, v0, v1, col in parts(loaded):
        n = len(poly); area = sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n))
        cands = [([(u, v1, z) for u, z in poly], (0, 1, 0)), ([(u, v0, z) for u, z in poly], (0, -1, 0))]
        for i in range(n):
            (ua, za), (ub, zb) = poly[i], poly[(i + 1) % n]; nu, nz = (zb - za), -(ub - ua)
            if area < 0: nu, nz = -nu, -nz
            cands.append(([(ua, v0, za), (ub, v0, zb), (ub, v1, zb), (ua, v1, za)], (nu, 0, nz)))
        for pts, (nu, nv, nz) in cands:
            nx, ny = w(nu, nv)
            if (nx + ny) * math.sin(E) + nz * math.cos(E) <= 1e-6: continue
            nl = math.sqrt(nx * nx + ny * ny + nz * nz) or 1; shd = 0.55 + 0.6 * max(0, (nx * L[0] + ny * L[1] + nz * L[2]) / nl)
            faces.append((sum(depth(*p) for p in pts) / len(pts), [P(*p) for p in pts], tuple(min(255, int(c * shd)) for c in col)))
    for _, pts, col in sorted(faces, key=lambda f: f[0]): d.polygon(pts, fill=col + (255,))
    bb = im.getbbox(); o = im.crop(bb); o.info['centre'] = (C - bb[0], C - bb[1]); return o

def sc(im, k, flt=Image.LANCZOS):
    o = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), flt); c = im.info['centre']; o.info['centre'] = (round(c[0] * k), round(c[1] * k)); return o
def terrain(w, h, ppg):
    g = Image.open(os.path.join(repo, 'grounds/lakes/12.webp')).convert('RGBA').crop((760, 380, 1000, 600))
    g = g.resize((max(1, round(g.width * ppg / 4)), max(1, round(g.height * ppg / 4))), Image.LANCZOS); t = Image.new('RGBA', (w, h))
    for y in range(0, h, g.height):
        for x in range(0, w, g.width): t.paste(g, (x, y))
    return t
def ground(ims, ppg, labels=None, gap=5, pad=3):
    up = max(i.info['centre'][1] for i in ims); dn = max(i.height - i.info['centre'][1] for i in ims); p = round(pad * ppg)
    W = sum(i.width for i in ims) + round(gap * ppg) * (len(ims) - 1) + 2 * p; H = up + dn + 2 * p
    c = terrain(W, H, ppg); x = p; pos = []
    for i in ims: c.alpha_composite(i, (x, p + up - i.info['centre'][1])); pos.append(x + i.width // 2); x += i.width + round(gap * ppg)
    if labels:
        b = Image.new('RGBA', (W, H + 18), BG + (255,)); b.paste(c, (0, 0)); d = ImageDraw.Draw(b)
        for cx, t in zip(pos, labels): f = F(11); tw = d.textlength(t, font=f); d.text((max(0, cx - tw / 2), H + 2), t, fill=DIM, font=f)
        c = b
    return c
def titled(im, t, sub=None, minw=1500):
    th = 27 + (16 if sub else 0); b = Image.new('RGB', (max(im.width, minw), im.height + th), BG); b.paste(im.convert('RGB'), (0, th)); d = ImageDraw.Draw(b)
    d.text((6, 4), t, fill=FG, font=FB(15))
    if sub: d.text((6, 24), sub, fill=DIM, font=F(12))
    return b

# ---- the ore path: top view and right-side elevation (orthographic, 14 px a game px), arrows drum -> trough -> belt -> hopper
K = 14
def ortho(view, loaded=True):
    W, H = 28 * K, (18 if view == 'top' else 14) * K; im = Image.new('RGBA', (W, H), (54, 58, 52, 255)); d = ImageDraw.Draw(im)
    X = lambda u: W / 2 + u * K
    Y = (lambda v: H / 2 - v * K) if view == 'top' else (lambda z: H - 1.5 * K - z * K)
    items = []
    for poly, v0, v1, col in parts(loaded):
        if view == 'top':
            us = [p[0] for p in poly]; zt = max(p[1] for p in poly)
            items.append((zt, [(X(min(us)), Y(v1)), (X(max(us)), Y(v1)), (X(max(us)), Y(v0)), (X(min(us)), Y(v0))], col))
        else:   # seen from the truck's right (-v): the parts nearest the viewer (smallest v) drawn last
            items.append((-v0, [(X(u), Y(z)) for u, z in poly], col))
    for _, pts, col in sorted(items, key=lambda t: t[0]): d.polygon(pts, fill=col + (255,), outline=(20, 20, 20, 255))
    if view == 'top': path = [(10.0, 0.0), (8.0, -4.4), (2.0, -4.4), (-1.6, -1.6), (-5.5, 0.0)]; P = [(X(u), Y(v)) for u, v in path]
    else: path = [(10.0, 2.4), (7.6, 3.4), (1.6, 5.2), (-1.6, 10.0), (-5.5, 9.0)]; P = [(X(u), Y(z)) for u, z in path]
    d.line(P, fill=(255, 232, 80, 255), width=4)
    for a, b in zip(P[:-1], P[1:]):
        ang = math.atan2(b[1] - a[1], b[0] - a[0]); m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        d.polygon([(m[0] + 9 * math.cos(ang), m[1] + 9 * math.sin(ang)), (m[0] + 7 * math.cos(ang + 2.5), m[1] + 7 * math.sin(ang + 2.5)), (m[0] + 7 * math.cos(ang - 2.5), m[1] + 7 * math.sin(ang - 2.5))], fill=(255, 232, 80, 255))
    labs = ['1 cutter drum', '2 intake trough (right of the cab)', '3 open elevator', '4 hopper']
    for (x, y), t in zip([P[0], P[1], P[3], P[4]], labs):
        tw = d.textlength(t, font=FB(12)); x = min(max(4, x - tw / 2), W - tw - 4); y = min(max(4, y + (-20 if view == 'side' else 8)), H - 18)
        d.rectangle((x - 2, y - 1, x + tw + 2, y + 15), fill=(0, 0, 0, 160)); d.text((x, y), t, fill=(255, 255, 255, 255), font=FB(12))
    return im

NAMES = ['btr (locked, Soviet red)', 'Allied Ore Truck: empty', 'Allied Ore Truck: loaded', 'proposed Soviet: empty', 'proposed Soviet: loaded']
def lineup(face):
    return [compose(repo, 'btr', face, shadow=True), compose(repo, 'harv', face, shadow=True), compose(repo, 'harv', face, shadow=True, load=True),
            envelope(face, False), envelope(face, True)]
FACES = [(math.pi / 2, 'front toward the lower left'), (-math.pi / 2, 'facing up-right: the pose it holds while unloading at the Refinery (world.js unload)'),
         (3 * math.pi / 4, 'facing screen-left (the left side)'), (7 * math.pi / 4, 'facing up-left... no: up-right profile, the right side (the intake trough\'s side)')]
FACES[3] = (7 * math.pi / 4, 'facing toward the upper right, the right side showing (the intake trough\'s side)')
ORDER = 'Left to right: ' + ', '.join(NAMES)
rows = []
cim = Image.open(concept).convert('RGB'); cim = cim.resize((round(cim.width * 0.5), round(cim.height * 0.5)), Image.LANCZOS)
pth = Image.new('RGB', (cim.width + 20 + 28 * K * 2 + 20, max(cim.height, 18 * K) + 20), BG)
pth.paste(cim, (10, 10)); pth.paste(ortho('top'), (cim.width + 20, 10)); pth.paste(ortho('side'), (cim.width + 30 + 28 * K, 10))
rows.append(titled(pth, 'The owner\'s concept (illustrative; it shows six wheels, the brief asks for wide tracks) and the proposed ore path, loaded',
                    'Top view and right-side elevation of the envelope, 14 px a game px: 1 drum -> 2 open intake trough beside the cab -> 3 open ribbed elevator behind the cab -> 4 over the front wall into the hopper'))
for face, what in FACES[:3]:
    rows.append(titled(ground([sc(i, 2) for i in lineup(face)], 8, NAMES), 'Enlarged, one world scale, 8 px a game px (4x masters at 2x): ' + what))
rows.append(titled(ground([sc(i, 2) for i in lineup(FACES[3][0])], 8, NAMES), 'Enlarged, 8 px a game px: ' + FACES[3][1]))
for face, what in FACES[:2]:
    pc = ground([sc(i, 3 / R) for i in lineup(face)], 3)
    rows.append(titled(pc, 'PC 1440 x 900 at normal zoom, 3 screen px a game px: ' + what, ORDER))
    ph = pc.resize((round(pc.width * 1.5), round(pc.height * 1.5)), Image.BILINEAR)
    rows.append(titled(ph, 'iPhone 13 at normal zoom: the 3 px canvas shown at 4.5 device px a game px (1.5x bilinear): ' + what, ORDER))
rows.append(titled(ground([sc(i, 2 / R) for i in lineup(math.pi / 2)], 2), 'PC furthest out, 2 px a game px: front toward the lower left', ORDER))
dims = [
 'Proposed envelope (game px). Footprint and gameplay unchanged (shared data.js harv: 24 x 15, r 10, capacity 1000, speed 42, the same docking and unload): 24.0 long (drum teeth +12.0 to rear bumper -12.0), 14.8 wide',
 '  tracks: two, 3.4 wide each (v 4.0..7.4 either side), u -11.6..+6.4, 3.4 high, red skirts over the top run; the Allied truck\'s tyres are 2.6 wide: the tracks read heavier',
 '  cutter drum: axis 9.5 ahead, 2.4 up, 4.8 across the spikes, 12.4 wide between red armoured cheeks (lamps, a hazard stripe low); hood at 5.0',
 '  low cab: u 2.8..7.4, 7 wide (v -2.4..+4.6, set left of the middle), roof 7.0 (the Allied cab 7.8), lamp bar 7.4; twin exhausts behind it to 9.2',
 '  ore path: an open intake trough right of the cab (v -6.0..-2.8) from the drum housing (z 2.6) back and up to the elevator\'s foot (u 1.5, z 5); the open ribbed',
 '    elevator (v -3.4..+0.2) climbs behind the cab to its head at 10.0 over the hopper\'s front wall (9.2): ore visible on the belt when loaded',
 '  hopper: broad and flared, u -11.8..-1.4 (10.4 long), 12.4 wide at the floor (3.8) and 14.6 at the rim (8.6), steel lip 8.9; heap crown 9.8, below the rim at the walls',
 'Heights: Allied Ore Truck rim 8.8, conveyor head 10.25; btr roof 7.5, mount 9.5. The Soviet truck is lower in the cab and broader in the hopper, its highest point the elevator head (10.0).',
 'A flat-shaded 2D drawing of the proposed sizes, not a model: scale, footprint, the ore path and how the load reads at each zoom.',
]
t = Image.new('RGB', (1500, 22 * len(dims) + 12), BG); d = ImageDraw.Draw(t)
for j, l in enumerate(dims): d.text((6, 6 + 22 * j), l, fill=FG if not l.startswith('  ') else DIM, font=F(13))
rows.append(titled(t, 'Proposed dimensions'))
Wt = max(r.width for r in rows) + 40; Ht = sum(r.height for r in rows) + 16 * len(rows) + 70
s = Image.new('RGB', (Wt, Ht), BG); d = ImageDraw.Draw(s); d.text((20, 12), 'Soviet tracked Ore Truck (harv, Soviets) - Gate 1 concept sheet (RA2 build)', fill=FG, font=FB(24))
d.text((20, 44), 'Beside the finished Allied Ore Truck (sheets %s, hull + ore overlay) and the locked btr (%s), from their packed sheets. No Blender modelling.'
       % (json.load(open(os.path.join(repo, 'vehicles/harv/manifest.json')))['hash'], json.load(open(os.path.join(repo, 'vehicles/btr/manifest.json')))['hash']), fill=DIM, font=F(13))
y = 70
for r in rows: s.paste(r, (20, y)); y += r.height + 16
out = os.path.join(outd, 'gate1_sheet.png'); s.save(out); print('wrote', out, s.size)
