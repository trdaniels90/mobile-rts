"""Gate 1 (concept) sheet for the Allied Ore Truck (harv), RA2 build (docs/vehicle-art-template.md, section 5). No modelling:
the proposed dimensions as a plain shaded envelope at the game camera (2D drawing, not Blender), empty and loaded, beside the
locked Allied Ranger (02d1432), Soviet Wheeled APC (btr, dcb26b9) and Allied Medium Tank from their packed sheets
(vehicle_compose.py), and the current voxel Ore Truck as the game draws it (tools/blender/reference/harv/gate1/voxel/,
harv_capture.js). Enlarged, PC normal zoom, iPhone 13 normal zoom, PC furthest out; the concept board's own views
alongside (illustrative only).
    python3 tools/blender/preview/harv_gate1_sheet.py <repo> <concept board.png> <out dir>
Writes <out dir>/gate1_sheet.png and prints the envelope's measurements.

Scales (scene_pair.js, the template's section 5): masters R 4 px a game px; PC 1440 x 900 at 1x, normal zoom 3 screen px a
game px, furthest out 2; iPhone 13 normal zoom: a canvas of 3 px a game px (the 2x display cap) shown at 4.5 device px a game
px, so the phone row is the 3 px picture enlarged 1.5x (bilinear), as the phone's compositor does."""
import json, math, os, sys
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vehicle_compose import compose, projection

repo, board, outd = sys.argv[1:4]
os.makedirs(outd, exist_ok=True)
R = 4; BG, FG, DIM = (22, 23, 26), (236, 236, 236), (165, 165, 170)
F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
FB = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
E = math.radians(33.4)

# ---- the proposed envelope (game px; u forward, v to the truck's left, z up; the unit's ground point at 0, 0) ----------
TEAM, TEAMD, STEEL, STEELD, YEL, TYRE, DRUM, PIT, ORE, LAMP, GLASS = (
    (46, 84, 196), (30, 54, 132), (138, 140, 136), (92, 94, 92), (214, 168, 40), (34, 34, 34), (104, 98, 86), (48, 48, 46),
    (206, 154, 44), (255, 236, 170), (40, 52, 60))
