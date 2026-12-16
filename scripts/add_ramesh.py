"""Sharpen the Ramesh job photos and add them to the gallery by type.

Small photos are upscaled with Real-ESRGAN. Larger ones are sharpened in place.
Existing brochure photos are left as they are.
"""
import hashlib
import json
import subprocess
from pathlib import Path

from PIL import Image, ImageEnhance, ImageFilter, ImageOps, ImageStat

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(r"c:\Users\arsab\OneDrive\Desktop\ramesh railing")
GALLERY = ROOT / "assets" / "img" / "gallery"
CATALOG = ROOT / "catalog" / "img"
ESR_IN = ROOT / "tools" / "ramesh-in"
ESR_OUT = ROOT / "tools" / "ramesh-out"
ESRGAN = ROOT / "tools" / "esrgan" / "realesrgan-ncnn-vulkan.exe"
GALLERY_JS = ROOT / "js" / "gallery.js"

ALT = {
    "stair": "Stainless steel staircase railing by Mahadev Steel, Bangalore",
    "balcony": "Glass balcony railing by Mahadev Steel, Bangalore",
    "gates": "Stainless steel main gate by Mahadev Steel, Bangalore",
    "wood": "Wood finish stainless steel railing by Mahadev Steel, Bangalore",
    "nameplates": "Stainless steel name plate by Mahadev Steel, Bangalore",
    "grills": "Stainless steel safety door by Mahadev Steel, Bangalore",
}
FOCUS = ["center", "left", "right", "top"]

# Indexes in the sorted "images" folder. Blank frames are omitted.
MIXED = {}
for i in (0, 1, 5, 6, 7, 11, 12, 13, 14, 15, 16, 23, 24, 27, 28, 31, 34, 37, 38, 39, 41, 45, 46, 47, 48, 49, 51, 53, 54, 56, 57, 59, 60, 61, 62, 63, 64, 68, 72, 73, 75, 77, 78, 79):
    MIXED[i] = "gates"
for i in (2, 4, 8, 18, 26, 30, 42, 43, 44, 50, 52, 55, 66, 74):
    MIXED[i] = "balcony"
for i in (9, 10, 17, 19, 25, 29, 35, 36, 58, 67, 69, 71):
    MIXED[i] = "stair"
for i in (20, 21, 33, 65, 70):
    MIXED[i] = "nameplates"
MIXED[32] = "wood"
MIXED[76] = "grills"


def photos():
    groups = {
        "balcony": sorted((SRC / "balcony glass").glob("*.jpeg")),
        "gates": sorted((SRC / "main gate").glob("*.jpeg")),
        "nameplates": sorted((SRC / "name board").glob("*.jpeg")),
        "stair": sorted((SRC / "staircases").glob("*.jpeg")),
    }
    mixed = sorted(p for p in (SRC / "images").iterdir() if p.suffix.lower() in {".jpg", ".jpeg"})
    missing = [i for i in range(len(mixed)) if i not in MIXED and i not in {3, 22, 40}]
    if missing:
        raise SystemExit(f"unclassified mixed photos: {missing}")
    for i, path in enumerate(mixed):
        if i in MIXED:
            groups.setdefault(MIXED[i], []).append(path)
    return groups


def too_dark(im):
    return sum(ImageStat.Stat(im).mean) < 45


def finish(im):
    im = ImageEnhance.Contrast(im).enhance(1.06)
    im = ImageEnhance.Color(im).enhance(1.04)
    im = ImageEnhance.Sharpness(im).enhance(1.25)
    return im.filter(ImageFilter.UnsharpMask(radius=1.3, percent=70, threshold=2))


def main():
    groups = photos()
    GALLERY.mkdir(parents=True, exist_ok=True)
    CATALOG.mkdir(parents=True, exist_ok=True)
    ESR_IN.mkdir(parents=True, exist_ok=True)
    for old in ESR_IN.glob("*.png"):
        old.unlink()
    seen = set()
    small = []
    ready = []
    skipped = 0
    for cat, files in groups.items():
        n = 0
        for path in files:
            digest = hashlib.md5(path.read_bytes()).hexdigest()
            if digest in seen:
                skipped += 1
                continue
            seen.add(digest)
            im = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
            if too_dark(im):
                skipped += 1
                continue
            n += 1
            pid = f"{ {'stair':'rs','balcony':'rb','gates':'rg','wood':'rw','nameplates':'rn','grills':'rd'}[cat] }{n:02d}"
            if max(im.size) < 1100:
                im.thumbnail((640, 640), Image.Resampling.LANCZOS)
                im.save(ESR_IN / f"{pid}.png")
                small.append((pid, cat))
            else:
                im = finish(im)
                im.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
                ready.append((pid, cat, im))
    print("sharpened", len(ready), "queued for upscale", len(small), "skipped", skipped)

    if small:
        ESR_OUT.mkdir(parents=True, exist_ok=True)
        for old in ESR_OUT.glob("*.png"):
            old.unlink()
        subprocess.run(
            [str(ESRGAN), "-i", str(ESR_IN), "-o", str(ESR_OUT), "-n", "realesrgan-x4plus", "-s", "4", "-f", "png"],
            check=True,
        )
        for pid, cat in small:
            im = finish(Image.open(ESR_OUT / f"{pid}.png").convert("RGB"))
            im.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
            ready.append((pid, cat, im))

    raw = GALLERY_JS.read_text(encoding="utf-8")
    data = json.loads(raw.split("=", 1)[1].strip().rstrip(";"))
    data["photos"] = [p for p in data["photos"] if not str(p["id"]).startswith("r")]
    data["categories"]["nameplates"] = "Name Plates"
    for i, (pid, cat, im) in enumerate(ready):
        im.save(GALLERY / f"{pid}.webp", "WEBP", quality=86, method=6)
        small_im = im.copy()
        small_im.thumbnail((1200, 1200), Image.Resampling.LANCZOS)
        small_im.save(CATALOG / f"{pid}.jpg", "JPEG", quality=88, optimize=True, progressive=True)
        w, h = im.size
        data["photos"].append({
            "id": pid,
            "cat": cat,
            "alt": ALT[cat],
            "src": f"assets/img/gallery/{pid}.webp",
            "w": w,
            "h": h,
            "shape": "wide" if w / h > 1.25 else "tall",
            "focus": FOCUS[i % len(FOCUS)],
        })
    GALLERY_JS.write_text("window.GALLERY = " + json.dumps(data, indent=1, ensure_ascii=False) + ";\n", encoding="utf-8")
    from collections import Counter
    counts = Counter(p["cat"] for p in data["photos"] if str(p["id"]).startswith("r"))
    print("added", dict(counts), "total", sum(counts.values()))


if __name__ == "__main__":
    main()
