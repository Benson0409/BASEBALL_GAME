"""Props for the 領域展開 worlds and the wizard players: signed distance sculpts built with the Field brushes of player.py.

Every part has one flat colour (r, g, b, glow); parts are meshed separately, joined, AO-baked and exported to
src/assets/realm-models.json in the same layout as skill-models.json. Y-up, +Z forward, feet at y = 0.
"""
import json, math
from pathlib import Path

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

ROOT = Path(globals().get("PLAYER_ROOT") or Path(__file__).resolve().parents[2])
K = {"__name__": "kit", "PLAYER_ROOT": str(ROOT), "PLAYER_NO_RUN": True}
exec(compile((ROOT / "art/blender/player.py").read_text("utf8"), "player.py", "exec"), K)
Field, bl, gm, decimate, occlusion, b64 = (K[k] for k in ("Field", "bl", "gm", "decimate", "occlusion", "b64"))
REALM = ROOT / "src" / "assets" / "realm-models.json"
PI = math.pi
S, C = math.sin, math.cos


def hexc(h, glow=0):
    return (*bytes.fromhex(h), glow)


def rough(F, a, k):
    """Low-frequency chiselled bumps."""
    F.displace(lambda x, y, z: a * (np.sin(x * k + 1.3 * np.sin(y * k * 0.7)) * np.sin(y * k * 1.1 + 0.8) * np.sin(z * k * 0.9 + 2)))


def box(F, c, r, e=0.05, k=0.0, rot=None, cut=False):
    """Rounded box centred at c with half extents r."""
    c, r = np.array(c, float), np.array(r, float)
    R = K["euler"](rot) if rot else np.eye(3)

    def f(x, y, z):
        p = [x - c[0], y - c[1], z - c[2]]
        q = [np.abs(R[0, i] * p[0] + R[1, i] * p[1] + R[2, i] * p[2]) - (r[i] - e) for i in range(3)]
        o = np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q))
        return o + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - e
    m = np.full(3, np.linalg.norm(r)) if rot else r
    (F.cut if cut else F.brush)(f, c - m, c + m, k)


def ring(F, c, R, r, axis=1, k=0.0, sq=1.0):
    c = np.array(c, float)
    a, b = [i for i in range(3) if i != axis]

    def f(x, y, z):
        p = [x - c[0], y - c[1], z - c[2]]
        return np.sqrt((np.sqrt(p[a] ** 2 + p[b] ** 2) - R) ** 2 + (p[axis] / sq) ** 2) - r
    m = np.full(3, R + r)
    m[axis] = r * max(sq, 1)
    F.brush(f, c - m, c + m, k)


def lathe(F, prof, k=0.0, c=(0, 0, 0)):
    """Solid of revolution about Y through [(radius, y)...]."""
    pts = [(p[0], p[1]) for p in prof]
    ys = [p[1] for p in pts]
    rm = max(p[0] for p in pts)

    def f(x, y, z):
        r = np.sqrt((x - c[0]) ** 2 + (z - c[2]) ** 2)
        y = y - c[1]
        R = np.interp(y, ys, [p[0] for p in pts])
        return np.maximum(r - R, np.maximum(ys[0] - y, y - ys[-1])) * 0.8
    F.brush(f, (c[0] - rm, c[1] + ys[0], c[2] - rm), (c[0] + rm, c[1] + ys[-1], c[2] + rm), k)


MODELS = {}


def model(lo, hi, voxel, tris):
    def deco(fn):
        MODELS[fn.__name__] = (fn, lo, hi, voxel, tris)
        return fn
    return deco


EYE = hexc("1a1412")
WHITE = hexc("fbf7ee")


@model((-0.95, -0.03, -0.6), (0.95, 2.1, 0.7), 0.016, 4200)
def golem():
    def stone(F):
        for s in (1, -1):
            box(F, (s * 0.31, 0.16, 0.04), (0.23, 0.16, 0.29), 0.07, rot=(0, s * 0.16, 0))
            box(F, (s * 0.29, 0.46, 0), (0.18, 0.2, 0.19), 0.07, 0.02, rot=(0, s * 0.2, s * 0.05))
        box(F, (0, 0.82, 0), (0.44, 0.24, 0.31), 0.1, 0.02)
        box(F, (0, 1.24, -0.02), (0.64, 0.3, 0.38), 0.13, 0.02, rot=(0.08, 0, 0))
        box(F, (0, 1.66, 0.12), (0.33, 0.25, 0.29), 0.1, 0.01, rot=(0.05, 0, 0.02))
        box(F, (0, 1.76, 0.37), (0.3, 0.055, 0.09), 0.04, 0.02)
        box(F, (0, 1.5, 0.36), (0.2, 0.06, 0.07), 0.04, 0.02)
        rough(F, 0.018, 9)
        for s in (1, -1):
            F.ell((s * 0.13, 1.655, 0.4), (0.075, 0.06, 0.06), 0.01, cut=True)
        F.chain([(-0.25, 1.4, 0.36, 0.012), (-0.08, 1.28, 0.4, 0.016), (-0.14, 1.12, 0.38, 0.012)], 0.01, cut=True)
        F.chain([(0.3, 1.02, 0.33, 0.012), (0.18, 0.9, 0.34, 0.016), (0.24, 0.76, 0.32, 0.012)], 0.01, cut=True)
    def moss(F):
        for x, y, z, r in ((0.5, 1.5, -0.02, 0.2), (0.3, 1.56, -0.16, 0.17), (-0.52, 1.5, -0.06, 0.19), (-0.32, 1.55, -0.2, 0.16), (0.02, 1.92, 0.06, 0.24), (-0.14, 1.91, 0.0, 0.18)):
            F.ell((x, y, z), (r, r * 0.42, r), 0.05)
        F.chain([(0.52, 1.44, 0.24, 0.05), (0.54, 1.25, 0.34, 0.03), (0.53, 1.12, 0.35, 0.015)], 0.04)
        F.chain([(-0.4, 1.46, 0.28, 0.05), (-0.41, 1.3, 0.36, 0.03)], 0.04)
    def eyes(F):
        for s in (1, -1):
            F.ell((s * 0.13, 1.655, 0.375), (0.055, 0.045, 0.03))
        F.ell((0, 1.22, 0.36), (0.09, 0.09, 0.045))
    def flower(F):
        F.cap((0.12, 1.98, 0.08), (0.14, 2.03, 0.09), 0.014)
        F.ell((0.14, 2.045, 0.09), (0.045, 0.02, 0.045))
    return [(hexc("9c8e7c"), stone), (hexc("6f9a4a"), moss), (hexc("ffd45a", 210), eyes), (hexc("ff8fb0"), flower)]


