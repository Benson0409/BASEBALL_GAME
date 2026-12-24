"""Render the eight baseball VFX atlases with Blender 5.3.

    blender -b --factory-startup --python-exit-code 1 -P art/blender/flipbooks.py
    blender -b --factory-startup -P art/blender/flipbooks.py -- --preview rough

Each effect is a procedural animation in Blender world space. Its sampled
poses are staged side by side under one orthographic camera to amortize
EEVEE setup. NumPy packs, pads and fades the resulting projected poses.
"""

import argparse
import math
from pathlib import Path
import random
import re
import struct
import sys
import time
import zlib

import bpy
import numpy as np
from mathutils import Euler, Vector


ROOT = Path(__file__).resolve().parents[2]
SCRATCH = ROOT / "scratch" / "bl" / "b"
ASSETS = ROOT / "src" / "assets"
TAU = math.tau
TILE = 256
BORDER = 6
PAPER = 43


def sat(value):
    return max(0.0, min(1.0, value))


def mix(a, b, amount):
    return a + (b - a) * amount


def smooth(a, b, value):
    value = sat((value - a) / (b - a))
    return value * value * (3 - 2 * value)


def burst(value, speed=4):
    return (1 - math.exp(-speed * sat(value))) / (1 - math.exp(-speed))


def polar(angle, radius):
    return math.cos(angle) * radius, math.sin(angle) * radius


def turned(x, y, angle):
    c, s = math.cos(angle), math.sin(angle)
    return c * x - s * y, s * x + c * y


def display_gray(value):
    value /= 255
    return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4


def ink(levels):
    levels = (levels,) if isinstance(levels, int) else levels
    material = bpy.data.materials.new("Ink " + "/".join(map(str, levels)))
    nodes, links = material.node_tree.nodes, material.node_tree.links
    nodes.clear()
    emission = nodes.new("ShaderNodeEmission")
    output = nodes.new("ShaderNodeOutputMaterial")
    links.new(emission.outputs[0], output.inputs["Surface"])
    if len(levels) == 1:
        gray = display_gray(levels[0])
        emission.inputs[0].default_value = (gray, gray, gray, 1)
        return material

    normal = nodes.new("ShaderNodeNewGeometry")
    direction = nodes.new("ShaderNodeVectorMath")
    direction.operation = "DOT_PRODUCT"
    direction.inputs[1].default_value = (-0.57, 0.65, 0.5)
    links.new(normal.outputs["Normal"], direction.inputs[0])
    ramp = nodes.new("ShaderNodeValToRGB")
    softness = levels[3] if len(levels) == 4 else 0
    dark, middle, light = levels[:3]
    if softness:
        # Still three flat tones, but with blended terminators instead of cuts.
        blend = 0.15 * softness
        ramp.color_ramp.interpolation = "EASE"
        stops = ((0.28 - blend, dark), (0.28 + blend, middle),
                 (0.70 - blend, middle), (0.70 + blend, light))
    else:
        ramp.color_ramp.interpolation = "CONSTANT"
        stops = ((0.0, dark), (0.28, middle), (0.68, light))
    elements = ramp.color_ramp.elements
    elements[0].position, elements[1].position = stops[0][0], stops[1][0]
    for position, _ in stops[2:]:
        elements.new(position)
    for entry, (_, level) in zip(elements, stops):
        gray = display_gray(level)
        entry.color = (gray, gray, gray, 1)
    links.new(direction.outputs["Value"], ramp.inputs[0])
    links.new(ramp.outputs[0], emission.inputs[0])
    return material


