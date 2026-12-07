"""Shared paths and JSON loading for the build scripts."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
BASE = "https://davidgracia26.github.io/bible_study"


def load(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def week_ids():
    return [w["id"] for w in load(DATA / "manifest.json")["weeks"]]