@model((-0.3, -1.25, -0.32), (0.34, 0.26, 0.34), 0.013, 1500)
def golem_arm():
    def stone(F):
        box(F, (0, 0, 0), (0.23, 0.22, 0.23), 0.09)
        box(F, (0, -0.34, 0), (0.14, 0.2, 0.15), 0.06, 0.02)
        box(F, (0, -0.68, 0.02), (0.22, 0.24, 0.23), 0.08, 0.02)
        box(F, (0, -1.0, 0.05), (0.19, 0.16, 0.2), 0.06, 0.01)
        for i in range(3):
            box(F, ((i - 1) * 0.12, -1.14, 0.14), (0.055, 0.09, 0.1), 0.035, 0.005)
        rough(F, 0.016, 10)
    def moss(F):
        F.ell((0.02, 0.17, 0), (0.2, 0.08, 0.18), 0.03)
        F.ell((-0.04, -0.47, 0.03), (0.17, 0.05, 0.18), 0.03)
    return [(hexc("948674"), stone), (hexc("6f9a4a"), moss)]


@model((-0.62, -0.02, -0.62), (0.75, 1.5, 0.6), 0.012, 3200)
def cat():
    def fur(F):
        F.ell((0, 0.36, -0.02), (0.4, 0.37, 0.36))
        F.ell((0, 0.9, 0.06), (0.4, 0.33, 0.33), 0.06)
        for s in (1, -1):
            F.chain([(s * 0.25, 1.08, 0.04, 0.13), (s * 0.31, 1.3, 0.03, 0.03)], 0.05, flat=(2, 0.6))
            F.ell((s * 0.22, 0.09, 0.27), (0.13, 0.09, 0.17), 0.03)
            F.cap((s * 0.17, 0.5, 0.26), (s * 0.13, 0.2, 0.36), 0.085, 0.09, 0.04)
        F.chain([(0.3, 0.12, -0.28, 0.09), (0.5, 0.2, -0.3, 0.085), (0.6, 0.45, -0.28, 0.08), (0.5, 0.68, -0.28, 0.075), (0.6, 0.86, -0.28, 0.06)], 0.05)
    def stripe(F):
        for x in (-0.1, 0, 0.1):
            F.cap((x, 1.215, 0.12), (x * 0.8, 1.08, 0.33), 0.022, 0.012)
        for s in (1, -1):
            for y in (0.42, 0.56):
                F.chain([(s * 0.385, y, 0.02, 0.022), (s * 0.35, y + 0.02, 0.17, 0.012)])
            F.chain([(s * 0.395, 0.9, 0.1, 0.02), (s * 0.34, 0.9, 0.25, 0.01)])
        ring(F, (0.6, 0.47, -0.28), 0.07, 0.022)
        ring(F, (0.52, 0.66, -0.28), 0.064, 0.022)
    def belly(F):
        F.ell((0, 0.36, 0.17), (0.24, 0.27, 0.2))
        F.ell((0.085, 0.8, 0.345), (0.1, 0.08, 0.07), 0.02); F.ell((-0.085, 0.8, 0.345), (0.1, 0.08, 0.07), 0.02)
        F.ell((0.6, 0.88, -0.28), (0.068, 0.07, 0.068))
    def dark(F):
        for s in (1, -1):
            F.chain([(s * 0.09, 0.965, 0.385, 0.018), (s * 0.155, 1.0, 0.362, 0.02), (s * 0.22, 0.965, 0.325, 0.018)])
        F.chain([(-0.09, 0.79, 0.415, 0.009), (0, 0.82, 0.418, 0.009), (0.09, 0.79, 0.415, 0.009)])
    def pink(F):
        F.ell((0, 0.862, 0.405), (0.035, 0.025, 0.025))
        for s in (1, -1):
            F.chain([(s * 0.25, 1.1, 0.1, 0.055), (s * 0.295, 1.24, 0.06, 0.012)], flat=(2, 0.5))
            F.ell((s * 0.27, 0.86, 0.29), (0.05, 0.03, 0.03))
    def bell(F):
        F.ell((0, 0.6, 0.36), (0.075, 0.075, 0.07))
    def collar(F):
        ring(F, (0, 0.63, 0.04), 0.285, 0.035)
    return [(hexc("f2a24a"), fur), (hexc("b8602a"), stripe), (hexc("fff2dc"), belly), (EYE, dark), (hexc("f28a9a"), pink), (hexc("ffd84a", 60), bell), (hexc("d43a3a"), collar)]


