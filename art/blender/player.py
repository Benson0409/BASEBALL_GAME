"""Sculpt the player's body parts as signed distance fields, mesh them with OpenVDB, bake AO and export three LODs.

Authored coordinates are bone-local, Y-up, +Z forward (metres), matching src/render/characters.js.
Run headless:  blender -b --factory-startup -P art/blender/player.py
or inside an open Blender (Blender MCP):  exec(open(path).read()); main()
The result is written to src/assets/player-models.json and shown in the scene "Player".
"""
import base64, json, math, sys
from pathlib import Path

import bpy
import numpy as np
import openvdb as vdb
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(globals().get("PLAYER_ROOT") or Path(__file__).resolve().parents[2])
OUT = ROOT / "src" / "assets" / "player-models.json"
PI = math.pi


def cl(v, a=0.0, b=1.0):
    return np.clip(v, a, b)


def sm(u):
    u = cl(u)
    return u * u * (3 - 2 * u)


# ---------------------------------------------------------------- distance field canvas
class Field:
    """A dense grid of signed distances with smooth boolean brushes."""

    def __init__(self, lo, hi, voxel):
        self.v = voxel
        self.lo = np.array(lo, float)
        n = np.ceil((np.array(hi, float) - self.lo) / voxel).astype(int) + 1
        self.shape = tuple(n)
        self.ax = [self.lo[i] + np.arange(n[i]) * voxel for i in range(3)]
        self.d = np.full(self.shape, 1.0, np.float32)

    def region(self, lo, hi):
        s = []
        for i in range(3):
            a = int(max(0, math.floor((lo[i] - self.lo[i]) / self.v)))
            b = int(min(self.shape[i], math.ceil((hi[i] - self.lo[i]) / self.v) + 1))
            s.append(slice(a, max(a, b)))
        return tuple(s), np.meshgrid(*(self.ax[i][s[i]] for i in range(3)), indexing="ij", sparse=True)

    def brush(self, fn, lo, hi, k=0.0, mode="add", pad=0.02):
        """mode: add (union) or cut (subtract); k is the blend radius."""
        lo = np.array(lo, float) - pad - k
        hi = np.array(hi, float) + pad + k
        s, (x, y, z) = self.region(lo, hi)
        a = self.d[s]
        b = np.broadcast_to(fn(x, y, z), a.shape).astype(np.float32)
        if mode == "cut":
            a, b = -a, b
        if k > 0:
            h = np.maximum(k - np.abs(a - b), 0) / k
            r = np.minimum(a, b) - h * h * h * k / 6
        else:
            r = np.minimum(a, b)
        self.d[s] = -r if mode == "cut" else r

    def cut(self, fn, lo, hi, k=0.0):
        """Smooth subtraction of fn from the shape."""
        lo = np.array(lo, float) - 0.02 - k
        hi = np.array(hi, float) + 0.02 + k
        s, (x, y, z) = self.region(lo, hi)
        a = self.d[s]
        b = -np.broadcast_to(fn(x, y, z), a.shape).astype(np.float32)
        h = np.maximum(k - np.abs(a - b), 0) / max(k, 1e-6)
        self.d[s] = np.maximum(a, b) + h * h * h * k / 6

    def ell(self, c, r, k=0.0, cut=False, rot=None):
        c, r = np.array(c, float), np.array(r, float)
        R = euler(rot) if rot else None
        m = r.max() if rot else r

        def f(x, y, z):
            p = [x - c[0], y - c[1], z - c[2]]
            if R is not None:
                p = [R[0, i] * p[0] + R[1, i] * p[1] + R[2, i] * p[2] for i in range(3)]
            q = np.sqrt((p[0] / r[0]) ** 2 + (p[1] / r[1]) ** 2 + (p[2] / r[2]) ** 2)
            g = np.sqrt((p[0] / r[0] ** 2) ** 2 + (p[1] / r[1] ** 2) ** 2 + (p[2] / r[2] ** 2) ** 2)
            return q * (q - 1) / np.maximum(g, 1e-6)

        (self.cut if cut else self.brush)(f, c - m, c + m, k)

    def cap(self, a, b, ra, rb=None, k=0.0, cut=False, flat=None):
        """Round cone from a to b. flat=(axis, factor) squashes the cross-section."""
        a, b = np.array(a, float), np.array(b, float)
        rb = ra if rb is None else rb
        ba = b - a
        L = max(1e-9, ba @ ba)

        def f(x, y, z):
            p = [x - a[0], y - a[1], z - a[2]]
            t = cl((p[0] * ba[0] + p[1] * ba[1] + p[2] * ba[2]) / L)
            q = [p[i] - t * ba[i] for i in range(3)]
            if flat:
                q[flat[0]] = q[flat[0]] / flat[1]
            return np.sqrt(q[0] ** 2 + q[1] ** 2 + q[2] ** 2) - (ra + (rb - ra) * t)

        m = max(ra, rb)
        (self.cut if cut else self.brush)(f, np.minimum(a, b) - m, np.maximum(a, b) + m, k)

    def chain(self, pts, k=0.0, cut=False, flat=None):
        """A tube through points [(x, y, z, r)...]."""
        for p, q in zip(pts, pts[1:]):
            self.cap(p[:3], q[:3], p[3], q[3], k, cut, flat)

    def mesh(self, pts, faces, k=0.0):
        """Union with a closed quad mesh (converted to a level set)."""
        half = 14
        tf = vdb.createLinearTransform(voxelSize=self.v)
        g = vdb.FloatGrid.createLevelSetFromPolygons(
            np.asarray(pts, np.float32) - self.lo.astype(np.float32), quads=np.asarray(faces, np.uint32),
            transform=tf, halfWidth=half)
        a = np.full(self.shape, g.background, np.float32)
        g.copyToArray(a, ijk=(0, 0, 0))
        if k > 0:
            h = np.maximum(k - np.abs(self.d - a), 0) / k
            self.d = np.minimum(self.d, a) - h * h * h * k / 6
        else:
            self.d = np.minimum(self.d, a)

    def displace(self, fn):
        """Push the surface outwards by fn(x, y, z) metres."""
        g = np.meshgrid(*self.ax, indexing="ij", sparse=True)
        near = np.abs(self.d) < 0.03
        self.d = np.where(near, self.d - np.broadcast_to(fn(*g), self.shape), self.d).astype(np.float32)

    def polygons(self):
        g = vdb.FloatGrid()
        g.background = 0.05
        g.copyFromArray(cl(self.d, -0.05, 0.05).astype(np.float64))
        g.transform = vdb.createLinearTransform(voxelSize=self.v)
        pts, quads = g.convertToQuads(isovalue=0.0)
        return pts + self.lo, quads

    def normal(self, p):
        """Outward normals sampled from the field gradient (keeps sculpted detail on low LODs)."""
        def at(q):
            u = cl((q - self.lo) / self.v, 0, np.array(self.shape) - 1.001)
            i = u.astype(int)
            f = u - i
            r = 0
            for dx in (0, 1):
                for dy in (0, 1):
                    for dz in (0, 1):
                        w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                        r = r + w * self.d[i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz]
            return r
        e = self.v * 1.1
        n = np.stack([at(p + np.eye(3)[i] * e) - at(p - np.eye(3)[i] * e) for i in range(3)], 1)
        return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def euler(r):
    cx, cy, cz = (math.cos(v) for v in r)
    sx, sy, sz = (math.sin(v) for v in r)
    X = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    Y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Z = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Z @ Y @ X


