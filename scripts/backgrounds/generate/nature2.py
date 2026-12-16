"""More skies: light through cloud, the aurora, the moon on the sea, forest, nebula, peaks, cloud from above."""
import numpy as np
from scipy import ndimage
from core import (add, below, blur, disc, field, lin, line, over, ramp, shapes, smooth, stars, step, vgrad,
                  vignette, warp, zoom_blur)
from nature import ridges, skyline, water


def light_breaks(cv):
    """Light coming down through a break in heavy cloud, onto the sea."""
    hz = cv.pick(0.76, 0.74)
    sx, sy = cv.pick((0.52, 0.24), (0.52, 0.22))
    big = field(cv, 91, beta=3.7, sx=1.7, sy=0.8, kmin=1.0)
    fine = field(cv, 92, beta=3.3, sx=1.5, sy=0.9, kmin=3)
    d = np.sqrt(((cv.X - sx) * cv.asp * 0.75) ** 2 + (cv.Y - sy) ** 2)
    gap = np.exp(-(d / 0.075) ** 2)                              # where the cloud thins
    dens = 1.05 + big * 0.50 + fine * 0.22 - gap * 2.3
    t = step(0.05, 1.15, dens)                                     # 0 = open sky, 1 = thick cloud
    near = np.exp(-(d / 0.24) ** 1.4)
    behind = ramp(np.clip(near * 1.1, 0, 1), [(0, '#4a5564'), (0.5, '#a9a595'), (0.85, '#f6dcae'), (1, '#fff0cf')])
    body = np.clip(0.5 + 0.32 * big + 0.16 * fine, 0, 1)
    cloud = ramp(body, [(0, '#0d141e'), (0.5, '#1c2633'), (1, '#36414f')])
    cloud = cloud * (0.75 + 0.5 * step(hz, 0.0, cv.Y))[..., None]
    cloud = add(cloud, '#e9c58f', np.exp(-((t - 0.55) / 0.30) ** 2) * near * 0.42)       # the lit edges of the break
    cloud = add(cloud, '#7d8695', near * 0.05)
    sky = behind * (1 - t[..., None]) + cloud * t[..., None]
    sky = over(sky, '#5d6a79', step(hz - 0.22, hz, cv.Y) * 0.45)                         # rain-grey air over the water
    rays = zoom_blur((1 - t) ** 2 * np.exp(-(d / 0.11) ** 2), sx, sy, reach=cv.pick(7.0, 8.0), n=72)
    rays = rays * step(sy, sy + 0.12, cv.Y)
    sky = add(sky, '#ffd9a0', rays * 2.0)
    img = water(cv, sky, hz, 55, rough=1.3, dark=0.62, tint='#101c28', tint_amount=0.4, squash=cv.pick(1.9, 1.5))
    col = np.exp(-((cv.X - sx) * cv.asp / (0.10 + 0.5 * np.clip(cv.Y - hz, 0, 1))) ** 2)
    pool = col * step(hz, hz + 0.015, cv.Y) * np.exp(-(np.abs(cv.Y - hz) / 0.20) ** 1.2)
    glint = np.clip(field(cv, 56, beta=1.4, sx=6.0, sy=0.5, kmin=14) - 0.1, 0, None)
    img = add(img, '#ffe0aa', pool * (0.05 + glint * 0.30))
    img = over(img, '#77818e', np.exp(-((cv.Y - hz) / 0.010) ** 2) * 0.4)
    return vignette(cv, img, 0.32)


