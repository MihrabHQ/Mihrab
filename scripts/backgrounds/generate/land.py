"""Scenes built on a lit height map: peaks, dunes, cloud from above."""
import numpy as np
from scipy import ndimage
from core import add, blur, disc, field, lin, over, ramp, smooth, stars, step, vgrad, vignette
from nature import milky_way
from terrain import light, tile, view

G = 1536


def lowest(h, seed=0):
    """A valley floor to stand on: (x, z) of the lowest broad hollow."""
    b = ndimage.gaussian_filter(h, G / 24, mode='wrap')
    z, x = np.unravel_index(np.argmin(b), b.shape)
    return x / G, z / G


def _mountains(seed):
    broad = tile(G, seed, beta=3.9, kmin=1.0)
    ridged = 1 - np.abs(tile(G, seed + 1, beta=3.4, kmin=1.6, kmax=22)) * 1.1
    fine = 1 - np.abs(tile(G, seed + 2, beta=3.0, kmin=7, kmax=70)) * 1.2
    h = 0.6 * broad + 0.5 * np.clip(ridged, -1, 1) * (0.7 + 0.3 * np.tanh(broad)) + 0.022 * fine
    return (h - h.min()) / (h.max() - h.min())


def alpenglow(cv):
    """The last light on the high peaks, the valleys already in shadow."""
    hzn = cv.pick(0.60, 0.58)
    img = vgrad(cv, [(0, '#18214d'), (0.28, '#383f80'), (hzn - 0.24, '#80689d'), (hzn - 0.10, '#d9979a'), (hzn + 0.02, '#f4c0a2'), (1, '#f4c0a2')])
    wisps = field(cv, 81, beta=2.9, sx=6.0, sy=0.8)
    a = step(0.7, 1.9, wisps) * np.exp(-((cv.Y - (hzn - 0.26)) / 0.09) ** 2) * 0.55
    img = over(img, '#f0a39b', a)
    h = _mountains(830) * 0.22
    cx, cz = lowest(h)
    direct, sky = light(h, sun_az=-np.pi * 0.30, sun_el=np.radians(4.0), soft=0.006)
    snow = smooth((h / 0.22 - 0.50) / 0.22) * (0.6 + 0.4 * sky)
    mask, z, (d, s, sn, hh) = view(cv, h, [direct, sky, snow, h], cam=(cx, 0.03, cz), horizon=hzn + cv.pick(0.26, 0.30),
                                   focal=cv.pick(1.7, 1.25), znear=0.012, zfar=3.0, K=2000, fov=cv.pick(0.59, 0.8), yaw=cv.pick(0.35, 0.35))
    rock = lin('#4a4a78')[None, None, :] * (0.55 + 0.55 * s)[..., None]
    rock = rock * (1 - sn[..., None]) + lin('#9d9cc8')[None, None, :] * sn[..., None] * (0.6 + 0.5 * s)[..., None]
    glow = lin('#ff9c7e')[None, None, :] * (0.55 + 0.75 * sn)[..., None] + lin('#ffd3a8')[None, None, :] * 0.25
    land = rock + glow * (d * 1.15)[..., None]
    fog = 1 - np.exp(-z / 1.1)
    low = np.exp(-np.clip(hh, 0, None) / 0.03)                       # mist lying in the valleys
    haze = np.clip(fog * 0.95 + low * 0.55 * (0.3 + fog), 0, 1)[..., None]
    air = ramp(np.clip(z / 2.6, 0, 1), [(0, '#5a5a92'), (0.5, '#9a86b4'), (1, '#e3a9a6')])
    land = land * (1 - haze) + air * haze
    img = img * (1 - mask[..., None]) + land * mask[..., None]
    return vignette(cv, img, 0.24)


