"""Skies, ridges, sea and light: the calm and the moving pictures."""
import numpy as np
from scipy import ndimage
from core import (F, add, below, blur, disc, field, lin, line, over, ramp, screen, smooth, stars, step, vgrad,
                  vignette, zoom_blur)


def skyline(cv, seed, base, amp, rough=0.35, span=1.0, broad=3.0):
    """One ridge line: broad shoulders with sharper peaks on them. Returns y per column."""
    a = line(cv.W, seed, beta=broad, K=48, span=span)
    b = line(cv.W, seed + 1, beta=2.3, K=160, span=span * 0.7)
    peaks = 1 - 2 * np.abs(np.tanh(b * 0.9))
    c = line(cv.W, seed + 2, beta=1.9, K=160, span=span * 0.25) * 0.06
    return base - amp * (a * (1 - rough) * 0.55 + peaks * rough * 0.5 + c * rough)


def ridges(cv, img, layers, seed, mist=None, fog=0.75):
    """
    Ridge lines, far to near. Each layer: (base_y, height, '#crest colour', rough, span).
    Mist lies level in the valleys, in the colour of the air behind.
    """
    for i, (base, amp, colour, rough, span) in enumerate(layers):
        prof = skyline(cv, seed + i * 17, base, amp, rough * cv.pick(0.55, 1.0), span * cv.pick(1.5, 1.0))
        m = below(cv, prof)
        drift = field(cv, seed + 900 + i, beta=3.0, sx=4.0, sy=1.0, kmin=1.5)
        level = base - amp * 0.15                                   # the mist starts a little under the crests
        depth = smooth((cv.Y - level + drift * amp * 0.25) / max(0.03, amp * 1.5))
        c = lin(colour)
        foot = lin(mist[i]) if mist else c
        k = (depth * fog)[..., None]
        col = c[None, None, :] * (1 - k) + foot[None, None, :] * k
        img = img * (1 - m[..., None]) + col * m[..., None]
    return img


def water(cv, sky, hz, seed, rough=1.0, dark=0.78, tint='#0d2c3a', tint_amount=0.25, squash=1.0):
    """The sky above hz, and below it its reflection on water that ripples more toward the viewer."""
    H, W = cv.H, cv.W
    d = np.clip((cv.Y - hz) / (1 - hz), 0, 1)                    # 0 at the horizon, 1 at the foot
    n = field(cv, seed, beta=2.2, sx=6.0, sy=1.0, kmin=3)        # long crests lying across the view
    v = 1.0 / (d + 0.08)                                         # perspective: rows crowd toward the horizon
    uu = (cv.X - 0.5) * v
    r = ndimage.map_coordinates(n, [(v * 0.13 % 1.0) * H, ((uu * 0.16 + 0.5) % 1.0) * W], order=1, mode='wrap')
    r2 = ndimage.map_coordinates(n, [((v * 0.41 + 0.37) % 1.0) * H, ((uu * 0.45 + 0.21) % 1.0) * W], order=1, mode='wrap')
    r = (r * 0.65 + r2 * 0.35) * rough
    ym = hz - (cv.Y - hz) * squash + r * 0.016 * (0.25 + d)      # the mirrored row, pushed about by the ripples
    xm = cv.X + r * 0.003 * d
    ref = np.stack([ndimage.map_coordinates(sky[..., c], [np.clip(ym, 0, hz) * H, np.clip(xm, 0, 1) * W], order=1, mode='nearest') for c in range(3)], -1)
    ref = ref * dark * (1 - 0.30 * d[..., None])
    ref = ref * (1 - tint_amount) + lin(tint) * tint_amount * (0.6 + 0.4 * ref.mean(-1, keepdims=True))
    ref *= (1 + 0.07 * r * (0.3 + d))[..., None]
    m = step(hz - 0.5 / H, hz + 0.5 / H, cv.Y)[..., None]
    return sky * (1 - m) + ref * m


def crescent(cv, cx, cy, r, phase=0.72, angle=-0.6, colour='#fff3d6'):
    """A thin moon: the lit limb, the earthshine on the rest, and its halo."""
    lit, d = disc(cv, cx, cy, r, soft=0.6 / cv.H)
    ox, oy = np.cos(angle) * r * phase, np.sin(angle) * r * phase
    cut, _ = disc(cv, cx + ox / cv.asp, cy + oy, r * 1.0, soft=0.8 / cv.H)
    limb = np.clip(lit - cut, 0, 1)
    c = lin(colour)
    out = c[None, None, :] * limb[..., None] * 1.25
    out += c[None, None, :] * (lit * cut * 0.035)[..., None]
    halo = np.exp(-(d / (r * 1.8)) ** 1.1) * 0.07 + np.exp(-(d / (r * 6)) ** 1.3) * 0.02
    return out + c[None, None, :] * halo[..., None], limb


