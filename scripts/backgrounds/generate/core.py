"""
The renderer behind Mihrab's own card backgrounds (docs/daily-cards-plan.md §2).

Every picture is drawn from a seed, so it can be made again exactly. A scene
is a function of a Canvas; it is drawn twice, once composed for portrait and
once for landscape, at twice the size of the crops the build cuts
(2160x3840 and 3840x2160), so the build's resize is the anti-aliasing.

Light is worked in linear RGB and encoded to sRGB at the end, with a
dither, so wide gradients do not band in an 8-bit file.

Fields (cloud, haze, water) are synthesised from a fixed block of seeded
spectrum coefficients, so a quarter-size proof shows the same picture as
the full render.
"""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

F = np.float32


def lin(hexs):
    """'#rrggbb' -> linear RGB."""
    h = hexs.lstrip('#')
    v = np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float64) / 255
    return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4).astype(F)


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def step(a, b, x):
    """Smoothstep from a to b (a may be above b)."""
    return smooth((x - a) / (b - a))


class Canvas:
    def __init__(self, o, scale=1.0):
        self.o = o
        w, h = (2160, 3840) if o == 'p' else (3840, 2160)
        self.W, self.H = int(round(w * scale)), int(round(h * scale))
        # one unit = one pixel of the finished 1080-wide (or 1080-tall) crop
        self.u = min(self.W, self.H) / 1080
        self.asp = self.W / self.H
        y, x = np.mgrid[0:self.H, 0:self.W].astype(F)
        self.X = (x + 0.5) / self.W
        self.Y = (y + 0.5) / self.H
        # the same, with x in units of the height and 0 at the centre line
        self.XA = (self.X - 0.5) * self.asp

    @property
    def p(self):
        return self.o == 'p'

    def pick(self, portrait, landscape):
        return portrait if self.p else landscape

    def zeros(self, c=3):
        return np.zeros((self.H, self.W, c) if c else (self.H, self.W), F)


# ── gradients and blends ─────────────────────────────────────────────

def ramp(t, stops):
    """t (any shape, 0..1) through [(position, '#hex' or rgb)], eased between stops."""
    t = np.asarray(t, F)
    cols = [lin(c) if isinstance(c, str) else np.asarray(c, F) for _, c in stops]
    pos = [p for p, _ in stops]
    out = np.zeros(t.shape + (3,), F) + cols[0]
    for i in range(len(stops) - 1):
        k = smooth((t - pos[i]) / max(1e-6, pos[i + 1] - pos[i]))[..., None]
        seg = cols[i] * (1 - k) + cols[i + 1] * k
        out = np.where((t >= pos[i])[..., None], seg, out)
    return out


def vgrad(cv, stops):
    return ramp(cv.Y, stops)


def over(base, colour, alpha):
    c = lin(colour) if isinstance(colour, str) else np.asarray(colour, F)
    a = alpha[..., None] if alpha.ndim == 2 else alpha
    return base * (1 - a) + c * a


def add(base, colour, amount):
    c = lin(colour) if isinstance(colour, str) else np.asarray(colour, F)
    return base + c * amount[..., None]


def screen(a, b):
    return 1 - (1 - np.clip(a, 0, 1)) * (1 - np.clip(b, 0, 1))


# ── resampling and blur ──────────────────────────────────────────────

def resize(a, w, h, how=Image.BICUBIC):
    if a.ndim == 3:
        return np.stack([resize(a[..., i], w, h, how) for i in range(a.shape[2])], -1)
    return np.asarray(Image.fromarray(a.astype(F), 'F').resize((w, h), how), F)