def circ(cu, cz, r, n=14): return [(cu + r * math.cos(i * 2 * math.pi / n), cz + r * math.sin(i * 2 * math.pi / n)) for i in range(n)]
def rect(u0, u1, z0, z1): return [(u0, z0), (u1, z0), (u1, z1), (u0, z1)]
AXLES, TR = (4.6, -3.6, -8.6), 2.9            # three axles, tyre radius (diameter 5.8)
DRUM_C, DRUM_R = (9.7, 2.25), 2.25            # gathering drum: axis 9.7 ahead of the centre, 2.25 up; teeth to radius 2.25
HOP = (-11.8, 1.2, 7.0, 4.2, 8.8)             # hopper: u from, u to, half width, floor, rim
CAB = (2.0, 7.4, 5.0, 3.6, 7.8)               # cab: u from, u to, half width, floor, roof (roof plate to +0.3)
def parts(loaded):
    P = []   # (polygon in u-z, v0, v1, colour): prisms along v
    P.append((rect(-11.6, 7.2, 2.0, 3.6), -4.6, 4.6, STEELD))                          # chassis frame
    for a in AXLES:
        for v0, v1 in ((4.8, 7.4), (-7.4, -4.8)): P.append((circ(a, TR, TR), v0, v1, TYRE))
    for v0, v1 in ((4.8, 7.4), (-7.4, -4.8)): P.append((rect(1.5, 7.6, 5.4, 6.0), v0, v1, TEAMD))   # front mudguards
    P.append((circ(*DRUM_C, DRUM_R, 16), -6.2, 6.2, DRUM))                              # the drum (teeth as its outline)
    for v0, v1 in ((6.2, 7.3), (-7.3, -6.2)): P.append(([(7.2, 0.4), (12.0, 0.8), (12.0, 3.4), (10.4, 4.8), (7.2, 4.8)], v0, v1, YEL))   # side guards
    P.append(([(7.4, 4.2), (10.6, 4.2), (11.2, 4.9), (7.4, 4.9)], -7.3, 7.3, YEL))      # hood over the drum
    u0, u1, hw, z0, z1 = CAB
    P.append((rect(u0, u1, z0, z1), -hw, hw, TEAM))                                       # cab
    P.append((rect(u1 - 0.1, u1 + 0.05, 5.6, 7.2), -hw + 0.6, hw - 0.6, GLASS))          # windscreen
    P.append((rect(u0 + 0.4, u1 - 0.4, z1, z1 + 0.3), -hw + 0.4, hw - 0.4, TEAMD))        # roof plate
    P.append((rect(u1 - 1.2, u1 - 0.6, z1 + 0.3, z1 + 0.7), -3.0, 3.0, STEELD))          # lamp bar
    for s in (1, -1): P.append((rect(u1, u1 + 0.25, 5.6, 6.4), s * 4.0, s * 4.8, LAMP))   # headlights (art.js navLights spots)
    P.append(([(7.6, 1.6), (9.0, 2.6), (1.6, 9.0), (0.4, 9.0), (0.4, 7.8)], -7.0, -5.2, STEEL))   # enclosed conveyor, right side
    hu0, hu1, hh, hf, hr = HOP
    P.append((rect(hu0, hu1, 3.6, hf), -hh, hh, STEELD))                                 # hopper floor
    P.append((rect(hu1 - 0.6, hu1, hf, hr + 0.5), -hh, hh, TEAM))                         # front wall (higher)
    P.append((rect(hu0, hu0 + 0.5, hf, hr), -hh, hh, TEAM))                               # tailgate
    for v0, v1 in ((hh - 0.5, hh), (-hh, -hh + 0.5)): P.append((rect(hu0, hu1, hf, hr), v0, v1, TEAM))   # side walls
    P.append((rect(hu0 + 0.5, hu1 - 0.6, hf, hf + 0.2), -hh + 0.5, hh - 0.5, PIT))        # the pit's floor
    if loaded: P.append(([(hu0 + 0.6, hf), (hu1 - 0.7, hf), (hu1 - 0.7, hr - 0.2), (hu1 - 3.5, hr + 1.0), (hu0 + 4.0, hr + 1.1), (hu0 + 0.6, hr - 0.3)],
                         -hh + 0.6, hh - 0.6, ORE))                                       # ore heap, crown 1 above the rim
    P.append((rect(-12.0, -11.6, 2.0, 3.8), -6.6, 6.6, YEL))                             # rear bumper
    return P
L = (-0.6, -0.15, 0.78); Ln = math.sqrt(sum(c * c for c in L)); L = tuple(c / Ln for c in L)   # light from the screen's upper left
def envelope(face, loaded, shadow=True):
    S = 64 * R; C = S // 2; im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    ca, sa = math.cos(face), math.sin(face)
    w = lambda u, v: (u * ca - v * sa, u * sa + v * ca)
    def P(u, v, z): x, y = w(u, v); px, py = projection(x, y, z); return (C + px * R, C + py * R)
    depth = lambda u, v, z: (lambda x, y: (x + y) * math.cos(E) + z * math.sin(E) * 1.0)(*w(u, v))   # larger: nearer the camera
    if shadow:   # a grounded shadow: the footprint, pushed away from the light
        sh = Image.new('RGBA', (S, S)); ds = ImageDraw.Draw(sh)
        ds.polygon([P(u + 1.6, v - 1.0, 0) for u, v in ((12, -7.4), (12, 7.4), (-12, 7.4), (-12, -7.4))], fill=(0, 0, 0, 110)); im.alpha_composite(sh)
    faces = []
    for poly, v0, v1, col in parts(loaded):
        n = len(poly); cu = sum(p[0] for p in poly) / n; cz = sum(p[1] for p in poly) / n
        area = sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n))
        cands = [([(u, v1, z) for u, z in poly], (0, 1, 0)), ([(u, v0, z) for u, z in poly], (0, -1, 0))]
        for i in range(n):
            (ua, za), (ub, zb) = poly[i], poly[(i + 1) % n]; nu, nz = (zb - za), -(ub - ua)
            if area < 0: nu, nz = -nu, -nz
            cands.append(([(ua, v0, za), (ub, v0, zb), (ub, v1, zb), (ua, v1, za)], (nu, 0, nz)))
        for pts, (nu, nv, nz) in cands:
            nx, ny = w(nu, nv)
            if (nx + ny) * math.sin(E) + nz * math.cos(E) <= 1e-6: continue   # facing away from the camera
            nl = math.sqrt(nx * nx + ny * ny + nz * nz) or 1; sh = 0.55 + 0.6 * max(0, (nx * L[0] + ny * L[1] + nz * L[2]) / nl)
            dk = sum(depth(*p) for p in pts) / len(pts)
            faces.append((dk, [P(*p) for p in pts], tuple(min(255, int(c * sh)) for c in col)))
    for _, pts, col in sorted(faces, key=lambda f: f[0]): d.polygon(pts, fill=col + (255,))
    bb = im.getbbox(); o = im.crop(bb); o.info['centre'] = (C - bb[0], C - bb[1]); return o

