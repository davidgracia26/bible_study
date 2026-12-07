"""Generate sitemap.xml and robots.txt from data/manifest.json."""
from common import BASE, ROOT, week_ids


def main():
    urls = [f"{BASE}/"] + [f"{BASE}/s/{i}.html" for i in week_ids()]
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
