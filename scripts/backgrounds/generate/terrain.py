"""
Land (and cloud) with real depth: a height map looked at from a camera.

A scene makes a square, tiling height map, lights it from a low sun with
cast shadows, and `view` projects it: for every screen column the ground is
walked from near to far, and each pixel takes the nearest piece of ground
that covers it. That gives ridges that hide what is behind them, faces that
catch the light, and haze that thickens with distance: what a row of
silhouettes cannot.
"""
import numpy as np
from scipy import ndimage

F = np.float32


def tile(G, seed, beta=3.0, kmin=0.0, kmax=None, sx=1.0, sy=1.0):
    """A G x G field that tiles, mean 0 and deviation 1."""
    rng = np.random.default_rng(seed)
    K = min(G // 2, 384)
    spec = rng.standard_normal((2 * K, K + 1)) + 1j * rng.standard_normal((2 * K, K + 1))
    ky = np.fft.fftfreq(2 * K) * 2 * K
    kx = np.arange(K + 1)
    k = np.sqrt((kx[None, :] * sx) ** 2 + (ky[:, None] * sy) ** 2)
    k[0, 0] = 1
    amp = k ** (-beta / 2)
    amp[0, 0] = 0
    if kmin:
        amp *= 1 - np.exp(-(k / kmin) ** 2)
    if kmax:
        amp *= np.exp(-(k / kmax) ** 2)
    full = np.zeros((G, G // 2 + 1), np.complex64)
    full[:K, :K + 1] = (spec * amp)[:K]
    full[G - K:, :K + 1] = (spec * amp)[K:]
    out = np.fft.irfft2(full, s=(G, G)).astype(F)
    return (out - out.mean()) / (out.std() + 1e-9)


def light(h, sun_az, sun_el, relief=1.0, steps=220, soft=0.012):
    """
    Sunlight on a tiling height map h (heights in tile widths).
    Returns (direct, sky): direct is 0..1 with cast shadows, sky is how open each point is to the sky.
    sun_az: where the light comes from, radians, 0 = from +x, pi/2 = from +z (far side).
    """
    G = h.shape[0]
    hz = h * relief
    dzdx = (np.roll(hz, -1, 1) - np.roll(hz, 1, 1)) * G / 2
    dzdy = (np.roll(hz, -1, 0) - np.roll(hz, 1, 0)) * G / 2
    n = np.stack([-dzdx, np.ones_like(hz), -dzdy], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    L = np.array([np.cos(sun_el) * np.cos(sun_az), np.sin(sun_el), np.cos(sun_el) * np.sin(sun_az)], F)
    lam = np.clip(n @ L, 0, 1)
    # cast shadows: carry each point's height along the light and let it fall at the sun's slope
    dx, dy = np.cos(sun_az), np.sin(sun_az)
    stride = 1.5
    drop = np.tan(sun_el) * stride / G
    occ = hz.copy()
    reach = hz.copy()
    for _ in range(steps):
        reach = ndimage.shift(reach, (-dy * stride, -dx * stride), order=1, mode='wrap') - drop
        occ = np.maximum(occ, reach)
    lit = 1 - np.clip((occ - hz) / soft, 0, 1)
    sky = 0.5 + 0.5 * n[..., 1]
    return (lam * lit).astype(F), sky.astype(F)


def view(cv, h, layers, cam=(0.5, 0.06, 0.0), horizon=0.5, focal=1.0, znear=0.03, zfar=3.0, K=1400, fov=1.0, yaw=0.0):
    """
    Look across the height map.
    cam = (x, height above the ground under the camera, z). horizon: its screen y.
    Returns (mask, depth z, [layers sampled]) per pixel; mask is 0 where the sky shows.
    """
    H, W = cv.H, cv.W
    G = h.shape[0]
    zs = znear * (zfar / znear) ** (np.arange(K) / (K - 1))
    cols = (np.arange(W) + 0.5) / W - 0.5
    lx = cols[None, :] * cv.asp * fov * zs[:, None]
    lz = np.broadcast_to(zs[:, None], lx.shape)
    c, s = np.cos(yaw), np.sin(yaw)
    wx = cam[0] + lx * c + lz * s
    wz = cam[2] - lx * s + lz * c
    coords = [(wz % 1.0) * G, (wx % 1.0) * G]
    hs = ndimage.map_coordinates(h, coords, order=1, mode='wrap')
    here = float(ndimage.map_coordinates(h, [[(cam[2] % 1.0) * G], [(cam[0] % 1.0) * G]], order=1, mode='wrap')[0])
    eye = here + cam[1]
    yp = horizon + (eye - hs) * focal / zs[:, None]
    M = np.minimum.accumulate(yp, axis=0)
    rows = (np.arange(H) + 0.5) / H
    kmap = np.empty((H, W), np.int32)
    negM = -M
    for x in range(W):
        kmap[:, x] = np.searchsorted(negM[:, x], -rows, side='left')
    mask = kmap < K
    k1 = np.clip(kmap, 0, K - 1)
    k0 = np.clip(k1 - 1, 0, K - 1)
    ci = np.broadcast_to(np.arange(W)[None, :], (H, W))
    m1, m0 = M[k1, ci], M[k0, ci]
    t = np.clip((rows[:, None] - m1) / np.maximum(m0 - m1, 1e-6), 0, 1).astype(F)      # 0 at step k, 1 at the step before
    out = []
    for lay in layers:
        ls = ndimage.map_coordinates(lay, coords, order=1, mode='wrap')
        out.append((ls[k1, ci] * (1 - t) + ls[k0, ci] * t).astype(F))
    depth = (zs[k1] * (1 - t) + zs[k0] * t).astype(F)
    # soften the skyline by a pixel: the fraction of the pixel the nearest ridge covers
    top = M[-1][None, :]
    edge = np.clip((rows[:, None] - top) * H + 0.5, 0, 1).astype(F)
    return np.where(mask, edge, 0).astype(F), depth, out
