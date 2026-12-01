"""Gate 1 (concept) sheet for the Allied APC (docs/vehicle-art-template.md, section 5): the owner's concept board fitted to
the APC's data.js hull (len 22, wid 14 game px) beside the approved Ranger, Light Tank and Medium Tank from their packed
sheets (vehicle_compose.py) at one world scale, enlarged and at gameplay size. No modelling.
    python3 tools/blender/preview/apc_gate1_sheet.py <repo> <concept board> <out dir>
Writes <out dir>/gate1_sheet.png (the sheet), cut_front.png, cut_rear.png, cut_side.png (the board's views cut out) and
prints the measurements the written assessment uses.

How the concept is fitted (the board's camera is not the game's, so two honest fits, each labelled on the sheet):
- Profile: the board's SIDE view is a true elevation; scaled so the hull (tracks included) is 22 game px long. The approved
  vehicles face screen-left (game facing 3/4 pi), where the game camera shows a vehicle's length at 1 screen px a game px.
- Three-quarter: the board's FRONT THREE-QUARTER view, scaled so its width equals the width a 22 x 14 hull takes at game
  facing pi/2 (front toward the lower left, as on the board). Its camera is lower than the game's 33.4 degrees, so it reads
  flatter and longer than the game will draw it; beside it a plain block of the APC's envelope at the game camera (22 x 14,
  the hull height measured from the board) shows the real footprint.
Scales: the masters' R 4 px a game px; gameplay rows at 3 (PC 1440 x 900 at normal zoom; iPhone 13 at normal zoom, its canvas
of 3 px a game px) and 2 (PC furthest out), as measured by scene_pair.js."""
import sys, os, math
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from vehicle_compose import compose, projection

repo, board, outd = sys.argv[1:4]
os.makedirs(outd, exist_ok=True)
R = 4; GRASS = (112, 124, 58, 255); LEN, WID = 22.0, 14.0
REFS = [('ranger', 'Ranger'), ('ltank', 'Light Tank'), ('mtank', 'Medium Tank')]

# ---- the board's three views, cut from its plain grey (flood fill of everything near the grey from the box's edge) ----
BOXES = {'front': (20, 230, 890, 800, (450, 520)), 'rear': (925, 90, 1495, 480, (1200, 300)),
         'side': (810, 560, 1495, 905, (1150, 760))}   # (box, a point inside the vehicle)
src = Image.open(board).convert('RGB'); A = np.asarray(src).astype(float)
cuts = {}
for k, (x0, y0, x1, y1, seed) in BOXES.items():
    c = A[y0:y1, x0:x1]
    bg = np.array([191.0, 179.0, 172.0])   # the board's grey (its median, measured)
    cb = np.asarray(Image.fromarray(c.astype('uint8')).filter(ImageFilter.BoxBlur(1))).astype(float)   # (the board's grain)
    near = np.sqrt(((cb - bg) ** 2).sum(2)) <= 40
    m = Image.fromarray((near * 255).astype('uint8')).copy()   # (a copy: floodfill does not write to an array's view)
    for x in range(m.width):
        for y in (0, m.height - 1):
            if m.getpixel((x, y)) == 255: ImageDraw.floodfill(m, (x, y), 128)
    for y in range(m.height):
        for x in (0, m.width - 1):
            if m.getpixel((x, y)) == 255: ImageDraw.floodfill(m, (x, y), 128)
    # the vehicle: the part not reached from the edge that joins the seed (a neighbouring view's corner is dropped)
    v = Image.fromarray(((np.asarray(m) != 128) * 255).astype('uint8')).copy()
    ImageDraw.floodfill(v, (seed[0] - x0, seed[1] - y0), 200)
    fg = np.asarray(v) == 200
    o = Image.fromarray(c.astype('uint8')).convert('RGBA'); o.putalpha(Image.fromarray((fg * 255).astype('uint8')))
    o = o.crop(o.getbbox()); o.save(os.path.join(outd, 'cut_%s.png' % k)); cuts[k] = o

