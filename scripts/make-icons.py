# 產生 App 圖示（需要 Pillow）：python scripts/make-icons.py
from PIL import Image, ImageDraw, ImageFilter
import math
S = 2048
def ball(size, r, bg=True, radius=0.225, inset=0):
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); m = int(S * inset)
    if bg:
        mask = Image.new('L', (S, S), 0); ImageDraw.Draw(mask).rounded_rectangle([m, m, S - m - 1, S - m - 1], int((S - 2 * m) * radius), fill=255)
        grass = Image.new('RGBA', (S, S), (47, 125, 74, 255)); g = ImageDraw.Draw(grass)
        for i in range(0, 8, 2): g.rectangle([i * S // 8, 0, (i + 1) * S // 8, S], fill=(56, 144, 90, 255))
        c = S // 2; q = int(S * .74); g.polygon([(c, S * 1.42 - q * 1.35), (c + q * 1.05, S * 1.02), (c, S * 1.6), (c - q * 1.05, S * 1.02)], fill=(200, 105, 58, 255))
        im.paste(grass, (0, 0), mask)
    c = S / 2; R = S * r; ink = (16, 30, 31, 255); w = S * .026
    d = ImageDraw.Draw(im); d.ellipse([c - R - w, c - R - w + S * .022, c + R + w, c + R + w + S * .022], fill=ink); d.ellipse([c - R - w, c - R - w, c + R + w, c + R + w], fill=ink)
    b = Image.new('RGBA', (S, S), (0, 0, 0, 0)); bd = ImageDraw.Draw(b); bd.ellipse([c - R, c - R, c + R, c + R], fill=(248, 237, 207, 255))
    sh = Image.new('RGBA', (S, S), (238, 220, 178, 255)); ImageDraw.Draw(sh).ellipse([c - R * 1.16, c - R * 1.2, c + R * .86, c + R * .82], fill=(255, 250, 234, 255)); bm = b.split()[3]
    inner = Image.composite(sh.filter(ImageFilter.GaussianBlur(S * .02)), Image.new('RGBA', (S, S), (0, 0, 0, 0)), bm); b.alpha_composite(inner); bd = ImageDraw.Draw(b)
    red = (211, 55, 44, 255)
    for s in (-1, 1):
        ox, rr = c + s * R * 1.36, R * .98; pts = []
        for a in range(-48, 49):
            t = math.radians(a); pts.append((ox - s * math.cos(t) * rr, c + math.sin(t) * rr))
        bd.line(pts, fill=red, width=int(R * .045), joint='curve')
        for a in range(-40, 41, 10):
            t = math.radians(a); x, y = ox - s * math.cos(t) * rr, c + math.sin(t) * rr
            for k in (-1, 1): bd.line([(x, y), (x + k * math.cos(t) * R * .14 * -s, y + R * .09 * (-1 if a < 0 else 1) * (1 if k > 0 else 1) - R * .02)], fill=red, width=int(R * .05))
    b.putalpha(Image.composite(b.split()[3], Image.new('L', (S, S), 0), bm)); im.alpha_composite(b)
    return im.resize((size, size), Image.LANCZOS)
ball(1024, .345, inset=.09).save('app/build/icon.png'); ico = ball(256, .37, radius=.2, inset=.01); ico.save('app/build/icon.ico', sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
for n in (192, 512): ball(n, .37, radius=.2).save(f'site/play/icon-{n}.png')
full = ball(512, .3, radius=0).convert('RGB'); full.save('site/play/icon-maskable.png'); ball(180, .34, radius=0).convert('RGB').save('site/play/apple-touch-icon.png')