class Pose:
    """Build one pose as batched, material-assigned 3D mesh geometry."""

    def __init__(self):
        self.vertices = []
        self.faces = []
        self.slots = []
        self.round_faces = []

    def add(self, vertices, faces, tone, rounded=False):
        offset = len(self.vertices)
        self.vertices.extend(vertices)
        for face in faces:
            self.faces.append(tuple(offset + i for i in face))
            self.slots.append(tone)
            self.round_faces.append(rounded)

    def plate(self, points, tone, z, depth=0.016):
        if len(points) < 3:
            return
        area = sum(a[0] * b[1] - b[0] * a[1]
                   for a, b in zip(points, points[1:] + points[:1]))
        if area < 0:
            points = points[::-1]
        count = len(points)
        vertices = [(x, y, z - dz) for dz in (0, depth) for x, y in points]
        faces = [tuple(range(count)), tuple(range(2 * count - 1, count - 1, -1))]
        for i in range(count):
            j = (i + 1) % count
            faces.append((j, i, i + count, j + count))
        self.add(vertices, faces, tone)

    def ribbon(self, points, widths, tone, z, skew=0.5):
        """A continuous solid strip with controllable taper and offset."""
        if len(points) < 2 or max(widths) <= 0:
            return
        left, right = [], []
        for i, ((x, y), width) in enumerate(zip(points, widths)):
            a = points[max(0, i - 1)]
            b = points[min(len(points) - 1, i + 1)]
            dx, dy = b[0] - a[0], b[1] - a[1]
            length = max(math.hypot(dx, dy), 0.00001)
            nx, ny = -dy / length, dx / length
            width = max(width, 0.0005)
            left.append((x + nx * width * skew, y + ny * width * skew))
            right.append((x - nx * width * (1 - skew), y - ny * width * (1 - skew)))
        self.plate(right + left[::-1], tone, z)

    def fleck(self, x, y, angle, length, width, tone, z, sweep=0):
        if min(length, width) <= 0:
            return
        points = [(-0.54, -0.04), (-0.13, -0.50), (0.12, -0.25),
                  (0.64, sweep), (0.02, 0.51)]
        points = [turned(a * length, b * width, angle) for a, b in points]
        self.plate([(x + a, y + b) for a, b in points], tone, z)

    def puff(self, x, y, z, radii, tone, key, roll=0, scallop=1, rings=12, sides=28):
        """A lobe-displaced sphere, with the displacement fixed on its surface."""
        rx, ry, rz = radii
        vertices = [(x, y, z + rz)]
        for i in range(1, rings):
            latitude = math.pi * i / rings
            for j in range(sides):
                theta = TAU * j / sides
                sin_lat = math.sin(latitude)
                displacement = 1 + sin_lat * scallop * (
                    0.105 * math.cos(3 * theta + key + 1.2 * math.cos(latitude))
                    + 0.048 * math.sin(5 * theta + 2 * key)
                    + 0.022 * math.cos(8 * theta - key + 2 * latitude)
                )
                px, py = turned(rx * sin_lat * math.cos(theta) * displacement,
                                ry * sin_lat * math.sin(theta) * displacement, roll)
                vertices.append((x + px, y + py, z + rz * math.cos(latitude) * displacement))
        vertices.append((x, y, z - rz))
        faces = []
        for j in range(sides):
            k = (j + 1) % sides
            faces.append((0, 1 + j, 1 + k))
            for i in range(rings - 2):
                a = 1 + i * sides
                faces.append((a + j, a + j + sides, a + k + sides, a + k))
            bottom = len(vertices) - sides - 1
            faces.append((bottom + k, bottom + j, len(vertices) - 1))
        self.add(vertices, faces, tone, rounded=True)

    def curl(self, x, y, z, radius, angle, tone, hand=1, stretch=1):
        points, widths = [], []
        for i in range(21):
            u = i / 20
            theta = angle + hand * u * 3.65
            px, py = polar(theta, radius * (1 - 0.76 * u))
            points.append((x + px, y + py * stretch))
            widths.append(radius * 0.23 * math.sin(math.pi * u) ** 0.75)
        self.ribbon(points, widths, tone, z)

    def rock(self, x, y, z, size, orientation, key, light):
        rng = random.Random(key)
        spin = Euler(orientation).to_matrix()
        hull = []
        top = []
        for i in range(6):
            angle = TAU * i / 6 + rng.uniform(-0.17, 0.17)
            a, b = polar(angle, rng.uniform(0.68, 1.13))
            hull.append((a, b * 0.67, rng.uniform(-0.42, -0.23)))
            top.append((a * 0.70 - 0.13, b * 0.47 + 0.09, rng.uniform(0.25, 0.56)))
        vertices = [tuple(spin @ Vector(v) * size + Vector((x, y, z))) for v in hull + top]
        faces = [tuple(range(6, 12)), tuple(range(5, -1, -1))]
        faces.extend((i, (i + 1) % 6, (i + 1) % 6 + 6, i + 6) for i in range(6))
        self.add(vertices, faces, light)

    def build(self, name, x, y, scale, materials):
        if not self.faces:
            return
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.update()
        for tone in dict.fromkeys(self.slots):
            if tone not in materials:
                materials[tone] = ink(tone)
            mesh.materials.append(materials[tone])
        slot_lookup = {material.name: i for i, material in enumerate(mesh.materials)}
        mesh.polygons.foreach_set("material_index",
                                  [slot_lookup[materials[tone].name] for tone in self.slots])
        mesh.polygons.foreach_set("use_smooth", self.round_faces)
        obj = bpy.data.objects.new(name, mesh)
        obj.location = (x, y, 0)
        obj.scale = (scale, scale, scale)
        bpy.context.scene.collection.objects.link(obj)


def flare(pose, x, y, radius, tips, roll, tone, z):
    hull = []
    for i, tip in enumerate(tips):
        angle = roll + i * TAU / len(tips)
        for a, r in ((angle, tip), (angle + math.pi / len(tips), 0.22)):
            px, py = polar(a, radius * r)
            hull.append((x + px, y + py))
    pose.plate(hull, tone, z)