@model((-0.5, -0.02, -0.3), (0.5, 1.32, 0.4), 0.011, 2200)
def doll():
    def cloth(F):
        F.ell((0, 0.92, 0), (0.33, 0.31, 0.24))
        F.ell((0, 0.44, 0), (0.24, 0.27, 0.18), 0.05)
        for s in (1, -1):
            F.cap((s * 0.2, 0.55, 0), (s * 0.4, 0.42, 0.04), 0.085, 0.095, 0.03)
            F.cap((s * 0.11, 0.26, 0), (s * 0.14, 0.09, 0.03), 0.095, 0.1, 0.03)
    def stitch(F):
        F.cap((-0.16, 0.78, 0.225), (0.16, 0.8, 0.225), 0.012)
        for x in (-0.12, -0.04, 0.04, 0.12):
            F.cap((x, 0.75, 0.232), (x, 0.83, 0.232), 0.01)
        for i in range(4):
            F.cap((-0.05, 0.6 - i * 0.08, 0.17), (0.05, 0.62 - i * 0.08, 0.17), 0.011)
        F.cap((-0.2, 1.04, 0.2), (-0.08, 0.92, 0.23), 0.016); F.cap((-0.08, 1.04, 0.215), (-0.2, 0.92, 0.215), 0.016)
    def button(F):
        ring(F, (0.14, 0.98, 0.21), 0.05, 0.022, 2)
        F.ell((0.14, 0.98, 0.21), (0.05, 0.05, 0.015))
    def hair(F):
        for i in range(7):
            a = (i - 3) * 0.33
            F.chain([(S(a) * 0.24, 1.12 + C(a) * 0.09, 0, 0.035), (S(a) * 0.34, 1.19 + C(a) * 0.1, 0.02, 0.012)], 0.02)
    def heart(F):
        F.ell((-0.09, 0.51, 0.17), (0.035, 0.035, 0.03)); F.ell((-0.14, 0.51, 0.16), (0.035, 0.035, 0.03)); F.cap((-0.115, 0.5, 0.165), (-0.115, 0.44, 0.165), 0.04, 0.01, 0.02)
    def pin(F):
        F.cap((0.15, 0.55, 0.15), (0.33, 0.75, 0.36), 0.012); F.ell((0.34, 0.76, 0.37), (0.04, 0.04, 0.04))
    return [(hexc("c9a878"), cloth), (EYE, stitch), (hexc("7a3aa8"), button), (hexc("4a2f6a"), hair), (hexc("e0405a", 60), heart), (hexc("9ad8ff"), pin)]


@model((-0.65, -0.55, -1.25), (0.65, 0.85, 1.0), 0.018, 2600)
def whale():
    def back(F):
        F.ell((0, 0, 0.2), (0.52, 0.45, 0.72))
        F.chain([(0, 0.02, -0.25, 0.32), (0, 0.12, -0.7, 0.15), (0, 0.3, -0.98, 0.07)], 0.16)
        for s in (1, -1):
            F.chain([(0, 0.32, -1.0, 0.06), (s * 0.25, 0.42, -1.1, 0.085), (s * 0.44, 0.44, -1.18, 0.03)], 0.04, flat=(1, 0.5))
            F.chain([(s * 0.42, -0.18, 0.25, 0.09), (s * 0.6, -0.36, 0.02, 0.05)], 0.05, flat=(1, 0.6))
    def belly(F):
        F.ell((0, -0.085, 0.24), (0.5, 0.4, 0.69))
        for i in range(-3, 4):
            F.chain([(i * 0.1, -0.52, 0.1, 0.012), (i * 0.11, -0.4, 0.75, 0.012)], 0.02, cut=True)
        F.cut(lambda x, y, z: -(y + 0.13 + 0.12 * z), (-1, -0.3, -1), (1, 1, 1))
    def eye(F):
        for s in (1, -1):
            F.chain([(s * 0.44, 0.06, 0.6, 0.02), (s * 0.42, 0.03, 0.66, 0.022), (s * 0.385, 0.06, 0.73, 0.02)])
    def cap(F):
        F.ell((0, 0.42, 0.3), (0.27, 0.14, 0.27))
        F.chain([(0, 0.48, 0.3, 0.2), (0.12, 0.66, 0.22, 0.12), (0.32, 0.62, 0.16, 0.05)], 0.06)
    def pom(F):
        ring(F, (0, 0.4, 0.3), 0.26, 0.055); F.ell((0.4, 0.56, 0.14), (0.09, 0.09, 0.09))
    return [(hexc("3f7fc4"), back), (hexc("e6f2f6"), belly), (EYE, eye), (hexc("ff8a6a"), cap), (WHITE, pom)]


@model((-0.2, -0.4, -0.62), (0.2, 0.42, 0.45), 0.013, 500)
def fish():
    def body(F):
        F.ell((0, 0, 0.08), (0.12, 0.23, 0.32))
        F.chain([(0, 0, -0.2, 0.08), (0, 0.14, -0.46, 0.07), (0, 0.24, -0.54, 0.02)], 0.05, flat=(0, 0.45)); F.chain([(0, 0, -0.2, 0.08), (0, -0.14, -0.46, 0.07), (0, -0.24, -0.54, 0.02)], 0.05, flat=(0, 0.45))
        F.chain([(0, 0.18, 0.14, 0.05), (0, 0.32, -0.06, 0.03)], 0.04, flat=(0, 0.5))
    def eye(F):
        for s in (1, -1): F.ell((s * 0.092, 0.05, 0.25), (0.03, 0.05, 0.05))
    def band(F):
        F.ell((0, 0, 0.1), (0.126, 0.236, 0.05))
    return [(hexc("ffa040"), body), (WHITE, band), (EYE, eye)]