# ── the scenes ───────────────────────────────────────────────────────

def blue_hour_ridges(cv):
    """Ridge behind ridge in the mist, the hour after sunset."""
    hz = cv.pick(0.58, 0.56)
    img = vgrad(cv, [(0, '#0f1c38'), (0.30, '#1f3a63'), (hz - 0.14, '#5c7ea6'), (hz - 0.03, '#b4bfd0'), (hz + 0.04, '#e6d6cc'), (1, '#e6d6cc')])
    haze = field(cv, 41, beta=3.2, sx=5.0, sy=1.0)
    img = over(img, '#c9d3e4', np.clip(haze * 0.5 + 0.2, 0, 1) * step(0.15, hz, cv.Y) * 0.14)
    img += stars(cv, 5, 700, 0, hz * 0.55, bright=0.7) * step(hz * 0.55, 0, cv.Y)[..., None]
    k = cv.pick(1.0, 0.85)
    layers = [
        (hz + 0.020, 0.060 * k, '#a9b8ce', 0.20, 1.6),
        (hz + 0.075, 0.075 * k, '#8499b8', 0.28, 1.2),
        (hz + 0.140, 0.090 * k, '#5d789d', 0.32, 1.5),
        (hz + 0.215, 0.105 * k, '#3b567e', 0.36, 1.1),
        (hz + 0.300, 0.115 * k, '#213a5d', 0.32, 1.4),
        (hz + 0.395, 0.125 * k, '#0f1e37', 0.30, 1.0),
    ]
    mist = ['#d5d6dd', '#bcc7d8', '#9db0ca', '#7b93b4', '#56719a', '#2c456b']
    img = ridges(cv, img, layers, 300, mist)
    return vignette(cv, img, 0.22)


def still_sea_dawn(cv):
    """A flat sea before sunrise, the light still under the horizon."""
    hz = cv.pick(0.60, 0.60)
    sky = vgrad(cv, [(0, '#2c466f'), (0.22, '#5874a0'), (hz - 0.20, '#a9b3cc'), (hz - 0.08, '#eec3ad'), (hz, '#fbdcb4'), (1, '#fbdcb4')])
    d = np.sqrt((cv.XA * 0.55) ** 2 + (cv.Y - hz) ** 2)
    sky = add(sky, '#ffcf8f', np.exp(-(d / 0.16) ** 1.4) * 0.55)
    streaks = field(cv, 12, beta=2.6, sx=7.0, sy=0.8)
    band = np.exp(-((cv.Y - (hz - 0.13)) / 0.07) ** 2)
    a = step(0.35, 1.3, streaks) * band * 0.75
    lit = step(hz - 0.22, hz - 0.03, cv.Y)
    cloud = ramp(lit, [(0, '#6e7fa6'), (0.6, '#d99a93'), (1, '#ffc79a')])
    sky = sky * (1 - a[..., None]) + cloud * a[..., None]
    img = water(cv, sky, hz, 77, rough=0.8, dark=0.86, tint='#3b5f7a', tint_amount=0.22, squash=cv.pick(1.35, 1.25))
    img = over(img, '#fde6c8', np.exp(-((cv.Y - hz) / 0.006) ** 2) * 0.5)
    return vignette(cv, img, 0.18)


def crescent_dusk(cv):
    """The new moon low in the west, with the evening star beside it."""
    hz = cv.pick(0.86, 0.80)
    img = vgrad(cv, [(0, '#060a1a'), (0.28, '#0f1838'), (0.52, '#262a5e'), (0.70, '#5c3d6f'), (hz - 0.05, '#c9745c'), (hz + 0.03, '#f3b377'), (1, '#f3b377')])
    wisps = field(cv, 9, beta=2.8, sx=6.0, sy=0.8)
    a = step(0.5, 1.6, wisps) * np.exp(-((cv.Y - (hz - 0.10)) / 0.08) ** 2) * 0.5
    img = over(img, '#3a2a52', a)
    img += stars(cv, 21, 1400, 0, 0.6, bright=0.8) * step(0.62, 0.1, cv.Y)[..., None]
    mx, my, r = cv.pick((0.66, 0.30, 0.040), (0.70, 0.30, 0.070))
    moon, _ = crescent(cv, mx, my, r, phase=0.30, angle=-0.95)
    img = img + moon
    vx, vy = mx - cv.pick(0.20, 0.10), my + cv.pick(0.07, 0.13)
    _, dv = disc(cv, vx, vy, 0.001)
    img = add(img, '#fff6e6', np.exp(-(dv / (0.0022)) ** 2) * 1.6 + np.exp(-(dv / 0.012) ** 1.2) * 0.12)
    layers = [(hz + 0.03, 0.045, '#3a2646', 0.25, 1.5), (hz + 0.07, 0.055, '#170f24', 0.3, 1.1), (hz + 0.12, 0.06, '#0a0714', 0.3, 1.8)]
    img = ridges(cv, img, layers, 520, ['#6a3d55', '#24152f', '#0a0714'], fog=0.5)
    return vignette(cv, img, 0.25)