# ---- measurements from the side elevation (px of the board -> game px at 22 long) ----
side = cuts['side']; sa = np.asarray(side)[:, :, 3] > 128; H, W = sa.shape; s = W / LEN   # board px a game px
rows = sa.sum(1); roof = next(y for y in range(H) if rows[y] > 0.6 * W)
hull_h = (H - roof) / s; total_h = H / s
# the gun: the rows above the roof whose leftmost pixel lies well ahead of the mount (the barrel)
lefts = [np.nonzero(sa[y])[0].min() if sa[y].any() else W for y in range(roof)]
mount_left = int(np.median([lefts[y] for y in range(roof) if 0 < rows[y] < 0.3 * W]))   # (rows of the mount alone)
rights = [np.nonzero(sa[y])[0].max() if sa[y].any() else 0 for y in range(roof)]
mount_rows = [y for y in range(roof) if 0 < rows[y] < 0.3 * W and rights[y] < mount_left + 0.25 * W]   # (no roof rails, no glacis)
bar = [y for y in mount_rows if lefts[y] < mount_left - 0.3 * s]
muzzle = min(lefts[y] for y in bar)
mount_right = int(np.median([rights[y] for y in mount_rows]))
M = dict(board_px_per_game_px=s, hull_h=hull_h, total_h=total_h, roof_mount_h=total_h - hull_h,
         barrel_len=(mount_left - muzzle) / s, barrel_thick=len(bar) / s, mount_w=(mount_right - mount_left) / s,
         mount_centre_from_front=((mount_left + mount_right) / 2) / s)
for k, v in M.items(): print('%-26s %.2f' % (k, v))


# ---- the APC's envelope at the game camera: a plain shaded block (hull) and a small block (roof mount) ----
def block(face, hull_h, mount):
    S = 64 * R; C = S // 2; im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    ca, sa_ = math.cos(face), math.sin(face)
    def P(u, v, z):   # u along the hull (front +), v across, z up: game px -> picture px
        x, y = u * ca - v * sa_, u * sa_ + v * ca; px, py = projection(x, y, z); return (C + px * R, C + py * R)
    def box(u0, u1, v0, v1, z0, z1, tone):
        faces = [((u1, v0), (u1, v1), 1.0), ((u0, v1), (u0, v0), 0.62), ((u0, v0), (u1, v0), 0.8), ((u1, v1), (u0, v1), 0.7)]
        for (a, b, sh) in faces:   # the sides facing the camera (screen y of the outward normal > 0)
            nu, nv = (b[1] - a[1]), -(b[0] - a[0])
            if projection(nu * ca - nv * sa_, nu * sa_ + nv * ca)[1] <= 0: continue
            d.polygon([P(*a, z0), P(*b, z0), P(*b, z1), P(*a, z1)], fill=tuple(int(t * sh) for t in tone) + (255,))
        d.polygon([P(u0, v0, z1), P(u1, v0, z1), P(u1, v1, z1), P(u0, v1, z1)], fill=tone + (255,))
    # ground shadow (the light from the upper left, as the game's)
    sh = Image.new('RGBA', (S, S)); ds = ImageDraw.Draw(sh)
    pts = [P(u, v, 0) for u, v in ((LEN / 2, -WID / 2), (LEN / 2, WID / 2), (-LEN / 2, WID / 2), (-LEN / 2, -WID / 2))]
    ds.polygon([(x + 3 * R, y + 2 * R) for x, y in pts] + [], fill=(0, 0, 0, 90)); im.alpha_composite(sh)
    box(-LEN / 2, LEN / 2, -WID / 2, WID / 2, 0, 1.6, (70, 66, 58))                    # tracks and running gear
    box(-LEN / 2 + 0.4, LEN / 2 - 1.2, -WID / 2 + 0.3, WID / 2 - 0.3, 1.6, hull_h, (150, 152, 132))   # troop box
    mu, mw, mh = mount
    box(mu - mw / 2, mu + mw / 2, -1.4, 1.4, hull_h, hull_h + mh, (120, 122, 106))
    box(mu + mw / 2, mu + mw / 2 + 2.3, -0.15, 0.15, hull_h + mh * 0.55, hull_h + mh * 0.85, (40, 40, 40))
    bb = im.getbbox(); out = im.crop(bb); out.info['centre'] = (C - bb[0], C - bb[1]); return out


mount = (LEN / 2 - M['mount_centre_from_front'], M['mount_w'], M['roof_mount_h'] * 0.7)


def fit(img, gpx_w):   # the board's picture at R px a game px, gpx_w game px wide
    k = gpx_w * R / img.width; return img.resize((round(img.width * k), round(img.height * k)), Image.LANCZOS)