def loft(fn, na, nv, p0, p1):
    pts, faces = [], []
    for j in range(nv + 1):
        for i in range(na):
            pts.append(fn(i / na * 2 * PI - PI, j / nv))
    at = lambda i, j: j * na + i % na
    for j in range(nv):
        for i in range(na):
            faces.append((at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)))
    for c, j, flip in ((p0, 0, 1), (p1, nv, 0)):
        k = len(pts)
        pts.append(c)
        for i in range(0, na, 2):
            q = (k, at(i, j), at(i + 1, j), at(i + 2, j))
            faces.append(q[::-1] if flip else q)
    return pts, faces


def spline(T):
    """Monotone cubic through control rows, identical to src/render/body.js."""
    T = [list(map(float, r)) for r in T]
    n = len(T)

    def f(t):
        if t <= T[0][0]:
            return T[0]
        if t >= T[-1][0]:
            return T[-1]
        i = 0
        while t >= T[i + 1][0]:
            i += 1
        A, B = T[i], T[i + 1]
        h = B[0] - A[0]
        u = (t - A[0]) / h
        P, Q = T[max(0, i - 1)], T[min(n - 1, i + 2)]
        out = [t]
        m = lambda x, y: 2 * x * y / (x + y) if x * y > 0 else 0
        for k in range(1, len(A)):
            a, b = A[k], B[k]
            d = (b - a) / h
            s0 = (a - P[k]) / (A[0] - P[0]) if i else d
            s1 = (Q[k] - b) / (Q[0] - B[0]) if i + 2 < n else d
            m0, m1 = m(s0, d), m(d, s1)
            out.append((2 * u ** 3 - 3 * u * u + 1) * a + (u ** 3 - 2 * u * u + u) * h * m0 + (3 * u * u - 2 * u ** 3) * b + (u ** 3 - u * u) * h * m1)
        return out
    return f


# ---------------------------------------------------------------- parts
HY = 0.215


def skull(fem):
    """The same skull surface that hair and beards are built on (body.js headOf, neutral face)."""
    c1 = lambda v: min(1, max(0, v))
    ss = lambda u: c1(u) ** 2 * (3 - 2 * c1(u))

    def f(a, v):
        lat = -math.asin(min(1, 0.251 / 0.254)) + 2 * math.asin(0.251 / 0.254) * v
        y = HY + math.sin(lat) * 0.254
        sp = (y - HY) / 0.254
        cp = math.sqrt(max(0, 1 - sp * sp))
        sa, ca = math.sin(a), math.cos(a)
        fr = max(0, ca)
        lo = ss((-sp - 0.34) / 0.4)
        ck = math.exp(-(((sp + 0.42) / 0.3) ** 2))
        x, z, h = sa * cp * 0.267, ca * cp * 0.257, y
        if not fem:
            z += lo * fr * fr * cp * 0.036
            x += sa * ck * 0.006
            h -= lo * fr * 0.004
        if ca < 0:
            z *= 1 - 0.16 * lo
        return x, h, 0.005 + z
    return f