@model((-0.55, -0.02, -0.4), (0.55, 1.22, 0.5), 0.012, 1800)
def penguin():
    def coat(F):
        F.ell((0, 0.5, 0), (0.37, 0.48, 0.32)); F.ell((0, 0.92, 0.02), (0.29, 0.26, 0.26), 0.07)
        for s in (1, -1): F.chain([(s * 0.33, 0.66, 0, 0.09), (s * 0.47, 0.34, 0.02, 0.05)], 0.04, flat=(0, 0.6))
    def belly(F):
        F.ell((0, 0.44, 0.1), (0.29, 0.39, 0.255)); F.ell((0.09, 0.93, 0.13), (0.13, 0.15, 0.155), 0.02); F.ell((-0.09, 0.93, 0.13), (0.13, 0.15, 0.155), 0.02)
    def beak(F):
        F.chain([(0, 0.86, 0.27, 0.06), (0, 0.84, 0.38, 0.02)], flat=(1, 0.6))
        for s in (1, -1): F.ell((s * 0.16, 0.04, 0.16), (0.12, 0.045, 0.18))
    def eye(F):
        for s in (1, -1): F.ell((s * 0.1, 0.96, 0.278), (0.03, 0.042, 0.02))
    def scarf(F):
        ring(F, (0, 0.72, 0.02), 0.27, 0.06); F.chain([(0.14, 0.7, 0.3, 0.055), (0.17, 0.5, 0.37, 0.05)], 0.02, flat=(2, 0.5))
    return [(hexc("2c3a5c"), coat), (WHITE, belly), (hexc("ffa030"), beak), (EYE, eye), (hexc("e0483a"), scarf)]


@model((-0.7, -0.02, -0.5), (0.7, 1.75, 0.55), 0.014, 1700)
def snowman():
    def snow(F):
        F.ell((0, 0.4, 0), (0.46, 0.42, 0.45)); F.ell((0, 1.05, 0), (0.35, 0.33, 0.34), 0.03)
    def dark(F):
        for s in (1, -1): F.ell((s * 0.12, 1.12, 0.31), (0.035, 0.045, 0.025))
        for i in range(5):
            a = (i - 2) * 0.3; F.ell((S(a) * 0.2, 0.93 - C(a) * 0.03 + abs(i - 2) * 0.02, 0.315 - abs(i - 2) * 0.02), (0.02, 0.02, 0.02))
        for y in (0.58, 0.4): F.ell((0, y, 0.43), (0.04, 0.04, 0.03))
        lathe(F, [(0.4, 1.31), (0.4, 1.36), (0.25, 1.37), (0.24, 1.66), (0.23, 1.68)])
    def band(F):
        ring(F, (0, 1.42, 0), 0.235, 0.035)
    def nose(F):
        F.cap((0, 1.05, 0.32), (0, 1.03, 0.5), 0.045, 0.01)
    def arm(F):
        for s in (1, -1): F.chain([(s * 0.38, 0.6, 0, 0.03), (s * 0.62, 0.86, 0.05, 0.022)]); F.cap((s * 0.55, 0.78, 0.04), (s * 0.64, 0.74, 0.08), 0.018)
    return [(hexc("eef6fb"), snow), (hexc("232733"), dark), (hexc("d8403a"), band), (hexc("ff8a2e"), nose), (hexc("7a5434"), arm)]


@model((-0.62, -0.02, -0.62), (0.62, 1.15, 0.62), 0.016, 900)
def mushroom():
    def stem(F):
        lathe(F, [(0.22, 0), (0.17, 0.25), (0.15, 0.6), (0.2, 0.75)]); rough(F, 0.01, 12)
    def cap(F):
        F.ell((0, 0.66, 0), (0.56, 0.42, 0.56)); F.cut(lambda x, y, z: y - 0.62, (-1, -0.2, -1), (1, 0.62, 1), 0.05)
    def dots(F):
        for a, r, s in ((0.3, 0.32, 0.11), (1.9, 0.36, 0.09), (3.3, 0.3, 0.12), (4.7, 0.38, 0.09), (0, 0.02, 0.12)):
            F.ell((C(a) * r, 0.665 + 0.42 * math.sqrt(max(0, 1 - (r / 0.56) ** 2)), S(a) * r), (s, 0.035, s))
    return [(hexc("f4e6cc"), stem), (hexc("58d8c0", 90), cap), (hexc("f6fff0", 120), dots)]


