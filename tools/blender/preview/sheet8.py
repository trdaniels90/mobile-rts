import sys
from PIL import Image, ImageDraw
d, out, scale = sys.argv[1], sys.argv[2], int(sys.argv[3])
names = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne']
label = ['facing down-right', 'facing down', 'facing down-left', 'facing left', 'facing up-left', 'facing up', 'facing up-right', 'facing right']
ims = []
for i, n in enumerate(names):
    a = Image.open(f'{d}/dir{i}_{n}.png').convert('RGBA'); s = Image.open(f'{d}/dir{i}_{n}_shadow.png').convert('RGBA')
    bg = Image.new('RGBA', a.size, (112, 124, 58, 255))
    sh = Image.new('RGBA', a.size, (0, 0, 0, 0)); sh.putalpha(s.getchannel('A').point(lambda v: int(v * 0.8)))
    bg = Image.alpha_composite(bg, sh); bg = Image.alpha_composite(bg, a)
    if scale > 1: bg = bg.resize((a.width * scale, a.height * scale), Image.NEAREST)
    ImageDraw.Draw(bg).text((6, 4), label[i], fill=(255, 255, 255, 255))
    ims.append(bg)
w, h = ims[0].size
sheet = Image.new('RGBA', (w * 4, h * 2))
for i, im in enumerate(ims): sheet.paste(im, ((i % 4) * w, (i // 4) * h))
sheet.save(out)
