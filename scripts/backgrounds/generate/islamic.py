"""The Islamic-inspired pictures: geometry in gold, tile and plaster; light through a screen; the niche; the skyline."""
import numpy as np
from scipy import ndimage
from core import add, blur, disc, field, lin, line, over, ramp, shapes, smooth, stars, step, vgrad, vignette, zoom_blur
import patterns as P


def _lines(cv, kind, cell, width, origin=(0.5, 0.5), rot=0.0):
    return P.draw_lines(cv, P.pattern(kind, *P.extent(cv, cell)), cell, width, origin, rot)


def _relief(cv, height, lx=-0.55, ly=-0.65, depth=1.0):
    """Light across a height map from the upper left: the brightness of each slope, about 0.5 on the flat."""
    gy, gx = np.gradient(height)
    k = depth * 220 / cv.u
    return np.clip(0.5 - (gx * lx + gy * ly) * k, 0, 1.4)


def girih_night(cv):
    """Eight-pointed stars in gold line on deep teal."""
    cell = cv.pick(0.36, 0.40)
    L, lab, cls, n = P.cells(cv, '8', cell, 0.0066)
    d = np.sqrt(cv.XA ** 2 + (cv.Y - 0.5) ** 2)
    base = ramp(np.clip(d / 0.75, 0, 1), [(0, '#123844'), (0.5, '#0c2630'), (1, '#06141b')])
    tint = np.array([0.30, -0.10, 0.12, 0.42, 0.0, 0.0, 0.0, 0.0])[np.clip(cls, 0, 7)][lab]
    tint = blur(tint.astype(np.float32), 0.8 * cv.u)
    img = base * (1 + tint)[..., None]
    grain = field(cv, 5, beta=1.6, kmin=40)
    img = img * (1 + 0.035 * grain)[..., None]
    shadow = blur(np.roll(np.roll(L, int(3 * cv.u), 0), int(2 * cv.u), 1), 3.0 * cv.u)
    img = img * (1 - 0.45 * shadow)[..., None]
    soft = blur(L, 1.6 * cv.u)
    sheen = _relief(cv, soft, depth=0.7)
    sweep = 0.75 + 0.35 * smooth(0.5 + 0.5 * field(cv, 6, beta=3.6, kmin=1.0))
    gold = ramp(np.clip(sheen * sweep, 0, 1), [(0, '#5d4318'), (0.45, '#b88f43'), (0.8, '#e9cc85'), (1, '#fff1c4')])
    calm = 0.72 + 0.28 * smooth(d / 0.45)                      # quieter where the words go
    img = img * (1 - (L * calm)[..., None]) + gold * (L * calm)[..., None]
    return vignette(cv, img, 0.35)


def zellige(cv):
    """Cut-tile mosaic: twelve-pointed stars in cobalt, turquoise and cream."""
    cell = cv.pick(0.52, 0.56)
    L, lab, cls, n = P.cells(cv, '12', cell, 0.0038)
    rng = np.random.default_rng(42)
    count = len(cls)
    palette = ['#c99a3d', '#2a8f96', '#1c4a8c', '#e9dfc8', '#1f6f8c', '#e9dfc8', '#14356b', '#e9dfc8']
    cols = np.stack([lin(palette[c % len(palette)]) for c in cls], 0)
    jitter = 1 + (rng.random(count)[:, None] - 0.5) * 0.22
    hue = 1 + (rng.random((count, 3)) - 0.5) * 0.06
    tile = (cols * jitter * hue)[lab]
    edge = ndimage.distance_transform_edt(L < 0.5).astype(np.float32) / cv.u
    bevel = 0.80 + 0.20 * smooth(edge / 5.0)                    # each tile's edge falls away into the grout
    glaze = 1 + 0.07 * field(cv, 43, beta=2.4, kmin=6) + 0.03 * field(cv, 44, beta=1.4, kmin=60)
    img = tile * (bevel * glaze)[..., None]
    img = over(img, '#b9ad94', L * 0.95)
    gloss = smooth(0.5 + 0.5 * field(cv, 45, beta=3.8, kmin=0.8))
    img = add(img, '#ffffff', gloss * (1 - L) * 0.035)
    d = np.sqrt(cv.XA ** 2 + (cv.Y - 0.5) ** 2)
    img = img * (0.62 + 0.38 * np.exp(-(d / 0.75) ** 2))[..., None]      # light pooled on the middle of the wall
    return vignette(cv, img, 0.3)