def head(fem=False):
    F = Field((-0.36, -0.09, -0.31), (0.36, 0.5, 0.36), 0.0042)
    S = skull(fem)
    F.mesh(*loft(S, 96, 64, (0, -0.0385, 0.01), (0, 0.4685, 0.005)))
    for s in (1, -1):
        # ear: rim, bowl, lobe and inner fold
        F.ell((s * 0.272, 0.196, -0.004), (0.022, 0.055, 0.042), 0.012, rot=(0.12, s * -0.3, 0))
        F.ell((s * 0.27, 0.152, 0.008), (0.016, 0.02, 0.018), 0.012)
        F.ell((s * 0.296, 0.2, 0.002), (0.014, 0.038, 0.0265), 0.008, cut=True, rot=(0.12, s * -0.3, 0))
        F.cap((s * 0.283, 0.222, -0.008), (s * 0.284, 0.184, -0.013), 0.0065, 0.0065, 0.006)
        F.ell((s * 0.283, 0.189, 0.021), (0.009, 0.012, 0.008), 0.006)
        # brow ridge, socket, cheek
        if not fem:
            F.chain([(s * 0.035, 0.286, 0.236, 0.013), (s * 0.095, 0.297, 0.222, 0.017), (s * 0.15, 0.28, 0.178, 0.011)], 0.03)
        F.ell((s * 0.093, 0.226, 0.262), (0.066, 0.072, 0.031), 0.02, cut=True, rot=(0, s * 0.33, 0))
        F.ell((s * 0.126, 0.132, 0.145), (0.05, 0.042, 0.042), 0.04)
        # eyelids wrap the eyeball (which is a separate glossy mesh in the game)
        ey = 1.14 if fem else 1.0
        c = np.array((s * 0.092, 0.225, 0.226))
        R = euler((0, s * 0.3, 0))
        r = np.array((0.056 * 0.88 * ey, 0.056 * 1.15 * ey, 0.056 * 0.42))

        def lid(x, y, z, up, c=c, R=R, r=r, s=s):
            p = [x - c[0], y - c[1], z - c[2]]
            p = [R[0, i] * p[0] + R[1, i] * p[1] + R[2, i] * p[2] for i in range(3)]
            q = np.sqrt((p[0] / (r[0] + .0075)) ** 2 + (p[1] / (r[1] + .0065)) ** 2 + (p[2] / (r[2] + .0062)) ** 2)
            shell = (q - 1) * 0.03
            if up:
                edge = (0.046 if not fem else 0.05) - 7.0 * p[0] ** 2 - p[1] - p[2] * 0.1
            else:
                edge = p[1] + 0.049 * ey - 6.0 * p[0] ** 2
            return np.maximum(shell, edge)
        lo, hi = c - 0.09, c + 0.09
        F.brush(lambda x, y, z: lid(x, y, z, True), lo, hi, 0.005)
        F.brush(lambda x, y, z: lid(x, y, z, False), lo, hi, 0.006)
    if fem:
        F.cap((0, 0.205, 0.246), (0, 0.17, 0.262), 0.006, 0.012, 0.022)
        F.ell((0, 0.165, 0.264), (0.017, 0.012, 0.012), 0.012)
    else:
        F.cap((0, 0.245, 0.236), (0, 0.18, 0.258), 0.011, 0.018, 0.026)
        F.ell((0, 0.166, 0.268), (0.031, 0.026, 0.024), 0.014)
        for s in (1, -1):
            F.ell((s * 0.029, 0.159, 0.256), (0.0165, 0.0145, 0.017), 0.009)
            F.ell((s * 0.0145, 0.143, 0.27), (0.0085, 0.006, 0.009), 0.004, cut=True)
            F.chain([(s * 0.05, 0.155, 0.254, 0.0035), (s * 0.077, 0.115, 0.243, 0.004)], 0.012, cut=True)  # smile fold
        F.ell((0, 0.064, 0.236), (0.036, 0.011, 0.012), 0.016)   # lower lip
        F.ell((0, 0.014, 0.17), (0.055, 0.032, 0.034), 0.03)      # chin
        F.ell((0, 0.133, 0.272), (0.0045, 0.012, 0.0045), 0.006, cut=True)

    def slot(p):
        nose = np.linalg.norm((p - np.array((0, 0.165, 0.27))) / np.array((0.05, 0.036, 0.04)), axis=1)
        ear = (np.abs(p[:, 0]) > 0.272) & (np.linalg.norm((p - np.stack([np.sign(p[:, 0]) * 0.285, np.full(len(p), 0.198), np.full(len(p), 0.002)], 1)) / np.array((0.02, 0.04, 0.03)), axis=1) < 1)
        return np.where(nose < 1, 1, np.where(ear, 2, 0))
    return F, slot, (9000, 3000, 800)


TR = spline([[-0.04, 0.19, 0.158], [0.03, 0.2, 0.165], [0.1, 0.2075, 0.1695], [0.19, 0.2146, 0.1702], [0.27, 0.215, 0.165], [0.325, 0.2, 0.15], [0.366, 0.162, 0.126], [0.398, 0.114, 0.102], [0.425, 0.09, 0.09]])