@model((-1.5, -0.05, -1.5), (1.5, 4.0, 1.5), 0.032, 3600)
def tree():
    def bark(F):
        F.chain([(0, -0.02, 0, 0.62), (0.03, 0.6, 0, 0.42), (-0.05, 1.5, 0.03, 0.36), (0.05, 2.5, 0, 0.34)], 0.1)
        for i in range(7):
            a = i * 0.9 + 0.2; F.chain([(C(a) * 0.3, 0.5, S(a) * 0.3, 0.17), (C(a) * 0.75, 0.12, S(a) * 0.75, 0.14), (C(a + 0.15) * 1.2, 0.0, S(a + 0.15) * 1.2, 0.07)], 0.12)
        for a, y, l in ((0.4, 1.9, 0.95), (2.4, 2.1, 0.9), (4.2, 1.7, 0.8)):
            F.chain([(0, y, 0, 0.2), (C(a) * l * 0.6, y + 0.35, S(a) * l * 0.6, 0.14), (C(a) * l, y + 0.75, S(a) * l, 0.08)], 0.1)
        F.displace(lambda x, y, z: 0.028 * np.sin(np.arctan2(z, x) * 13 + 2.2 * np.sin(y * 2.4)))
        F.ell((0.02, 0.85, 0.42), (0.17, 0.24, 0.16), 0.05, cut=True)
    def leaf(F):
        for x, y, z, r in ((0, 3.05, 0, 0.95), (0.85, 2.85, 0.35, 0.62), (-0.75, 2.95, 0.55, 0.62), (-0.35, 2.7, -0.8, 0.62), (0.55, 3.2, -0.5, 0.6), (0.1, 3.5, 0.25, 0.55)):
            F.ell((x, y, z), (r, r * 0.72, r), 0.12)
        F.displace(lambda x, y, z: 0.06 * np.sin(x * 9 + np.sin(z * 7)) * np.sin(y * 9) * np.sin(z * 8 + 1))
    def rope(F):
        ring(F, (0, 1.35, 0.02), 0.4, 0.07, k=0.02)
    def paper(F):
        for a in (0.5, 1.2, 1.9, 2.7):
            p = (C(a) * 0.5, S(a) * 0.5); box(F, (p[0], 1.12, p[1]), (0.05, 0.16, 0.05), 0.02)
    return [(hexc("7a5638"), bark), (hexc("4f9a48"), leaf), (hexc("e6cf98"), rope), (WHITE, paper)]


@model((-0.3, -0.75, -0.3), (0.42, 0.75, 0.3), 0.014, 700)
def chili():
    def red(F):
        F.chain([(0, 0.42, 0, 0.2), (0.02, 0.1, 0, 0.21), (0.08, -0.3, 0, 0.13), (0.24, -0.64, 0, 0.03)], 0.1)
    def green(F):
        F.ell((0, 0.52, 0), (0.17, 0.09, 0.17)); F.chain([(0, 0.55, 0, 0.05), (-0.05, 0.7, 0.02, 0.035)], 0.03)
    return [(hexc("e0302a", 40), red), (hexc("4f9a3a"), green)]


@model((-0.42, -0.75, -0.42), (0.42, 0.75, 0.42), 0.014, 1300)
def corn():
    def core(F):
        lathe(F, [(0.27, -0.55), (0.33, -0.5), (0.34, 0.45), (0.28, 0.52)])
        F.displace(lambda x, y, z: 0.03 * np.abs(np.sin(np.arctan2(z, x) * 7)) * np.abs(np.sin(y * 16)))
    def cob(F):
        lathe(F, [(0.2, -0.6), (0.2, 0.58)])
    return [(hexc("ffcf3a"), core), (hexc("f3e6b4"), cob)]


@model((-0.36, -1.05, -0.36), (0.36, 1.05, 0.36), 0.015, 1200)
def skewer():
    def stick(F): F.cap((0, -1.0, 0), (0, 0.98, 0), 0.035)
    def ball(F):
        for y in (0.6, -0.42): F.ell((0, y, 0), (0.27, 0.25, 0.27))
    def cake(F): box(F, (0, 0.1, 0), (0.29, 0.19, 0.16), 0.08)
    def top(F): F.ell((0, -0.83, 0), (0.17, 0.13, 0.17))
    return [(hexc("d8b070"), stick), (hexc("f6e4c0"), ball), (hexc("e89a4a"), cake), (hexc("ff8a9a"), top)]


@model((-0.42, -0.02, -0.42), (0.42, 1.5, 0.42), 0.014, 1300)
def boba():
    def cup(F): lathe(F, [(0.25, 0), (0.28, 0.05), (0.36, 0.9), (0.36, 0.95)])
    def lid(F): F.ell((0, 0.95, 0), (0.37, 0.16, 0.37)); ring(F, (0, 0.95, 0), 0.37, 0.03)
    def pearl(F):
        for i in range(16):
            a = i * 2.4; r = 0.275 + (i % 3) * 0.004; F.ell((C(a) * r, 0.1 + (i % 4) * 0.085, S(a) * r), (0.055, 0.055, 0.055))
    def straw(F): F.cap((0.02, 0.9, 0), (0.12, 1.42, 0), 0.055)
    def face(F):
        for s in (1, -1): F.ell((s * 0.12, 0.62, 0.32), (0.028, 0.04, 0.02))
        F.chain([(-0.05, 0.55, 0.325, 0.01), (0, 0.53, 0.328, 0.01), (0.05, 0.55, 0.325, 0.01)])
    return [(hexc("d9a878"), cup), (hexc("f7efe2"), lid), (hexc("3a241c"), pearl), (hexc("ff6a8a"), straw), (EYE, face)]


