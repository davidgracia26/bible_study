"""Validate manifest, week JSON structure, translation parity, and question/summary style. Exit 1 on errors."""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
WEEK_ID = re.compile(r"^\d{1,2}_\d{1,2}_\d{2}$")
TOP_KEYS = {"meta", "sections", "questions", "passages", "scholars", "prayer"}
STYLE_FROM = "10_4_26"
META_KEYS = {"date", "series", "title", "titleHighlight", "eyebrow", "footer"}


def words(s):
    return len(re.findall(r"\w+", re.sub(r"<[^>]+>", " ", re.sub(r"&\w+;", "", s or ""))))


def plain(s):
    return re.sub(r"<[^>]+>", "", s or "")


def load(path, errors):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        errors.append(f"{path.relative_to(ROOT)}: {e}")


def check_structure(wid, d, errors):
    missing = TOP_KEYS - d.keys()
    if missing:
        errors.append(f"{wid}: missing keys {sorted(missing)}")
        return
    miss_meta = META_KEYS - d["meta"].keys()
    if miss_meta:
        errors.append(f"{wid}: meta missing {sorted(miss_meta)}")
    for q in d["questions"]:
        n = q.get("n")
        if not 0 <= q.get("section", -1) < len(d["sections"]):
            errors.append(f"{wid} Q{n}: section out of range")
        for p in q.get("passages", []):
            if p not in d["passages"]:
                errors.append(f"{wid} Q{n}: unknown passage '{p}'")
        for s in q.get("scholars", []):
            if s not in d["scholars"]:
                errors.append(f"{wid} Q{n}: unknown scholar '{s}'")
    ns = [q.get("n") for q in d["questions"]]
    if ns != list(range(1, len(ns) + 1)):
        errors.append(f"{wid}: question numbers not 1..{len(ns)}: {ns}")
    for k, p in d["passages"].items():
        if not {"ref", "link", "text"} <= p.keys():
            errors.append(f"{wid}: passage '{k}' missing ref/link/text")
    for k, s in d["scholars"].items():
        if not {"name", "role", "quote"} <= s.keys():
            errors.append(f"{wid}: scholar '{k}' missing name/role/quote")


def check_style(wid, d, warnings):
    for q in d["questions"]:
        t = plain(q.get("text"))
        n = q.get("n")
        if t.count("?") != 1:
            warnings.append(f"{wid} Q{n}: {t.count('?')} question marks (want 1)")
        if words(t) > 50:
            warnings.append(f"{wid} Q{n}: {words(t)} words (max 50)")
    s = d.get("summary")
    if s:
        total = sum(
            words(x)
            for x in [s.get("bigIdea"), s.get("overview"), s.get("takeaway")]
            + [v for p in s.get("points", []) for v in (p.get("title"), p.get("text"))]
        )
        if not 150 <= total <= 250:
            warnings.append(f"{wid}: summary {total} words (want 150-250)")
        if not 2 <= len(s.get("points", [])) <= 4:
            warnings.append(f"{wid}: summary has {len(s.get('points', []))} points (want 2-4)")


def check_parity(wid, code, en, tr, errors):
    tag = f"{wid}.{code}"
    if tr.keys() != en.keys():
        errors.append(f"{tag}: top-level keys differ: {sorted(tr.keys() ^ en.keys())}")
    if "summary" in tr and "summary" in en and len(tr["summary"].get("points", [])) != len(en["summary"].get("points", [])):
        errors.append(f"{tag}: summary point count differs")
    for key in ("sections", "questions"):
        if len(tr.get(key, [])) != len(en.get(key, [])):
            errors.append(f"{tag}: {key} count {len(tr.get(key, []))} != {len(en.get(key, []))}")
    for key in ("passages", "scholars"):
        if tr.get(key, {}).keys() != en.get(key, {}).keys():
            errors.append(f"{tag}: {key} ids differ")
    for a, b in zip(tr.get("questions", []), en.get("questions", [])):
        for f in ("n", "section", "passages", "scholars"):
            if a.get(f) != b.get(f):
                errors.append(f"{tag} Q{b.get('n')}: '{f}' differs from English")


def main():
    errors, warnings, status = [], [], []
    manifest = load(DATA / "manifest.json", errors)
    langs = load(DATA / "languages.json", errors)
    if errors:
        return report(errors, warnings, status)
    codes = [l["code"] for l in langs["languages"] if l["code"] != "en"]
    ids = [w["id"] for w in manifest["weeks"]]
    if len(set(ids)) != len(ids):
        errors.append("manifest: duplicate ids")
    folders = {p.name for p in DATA.iterdir() if p.is_dir()}
    for wid in sorted(folders - set(ids)):
        errors.append(f"{wid}: folder not in manifest")
    for w in manifest["weeks"]:
        wid = w["id"]
        if not WEEK_ID.match(wid):
            errors.append(f"manifest: bad id '{wid}'")
        if "videoUrl" in w and not re.match(r"^https?://", w["videoUrl"]):
            errors.append(f"{wid}: bad videoUrl")
        path = DATA / wid / f"{wid}.json"
        if not path.exists():
            errors.append(f"{wid}: missing {path.name}")
            continue
        en = load(path, errors)
        if en is None:
            continue
        check_structure(wid, en, errors)
        if ids.index(wid) >= ids.index(STYLE_FROM):
            check_style(wid, en, warnings)
        missing = []
        for code in codes:
            tp = DATA / wid / f"{wid}.{code}.json"
            if not tp.exists():
                missing.append(code)
                continue
            tr = load(tp, errors)
            if tr is not None:
                check_parity(wid, code, en, tr, errors)
        status.append(f"{wid}: " + ("all translated" if not missing else "missing " + ", ".join(missing)))
    return report(errors, warnings, status)


def report(errors, warnings, status):
    for s in status:
        if "missing" in s:
            print(f"translation  {s}")
    for w in warnings:
        print(f"warning      {w}")
    for e in errors:
        print(f"error        {e}")
    print(f"{len(errors)} errors, {len(warnings)} warnings")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