def carved_plaster(cv):
    """The eight-pointed star cut into pale plaster, lit from one side."""
    cell = cv.pick(0.40, 0.44)
    L, lab, cls, n = P.cells(cv, '8', cell, 0.011, rot=np.pi / 4)
    away = ndimage.distance_transform_edt(L < 0.5).astype(np.float32) / cv.u
    floor = np.array([-0.55, -1.0, -0.7, -1.0, -0.6, -0.6, -0.6, -0.6])[np.clip(cls, 0, 7)][lab].astype(np.float32)
    wall = smooth(away / 9.0)                                     # the cut slopes down from the standing band
    h = blur(floor * wall, 1.6 * cv.u)
    light = _relief(cv, h, depth=3.2)
    occl = np.clip(blur(h, 12 * cv.u) - h, 0, 1)                  # hollows hold shadow
    grain = field(cv, 51, beta=1.5, kmin=30) * 0.015 + field(cv, 52, beta=3.0, kmin=2) * 0.03
    tone = np.clip(light * (1 - 0.30 * occl) * (1 + 0.10 * h) + grain, 0, 1.3)
    img = ramp(np.clip(tone / 1.05, 0, 1), [(0, '#5f4e3c'), (0.30, '#a8937a'), (0.50, '#d8c7ac'), (0.75, '#f0e4cf'), (1, '#fffaf0')])
    sweep = np.clip(1.08 - 0.55 * (cv.X * 0.6 + cv.Y * 0.8), 0.45, 1.1)   # the light falls off across the wall
    img = img * sweep[..., None]
    return vignette(cv, img, 0.25)


def _arch(xc, hw, top, bottom, asp, sharp=1.5, n=40):
    """A pointed arch as a polygon in X/Y units. hw: half-width in X units; sharp: 1 = round, higher = more pointed."""
    hwh = hw * asp                                               # half-width in height units
    R = sharp * hwh
    rise = np.sqrt(R * R - (R - hwh) ** 2)
    spring = top + rise
    a0 = np.arccos((R - hwh) / R)                                # the angle at the apex
    left = [((xc * asp - hwh + (R - R * np.cos(t))) / asp, spring - R * np.sin(t)) for t in np.linspace(0, a0, n)]
    right = [(2 * xc - x, y) for x, y in left[::-1]]
    return left + right + [(xc + hw, bottom), (xc - hw, bottom)]


def _poly_mask(cv, polys):
    def draw(d, W, H):
        for poly in polys:
            d.polygon([(x * W, y * H) for x, y in poly], fill=255)
    return shapes(cv, draw)


def screen_light(cv):
    """Sun through a wooden lattice screen, falling across a dark room."""
    xc, hw, top, bottom = cv.pick((0.66, 0.25, 0.035, 0.335), (0.835, 0.115, 0.07, 0.62))
    A = _poly_mask(cv, [_arch(xc, hw, top, bottom, cv.asp, sharp=1.35)])
    Lm = P.draw_lines(cv, P.pattern('8', *P.extent(cv, 0.075)), 0.075, 0.011, origin=(xc, (top + bottom) / 2))
    holes = A * (1 - Lm)
    wall = vgrad(cv, [(0, '#150e09'), (0.6, '#0f0a07'), (1, '#0a0705')])
    wall = wall * (1 + 0.10 * field(cv, 201, beta=2.2, kmin=4))[..., None]
    frame = np.clip(blur(A, 7 * cv.u) * 1.0 - A, 0, 1)
    img = over(wall, '#2b1a0e', np.clip(frame * 2.2, 0, 1) * 0.8)
    out_d = np.sqrt(((cv.X - (xc + hw * 0.3)) * cv.asp) ** 2 + (cv.Y - (top + (bottom - top) * 0.35)) ** 2)
    sunc = ramp(np.clip(out_d / 0.45, 0, 1), [(0, '#fff6dc'), (0.4, '#ffdfa6'), (1, '#f2a65a')])
    img = img * (1 - holes[..., None]) + sunc * holes[..., None] * 1.15
    img = over(img, '#1b100a', A * Lm * 0.94)                      # the lattice itself, against the light
    img = add(img, '#ffc680', blur(holes, 5 * cv.u) * 0.30 + blur(holes, 26 * cv.u) * 0.22)
    dust = 0.8 + 0.2 * np.tanh(field(cv, 202, beta=3.4, kmin=1.5))
    shafts = zoom_blur(holes, cv.pick(1.9, 1.5), cv.pick(-0.55, -0.9), reach=cv.pick(0.85, 0.95), n=90, small=4)
    shafts = shafts * dust * (1 - A * 0.5)
    img = add(img, '#ffc27a', shafts * 0.70)
    # where the light lands: the screen's pattern laid out on the floor, softened
    ft = cv.pick(0.715, 0.80)
    fy = np.clip((cv.Y - ft) / (1 - ft), 0, 1)
    sx_ = cv.pick(0.34, 0.40)
    u_ = xc + (cv.X - sx_) * cv.pick(1.15, 0.8) + fy * 0.06
    v_ = bottom - fy * (bottom - top) * 1.0
    patch = ndimage.map_coordinates(blur(holes, 3 * cv.u), [np.clip(v_, 0, 1) * (cv.H - 1), np.clip(u_, 0, 1) * (cv.W - 1)], order=1, mode='nearest')
    patch = patch * step(ft, ft + 0.02, cv.Y)
    floor = step(ft - 0.004, ft + 0.004, cv.Y)
    img = over(img, '#120b07', floor * 0.6)
    img = add(img, '#ffb467', blur(patch, 2.5 * cv.u) * 0.75)
    img = add(img, '#ff9b4a', blur(patch, 40 * cv.u) * 0.20)
    return vignette(cv, img, 0.35)