def milky_way(cv, img, cx, cy, ang, w, seed, gain=1.0, reach=0.8):
    """The band of the galaxy across the sky: its glow, its dust, and the crowd of faint stars in it."""
    dist = (cv.XA - (cx - 0.5) * cv.asp) * np.sin(ang) - (cv.Y - cy) * np.cos(ang)
    along = (cv.XA - (cx - 0.5) * cv.asp) * np.cos(ang) + (cv.Y - cy) * np.sin(ang)
    soft = field(cv, seed, beta=3.0, kmin=1.5)
    dust = field(cv, seed + 1, beta=2.6, kmin=2.5)
    wob = dist + soft * w * 0.25
    band = np.exp(-(wob / w) ** 2) * np.exp(-(along / reach) ** 2)
    core = np.exp(-(wob / (w * 0.45)) ** 2) * np.exp(-(along / (reach * 0.5)) ** 2)
    lanes = smooth((dust + 0.1) * 0.9) * np.exp(-((wob + w * 0.12) / (w * 0.5)) ** 2)
    glow = band * (0.8 + 0.25 * soft) * (1 - 0.8 * lanes)
    img = add(img, '#8fa0d6', np.clip(glow, 0, None) * 0.11 * gain)
    img = add(img, '#f0c79c', np.clip(core * (0.8 + 0.3 * soft) * (1 - 0.9 * lanes), 0, None) * 0.10 * gain)
    return img, np.clip(glow, 0, 1)


def dunes(cv, img, hz, seed, layers):
    """Dune crests, far to near: a lit face, a shaded face, and a bright edge between them."""
    for i, (base, amp, col, rim, span) in enumerate(layers):
        prof = base + amp * line(cv.W, seed + i * 13, beta=3.8, K=8, span=span) * 0.5
        m = below(cv, prof)
        dep = np.clip(cv.Y - prof[None, :], 0, 1)
        slope = np.gradient(prof) * cv.W
        face = (0.5 + 0.5 * np.tanh(slope * 5))[None, :]
        ripple = field(cv, seed + 50 + i, beta=1.8, sx=6.0, sy=0.5, kmin=30)
        shade = 0.35 + 0.35 * np.exp(-dep / 0.16) + 0.75 * face * np.exp(-dep / 0.10) + 0.03 * ripple
        c = lin(col)[None, None, :] * shade[..., None]
        c = c + lin(rim)[None, None, :] * (np.exp(-dep / 0.0035) * (0.25 + 0.6 * face))[..., None]
        img = img * (1 - m[..., None]) + c * m[..., None]
    return img


def dunes_starlight(cv):
    """Dunes under the Milky Way."""
    hz = cv.pick(0.72, 0.68)
    img = vgrad(cv, [(0, '#03050d'), (0.4, '#081026'), (hz - 0.10, '#16224a'), (hz, '#3a3a66'), (1, '#3a3a66')])
    img, glow = milky_way(cv, img, 0.5, cv.pick(0.30, 0.28), cv.pick(1.05, 0.45), cv.pick(0.10, 0.12), 61)
    sky_mask = step(hz, hz - 0.10, cv.Y)
    img += stars(cv, 3, 4200, 0, hz, bright=1.0) * sky_mask[..., None]
    img += stars(cv, 4, 70000, 0, hz, bright=0.9, density=np.clip(glow * 1.2, 0, 1), faint=0.7, cap=0.9) * sky_mask[..., None]
    img = add(img, '#8a7fa8', np.exp(-((cv.Y - hz) / 0.06) ** 2) * 0.07)
    img = dunes(cv, img, hz, 800, [
        (hz + 0.00, 0.045, '#2b3158', '#8a92c4', 2.4),
        (hz + 0.09, 0.070, '#1c2142', '#6c75aa', 1.6),
        (hz + 0.21, 0.090, '#0f1328', '#4d5588', 1.2)])
    return vignette(cv, img, 0.2)


SCENES = {
    'm-blue-hour-ridges': (blue_hour_ridges, 'mountains', 'Ridges at the blue hour'),
    'm-still-sea-dawn': (still_sea_dawn, 'sea', 'Still sea before sunrise'),
    'm-crescent-dusk': (crescent_dusk, 'night', 'The new moon at dusk'),
    'm-dunes-starlight': (dunes_starlight, 'night', 'Dunes under the Milky Way'),
}
