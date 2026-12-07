"""Generate data/index.json and data/index.<lang>.json (landing card fields per week) from data/manifest.json."""
import json
import re

from common import DATA, load, week_ids


def card(wid, code):
    path = DATA / wid / (f"{wid}.json" if code == "en" else f"{wid}.{code}.json")
    if not path.exists():
        path = DATA / wid / f"{wid}.json"
    m = load(path)["meta"]
    return {
        "id": wid,
        "date": m.get("date"),
        "series": m.get("series"),
        "title": re.sub(r":\s*$", "", m.get("title") or ""),
        "subtitle": m.get("titleHighlight"),
    }


def main():
    ids = week_ids()
    codes = [l["code"] for l in load(DATA / "languages.json")["languages"]]
    keep = set()
    for code in dict.fromkeys(["en", *codes]):
        name = "index.json" if code == "en" else f"index.{code}.json"
        (DATA / name).write_text(
            json.dumps({"weeks": [card(i, code) for i in ids]}, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
            newline="\n",
        )
        keep.add(name)
    for f in DATA.glob("index*.json"):
        if f.name not in keep:
            f.unlink()
    print(f"wrote {len(keep)} index files")


if __name__ == "__main__":
    main()