def niche(cv):
    """A prayer niche: the arch plain and softly lit, the wall around it worked in gold line."""
    xc, hw, top = cv.pick((0.5, 0.37, 0.115), (0.5, 0.215, 0.09))
    A = _poly_mask(cv, [_arch(xc, hw, top, 1.2, cv.asp, sharp=1.42)])
    cell = cv.pick(0.20, 0.24)
    L, lab, cls, n = P.cells(cv, '8', cell, 0.0052, origin=(xc, top))
    d = np.sqrt(cv.XA ** 2 + (cv.Y - 0.45) ** 2)
    wallc = ramp(np.clip(d / 0.8, 0, 1), [(0, '#134049'), (0.6, '#0c2a33'), (1, '#06171d')])
    tint = np.array([0.30, -0.10, 0.12, 0.42, 0, 0, 0, 0])[np.clip(cls, 0, 7)][lab].astype(np.float32)
    wallc = wallc * (1 + blur(tint, 0.8 * cv.u))[..., None] * (1 + 0.03 * field(cv, 301, beta=1.6, kmin=40))[..., None]
    sheen = _relief(cv, blur(L, 1.6 * cv.u), depth=0.7)
    gold = ramp(np.clip(sheen * (0.8 + 0.3 * smooth(0.5 + 0.5 * field(cv, 302, beta=3.6))), 0, 1), [(0, '#5d4318'), (0.45, '#b88f43'), (0.8, '#e9cc85'), (1, '#fff1c4')])
    shadow = blur(np.roll(np.roll(L, int(3 * cv.u), 0), int(2 * cv.u), 1), 3.0 * cv.u)
    wallc = wallc * (1 - 0.45 * shadow)[..., None]
    wallc = wallc * (1 - L[..., None] * 0.9) + gold * L[..., None] * 0.9
    # inside the arch: plain plaster, lit from above
    out_px = ndimage.distance_transform_edt(A < 0.5).astype(np.float32) / cv.u     # distance outside the arch
    in_px = ndimage.distance_transform_edt(A >= 0.5).astype(np.float32) / cv.u     # distance inside it
    inner = vgrad(cv, [(0, '#18505c'), (0.45, '#0f3640'), (1, '#071b21')])
    lamp = np.sqrt(cv.XA ** 2 + (cv.Y - (top + 0.20)) ** 2)
    inner = add(inner, '#7fd0c8', np.exp(-(lamp / 0.34) ** 1.6) * 0.07)
    inner = add(inner, '#ffdca6', np.exp(-(lamp / 0.16) ** 1.6) * 0.035)
    inner = inner * (1 + 0.035 * field(cv, 303, beta=2.2, kmin=5))[..., None]
    inner = inner * (0.55 + 0.45 * smooth(in_px / 46.0))[..., None]                   # the niche is deep: its edge is in shadow
    img = wallc * (1 - A[..., None]) + inner * A[..., None]
    # the arch's border: a gold band, and a fine line outside it
    for lo, hi, strength in ((7, 19, 1.0), (27, 30.5, 0.85)):
        band = step(lo - 0.6, lo + 0.6, out_px) * step(hi + 0.6, hi - 0.6, out_px)
        prof = np.sin(np.clip((out_px - lo) / (hi - lo), 0, 1) * np.pi) * band
        lit = _relief(cv, blur(prof, 1.0 * cv.u), depth=1.6)
        g = ramp(np.clip(lit, 0, 1), [(0, '#5d4318'), (0.45, '#b88f43'), (0.8, '#e9cc85'), (1, '#fff1c4')])
        clear = step(lo - 9, lo - 2, out_px) * step(hi + 9, hi + 2, out_px)             # the pattern stops short of the band
        img = over(img, ramp(np.clip(d / 0.8, 0, 1), [(0, '#0f3540'), (1, '#06171d')]), clear * (1 - A) * 0.92)
        img = img * (1 - band[..., None] * strength) + g * band[..., None] * strength
    return vignette(cv, img, 0.34)


