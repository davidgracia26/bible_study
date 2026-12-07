"""Rewrite ?v=<hash> on local css/js references in the root HTML files so edited assets bust browser caches."""
import hashlib
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REF = re.compile(r'((?:href|src)="((?:css|js)/[\w.-]+\.(?:css|js)))\?v=[\w.-]+"')


def digest(path):
    return hashlib.sha1(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest()[:8]


def main():
    changed = 0
    for page in sorted(ROOT.glob("*.html")):
        with open(page, encoding="utf-8", newline="") as f:
            text = f.read()
        out = REF.sub(lambda m: f'{m.group(1).rsplit("?", 1)[0]}?v={digest(ROOT / m.group(2))}"', text)
        if out != text:
            with open(page, "w", encoding="utf-8", newline="") as f:
                f.write(out)
            changed += 1
    print(f"stamped {changed} pages")


if __name__ == "__main__":
    main()
