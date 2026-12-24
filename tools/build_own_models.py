#!/usr/bin/env python3
"""Build the game's own models: two grasses (GDD D29) and two mushrooms (GDD D28). No textures, few triangles.

Grass: reeds with cattail heads and grass with ears. The Quaternius pack has no such plants, so they are generated
here in the pack's manner: flat tapered blades, thin stalks, and a base-to-tip gradient in the vertex colour (red
channel), which the foliage shader uses for shading and for the sway in the wind. The alpha channel marks the heads:
0 on a cattail or an ear, 1 elsewhere; the shader paints the marked triangles in the model's head colour (`head` in
src/config/models.js). The material is only a name ("Grass"), by which the loader picks the grass shading.

Mushrooms: fly agarics (red caps with white dots, near-white stems) and boletes (brown caps, beige stems), for the
mushrooms the island grows in autumn. Their colours are painted into the vertex colours; the material is named
"Mushroom", which the loader shades as a plain solid.

Output: assets/models/Grass_Reed.glb, Grass_Ears.glb, Mushroom_FlyAgaric.glb, Mushroom_Bolete.glb. The shapes are
fixed by the seeds below.
Usage: python tools/build_own_models.py        (requires: pip install numpy)
"""
import json, struct
from pathlib import Path
import numpy as np

OUT = Path(__file__).resolve().parent.parent / "assets" / "models"


class Mesh:
    def __init__(self):
        self.positions, self.heads, self.colours, self.triangles = [], [], [], []

    def add(self, points, triangles, head=False, colour=0):
        """Add one piece (its own vertices, so normals stay smooth inside it and sharp between pieces).
        colour: 0xRRGGBB as seen on screen, for models that carry their colours (mushrooms); grass has none."""
        start = len(self.positions)
        self.positions += [tuple(p) for p in points]
        self.heads += [head] * len(points)
        self.colours += [[(((colour >> shift) & 255) / 255) ** 2.2 for shift in (16, 8, 0)]] * len(points)  # vertex colours are linear
        self.triangles += [(start + a, start + b, start + c) for a, b, c in triangles]

    def blade(self, root, heading, length, width, lean, segments=3):
        """A flat blade that rises, bends outwards along `heading` and tapers to a point."""
        out, side = np.array([np.cos(heading), 0, np.sin(heading)]), np.array([-np.sin(heading), 0, np.cos(heading)])
        points, triangles = [], []
        for i in range(segments):
            t = i / segments
            centre = np.array(root) + out * lean * length * t * t + np.array([0, length * t * (1 - 0.25 * lean * t), 0])
            half = side * width * 0.5 * (1 - 0.6 * t)
            points += [centre - half, centre + half]
            if i:
                a = 2 * (i - 1)
                triangles += [(a, a + 1, a + 2), (a + 1, a + 3, a + 2)]
        points.append(np.array(root) + out * lean * length + np.array([0, length * (1 - 0.25 * lean), 0]))
        a = 2 * (segments - 1)
        triangles.append((a, a + 1, a + 2))
        self.add(points, triangles)

    def tube(self, path, radii, sides, head=False, colour=0):
        """A prism along `path` (a list of points) with a radius per point; radius 0 closes it to a tip."""
        path = [np.array(p, dtype=float) for p in path]
        points, triangles = [], []
        for i, (centre, radius) in enumerate(zip(path, radii)):
            axis = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]
            axis /= np.linalg.norm(axis)
            u = np.cross(axis, [1, 0, 0.3]); u /= np.linalg.norm(u)
            v = np.cross(axis, u)
            for k in range(sides):
                angle = 2 * np.pi * k / sides
                points.append(centre + radius * (np.cos(angle) * u + np.sin(angle) * v))
        for i in range(len(path) - 1):
            for k in range(sides):
                a, b = i * sides + k, i * sides + (k + 1) % sides
                if radii[i] > 0: triangles.append((a, b, a + sides))
                if radii[i + 1] > 0: triangles.append((b, b + sides, a + sides))
        self.add(points, triangles, head, colour)

    def write(self, name, material="Grass"):
        positions = np.array(self.positions, dtype=np.float32)
        indices = np.array(self.triangles, dtype=np.uint16)
        normals = np.zeros_like(positions)
        corners = positions[indices]
        faces = np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])
        for corner in range(3):
            np.add.at(normals, indices[:, corner], faces)
        normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-9)
        gradient = np.clip(positions[:, 1] / positions[:, 1].max(), 0, 1) ** 1.2  # sway and brightness grow towards the tip
        colours = np.stack([gradient, gradient, gradient, 1 - np.array(self.heads, dtype=np.float32)], axis=1).astype(np.float32)
        if material != "Grass":
            colours = np.array(self.colours, dtype=np.float32)
        chunks = [colours.tobytes(), positions.tobytes(), normals.astype(np.float32).tobytes(), indices.tobytes()]
        chunks[3] += b"\0" * (-len(chunks[3]) % 4)
        offsets = np.cumsum([0] + [len(chunk) for chunk in chunks])
        view = lambda i, target: {"buffer": 0, "byteOffset": int(offsets[i]), "byteLength": len(chunks[i]), "target": target}
        count = len(positions)
        gltf = {
            "asset": {"version": "2.0", "generator": "Brush Garden tools/build_own_models.py"},
            "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"mesh": 0, "name": name}],
            "meshes": [{"name": name, "primitives": [{"attributes": {"COLOR_0": 0, "POSITION": 1, "NORMAL": 2}, "indices": 3, "material": 0}]}],
            "materials": [{"name": material, "doubleSided": True, "pbrMetallicRoughness": {"metallicFactor": 0}}],
            "accessors": [
                {"bufferView": 0, "componentType": 5126, "count": count, "type": "VEC4" if material == "Grass" else "VEC3"},
                {"bufferView": 1, "componentType": 5126, "count": count, "type": "VEC3",
                 "min": positions.min(0).tolist(), "max": positions.max(0).tolist()},
                {"bufferView": 2, "componentType": 5126, "count": count, "type": "VEC3"},
                {"bufferView": 3, "componentType": 5123, "count": int(indices.size), "type": "SCALAR"},
            ],
            "bufferViews": [view(0, 34962), view(1, 34962), view(2, 34962), view(3, 34963)],
            "buffers": [{"byteLength": int(offsets[-1])}],
        }
        text = json.dumps(gltf, separators=(",", ":")).encode()
        text += b" " * (-len(text) % 4)
        binary = b"".join(chunks)
        glb = struct.pack("<III", 0x46546C67, 2, 28 + len(text) + len(binary))
        glb += struct.pack("<II", len(text), 0x4E4F534A) + text + struct.pack("<II", len(binary), 0x004E4942) + binary
        (OUT / f"{name}.glb").write_bytes(glb)
        print(f"{name}: {len(indices)} triangles, {count} vertices, height {positions[:, 1].max():.2f}")


