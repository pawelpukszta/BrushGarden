#!/usr/bin/env python3
"""Convert the raw Quaternius glTF pack (models/glTF) into web-ready assets.

Output (assets/models):
  <Name>.glb   geometry packed into one binary file per model
  <Tex>.webp   textures, shared between models, max 1024 px

Normal maps are dropped on purpose: the game uses a stylized Lambert look.
Textures stay external so the browser downloads each one only once.
Grass and flowers keep half their triangles (GDD D26): they fill most of a garden, and at half they
look the same while the GPU time falls by 3 to 5 ms on an integrated GPU.

Usage: python tools/build_assets.py        (requires: pip install pillow numpy meshoptimizer)
"""
import json, struct, sys
from pathlib import Path
import meshoptimizer
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "models" / "glTF"
OUT = ROOT / "assets" / "models"
MAX_TEX = 1024
SIMPLIFIED = ("Grass_", "Flower_")  # models whose triangles are halved
SIMPLIFY_RATIO = 0.5
INDEX_TYPES = {5123: np.uint16, 5125: np.uint32}


def pad(data: bytes, fill: bytes) -> bytes:
    return data + fill * (-len(data) % 4)


def accessor_array(g: dict, binary: bytes, index: int, dtype, width: int) -> np.ndarray:
    accessor = g["accessors"][index]
    view = g["bufferViews"][accessor["bufferView"]]
    item = np.dtype(dtype).itemsize
    stride = view.get("byteStride") or item * width
    start = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
    rows = [np.frombuffer(binary, dtype, width, start + i * stride) for i in range(accessor["count"])]
    return np.array(rows, dtype=dtype)


def simplify(g: dict, binary: bytearray) -> None:
    """Halve the triangles of every primitive by rewriting its index buffer in place.
    Vertices stay as they are, so the model's height, wind and leaf groups do not change."""
    for mesh in g["meshes"]:
        for primitive in mesh["primitives"]:
            accessor = g["accessors"][primitive["indices"]]
            index_type = INDEX_TYPES[accessor["componentType"]]
            indices = accessor_array(g, binary, primitive["indices"], index_type, 1).ravel().astype(np.uint32)
            positions = accessor_array(g, binary, primitive["attributes"]["POSITION"], np.float32, 3)
            target = max(3, int(len(indices) * SIMPLIFY_RATIO) // 3 * 3)
            result = np.zeros(len(indices), dtype=np.uint32)
            count = meshoptimizer.simplify(result, indices, positions, target_index_count=target, target_error=0.2)
            assert 0 < count <= len(indices), f"simplify returned {count} indices"
            simplified = result[:count].astype(index_type).tobytes()
            # shortcut: the shorter list overwrites the old one and its tail stays in the file as dead bytes
            # (a few kB per model); compact the buffer if download size ever matters.
            start = g["bufferViews"][accessor["bufferView"]].get("byteOffset", 0) + accessor.get("byteOffset", 0)
            binary[start:start + len(simplified)] = simplified
            accessor["count"] = int(count)


def convert_model(path: Path, used_textures: set) -> None:
    g = json.loads(path.read_text())
    assert len(g["buffers"]) == 1, f"{path.name}: expected a single buffer"
    binary = bytearray((path.parent / g["buffers"][0]["uri"]).read_bytes())
    if path.stem.startswith(SIMPLIFIED):
        simplify(g, binary)

    # Keep only base colour textures and point them at the shared .webp files.
    images = []
    for mat in g.get("materials", []):
        mat.pop("normalTexture", None)
        tex = mat.get("pbrMetallicRoughness", {}).get("baseColorTexture")
        if tex:
            name = Path(g["images"][g["textures"][tex["index"]]["source"]]["uri"]).stem
            if name not in images:
                images.append(name)
            tex["index"] = images.index(name)
            used_textures.add(name)
    # shortcut: plain .webp URIs instead of EXT_texture_webp; three.js loads them fine,
    # add the extension if strict glTF validators ever matter.
    g["images"] = [{"uri": f"{n}.webp", "mimeType": "image/webp"} for n in images]
    g["textures"] = [{"sampler": 0, "source": i} for i in range(len(images))]
    g["buffers"] = [{"byteLength": len(binary)}]

    js = pad(json.dumps(g, separators=(",", ":")).encode(), b" ")
    bn = pad(binary, b"\0")
    glb = struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(js) + 8 + len(bn))
    glb += struct.pack("<I4s", len(js), b"JSON") + js
    glb += struct.pack("<I4s", len(bn), b"BIN\0") + bn
    (OUT / f"{path.stem}.glb").write_bytes(glb)


def main() -> None:
    if not SRC.is_dir():
        sys.exit(f"Missing {SRC}. Unpack the Quaternius Stylized Nature MegaKit into models/.")
    OUT.mkdir(parents=True, exist_ok=True)
    used = set()
    models = sorted(SRC.glob("*.gltf"))
    for p in models:
        convert_model(p, used)
    for name in sorted(used):
        im = Image.open(SRC / f"{name}.png")
        im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
        im.thumbnail((MAX_TEX, MAX_TEX), Image.LANCZOS)
        im.save(OUT / f"{name}.webp", quality=88, method=6, exact=True)
    total = sum(f.stat().st_size for f in OUT.iterdir())
    print(f"{len(models)} models, {len(used)} textures -> {OUT} ({total / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
