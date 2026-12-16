"""Prepare crops for AI upscaling and export the upscaled results for the web.

  python scripts/images.py prep   -> tools/esr-in/*.png (sized for a 4x upscale)
  python scripts/images.py post   -> assets/img/gallery/*.webp, hero/*.webp, js/gallery.js

New photos dropped into source-photos/new/<category>/ are picked up too.
Category folder names: stair, glass, balcony, wood, gates, grills, partitions, fittings.
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent.parent
CROPS = ROOT / "tools" / "crops"
NEW = ROOT / "source-photos" / "new"
ESR_IN = ROOT / "tools" / "esr-in"
ESR_OUT = ROOT / "tools" / "esr-out"
GALLERY = ROOT / "assets" / "img" / "gallery"
HERO = ROOT / "assets" / "img" / "hero"
CATALOG_IMG = ROOT / "catalog" / "img"

MAX_INPUT = 520
MAX_WEB = 1600
CATALOG_MAX = 1200
HERO_IDS = ["c1", "02", "18", "25", "19"]

CATEGORIES = {
    "stair": "SS Stair Railings",
    "glass": "Glass Railings",
    "balcony": "Balcony Railings",
    "wood": "Wood Finish Railings",
    "gates": "SS Gates",
    "grills": "Grills and Doors",
    "partitions": "Partitions and Decor",
    "fittings": "Fittings and Materials",
    "nameplates": "Name Plates",
}

FOCUS = ["center", "left", "right", "top"]


def sources():
    tiles = json.loads((ROOT / "scripts" / "tiles.json").read_text(encoding="utf-8"))
    items = [dict(t, src=CROPS / f"{t['id']}.png") for t in tiles]
    if NEW.exists():
        for cat_dir in sorted(p for p in NEW.iterdir() if p.is_dir() and p.name in CATEGORIES):
            for f in sorted(cat_dir.iterdir()):
                if f.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}:
                    items.append({
                        "id": f"n-{cat_dir.name}-{f.stem}".replace(" ", "-").lower(),
                        "cat": cat_dir.name,
                        "alt": f"{CATEGORIES[cat_dir.name]} by Mahadev Steel, Bangalore",
                        "src": f,
                    })
    return items


def prep():
    ESR_IN.mkdir(parents=True, exist_ok=True)
    for it in sources():
        im = ImageOps.exif_transpose(Image.open(it["src"])).convert("RGB")
        im.thumbnail((MAX_INPUT, MAX_INPUT), Image.LANCZOS)
        im.save(ESR_IN / f"{it['id']}.png")
    print("prepared", len(list(ESR_IN.glob("*.png"))))


def post():
    GALLERY.mkdir(parents=True, exist_ok=True)
    HERO.mkdir(parents=True, exist_ok=True)
    CATALOG_IMG.mkdir(parents=True, exist_ok=True)
    manifest = []
    for i, it in enumerate(sources()):
        up = ESR_OUT / f"{it['id']}.png"
        im = Image.open(up if up.exists() else it["src"]).convert("RGB")
        im.thumbnail((MAX_WEB, MAX_WEB), Image.LANCZOS)
        im = im.filter(ImageFilter.UnsharpMask(radius=1.2, percent=40, threshold=3))
        im.save(GALLERY / f"{it['id']}.webp", "WEBP", quality=82, method=6)
        w, h = im.size
        landscape = w / h > 1.25
        manifest.append({
            "id": it["id"],
            "cat": it["cat"],
            "alt": it["alt"],
            "src": f"assets/img/gallery/{it['id']}.webp",
            "w": w,
            "h": h,
            "shape": "wide" if landscape else "tall",
            "focus": FOCUS[i % len(FOCUS)],
        })
        small = im.copy()
        small.thumbnail((CATALOG_MAX, CATALOG_MAX), Image.LANCZOS)
        small.save(CATALOG_IMG / f"{it['id']}.jpg", "JPEG", quality=84, optimize=True, progressive=True)
        if it["id"] in HERO_IDS:
            im.save(HERO / f"{it['id']}.webp", "WEBP", quality=84, method=6)
    data = {"categories": CATEGORIES, "photos": manifest}
    (ROOT / "js" / "gallery.js").write_text(
        "window.GALLERY = " + json.dumps(data, indent=1, ensure_ascii=False) + ";\n", encoding="utf-8"
    )
    print("exported", len(manifest))


if __name__ == "__main__":
    {"prep": prep, "post": post}[sys.argv[1]]()