def _dome(cx, base, r, tall=1.12, n=48):
    t = np.linspace(-np.pi / 2, np.pi / 2, n)
    x = cx + r * np.sin(t) * (1 + 0.07 * np.cos(t) ** 2)
    y = base - r * tall * np.cos(t) ** 0.72 - r * 0.16 * np.clip(1 - np.abs(t) / 0.30, 0, 1) ** 2
    top = y.min()
    ball = [(cx + r * 0.05 * np.cos(a), top - r * 0.20 + r * 0.05 * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 14)]
    spike = [(cx - r * 0.014, top + r * 0.02), (cx - r * 0.014, top - r * 0.36), (cx + r * 0.014, top - r * 0.36), (cx + r * 0.014, top + r * 0.02)]
    return [list(zip(x, y)), ball, spike]


def _minaret(cx, base, h, w):
    y = lambda f: base - h * f
    return [
        [(cx - w * 0.50, base), (cx - w * 0.40, y(0.60)), (cx + w * 0.40, y(0.60)), (cx + w * 0.50, base)],
        [(cx - w * 0.40, y(0.565)), (cx - w * 0.82, y(0.60)), (cx - w * 0.82, y(0.635)), (cx + w * 0.82, y(0.635)), (cx + w * 0.82, y(0.60)), (cx + w * 0.40, y(0.565))],
        [(cx - w * 0.33, y(0.63)), (cx - w * 0.30, y(0.82)), (cx + w * 0.30, y(0.82)), (cx + w * 0.33, y(0.63))],
        [(cx - w * 0.30, y(0.795)), (cx - w * 0.62, y(0.82)), (cx - w * 0.62, y(0.845)), (cx + w * 0.62, y(0.845)), (cx + w * 0.62, y(0.82)), (cx + w * 0.30, y(0.795))],
        [(cx - w * 0.24, y(0.84)), (cx - w * 0.24, y(0.905)), (cx + w * 0.24, y(0.905)), (cx + w * 0.24, y(0.84))],
        [(cx - w * 0.34, y(0.90)), (cx - w * 0.05, y(1.0)), (cx + w * 0.05, y(1.0)), (cx + w * 0.34, y(0.90))],
        [(cx - w * 0.03, y(0.99)), (cx - w * 0.03, y(1.06)), (cx + w * 0.03, y(1.06)), (cx + w * 0.03, y(0.99))],
        [(cx + w * 0.09 * np.cos(a), y(1.035) + w * 0.09 * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 12)],
    ]


def _rect(x0, x1, top, base):
    return [(x0, base), (x0, top), (x1, top), (x1, base)]


def _mosque(cx, base, k):
    """A mosque in silhouette, k its size: hall, great dome, two half domes, a pair of minarets."""
    p = [_rect(cx - 0.22 * k, cx + 0.22 * k, base - 0.085 * k, base), _rect(cx - 0.10 * k, cx + 0.10 * k, base - 0.12 * k, base)]
    p += _dome(cx, base - 0.115 * k, 0.092 * k)
    p += _dome(cx - 0.15 * k, base - 0.082 * k, 0.045 * k) + _dome(cx + 0.15 * k, base - 0.082 * k, 0.045 * k)
    p += _minaret(cx - 0.255 * k, base, 0.40 * k, 0.034 * k) + _minaret(cx + 0.255 * k, base, 0.40 * k, 0.034 * k)
    wins = [(cx + dx * k, base - 0.040 * k) for dx in (-0.18, -0.135, -0.09, 0.09, 0.135, 0.18)] + [(cx + dx * k, base - 0.075 * k) for dx in (-0.05, 0, 0.05)]
    return p, wins