def boom(pose, frame):
    t = frame / 15
    if frame < 2:
        radius = (0.50, 0.78)[frame]
        tips = (1.00, 0.44, 0.70, 0.53, 0.94, 0.39, 0.72, 0.34)
        flare(pose, -0.035, -0.04, radius * 1.12, tips, 0.31, 146, 0.34)
        flare(pose, -0.035, -0.04, radius * 0.95, tips, 0.31, 254, 0.39)
        for i in range(9):
            a = i * 2.399 + 0.38
            spread = radius * (0.65 + 0.31 * (i % 3) / 2)
            x, y = polar(a, spread)
            pose.fleck(x, y, a, 0.08 + radius * 0.12, 0.014 + 0.01 * (i % 2),
                       233 if i % 2 else 176, 0.31)
        return 1

    u = (frame - 2) / 13
    expansion = burst(u, 3.5)
    fire = 1 - smooth(0.13, 0.60, u)
    rx = mix(0.24, 0.66, expansion)
    ry = mix(0.20, 0.53, expansion)
    center_y = -0.14 + 0.28 * expansion
    cooling = smooth(0.20, 0.62, u)
    softness = round(cooling * 4) / 4
    rng = random.Random(43)
    for i in range(10):
        a = i * TAU / 10 + rng.uniform(-0.19, 0.19) + 0.14 * u
        weight = rng.uniform(0.78, 1.21)
        expiry = rng.uniform(0.69, 1.23) + (0.08 if i in (1, 4) else 0)
        key = rng.uniform(0, TAU)
        if u > expiry:
            continue
        shrink = 1 - 0.91 * smooth(expiry - 0.38, expiry, u)
        size = (0.24 + 0.077 * math.sin(math.pi * (expansion ** 0.6))) * weight * shrink
        x = rx * math.cos(a) * (1 + 0.13 * math.sin(3 * a))
        y = center_y + ry * math.sin(a) * (1 + 0.16 * math.cos(2 * a))
        z = 0.11 + 0.09 * math.sin(a + 0.8)
        hot = tuple(round(mix(cold, bright, fire)) for cold, bright in
                    ((88, 112), (141, 199), (188, 251)))
        hot += (softness,)
        pose.puff(x, y, z, (size, size * 0.92, size * mix(0.74, 0.90, cooling)), hot, key,
                  a - u * 0.7, 1 - 0.85 * cooling, 16, 36)
        if i % 3 != 0:
            # Knuckles of flame extend past the big lobes, then shear off.
            ox, oy = polar(a + 0.51 * (-1) ** i, size * mix(0.74, 1.43, expansion))
            sub = size * (0.49 + 0.14 * (i % 2)) * (1 - 0.32 * u)
            pose.puff(x + ox, y + oy, z - 0.035,
                      (sub, sub * mix(0.75, 0.96, cooling), sub * mix(0.64, 0.90, cooling)),
                      hot, key + 0.7, a + 0.64, 0.73 * (1 - 0.85 * cooling), 14, 32)
        if i % 3 != 1 and size > 0.055 and u < 0.48:
            pose.curl(x - 0.04 * size, y + 0.06 * size, z + 0.72 * size,
                      size * (0.62 if i % 2 else 0.73), a + 1.3 - 1.5 * u,
                      round(mix(109, 150, fire)), (-1) ** i, 0.81)
        if i in (1, 4, 7) and 0.15 < u < 0.72:
            # The hot edge coils back into the void as the fire cap opens.
            curl_r = size * math.sin(math.pi * (u - 0.15) / 0.57)
            ox, oy = polar(a + math.pi, 0.67 * size)
            pose.curl(x + ox, y + oy, 0.44, curl_r * 0.86, a + 0.8 - 1.9 * u,
                      round(mix(156, 242, fire)), -1, 0.82)
    if u < 0.18:
        scale = 1 - smooth(0.00, 0.18, u)
        flare(pose, 0.00, center_y, 0.48 * scale,
              (0.80, 0.42, 1, 0.57, 0.77, 0.52), -0.24, 252, 0.56)
    for i in range(13):
        a = 0.27 + i * 2.399
        power = max(0, 1 - u / (0.38 + (i % 5) * 0.14))
        x, y = polar(a, mix(0.35, 0.84, expansion) * (0.86 + 0.05 * (i % 4)))
        pose.fleck(x, y + center_y * 0.51, a + 0.18, 0.23 * power, 0.061 * power,
                   237 if i % 3 else 155, 0.43)
    return 1 - 0.86 * smooth(0.66, 1, t)


def smoke(pose, frame):
    t = frame / 15
    rise = burst(t, 1.8)
    roll = -0.34 + rise * 0.92
    center_x = -0.08 + 0.16 * rise
    center_y = -0.26 + 0.46 * rise
    size = 0.34 + 0.34 * burst(t, 3.4)
    spread = 1 + 0.52 * smooth(0.42, 0.95, t)

    def ball(x, y, z, radius, lift=0):
        tone = (108 + lift, 146 + lift, 192 + lift, 0.65)
        pose.puff(x, y, z, (radius, radius * 0.97, radius * 0.92), tone, 0,
                  scallop=0, rings=20, sides=44)

    # (x, y, radius, layer, gone-by): a round cap of bumps around one heart.
    # Layers sit far enough apart that every bump keeps a clean round outline.
    lobes = [(0.02, 0.06, 0.70, 1, 1.00), (-0.62, -0.10, 0.54, 2, 0.86),
             (0.62, -0.06, 0.56, 2, 0.91), (-0.36, 0.44, 0.56, 0, 1.08),
             (0.30, 0.52, 0.60, 0, 0.94), (-0.20, -0.42, 0.50, 3, 0.77),
             (0.30, -0.38, 0.45, 2.5, 1.05),
             (-0.88, 0.30, 0.32, 0.5, 0.72), (0.86, 0.36, 0.30, 0.5, 0.80)]
    for i, (a, b, weight, layer, expiry) in enumerate(lobes):
        x, y = turned(a * size, b * size, roll)
        shrink = 1 - smooth(expiry - 0.40, expiry, t)
        radius = weight * size * shrink * (1 + 0.06 * math.sin(7 * t + 2.1 * i))
        radius *= 1 - 0.34 * smooth(0.58, 0.95, t)
        if radius > 0.026:
            ball(center_x + x * spread, center_y + y * spread, layer * 0.62, radius,
                 round(20 * (b - a)))
        # Every lobe leaves a small round puff behind as it dissolves.
        life = (t - (expiry - 0.22)) / 0.42
        if 0 < life < 1:
            angle = math.atan2(b, a) + roll + (0.34 if i % 2 else -0.34)
            dx, dy = polar(angle, size * (0.82 + 0.34 * burst(life, 2)))
            small = size * (0.20 + 0.035 * (i % 3)) * math.sin(math.pi * life ** 0.62)
            if small > 0.028:
                ball(center_x + dx, center_y + dy + 0.07 * life, 2.2 + 0.05 * i, small)
    # A short trail of puffs shows where the cloud came from.
    for i, birth in enumerate((0.05, 0.22, 0.40)):
        life = (t - birth) / 0.44
        if 0 < life < 1:
            side = (-1) ** i
            radius = (0.14 - 0.016 * i) * math.sin(math.pi * life ** 0.66)
            x = -0.08 + 0.16 * burst(birth, 1.8) + side * (0.09 + 0.20 * life)
            y = -0.26 + 0.46 * burst(birth, 1.8) - 0.36 + 0.08 * life
            if radius > 0.028:
                ball(x, y, -0.3, radius, -5)
    return 1 - 0.88 * smooth(0.62, 1, t)