def folds(a, y, seed, n, amp, width):
    """Soft diagonal cloth creases: a sum of narrow valleys that start and end smoothly."""
    rng = np.random.default_rng(seed)
    out = 0
    for _ in range(n):
        a0, y0, ang, ln = rng.uniform(-PI, PI), rng.uniform(0, 1), rng.normal(0, 0.45), rng.uniform(0.35, 0.8)
        da = (a - a0 + PI) % (2 * PI) - PI
        u, v = da * 0.2, (y - y0) * 0.36
        cu, su = math.cos(ang), math.sin(ang)
        p, q = u * cu + v * su, -u * su + v * cu
        out = out - amp * np.exp(-(q / width) ** 2) * np.exp(-(p / (0.1 * ln)) ** 4)
        out = out + amp * 0.6 * np.exp(-((q - width * 2) / (width * 1.3)) ** 2) * np.exp(-(p / (0.1 * ln)) ** 4)
    return out


def jersey():
    F = Field((-0.3, -0.07, -0.21), (0.3, 0.46, 0.21), 0.0044)

    def f(a, v):
        y = -0.04 + v * 0.465
        _, rx, rz = TR(y)
        return math.sin(a) * rx, y, math.cos(a) * rz
    F.mesh(*loft(f, 96, 60, (0, -0.04, 0), (0, 0.425, 0)))
    for s in (1, -1):  # shoulder yoke that always sits inside the sleeve cap
        F.cap((s * 0.085, 0.322, 0), (s * 0.2, 0.347, 0), 0.068, 0.073, 0.035)

    def cloth(x, y, z):
        a = np.arctan2(x, z)
        front = np.exp(-(a / 0.55) ** 2)
        waist = np.exp(-((y - 0.055) / 0.05) ** 2)
        d = folds(a, (y - 0.02) / 0.36, 5, 15, 0.0036, 0.0075) * (1 - 0.8 * front) * (1 - 0.65 * np.exp(-((np.abs(a) - PI) / 0.6) ** 2))
        d = d + waist * (0.0045 + 0.0028 * np.sin(a * 11 + np.sin(a * 3) * 1.4))      # bloused over the belt
        d = d - 0.0035 * np.exp(-((np.abs(a) - PI / 2) / 0.05) ** 2) * sm((0.3 - y) / 0.05)  # side seam
        return d
    F.displace(cloth)
    return F, None, (5200, 1700, 460)


def round_leg(F, s, rows, k):
    F.chain([(s * 0.11 + s * r[2], r[0], r[3], r[1]) for r in rows], k)


def pants(tucked):
    F = Field((-0.27, -0.66, -0.23), (0.27, 0.13, 0.2), 0.0052)
    hips = [[-0.128, 0.06, 0.055, -0.004], [-0.108, 0.115, 0.1, -0.008], [-0.062, 0.176, 0.152, -0.012], [0, 0.2, 0.172, -0.01], [0.055, 0.203, 0.169, -0.002], [0.1, 0.2, 0.165, 0]]
    H = spline(hips)

    def f(a, v):
        y = -0.128 + v * 0.228
        _, rx, rz, oz = H(y)
        return math.sin(a) * rx, y, math.cos(a) * rz + oz
    F.mesh(*loft(f, 96, 40, (0, -0.128, -0.004), (0, 0.1, 0)))
    leg = [(-0.03, 0.105, 0, 0), (-0.09, 0.104, 0, 0.001), (-0.17, 0.0995, 0, 0.002), (-0.25, 0.091, 0, 0.003), (-0.31, 0.0865, 0, 0.004), (-0.37, 0.083, 0, 0)]
    leg += [(-0.42, 0.079, 0, -0.002), (-0.452, 0.069, 0, 0)] if tucked else [(-0.44, 0.079, 0, -0.003), (-0.51, 0.0745, 0, -0.002), (-0.575, 0.0725, 0, 0), (-0.59, 0.0715, 0, 0)]
    for s in (1, -1):
        L = Field.__new__(Field)
        L.v, L.lo, L.shape, L.ax, L.d = F.v, F.lo, F.shape, F.ax, np.full(F.shape, 1.0, np.float32)
        round_leg(L, s, leg, 0.02)
        a, b = F.d, L.d
        k = 0.045
        h = np.maximum(k - np.abs(a - b), 0) / k
        F.d = np.minimum(a, b) - h ** 3 * k / 6
        F.ell((s * 0.085, -0.045, -0.115), (0.085, 0.085, 0.07), 0.05)
    F.cap((0, -0.03, -0.205), (0, -0.12, -0.15), 0.004, 0.006, 0.05, cut=True)

    end = -0.45 if tucked else -0.59

    def cloth(x, y, z):
        s = np.where(x >= 0, 1.0, -1.0)
        a = np.arctan2(x - s * 0.11, z)
        knee = np.exp(-((y + 0.31) / 0.055) ** 2)
        back = 0.5 - 0.5 * np.cos(a)
        d = 0.0042 * knee * np.sin(y * 235 + np.sin(a * 2) * 1.2) * (0.25 + 0.75 * back)
        cuff = sm((end + 0.1 - y) / 0.09)
        d = d + cuff * 0.003 * np.sin(y * 170 + np.sin(a * 2 + s) * 1.5)
        hip = np.exp(-((y + 0.085) / 0.05) ** 2) * np.exp(-(a / 0.9) ** 2)
        d = d + hip * 0.0022 * np.sin((y * 0.85 - np.abs(x) * 0.7) * 210)
        d = d + folds(a, (y + 0.45) / 0.36, 11, 7, 0.0028, 0.008) * sm((-0.12 - y) / 0.08)
        return d
    F.displace(cloth)
    return F, None, (8200, 2700, 760)


