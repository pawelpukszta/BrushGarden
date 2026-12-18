#!/usr/bin/env python3
"""Convert the raw Quaternius glTF pack (models/glTF) into web-ready assets.

Output (assets/models):
  <Name>.glb   geometry packed into one binary file per model
  <Tex>.webp   textures, shared between models, max 1024 px

Normal maps are dropped on purpose: the game uses a stylized Lambert look.
Textures stay external so the browser downloads each one only once.

Usage: python tools/build_assets.py        (requires: pip install pillow)
"""
import json, struct, sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "models" / "glTF"
OUT = ROOT / "assets" / "models"
MAX_TEX = 1024


def pad(data: bytes, fill: bytes) -> bytes:
    return data + fill * (-len(data) % 4)


def convert_model(path: Path, used_textures: set) -> None:
    g = json.loads(path.read_text())
    assert len(g["buffers"]) == 1, f"{path.name}: expected a single buffer"
    binary = (path.parent / g["buffers"][0]["uri"]).read_bytes()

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