def wavering(angle, phase):
    return (0.48 * math.sin(11 * angle + phase)
            + 0.27 * math.sin(19 * angle - phase)
            + 0.25 * math.sin(31 * angle + 0.8))


def shock(pose, frame):
    t = frame / 15
    travel = burst(t, 3.8)
    radius = mix(0.17, 0.80, travel)
    width = mix(0.156, 0.018, travel) * (1 - 0.14 * t)
    # The widening gaps are fixed in angle so the wave reads as one outward push.
    divisions = ((-0.36, 0.68), (0.68, 1.83), (1.83, 2.72),
                 (2.72, 4.30), (4.30, 4.99), (4.99, TAU - 0.36))
    for i, (start, stop) in enumerate(divisions):
        gap = (0.06 + 0.028 * (i % 3)) * t + 0.13 * t * t * (i % 3)
        points, widths = [], []
        for j in range(35):
            u = j / 34
            a = mix(start + gap, stop - gap, u)
            jag = wavering(a, 0.49 + 2.3 * t)
            crest = (math.sin(math.pi * u) ** 2) * (0.016 if i % 2 else -0.013)
            r = radius + crest + jag * (0.026 + 0.028 * travel)
            points.append(polar(a, r))
            end = math.sin(math.pi * u) ** (0.16 + 0.63 * t)
            widths.append(width * (0.79 + 0.39 * jag) * (1 - 0.80 * t + end * 0.80 * t))
        pose.ribbon(points, widths, 106, 0.17, 0.65)
        if i != 4 or t < 0.50:
            pose.ribbon(points, [w * 0.57 for w in widths],
                        247 if i in (0, 1, 3, 5) else 188, 0.24, 0.78)
        if i in (0, 2, 3, 5) and t < 0.88:
            wind = []
            for j in range(17):
                u = j / 16
                a = mix(start + 0.13, stop - 0.19, u)
                r = radius - mix(0.079, 0.025, u) - 0.018 * math.sin(a * 17)
                wind.append(polar(a, r))
            fade = 1 - smooth(0.47, 0.88, t)
            pose.ribbon(wind, [0.032 * fade * math.sin(math.pi * j / 16)
                               for j in range(17)], 163, 0.15)
    for i in range(17):
        a = i * 2.399 + 0.37
        lifespan = 0.49 + 0.1 * (i % 6)
        if t >= lifespan:
            continue
        r = radius + (0.06 + 0.016 * (i % 4)) * (1 - 0.72 * travel)
        x, y = polar(a, r)
        size = (1 - t / lifespan) * (0.8 + 0.2 * (i % 3))
        pose.fleck(x, y, a + 0.69 * math.sin(i * 8), 0.126 * size,
                   0.044 * size, 224 if i % 3 else 145, 0.21, 0.3)
    return 1 - 0.86 * smooth(0.48, 1, t)


def bolt_branch(pose, a, length, width, key, z):
    rng = random.Random(key)
    points = [(0.008, -0.017)]
    turn = rng.choice((-1, 1))
    for i, advance in enumerate((0.19, 0.34, 0.53, 0.62, 0.82, 1)):
        lateral = (turn * (0.065 + rng.random() * 0.10)) * (-1) ** i
        if i in (4, 5):
            lateral *= 0.60
        x, y = turned(length * advance, length * lateral, a)
        points.append((x, y))
    widths = [width * v for v in (0.87, 1.12, 0.77, 1.06, 0.53, 0.34, 0)]
    pose.ribbon(points, widths, 150, z)
    pose.ribbon(points, [w * 0.60 for w in widths], 254, z + 0.04, 0.62)
    if length > 0.29:
        for k in (2, 4):
            x, y = points[k]
            side = (-1) ** k * turn * (1 if k == 2 else -1)
            dx, dy = polar(a + side * rng.uniform(0.60, 1.08), 0.23 * length)
            fork = [(x, y), (x + dx * 0.53 - dy * 0.25, y + dy * 0.53 + dx * 0.25),
                    (x + dx, y + dy)]
            pose.ribbon(fork, [width * 0.63, width * 0.35, 0], 201, z + 0.013)


def bolt(pose, frame):
    t = frame / 15
    key = (frame + 1) // 2
    rng = random.Random(160 + key)
    count = max(0, round(7 - 7 * smooth(0.32, 0.82, t)))
    radius = (0.51 if frame == 0 else 0.82) * (1 - 0.65 * smooth(0.28, 0.83, t))
    angle = rng.uniform(0, 0.8)
    for i in range(count):
        a = angle + i * TAU / count + rng.uniform(-0.26, 0.26)
        length = radius * rng.uniform(0.65, 1.09)
        width = rng.uniform(0.045, 0.077) * (1 - 0.70 * t)
        bolt_branch(pose, a, length, width, key * 81 + i * 9, 0.15)
    if frame < 5:
        flare(pose, 0, 0, 0.16 * (1 - 0.15 * frame),
              (1, 0.88, 0.61, 0.83, 0.7), angle, 254, 0.29)
    for i in range(12):
        a = 2.399 * i + 0.12 * math.sin(key * 3 + i)
        end = 0.48 + (i % 6) * 0.12
        if t < end:
            x, y = polar(a, 0.19 + 0.62 * burst(t, 2.9) + 0.044 * (i % 3))
            size = (1 - t / end) ** 0.7
            pose.fleck(x, y, a - 0.28, (0.09 + (i % 3) * 0.039) * size,
                       (0.021 + (i % 2) * 0.011) * size, 236 if i % 3 else 148, 0.27)
    return 1 - 0.83 * smooth(0.58, 1, t)


