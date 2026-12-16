"""Flatten brochure page photos and cut out every project tile.

Usage:
  python scripts/crop_tiles.py flatten   -> writes tools/flat/pageN.jpg for checking
  python scripts/crop_tiles.py crop      -> writes tools/crops/<id>.png
Corner points are in 576x1024 preview coordinates (TL, TR, BR, BL) and are
scaled to the real photo size.
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "source-photos" / "brochure"
FLAT = ROOT / "tools" / "flat"
CROPS = ROOT / "tools" / "crops"

PAGES = {
    "page1": [(46, 188), (518, 172), (526, 842), (10, 822)],
    "page2": [(52, 190), (510, 188), (512, 852), (10, 822)],
    "page3": [(72, 198), (524, 196), (540, 858), (44, 842)],
    "page4": [(72, 132), (530, 128), (548, 795), (40, 790)],
    "page5": [(48, 178), (514, 178), (546, 838), (30, 830)],
    "page6": [(96, 238), (504, 234), (548, 825), (70, 825)],
    "page7": [(36, 200), (522, 190), (522, 848), (20, 832)],
    "page8": [(68, 186), (522, 186), (528, 836), (28, 820)],
}

FLAT_W = 1000
FLAT_H = 1420


def flatten(name):
    img = cv2.imread(str(SRC / f"{name}.jpg"))
    h, w = img.shape[:2]
    sx, sy = w / 576, h / 1024
    src = np.float32([(x * sx, y * sy) for x, y in PAGES[name]])
    ow = 1600 if w > 1000 else 480
    oh = int(ow * FLAT_H / FLAT_W)
    dst = np.float32([(0, 0), (ow, 0), (ow, oh), (0, oh)])
    m = cv2.getPerspectiveTransform(src, dst)
    return cv2.warpPerspective(img, m, (ow, oh), flags=cv2.INTER_CUBIC)


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "flatten"
    if mode == "flatten":
        FLAT.mkdir(parents=True, exist_ok=True)
        for name in PAGES:
            cv2.imwrite(str(FLAT / f"{name}.jpg"), flatten(name), [cv2.IMWRITE_JPEG_QUALITY, 95])
        return
    tiles = json.loads((ROOT / "scripts" / "tiles.json").read_text())
    CROPS.mkdir(parents=True, exist_ok=True)
    cache = {}
    for t in tiles:
        page = t["page"]
        if page not in cache:
            cache[page] = flatten(page)
        img = cache[page]
        h, w = img.shape[:2]
        if "mask" in t:
            mx0, my0, mx1, my1 = t["mask"]
            mask = np.zeros((h, w), np.uint8)
            mask[int(my0 * h):int(my1 * h), int(mx0 * w):int(mx1 * w)] = 255
            img = cv2.inpaint(img, mask, 9, cv2.INPAINT_TELEA)
        x0, y0, x1, y1 = t["box"]
        crop = img[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)]
        cv2.imwrite(str(CROPS / f"{t['id']}.png"), crop)
    print(f"cropped {len(tiles)} tiles")


if __name__ == "__main__":
    main()