def blur(a, sigma):
    """Gaussian blur; a wide one is done small and scaled back up."""
    if sigma <= 0.3:
        return a
    f = int(max(1, min(16, sigma // 4)))
    if f > 1:
        h, w = a.shape[:2]
        s = resize(a, max(2, w // f), max(2, h // f), Image.BOX)
        return resize(blur(s, sigma / f), w, h, Image.BICUBIC)
    if a.ndim == 3:
        return np.stack([ndimage.gaussian_filter(a[..., i], sigma, mode='nearest') for i in range(a.shape[2])], -1)
    return ndimage.gaussian_filter(a, sigma, mode='nearest')


# ── seeded fields ────────────────────────────────────────────────────

def field(cv, seed, beta=2.4, sx=1.0, sy=1.0, kmin=0.0, kmax=None, K=256):
    """
    A smooth random field over the canvas, mean 0 and deviation 1.
    beta is the spectral slope (higher = smoother); sx, sy stretch the
    features along x and y (sx = 5 gives long horizontal streaks); kmin
    drops everything larger than 1/kmin of the height.
    """
    rng = np.random.default_rng(seed)
    spec = rng.standard_normal((2 * K, K + 1)) + 1j * rng.standard_normal((2 * K, K + 1))
    ky = np.fft.fftfreq(2 * K) * 2 * K
    kx = np.arange(K + 1) / cv.asp
    k = np.sqrt((kx[None, :] * sx) ** 2 + (ky[:, None] * sy) ** 2)
    k[0, 0] = 1
    amp = k ** (-beta / 2)
    amp[0, 0] = 0
    if kmin:
        amp *= 1 - np.exp(-(k / kmin) ** 2)
    if kmax:
        amp *= np.exp(-(k / kmax) ** 2)
    spec *= amp
    h, w = cv.H, cv.W
    full = np.zeros((h, w // 2 + 1), np.complex64)
    full[:K, :K + 1] = spec[:K]
    full[h - K:, :K + 1] = spec[K:]
    out = np.fft.irfft2(full, s=(h, w)).astype(F)
    return (out - out.mean()) / (out.std() + 1e-9)


def line(n, seed, beta=2.2, K=160, span=1.0, kmin=0.0):
    """A random profile of n samples, mean 0, deviation 1. span 2 shows half as many features."""
    rng = np.random.default_rng(seed)
    spec = rng.standard_normal(K) + 1j * rng.standard_normal(K)
    k = np.arange(1, K + 1, dtype=np.float64)
    amp = k ** (-beta / 2)
    if kmin:
        amp *= 1 - np.exp(-(k / kmin) ** 2)
    full = np.zeros(2049, np.complex128)
    full[1:K + 1] = spec * amp
    base = np.fft.irfft(full, n=4096)
    x = (np.arange(n) + 0.5) / n / span
    out = np.interp(x % 1.0, np.arange(4097) / 4096, np.append(base, base[0])).astype(F)
    return (out - base.mean()) / (base.std() + 1e-9)


# ── shapes ───────────────────────────────────────────────────────────

def shapes(cv, draw_fn, ss=2):
    """A 0..1 mask drawn with PIL at ss times the canvas; draw_fn(draw, sx, sy) gets pixel scales."""
    im = Image.new('L', (cv.W * ss, cv.H * ss), 0)
    d = ImageDraw.Draw(im)
    draw_fn(d, cv.W * ss, cv.H * ss)
    return np.asarray(im.resize((cv.W, cv.H), Image.LANCZOS), F) / 255


def disc(cv, cx, cy, r, soft=0.002):
    """A disc at (cx, cy) in X/Y units, r in height units, with a soft edge."""
    d = np.sqrt(((cv.X - cx) * cv.asp) ** 2 + (cv.Y - cy) ** 2)
    return step(r + soft, r - soft, d), d


def below(cv, profile_y):
    """Mask of everything under a skyline; profile_y is one y (0..1) per column."""
    edge = 0.75 / cv.H
    return step(-edge, edge, cv.Y - profile_y[None, :])


# ── light ────────────────────────────────────────────────────────────

def stars(cv, seed, n, top=0.0, bottom=1.0, bright=1.0, size=1.0, tint=0.5, density=None, faint=0.9, cap=4.0, glow=2.2):
    """
    A star layer (linear RGB, additive). Places and magnitudes come from the
    seed alone, so a proof and the full render show the same sky. Most stars
    are faint points; a few are bright and carry a small glow.
    """
    rng = np.random.default_rng(seed)
    x = rng.random(n)
    y = top + rng.random(n) * (bottom - top)
    m = 0.035 * rng.random(n) ** (-faint)             # a power law: many faint, few bright
    m = np.minimum(m, cap)
    keep = rng.random(n)
    t = rng.standard_normal(n) * tint
    col = np.stack([1 + 0.22 * t, 1 + 0.02 * t, 1 - 0.30 * t], 1).clip(0.4, 1.6).astype(F)
    px = np.clip((x * cv.W).astype(int), 0, cv.W - 1)
    py = np.clip((y * cv.H).astype(int), 0, cv.H - 1)
    if density is not None:
        ok = keep < density[py, px]
        px, py, m, col = px[ok], py[ok], m[ok], col[ok]
    out = cv.zeros()
    s = cv.u * size

    def splat(sel, sigma, gain=1.0):
        layer = cv.zeros()
        np.add.at(layer, (py[sel], px[sel]), (col[sel] * m[sel, None]).astype(F))
        k = max(1.0, 2 * np.pi * sigma * sigma)      # so a star's peak is its magnitude at any size
        return (blur(layer, sigma) if sigma > 0.3 else layer) * k * gain

    out += splat(m < 0.25, 0.42 * s)
    out += splat((m >= 0.25) & (m < 1.0), 0.60 * s)
    out += splat(m >= 1.0, 0.85 * s)
    big = m >= glow
    if big.any():
        out += splat(big, 2.6 * s, 0.05)
        out += splat(big, 9.0 * s, 0.008)
    return out * bright


def warp(cv, f, gx, gy, amount):
    """f pushed about by two other fields: the swirl that plain noise lacks."""
    return ndimage.map_coordinates(f, [((cv.Y + amount * gy) % 1.0) * cv.H, ((cv.X + amount * gx / cv.asp) % 1.0) * cv.W], order=1, mode='wrap')


def zoom_blur(a, cx, cy, reach=0.5, n=48, small=4):
    """Streaks radiating from (cx, cy) (X/Y units): the picture smeared away from that point."""
    h, w = a.shape[:2]
    s = resize(a, w // small, h // small, Image.BOX)
    hh, ww = s.shape[:2]
    px, py = cx * ww, cy * hh
    acc = np.zeros_like(s)
    wsum = 0.0
    for i in range(n):
        f = 1 + reach * i / (n - 1) * 1.0
        # output = input sampled at centre + (p - centre) / f  -> content moves outward
        m = np.array([[1 / f, 0], [0, 1 / f]])
        off = np.array([py - py / f, px - px / f])
        wgt = (1 - i / n) ** 1.5
        acc += ndimage.affine_transform(s, m, offset=off, order=1, mode='nearest') * wgt
        wsum += wgt
    return resize(acc / wsum, w, h, Image.BICUBIC)


# ── finishing ────────────────────────────────────────────────────────

def vignette(cv, img, amount=0.25, power=2.2):
    d = np.sqrt((cv.XA / max(cv.asp, 1) * 2) ** 2 + ((cv.Y - 0.5) / max(1 / cv.asp, 1) * 2) ** 2) / np.sqrt(2)
    return img * (1 - amount * np.clip(d, 0, 1) ** power)[..., None]


def encode(img, seed=7):
    """Linear RGB -> 8-bit sRGB, with a soft shoulder and a dither."""
    x = np.maximum(img, 0)
    x = np.where(x > 0.8, 0.8 + (1 - np.exp(-(x - 0.8) / 0.2)) * 0.2, x)   # highlights roll off, never clip hard
    s = np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 1e-9), 1 / 2.4) - 0.055)
    rng = np.random.default_rng(seed)
    d = (rng.random(s.shape, dtype=F) - rng.random(s.shape, dtype=F)) * 0.9
    return np.clip(s * 255 + d + 0.5, 0, 255).astype(np.uint8)


def save(img, path):
    Image.fromarray(encode(img), 'RGB').save(path, optimize=False, compress_level=3)