def flame(pose, base, height, width, phase, side, reach, inward, tones, z):
    points, widths = [], []
    for i in range(29):
        u = i / 28
        wave = math.sin(phase - u * 5.5) * 0.13 + math.sin(2 * phase - u * 8.7) * 0.046
        x = base[0] + side * (reach * math.sin(math.pi * u * 0.94) - inward * u**1.45)
        x += wave * (0.23 + 0.77 * u)
        y = base[1] + height * u + math.sin(phase - u * 3) * 0.076 * u
        points.append((x, y))
        shape = math.sin(math.pi * u ** 0.64) ** 0.64 * (1 - 0.61 * u)
        widths.append(width * shape * (1 + 0.18 * math.sin(phase - u * 7)))
    bias = 0.73 if side > 0 else 0.27
    pose.ribbon(points, widths, tones[0], z, bias)
    if len(tones) > 1:
        points = [(x + side * 0.047, y) for x, y in points[2:24]]
        highlight = []
        for i, w in enumerate(widths[2:24]):
            u = i / 21
            highlight.append(w * 0.57 * math.sin(math.pi * u) ** 0.64)
        pose.ribbon(points, highlight, tones[1], z + 0.012, 1 - bias)


def aura(pose, frame):
    phase = TAU * (frame % 16) / 16
    for side in (-1, 1):
        p = phase + (0.66 if side == 1 else 2.09)
        flame(pose, (side * 0.49, -0.75), 1.57 if side < 0 else 1.43,
              0.36, p, side, 0.12, 0.25 if side < 0 else 0.11, (137, 224), 0.25)
        flame(pose, (side * 0.61, -0.70), 1.14 if side < 0 else 1.26,
              0.26, p - 1.49, side, 0.13, 0.13, (91, 173), 0.18)
        flame(pose, (side * 0.30, -0.76), 1.31 if side > 0 else 1.15,
              0.14, p + 1.67, side, 0.077, 0.16, (84, 153), 0.12)
        flame(pose, (side * 0.55, -0.54), 0.96,
              0.092, p + 0.53, side, 0.09, 0.16, (249,), 0.29)
        for i in range(5):
            life = (phase / TAU + i * 0.239 + side * 0.068) % 1
            envelope = math.sin(math.pi * life) ** 1.5
            x = side * (0.43 + (i % 3) * 0.095 + 0.084 * life)
            x += 0.068 * math.sin(p + 6.9 * life + i)
            y = -0.70 + 1.53 * life
            pose.fleck(x, y, 1.62 + side * 0.27, 0.19 * envelope,
                       0.044 * envelope, 201 if i % 2 else 248, 0.34, 0.17)
    for side in (-1, 1):
        points = []
        for i in range(23):
            u = i / 22
            x = side * mix(0.73, 0.07, u)
            y = -0.77 + 0.16 * u * u + 0.035 * math.sin(phase - 4.4 * u + side)
            points.append((x, y))
        widths = [0.11 * math.sin(math.pi * i / 22) ** 0.74 for i in range(23)]
        pose.ribbon(points, widths, 92, 0.08)
    return 0.93


def vortex(pose, frame):
    phase = TAU * (frame % 16) / 16
    arms = 3
    for i in range(arms):
        base = i * TAU / arms - phase
        points, widths = [], []
        for j in range(42):
            u = j / 41
            a = base + 2.93 * u
            rate = u**1.02
            r = (mix(0.24, 0.84, rate) + 0.024 * math.sin(TAU * u + 3 * phase)
                 + 0.020 * math.sin(2 * a + 0.4))
            x, y = polar(a, r)
            points.append(turned(x, y * 0.78, -0.25))
            widths.append(0.154 * math.sin(math.pi * u) ** 0.73
                          * (0.87 + 0.13 * math.sin(a * 5 - u * 5)) * (1 - 0.28 * u))
        pose.ribbon(points, widths, 111, 0.12, 0.71)
        pose.ribbon(points[3:-3], [w * 0.69 * math.sin(math.pi * j / 35) ** 0.32
                                   for j, w in enumerate(widths[3:-3])], 228, 0.19, 0.84)
        points = []
        for j in range(25):
            u = j / 24
            a = base + 0.99 + 1.20 * u
            r = mix(0.49, 0.81, u) + 0.022 * math.sin(3 * phase + u * 5)
            x, y = polar(a, r)
            points.append(turned(x, y * 0.78, -0.25))
        pose.ribbon(points, [0.035 * math.sin(math.pi * j / 24) ** 0.68 for j in range(25)],
                    166, 0.10)
    for i in range(9):
        a = i * TAU / 9 + 0.22 - phase
        r = 0.77 + 0.038 * math.sin(phase * 3 + i * 2.3)
        x, y = polar(a, r)
        x, y = turned(x, y * 0.78, -0.25)
        length = 0.085 + 0.058 * (0.5 + 0.5 * math.sin(phase * 3 + i))
        pose.fleck(x, y, a + 1.08, length, 0.018, 236 if i % 3 else 156, 0.22, 0.23)
    return 0.96