@model((-1.4, -0.02, -0.95), (1.4, 2.75, 1.15), 0.024, 2600)
def stall():
    def wood(F):
        box(F, (0, 0.5, 0.1), (1.12, 0.48, 0.55), 0.04)
        for x in (-1.08, 1.08):
            for z in (-0.6, 0.6): F.cap((x, 0, z), (x, 2.1, z), 0.05)
        box(F, (0, 1.02, 0.1), (1.24, 0.06, 0.68), 0.03)
    def strip(F, L):
        for i in L:
            box(F, (i * 0.29, 2.12, 0.1), (0.143, 0.05, 0.98), 0.03, rot=(0.28, 0, 0)); F.ell((i * 0.29, 1.85, 1.03), (0.143, 0.13, 0.05))
    def red(F):
        strip(F, (-4, -2, 0, 2, 4)); box(F, (0, 0.52, 0.66), (0.9, 0.27, 0.035), 0.03)
    def white(F):
        strip(F, (-3, -1, 1, 3)); F.ell((0, 0.52, 0.69), (0.2, 0.2, 0.03))
    def food(F):
        for i, x in enumerate((-0.85, -0.5, -0.15, 0.2, 0.55, 0.9)): F.ell((x, 1.13, 0.25 + 0.12 * (i % 2)), (0.15, 0.1, 0.14))
    def pan(F): lathe(F, [(0.26, 1.08), (0.32, 1.22)], c=(0.55, 0, -0.2)); F.cap((-0.7, 1.1, -0.2), (-0.7, 1.45, -0.2), 0.17)
    return [(hexc("9a6238"), wood), (hexc("e04a3a"), red), (WHITE, white), (hexc("e8b04a", 30), food), (hexc("5a6472"), pan)]


@model((-0.36, -0.62, -0.36), (0.36, 0.5, 0.36), 0.014, 700)
def lantern():
    def paper(F):
        F.ell((0, 0, 0), (0.33, 0.3, 0.33)); F.displace(lambda x, y, z: 0.012 * np.cos(np.arctan2(z, x) * 12))
    def gold(F):
        lathe(F, [(0.15, 0.25), (0.15, 0.32)]); lathe(F, [(0.15, -0.32), (0.15, -0.25)]); F.cap((0, 0.32, 0), (0, 0.46, 0), 0.02); F.cap((0, -0.32, 0), (0, -0.55, 0), 0.03, 0.05)
    return [(hexc("ff5a3a", 150), paper), (hexc("ffc84a", 60), gold)]


@model((-0.52, -1.4, -0.2), (0.52, 0.55, 0.2), 0.014, 1100)
def lolly():
    def stick(F): F.cap((0, -1.35, 0), (0, -0.4, 0), 0.05)
    def pink(F): F.ell((0, 0, 0), (0.48, 0.48, 0.13))
    def swirl(F):
        pts = [(C(t * 0.42) * (0.03 + t * 0.021), S(t * 0.42) * (0.03 + t * 0.021), 0, 0.042) for t in range(0, 20)]
        for z in (0.105, -0.105): F.chain([(x, y, z * math.sqrt(max(0.05, 1 - (x * x + y * y) / 0.235)), r) for x, y, _, r in pts])
    return [(WHITE, stick), (hexc("ff7ab8"), pink), (hexc("fff3fa"), swirl)]


@model((-0.6, -0.25, -0.6), (0.6, 0.27, 0.6), 0.015, 1500)
def donut():
    def dough(F): ring(F, (0, 0, 0), 0.36, 0.19)
    def icing(F):
        ring(F, (0, 0.035, 0), 0.36, 0.185)
        F.cut(lambda x, y, z: y - 0.03 + 0.03 * np.sin(np.arctan2(z, x) * 7), (-0.6, -0.3, -0.6), (0.6, 0.1, 0.6))
    def cols(c, o):
        def f(F):
            for i in range(o, 27, 3):
                a = i * 2.4; r = 0.36 + 0.09 * S(i * 1.7); y = 0.035 + math.sqrt(0.185 ** 2 - (r - 0.36) ** 2) + 0.004; b = i * 1.1
                F.cap((C(a) * r - C(b) * 0.03, y, S(a) * r - S(b) * 0.03), (C(a) * r + C(b) * 0.03, y, S(a) * r + S(b) * 0.03), 0.014)
        return (hexc(c), f)
    return [(hexc("e0a058"), dough), (hexc("ff8ac6"), icing), cols("fff6a0", 0), cols("7ae0ff", 1), cols("ffffff", 2)]


@model((-0.5, -0.02, -0.35), (0.5, 1.25, 0.42), 0.013, 1300)
def gummy():
    def gel(F):
        F.ell((0, 0.42, 0), (0.33, 0.36, 0.26)); F.ell((0, 0.88, 0.02), (0.28, 0.25, 0.23), 0.05); F.ell((0, 0.83, 0.2), (0.13, 0.09, 0.08), 0.04)
        for s in (1, -1):
            F.ell((s * 0.2, 1.1, 0), (0.1, 0.1, 0.07), 0.03); F.cap((s * 0.26, 0.6, 0.1), (s * 0.34, 0.46, 0.24), 0.1, 0.1, 0.05); F.cap((s * 0.2, 0.18, 0.08), (s * 0.26, 0.1, 0.24), 0.12, 0.12, 0.05)
    def eye(F):
        for s in (1, -1): F.ell((s * 0.1, 0.94, 0.225), (0.026, 0.036, 0.02))
        F.ell((0, 0.88, 0.272), (0.035, 0.025, 0.02))
    return [(hexc("7ae07a", 30), gel), (EYE, eye)]


