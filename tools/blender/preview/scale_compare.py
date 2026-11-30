"""Workflow step 4-5 of the vehicle standard (docs/vehicle-art-template.md): a new vehicle's render beside the approved
Allied Medium Tank (the reference, from its packed sheets) at identical world scale and facing, on game grass, enlarged
and at gameplay size (an iPhone at normal zoom: 3 screen px a game px; a PC at 1x, zoom 2: 2), with its concept if given.
    python3 tools/blender/preview/scale_compare.py <preview dir> <repo> <out.png> [--dir 1] [--concept <png>] [--ref mtank]
<preview dir>: the vehicle script's `preview` output (dirN_<name>.png and _shadow.png at R 4, the unit at the centre).
--dir: which of the 8 directions (0 east ... 7 north-east; default 1, facing down the screen)."""
import sys, os, math
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(__file__))
from vehicle_compose import compose

args = sys.argv[1:]
pdir, repo, out = args[0], args[1], args[2]
opt = lambda k, d=None: args[args.index(k) + 1] if k in args else d
k = int(opt('--dir', 1)); ref = opt('--ref', 'mtank'); concept = opt('--concept')
NAMES = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne']
GRASS = (112, 124, 58, 255)

# the new vehicle: its render over its shadow layer (shadow alpha x 0.8, as the game draws it)
v = Image.open(os.path.join(pdir, 'dir%d_%s.png' % (k, NAMES[k]))).convert('RGBA')
sp = os.path.join(pdir, 'dir%d_%s_shadow.png' % (k, NAMES[k]))
nv = Image.new('RGBA', v.size, (0, 0, 0, 0))
if os.path.exists(sp):
    a = Image.open(sp).getchannel('A').point(lambda x: int(x * 0.8)); nv.putalpha(a)
nv.alpha_composite(v); vc = (v.width // 2, v.height // 2)
# the reference at the same facing, from the approved sheets
r = compose(repo, ref, face=k * math.pi / 4, shadow=True); rc = r.info['centre']; R = r.info['R']

# both on one strip of grass, ground points on one line, 12 game px apart
gap = 12 * R; up = max(vc[1], rc[1]); dn = max(v.height - vc[1], r.height - rc[1])
W = r.width + gap + v.width + 2 * gap; H = up + dn + 2 * gap
strip = Image.new('RGBA', (W, H), GRASS)
strip.alpha_composite(r, (gap, gap + up - rc[1])); strip.alpha_composite(nv, (gap + r.width + gap, gap + up - vc[1]))

rows = []
def row(title, im):
    b = Image.new('RGB', (max(im.width, 640), im.height + 26), (16, 16, 16)); b.paste(im.convert('RGB'), (0, 26))
    ImageDraw.Draw(b).text((6, 7), title, fill=(235, 235, 235)); rows.append(b)
row('Enlarged (the 4x masters at 2x): left the approved Medium Tank, right the new vehicle, same world scale and facing', strip.resize((strip.width * 2, strip.height * 2), Image.NEAREST))
for spx, label in ((3, 'iPhone, normal zoom (3 screen px a game px)'), (2, 'PC 1x at zoom 2 (2 px a game px)')):
    g = strip.resize((round(strip.width * spx / R), round(strip.height * spx / R)), Image.LANCZOS)
    row('Gameplay size: ' + label, g)
    row('... the same, enlarged 3x (nearest) to inspect', g.resize((g.width * 3, g.height * 3), Image.NEAREST))
if concept:
    c = Image.open(concept).convert('RGB'); c = c.resize((round(c.width * strip.height * 2 / c.height), strip.height * 2), Image.LANCZOS)
    row('Concept', c)
Wt = max(b.width for b in rows); sheet = Image.new('RGB', (Wt, sum(b.height for b in rows)), (16, 16, 16)); y = 0
for b in rows: sheet.paste(b, (0, y)); y += b.height
sheet.save(out); print('wrote', out, sheet.size)
