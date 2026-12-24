"""Bake the procedural meshes into the game's binary-in-JSON format and preview them."""
import base64
import json
import math
import struct
import sys
import zlib
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "src" / "assets" / "skill-models.json"
PREVIEWS = ROOT / "scratch" / "bl" / "a"
SIZE = (368, 340)


def option(flag, default):
    """Value following `flag` among the arguments after Blender's "--"."""
    extra = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    return Path(extra[extra.index(flag) + 1]).resolve() if flag in extra else default


def blender_xyz(p):
    return p[0], -p[2], p[1]


def game_xyz(p):
    return p[0], p[2], -p[1]


def b64(values, dtype):
    return base64.b64encode(np.asarray(values, dtype=dtype).tobytes()).decode("ascii")


def ambient_occlusion(mesh, reach, emissive):
    mesh.calc_loop_triangles()
    points = [v.co.copy() for v in mesh.vertices]
    triangles = [tuple(t.vertices) for t in mesh.loop_triangles]
    bvh = BVHTree.FromPolygons(points, triangles, all_triangles=True)
    normal_bias = max(0.00016, reach * 0.008)
    samples = 12
    rays = []
    for i in range(samples):
        height = math.sqrt((i + 0.5) / samples)
        angle = 2.399963229728653 * i
        ring = math.sqrt(1 - height * height)
        rays.append((ring * math.cos(angle), ring * math.sin(angle), height))
    result = []
    for vertex, glow in zip(mesh.vertices, emissive):
        normal = vertex.normal
        tangent = normal.cross(Vector((0, 0, 1) if abs(normal.z) < 0.85 else (1, 0, 0))).normalized()
        bitangent = normal.cross(tangent)
        point = vertex.co + normal * normal_bias
        shadow = 0.0
        for u, v, w in rays:
            direction = tangent * u + bitangent * v + normal * w
            _, _, _, distance = bvh.ray_cast(point, direction, reach)
            if distance is not None:
                shadow += (1 - distance / reach) ** 1.35
        result.append(1 - 0.29 * shadow / samples * (1 - 0.75 * glow / 255))
    return result


def vertex_colors(mesh, rgba):
    color = mesh.color_attributes.new(name="Albedo", type="BYTE_COLOR", domain="POINT")
    glow = mesh.color_attributes.new(name="Glow", type="FLOAT_COLOR", domain="POINT")
    for i, row in enumerate(rgba):
        r, g, b, a = (float(value) / 255 for value in row)
        color.data[i].color_srgb = (r, g, b, 1)
        glow.data[i].color = (a, a, a, 1)
    mesh.color_attributes.active_color = color


def build_object(name, model):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([blender_xyz(p) for p in model.points], [], model.faces)
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    original = np.asarray(model.points)
    reach = float(np.linalg.norm(np.ptp(original, axis=0))) * 0.13
    rgba = np.asarray(model.colors, dtype=np.float64)
    rgba[:, :3] *= np.asarray(ambient_occlusion(mesh, reach, rgba[:, 3]))[:, None]
    rgba = np.clip(np.rint(rgba), 0, 255).astype("u1")
    vertex_colors(mesh, rgba)
    position = np.asarray([game_xyz(v.co) for v in mesh.vertices])
    low, high = position.min(axis=0), position.max(axis=0)
    box = np.round(np.concatenate((low, high)), 7)
    low, high = box[:3], box[3:]
    quantized = np.rint((position - low) / np.where(high > low, high - low, 1) * 65535)
    quantized = np.clip(quantized, 0, 65535)
    triangles = [tuple(t.vertices) for t in mesh.loop_triangles]
    assert len(position) < 65536
    assert len(triangles) < (200 if name == "rock" else 9000), (name, len(triangles))
    morphs = {}
    if model.morphs:
        obj.shape_key_add(name="Basis")
    for morph_name, transform in model.morphs.items():
        target = np.asarray([
            transform(Vector(point), group) for point, group in zip(model.points, model.groups)
        ])
        offsets = np.rint((target - original) * 1000)
        assert np.abs(offsets).max() <= 32767
        morphs[morph_name] = b64(offsets, "<i2")
        key = obj.shape_key_add(name=morph_name)
        for i, point in enumerate(original + offsets / 1000):
            key.data[i].co = blender_xyz(point)
    payload = {
        "box": box.tolist(),
        "p": b64(quantized, "<u2"),
        "n": b64(np.rint(np.asarray([game_xyz(v.normal) for v in mesh.vertices]) * 127), "i1"),
        "c": b64(rgba, "u1"),
        "i": b64(triangles, "<u2"),
        "m": morphs,
    }
    print(f"{name:12} {len(position):5} vertices {len(triangles):5} triangles", flush=True)
    return obj, payload


