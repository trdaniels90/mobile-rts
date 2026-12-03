"""Gate 4 in-game review sheet for the Soviet tracked Ore Truck (vehicles/harv_sov/) beside the locked Allied truck, from
harv_sov_check.js's screenshots and report.json, and the regression results (a text file of lines, optional).
    python3 tools/blender/preview/harv_sov_gate4_sheet.py <in-game dir> <out.png> [<regressions.txt>]
"""
import json, os, sys
from PIL import Image, ImageDraw, ImageFont

ING, OUTP = sys.argv[1], sys.argv[2]; REG = sys.argv[3] if len(sys.argv) > 3 else None
BG, FG, DIM = (22, 23, 26), (236, 236, 236), (165, 165, 170)
F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n)
FB = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
def titled(im, title, sub=None, size=15):
    d0 = ImageDraw.Draw(Image.new('RGB', (1, 1))); th = size + 12 + (17 if sub else 0)
    w = max(im.width, int(d0.textlength(title, font=FB(size))) + 14, int(d0.textlength(sub, font=F(12))) + 14 if sub else 0)
    b = Image.new('RGB', (w, im.height + th), BG); b.paste(im.convert('RGB'), (0, th)); d = ImageDraw.Draw(b)
    d.text((6, 4), title, fill=FG, font=FB(size))
    if sub: d.text((6, size + 9), sub, fill=DIM, font=F(12))
    return b
def row(ims, gap=12):
    ims = [i for i in ims if i]; W = sum(i.width for i in ims) + gap * (len(ims) - 1); H = max(i.height for i in ims)
    r = Image.new('RGB', (W, H), BG); x = 0
    for i in ims: r.paste(i.convert('RGB'), (x, 0)); x += i.width + gap
    return r
def textbox(lines, w=1500, size=14):
    t = Image.new('RGB', (w, 21 * len(lines) + 12), BG); d = ImageDraw.Draw(t)
    for k, l in enumerate(lines): d.text((6, 6 + 21 * k), l, fill=FG if not l.startswith('  ') else DIM, font=F(size))
    return t
def crop(n, box, k=1.0, rs=Image.LANCZOS):
    p = os.path.join(ING, n)
    if not os.path.exists(p): return None
    im = Image.open(p).convert('RGB').crop(box)
    return im.resize((round(im.width * k), round(im.height * k)), rs) if k != 1 else im
r = json.load(open(os.path.join(ING, 'report.json')))
L = ['In game (harv_sov_check.js, the RA2 build, headless Chromium; the iPhone is emulated, not a physical phone):']
for dev in ('pc', 'iphone'):
    v = r.get('lineup-' + dev)
    if v:
        L.append('  lineup %s: %s; frames %.1f MB, files %.1f MB; %s' % (dev, ', '.join('%s %d %s' % (p['pack'], p['load'], p['pic']) for p in v['pictures'][:4]), v['memoryMB']['frames'], v['memoryMB']['files'], v['errors']))
for dev in ('pc', 'iphone'):
    s = [(st, ' / '.join('%s %s' % (p['pack'], p['pic']) for p in r['dock-%s-%s' % (dev, st)])) for st in ('loaded', 'at301', 'at300', 'emptied') if 'dock-%s-%s' % (dev, st) in r]
    if s: L.append('  docked %s: ' % dev + '; '.join('%s: %s' % x for x in s))
for dev in ('pc', 'iphone'):
    c = r.get('cycle-' + dev)
    if c:
        L.append('Full Soviet cycle (%s): %s' % (dev, '  ->  '.join('%.1fs %s %d %s' % tuple(t) for t in c['trace'])))
        L.append('  %d samples every 100 ms, overlay against load > 300: %d mismatches; %s' % (c['samples'], c['overlayMismatches'], c['errors'] if isinstance(c['errors'], str) else ', '.join(c['errors'])))
if REG and os.path.exists(REG):
    L.append('Regressions after the rhveh.js change (fidelity.js regress + fidelity_check.py --check; twin_guns.js):')
    L += ['  ' + l for l in open(REG).read().strip().split('\n')]
rows = [textbox(L)]
rows.append(titled(row([crop('lineup-pc-normal.png', (420, 270, 1200, 510)), crop('lineup-pc-min.png', (520, 330, 1060, 500))]),
                   'PC 1440 x 900: normal zoom (3 px a game px), furthest out (2 px), 1:1',
                   'Columns: btr (Soviet, locked) | Allied empty | Allied loaded | Soviet empty | Soviet loaded; rows facing down-right, left, up-right'))
rows.append(titled(row([crop('lineup-iphone-normal.png', (680, 285, 1800, 625), 0.75), crop('lineup-iphone-min.png', (880, 415, 1480, 605), 1.0)]),
                   'iPhone 13 (emulated, 3x screenshot): normal zoom (shown at 0.75), furthest out', 'The same lineup'))
rows.append(titled(row([crop('dock-pc-loaded.png', (480, 240, 1040, 480)), crop('dock-pc-emptied.png', (480, 240, 1040, 480))]),
                   'Docked at their Refineries (world.js unload: up-right), PC normal zoom: loaded | at 20% (the ore gone at 30%)', 'Allied truck at the Allied Refinery, Soviet truck at the Soviet Refinery'))
rows.append(titled(row([crop('dock-iphone-loaded.png', (700, 200, 1700, 650), 0.6), crop('dock-iphone-emptied.png', (700, 200, 1700, 650), 0.6)]),
                   'Docked, iPhone 13 normal zoom (shown at 0.6): loaded | at 20%'))
rows.append(titled(row([crop('dock-close-loaded.png', (600, 260, 800, 380), 3, Image.NEAREST), crop('dock-close-emptied.png', (600, 260, 800, 380), 3, Image.NEAREST)]),
                   'The Soviet truck docked, PC normal zoom enlarged x3 (nearest): loaded | emptied (the rim over the ore; the hull frame the same)'))
cams = [Image.open(os.path.join(ING, 'cameo-%s.png' % k)).convert('RGB') for k in ('allies', 'soviets') if os.path.exists(os.path.join(ING, 'cameo-%s.png' % k))]
if cams: rows.append(titled(row(cams), 'Build-menu pictures (rhveh.js, each faction its own): Allied | Soviet'))
W = max(x.width for x in rows) + 40; H = sum(x.height for x in rows) + 16 * len(rows) + 70
s = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(s)
d.text((20, 12), 'Soviet tracked Ore Truck - Gate 4: in game, beside the Allied truck', fill=FG, font=FB(24))
d.text((20, 44), 'rhveh.js picks the package by faction (vehicles/harv/ Allied, locked; vehicles/harv_sov/ Soviet); data.js and the simulation unchanged. MP4s: cycle-pc.mp4, cycle-iphone.mp4.', fill=DIM, font=F(13))
y = 70
for x in rows: s.paste(x, (20, y)); y += x.height + 16
s.save(OUTP); print('wrote', OUTP, s.size)