def _dunes(seed):
    y, x = np.mgrid[0:G, 0:G].astype(np.float32) / G
    w1, w2 = tile(G, seed, beta=3.6, kmin=1.0), tile(G, seed + 1, beta=3.4, kmin=1.0)
    amp = 0.55 + 0.45 * np.tanh(tile(G, seed + 2, beta=3.8) * 1.2)

    def saw(phase, lee=0.28):
        p = phase % 1.0
        return np.where(p < 1 - lee, p / (1 - lee), (1 - p) / lee)

    big = saw(x * 14 + y * 3.0 + 0.085 * w1) ** 1.2
    h = big * amp
    h = ndimage.gaussian_filter(h, 1.4, mode='wrap')
    ripple = np.sin((x * 260 + y * 40 + 2.0 * w2) * 2 * np.pi) * 0.5 + 0.5
    return ((h - h.min()) / (h.max() - h.min())).astype(np.float32), ripple.astype(np.float32)


def golden_dunes(cv):
    """Dunes at first light: one face in the sun, the other still cool."""
    hzn = cv.pick(0.44, 0.42)
    img = vgrad(cv, [(0, '#5d7fae'), (0.18, '#8fa7c6'), (hzn - 0.14, '#e6c6a6'), (hzn - 0.03, '#f8d9a8'), (hzn + 0.02, '#fbe3b8'), (1, '#fbe3b8')])
    sxp = cv.pick(0.18, 0.20)
    d0 = np.sqrt(((cv.X - sxp) * cv.asp * 0.6) ** 2 + (cv.Y - (hzn - 0.03)) ** 2)
    img = add(img, '#ffe0a0', np.exp(-(d0 / 0.22) ** 1.3) * 0.45)
    h0, ripple = _dunes(900)
    h = h0 * 0.022
    direct, sky = light(h, sun_az=np.pi * 0.86, sun_el=np.radians(9), soft=0.002)
    mask, z, (d, s, rp) = view(cv, h, [direct, sky, ripple], cam=(0.42, 0.034, 0.10), horizon=hzn + 0.03,
                               focal=cv.pick(1.35, 1.0), znear=0.02, zfar=2.6, fov=cv.pick(0.74, 1.0), yaw=0.55)
    near = np.exp(-z / 0.25)
    lit = lin('#f2b574')[None, None, :] * (0.55 + 0.6 * d)[..., None] * (1 + 0.09 * (rp - 0.5) * near)[..., None]
    shade = lin('#7a5a63')[None, None, :] * (0.55 + 0.55 * s)[..., None]
    k = smooth(d * 1.6)[..., None]
    land = shade * (1 - k) + lit * k
    fog = (1 - np.exp(-z / 0.9))[..., None]
    land = land * (1 - fog) + lin('#f3cfa6')[None, None, :] * fog
    img = img * (1 - mask[..., None]) + land * mask[..., None]
    return vignette(cv, img, 0.2)


def dunes_starlight(cv):
    """Dunes under the Milky Way."""
    hzn = cv.pick(0.66, 0.62)
    img = vgrad(cv, [(0, '#03050d'), (0.4, '#081026'), (hzn - 0.10, '#16224a'), (hzn + 0.02, '#34365f'), (1, '#34365f')])
    img, glow = milky_way(cv, img, 0.5, cv.pick(0.28, 0.26), cv.pick(1.05, 0.45), cv.pick(0.10, 0.12), 61)
    img += stars(cv, 3, 4200, 0, hzn + 0.04, bright=1.0, glow=3.0)
    img += stars(cv, 4, 70000, 0, hzn + 0.04, bright=0.9, density=np.clip(glow * 1.2, 0, 1), faint=0.7, cap=0.9)
    img = add(img, '#8a7fa8', np.exp(-((cv.Y - hzn) / 0.06) ** 2) * 0.07)
    h0, ripple = _dunes(900)
    h = h0 * 0.022
    direct, sky = light(h, sun_az=np.pi * 0.80, sun_el=np.radians(12), soft=0.003)       # the light of the sky's bright band
    mask, z, (d, s) = view(cv, h, [direct, sky], cam=(0.42, 0.034, 0.10), horizon=hzn + 0.03,
                           focal=cv.pick(1.35, 1.0), znear=0.02, zfar=2.6, fov=cv.pick(0.74, 1.0), yaw=0.55)
    land = lin('#1a2148')[None, None, :] * (0.5 + 0.7 * s)[..., None] + lin('#7d88cc')[None, None, :] * (d * 0.85)[..., None]
    fog = (1 - np.exp(-z / 0.8))[..., None]
    land = land * (1 - fog) + lin('#2c2f58')[None, None, :] * fog
    img = img * (1 - mask[..., None]) + land * mask[..., None]
    return vignette(cv, img, 0.22)