def sleeve(long=False):
    F = Field((-0.12, -0.5 if long else -0.21, -0.12), (0.12, 0.12, 0.12), 0.004)
    if long:
        rows = [(0.02, 0.079), (-0.05, 0.08), (-0.14, 0.074), (-0.25, 0.066), (-0.36, 0.06), (-0.44, 0.056)]
    else:
        rows = [(0.0, 0.0855), (-0.06, 0.0845), (-0.12, 0.082), (-0.168, 0.0815)]
    F.chain([(0, y, 0, r) for y, r in rows], 0.02)
    F.ell((0, 0.02, 0), (0.079, 0.066, 0.08), 0.03)
    end = -0.45 if long else -0.176
    F.cut(lambda x, y, z: np.maximum(y - end, -1 + 0 * x * z), (-0.12, -0.6, -0.12), (0.12, end, 0.12), 0.003)

    def cloth(x, y, z):
        a = np.arctan2(x, z)
        d = folds(a, (y + 0.17) / 0.3, 23, 7, 0.0034, 0.0075) * (1 - np.exp(-((y - end) / 0.03) ** 2))
        if long:
            d = d + 0.0042 * np.exp(-((y + 0.25) / 0.05) ** 2) * np.sin(y * 230 + np.sin(a * 2)) * (0.6 + 0.4 * np.cos(a))
        return d
    F.displace(cloth)
    return F, None, ((3000, 1000, 300) if long else (2000, 640, 200))


def fist():
    """Relaxed closed hand on the left arm; fingers curl towards -X. Mirrored in the game for the right arm."""
    F = Field((-0.1, -0.35, -0.1), (0.09, -0.15, 0.11), 0.0026)
    F.chain([(0, -0.17, 0, 0.038), (0.002, -0.2, 0, 0.041)], 0.02, flat=(0, 0.86))
    F.ell((0.004, -0.236, 0.0), (0.042, 0.05, 0.057), 0.022)
    F.ell((-0.012, -0.224, 0.034), (0.03, 0.038, 0.028), 0.02)     # thumb base
    for i, (w, l) in enumerate(((0.0162, 0.9), (0.0174, 1.0), (0.0176, 1.03), (0.0168, 0.95))):
        z = (i - 1.5) * 0.0295
        F.chain([(0.017, -0.262, z * 0.94, w + 0.001), (0.016, -0.262 - 0.036 * l, z, w), (-0.02, -0.272 - 0.038 * l, z * 0.98, w - 0.0008), (-0.036, -0.25 - 0.018 * l, z * 0.95, w - 0.002)], 0.0045)
        F.ell((0.021, -0.264, z * 0.94), (0.0165, 0.014, 0.0155), 0.008)     # knuckle
    F.chain([(-0.012, -0.212, 0.043, 0.0205), (-0.032, -0.243, 0.055, 0.0185), (-0.05, -0.268, 0.036, 0.0165)], 0.006)
    return F, None, (4200, 1300, 260)


def grip():
    """Left hand wrapped around a bat handle that runs along +Z through (-0.03, -0.262)."""
    F = Field((-0.125, -0.36, -0.1), (0.09, -0.15, 0.1), 0.0024)
    ax, ay = -0.03, -0.262
    F.chain([(0, -0.168, 0, 0.0385), (0.004, -0.2, 0, 0.041)], 0.02, flat=(0, 0.88))
    F.ell((0.017, -0.236, 0.0), (0.031, 0.05, 0.056), 0.02)
    F.ell((-0.004, -0.216, 0.03), (0.03, 0.03, 0.029), 0.018)      # thumb base
    F.ell((-0.004, -0.214, -0.026), (0.028, 0.028, 0.027), 0.018)  # heel
    for i, (w, r) in enumerate(((0.0152, 0.036), (0.0166, 0.0378), (0.0168, 0.0384), (0.016, 0.0374))):
        z = (i - 1.5) * 0.0288
        pts = []
        for a in (0.05, -0.75, -1.5, -2.3, -3.1, -3.75):     # knuckle, under the handle, back up to the palm
            k = r * (1.06 if a > -0.5 else 1.0)
            pts.append((ax + math.cos(a) * k, ay + math.sin(a) * k, z, w - 0.0006 * len(pts)))
        F.chain(pts, 0.004)
        F.ell((0.0125, -0.278, z), (0.0165, 0.0165, 0.0148), 0.007)    # knuckle
    F.chain([(-0.004, -0.212, 0.04, 0.0195), (-0.031, -0.2215, 0.05, 0.0172), (-0.062, -0.238, 0.044, 0.0155), (-0.072, -0.256, 0.034, 0.0148)], 0.006)
    F.cut(lambda x, y, z: np.sqrt((x - ax) ** 2 + (y - ay) ** 2) - 0.0212, (-0.06, -0.295, -0.1), (0.0, -0.23, 0.1), 0.002)
    return F, None, (4600, 1400, 280)


