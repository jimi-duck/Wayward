#!/usr/bin/env python3
"""Wayward Race's pictures (docs/RACE.md "Pictures"): from the image generator's PNGs to src/art/race/*.webp.

    python3 tools/race-art.py <zip or folder of race__*.png>

Names as the brief has them (/mnt/project-files/race-standalone/LOVABLE-PROMPT.md): race__title.png,
race__track-kellern.png and so on. Each is sized for its screen (twice what the screen draws):
  title, load-*, results      1920 x 1080  full-bleed backdrops
  mode-*, track-*             1280 x 720   the title's rows and the track cards
  cup-*, trophy-*              512 x 512   cast metal on black: the black becomes see-through
Needs Pillow.
"""
import io, sys, zipfile
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'src' / 'art' / 'race'


def size_of(name: str) -> tuple[int, int, bool]:
    """The size to write and whether the black is keyed out."""
    if name in ('title', 'results') or name.startswith('load-'):
        return 1920, 1080, False
    if name.startswith(('cup-', 'trophy-')):
        return 512, 512, True
    return 1280, 720, False


def keyed(im: Image.Image) -> Image.Image:
    """An object lit on pure black, cut out: the black joined to the edge of the picture goes, and any big black hole
    in it (with a soft edge, and a faint glow kept as a glow); the small dark shadows inside the object stay solid."""
    rgb = im.convert('RGB')
    w, h = rgb.size
    lum = rgb.convert('L')
    mask = lum.point(lambda v: 255 if v > 10 else 0)
    # the background: the dark joined to the border, filled from points round the edge
    for x, y in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1), (w // 2, 0), (w // 2, h - 1), (0, h // 2), (w - 1, h // 2)]:
        if mask.getpixel((x, y)) == 0:
            ImageDraw.floodfill(mask, (x, y), 128, thresh=0)
    # and any big dark hole inside it (a ring's middle): the black there is background too, a small one is a shadow
    for y in range(0, h, 12):
        for x in range(0, w, 12):
            if mask.getpixel((x, y)) != 0:
                continue
            ImageDraw.floodfill(mask, (x, y), 64, thresh=0)
            big = mask.histogram()[64] > w * h * 0.004
            mask = mask.point(lambda v, b=big: (128 if b else 1) if v == 64 else v)
    solid = mask.point(lambda v: 0 if v == 128 else 255).filter(ImageFilter.GaussianBlur(1.2))
    glow = lum.point(lambda v: min(255, v * 12))
    alpha = ImageChops.lighter(solid, glow)
    out = rgb.convert('RGBA')
    out.putalpha(alpha)
    return out


def prep(name: str, data: bytes) -> Path:
    w, h, key = size_of(name)
    im = Image.open(io.BytesIO(data))
    im = ImageOps.fit(im.convert('RGB'), (w, h), Image.LANCZOS, centering=(0.5, 0.5))
    if key:
        im = keyed(im)
    OUT.mkdir(parents=True, exist_ok=True)
    dest = OUT / f'{name}.webp'
    im.save(dest, 'WEBP', quality=88 if key else 80, method=6)
    return dest


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    src = Path(sys.argv[1])
    files: list[tuple[str, bytes]] = []
    if src.suffix == '.zip':
        with zipfile.ZipFile(src) as z:
            files = [(Path(i.filename).name, z.read(i)) for i in z.infolist() if not i.is_dir()]
    else:
        files = [(p.name, p.read_bytes()) for p in sorted(src.iterdir()) if p.is_file()]
    done = 0
    for fname, data in files:
        stem = Path(fname).stem
        if not stem.startswith('race__') or Path(fname).suffix.lower() not in ('.png', '.jpg', '.jpeg', '.webp'):
            continue
        dest = prep(stem[len('race__'):], data)
        done += 1
        print(f'{dest.relative_to(ROOT)}  {dest.stat().st_size // 1024} KB')
    print(f'{done} pictures')


if __name__ == '__main__':
    main()
