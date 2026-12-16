"""
Islamic geometric patterns, constructed the way the craft constructs them:
a tiling of regular polygons, and from the middle of every edge two lines
leaving at a fixed angle, each running until it meets its neighbour
("polygons in contact"). The octagon-and-square tiling at 67.5 degrees gives
the eight-pointed star and cross; the dodecagon, hexagon and square tiling
at 60 degrees gives the twelve-pointed star.
"""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

F = np.float32


def _ngon(cx, cy, r, n, a0):
    a = a0 + np.arange(n) * 2 * np.pi / n
    return np.stack([cx + r * np.cos(a), cy + r * np.sin(a)], 1)


def tiling_488(x0, y0, x1, y1):
    """Octagons and squares, edge 1 / (1 + sqrt 2): octagon centres one unit apart."""
    a = 1 / (1 + np.sqrt(2))
    R = a / (2 * np.sin(np.pi / 8))
    out = []
    for j in range(int(np.floor(y0)) - 1, int(np.ceil(y1)) + 2):
        for i in range(int(np.floor(x0)) - 1, int(np.ceil(x1)) + 2):
            out.append(_ngon(i, j, R, 8, np.pi / 8))
            out.append(_ngon(i + 0.5, j + 0.5, a / np.sqrt(2), 4, 0))
    return out