def material(roughness):
    mat = bpy.data.materials.new(f"Baked color, roughness {roughness}")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    shader = nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = roughness
    albedo = nodes.new("ShaderNodeVertexColor")
    albedo.layer_name = "Albedo"
    glow = nodes.new("ShaderNodeVertexColor")
    glow.layer_name = "Glow"
    strength = nodes.new("ShaderNodeMath")
    strength.operation = "MULTIPLY"
    strength.inputs[1].default_value = 1.5
    links.new(albedo.outputs["Color"], shader.inputs["Base Color"])
    links.new(albedo.outputs["Color"], shader.inputs["Emission Color"])
    links.new(glow.outputs["Color"], strength.inputs[0])
    links.new(strength.outputs[0], shader.inputs["Emission Strength"])
    return mat


def studio():
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = 32
    scene.render.resolution_x, scene.render.resolution_y = SIZE
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 4
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    scene.view_settings.exposure = -0.6
    scene.world = bpy.data.worlds.new("Preview world")
    scene.world.color = (0.24, 0.24, 0.24)
    camera_data = bpy.data.cameras.new("Preview camera")
    camera_data.type = "ORTHO"
    camera = bpy.data.objects.new("Preview camera", camera_data)
    scene.collection.objects.link(camera)
    scene.camera = camera
    lights = []
    for label, location, color, energy in (
        ("Key", (-3.7, 4.8, 5.1), (1.0, 0.94, 0.85), 365),
        ("Fill", (4.2, 0.8, 4.0), (0.75, 0.87, 1.0), 160),
        ("Rim", (1.0, 4.4, -3.4), (0.85, 0.94, 1.0), 310),
    ):
        data = bpy.data.lights.new(label, "AREA")
        data.color = color
        obj = bpy.data.objects.new(label, data)
        scene.collection.objects.link(obj)
        lights.append((obj, Vector(blender_xyz(location)), energy))
    bpy.ops.mesh.primitive_plane_add(size=2)
    floor = bpy.context.object
    floor.name = "Preview floor"
    ground = bpy.data.materials.new("Slate backdrop")
    ground.diffuse_color = (0.095, 0.135, 0.171, 1)
    floor.data.materials.append(ground)
    return camera, lights, floor


def frame(obj, model_name, morph, camera, lights, floor):
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    points = [v.co.copy() for v in evaluated.data.vertices]
    low = Vector(tuple(min(p[k] for p in points) for k in range(3)))
    high = Vector(tuple(max(p[k] for p in points) for k in range(3)))
    scale = max(high - low)
    middle = (low + high) / 2
    direction = {
        "frog": (0.52, 0.34, 1),
        "glove": (0.36, 0.24, 1),
        "melon": (0.51, 0.57, 1),
        "melon_half": (0.39, 0.39, 1),
        "meteor": (0.55, 0.40, 1),
        "pillar": (0.54, 0.24, 1),
        "wall": (0.57, 0.19, 1),
        "slipper": (1.0, 0.91, -0.67),
        "clock": (0.32, 0.26, 1),
        "clock_hand": (0.18, 0.20, 1),
        "gum": (0.51, 0.83, 1),
        "hand": (-0.48, 1.35, 0.90),
        "gate": (0.34, 0.23, 1),
        "rock": (0.52, 0.45, 1),
    }[model_name]
    if morph == "grab":
        direction = (-1.0, 0.62, 0.96)
    elif morph == "close":
        direction = (-0.63, 0.46, 1)
    offset = Vector(blender_xyz(direction)).normalized()
    rotation = (-offset).to_track_quat("-Z", "Y")
    right, up = (rotation @ Vector(axis) for axis in ((1, 0, 0), (0, 1, 0)))
    u, v = ([p.dot(axis) for p in points] for axis in (right, up))
    center = right * ((max(u) + min(u)) / 2) + up * ((max(v) + min(v)) / 2)
    center += offset * middle.dot(offset)
    camera.location = center + offset * scale * 3.6
    camera.rotation_euler = rotation.to_euler()
    aspect = SIZE[0] / SIZE[1]
    camera.data.ortho_scale = max(max(u) - min(u), (max(v) - min(v)) * aspect) * 1.25
    camera.data.clip_end = scale * 100 + 10
    floor.location = (middle.x, middle.y, low.z - scale * 0.018)
    floor.scale = (scale * 35,) * 3
    if model_name in {"clock_hand", "hand"}:
        floor.location.z -= scale * 0.23
    for light, location, energy in lights:
        light.location = middle + location * scale * 0.52
        light.rotation_euler = (middle - light.location).to_track_quat("-Z", "Y").to_euler()
        light.data.energy = energy * scale * scale
        light.data.shape = "DISK"
        light.data.size = scale * 1.48