def glove():
    """Fielder's glove on the left hand, pocket towards +Z."""
    F = Field((-0.25, -0.53, -0.1), (0.21, -0.13, 0.15), 0.0042)
    F.ell((0.004, -0.292, -0.002), (0.138, 0.128, 0.052), 0)
    tips = [(0.128, -0.418), (0.072, -0.466), (0.01, -0.476), (-0.052, -0.452)]
    for i, (x, y) in enumerate(tips):
        x0 = 0.094 - i * 0.052
        F.chain([(x0, -0.315, 0.004, 0.041), ((x0 + x) / 2 + 0.003, (y - 0.315) / 2, 0.022, 0.04), (x, y, 0.054, 0.033)], 0.013)
    F.chain([(-0.088, -0.245, 0.012, 0.042), (-0.15, -0.318, 0.034, 0.041), (-0.168, -0.402, 0.062, 0.032)], 0.016)   # thumb
    F.ell((-0.105, -0.392, 0.044), (0.062, 0.068, 0.0135), 0.016, rot=(0.24, 0, 0.12))    # web
    F.ell((-0.006, -0.302, 0.088), (0.098, 0.104, 0.062), 0.022, cut=True)
    F.ell((0.07, -0.246, 0.032), (0.048, 0.06, 0.034), 0.02)       # heel pads
    F.ell((-0.074, -0.246, 0.032), (0.042, 0.054, 0.034), 0.02)
    F.chain([(-0.06, -0.448, 0.072, 0.0095), (-0.11, -0.462, 0.07, 0.0095), (-0.166, -0.424, 0.082, 0.0095)], 0.006)  # web binding
    for d in (-0.028, 0.022):
        F.cap((-0.06, -0.392 + d, 0.064), (-0.155, -0.376 + d, 0.068), 0.008, 0.008, 0.005, flat=(2, 0.7))
    F.cap((-0.108, -0.33, 0.054), (-0.108, -0.455, 0.068), 0.008, 0.008, 0.005, flat=(2, 0.7))
    F.chain([(0.125, -0.4, 0.084, 0.0058), (0.071, -0.44, 0.086, 0.0058), (0.01, -0.448, 0.087, 0.0058), (-0.05, -0.426, 0.084, 0.0058)], 0.003)  # finger lace
    F.chain([(0.0, -0.165, 0.0, 0.063), (0.0, -0.215, 0.0, 0.068)], 0.022, flat=(2, 0.92))
    F.cap((-0.062, -0.19, -0.032), (0.062, -0.19, -0.032), 0.015, 0.015, 0.006, flat=(2, 0.6))
    F.ell((0.05, -0.19, -0.046), (0.016, 0.013, 0.007), 0.003)
    F.cut(lambda x, y, z: np.sqrt(x ** 2 + z ** 2 / 0.8) - 0.05 + np.maximum(0, -(y + 0.19)) * 3, (-0.06, -0.21, -0.06), (0.06, -0.13, 0.06), 0.004)

    def slot(p):
        x, y, z = p.T
        pocket = np.linalg.norm((p - np.array((-0.006, -0.302, 0.054))) / np.array((0.099, 0.105, 0.058)), axis=1) < 0.97
        web = (x < -0.064) & (x > -0.146) & (y < -0.335) & (y > -0.45) & (z > 0.035)
        lace = (z > 0.0885) & (y < -0.39) & (y > -0.46) & (x > -0.055)
        return np.where(lace, 2, np.where(web | pocket | (y > -0.212), 1, 0))
    return F, slot, (6400, 1900, 420)


def mitt():
    F = Field((-0.2, -0.48, -0.1), (0.18, -0.13, 0.13), 0.004)
    F.ell((0, -0.285, 0.0), (0.142, 0.148, 0.052), 0)
    F.ell((0, -0.285, 0.075), (0.09, 0.096, 0.058), 0.024, cut=True)
    ring = [(math.sin(t) * 0.121, -0.287 - math.cos(t) * 0.127, 0.026, 0.0335) for t in np.linspace(-2.6, 2.6, 16)]
    F.chain(ring, 0.012)
    F.chain([(-0.088, -0.235, 0.014, 0.036), (-0.142, -0.3, 0.03, 0.033), (-0.134, -0.37, 0.046, 0.026)], 0.012)
    F.cap((-0.118, -0.325, 0.066), (-0.082, -0.4, 0.062), 0.004, 0.004, 0.004)
    for t in np.linspace(-2.3, 2.3, 12):  # stitching dimples
        F.cap((math.sin(t) * 0.098, -0.287 - math.cos(t) * 0.103, 0.056), (math.sin(t) * 0.116, -0.287 - math.cos(t) * 0.122, 0.064), 0.0028, 0.0028, 0.003, cut=True)
    F.chain([(0, -0.165, 0, 0.061), (0, -0.21, 0, 0.066)], 0.018, flat=(2, 0.92))
    F.cap((-0.06, -0.188, -0.032), (0.06, -0.188, -0.032), 0.014, 0.014, 0.006, flat=(2, 0.6))
    F.cut(lambda x, y, z: np.sqrt(x ** 2 + z ** 2 / 0.8) - 0.05 + np.maximum(0, -(y + 0.19)) * 3, (-0.06, -0.21, -0.06), (0.06, -0.13, 0.06), 0.004)

    def slot(p):
        r = np.hypot(p[:, 0] / 0.097, (p[:, 1] + 0.287) / 0.103)
        return np.where((r < 1) & (p[:, 2] > 0), 1, np.where((p[:, 1] > -0.206), 1, np.where((p[:, 2] > 0.02), 2, 0)))
    return F, slot, (5000, 1500, 380)