def strip(face, extra):
    """Approved vehicles (packed sheets, with shadows) at one facing, then the extras [(picture, ground point, label)]."""
    items = []
    for t, name in REFS:
        im = compose(repo, t, face=face, shadow=True); items.append((im, im.info['centre'], name))
    items += extra
    gap = 8 * R; up = max(c[1] for _, c, _ in items); dn = max(im.height - c[1] for im, c, _ in items)
    Wd = sum(im.width for im, _, _ in items) + gap * (len(items) + 1); Ht = up + dn + 2 * gap
    st = Image.new('RGBA', (Wd, Ht), GRASS); x = gap; labels = []
    for im, c, name in items:
        st.alpha_composite(im, (x, gap + up - c[1])); labels.append((x + im.width // 2, name)); x += im.width + gap
    return st, labels


# profile: the board's elevation, 22 game px long; its tracks' near edge where a 14-wide hull's near side meets the ground
pro_face = 3 * math.pi / 4
sp = fit(side, LEN); near = projection(WID / 2 * math.cos(pro_face - math.pi / 2), WID / 2 * math.sin(pro_face - math.pi / 2))[1]
near = abs(near)
P1, L1 = strip(pro_face, [(sp, (sp.width // 2, round(sp.height - near * R)), 'APC concept, side elevation (22 long)'),
                          (lambda b: (b, b.info['centre'], 'APC envelope, game camera'))(block(pro_face, M['hull_h'], mount))])
# three-quarter: the board's front view as wide as a 22 x 14 hull at facing pi/2
tq_face = math.pi / 2
xs = [projection(u * math.cos(tq_face) - v * math.sin(tq_face), u * math.sin(tq_face) + v * math.cos(tq_face))
      for u in (-LEN / 2, LEN / 2) for v in (-WID / 2, WID / 2)]
w34 = max(p[0] for p in xs) - min(p[0] for p in xs); low = max(p[1] for p in xs)
fp = fit(cuts['front'], w34)
P2, L2 = strip(tq_face, [(fp, (fp.width // 2, round(fp.height - low * R)), 'APC concept, front 3/4 (fitted by width)'),
                         (lambda b: (b, b.info['centre'], 'APC envelope, game camera'))(block(tq_face, M['hull_h'], mount))])

# ---- the sheet ----
rows = []
def row(title, im, labels=None, k=1.0):
    b = Image.new('RGB', (max(im.width, 900), im.height + 26 + (16 if labels else 0)), (16, 16, 16))
    b.paste(im.convert('RGB'), (0, 26)); d = ImageDraw.Draw(b); d.text((6, 7), title, fill=(235, 235, 235))
    for x, name in (labels if k >= 1 else []) or []: d.text((int(x * k) - 3 * len(name), im.height + 28), name, fill=(200, 200, 160))
    rows.append(b)

row('APC Gate 1: the concept fitted to data.js len 22 x wid 14 game px, beside the approved vehicles from their packed sheets '
    '(left to right: Ranger, Light Tank, Medium Tank, APC concept, APC envelope at the game camera).', Image.new('RGB', (1300, 1)))
row('Board %.1f px a game px; hull %.1f high, roof mount +%.1f, barrel %.1f long x %.2f thick (game px, from the side view)'
    % (M['board_px_per_game_px'], M['hull_h'], M['roof_mount_h'], M['barrel_len'], M['barrel_thick']), Image.new('RGB', (1300, 1)))
for P, L, name in ((P1, L1, 'Profile (facing screen-left: 1 screen px a game px along the length)'),
                   (P2, L2, 'Three-quarter (front toward the lower left, as on the board)')):
    row(name + ': enlarged (the 4x masters at 2x)', P.resize((P.width * 2, P.height * 2), Image.NEAREST), L, 2)
for P, L, name in ((P1, L1, 'Profile'), (P2, L2, 'Three-quarter')):
    for spx, lab in ((3, 'PC normal zoom and iPhone 13 normal zoom (3 px a game px on the canvas)'), (2, 'PC furthest out (2 px a game px)')):
        k = spx / R; g = P.resize((round(P.width * k), round(P.height * k)), Image.LANCZOS)
        row('%s at gameplay size: %s' % (name, lab), g, L, k)
        if spx == 3: row('... the same, enlarged 3x (nearest) to inspect', g.resize((g.width * 3, g.height * 3), Image.NEAREST), L, k * 3)
c = cuts['rear']; c = c.resize((round(c.width * 0.5), round(c.height * 0.5)), Image.LANCZOS)
bd = Image.new('RGBA', (c.width + 20, c.height + 20), GRASS); bd.alpha_composite(c, (10, 10))
row('The board\'s rear three-quarter (half size; the rear door and roof hatches the troop compartment is read by)', bd)
Wt = max(b.width for b in rows); sheet = Image.new('RGB', (Wt, sum(b.height for b in rows)), (16, 16, 16)); y = 0
for b in rows: sheet.paste(b, (0, y)); y += b.height
out = os.path.join(outd, 'gate1_sheet.png'); sheet.save(out); print('wrote', out, sheet.size)