def _cloud_tops(seed):
    a = tile(G, seed, beta=3.6, kmin=1.5)
    b = np.abs(tile(G, seed + 1, beta=3.5, kmin=3))
    c = np.abs(tile(G, seed + 2, beta=3.2, kmin=9))
    h = smooth(0.5 + 0.38 * a) * (0.6 + 0.45 * b) + 0.035 * c
    return ((h - h.min()) / (h.max() - h.min())).astype(np.float32)


def sea_of_clouds(cv):
    """Above the cloud at sunrise."""
    hzn = cv.pick(0.47, 0.46)
    img = vgrad(cv, [(0, '#22386f'), (0.20, '#52659d'), (hzn - 0.18, '#b39ab4'), (hzn - 0.06, '#f4bc9b'), (hzn, '#ffdfae'), (1, '#ffdfae')])
    sxp = 0.5
    d0 = np.sqrt(((cv.X - sxp) * cv.asp * 0.6) ** 2 + (cv.Y - hzn) ** 2)
    img = add(img, '#ffd28f', np.exp(-(d0 / 0.20) ** 1.3) * 0.5)
    sun, ds = disc(cv, sxp, hzn - 0.012, cv.pick(0.020, 0.034), soft=1.5 / cv.H)
    img = add(img, '#fff2cf', sun * 0.9 + np.exp(-(ds / 0.05) ** 1.2) * 0.35)
    high = field(cv, 100, beta=2.8, sx=7.0, sy=0.7)
    a = step(0.7, 1.9, high) * np.exp(-((cv.Y - (hzn - 0.26)) / 0.10) ** 2) * 0.5
    img = over(img, '#f3a9a0', a)
    h = _cloud_tops(1010) * 0.040
    direct, sky = light(h, sun_az=np.pi * 0.5, sun_el=np.radians(5), soft=0.02)
    mask, z, (d, s, hh) = view(cv, h, [direct, sky, h], cam=(0.5, 0.06, 0.0), horizon=hzn + 0.02,
                               focal=cv.pick(1.1, 1.0), znear=0.03, zfar=3.2, fov=cv.pick(0.9, 1.0))
    body = hh / 0.040
    shade = ramp(np.clip(0.25 + 0.55 * body + 0.2 * s, 0, 1), [(0, '#3d4a7c'), (0.45, '#6f73a4'), (1, '#a99bbd')])
    toward = np.exp(-(((cv.X - sxp) * cv.asp) / 0.45) ** 2)
    deck = shade + lin('#ffbe8c')[None, None, :] * (d * (0.55 + 0.35 * toward))[..., None] + lin('#ffd9b0')[None, None, :] * ((1 - s) * 0.10 * toward)[..., None]
    fog = (1 - np.exp(-z / 0.75))[..., None]
    deck = deck * (1 - fog) + (lin('#f6c9a2')[None, None, :] * (0.8 + 0.3 * toward[..., None])) * fog
    img = img * (1 - mask[..., None]) + deck * mask[..., None]
    img = add(img, '#ffe2b0', np.exp(-((cv.Y - hzn) / 0.012) ** 2) * 0.25)
    return vignette(cv, img, 0.22)


SCENES = {
    'm-alpenglow': (alpenglow, 'mountains', 'Last light on the peaks'),
    'm-golden-dunes': (golden_dunes, 'mountains', 'Dunes at first light'),
    'm-dunes-starlight': (dunes_starlight, 'night', 'Dunes under the Milky Way'),
    'm-sea-of-clouds': (sea_of_clouds, 'dawn', 'Above the cloud at sunrise'),
}