def stalk_path(root, heading, height, lean, steps=3):
    out = np.array([np.cos(heading), 0, np.sin(heading)])
    return [np.array(root) + out * lean * height * (i / steps) ** 2 + np.array([0, height * i / steps, 0]) for i in range(steps + 1)]


def reeds():
    """Five stalks, three of them with a brown cattail and a thin spike above it, and long blades around them."""
    random, mesh = np.random.default_rng(7), Mesh()
    for i in range(5):
        heading = i * 2 * np.pi / 5 + random.uniform(-0.4, 0.4)
        root = (0.16 * np.cos(heading), 0, 0.16 * np.sin(heading))
        height, lean = random.uniform(1.9, 2.5), random.uniform(0.03, 0.1)
        path = stalk_path(root, heading, height, lean)
        mesh.tube(path, [0.022, 0.02, 0.017, 0.013], 3)
        if i % 2 == 0:  # cattail: a thick brown cylinder below the top of the stalk
            direction = (path[3] - path[2]) / np.linalg.norm(path[3] - path[2])
            base = path[3] - direction * 0.12
            mesh.tube([base - direction * 0.42, base - direction * 0.37, base - direction * 0.05, base], [0, 0.055, 0.055, 0], 5, head=True)
            mesh.tube([path[3], path[3] + direction * 0.22], [0.012, 0], 3)
    for i in range(7):
        heading = i * 2 * np.pi / 7 + random.uniform(-0.3, 0.3)
        radius = random.uniform(0.05, 0.22)
        mesh.blade((radius * np.cos(heading), 0, radius * np.sin(heading)), heading, random.uniform(1.2, 1.9), random.uniform(0.07, 0.1), random.uniform(0.15, 0.4))
    mesh.write("Grass_Reed")