# ---- the current voxel truck (as harv_gate1_ref.py: its 2x picture doubled to R 4) --------------------------------------
CAP = os.path.join(repo, 'tools/blender/reference/harv/gate1/voxel')
meta = {(m['f'], m['k'], m['load']): m for m in json.load(open(os.path.join(CAP, 'meta.json')))}
def vox(k, load):
    m = meta[('allies', k, load)]; im = Image.open(os.path.join(CAP, 'allies_%d_%d.png' % (k, load))).convert('RGBA')
    im = im.resize((im.width * 2, im.height * 2), Image.NEAREST); im.info['centre'] = (round(-m['ox'] * 4), round(-m['oy'] * 4)); return im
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

NAMES = ['Ranger (locked)', 'btr (locked)', 'Medium Tank (locked)', 'Ore Truck now (voxel)', 'proposed: empty', 'proposed: loaded']
def lineup(face, k):
    return [compose(repo, 'ranger', face, shadow=True), compose(repo, 'btr', face, shadow=True), compose(repo, 'mtank', face, shadow=True),
            vox(k, 1000), envelope(face, False), envelope(face, True)]
FACES = [(math.pi / 2, 2, 'front toward the lower left (as the concept\'s hero views)'), (3 * math.pi / 4, 3, 'facing screen-left (profile: 1 screen px a game px along the length)'),
         (-math.pi / 2, 6, 'facing up-right: the pose it holds while unloading at the Refinery (world.js unload: face -pi/2)'), (0.0, 0, 'facing down-right')]
ORDER = 'Left to right: ' + ', '.join(NAMES)
rows = []
for face, k, what in FACES[:3]:
    rows.append(titled(ground([sc(i, 2) for i in lineup(face, k)], 8, NAMES), 'Enlarged, one world scale, 8 px a game px (the 4x masters at 2x): ' + what))
for face, k, what in (FACES[0], FACES[3]):
    ims = lineup(face, k); pc = [sc(i, 3 / R) for i in ims]
    rows.append(titled(ground(pc, 3), 'PC 1440 x 900 at normal zoom, 3 screen px a game px: ' + what, ORDER))
    ph = ground(pc, 3); ph = ph.resize((round(ph.width * 1.5), round(ph.height * 1.5)), Image.BILINEAR)
    rows.append(titled(ph, 'iPhone 13 at normal zoom: the 3 px canvas shown at 4.5 device px a game px (1.5x, bilinear, as the phone does): ' + what, ORDER))
rows.append(titled(ground([sc(i, 2 / R) for i in lineup(math.pi / 2, 2)], 2, None), 'PC furthest out, 2 px a game px: front toward the lower left', ORDER))

