"""Build the cast-clip review sheet with Blender's bundled Python.

blender -b --factory-startup --python-exit-code 1 -P art/blender/cast_poses.py
blender ... -P art/blender/cast_poses.py -- --clips <path> --out <png>
Relative paths are resolved against the current folder. Clip files are only read.
The input coordinates are in game space (+Y up, +Z forward, +X player left).
"""
import argparse
import json
import math
import sys
from bisect import bisect_right
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
CLIPS = ROOT / "src/render/cast-clips.json"
SHEET = ROOT / "scratch/bl/c/sheet.png"
CHANNELS = ("hip", "hr", "cr", "hd", "hL", "hR", "fL", "fR")
ARM, LEG = 0.28, 0.30
HAND, FOOT, HEAD = 0.052, 0.04, 0.28
GAME_TO_BLENDER = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
INK, PAPER = "#243544", "#f4f0e7"
THREAD, TEAL, GOLD = "#f9eee0", "#2c747b", "#cf562a"
DARK, BLUE, CREAM = "#1f374b", "#69acc1", "#f8e5c9"
SKIN, SOLE, SLATE = "#e4a873", "#192c39", "#586c73"
STUDY = "Cast · Motion studies"
PLAYBACK = "Cast · Playback"
FPS = 60
GUIDES = {
    "burst": ("Squash / flare", 3),
    "seal": ("Three signs / push", 5),
    "point": ("Wind / step / point", 4),
    "slam": ("Jump / palm down", 5),
    "clap": ("Open / contact", 3),
    "sky": ("Fold / reach", 3),
}
REVIEW_ANGLES = {"burst": 22, "seal": 24, "point": 50, "slam": -30, "clap": 28, "sky": -28}


def read_clips(path=CLIPS):
    clips = json.loads(Path(path).read_text(encoding="utf-8-sig"))
    if not clips:
        raise ValueError("the clip file holds no clips")
    for name, keys in clips.items():
        times = [time for time, _ in keys]
        if len(keys) < 2 or times != sorted(set(times)):
            raise ValueError(f"{name}: needs two or more keys with increasing times")
    return clips


