"""Render the SF6 Tracker app icon (win-rate ring) to .ico, favicon and rail asset.

    .venv\\Scripts\\python scripts\\make_icon.py

Draws the same geometry as packaging/icon/icon.svg with Pillow. Each output size is
drawn at that size (4x supersampled for smooth edges), not shrunk from the 256 px
image, so the ring stays crisp at 16-24 px. The outputs are committed; rerun this
only when the artwork changes. Needs Pillow (in the backend `dev` extras).
"""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ICO = ROOT / "packaging" / "icon" / "sf6_tracker.ico"
FAVICON = ROOT / "frontend" / "public" / "favicon.png"
SVG = ROOT / "packaging" / "icon" / "icon.svg"
RAIL_SVG = ROOT / "frontend" / "src" / "assets" / "app-icon.svg"  # copy of SVG for the rail

SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256]
SUPERSAMPLE = 4

TILE = "#13141a"
TILE_EDGE = "#262833"
YOU = "#3d8bff"  # wins
THEM = "#ff4057"  # losses
WIN_FRACTION = 139 / 214  # matches stroke-dasharray in icon.svg


def draw(size: int) -> Image.Image:
    """One icon image at `size` px, in the 128-unit geometry of icon.svg."""
    big = size * SUPERSAMPLE
    u = big / 128  # px per SVG unit
    small = size <= 24
    # At tiny sizes drop the tile edge and thicken the ring so it still reads.
    radius, stroke, edge = (38, 22, 0) if small else (34, 16, 4)

    img = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    inset = (edge / 2) * u
    d.rounded_rectangle(
        (inset, inset, big - 1 - inset, big - 1 - inset),
        radius=28 * u,
        fill=TILE,
        outline=TILE_EDGE if edge else None,
        width=round(edge * u) if edge else 0,
    )
    c = 64 * u
    outer = (radius + stroke / 2) * u
    box = (c - outer, c - outer, c + outer, c + outer)
    width = round(stroke * u)
    d.ellipse(box, outline=THEM, width=width)
    # Pillow angles run clockwise from 3 o'clock; start at 12 o'clock like the SVG.
    d.arc(box, start=-90, end=-90 + 360 * WIN_FRACTION, fill=YOU, width=width)
    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    images = {s: draw(s) for s in SIZES}
    ICO.parent.mkdir(parents=True, exist_ok=True)
    largest = images[SIZES[-1]]
    largest.save(
        ICO,
        format="ICO",
        sizes=[(s, s) for s in SIZES],
        append_images=[images[s] for s in SIZES[:-1]],
    )
    FAVICON.parent.mkdir(parents=True, exist_ok=True)
    images[64].save(FAVICON, format="PNG")
    RAIL_SVG.parent.mkdir(parents=True, exist_ok=True)
    RAIL_SVG.write_bytes(SVG.read_bytes())
    print(f"wrote {ICO.relative_to(ROOT)} ({len(SIZES)} sizes) {FAVICON.relative_to(ROOT)} and {RAIL_SVG.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