def _town(rng, x0, x1, base, lo, hi, domes=0.15):
    p = []
    x = x0
    while x < x1:
        w = 0.022 + rng.random() * 0.05
        h = lo + rng.random() * (hi - lo)
        p.append(_rect(x, x + w, base - h, base + 0.01))
        if rng.random() < domes and w > 0.035:
            p += _dome(x + w / 2, base - h, w * 0.36)[:1]
        x += w * (0.85 + 0.3 * rng.random())
    return p


def _palm(d, W, H, asp, cx, base, h, lean, rng):
    px = lambda x: x / asp * W
    py = lambda y: y * H
    pts = [(cx + lean * (f ** 1.6) * h, base - f * h) for f in np.linspace(0, 1, 14)]
    for i in range(len(pts) - 1):
        wd = max(1, int(H * h * (0.050 - 0.022 * i / len(pts))))
        d.line([(px(pts[i][0]), py(pts[i][1])), (px(pts[i + 1][0]), py(pts[i + 1][1]))], fill=255, width=wd)
    tx, ty = pts[-1]
    for a in np.linspace(-170, -10, 11) + rng.normal(0, 5, 11):
        ar = np.radians(a)
        L = h * (0.40 + 0.12 * rng.random())
        prev = (tx, ty)
        for f in np.linspace(0.06, 1, 16):
            x = tx + np.cos(ar) * L * f
            y = ty + np.sin(ar) * L * f * (1 - 0.5 * f) + L * 0.70 * f * f * (0.6 + 0.4 * abs(np.cos(ar)))
            d.line([(px(prev[0]), py(prev[1])), (px(x), py(y))], fill=255, width=max(1, int(H * h * 0.012 * (1.2 - f))))
            leaf = L * 0.20 * np.sin(np.pi * min(1, f * 1.1)) ** 0.7
            d.line([(px(x), py(y)), (px(x - np.cos(ar) * leaf * 0.25), py(y + leaf))], fill=255, width=max(1, int(H * h * 0.006)))
            prev = (x, y)


