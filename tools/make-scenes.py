"""Paints the two backgrounds: python3 make-scenes.py (needs numpy and Pillow)"""
import numpy as np
from PIL import Image, ImageFilter
W, H = 1600, 900
rng = np.random.default_rng(7)
def cloud(base, octaves=6):
    out = np.zeros((H, W)); amp = 1
    for o in range(octaves):
        n = base * 2 ** o
        a = Image.fromarray((rng.random((n * 9 // 16 + 2, n + 2)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)
        out += np.asarray(a, float) / 255 * amp; amp *= .55
    out -= out.min(); return out / out.max()
y, x = np.mgrid[0:H, 0:W]; u, v = x / W, y / H
c = lambda s: np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)], float)
mix = lambda a, b, t: a + (b - a) * np.clip(t, 0, 1)[..., None]
def stars(img, n, top=1.0):
    layer = np.zeros((H, W))
    px, py = rng.integers(0, W, n), (rng.random(n) ** 1.1 * (H - 1) * top).astype(int)
    layer[py, px] = rng.random(n) ** 4 * 1.0 + .15
    big = rng.choice(n, n // 30); glow = np.zeros((H, W)); glow[py[big], px[big]] = 1
    soft = np.asarray(Image.fromarray((glow * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6)), float) / 255 * 9
    return img + (layer + soft)[..., None] * np.array([235, 228, 255])
# space: a galaxy band rising to the right, with dark dust through it
a, b, d = cloud(4), cloud(7), cloud(10)
line = v - (.62 - .50 * u) + (a - .5) * .28
band = np.exp(-(line / .20) ** 2); dust = np.exp(-((line + .015 + (d - .5) * .16) / .045) ** 2) * (b > .35)
img = np.ones((H, W, 3)) * c('0a0716')
img = mix(img, c('3b1f73'), band * (.45 + .9 * a)); img = mix(img, c('8a4fc4'), band ** 2 * b * 1.05)
img = mix(img, c('f0b8d8'), band ** 5 * np.clip(b - .42, 0, 1) * 1.9); img = mix(img, c('0b0618'), dust * .8)
img = stars(img, 2600); img = mix(img, c('07050f'), np.clip((v - .6) / .5, 0, .85))
Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save('scene-space.jpg', quality=84)
# dusk: warm horizon behind layered hills
img = mix(mix(np.ones((H, W, 3)) * c('1a1b4b'), c('8b3a78'), v / .42), c('ff8a4c'), (v - .28) / .30)
img = mix(img, c('ffd08a'), np.exp(-(((u - .36) / .22) ** 2 + ((v - .57) / .10) ** 2)) * .95)
img = mix(img, c('4a2466'), np.clip(cloud(5) - .52, 0, 1) * 2.0 * np.exp(-((v - .25) / .16) ** 2)); img = stars(img, 500, .25)
for k, (h, col) in enumerate([(.56, '8a3f6b'), (.61, '56295c'), (.67, '2a1840')]):
    p = rng.random(4) * 7; r = u[0] * 6.28
    edge = h - .035 * np.sin(r * (1.1 + k * .5) + p[0]) - .018 * np.sin(r * (2.7 + k) + p[1]) - .006 * np.sin(r * 9 + p[2])
    img = mix(img, c(col), np.clip((v - edge) * H / 2, 0, 1))
img = mix(img, c('0c0816'), np.clip((v - .66) / .2, 0, 1))
Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save('scene-dusk.jpg', quality=84)