# Compact 5×7 glyphs for rendering persistent, dependency-free sheet labels.
FONT = {
    "A": (14,17,17,31,17,17,17), "B": (30,17,17,30,17,17,30),
    "C": (14,17,16,16,16,17,14), "D": (30,17,17,17,17,17,30),
    "E": (31,16,16,30,16,16,31), "F": (31,16,16,30,16,16,16),
    "G": (14,17,16,23,17,17,14), "H": (17,17,17,31,17,17,17),
    "I": (14,4,4,4,4,4,14), "J": (7,2,2,2,18,18,12),
    "K": (17,18,20,24,20,18,17), "L": (16,16,16,16,16,16,31),
    "M": (17,27,21,21,17,17,17), "N": (17,25,21,19,17,17,17),
    "O": (14,17,17,17,17,17,14), "P": (30,17,17,30,16,16,16),
    "Q": (14,17,17,17,21,18,13), "R": (30,17,17,30,20,18,17),
    "S": (15,16,16,14,1,1,30), "T": (31,4,4,4,4,4,4),
    "U": (17,17,17,17,17,17,14), "V": (17,17,17,17,17,10,4),
    "W": (17,17,17,21,21,27,17), "X": (17,17,10,4,10,17,17),
    "Y": (17,17,10,4,4,4,4), "Z": (31,1,2,4,8,16,31),
    "_": (0,0,0,0,0,0,31), " ": (0,0,0,0,0,0,0),
    "/": (1,1,2,4,8,16,16), "-": (0,0,0,31,0,0,0),
}


def label(canvas, text, x, y, size=2, color=(224, 234, 237)):
    for letter in text.upper():
        for row, mask in enumerate(FONT[letter]):
            for bit in range(5):
                if mask & (16 >> bit):
                    canvas[y + row * size:y + (row + 1) * size,
                           x + bit * size:x + (bit + 1) * size] = color
        x += 6 * size


def png(path, pixels):
    height, width, _ = pixels.shape

    def chunk(tag, data):
        return (struct.pack(">I", len(data)) + tag + data
                + struct.pack(">I", zlib.crc32(tag + data)))

    raw = b"".join(b"\0" + row.tobytes() for row in pixels)
    path.write_bytes(
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">2I5B", width, height, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw, 6))
        + chunk(b"IEND", b"")
    )


def make_sheet(items, filename, title, columns):
    w, h = SIZE
    gap, top, caption = 12, 57, 32
    rows = math.ceil(len(items) / columns)
    canvas = np.empty((top + rows * (h + caption + gap), columns * (w + gap) + gap, 3), np.uint8)
    canvas[:] = (21, 28, 37)
    label(canvas, title, gap + 4, 21, size=3)
    for i, (name, preview) in enumerate(items):
        row, column = divmod(i, columns)
        count = min(columns, len(items) - row * columns)
        x = gap + (columns-count) * (w+gap) // 2 + column * (w+gap)
        y = top + row * (h + caption + gap)
        src = bpy.data.images.load(str(preview), check_existing=False)
        src.colorspace_settings.name = "Non-Color"
        pixels = np.empty(w * h * 4, dtype=np.float32)
        src.pixels.foreach_get(pixels)
        canvas[y:y+h, x:x+w] = np.rint(pixels.reshape(h, w, 4)[::-1, :, :3] * 255).astype(np.uint8)
        bpy.data.images.remove(src)
        canvas[y+h:y+h+caption, x:x+w] = (32, 42, 54)
        label(canvas, name, x+12, y+h+9)
    png(PREVIEWS / filename, canvas)


def run(models, preview=True):
    global OUTPUT, PREVIEWS
    OUTPUT = option("--out", OUTPUT)
    PREVIEWS = option("--previews", PREVIEWS)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    PREVIEWS.mkdir(parents=True, exist_ok=True)
    payload = {}
    objects = {}
    for name, model in models.items():
        obj, payload[name] = build_object(name, model)
        objects[name] = obj
    data = (json.dumps(payload, separators=(",", ":"), allow_nan=False) + "\n").encode("ascii")
    assert len(data) < 1_100_000, len(data)
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_bytes(data)
    print(f"Exported {len(data):,} bytes", flush=True)
    if not preview:
        return

    camera, lights, floor = studio()
    surfaces = {
        "frog": .49, "glove": .64, "melon": .49, "melon_half": .58,
        "meteor": .76, "pillar": .71, "wall": .75, "slipper": .47,
        "clock": .38, "clock_hand": .38, "gum": .40, "hand": .60,
        "gate": .38, "rock": .78,
    }
    neutral, deformed = [], []
    for name, obj in objects.items():
        obj.hide_render = True
        obj.data.materials.append(material(surfaces[name]))
    for name, obj in objects.items():
        obj.hide_render = False
        keys = obj.data.shape_keys
        for morph in (None, *models[name].morphs):
            if keys:
                for key in list(keys.key_blocks)[1:]:
                    key.value = float(key.name == morph)
            bpy.context.view_layer.update()
            frame(obj, name, morph, camera, lights, floor)
            filename = name if morph is None else f"{name}-{morph}"
            destination = PREVIEWS / f"{filename}.png"
            bpy.context.scene.render.filepath = str(destination)
            print(f"Rendering {filename}", flush=True)
            bpy.ops.render.render(write_still=True)
            if morph is None:
                neutral.append((name, destination))
            else:
                deformed.append((f"{name} / {morph}", destination))
        obj.hide_render = True
    make_sheet(neutral, "sheet.png", "SKILL PROPS", 4)
    make_sheet(deformed, "morphs.png", "SKILL PROPS / MORPHS", 3)