@model((-0.36, -0.04, -0.2), (0.62, 1.95, 0.2), 0.014, 1000)
def cane():
    P = [(0, 0.0), (0, 0.5), (0, 1.0), (0, 1.4), (0.06, 1.62), (0.22, 1.76), (0.4, 1.7), (0.48, 1.5), (0.48, 1.34)]
    def white(F): F.chain([(x, y, 0, 0.1) for x, y in P], 0.02)
    def red(F):
        for i in range(8):
            y = 0.1 + i * 0.18
            if y < 1.42: F.chain([(C(t) * 0.075, y + t * 0.028, S(t) * 0.075, 0.034) for t in np.linspace(0, 5.2, 9)])
        for x, y in ((0.1, 1.7), (0.33, 1.755), (0.49, 1.5)): ring(F, (x, y, 0), 0.075, 0.034, 0 if y > 1.6 else 1)
    return [(WHITE, white), (hexc("e8405a"), red)]


@model((-0.55, -0.55, -0.42), (0.55, 0.55, 0.42), 0.015, 1100)
def drum():
    def body(F):
        def f(x, y, z): return np.maximum(np.sqrt(x * x + y * y) - (0.47 - z * z * 0.5), np.abs(z) - 0.32) * 0.9
        F.brush(f, (-0.5, -0.5, -0.33), (0.5, 0.5, 0.33))
    def skin(F):
        for s in (1, -1): F.ell((0, 0, s * 0.32), (0.39, 0.39, 0.03))
    def gold(F):
        for s in (1, -1): ring(F, (0, 0, s * 0.31), 0.42, 0.035, 2)
    def bolt(F):
        for s in (1, -1):
            for p, q in zip([(0.08, 0.24), (-0.08, 0.02), (0.08, 0.02)], [(-0.08, 0.02), (0.08, 0.02), (-0.08, -0.24)]): F.cap((*p, s * 0.345), (*q, s * 0.345), 0.03)
    return [(hexc("c8382e"), body), (hexc("f6e8c4"), skin), (hexc("ffc84a", 60), gold), (hexc("3a4ab0"), bolt)]


@model((-1.2, -0.05, -0.8), (1.2, 2.3, 0.8), 0.026, 900)
def crystal():
    def prism(F, x, z, h, r, tx, tz):
        def f(X, Y, Z):
            px, pz = X - x - tx * Y, Z - z - tz * Y
            d = np.maximum.reduce([np.abs(px * C(a) + pz * S(a)) + 0 * Y for a in (0, PI / 3, 2 * PI / 3)])
            return np.maximum(d - r, (Y - h) * 0.55 + d * 0.8) * 0.85
        m = r + abs(tx) * h + abs(tz) * h + 0.1
        F.brush(f, (x - m, -0.03, z - m), (x + m, h + 0.1, z + m))
    def big(F): prism(F, 0, 0, 2.0, 0.3, 0.03, 0); prism(F, 0.5, 0.1, 1.2, 0.21, 0.25, 0.05); prism(F, -0.5, 0.05, 1.4, 0.23, -0.2, 0.08)
    def small(F): prism(F, 0.2, 0.42, 0.8, 0.15, 0.1, 0.25); prism(F, -0.25, 0.4, 0.6, 0.13, -0.15, 0.2); prism(F, -0.85, -0.1, 0.7, 0.14, -0.25, 0)
    return [(hexc("8fd4f4", 45), big), (hexc("c8f0ff", 45), small)]


@model((-0.95, -0.03, -0.5), (0.95, 1.7, 0.5), 0.022, 1500)
def coral():
    def red(F):
        def grow(p, a, l, r, n):
            q = (p[0] + S(a) * l, p[1] + C(a) * l, p[2] + 0.12 * S(a * 3 + n)); F.cap(p, q, r, r * 0.8, 0.05)
            if n:
                for d in (-0.5, 0.42): grow(q, a + d, l * 0.78, r * 0.8, n - 1)
        grow((0, 0, 0), 0.05, 0.5, 0.13, 3)
    def tubes(F):
        for x, z, h in ((-0.65, 0.12, 0.5), (-0.5, 0.25, 0.32), (0.62, 0.15, 0.42), (0.78, 0.0, 0.28)):
            F.cap((x, 0, z), (x * 1.05, h, z), 0.1, 0.13); F.ell((x * 1.05, h + 0.13, z), (0.08, 0.1, 0.08), 0.02, cut=True)
    return [(hexc("ff7a6a"), red), (hexc("c08af0"), tubes)]


@model((-0.46, -0.12, -0.46), (0.46, 0.75, 0.46), 0.0105, 1500)
def hat():
    """Wizard hat that sits over a cap or helmet: the opening is at y = 0, sized for a 0.31 m head."""
    def felt(F):
        lathe(F, [(0.33, -0.02), (0.335, 0.05), (0.3, 0.16), (0.24, 0.27)], 0.0)
        F.chain([(0, 0.2, 0, 0.235), (0, 0.36, -0.02, 0.165), (0.03, 0.5, -0.07, 0.1), (0.1, 0.6, -0.15, 0.055), (0.2, 0.61, -0.22, 0.025)], 0.04)
        F.ell((0, -0.02, 0), (0.46, 0.035, 0.46), 0.03)
        F.ell((0, -0.1, 0), (0.29, 0.26, 0.29), 0.01, cut=True)
    def band(F): ring(F, (0, 0.055, 0), 0.325, 0.03, sq=1.4)
    def star(F):
        for x, y, z, s in ((0, 0.3, 0.205, 1), (-0.16, 0.19, 0.225, 0.6), (0.2, 0.24, 0.14, 0.6)):
            for i in range(5):
                a = i * 2 * PI / 5; F.cap((x, y, z), (x + S(a) * 0.055 * s, y + C(a) * 0.055 * s, z - 0.01), 0.02 * s, 0.006)
    return [(hexc("5a3ac0"), felt), (hexc("ffc84a"), band), (hexc("ffe27a", 110), star)]


