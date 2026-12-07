"""Browser smoke test: every language on the landing page, every week x language on the study page.
Run: uv run --with playwright python scripts/smoke_test.py [--headed]
Set BROWSER_CHANNEL (default msedge) to use another installed browser, e.g. chrome in CI.
"""
import functools
import http.server
import json
import os
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    handler = functools.partial(Quiet, directory=str(ROOT))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{srv.server_address[1]}"


def load(rel):
    return json.loads((ROOT / rel).read_text(encoding="utf-8"))


def watch(page, problems, label):
    def on_console(m):
        if m.type != "error":
            return
        url = m.location.get("url", "")
        if "Failed to load resource" in m.text and not (ROOT / url.split("/", 3)[-1].split("?")[0]).exists():
            return
        problems.append(f"{label}: console: {m.text}")

    page.on("console", on_console)
    page.on("pageerror", lambda e: problems.append(f"{label}: pageerror: {e}"))


def check_landing(browser, base, code, weeks, problems):
    label = f"landing[{code}]"
    ctx = browser.new_context()
    ctx.add_init_script(f"localStorage.setItem('bs-lang','{code}')")
    page = ctx.new_page()
    watch(page, problems, label)
    page.goto(f"{base}/index.html")
    page.wait_for_selector("#landing-list a", timeout=10000)
    cards = page.locator("#landing-list a[href*='study.html']").count()
    if cards != len(weeks):
        problems.append(f"{label}: {cards} cards, manifest has {len(weeks)}")
    lang = page.evaluate("document.documentElement.lang")
    if lang != code:
        problems.append(f"{label}: html lang is '{lang}'")
    ctx.close()


def check_study(browser, base, wid, code, problems):
    label = f"study[{wid},{code}]"
    en = load(f"data/{wid}/{wid}.json")
    expected = (
        (1 if en.get("summary") else 0)
        + 1
        + len(en["questions"])
        + (1 if en["scholars"] else 0)
        + 2
    )
    ctx = browser.new_context(viewport={"width": 1280, "height": 800})
    ctx.add_init_script(f"localStorage.setItem('bs-lang','{code}')")
    page = ctx.new_page()
    watch(page, problems, label)
    page.goto(f"{base}/study.html?week={wid}")
    try:
        page.wait_for_selector("#q-stage .q-num-large", timeout=10000)
    except Exception:
        problems.append(f"{label}: study never rendered")
        ctx.close()
        return
    lang = page.evaluate("document.documentElement.lang")
    if lang != code:
        problems.append(f"{label}: html lang is '{lang}'")
    total = page.evaluate("VIEWS.length")
    if total != expected:
        problems.append(f"{label}: {total} views, expected {expected}")
    start = page.evaluate("current")
    steps = 0
    while not page.locator("#btn-next").is_disabled() and steps < 60:
        page.click("#btn-next")
        steps += 1
        page.wait_for_selector("#q-stage .q-num-large")
    if steps != total - 1 - start:
        problems.append(f"{label}: walked {steps} steps, expected {total - 1 - start}")
    if page.evaluate("VIEWS[current].type") != "allquestions":
        problems.append(f"{label}: last view is not allquestions")
    if "v=allquestions" not in page.url:
        problems.append(f"{label}: URL did not track view ({page.url})")
    page.go_back()
    if page.evaluate("VIEWS[current].type") == "allquestions":
        problems.append(f"{label}: Back did not leave last view")
    page.click("#share-btn")
    try:
        page.wait_for_selector("#share-qr svg path", timeout=5000)
    except Exception:
        problems.append(f"{label}: share dialog rendered no QR code")
    ctx.close()


def main():
    headed = "--headed" in sys.argv
    weeks = [w["id"] for w in load("data/manifest.json")["weeks"]]
    codes = [l["code"] for l in load("data/languages.json")["languages"]]
    problems = []
    srv, base = serve()
    with sync_playwright() as p:
        browser = p.chromium.launch(channel=os.environ.get("BROWSER_CHANNEL", "msedge"), headless=not headed)
        for code in codes:
            check_landing(browser, base, code, weeks, problems)
        for wid in weeks:
            for code in codes:
                check_study(browser, base, wid, code, problems)
        browser.close()
    srv.shutdown()
    for x in problems:
        print("FAIL", x)
    print(f"{len(codes)} landing + {len(weeks) * len(codes)} study checks, {len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