def maghrib_skyline(cv):
    """A town at sunset: domes and minarets against the last light, the first lamps lit."""
    from nature import crescent, water
    base = cv.pick(0.775, 0.80)
    img = vgrad(cv, [(0, '#10173f'), (0.25, '#2a2a66'), (0.48, '#6a3f7d'), (0.66, '#c2607a'), (base - 0.10, '#f29a62'), (base, '#ffcf87'), (1, '#ffcf87')])
    sxp = cv.pick(0.30, 0.36)
    d0 = np.sqrt(((cv.X - sxp) * cv.asp * 0.55) ** 2 + (cv.Y - base) ** 2)
    img = add(img, '#ffd890', np.exp(-(d0 / 0.20) ** 1.3) * 0.5)
    wisps = field(cv, 401, beta=2.9, sx=6.0, sy=0.8)
    a = step(0.5, 1.7, wisps) * np.exp(-((cv.Y - (base - 0.27)) / 0.12) ** 2) * 0.55
    lit = step(base - 0.42, base - 0.12, cv.Y)
    img = img * (1 - a[..., None]) + ramp(lit, [(0, '#5b3f7a'), (0.6, '#e0708a'), (1, '#ffb27a')]) * a[..., None]
    img += stars(cv, 402, 900, 0, 0.45, bright=0.7, glow=3.0) * step(0.45, 0.05, cv.Y)[..., None]
    mx, my, r = cv.pick((0.74, 0.20, 0.030), (0.80, 0.22, 0.050))
    moon, _ = crescent(cv, mx, my, r, phase=0.30, angle=-0.75)
    img = img + moon
    rng = np.random.default_rng(403)
    asp = cv.asp
    far = _town(rng, -0.05, asp + 0.05, base - 0.012, 0.012, 0.045, domes=0.25)
    far += _mosque(cv.pick(0.44, 0.40), base - 0.012, cv.pick(0.36, 0.42))[0]
    far += _minaret(cv.pick(0.10, 1.30), base - 0.012, cv.pick(0.15, 0.20), 0.013)
    k = cv.pick(0.78, 0.92)
    cxm = cv.pick(0.29, 1.12)
    near, wins = _mosque(cxm, base + 0.012, k)
    near += _town(rng, -0.05, asp + 0.05, base + 0.02, 0.012, 0.05, domes=0.12)
    to_px = lambda polys: polys

    def draw_polys(polys):
        def draw(dr, W, H):
            for poly in polys:
                dr.polygon([(x / asp * W, y * H) for x, y in poly], fill=255)
        return draw

    mf = shapes(cv, draw_polys(far))
    img = over(img, '#8a4a6c', blur(mf, 0.8 * cv.u) * 0.90)
    img = add(img, '#ffb070', np.exp(-((cv.Y - (base - 0.01)) / 0.03) ** 2) * 0.18)       # haze lying on the town
    palms = cv.pick([(0.50, 0.17, 0.10), (0.03, 0.12, -0.08)], [(0.30, 0.20, 0.10), (0.42, 0.14, -0.06), (1.62, 0.17, 0.08)])

    def draw_near(dr, W, H):
        draw_polys(near)(dr, W, H)
        prng = np.random.default_rng(404)
        for x, h, lean in palms:
            _palm(dr, W, H, asp, x, base + 0.02, h, lean, prng)
        dr.rectangle([0, (base + 0.018) * H, W, (base + 0.05) * H], fill=255)

    mn = shapes(cv, draw_near)
    ground = ramp(np.clip((cv.Y - (base - 0.3)) / 0.4, 0, 1), [(0, '#2a1836'), (0.7, '#150c20'), (1, '#0b0612')])
    img = img * (1 - mn[..., None]) + ground * mn[..., None]
    lamps = cv.zeros(0)
    for wx, wy in wins:
        _, dw = disc(cv, wx / asp, wy, 0.001)
        lamps += np.exp(-(dw / (0.0045 * k)) ** 2) * 1.0 + np.exp(-(dw / (0.02 * k)) ** 1.3) * 0.10
    img = add(img, '#ffc56e', lamps * 1.3)
    img = water(cv, img, base + 0.030, 405, rough=0.7, dark=0.80, tint='#1a1030', tint_amount=0.25, squash=cv.pick(1.0, 1.1))
    return vignette(cv, img, 0.24)


def dome_within(cv):
    """Looking up into a tiled dome: lozenges closing ring by ring on the light at its crown."""
    cx, cy = cv.pick((0.5, 0.40), (0.5, 0.5))
    N, r0, q, J = 16, 0.030, 1.285, 14
    unit = min(cv.asp, 1.0)                                       # the short side, in heights
    segs = []
    for j in range(J):
        ra, rb = r0 * q ** j, r0 * q ** (j + 1)
        for k in range(N):
            a = (k + 0.5 * (j % 2)) * 2 * np.pi / N
            for b in (a - np.pi / N, a + np.pi / N):
                segs.append([ra * np.cos(a), ra * np.sin(a), rb * np.cos(b), rb * np.sin(b)])
    rim = r0 * q ** J
    for rr in (r0, rim, rim * 1.035):
        t = np.linspace(0, 2 * np.pi, 361)
        for i in range(360):
            segs.append([rr * np.cos(t[i]), rr * np.sin(t[i]), rr * np.cos(t[i + 1]), rr * np.sin(t[i + 1])])
    segs = np.array(segs) / unit
    r = np.sqrt(((cv.X - cx) * cv.asp) ** 2 + (cv.Y - cy) ** 2)
    width = 0.0034 * (0.35 + 0.65 * smooth(r / 0.30))             # the lines thin toward the crown, as the tiles do
    L = np.maximum(P.draw_lines(cv, segs, 1.0, 0.0034, origin=(cx, cy)) * step(0.10, 0.16, r),
                   P.draw_lines(cv, segs, 1.0, 0.0017, origin=(cx, cy)) * step(0.17, 0.10, r))
    lab, n = ndimage.label(L < 0.5)
    idx = np.arange(1, n + 1)
    mr = np.concatenate([[1.0], ndimage.mean(r, lab, idx)])
    ring = np.floor(np.log(np.maximum(mr, r0 * 0.5) / r0) / np.log(q) + 0.5).astype(int)
    pal = [lin(c) for c in ('#e3cf9d', '#1f7f8f', '#e9dcb8', '#163f73', '#d9b56b', '#22919a')]
    rng = np.random.default_rng(505)
    cols = np.stack([pal[k % len(pal)] for k in ring], 0) * (1 + (rng.random((n + 1, 1)) - 0.5) * 0.12)
    cols[mr < r0 * 1.02] = lin('#fff3d2') * 1.4
    cols[mr > rim * 1.03] = lin('#1b1410')
    img = cols[lab]
    edge = ndimage.distance_transform_edt(L < 0.5).astype(np.float32) / cv.u
    img = img * (0.82 + 0.18 * smooth(edge / 4.0))[..., None]
    sheen = _relief(cv, blur(L, 1.2 * cv.u), depth=0.6)
    gold = ramp(np.clip(sheen, 0, 1), [(0, '#6a4d1c'), (0.5, '#c9a253'), (1, '#fff0c0')])
    img = img * (1 - L[..., None]) + gold * L[..., None]
    glaze = 1 + 0.06 * field(cv, 506, beta=2.4, kmin=6)
    light = (0.13 + 0.92 * np.exp(-(r / 0.40) ** 1.35)) * glaze   # the crown is the brightest place
    img = img * light[..., None]
    img = add(img, '#fff0cc', np.exp(-(r / 0.085) ** 1.8) * 1.6 + np.exp(-(r / 0.22) ** 1.3) * 0.14)
    th = np.arctan2(cv.Y - cy, (cv.X - cx) * cv.asp)
    wins = np.exp(-((r - rim * 1.16) / 0.035) ** 2) * smooth((np.cos(th * N) - 0.45) / 0.3)
    img = add(img, '#ffd89a', wins * 0.9 + blur(wins, 20 * cv.u) * 0.5)
    return vignette(cv, img, 0.3)