def guide_for(name, track):
    """Row caption and accent key; clips without a guide accent their middle."""
    caption, impact = GUIDES.get(name, ("", len(track.times) // 2))
    return caption, max(0, min(impact, len(track.times) - 1))


class Track:
    """The component-wise, monotone cubic Hermite curve in characters.js."""

    def __init__(self, keys):
        self.times = [time for time, _ in keys]
        self.values = [tuple(n for channel in CHANNELS for n in pose[channel])
                       for _, pose in keys]
        self.slopes = [[0.0] * len(self.values[0]) for _ in keys]
        for i in range(1, len(keys) - 1):
            h0 = self.times[i] - self.times[i - 1]
            h1 = self.times[i + 1] - self.times[i]
            w0, w1 = 2 * h1 + h0, h1 + 2 * h0
            before, at, after = self.values[i - 1:i + 2]
            for j, (p, v, q) in enumerate(zip(before, at, after)):
                a, b = (v - p) / h0, (q - v) / h1
                if a * b > 0:
                    self.slopes[i][j] = (w0 + w1) / (w0 / a + w1 / b)

    def sample(self, time):
        i = bisect_right(self.times, time) - 1
        if i < 0:
            values = self.values[0]
        elif i == len(self.times) - 1:
            values = self.values[-1]
        else:
            h = self.times[i + 1] - self.times[i]
            u = (time - self.times[i]) / h
            a = 2 * u**3 - 3 * u**2 + 1
            b = (u**3 - 2 * u**2 + u) * h
            c = 3 * u**2 - 2 * u**3
            d = (u**3 - u**2) * h
            values = tuple(a * p + b * m + c * q + d * n for p, m, q, n in
                           zip(self.values[i], self.slopes[i],
                               self.values[i + 1], self.slopes[i + 1]))
        return {channel: Vector(values[3 * j:3 * j + 3])
                for j, channel in enumerate(CHANNELS)}


def rotation(angles):
    x, y, z = angles
    return Matrix.Rotation(y, 3, "Y") @ Matrix.Rotation(x, 3, "X") @ Matrix.Rotation(z, 3, "Z")


def body(pose, game=False):
    hip = pose["hip"]
    hip_rot = rotation(pose["hr"])
    chest = hip + hip_rot @ Vector((0, 0.10, 0))
    chest_rot = hip_rot @ rotation(pose["cr"])
    neck = chest + chest_rot @ Vector((0, 0.44, 0))
    head_rot = chest_rot @ rotation(pose["hd"])
    head = neck + head_rot @ Vector((0, 0.215 if game else 0.29, 0))
    return hip, hip_rot, chest, chest_rot, head, head_rot


def ellipsoid_distance(point, origin, inverse, radii, padding):
    local = inverse @ (point - origin)
    return (math.sqrt(sum((v / (r + padding))**2 for v, r in zip(local, radii))) - 1) * min(radii)


def clearances(point, hull, radius):
    pelvis, torso, head = hull
    return (ellipsoid_distance(point, *pelvis, radius),
            ellipsoid_distance(point, *torso, radius),
            (point - head).length - HEAD - radius)


def bend_limb(start, target, pole, segment, hull=None):
    """Solve two equal links and choose the arm bend plane around the body."""
    delta = target - start
    axis = delta.normalized()
    reach = min(max(delta.length, 0.001), segment * 1.994)
    end = start + axis * reach
    center = (start + end) * 0.5
    bend = math.sqrt(segment**2 - 0.25 * reach**2)
    side = pole - axis * axis.dot(pole)
    if side.length_squared < 1e-6:
        side = axis.orthogonal()
    side.normalize()
    if hull is None:
        return center + side * bend, end

    def cost(angle):
        joint = center + Matrix.Rotation(angle, 3, axis) @ side * bend
        samples = ((start.lerp(joint, 0.75), 0.035),
                   (joint, 0.046),
                   (joint.lerp(end, 0.4), 0.045),
                   (joint.lerp(end, 0.78), 0.047))
        depth = sum(max(0, -min(clearances(point, hull, radius)))
                    for point, radius in samples)
        return 4 * depth + 0.006 * abs(angle), joint

    angles = (0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4,
              1.75, -1.75, 2.1, -2.1, 2.45, -2.45, 2.8, -2.8)
    _, joint = min((cost(angle) for angle in angles), key=lambda entry: entry[0])
    return joint, end


def solve(pose, game=False):
    hip, hip_rot, chest, chest_rot, head, head_rot = body(pose, game)
    pelvis = (hip, hip_rot.transposed(), (0.186, 0.117, 0.144))
    torso = (chest + chest_rot @ Vector((0, 0.214, 0)),
             chest_rot.transposed(), (0.192, 0.247, 0.137))
    hull = pelvis, torso, head
    arms, legs = {}, {}
    for name, sign in (("L", 1), ("R", -1)):
        sx, sy = (0.235, 0.36) if game else (0.22, 0.43)
        shoulder = chest + chest_rot @ Vector((sign * sx, sy, 0))
        socket = hip + hip_rot @ Vector((sign * 0.11, 0, 0))
        hand, foot = pose["h" + name], pose["f" + name]
        elbow, wrist = bend_limb(shoulder, hand,
                                 chest_rot @ Vector((sign * 0.55, -0.5, -0.65)),
                                 0.25 if game else ARM, hull)
        knee, ankle = bend_limb(socket, foot, hip_rot @ Vector((sign * 0.12, 0.1, 1)),
                                0.31 if game else LEG)
        arms[name] = shoulder, elbow, wrist
        legs[name] = socket, knee, ankle
    return (hip, hip_rot, chest, chest_rot, head, head_rot), hull, arms, legs


def measure(clips, hz=240):
    """Report worst target reach and clearances across the cubic curves."""
    report = {}
    for name, keys in clips.items():
        track = Track(keys)
        worst = {}
        inside = 0
        def record(label, value, at, side):
            if label not in worst or value > worst[label][0]:
                worst[label] = (value, at, side)

        steps = math.ceil(track.times[-1] * hz)
        times = sorted(set(track.times + [track.times[-1] * i / steps for i in range(steps + 1)]))
        for time in times:
            pose = track.sample(time)
            _, hull, arms, legs = solve(pose)
            hip, hip_rot, chest, chest_rot, _, _ = body(pose, game=True)
            for side, sign in (("L", 1), ("R", -1)):
                hand, foot = pose["h" + side], pose["f" + side]
                start, elbow, wrist = arms[side]
                record("arm reach", (hand - start).length, time, side)
                record("leg reach", (foot - legs[side][0]).length, time, side)
                shoulder = chest + chest_rot @ Vector((sign * 0.235, 0.36, 0))
                record("game arm reach", (hand - shoulder).length, time, side)
                game_socket = hip + hip_rot @ Vector((sign * 0.11, 0, 0))
                record("game leg reach", (foot - game_socket).length, time, side)
                for label, point in (("target", hand), ("wrist", wrist)):
                    p, t, h = clearances(point, hull, HAND)
                    record(label + " body intrusion", -min(p, t), time, side)
                    record(label + " head intrusion", -h, time, side)
                low_arm = min(min(clearances(start.lerp(elbow, 0.75), hull, 0.035)),
                              min(clearances(elbow, hull, 0.046)),
                              min(clearances(elbow.lerp(wrist, 0.4), hull, 0.045)),
                              min(clearances(elbow.lerp(wrist, 0.78), hull, 0.047)))
                record("arm intrusion", -low_arm, time, side)
                if abs(hand.x) < 0.18 and 0.6 <= hand.y <= 1.25 and hand.z < 0.24:
                    inside += 1
            record("hand overlap", 2 * HAND - (arms["L"][2] - arms["R"][2]).length, time, "")
            record("foot sink", max(0.04 - legs[s][2].y for s in ("L", "R")), time, "")
        report[name] = {key: (round(v, 4), round(t, 3), side)
                        for key, (v, t, side) in worst.items()}
        report[name]["inside box samples"] = inside
    return report


def color(hex_color):
    def linear(v):
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055)**2.4
    return tuple(linear(int(hex_color[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1,)


class Drawing:
    """Lightweight linked meshes used by every copy of the mannequin."""

    def __init__(self, scene):
        self.scene = scene
        self.collection = scene.collection
        self.meshes, self.materials = {}, {}
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=14, radius=1)
        self.cache_mesh("ball")
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=1, depth=2)
        self.cache_mesh("tube")
        for mesh in self.meshes.values():
            mesh.materials.append(self.material(INK))

    def cache_mesh(self, name):
        obj = bpy.context.object
        mesh = obj.data
        mesh.name = "Cast " + name
        for face in mesh.polygons:
            face.use_smooth = name == "ball" or len(face.vertices) == 4
        self.meshes[name] = mesh
        bpy.data.objects.remove(obj, do_unlink=True)

    def material(self, paint):
        if paint not in self.materials:
            mat = bpy.data.materials.new("Cast " + paint)
            mat.diffuse_color = color(paint)
            self.materials[paint] = mat
        return self.materials[paint]

    def mesh(self, kind, name, paint):
        obj = bpy.data.objects.new(name, self.meshes[kind])
        self.collection.objects.link(obj)
        obj.material_slots[0].link = "OBJECT"
        obj.material_slots[0].material = self.material(paint)
        return obj

    def label(self, message, paint, size, where, orient, align="LEFT"):
        data = bpy.data.curves.new("Cast lettering", "FONT")
        data.body, data.size, data.align_x = message, size, align
        data.materials.append(self.material(paint))
        obj = bpy.data.objects.new(message, data)
        self.collection.objects.link(obj)
        obj.location = where
        obj.rotation_euler = orient.to_euler()
        return obj


class Player:
    def __init__(self, drawing, anchor, yaw=0):
        self.drawing, self.anchor = drawing, anchor
        self.basis = Matrix.Rotation(yaw, 3, "Z") @ GAME_TO_BLENDER
        self.parts = {}

    def piece(self, name, dims, paint, location, orient=None, mesh="ball"):
        if name not in self.parts:
            self.parts[name] = self.drawing.mesh(mesh, name, paint)
        obj = self.parts[name]
        if orient is None:
            orient = Matrix.Identity(3)
        obj.matrix_world = (Matrix.Translation(self.anchor + self.basis @ location)
                            @ (self.basis @ orient).to_4x4() @ Matrix.Diagonal((*dims, 1)))

    def ball(self, name, pos, dims, paint, rot=None, offset=(0, 0, 0)):
        if rot is not None:
            pos = pos + rot @ Vector(offset)
        self.piece(name, dims, paint, pos, rot)

    def link(self, name, a, b, radius, paint):
        delta = b - a
        self.piece(name, (radius, radius, delta.length * 0.5), paint, (a + b) * 0.5,
                   delta.to_track_quat("Z", "Y").to_matrix(), "tube")

    def apply(self, pose):
        transforms, _, arms, legs = solve(pose)
        hip, hr, chest, cr, head, hd = transforms
        self.ball("Pants", hip, (0.186, 0.117, 0.144), CREAM, hr)
        self.ball("Belt", hip, (0.182, 0.033, 0.145), SOLE, hr, (0, 0.057, 0))
        self.ball("Jersey", chest, (0.192, 0.247, 0.137), TEAL, cr, (0, 0.214, 0))
        self.ball("Jersey placket", chest, (0.011, 0.152, 0.011), THREAD, cr, (0, 0.223, 0.132))
        self.ball("Neck", chest, (0.081, 0.085, 0.081), SKIN, cr, (0, 0.459, 0))
        self.ball("Head", head, (HEAD, HEAD, HEAD), SKIN, hd)
        self.ball("Cap", head, (0.274, 0.147, 0.276), DARK, hd, (0, 0.147, -0.023))
        self.ball("Cap bill", head, (0.197, 0.022, 0.126), DARK, hd, (0, 0.107, 0.241))
        self.ball("Cap button", head, (0.029, 0.013, 0.028), GOLD, hd, (0, 0.295, -0.02))
        self.ball("Nose", head, (0.045, 0.035, 0.031), SKIN, hd, (0, -0.031, 0.273))
        self.ball("Mouth", head, (0.049, 0.012, 0.01), DARK, hd, (0, -0.10, 0.256))
        for name, sign, glove in (("L", 1, BLUE), ("R", -1, GOLD)):
            for label, pos, dims, paint in (
                ("Ear", (sign * 0.266, -0.028, 0), (0.025, 0.055, 0.042), SKIN),
                ("Eye", (sign * 0.084, 0.013, 0.261), (0.045, 0.053, 0.020), THREAD),
                ("Pupil", (sign * 0.079, 0.016, 0.278), (0.024, 0.032, 0.012), DARK),
                ("Brow", (sign * 0.084, 0.073, 0.262), (0.043, 0.011, 0.011), DARK),
            ):
                self.ball(label + name, head, dims, paint, hd, pos)
            shoulder, elbow, wrist = arms[name]
            root, knee, ankle = legs[name]
            sleeve = shoulder.lerp(elbow, 0.53)
            self.link("Upper arm " + name, shoulder, elbow, 0.044, SKIN)
            self.link("Sleeve " + name, shoulder, sleeve, 0.066, TEAL)
            self.ball("Shoulder " + name, shoulder, (0.065,) * 3, TEAL)
            self.ball("Elbow " + name, elbow, (0.044,) * 3, SKIN)
            self.link("Forearm " + name, elbow, wrist, 0.04, SKIN)
            self.ball("Hand " + name, wrist, (HAND,) * 3, glove)
            self.link("Thigh " + name, root, knee, 0.062, CREAM)
            self.ball("Knee " + name, knee, (0.061,) * 3, CREAM)
            self.link("Shin " + name, knee, ankle, 0.049, SLATE)
            self.ball("Foot " + name, ankle, (FOOT,) * 3, SOLE)


def review_times(track, impact, dense):
    times = track.times
    if dense:
        extras = [(a + b) / 2 for a, b in zip(times, times[1:])]
    else:
        extras = [(times[i - 1] + times[i]) / 2 for i in (impact, impact + 1)
                  if 0 < i < len(times)]
    return sorted([*times, *extras])


def new_review_scene(name):
    old = bpy.data.scenes.get(name)
    scene = bpy.data.scenes.new(name + " build")
    bpy.context.window.scene = scene
    if old is not None:
        owned = [obj for obj in old.objects if len(obj.users_scene) == 1]
        for obj in owned:
            bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.scenes.remove(old)
    scene.name = name
    return scene


def camera_for(scene, view, size):
    lens = bpy.data.cameras.new("Cast review camera")
    camera = bpy.data.objects.new("Cast review camera", lens)
    scene.collection.objects.link(camera)
    camera.location = view * 35
    camera.rotation_euler = view.to_track_quat("Z", "Y").to_euler()
    lens.type, lens.ortho_scale = "ORTHO", size
    scene.camera = camera
    return camera.rotation_euler.to_matrix()


def configure_render(scene, width, height):
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.view_settings.view_transform = "Standard"
    scene.render.film_transparent = False
    shade = scene.display.shading
    shade.light = "STUDIO"
    shade.color_type = "MATERIAL"
    shade.show_cavity, shade.cavity_type = True, "WORLD"
    shade.cavity_ridge_factor, shade.cavity_valley_factor = 1.0, 0.85
    shade.show_shadows, shade.show_specular_highlight = False, True
    shade.background_type = "WORLD"
    scene.world = bpy.data.worlds.new("Cast warm paper")
    scene.world.color = color(PAPER)[:3]
    scene.display.render_aa = "16"


def make_sheet(clips=None, names=None, angle=None, dense=False):
    """Build an orthographic contact sheet in an isolated Blender scene."""
    clips = read_clips() if clips is None else clips
    names = list(clips) if names is None else names
    scene = new_review_scene(STUDY)
    drawing = Drawing(scene)
    tracks = {name: Track(clips[name]) for name in names}
    grid = {name: review_times(track, guide_for(name, track)[1], dense)
            for name, track in tracks.items()}
    columns = max(map(len, grid.values()))
    pitch_x, pitch_y, gutter = 1.70, 2.66, 2.03
    width = gutter + pitch_x * columns + 0.32
    height = 1.10 + pitch_y * len(names) + 0.26
    az, tilt = math.radians(25), math.radians(8)
    view = Vector((math.sin(az) * math.cos(tilt), -math.cos(az) * math.cos(tilt), math.sin(tilt)))
    camera_rot = camera_for(scene, view, max(width, height))
    right, up = (camera_rot.col[i].copy() for i in (0, 1))

    def at(x, y, depth=0):
        return right * (x - width * 0.5) + up * (height * 0.5 - y) + view * depth

    def label(message, paint, size, x, y, align="LEFT"):
        drawing.label(message, paint, size, at(x, y, 4), camera_rot, align)

    def rule(x, y, run):
        obj = drawing.mesh("tube", "Sheet rule", "#c4c0b5")
        obj.matrix_world = (Matrix.Translation(at(x + run * 0.5, y, 3))
                            @ camera_rot.to_4x4() @ Matrix.Diagonal((run * 0.5, 0.007, 0.002, 1)))

    label("CAST  /  MOTION STUDIES", INK, 0.43, 0.38, 0.66)
    label("seconds   /   • keyframe   /   * accent", SLATE, 0.20, width - 0.36, 0.66, "RIGHT")
    rule(0.36, 0.88, width - 0.72)
    for row, name in enumerate(names):
        top = 1.10 + pitch_y * row
        view_angle = REVIEW_ANGLES.get(name, 25) if angle is None else angle
        yaw = az - math.radians(view_angle)
        label(name.upper(), INK, 0.34, 0.38, top + 0.60)
        caption, impact = guide_for(name, tracks[name])
        label(caption, SLATE, 0.155, 0.38, top + 0.91)
        for col, time in enumerate(grid[name]):
            x = gutter + pitch_x * (col + 0.5)
            player = Player(drawing, at(x, top + 2.24), yaw)
            player.apply(tracks[name].sample(time))
            player.ball("Ground contact plane", Vector((0, -0.012, 0)),
                        (0.51, 0.008, 0.41), "#d8d4c5")
            is_accent = time == tracks[name].times[impact]
            is_key = time in tracks[name].times
            prefix = "* " if is_accent else ("• " if is_key else "")
            label(prefix + f"{time:.3f}", INK if is_key else SLATE, 0.20 if is_accent else 0.16,
                  x, top + 2.49, "CENTER")
        rule(0.36, top + 2.60, width - 0.72)

    configure_render(scene, round(width * 150), round(height * 150))
    return scene


def key_controls(scene, name, track):
    """Create editable Blender curves equivalent to the sampled Hermite track."""
    controls = {}
    for index, channel in enumerate(CHANNELS):
        obj = bpy.data.objects.new(f"{name} · {channel}", None)
        scene.collection.objects.link(obj)
        obj.hide_set(True)
        for time, values in zip(track.times, track.values):
            obj.location = values[index * 3:index * 3 + 3]
            obj.keyframe_insert(data_path="location", frame=1 + time * FPS)
        animation = obj.animation_data
        action = animation.action
        bag = action.layers[0].strips[0].channelbag(animation.action_slot)
        curves = [bag.fcurves.find("location", index=axis) for axis in range(3)]
        for axis, curve in enumerate(curves):
            for i, (key, time) in enumerate(zip(curve.keyframe_points, track.times)):
                before = (time - track.times[i - 1]) / 3 if i > 0 else 0
                after = (track.times[i + 1] - time) / 3 if i + 1 < len(track.times) else 0
                slope = track.slopes[i][index * 3 + axis]
                x, y = key.co
                key.interpolation = "BEZIER"
                key.handle_left_type = key.handle_right_type = "FREE"
                key.handle_left = (x - before * FPS, y - before * slope)
                key.handle_right = (x + after * FPS, y + after * slope)
            curve.update()
        controls[channel] = curves
    return controls


def make_playback(clips=None):
    """Open a timeline with all six live two-link IK mannequins at 60 fps."""
    clips = read_clips() if clips is None else clips
    handlers = bpy.app.handlers.frame_change_pre
    for callback in tuple(handlers):
        if getattr(callback, "_cast_playback", False):
            handlers.remove(callback)
    scene = new_review_scene(PLAYBACK)
    configure_render(scene, 1440, 1160)
    scene.render.fps = FPS
    scene.frame_end = 1 + math.ceil(max(keys[-1][0] for keys in clips.values()) * FPS)
    drawing = Drawing(scene)
    az, tilt = math.radians(25), math.radians(8)
    view = Vector((math.sin(az) * math.cos(tilt), -math.cos(az) * math.cos(tilt), math.sin(tilt)))
    camera_rot = camera_for(scene, view, 7.4)
    right, up = (camera_rot.col[i].copy() for i in (0, 1))
    players = []
    for i, (name, keys) in enumerate(clips.items()):
        row, col = divmod(i, 3)
        anchor = right * ((col - 1) * 2.25) + up * (0.35 - row * 2.55)
        player = Player(drawing, anchor, az - math.radians(REVIEW_ANGLES.get(name, 25)))
        player.ball("Ground contact plane", Vector((0, -0.012, 0)),
                    (0.51, 0.008, 0.41), "#d8d4c5")
        drawing.label(name.upper(), INK, 0.24, anchor - up * 0.32 + view * 4,
                      camera_rot, "CENTER")
        players.append((player, key_controls(scene, name, Track(keys))))

    def update(active_scene, _depsgraph=None):
        if active_scene != scene:
            return
        frame = scene.frame_current + scene.frame_subframe
        for player, channels in players:
            pose = {name: Vector(tuple(curve.evaluate(frame) for curve in curves))
                    for name, curves in channels.items()}
            player.apply(pose)

    update._cast_playback = True
    handlers.append(update)
    scene.frame_set(1)
    return scene


def render_sheet(path=SHEET):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.filepath = str(path.resolve())
    bpy.ops.render.render(write_still=True)
    return path


def main():
    parser = argparse.ArgumentParser(description="Render a cast-clip contact sheet.")
    parser.add_argument("--clips", type=Path, default=CLIPS, help="clip JSON to preview")
    parser.add_argument("--out", type=Path, default=SHEET, help="PNG to write")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    make_sheet(read_clips(args.clips.resolve()))
    render_sheet(args.out)


if __name__ == "__main__":
    main()
