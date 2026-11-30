"""Stage 1 (workflow steps 3-5) approval sheets for a new vehicle, against the approved vehicles' own packed sheets
(vehicles/<type>/, never re-rendered or recreated). Made for the Allied Light Tank; any vehicle script's output works.

    python3 tools/blender/preview/stage1_sheet.py <repo> model <out.png> --hi <concept --hi dir> --elev <elev --hi dir>
            [--concept <png>] [--name "Allied Light Tank"]
        Preview A: the enlarged isometric render, then true front, side, rear and top elevations (one scale), and the
        concept's own views beside them.
    python3 tools/blender/preview/stage1_sheet.py <repo> compare <out.png> --game <preview dir (R 4)> [--refs mtank,htank]
            [--battle <pc png>,<iphone png>] [--name ...]
        Preview C: the new vehicle beside the approved vehicles at true world scale (1 Blender unit = 1 game px for all),
        on Red Horizon terrain: enlarged inspection (the 4x masters at 2x), true relative scale (the masters' own pixels),
        PC normal zoom (2 screen px a game px) and iPhone normal zoom (3); optional battle screenshots (scene_pair.js).
    python3 tools/blender/preview/stage1_sheet.py <repo> revisions <out.png> --rev "Revision 1=<hi>:<R4>" --rev "Revision 2=..."
        Revision against revision (close-ups, then beside the reference at iPhone and PC size); `iso`: the enlarged render alone.
    python3 tools/blender/preview/stage1_sheet.py <repo> silhouette <out.png> --game <preview dir (R 4)> [--ref mtank]
            [--views 3,0,1] [--name ...]
        Preview D: solid silhouettes of the new vehicle and the reference: at identical hull length (shape alone; and the
        two laid over each other) and at their true relative size.
Views are the game's eight directions (0 east = "facing down-right", 1 "facing down", 3 "facing left" (the profile), 5 from
behind). The new vehicle's pictures are the vehicle script's renders (dir<k>_<name>.png and _shadow.png, the unit's ground
point at the picture's centre)."""
import math, os, sys
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vehicle_compose import compose

a = sys.argv[1:]; repo, mode, out = a[0], a[1], a[2]
opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
NAME = opt('--name', 'Allied Light Tank')
NAMES = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne']
LABELS = ['facing down-right', 'facing down', 'facing down-left', 'facing left', 'facing up-left', 'facing up', 'facing up-right', 'facing right']
REFNAME = {'mtank': 'Allied Medium Tank (approved Rev 7)', 'htank': 'Soviet Heavy Tank (approved Rev 2)'}
BG, FG, DIM, GRASS, PAD = (20, 20, 22), (236, 236, 236), (160, 160, 165), (110, 122, 60, 255), 10
try:
    F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
    FB = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
    F(10)
except OSError:
    F = FB = lambda n: ImageFont.load_default()