def ivory_stars(cv):
    """Twelve-pointed stars drawn in pale gold on ivory: the quietest of the patterns."""
    cell = cv.pick(0.62, 0.66)
    L, lab, cls, n = P.cells(cv, '12', cell, 0.0036)
    d = np.sqrt(cv.XA ** 2 + (cv.Y - 0.5) ** 2)
    base = ramp(np.clip(d / 0.8, 0, 1), [(0, '#f6efe0'), (0.6, '#eee3cd'), (1, '#dfd0b3')])
    tint = np.array([-0.05, -0.02, -0.035, 0.0, -0.02, 0.015, 0, 0])[np.clip(cls, 0, 7)][lab].astype(np.float32)
    paper = 1 + 0.018 * field(cv, 601, beta=1.4, kmin=40) + 0.03 * field(cv, 602, beta=3.0, kmin=2)
    img = base * (1 + blur(tint, 0.8 * cv.u))[..., None] * paper[..., None]
    sheen = _relief(cv, blur(L, 1.4 * cv.u), depth=0.6)
    gold = ramp(np.clip(sheen * (0.85 + 0.3 * smooth(0.5 + 0.5 * field(cv, 603, beta=3.6))), 0, 1), [(0, '#9a7a3c'), (0.5, '#c8a763'), (1, '#ecd9a6')])
    shadow = blur(np.roll(np.roll(L, int(2 * cv.u), 0), int(1 * cv.u), 1), 2.0 * cv.u)
    img = img * (1 - 0.10 * shadow)[..., None]
    k = L * (0.62 + 0.38 * smooth(d / 0.5))
    img = img * (1 - k[..., None]) + gold * k[..., None]
    return vignette(cv, img, 0.12)


SCENES = {
    'm-girih-night': (girih_night, 'textures', 'Eight-pointed stars in gold'),
    'm-zellige': (zellige, 'textures', 'Cut-tile mosaic'),
    'm-carved-plaster': (carved_plaster, 'textures', 'Carved plaster'),
    'm-ivory-stars': (ivory_stars, 'textures', 'Twelve-pointed stars on ivory'),
    'm-screen-light': (screen_light, 'fields', 'Sun through a lattice screen'),
    'm-niche': (niche, 'textures', 'A prayer niche'),
    'm-maghrib-skyline': (maghrib_skyline, 'dawn', 'A town at sunset'),
    'm-dome-within': (dome_within, 'textures', 'Inside a tiled dome'),
}
