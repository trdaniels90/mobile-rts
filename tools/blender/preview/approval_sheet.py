"""Workflow steps 4-5 of the vehicle standard (docs/vehicle-art-template.md) on one compact sheet: a new vehicle (one or
more revisions) against its concept and beside the approved Medium Tank at true world scale, on Red Horizon terrain, at
gameplay size and in a battle (day and dusk).
    python3 tools/blender/preview/approval_sheet.py <repo> <out.png> --concept <8-view png>
        --rev "Revision 1=<hi dir>:<R4 dir>" [--rev "Revision 2=..."] [--views 0,3,1]
        [--battle "Daytime=<pc png>,<iphone png>"] [--battle "Dusk=..."] [--ground grounds/lakes/12.webp:760,380,1000,600] [--ref mtank]
<hi dir>: the vehicle script's concept views at --hi (R 12); <R4 dir>: the same at R 4 (the masters' scale). Views are the
game's eight directions (0 = the concept's "facing down-right", 3 = "facing left", 1 = "facing down"); the concept sheet is
4 x 2 views in that order. Revisions' close-ups share one scale (their relative size is kept); the world-scale strips put
every tank at the same scale as the Medium Tank's approved sheets; nothing is resized on its own."""
import sys, os, math
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(__file__))
from vehicle_compose import compose

a = sys.argv[1:]; repo, out = a[0], a[1]
opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
multi = lambda k: [a[i + 1] for i, v in enumerate(a) if v == k]
concept = opt('--concept'); ref = opt('--ref', 'mtank')
views = [int(v) for v in opt('--views', '0,3,1').split(',')]
revs = [(n, *d.split(':')) for n, d in (r.split('=', 1) for r in multi('--rev'))]
battles = [(n, d.split(',')) for n, d in (r.split('=', 1) for r in multi('--battle'))]
NAMES = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne']
LABELS = ['facing down-right', 'facing down', 'facing down-left', 'facing left', 'facing up-left', 'facing up', 'facing up-right', 'facing right']
gfile, gbox = opt('--ground', 'grounds/lakes/12.webp:760,380,1000,600').split(':')
GROUND = Image.open(os.path.join(repo, gfile)).convert('RGBA').crop(tuple(int(v) for v in gbox.split(',')))   # 1 px a game px
BG, FG, GRASS, PAD, TH = (20, 20, 22), (236, 236, 236), (110, 122, 60, 255), 8, 20