def shoe():
    F = Field((-0.11, -0.065, -0.125), (0.11, 0.115, 0.215), 0.0033)

    def sole(x, y, z):
        zz = z - 0.028
        half = np.where(zz > 0, 0.158, 0.104)
        wide = 0.079 - 0.009 * np.exp(-((z + 0.005) / 0.045) ** 2) + 0.003 * np.exp(-((z - 0.1) / 0.05) ** 2)
        q = (np.abs(x / wide) ** 2.4 + np.abs(zz / half) ** 2.4) ** (1 / 2.4)
        lift = 0.010 * sm((z - 0.115) / 0.07)
        u, v = (q - 1) * 0.07 + 0.006, np.abs(y + 0.0275 - lift) - 0.0085
        return np.hypot(np.maximum(u, 0), np.maximum(v, 0)) + np.minimum(np.maximum(u, v), 0) - 0.006
    F.brush(sole, (-0.09, -0.05, -0.09), (0.09, 0.0, 0.2), 0.0)

    def upper(x, y, z):
        zz = z - 0.026
        half = np.where(zz > 0, 0.148, 0.094)
        wide = 0.0725 - 0.0085 * np.exp(-((z + 0.005) / 0.045) ** 2)
        top = 0.071 - 0.047 * sm((z - 0.035) / 0.115) + 0.012 * sm((-0.03 - z) / 0.04)
        h = (y + 0.02) / (top + 0.02)
        q = (np.abs(x / wide) ** 2.2 + np.abs(zz / half) ** 2.2 + np.maximum(h, 0) ** 2.6) ** (1 / 2.3)
        return np.maximum((q - 1) * 0.055, -0.022 - y)
    F.brush(upper, (-0.085, -0.03, -0.08), (0.085, 0.09, 0.19), 0.004)
    F.chain([(0, 0.05, -0.014, 0.062), (0, 0.068, -0.014, 0.0635)], 0.016, flat=(2, 1.0))
    F.cut(lambda x, y, z: np.maximum(np.hypot(x, z + 0.012) - 0.05, 0.062 - y), (-0.06, 0.06, -0.08), (0.06, 0.13, 0.06), 0.005)
    F.chain([(math.sin(t) * 0.0585, 0.074 + 0.006 * math.cos(t), -0.013 + math.cos(t) * 0.0585, 0.0095) for t in np.linspace(0, 2 * PI, 19)], 0.005)
    F.chain([(0, 0.082, 0.05, 0.015), (0, 0.062, 0.072, 0.017), (0, 0.04, 0.105, 0.014)], 0.008, flat=(1, 0.6))  # tongue
    for i in range(4):  # laces
        z, y = 0.066 + i * 0.019, 0.0745 - i * 0.0108
        F.chain([(-0.034, y - 0.012, z - 0.004, 0.0045), (-0.013, y, z, 0.005), (0.013, y, z, 0.005), (0.034, y - 0.012, z - 0.004, 0.0045)], 0.002)
    for s in (1, -1):
        F.chain([(s * 0.0735, -0.008, 0.075, 0.0045), (s * 0.0745, 0.012, 0.03, 0.0055), (s * 0.0655, 0.035, -0.02, 0.0045)], 0.003)  # side flash
        for x, z in ((0.04, 0.12), (0.045, 0.06), (0.036, -0.045)):
            F.ell((s * x, -0.043, z), (0.012, 0.008, 0.012), 0.002)

    def slot(p):
        x, y, z = p.T
        lift = 0.010 * sm((z - 0.115) / 0.07)
        lace = (np.abs(x) < 0.037) & (z > 0.056) & (z < 0.132) & (y > 0.0745 - (z - 0.066) * 0.568 + 0.0005 - np.maximum(0, np.abs(x) - 0.013) * 0.55) & (np.abs(((z - 0.066) / 0.019 + 0.5) % 1 - 0.5) < 0.3)
        flash = (np.abs(x) > 0.0655) & (np.abs(y - (0.012 - (z - 0.03) * (0.45 if False else 0.45))) < 0.007) & (z > -0.02) & (z < 0.078) & (y > -0.012)
        return np.where(y < -0.0135 + lift, 1, np.where(lace, 1, np.where(flash, 2, 0)))
    return F, slot, (5200, 1500, 360)


PARTS = {
    "head": lambda: head(False), "headF": lambda: head(True), "jersey": jersey,
    "pants": lambda: pants(False), "knick": lambda: pants(True), "sleeve": sleeve, "sleeveL": lambda: sleeve(True),
    "fist": fist, "grip": grip, "glove": glove, "mitt": mitt, "shoe": shoe,
}


# ---------------------------------------------------------------- meshing, LOD, AO, export
def bl(p):
    p = np.asarray(p)
    return np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)


def gm(p):
    return np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)


def decimate(name, src, target):
    obj = bpy.data.objects.new(name, src.copy())
    bpy.context.scene.collection.objects.link(obj)
    tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    if target < tris:
        m = obj.modifiers.new("d", "DECIMATE")
        m.ratio = target / tris
        m.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    old = obj.data
    bpy.data.objects.remove(obj)
    bpy.data.meshes.remove(old)
    me.calc_loop_triangles()
    p = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", p)
    t = np.array([tuple(q.vertices) for q in me.loop_triangles], int)
    return me, gm(p.reshape(-1, 3)), t


