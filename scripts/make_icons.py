"""Render PWA icons from img/favicon.svg. Run: uv run --with playwright python scripts/make_icons.py"""
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
GLYPH = '<path d="M10 20c8-3 16-2 22 3v25c-6-5-14-6-22-3zM54 20c-8-3-16-2-22 3v25c6-5 14-6 22-3z" fill="#e87517"/>'
ICONS = {
    "icon-192.png": (192, '<rect width="64" height="64" rx="14" fill="#000"/>' + GLYPH),
    "icon-512.png": (512, '<rect width="64" height="64" rx="14" fill="#000"/>' + GLYPH),
    "icon-512-maskable.png": (512, '<rect width="64" height="64" fill="#000"/><g transform="translate(12.8 12.8) scale(.6)">' + GLYPH + "</g>"),
}

with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    for name, (size, body) in ICONS.items():
        pg = b.new_page(viewport={"width": size, "height": size})
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="{size}" height="{size}">{body}</svg>'
        pg.set_content(f'<body style="margin:0;background:transparent">{svg}</body>')
        pg.screenshot(path=str(ROOT / "img" / name), omit_background=True)
    b.close()
print("wrote", ", ".join(ICONS))