def aurora_lake(cv):
    """The northern lights over a still lake."""
    hz = cv.pick(0.68, 0.66)
    sky = vgrad(cv, [(0, '#02060f'), (0.45, '#051426'), (hz, '#0b2634'), (1, '#0b2634')])
    sky += stars(cv, 31, 3800, 0, hz, bright=0.9) * step(hz, hz - 0.15, cv.Y)[..., None]
    rays = field(cv, 33, beta=3.0, sx=0.5, sy=9.0, kmin=4)
    rays = 0.35 + 0.65 * smooth(0.5 + 0.35 * rays)
    glow = cv.zeros()
    for j, (base, wave, length, gain, span) in enumerate(cv.pick(
            [(0.50, 0.07, 0.17, 0.75, 1.2), (0.36, 0.05, 0.13, 0.40, 0.8), (0.60, 0.03, 0.08, 0.30, 1.7)],
            [(0.47, 0.09, 0.20, 0.75, 1.0), (0.30, 0.06, 0.15, 0.40, 0.7), (0.57, 0.04, 0.10, 0.30, 1.5)])):
        edge = base + wave * line(cv.W, 340 + j * 7, beta=3.6, K=10, span=span)
        dy = edge[None, :] - cv.Y                                   # above the lower edge: positive
        prof = np.where(dy > 0, np.exp(-np.clip(dy, 0, None) / length), np.exp(-(dy / 0.012) ** 2))
        env = smooth(0.45 + 0.6 * line(cv.W, 350 + j * 7, beta=3.2, K=8, span=span))[None, :]
        h = np.clip(dy / (length * 2.2), 0, 1)
        col = ramp(h, [(0, '#49ffa0'), (0.30, '#2fe0b0'), (0.62, '#3f8fe8'), (1, '#9a55e0')])
        glow += col * (prof * env * rays * gain)[..., None]
    glow = blur(glow, 2.5 * cv.u) * 0.42 + blur(glow, 22 * cv.u) * 0.28
    sky = sky + glow * step(hz, hz - 0.03, cv.Y)[..., None]
    shore = skyline(cv, 371, hz + 0.004, cv.pick(0.055, 0.07), rough=0.35, span=1.3)
    far = skyline(cv, 381, hz + 0.004, cv.pick(0.030, 0.04), rough=0.2, span=2.1)
    sky = over(sky, '#0a1c26', below(cv, far) * 0.92)
    sky = over(sky, '#02080d', below(cv, shore))
    img = water(cv, sky, hz, 39, rough=0.55, dark=0.82, tint='#04121a', tint_amount=0.25, squash=cv.pick(1.25, 1.15))
    return vignette(cv, img, 0.22)


def moon_path(cv):
    """The full moon over open sea, and its road across the water."""
    hz = cv.pick(0.58, 0.60)
    mx, my, r = cv.pick((0.5, 0.27, 0.030), (0.5, 0.26, 0.050))
    sky = vgrad(cv, [(0, '#040813'), (0.35, '#0a1630'), (hz - 0.10, '#14274a'), (hz, '#223a5f'), (1, '#223a5f')])
    sky += stars(cv, 44, 1500, 0, hz, bright=0.7) * step(hz, hz - 0.2, cv.Y)[..., None]
    face, d = disc(cv, mx, my, r, soft=0.8 / cv.H)
    sky = add(sky, '#cfdcf5', np.exp(-(d / (r * 2.6)) ** 1.2) * 0.16 + np.exp(-(d / (r * 9)) ** 1.3) * 0.07)
    cl = field(cv, 45, beta=3.4, sx=5.0, sy=0.9, kmin=1.5)
    veil = step(0.3, 1.8, cl) * np.exp(-((cv.Y - (my + 0.12)) / 0.14) ** 2)
    lit = np.exp(-(d / 0.35) ** 1.3)
    sky = sky * (1 - veil[..., None] * 0.55) + (lin('#1a2a48')[None, None, :] + lin('#b8c8e8')[None, None, :] * (lit * 0.55)[..., None]) * (veil[..., None] * 0.55)
    maria = field(cv, 48, beta=2.6, kmin=18)
    mirror = sky                                                 # the water shows the moon's light, not its disc
    sky = sky * (1 - face[..., None]) + (lin('#f4f1e4')[None, None, :] * (1.15 - 0.10 * smooth(0.5 + 0.5 * maria))[..., None]) * face[..., None]
    img = water(cv, mirror, hz, 49, rough=1.7, dark=0.85, tint='#061425', tint_amount=0.30, squash=cv.pick(0.9, 0.8))
    img = np.where((cv.Y < hz)[..., None], sky, img)
    dd = np.clip((cv.Y - hz) / (1 - hz), 0, 1)
    col = np.exp(-((cv.X - mx) * cv.asp / (0.035 + 0.13 * dd)) ** 2) * step(hz, hz + 0.01, cv.Y)
    glint = np.clip(field(cv, 50, beta=1.3, sx=7.0, sy=0.45, kmin=16) + 0.1, 0, None) ** 1.6
    img = add(img, '#dfe8fa', col * glint * (0.26 + 0.10 * dd))
    img = over(img, '#3a5278', np.exp(-((cv.Y - hz) / 0.008) ** 2) * 0.35)
    return vignette(cv, img, 0.28)