def tiling_4612(x0, y0, x1, y1):
    """Dodecagons, hexagons and squares: dodecagon centres one unit apart on a triangular lattice."""
    a = 1 / (3 + np.sqrt(3))
    R12 = a / (2 * np.sin(np.pi / 12))
    e1 = np.array([1.0, 0.0])
    e2 = np.array([0.5, np.sqrt(3) / 2])
    out = []
    for j in range(int(np.floor(y0 / e2[1])) - 2, int(np.ceil(y1 / e2[1])) + 3):
        for i in range(int(np.floor(x0)) - 2 - j // 2 - 1, int(np.ceil(x1)) + 3 - j // 2):
            p = i * e1 + j * e2
            if p[0] < x0 - 1.5 or p[0] > x1 + 1.5:
                continue
            out.append(_ngon(p[0], p[1], R12, 12, np.pi / 12))
            for ang in (0, np.pi / 3, 2 * np.pi / 3):
                q = p + 0.5 * np.array([np.cos(ang), np.sin(ang)])
                out.append(_ngon(q[0], q[1], a / np.sqrt(2), 4, ang + np.pi / 4))
            for c in (p + (e1 + e2) / 3, p + 2 * (e1 + e2) / 3):
                out.append(_ngon(c[0], c[1], a, 6, 0))
    return out


def hankin(polys, theta):
    """The pattern's line segments, as an (n, 4) array of x0, y0, x1, y1."""
    segs = []
    c, s = np.cos(theta), np.sin(theta)
    for V in polys:
        n = len(V)
        centre = V.mean(0)
        mids, fwd, back = [], [], []
        for i in range(n):
            p, q = V[i], V[(i + 1) % n]
            m = (p + q) / 2
            e = (q - p) / np.linalg.norm(q - p)
            nrm = np.array([-e[1], e[0]])
            if np.dot(centre - m, nrm) < 0:
                nrm = -nrm
            mids.append(m)
            fwd.append(c * e + s * nrm)
            back.append(-c * e + s * nrm)
        for i in range(n):
            j = (i + 1) % n
            # m_i + t fwd_i = m_j + u back_j
            A = np.array([fwd[i], -back[j]]).T
            det = np.linalg.det(A)
            if abs(det) < 1e-9:
                continue
            t, u = np.linalg.solve(A, mids[j] - mids[i])
            X = mids[i] + t * fwd[i]
            segs.append([*mids[i], *X])
            segs.append([*mids[j], *X])
    return np.array(segs)


def pattern(kind, x0, y0, x1, y1):
    if kind == '8':
        return hankin(tiling_488(x0, y0, x1, y1), np.radians(67.5))
    if kind == '12':
        return hankin(tiling_4612(x0, y0, x1, y1), np.radians(60))
    raise ValueError(kind)


def draw_lines(cv, segs, cell, width, origin=(0.5, 0.5), rot=0.0, ss=2):
    """
    The pattern's lines as a 0..1 mask over the canvas.
    cell: one pattern unit, as a fraction of the canvas's short side.
    width: the line's width in the same units as cell.
    """
    W, H = cv.W * ss, cv.H * ss
    k = cell * min(W, H)
    c, s = np.cos(rot), np.sin(rot)
    ox, oy = origin[0] * W, origin[1] * H
    im = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(im)
    w = max(1, int(round(width * min(W, H))))
    r = w / 2
    for x0, y0, x1, y1 in segs:
        ax, ay = ox + k * (x0 * c - y0 * s), oy + k * (x0 * s + y0 * c)
        bx, by = ox + k * (x1 * c - y1 * s), oy + k * (x1 * s + y1 * c)
        if max(ax, bx) < -w or min(ax, bx) > W + w or max(ay, by) < -w or min(ay, by) > H + w:
            continue
        d.line([(ax, ay), (bx, by)], fill=255, width=w)
        d.ellipse([ax - r, ay - r, ax + r, ay + r], fill=255)
        d.ellipse([bx - r, by - r, bx + r, by + r], fill=255)
    return np.asarray(im.resize((cv.W, cv.H), Image.LANCZOS), F) / 255


def extent(cv, cell, origin=(0.5, 0.5)):
    """The pattern-unit rectangle that covers the canvas (generously, for any rotation)."""
    k = cell * min(cv.W, cv.H)
    r = np.hypot(cv.W, cv.H) / k
    return -r, -r, r, r


def regions(lines):
    """The cells between the lines: labels (0 on a line), and each cell's area class (0 = smallest shape)."""
    lab, n = ndimage.label(lines < 0.5)
    area = np.bincount(lab.ravel(), minlength=n + 1).astype(np.float64)
    area[0] = 0
    big = area[area > area.max() * 0.002] if n else area
    logs = np.log(np.maximum(area, 1))
    # the shapes of one pattern come in a few distinct sizes: split the sizes where they jump
    order = np.sort(np.unique(np.round(logs[area > 0], 1)))
    cuts = [order[0]]
    for v in order[1:]:
        if v - cuts[-1] > 0.25:
            cuts.append(v)
    cls = np.zeros(n + 1, np.int32)
    for i in range(1, n + 1):
        cls[i] = int(np.argmin([abs(logs[i] - cu) for cu in cuts]))
    return lab, cls, len(cuts)


class _Pad:
    """A canvas grown by a margin on every side, so no visible cell is cut by the picture's edge."""

    def __init__(self, cv, margin):
        self.W, self.H, self.m = cv.W + 2 * margin, cv.H + 2 * margin, margin


def cells(cv, kind, cell, width, origin=(0.5, 0.5), rot=0.0):
    """
    The pattern over the canvas: (lines 0..1, labels, class of every label, number of classes).
    Classes run from the smallest shape (0) to the largest and are the same
    in the portrait and the landscape picture, because they are read from
    whole cells only: the pattern is drawn past the edges and cropped.
    """
    m = int(cell * min(cv.W, cv.H) * 1.15)
    big = _Pad(cv, m)
    k = cell * min(cv.W, cv.H)
    segs = pattern(kind, *extent(cv, cell))
    ss = 2
    W, H = big.W * ss, big.H * ss
    c, s = np.cos(rot), np.sin(rot)
    ox, oy = (origin[0] * cv.W + m) * ss, (origin[1] * cv.H + m) * ss
    im = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(im)
    w = max(1, int(round(width * min(cv.W, cv.H) * ss)))
    r = w / 2
    kk = k * ss
    for x0, y0, x1, y1 in segs:
        ax, ay = ox + kk * (x0 * c - y0 * s), oy + kk * (x0 * s + y0 * c)
        bx, by = ox + kk * (x1 * c - y1 * s), oy + kk * (x1 * s + y1 * c)
        if max(ax, bx) < -w or min(ax, bx) > W + w or max(ay, by) < -w or min(ay, by) > H + w:
            continue
        d.line([(ax, ay), (bx, by)], fill=255, width=w)
        d.ellipse([ax - r, ay - r, ax + r, ay + r], fill=255)
        d.ellipse([bx - r, by - r, bx + r, by + r], fill=255)
    L = np.asarray(im.resize((big.W, big.H), Image.LANCZOS), F) / 255
    lab, n = ndimage.label(L < 0.5)
    area = np.bincount(lab.ravel(), minlength=n + 1).astype(np.float64)
    edge = np.zeros(n + 1, bool)
    for strip in (lab[0], lab[-1], lab[:, 0], lab[:, -1]):
        edge[np.unique(strip)] = True
    whole = (~edge) & (area > 0)
    whole[0] = False
    logs = np.log(np.maximum(area, 1))
    vals = np.sort(logs[whole])
    cuts = [vals[0]]
    for v in vals[1:]:
        if v - cuts[-1] > 0.22:
            cuts.append(v)
    # each class's own size: the middle of its run
    cents = []
    for i, cu in enumerate(cuts):
        hi = cuts[i + 1] if i + 1 < len(cuts) else np.inf
        run = vals[(vals >= cu) & (vals < hi)]
        cents.append(np.median(run))
    cls = np.array([int(np.argmin([abs(lg - ce) for ce in cents])) for lg in logs], np.int32)
    cls[0] = 0
    sl = (slice(m, m + cv.H), slice(m, m + cv.W))
    return L[sl], lab[sl], cls, len(cents)