def whole(d, k, shadow=True):
    """A render over its shadow layer (alpha x 0.8, as the game draws it), cropped; .info['centre'] the ground point."""
    v = Image.open(os.path.join(d, 'dir%d_%s.png' % (k, NAMES[k]))).convert('RGBA')
    o = Image.new('RGBA', v.size, (0, 0, 0, 0)); sp = os.path.join(d, 'dir%d_%s_shadow.png' % (k, NAMES[k]))
    if shadow and os.path.exists(sp): o.putalpha(Image.open(sp).getchannel('A').point(lambda x: int(x * 0.8)))
    o.alpha_composite(v); bb = o.getbbox(); c = o.crop(bb); c.info['centre'] = (v.width // 2 - bb[0], v.height // 2 - bb[1]); return c
def terrain(w, h, R, ground=('grounds/lakes/12.webp', (760, 380, 1000, 600))):
    g = Image.open(os.path.join(repo, ground[0])).convert('RGBA').crop(ground[1]); g = g.resize((g.width * R, g.height * R), Image.LANCZOS)
    t = Image.new('RGBA', (w, h))
    for y in range(0, h, g.height):
        for x in range(0, w, g.width): t.paste(g, (x, y))
    return t
def titled(im, title, sub=None, bg=BG, size=15):
    th = size + 10 + (14 if sub else 0)
    b = Image.new('RGB', (im.width, im.height + th), bg); b.paste(im.convert('RGB') if im.mode != 'RGBA' else flat(im), (0, th))
    d = ImageDraw.Draw(b); d.text((6, 4), title, fill=FG, font=FB(size))
    if sub: d.text((6, size + 8), sub, fill=DIM, font=F(11))
    return b
def flat(im, bg=BG):
    o = Image.new('RGBA', im.size, bg + (255,) if len(bg) == 3 else bg); o.alpha_composite(im); return o.convert('RGB')
def fit(im, w, h, bg, k=None):
    k = k or min(w / im.width, h / im.height)
    im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    p = Image.new('RGBA', (w, h), bg); p.alpha_composite(im, ((w - im.width) // 2, (h - im.height) // 2)); return p
def row(ims, gap=PAD):
    W = sum(i.width for i in ims) + gap * (len(ims) - 1); o = Image.new('RGB', (W, max(i.height for i in ims)), BG); x = 0
    for i in ims: o.paste(i if i.mode == 'RGB' else flat(i), (x, 0)); x += i.width + gap
    return o
def stack(rows, title, sub=None):
    W = max(r.width for r in rows) + 2 * PAD; head = 58 if sub else 40
    s = Image.new('RGB', (W, head + sum(r.height + PAD for r in rows) + PAD), BG); d = ImageDraw.Draw(s)
    d.text((PAD, 8), title, fill=FG, font=FB(22))
    if sub: d.text((PAD, 36), sub, fill=DIM, font=F(13))
    y = head
    for r in rows: s.paste(r, (PAD, y)); y += r.height + PAD
    s.save(out); print('wrote', out, s.size)
def lineup(items, R, gap_px=6, ground=True):
    """Pictures (each with .info['centre']) standing on one ground line, gap_px game px apart, on terrain at R px a game px."""
    gap = gap_px * R; up = max(i.info['centre'][1] for i in items); dn = max(i.height - i.info['centre'][1] for i in items)
    W = sum(i.width for i in items) + gap * (len(items) + 1); H = up + dn + 2 * gap
    s = terrain(W, H, R) if ground else Image.new('RGBA', (W, H), (0, 0, 0, 0)); x = gap; xs = []
    for i in items: s.alpha_composite(i, (x, gap + up - i.info['centre'][1])); xs.append(x + i.width // 2); x += i.width + gap
    s.info['xs'] = xs; return s
def label_under(img, xs, labels, size=12):
    b = Image.new('RGB', (img.width, img.height + size + 8), BG); b.paste(flat(img) if img.mode == 'RGBA' else img, (0, 0)); d = ImageDraw.Draw(b)
    for x, t in zip(xs, labels):
        w = d.textlength(t, font=F(size)); d.text((max(2, min(img.width - w - 2, x - w / 2)), img.height + 3), t, fill=FG, font=F(size))
    return b

# ---- Preview A: the model in detail ------------------------------------------------------------------------------------
if mode == 'model':
    hi, el, concept = opt('--hi'), opt('--elev'), opt('--concept')
    iso = whole(hi, 0)
    big = titled(fit(iso, 1180, 640, GRASS), 'Isometric, facing down-right (the game camera, 12 px a game px)',
                 'Native render at 3x the 4x masters: the detail the in-game frame draws from when zoomed in')
    E = {n: Image.open(os.path.join(el, 'elev_%s.png' % n)).convert('RGBA') for n in ('front', 'side', 'rear', 'top')}
    k = min(560 / E['side'].getbbox()[2 - 0] if False else 1, 1)
    crops = {n: im.crop(im.getbbox()) for n, im in E.items()}
    ks = min(570 / crops['side'].width, 300 / crops['side'].height, 570 / crops['top'].width)
    panels = []
    for n, t in (('side', 'Side profile (true elevation, facing left)'), ('top', 'Top-down (true plan, facing right)')):
        panels.append(titled(fit(crops[n], 580, 330, (52, 54, 58, 255), ks), t))
    r1 = row(panels)
    panels = []
    for n, t in (('front', 'Front (true elevation)'), ('rear', 'Rear (true elevation): the troop ramp')):
        panels.append(titled(fit(crops[n], 580, 300, (52, 54, 58, 255), ks), t))
    r2 = row(panels)
    rows = [row([big]), r1, r2]
    if concept:
        c = Image.open(concept).convert('RGB'); W, H = c.size
        top = c.crop((0, int(H * 0.065), W, int(H * 0.375)))
        rows.append(titled(top.resize((1180, round(top.height * 1180 / top.width)), Image.LANCZOS), 'The concept (reference)'))
    stack(rows, NAME + ' - Preview A: the Blender model in detail',
          'Stage 1 for approval. Original polygon model; elevations are inspection views with the rig turned with the camera (not game views).')

# ---- Preview C: beside the approved vehicles ---------------------------------------------------------------------------
if mode == 'compare':
    game = opt('--game'); refs = opt('--refs', 'mtank,htank').split(','); battle = opt('--battle')
    rows = []
    def items(k, shadow=True):
        its = [whole(game, k, shadow)] + [compose(repo, r, face=k * math.pi / 4, shadow=shadow) for r in refs]
        return its
    labels = [NAME + ' (new)'] + [REFNAME.get(r, r) for r in refs]
    R = 4
    # 1. enlarged inspection: the masters at 2x, three views
    for k in (0, 3):
        s = lineup(items(k), R); s2 = s.resize((s.width * 2 // 1, s.height * 2 // 1), Image.LANCZOS)
        rows.append(titled(label_under(s2, [x * 2 for x in s.info['xs']], labels, 14),
                           'Enlarged inspection, %s: the 4x masters shown at 2x (8 px a game px), one world scale' % LABELS[k]))
    # 2. true relative scale: the masters' own pixels (4 px a game px), five views
    ims = []
    for k in (0, 1, 3, 5, 7):
        s = lineup(items(k), R, 4); ims.append(titled(s, LABELS[k], size=12))
    rows.append(titled(row(ims), 'True relative scale: the masters\' own pixels (4 px a game px). Left to right in each: ' + ', '.join(labels)))
    # 3, 4. gameplay size: actual screen pixels
    for spx, name in ((2, 'PC normal zoom (1x display, zoom 2: 2 screen px a game px)'), (3, 'iPhone normal zoom (3 screen px a game px; a ~6 inch screen)')):
        ims = []
        for k in range(8):
            s = lineup(items(k), R, 3); s = s.resize((round(s.width * spx / R), round(s.height * spx / R)), Image.LANCZOS)
            ims.append(titled(s, '%d. %s' % (k + 1, LABELS[k]), size=11))
        half = (len(ims) + 1) // 2
        rows.append(titled(row(ims[:half]), 'Gameplay size, actual pixels - ' + name, 'In each: ' + ', '.join(labels)))
        rows.append(row(ims[half:]))
    if battle:
        pc, ip = battle.split(',')
        rows.append(titled(row([Image.open(pc).convert('RGB'), Image.open(ip).convert('RGB')]),
                           'In a real battle (Lakes, daytime): the game\'s own Medium Tanks (approved sheets) beside the new renders',
                           'PC 1280 x 720 at 2x (left), iPhone 13 landscape (right); screenshots at the device\'s own pixels. ' + opt('--battle-note', 'Each pair: Medium Tank, then ' + NAME)))
    stack(rows, NAME + ' - Preview C: beside the approved vehicles',
          'The approved Medium Tank and Heavy Tank are drawn from their production sheets (vehicles/<type>/), not recreated. 1 Blender unit = 1 game px for all.')

# ---- Preview D: silhouettes --------------------------------------------------------------------------------------------
if mode == 'silhouette':
    game = opt('--game'); ref = opt('--ref', 'mtank'); views = [int(v) for v in opt('--views', '3,0,1').split(',')]
    LEN = {'new': float(opt('--len', 77.2)) / 4, 'mtank': 98.5 / 4, 'htank': 106.0 / 4}   # hull lengths in game px (as modelled)
    COL_N, COL_R = (230, 120, 40), (60, 120, 230)
    def sil(im, col):
        a_ = im.getchannel('A').point(lambda v: 255 if v > 100 else 0)
        o = Image.new('RGBA', im.size, col + (255,)); o.putalpha(a_); o.info['centre'] = im.info['centre']; return o
    def scaled(im, k):
        o = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS); o.info['centre'] = (round(im.info['centre'][0] * k), round(im.info['centre'][1] * k)); return o
    def on(bg_, ims, R):
        up = max(i.info['centre'][1] for i in ims); dn = max(i.height - i.info['centre'][1] for i in ims)
        lf = max(i.info['centre'][0] for i in ims); rt = max(i.width - i.info['centre'][0] for i in ims); g = 4 * R
        c = Image.new('RGBA', (lf + rt + 2 * g, up + dn + 2 * g), bg_)
        for i in ims: c.alpha_composite(i, (g + lf - i.info['centre'][0], g + up - i.info['centre'][1]))
        return c
    k_same = LEN[ref] / LEN['new']
    rows = []; R = 4; Z = 2   # (shown at 2x the masters: 8 px a game px)
    for title, sub, same in (('Identical hull length (shape only)', 'The %s scaled up x%.2f so both hulls are %.1f game px long' % (NAME, k_same, LEN[ref]), True),
                             ('True relative size', 'As drawn in the game (hull %.1f against %.1f game px)' % (LEN['new'], LEN[ref]), False)):
        cells = []
        for k in views:
            n = sil(whole(game, k, False), COL_N); r = sil(compose(repo, ref, face=k * math.pi / 4), COL_R)
            if same: n = scaled(n, k_same)
            n2, r2 = scaled(n, Z), scaled(r, Z)
            a_ = on((245, 245, 245, 255), [n2], R * Z); b_ = on((245, 245, 245, 255), [r2], R * Z)
            ov = on((245, 245, 245, 255), [r2], R * Z); ov2 = on((0, 0, 0, 0), [n2], R * Z)
            # overlay: the reference in blue, the new one's outline-free fill in orange at 55% over it (aligned on the ground point)
            W_ = max(ov.width, ov2.width); H_ = max(ov.height, ov2.height)
            base = Image.new('RGBA', (W_, H_), (245, 245, 245, 255)); base.alpha_composite(ov, ((W_ - ov.width) // 2, (H_ - ov.height) // 2))
            o2 = ov2.copy(); o2.putalpha(o2.getchannel('A').point(lambda v: int(v * 0.55))); base.alpha_composite(o2, ((W_ - ov2.width) // 2, (H_ - ov2.height) // 2))
            hh = max(a_.height, b_.height, base.height)
            cells.append(titled(row([fit(a_, a_.width, hh, (245, 245, 245, 255), 1), fit(b_, b_.width, hh, (245, 245, 245, 255), 1)]
                                    + ([fit(base, base.width, hh, (245, 245, 245, 255), 1)] if same else [])), LABELS[k], size=12))
        rows.append(titled(row(cells, 18), title, sub + '. Orange: %s; blue: %s%s' % (NAME, REFNAME.get(ref, ref), '; right: the two laid over each other on the unit\'s ground point' if same else '')))
    stack(rows, NAME + ' - Preview D: silhouette against the Medium Tank',
          'Solid silhouettes (no shading, no shadow) at 8 px a game px: does the Light Tank read as a scaled-down Medium Tank?')

# ---- Revisions side by side, and the enlarged isometric alone --------------------------------------------------------
#   stage1_sheet.py <repo> revisions <out.png> --rev "Revision 1=<hi dir>:<R4 dir>" --rev "Revision 2=..." [--ref mtank]
#   stage1_sheet.py <repo> iso <out.png> --hi <dir> [--title ...]
if mode == 'revisions':
    revs = [(n, *d.split(':')) for n, d in (a[i + 1].split('=', 1) for i, v in enumerate(a) if v == '--rev')]
    ref = opt('--ref', 'mtank'); rows = []
    for k in (0, 3, 1, 5):
        ims = [whole(h, k) for _, h, _ in revs]; kk = min(min(560 / i.width, 300 / i.height) for i in ims) * 0.94
        rows.append(row([titled(fit(i, 580, 320, GRASS, kk), '%s - %s (12 px a game px)' % (n, LABELS[k]), size=13) for i, (n, _, _) in zip(ims, revs)]))
    for spx, name in ((3, 'iPhone normal zoom (3 screen px a game px)'), (2, 'PC normal zoom (2 screen px a game px)')):
        ims = []
        for k in range(8):
            s = lineup([compose(repo, ref, face=k * math.pi / 4, shadow=True)] + [whole(g, k) for _, _, g in revs], 4, 3)
            ims.append(titled(s.resize((round(s.width * spx / 4), round(s.height * spx / 4)), Image.LANCZOS), '%d. %s' % (k + 1, LABELS[k]), size=11))
        rows.append(titled(row(ims[:4]), 'Gameplay size, actual pixels - ' + name, 'In each: ' + ', '.join([REFNAME.get(ref, ref)] + [n for n, _, _ in revs])))
        rows.append(row(ims[4:]))
    stack(rows, NAME + ' - ' + ' versus '.join(n for n, _, _ in revs), 'Same camera, light and world scale; only the model script changed.')
if mode == 'iso':
    hi = opt('--hi'); iso = whole(hi, 0)
    stack([titled(fit(iso, 1180, 700, GRASS), opt('--title', 'Isometric, facing down-right (the game camera, 12 px a game px)'),
                  'Native render at 3x the 4x masters: the detail the in-game frame draws from when zoomed in')], NAME + ' - enlarged isometric render')