def _conifer(rng, x, foot, h, wd):
    """One fir as a polygon: tiers that widen downward, ragged at the tips."""
    n = int(9 + h * 26 + rng.integers(0, 4))
    left, right = [], []
    for k in range(n + 1):
        f = k / n
        y = foot - h + h * 0.94 * f ** 1.08
        w = wd * (0.05 + 0.95 * f ** 0.9) * (0.75 + 0.5 * rng.random())
        drop = h * 0.035 * (0.6 + 0.8 * rng.random())
        right += [(x + w, y + drop), (x + w * (0.35 + 0.2 * rng.random()), y + drop * 0.35)]
        left += [(x - w * (0.9 + 0.2 * rng.random()), y + drop), (x - w * (0.35 + 0.2 * rng.random()), y + drop * 0.35)]
    trunk = wd * 0.07
    return [(x, foot - h)] + right + [(x + trunk, foot - h * 0.05), (x + trunk, foot + 0.02), (x - trunk, foot + 0.02), (x - trunk, foot - h * 0.05)] + left[::-1]


def misty_forest(cv):
    """Firs standing in morning mist, row behind row."""
    img = vgrad(cv, [(0, '#dfe6de'), (0.35, '#cfd9d0'), (0.7, '#b4c3ba'), (1, '#9bada4')])
    sx, sy = cv.pick((0.62, 0.20), (0.66, 0.22))
    d = np.sqrt(((cv.X - sx) * cv.asp) ** 2 + (cv.Y - sy) ** 2)
    img = add(img, '#fff4d8', np.exp(-(d / 0.30) ** 1.5) * 0.30)
    rng = np.random.default_rng(606)
    rows = cv.pick(
        [(0.50, 0.11, 30, '#b3c3ba'), (0.58, 0.16, 22, '#97aaa1'), (0.68, 0.22, 16, '#74897f'), (0.79, 0.30, 11, '#4c6258'), (0.92, 0.40, 8, '#27392f'), (1.06, 0.52, 6, '#0f1d17')],
        [(0.52, 0.17, 46, '#b3c3ba'), (0.61, 0.24, 34, '#97aaa1'), (0.72, 0.32, 25, '#74897f'), (0.85, 0.44, 17, '#4c6258'), (1.00, 0.58, 12, '#27392f'), (1.18, 0.78, 9, '#0f1d17')])
    fogs = ['#d3dcd4', '#c3cfc6', '#aebdb3', '#8fa298', '#6b8176', '#3f5449']
    for i, (foot, height, count, colour) in enumerate(rows):
        ground = foot + 0.012 * line(cv.W, 610 + i, beta=3.2, K=10)
        trees = []
        for k in range(count):
            x = (k + 0.5 + (rng.random() - 0.5) * 0.9) / count
            h = height * (0.55 + 0.6 * rng.random())
            gy = float(ground[int(np.clip(x, 0, 0.999) * cv.W)])
            trees.append(_conifer(rng, x * cv.asp, gy, h, h * (0.15 + 0.05 * rng.random())))

        def draw(dr, W, H, trees=trees):
            for poly in trees:
                dr.polygon([(px / cv.asp * W, py * H) for px, py in poly], fill=255)

        m = np.maximum(shapes(cv, draw), below(cv, ground))
        m = blur(m, ((len(rows) - 1 - i) * 0.9 + 0.5) * cv.u)          # the far rows are softer
        img = over(img, colour, m)
        veil = field(cv, 620 + i, beta=3.2, sx=4.0, sy=1.0, kmin=1.2)
        fog = smooth((cv.Y - (foot - height * 0.9)) / (height * 1.4)) * (0.6 + 0.3 * veil) * (0.70 - 0.09 * i)
        img = over(img, fogs[i], np.clip(fog, 0, 1))
    rays = zoom_blur(np.exp(-(d / 0.10) ** 2), sx, sy, reach=3.0, n=40)
    img = add(img, '#fff1cf', rays * 0.35)
    return vignette(cv, img, 0.25)


