"""Small painted markings for the studio's structures (Phase 2.4): the Allies' white star (no text, no real insignia)."""
import math


def star_white(n=256, fill='#e8e6de', ring=None):
    from PIL import Image, ImageDraw
    def pts(r1, r0, c): return [(c + math.cos(-math.pi / 2 + k * math.pi / 5) * (r1 if k % 2 == 0 else r0), c + math.sin(-math.pi / 2 + k * math.pi / 5) * (r1 if k % 2 == 0 else r0)) for k in range(10)]
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im); c = n / 2
    if ring: d.ellipse((n * 0.02, n * 0.02, n * 0.98, n * 0.98), outline=ring, width=round(n * 0.06))
    d.polygon(pts(n * 0.44, n * 0.17, c), fill=fill); return im
