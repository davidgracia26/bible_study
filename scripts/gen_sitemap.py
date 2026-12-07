"""Generate sitemap.xml and robots.txt from data/manifest.json."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = "https://davidgracia26.github.io/bible_study"


def main():
    ids = [w["id"] for w in json.loads((ROOT / "data/manifest.json").read_text(encoding="utf-8"))["weeks"]]
    urls = [f"{BASE}/"] + [f"{BASE}/s/{i}.html" for i in ids]
    xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "".join(f"  <url><loc>{u}</loc></url>\n" for u in urls)
        + "</urlset>\n"
    )
    (ROOT / "sitemap.xml").write_text(xml, encoding="utf-8", newline="\n")
    (ROOT / "robots.txt").write_text(
        f"User-agent: *\nAllow: /\nSitemap: {BASE}/sitemap.xml\n", encoding="utf-8", newline="\n"
    )
    print(f"wrote sitemap.xml ({len(urls)} urls) and robots.txt")


if __name__ == "__main__":
    main()