def nebula(cv):
    """A cloud of gas and dust between the stars."""
    g1, g2 = field(cv, 71, beta=3.4, kmin=1.0), field(cv, 72, beta=3.4, kmin=1.0)
    a = warp(cv, field(cv, 73, beta=3.6, kmin=1.0), g1, g2, 0.03)
    b = warp(cv, field(cv, 74, beta=3.6, kmin=1.0), g2, g1, 0.03)
    c = warp(cv, field(cv, 75, beta=3.3, kmin=2.0), g1, g2, 0.03)
    cx, cy = cv.pick((0.5, 0.36), (0.42, 0.5))
    d = np.sqrt(((cv.X - cx) * cv.asp / cv.pick(0.70, 0.95)) ** 2 + ((cv.Y - cy) / cv.pick(0.58, 0.60)) ** 2)
    env = np.exp(-d ** 2.0)
    rose = smooth(0.45 + 0.38 * a) * env
    teal = smooth(0.45 + 0.38 * b) * np.exp(-(d / 1.3) ** 2.0)
    dust = smooth(0.1 + 0.45 * c) * env
    wisps = np.exp(-(np.abs(a - b) / 0.35) ** 2) * env
    img = vgrad(cv, [(0, '#03040b'), (0.5, '#060714'), (1, '#04050c')])
    img = add(img, '#17336f', teal * 0.34)
    img = add(img, '#2c8794', teal ** 2 * 0.16)
    img = add(img, '#8f2f5c', rose * 0.34)
    img = add(img, '#ff9f86', rose ** 2 * wisps * 0.30)
    img = add(img, '#ffe1c0', (rose * teal) ** 2 * 0.55)
    img = img * (1 - 0.55 * dust * (1 - 0.5 * rose))[..., None]
    lum = np.clip(rose + teal, 0, 1)
    img += stars(cv, 76, 4200, bright=0.9, glow=3.0)
    img += stars(cv, 77, 30000, bright=0.7, density=np.clip(0.25 + lum, 0, 1), faint=0.7, cap=0.8)
    return vignette(cv, img, 0.35)


def rain_hills(cv):
    """Green hills in soft rain, the far ones lost in it."""
    hz = cv.pick(0.50, 0.46)
    img = vgrad(cv, [(0, '#8d9a9c'), (0.25, '#a9b5b3'), (hz, '#c7d0c9'), (1, '#c7d0c9')])
    cloud = field(cv, 701, beta=3.4, sx=2.2, sy=1.0, kmin=1.0)
    img = over(img, '#6f7d82', smooth(0.45 + 0.4 * cloud) * step(hz + 0.05, 0.0, cv.Y) * 0.55)
    k = cv.pick(1.0, 0.9)
    layers = [
        (hz + 0.02, 0.07 * k, '#a9b9ad', 0.10, 2.4),
        (hz + 0.09, 0.08 * k, '#87a08c', 0.10, 1.7),
        (hz + 0.18, 0.09 * k, '#62845f', 0.08, 2.0),
        (hz + 0.28, 0.10 * k, '#436b40', 0.08, 1.4),
        (hz + 0.40, 0.11 * k, '#2a4f2b', 0.06, 1.8),
        (hz + 0.53, 0.12 * k, '#16321a', 0.06, 1.2),
    ]
    img = ridges(cv, img, layers, 710, ['#c9d2ca', '#b3c2b4', '#93ab93', '#6f9070', '#4a7049', '#2a4c2c'], fog=0.8)
    grass = field(cv, 720, beta=1.8, sx=0.5, sy=2.0, kmin=30)
    img = img * (1 + 0.035 * grass * step(hz + 0.25, 1.0, cv.Y))[..., None]
    rain = field(cv, 721, beta=1.6, sx=0.22, sy=18.0, kmin=10)
    veil = smooth(0.5 + 0.45 * field(cv, 722, beta=3.2, kmin=1.0))
    img = over(img, '#d6ddd8', np.clip(rain, 0, 3) * 0.035 * (0.5 + veil))
    img = over(img, '#c2ccc6', veil * 0.16 * step(1.0, hz - 0.1, cv.Y))
    return vignette(cv, img, 0.22)


SCENES = {
    'm-light-breaks': (light_breaks, 'fields', 'Light through a break in the cloud'),
    'm-aurora-lake': (aurora_lake, 'night', 'Northern lights over a lake'),
    'm-moon-path': (moon_path, 'sea', "The moon's road on the sea"),
    'm-misty-forest': (misty_forest, 'green', 'Firs in the morning mist'),
    'm-nebula': (nebula, 'space', 'A nebula'),
    'm-rain-hills': (rain_hills, 'green', 'Green hills in the rain'),
}