@model((-0.42, -0.1, -0.3), (0.42, 0.16, 0.3), 0.0095, 900)
def book():
    def cover(F):
        for s in (1, -1): box(F, (s * 0.19, -0.02, 0), (0.19, 0.02, 0.26), 0.012, rot=(0, 0, s * 0.16))
        F.cap((0, -0.05, -0.25), (0, -0.05, 0.25), 0.025)
    def page(F):
        for s in (1, -1): box(F, (s * 0.17, 0.035, 0), (0.165, 0.035, 0.235), 0.02, rot=(0, 0, s * 0.12))
    def rune(F):
        for s in (1, -1):
            ring(F, (s * 0.17, 0.072 + 0.0, 0.05), 0.075, 0.009)
            for z in (-0.11, -0.16): F.cap((s * 0.09, 0.066, z), (s * 0.26, 0.082, z), 0.008)
    return [(hexc("6a2a8a"), cover), (hexc("f6ecd0"), page), (hexc("7a4af0", 120), rune)]


@model((-0.55, -0.05, -0.55), (0.55, 1.75, 0.55), 0.016, 1300)
def rocket():
    def white(F): lathe(F, [(0.2, 0.18), (0.33, 0.45), (0.35, 0.8), (0.27, 1.15), (0.2, 1.3)])
    def red(F):
        lathe(F, [(0.25, 1.2), (0.16, 1.45), (0.02, 1.68)])
        for i in range(3):
            a = i * 2 * PI / 3 + PI / 2; F.chain([(C(a) * 0.28, 0.55, S(a) * 0.28, 0.06), (C(a) * 0.46, 0.2, S(a) * 0.46, 0.05), (C(a) * 0.47, 0.02, S(a) * 0.47, 0.035)], 0.05)
        ring(F, (0, 0.86, 0.34), 0.13, 0.028, 2)
    def glass(F): F.ell((0, 0.86, 0.33), (0.12, 0.12, 0.04))
    def fire(F): F.chain([(0, 0.14, 0, 0.13), (0, 0.0, 0, 0.05)])
    return [(WHITE, white), (hexc("e8483a"), red), (hexc("6ad0ff", 60), glass), (hexc("ffb23e", 200), fire)]


def build(name):
    fn, lo, hi, voxel, tris = MODELS[name]
    V, N, A, T, src = [], [], [], [], []
    fields = []
    for color, sculpt in fn():
        F = Field(lo, hi, voxel); sculpt(F); pts, quads = F.polygons()
        assert len(pts), (name, color)
        me = bpy.data.meshes.new("r"); me.from_pydata(bl(pts).tolist(), [], quads[:, ::-1].tolist()); me.update()
        k = len(me.polygons) // 2; g = np.mean([np.dot(F.normal(gm(np.array([me.polygons[i].center])))[0], gm(np.array([me.polygons[i].normal]))[0]) for i in range(0, len(me.polygons), max(1, len(me.polygons) // 40))])
        if g < 0: me.flip_normals()
        fields.append((color, F, me))
    total = sum(sum(p.area for p in me.polygons) for _, _, me in fields)
    pts, polys = [], []
    for _, _, me in fields:
        o = len(pts); pts += [v.co.copy() for v in me.vertices]; polys += [tuple(i + o for i in p.vertices) for p in me.polygons]
    bvh = BVHTree.FromPolygons(pts, polys)
    out = [[], [], [], []]; base = 0
    size = max(np.array(hi) - np.array(lo))
    for color, F, me in fields:
        area = sum(p.area for p in me.polygons) / total
        _, p, t = decimate(name, me, max(60, int(tris * (0.35 * area + 0.65 * area ** 0.62 / sum((sum(q.area for q in m.polygons) / total) ** 0.62 for _, _, m in fields)))))
        n = F.normal(p); ao = occlusion(bvh, p, n, size * 0.09)
        c = np.tile(np.array(color, float), (len(p), 1)); c[:, :3] *= (0.42 + 0.58 * ao if color[3] < 80 else 0.8 + 0.2 * ao)[:, None]
        out[0].append(p); out[1].append(n); out[2].append(c); out[3].append(np.asarray(t) + base); base += len(p)
    p, n, c, t = (np.concatenate(v) for v in out)
    lo, hi = p.min(0), p.max(0); q = np.clip(np.rint((p - lo) / (hi - lo) * 65535), 0, 65535)
    print(f"{name:10} {len(p):5} v {len(t):5} t")
    return {"box": [round(float(v), 6) for v in (*lo, *hi)], "p": b64(q, "<u2"), "n": b64(np.rint(n * 127), "i1"), "c": b64(np.clip(np.rint(c), 0, 255), "u1"), "i": b64(t, "<u2"), "m": {}}


def realm(names=None):
    data = json.loads(REALM.read_text("utf8")) if REALM.exists() and names else {}
    for n in names or MODELS: data[n] = build(n)
    REALM.write_text(json.dumps(data, separators=(",", ":")), "utf8"); print("bytes", REALM.stat().st_size)
    for m in list(bpy.data.meshes):
        if not m.users: bpy.data.meshes.remove(m)


if __name__ == "__main__":
    realm()