def ears():
    """A tuft of blades with nine thin stalks standing out of it, each ending in a nodding ear."""
    random, mesh = np.random.default_rng(11), Mesh()
    for i in range(9):
        heading = i * 2 * np.pi / 9 + random.uniform(-0.3, 0.3)
        radius = random.uniform(0.03, 0.2)
        root = (radius * np.cos(heading), 0, radius * np.sin(heading))
        height, lean = random.uniform(1.05, 1.55), random.uniform(0.12, 0.3)
        path = stalk_path(root, heading, height, lean, steps=2)
        mesh.tube(path, [0.024, 0.02, 0.015], 3)
        direction = path[2] - path[1]
        direction = direction / np.linalg.norm(direction) + np.array([np.cos(heading), -0.5, np.sin(heading)]) * 0.5  # the ear nods outwards
        direction /= np.linalg.norm(direction)
        mesh.tube([path[2], path[2] + direction * 0.12, path[2] + direction * 0.36], [0, 0.05, 0], 4, head=True)
    for i in range(10):
        heading = i * 2 * np.pi / 10 + random.uniform(-0.4, 0.4)
        radius = random.uniform(0.04, 0.22)
        mesh.blade((radius * np.cos(heading), 0, radius * np.sin(heading)), heading, random.uniform(0.7, 1.2), random.uniform(0.08, 0.11), random.uniform(0.25, 0.55))
    mesh.write("Grass_Ears")


def mushroom(mesh, random, x, z, height, cap, stem, colours, dots=0):
    """One mushroom at (x, z): a stem that leans a little, a domed cap with a pale underside, and white dots if asked.
    cap, stem: radii; colours: (cap, underside, stem, dots)."""
    lean = np.array([random.uniform(-0.12, 0.12), 0, random.uniform(-0.12, 0.12)]) * height
    foot, top = np.array([x, 0, z]), np.array([x, height, z]) + lean
    mesh.tube([foot - [0, 0.02, 0], foot + (top - foot) * 0.3, top], [stem * 1.35, stem * 1.1, stem * 0.8], 6, colour=colours[2])
    dome = cap * 0.85
    profile = [(1.0, 0.0), (0.93, 0.3), (0.68, 0.72), (0.0, 1.0)]  # radius and height of the dome's rings, as shares
    mesh.tube([top - [0, 0.012, 0], top], [stem, cap], 8, colour=colours[1])
    mesh.tube([top + [0, share * dome, 0] for _, share in profile], [radius * cap for radius, _ in profile], 8, colour=colours[0])
    for _ in range(dots):  # small white warts sitting on the cap
        level, angle = random.uniform(0.05, 0.8), random.uniform(0, 2 * np.pi)
        radius = np.interp(level, [share for _, share in profile], [radius for radius, _ in profile]) * cap
        centre = top + [np.cos(angle) * radius, level * dome, np.sin(angle) * radius]
        outwards = np.array([np.cos(angle) * (1 - level), 0.4 + level, np.sin(angle) * (1 - level)])
        outwards /= np.linalg.norm(outwards)
        size = cap * random.uniform(0.1, 0.17)
        mesh.tube([centre, centre + outwards * size * 0.5], [size, 0], 4, colour=colours[3])


def fly_agarics():
    """Three fly agarics of different ages: red caps with white warts, near-white stems."""
    random, mesh = np.random.default_rng(3), Mesh()
    colours = (0xc62a1e, 0xf1e9d6, 0xf4eee0, 0xfffaf0)
    mushroom(mesh, random, 0, 0, 0.42, 0.2, 0.035, colours, dots=9)
    mushroom(mesh, random, 0.26, 0.1, 0.24, 0.12, 0.028, colours, dots=6)
    mushroom(mesh, random, -0.12, 0.24, 0.13, 0.065, 0.022, colours, dots=4)
    mesh.write("Mushroom_FlyAgaric", "Mushroom")


def boletes():
    """Two boletes: thick beige stems, brown caps."""
    random, mesh = np.random.default_rng(5), Mesh()
    colours = (0x80502a, 0xd8c690, 0xdcc8a0, 0)
    mushroom(mesh, random, 0, 0, 0.3, 0.19, 0.06, colours)
    mushroom(mesh, random, 0.24, -0.12, 0.17, 0.11, 0.045, colours)
    mesh.write("Mushroom_Bolete", "Mushroom")


if __name__ == "__main__":
    reeds()
    ears()
    fly_agarics()
    boletes()