def whole(d, k):
    """A render over its shadow layer (alpha x 0.8, as the game draws it); .info['centre'] the unit's ground point."""
    v = Image.open(os.path.join(d, 'dir%d_%s.png' % (k, NAMES[k]))).convert('RGBA')
    o = Image.new('RGBA', v.size, (0, 0, 0, 0)); sp = os.path.join(d, 'dir%d_%s_shadow.png' % (k, NAMES[k]))
    if os.path.exists(sp): o.putalpha(Image.open(sp).getchannel('A').point(lambda x: int(x * 0.8)))
    o.alpha_composite(v); bb = o.getbbox(); c = o.crop(bb); c.info['centre'] = (v.width // 2 - bb[0], v.height // 2 - bb[1]); return c

def terrain(w, h, R):
    g = GROUND.resize((GROUND.width * R, GROUND.height * R), Image.LANCZOS); t = Image.new('RGBA', (w, h))
    for y in range(0, h, g.height):
        for x in range(0, w, g.width): t.paste(g, (x, y))
    return t

def panel(im, w, h, title, bg=GRASS, scale=None):
    """im fitted (or scaled by `scale`) and centred in a w x h panel with a title bar."""
    k = scale or min(w / im.width, h / im.height)
    im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    p = Image.new('RGBA', (w, h), bg); p.alpha_composite(im, ((w - im.width) // 2, (h - im.height) // 2))
    b = Image.new('RGB', (w, h + TH), BG); b.paste(p.convert('RGB'), (0, TH)); ImageDraw.Draw(b).text((5, 4), title, fill=FG); return b

def row(ims):
    W = sum(i.width for i in ims) + PAD * (len(ims) - 1); o = Image.new('RGB', (W, max(i.height for i in ims)), BG); x = 0
    for i in ims: o.paste(i, (x, 0)); x += i.width + PAD
    return o

def strip(k):
    """The Medium Tank (its approved sheets) and each revision at R 4, facing k, ground points on one line, on terrain."""
    r = compose(repo, ref, face=k * math.pi / 4, shadow=True); R = r.info['R']
    tanks = [(r, r.info['centre'])] + [(lambda t: (t, t.info['centre']))(whole(d4, k)) for _, _, d4 in revs]
    gap = 8 * R; up = max(c[1] for _, c in tanks); dn = max(t.height - c[1] for t, c in tanks)
    W = gap + sum(t.width + gap for t, _ in tanks); H = up + dn + 2 * gap
    s = terrain(W, H, R); x = gap
    for t, c in tanks: s.alpha_composite(t, (x, gap + up - c[1])); x += t.width + gap
    return s, R

rows = []
names = ', '.join(['Medium Tank (approved)'] + [n for n, _, _ in revs])
strips = [strip(k) for k in views[:2]]
ws = row([panel(s, s.width * 2, s.height * 2, 'True world scale, masters enlarged 2x - left to right: ' + names, scale=2) for s, _ in strips])
# 1. Concept and each revision's close-up per view (revisions at one shared scale; the concept fitted), as wide as row 2.
C = Image.open(concept).convert('RGBA'); cw, ch = C.width // 4, C.height // 2
gs = {spx: [s.resize((round(s.width * spx / R), round(s.height * spx / R)), Image.LANCZOS) for s, R in strips] for spx in (3, 2)}
gprow = (row([panel(x, x.width, x.height, ('iPhone, 3 px' if spx == 3 else 'PC, 2 px') + ' a game px: actual size', scale=1) for spx in (3, 2) for x in gs[spx]] +
                [panel(x.resize((x.width * 2, x.height * 2), Image.NEAREST), x.width * 2, x.height * 2, 'iPhone gameplay size, enlarged 2x', scale=1) for x in gs[3]]))
n = 1 + len(revs); PW = (max(ws.width, gprow.width) - PAD * (n - 1)) // n; PH = round(PW * 0.62)
his = {k: [whole(dh, k) for _, dh, _ in revs] for k in views}
kk = min(min(PW / t.width, PH / t.height) for ts in his.values() for t in ts) * 0.94
for k in views:
    c = C.crop(((k % 4) * cw + 4, (k // 4) * ch + 24, (k % 4 + 1) * cw - 4, (k // 4 + 1) * ch - 4))
    c = c.crop((round(c.width * 0.08), round(c.height * 0.1), round(c.width * 0.92), round(c.height * 0.9)))
    rows.append(row([panel(c, PW, PH, 'Approved concept: ' + LABELS[k])] +
                    [panel(t, PW, PH, '%s: %s (12 px a game px)' % (n_, LABELS[k]), scale=kk) for (n_, _, _), t in zip(revs, his[k])]))
# 2. True world scale on terrain: the 4x masters at 2x, then iPhone (3 px a game px) and PC (2) gameplay size, actual and 2x.
rows.append(ws)
rows.append(gprow)
# 3. In a battle, the game drawing everything (PC and iPhone screenshots at their own pixels), day and dusk.
shots = [(n, f, Image.open(f).convert('RGBA')) for n, fs in battles for f in fs]
if shots:   # one row, every shot at one height (PC shots are at 2 device px a CSS px, iPhone's at 3)
    H = min(im.height for _, _, im in shots)
    rows.append(row([panel(im, round(im.width * H / im.height), H, '%s, %s' % (n, 'PC' if 'pc' in os.path.basename(f) else 'iPhone'), scale=H / im.height)
                     for n, f, im in shots]))
    lab = Image.new('RGB', (rows[-1].width, 18), BG)
    ImageDraw.Draw(lab).text((5, 3), 'Battles (lakes map): the game draws everything; the Heavy Tank renders are put in place of its pictures (test harness). Columns: ' + names, fill=FG)
    rows.append(lab)
W = max(r.width for r in rows); sheet = Image.new('RGB', (W, sum(r.height + PAD for r in rows)), BG); y = 0
for r in rows: sheet.paste(r, (0, y)); y += r.height + PAD
sheet.save(out); print('wrote', out, sheet.size)