def slash(pose, frame):
    t = frame / 15
    release = burst(t, 4.2)
    thickness = (0.23 if frame == 0 else 0.26) * (1 - 0.92 * release)
    arc = mix(1.87 if frame == 0 else 3.14, 2.26, smooth(0.16, 1, t))
    yaw = mix(0.48, 0.67, release)
    for layer, (offset, factor, tone) in enumerate(((0, 1, 130), (0.017, 0.78, 251),
                                                     (0.103, 0.19, 186))):
        points, widths = [], []
        for j in range(43):
            u = j / 42
            v = mix(0.08, 0.93, u) if layer == 2 else u
            a = 3.10 + 0.55 * release + arc * v
            r = mix(0.62 if frame == 0 else 0.73, 0.84, release) + offset
            x, y = turned(r * math.cos(a), r * math.sin(a) * 0.58, yaw)
            points.append((x + 0.035, y + 0.11 + 0.13 * release))
            shape = math.sin(math.pi * u) ** 0.68 * (0.61 + 0.52 * u)
            fray = 1 - 0.28 * smooth(0.30, 0.78, t) * math.sin(u * 21 - t * 5) ** 2
            widths.append(thickness * shape * factor * fray)
        pose.ribbon(points, widths, tone, 0.18 + 0.04 * layer, 0.73 - layer * 0.10)
    if frame <= 2:
        flare(pose, 0.26, -0.18, (0.36, 0.27, 0.15)[frame],
              (1, 0.40, 0.77, 0.50, 0.88, 0.39), yaw, 254, 0.37)
    for i in range(16):
        a = i * 2.399 + 0.39
        life = 0.25 + (i % 5) * 0.105
        if t >= life:
            continue
        radius = mix(0.42 + (i % 4) * 0.077, 0.78, release)
        x, y = polar(a, radius)
        strength = (1 - t / life) ** 1.35
        pose.fleck(x + 0.025, y * 0.86 + 0.065, a + 0.04, (0.38 - 0.04 * (i % 5)) * strength,
                   (0.025 + 0.007 * (i % 4)) * strength, 240 if i % 3 else 150, 0.31)
    return 1 - 0.94 * smooth(0.25, 1, t)


def draw_crack(pose, path, extent, width, z, lip=True):
    segments = len(path) - 1
    progress = sat(extent) * segments
    whole = int(progress)
    points = path[:whole + 1]
    if whole < segments and progress > whole:
        a, b = path[whole], path[whole + 1]
        points.append(tuple(mix(x, y, progress - whole) for x, y in zip(a, b)))
    if len(points) < 2:
        return
    widths = [width * (1 - i / max(progress, 0.01)) * (1 if i % 2 == 0 else 0.66)
              for i in range(len(points) - 1)] + [0]
    if lip:
        pose.ribbon(points, [w * 1.55 for w in widths], 162, z - 0.013, 0.88)
    pose.ribbon(points, widths, 55, z, 0.64)


def ground(pose, frame):
    t = frame / 15
    extension = burst((t + 0.12) * 2.05, 3.0)
    edge = 1 - 0.78 * smooth(0.10, 0.67, t)
    if t < 0.93:
        flare(pose, 0.02, -0.02, 0.16 * edge, (1, 0.59, 0.84, 0.42, 0.73, 0.59),
              0.23, 59, 0.08)
    rng = random.Random(128)
    for i, direction in enumerate((0.05, 0.46, 1.32, 2.14, 3.04, 3.77, 4.76, 5.24)):
        a = direction + rng.uniform(-0.14, 0.17)
        length = rng.uniform(0.43, 0.64) + 0.20 * (i % 3 == 0)
        path = [(0.02, -0.02)]
        for j, step in enumerate((0.14, 0.28, 0.43, 0.60, 0.73, 0.88, 1)):
            bend = 1 if j in (0, 1, 4) else -1
            lateral = rng.uniform(0.019, 0.087) * bend * (-1) ** i
            x, y = turned(length * step, lateral * (0.6 + 0.4 * step), a)
            path.append((x + 0.02, y - 0.02))
        draw_crack(pose, path, extension, (0.034 + (i % 3 == 0) * 0.032), 0.09)
        for j in ((3, 5) if i % 3 == 0 else (4,)):
            fork = [path[j]]
            branch_angle = a + (-1) ** (i + j // 2) * rng.uniform(0.52, 1.25)
            for u in (0.073, 0.143, 0.23):
                dx, dy = polar(branch_angle + rng.uniform(-0.23, 0.23), u)
                fork.append((path[j][0] + dx, path[j][1] + dy))
            draw_crack(pose, fork, (extension - j / 7) * 3.7, 0.026, 0.11, i % 3 != 0)
    for i in range(16):
        a = i * 2.399 + 0.87
        birth = (i % 4) * 0.032
        life = (t - birth) / (0.53 + 0.042 * (i % 5))
        if not 0 <= life < 1:
            continue
        travel = burst(life, 2.6)
        radius = (0.12 + 0.066 * (i % 5)) + (0.34 + 0.043 * (i % 3)) * travel
        height = math.sin(math.pi * life) * (0.13 + 0.08 * (i % 4))
        x, y = polar(a, radius)
        # A small screen-space lift accompanies the flip around both rock axes.
        y += height * 0.26
        size = (0.059 + 0.023 * (i % 5)) * (1 - 0.85 * smooth(0.65, 1, life))
        pose.rock(x, y, 0.24 + height, size,
                  (0.20 + 4.5 * life, 0.11 + 3.7 * life, a + 2.2 * life),
                  i * 23 + 72, (73, 73, 220))  # two-tone rubble
        if life < 0.24:
            pose.fleck(x * 1.33, y * 1.33, a, (0.24 - life) * 0.68,
                       (0.24 - life) * 0.16, 241, 0.43)
    return 1 - 0.78 * smooth(0.57, 1, t)


EFFECTS = {
    "boom": boom,
    "smoke": smoke,
    "shock": shock,
    "bolt": bolt,
    "aura": aura,
    "vortex": vortex,
    "slash": slash,
    "ground": ground,
}
LOOPS = {"aura", "vortex"}


def render_setup(samples):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = samples
    scene.render.film_transparent = True
    scene.render.dither_intensity = 0
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "Standard"
    camera = bpy.data.cameras.new("Orthographic atlas")
    camera.type = "ORTHO"
    camera.clip_start = 0.1
    camera.clip_end = 30
    obj = bpy.data.objects.new(camera.name, camera)
    obj.location.z = 12
    scene.collection.objects.link(obj)
    scene.camera = obj
    return scene


def png_bytes(pixels):
    h, w, channels = pixels.shape
    rows = [b"\0" + row.tobytes() for row in pixels]

    def chunk(tag, data):
        return (struct.pack(">I", len(data)) + tag + data
                + struct.pack(">I", zlib.crc32(tag + data)))

    header = struct.pack(">IIBBBBB", w, h, 8, 2 if channels == 3 else 6, 0, 0, 0)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header)
            + chunk(b"IDAT", zlib.compress(b"".join(rows), 6)) + chunk(b"IEND", b""))