# the concept board's own views (illustrative: its camera is not the game's)
bd = Image.open(board).convert('RGB')
heroes = [bd.crop((20, 60, 640, 465)), bd.crop((620, 60, 1240, 465)), bd.crop((565, 745, 880, 915)), bd.crop((900, 745, 1215, 915))]
hs = [h.resize((round(h.width * 0.62), round(h.height * 0.62)), Image.LANCZOS) for h in heroes[:2]] + heroes[2:]
W = sum(h.width for h in hs) + 10 * (len(hs) + 1); H = max(h.height for h in hs) + 20; c = Image.new('RGB', (W, H), BG); x = 10
for h in hs: c.paste(h, (x, 10)); x += h.width + 10
rows.insert(0, titled(c, 'The concept (owner\'s board, illustrative): empty, loaded, its top view and rear views. Its camera is lower than the game\'s; its comparison pictures are not the packed art.'))

dims = [
 'Proposed envelope (game px; 1 Blender unit = 1 game px). Footprint unchanged: 24.0 long (drum teeth +12.0 to rear bumper -12.0), 14.8 wide over the tyres and drum guards (data.js 15), r 10',
 '  gathering drum: axis 9.7 ahead of the centre, 2.25 up, 4.5 across the teeth, 12.4 wide between yellow side guards (14.6 over them); hood over it at 4.9',
 '  wheels: 6 (3 axles at +4.6, -3.6, -8.6), tyres 5.8 across (voxel today 6.8), 2.6 wide; front axle under the cab, the rear pair under the hopper',
 '  cab: 5.4 long (x 2.0..7.4), 10 wide, roof 7.8 (+0.3 plate, lamp bar to 8.8); headlights at the cab front x 7.4-7.65, 4.0-4.8 out, 5.6-6.4 up',
 '  enclosed conveyor (elevator): right side, from the drum housing (x 8, z 2) up to the hopper\'s front lip (x 0.4..1.6, z 9.0)',
 '  hopper: 13.0 long (x -11.8..1.2), 14.0 wide, floor 4.2, rim 8.8, front wall 9.3; loaded heap crowns 1.1 above the rim (9.9). Open top.',
 'Heights for comparison (game px): Ranger roof 6.7; btr roof 7.5, gun mount 9.5; Allied APC roof 8.9; Medium Tank deck 6.6, turret top about 8.1.',
 '  The proposed truck is the tallest of these by about 1 game px (hopper rim 8.8, heap 9.9): a heavy, high-sided machine, not a tank. Voxel today: cab 12-13, bin dome 14.',
 'The envelope is a flat-shaded 2D drawing of the proposed sizes, not a model: it shows scale, footprint and how the open hopper and heap read at each zoom.',
]
t = Image.new('RGB', (1500, 22 * len(dims) + 12), BG); d = ImageDraw.Draw(t)
for j, l in enumerate(dims): d.text((6, 6 + 22 * j), l, fill=FG if not l.startswith('  ') else DIM, font=F(13))
rows.append(titled(t, 'Proposed dimensions'))
Wt = max(r.width for r in rows) + 40; Ht = sum(r.height for r in rows) + 16 * len(rows) + 70
s = Image.new('RGB', (Wt, Ht), BG); d = ImageDraw.Draw(s); d.text((20, 12), 'Allied Ore Truck (harv) - Gate 1 concept sheet (RA2 build)', fill=FG, font=FB(24))
d.text((20, 44), 'Locked vehicles from their packed sheets: Ranger 71d3881faac7 (02d1432), btr 8c34b55ec4a9 (dcb26b9), Medium Tank %s. No Blender modelling.'
       % json.load(open(os.path.join(repo, 'vehicles/mtank/manifest.json')))['hash'], fill=DIM, font=F(13))
y = 70
for r in rows: s.paste(r, (20, y)); y += r.height + 16
out = os.path.join(outd, 'gate1_sheet.png'); s.save(out); print('wrote', out, s.size)