def occlusion(bvh, p, n, reach, samples=20):
    out = np.empty(len(p))
    rays = []
    for i in range(samples):
        h = math.sqrt((i + 0.5) / samples)
        a = 2.399963229728653 * i
        r = math.sqrt(1 - h * h)
        rays.append((r * math.cos(a), r * math.sin(a), h))
    P, N = bl(p), bl(n)
    for i in range(len(p)):
        nn = Vector(N[i]).normalized()
        t = nn.cross(Vector((0, 0, 1) if abs(nn.z) < 0.85 else (1, 0, 0))).normalized()
        b = nn.cross(t)
        o = Vector(P[i]) + nn * 0.003
        s = 0
        for u, v, w in rays:
            _, _, _, d = bvh.ray_cast(o, t * u + b * v + nn * w, reach)
            if d is not None:
                s += 1 - d / reach
        out[i] = 1 - 0.75 * s / samples
    return out


def b64(a, t):
    return base64.b64encode(np.asarray(a, dtype=t).tobytes()).decode("ascii")


def build(name):
    F, slot, lods = PARTS[name]()
    pts, quads = F.polygons()
    src = bpy.data.meshes.new(name + "-src")
    src.from_pydata(bl(pts).tolist(), [], quads[:, ::-1].tolist())
    src.update()
    # OpenVDB winds quads for its own convention; make sure normals point outwards
    c, n = Vector(src.polygons[0].center), Vector(src.polygons[0].normal)
    if np.dot(F.normal(gm(np.array([c])))[0], gm(np.array([n]))[0]) < 0:
        src.flip_normals()
    bvh = BVHTree.FromPolygons([v.co.copy() for v in src.vertices], [tuple(p.vertices) for p in src.polygons])
    out = []
    scene_mesh = None
    for li, target in enumerate(lods):
        me, p, t = decimate(name, src, target)
        nr = F.normal(p)
        ao = occlusion(bvh, p, nr, 0.05 if name in ("fist", "grip", "glove", "mitt", "shoe") else 0.07)
        sl = slot(p) if slot else np.zeros(len(p), int)
        lo, hi = p.min(0), p.max(0)
        box = [round(float(v), 6) for v in (*lo, *hi)]
        lo, hi = np.array(box[:3]), np.array(box[3:])
        q = np.clip(np.rint((p - lo) / (hi - lo) * 65535), 0, 65535)
        out.append({"box": box, "p": b64(q, "<u2"), "n": b64(np.rint(nr * 127), "i1"), "a": b64(np.rint(ao * 255), "u1"), "s": b64(sl, "u1"), "i": b64(t, "<u2")})
        if li == 0:
            scene_mesh = me
            col = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
            pal = np.array([(0.86, 0.83, 0.76), (0.75, 0.36, 0.28), (0.3, 0.45, 0.75)])
            for i in range(len(p)):
                col.data[i].color = (*(pal[sl[i] % 3] * ao[i]), 1)
        else:
            bpy.data.meshes.remove(me)
        print(name, li, len(p), "verts", len(t), "tris")
    bpy.data.meshes.remove(src)
    return out, scene_mesh


SPOT = {"head": (0, 1.2, 0), "jersey": (0, 0.76, 0), "pants": (0, 0.66, 0), "headF": (1.1, 1.2, 0), "knick": (1.1, 0.66, 0)}


def show(meshes):
    """Lay the sculpted parts out as an assembled figure in a separate scene."""
    sc = bpy.data.scenes.get("Player") or bpy.data.scenes.new("Player")
    for o in list(sc.collection.objects):
        bpy.data.objects.remove(o)
    mat = bpy.data.materials.get("Player clay") or bpy.data.materials.new("Player clay")
    mat.use_nodes = True
    nt = mat.node_tree
    if not nt.nodes.get("AOcolor"):
        v = nt.nodes.new("ShaderNodeVertexColor"); v.name = "AOcolor"; v.layer_name = "Color"
        nt.links.new(v.outputs[0], nt.nodes["Principled BSDF"].inputs["Base Color"])
    put = lambda n, at, flip=False: _put(sc, meshes[n], n, at, flip, mat)
    for n, at in SPOT.items():
        if n in meshes:
            put(n, at)
    for s in (1, -1):
        for n, y in (("sleeve", 1.12), ("fist", 1.12)):
            if n in meshes and not (n == "fist" and s > 0):
                put(n, (s * 0.235, y - (0.25 - 0.0) * (n == "fist"), 0), s < 0)
        if "shoe" in meshes:
            put("shoe", (s * 0.11, 0.04, 0), s < 0)
    if "glove" in meshes:
        put("glove", (0.235, 0.87, 0))
    if "mitt" in meshes:
        put("mitt", (0.75, 0.87, 0))
    if "sleeveL" in meshes:
        put("sleeveL", (0.75, 1.5, 0))
    return sc


def _put(sc, me, n, at, flip, mat):
    o = bpy.data.objects.new(n, me)
    if not me.materials:
        me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    o.location = (at[0], -at[2], at[1])
    if flip:
        o.scale = (-1, 1, 1)
    sc.collection.objects.link(o)


def main(names=None):
    data = json.loads(OUT.read_text("utf8")) if OUT.exists() and names else {}
    meshes = {}
    for n in names or PARTS:
        data[n], meshes[n] = build(n)
    OUT.write_text(json.dumps(data, separators=(",", ":")), "utf8")
    print("exported", OUT.stat().st_size, "bytes")
    return show(meshes)


if __name__ == "__main__" and not globals().get("PLAYER_NO_RUN"):
    main()