def load_rgba(path):
    image = bpy.data.images.load(str(path), check_existing=False)
    width, height = image.size
    pixels = np.empty(width * height * 4, np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    return np.rint(pixels.reshape(height, width, 4)[::-1] * 255).astype(np.uint8)


def frames_in(atlas, tile):
    rows = atlas.shape[0] // tile
    return [atlas[y * tile:(y + 1) * tile, x * tile:(x + 1) * tile]
            for y in range(rows) for x in range(rows)]


def bleed(tile):
    """Propagate edge luminance across transparent texels, independently per cell."""
    luminance = tile[:, :, 0]
    filled = tile[:, :, 3] > 0
    if not filled.any():
        luminance[:] = 165
        tile[:, :, 1:3] = luminance[:, :, None]
        return
    solid = tile[:, :, 3] >= tile[:, :, 3].max() * 0.55
    neutral = round(float(np.median(luminance[solid])))
    luminance[~filled] = neutral
    distance = np.zeros(filled.shape, np.uint8)
    # Keep the first five texels at their nearest edge color; ease the outer
    # gutter toward a local flat gray so the codec sees no hard bleed boundary.
    for ring in range(1, 11):
        padded = np.pad(filled, 1)
        values = np.pad(luminance, 1, mode="edge")
        count = np.zeros(filled.shape, np.uint8)
        total = np.zeros(filled.shape, np.uint16)
        height, width = filled.shape
        for dy, dx in ((0, 0), (0, 1), (0, 2), (1, 0), (1, 2), (2, 0), (2, 1), (2, 2)):
            ys, xs = slice(dy, dy + height), slice(dx, dx + width)
            neighbors = padded[ys, xs]
            count += neighbors
            total += values[ys, xs] * neighbors
        added = (~filled) & (count > 0)
        luminance[added] = (total[added] + count[added] // 2) // count[added]
        distance[added] = ring
        filled |= added
    outer = distance > 5
    weight = distance[outer].astype(np.uint16) - 5
    luminance[outer] = ((5 - weight) * luminance[outer] + weight * neutral + 2) // 5
    tile[:, :, 1:3] = luminance[:, :, None]


def stage_effect(scene, name, tile, materials, preview, scratch):
    is_preview = preview is not None
    side = 2 if is_preview else 4
    frames = ([0, 4, 8, 12] if name in LOOPS else [0, 3, 8, 14]) if is_preview else range(16)
    scene.camera.data.ortho_scale = side * 2
    scene.render.resolution_x = scene.render.resolution_y = tile * side
    for obj in list(scene.objects):
        if obj != scene.camera:
            bpy.data.objects.remove(obj, do_unlink=True)
    for mesh in list(bpy.data.meshes):
        if mesh.users == 0:
            bpy.data.meshes.remove(mesh)
    poses, fades = [], []
    for frame in range(16):
        pose = Pose()
        fades.append(EFFECTS[name](pose, frame))
        poses.append(pose)
    # Frame once for the whole animation, without a per-pose zoom or crop.
    extent = max(max(abs(x), abs(y)) for pose in poses for x, y, _ in pose.vertices)
    scale = min(1, 0.930 / extent)
    for i, frame in enumerate(frames):
        poses[frame].build(f"{name} {frame + 1:02d}", (i % side) * 2 - side + 1,
                           side - 1 - (i // side) * 2, scale, materials)
    render_path = scratch / "render-atlas.png"
    scene.render.filepath = str(render_path)
    start = time.perf_counter()
    bpy.ops.render.render(write_still=True)
    elapsed = time.perf_counter() - start
    atlas = load_rgba(render_path)
    render_path.unlink()
    for cell, frame in zip(frames_in(atlas, tile), frames):
        alpha = cell[:, :, 3]
        border = BORDER if not is_preview else round(BORDER * tile / TILE)
        if (alpha[:border].any() or alpha[-border:].any()
                or alpha[:, :border].any() or alpha[:, -border:].any()):
            raise ValueError(f"{name} frame {frame + 1} entered its transparent border")
        coverage = np.rint(alpha.astype(np.float32) * (8 / 255))
        alpha[:] = np.rint(coverage * (255 / 8) * fades[frame]).astype(np.uint8)
        bleed(cell)
    return atlas, elapsed


def riff_chunks(data):
    offset = 12
    while offset < len(data):
        kind, size = struct.unpack_from("<4sI", data, offset)
        start = offset + 8
        yield kind, data[start:start + size]
        offset = start + size + size % 2


def webp_parts(pixels, quality, path, alpha):
    height, width, _ = pixels.shape
    data = bpy.data.images.new("WebP staging", width, height, alpha=alpha)
    data.pixels.foreach_set(np.ascontiguousarray(pixels[::-1], dtype=np.float32).ravel() / 255)
    data.filepath_raw = str(path)
    data.file_format = "WEBP"
    data.save(quality=quality)
    bpy.data.images.remove(data)
    chunks = dict(riff_chunks(path.read_bytes()))
    path.unlink()
    return chunks


def webp(atlas, quality, scratch):
    # Encode alpha and the fully opaque RGB plane independently. The standard
    # WebP encoder can discard invisible edge colors when given RGBA directly.
    rgba = webp_parts(atlas, quality, scratch / "encode-rgba.webp", True)
    opaque = atlas.copy()
    opaque[:, :, 3] = 255
    rgb = webp_parts(opaque, quality, scratch / "encode-rgb.webp", False)
    height, width, _ = atlas.shape
    extended = b"\x10\0\0\0" + (width - 1).to_bytes(3, "little") + (height - 1).to_bytes(3, "little")
    payload = b"WEBP"
    for kind, data in ((b"VP8X", extended), (b"ALPH", rgba[b"ALPH"]), (b"VP8 ", rgb[b"VP8 "])):
        payload += kind + struct.pack("<I", len(data)) + data + b"\0" * (len(data) % 2)
    return b"RIFF" + struct.pack("<I", len(payload)) + payload


def contact_sheet(atlases, path):
    # Reading order in both sheets follows EFFECTS, with two final atlases
    # or four 2x2 preview panels per row.
    columns = 4 if path.name.startswith("preview-") else 2
    rows = math.ceil(len(atlases) / columns)
    size = atlases[0].shape[0]
    gap = 12 if columns == 4 else 20
    result = np.full((rows * (size + gap) + gap, columns * (size + gap) + gap, 3), PAPER, np.uint8)
    for index, image in enumerate(atlases):
        y = gap + index // columns * (size + gap)
        x = gap + index % columns * (size + gap)
        a = image[:, :, 3:4].astype(np.uint16)
        composite = (image[:, :, :3].astype(np.uint16) * a + PAPER * (255 - a) + 127) // 255
        result[y:y + size, x:x + size] = composite
    path.write_bytes(png_bytes(result))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--preview", metavar="LABEL", help="render 4 small poses of each effect only")
    parser.add_argument("--only", metavar="NAMES", help="comma-separated effects to render")
    parser.add_argument("--out", type=Path, default=ASSETS, help="atlas folder")
    parser.add_argument("--scratch", type=Path, default=SCRATCH, help="working folder")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    if args.preview is not None and not re.fullmatch(r"[A-Za-z0-9_-]+", args.preview):
        parser.error("the preview label must use letters, digits, hyphens or underscores")
    names = args.only.split(",") if args.only else list(EFFECTS)
    unknown = [name for name in names if name not in EFFECTS]
    if unknown:
        parser.error(f"unknown effect: {', '.join(unknown)}")
    scratch, assets = args.scratch.resolve(), args.out.resolve()
    scratch.mkdir(parents=True, exist_ok=True)
    if args.preview is None:
        assets.mkdir(parents=True, exist_ok=True)
    tile = 112 if args.preview else TILE
    scene = render_setup(8 if args.preview else 16)
    materials, atlases, rendered, staged = {}, [], {}, {}
    total_bytes = 0
    started = time.perf_counter()
    for name in names:
        atlas, elapsed = stage_effect(scene, name, tile, materials, args.preview, scratch)
        rendered[name] = elapsed
        if args.preview:
            atlases.append(atlas)
            print(f"PREVIEW {name}: {elapsed:.2f}s", flush=True)
            continue
        for quality in (80, 77, 74, 70, 65):
            encoded = webp(atlas, quality, scratch)
            if len(encoded) < 110_000:
                break
        else:
            raise ValueError(f"{name} cannot meet the atlas size budget")
        path = scratch / f"staged-fx-{name}.webp"
        path.write_bytes(encoded)
        decoded = load_rgba(path)
        if decoded.shape != (TILE * 4, TILE * 4, 4):
            raise ValueError(f"{name}: incorrect WebP atlas dimensions")
        if not np.array_equal(decoded[:, :, 3], atlas[:, :, 3]):
            raise ValueError(f"{name}: WebP alpha changed during encoding")
        if np.max(np.abs(decoded[:, :, :3].astype(np.int16) - decoded[:, :, :1])) > 1:
            raise ValueError(f"{name}: WebP decode is not grayscale")
        if np.any(decoded[:, :, 0][decoded[:, :, 3] == 0] == 0):
            raise ValueError(f"{name}: the transparent RGB plane lost its edge fill")
        atlases.append(decoded)
        staged[name] = path
        total_bytes += len(encoded)
        print(f"ATLAS {name}: {len(encoded)} bytes, Q{quality}, {elapsed:.2f}s render", flush=True)
    if total_bytes >= 750_000:
        raise ValueError(f"Combined WebP output exceeds budget: {total_bytes} bytes")
    path = scratch / (f"preview-{args.preview}.png" if args.preview else "sheet.png")
    contact_sheet(atlases, path)
    for name, source in staged.items():
        target = assets / f"fx-{name}.webp"
        encoded = source.read_bytes()
        if not target.exists() or target.read_bytes() != encoded:
            try:
                source.replace(target)
            except PermissionError:
                # Windows may allow writes to an existing file but deny rename.
                target.write_bytes(encoded)
        source.unlink(missing_ok=True)
    print(f"RENDER {sum(rendered.values()):.2f}s, TOTAL {time.perf_counter() - started:.2f}s"
          f" | {path}", flush=True)


if __name__ == "__main__":
    main()
