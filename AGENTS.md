# Bible Study Guides — Agent Notes

Strict negative constraints:
- Use Plain Direct English (active voice, imperative mood, anglo-saxon words)
- Every word should be load bearing
- Treat every query as a direct programming execution. 
- ABSOLUTELY ZERO conversational filler, robotic pleasantries, pleasantries, or introductory preambles.
- DO NOT restate, paraphrase, or acknowledge the prompt. 
- DO NOT write a concluding summary, a "Let me know if you need help", or a closing paragraph.

Structural enforcement:
- Output the direct answer or solution starting on character 1, line 1 of the response.
- If the response requires multiple points, use a markdown list with bold headers (e.g., "**Key Factor:** Detail").
- If the answer is code, output ONLY the code block. No explanation before or after.

Config location: this repo uses `.claude/` only. This overrides any default of `.devin/`. Never create config in `.devin/`.
- Skills: `.claude/skills/<name>/SKILL.md`
- Hooks, permissions, env: `.claude/settings.json` (personal: `.claude/settings.local.json`)
- Commands: `.claude/commands/<name>.md`
- Subagents: `.claude/agents/<name>.md`
- MCP servers: `.mcp.json`
- Rules: `AGENTS.md`
Leave `.devin/config.json` as is.

Scope: these rules govern agent replies and agent-written docs (this file, skills). Site content (week JSON, translations) follows the content rules below, not this style.

## What this is
Static, no-build site ("Ordinary Glory" series). Renders weekly Bible study discussion guides. Plain HTML/CSS/JS, no package manager, bundler, or tests.

## Structure
- `index.html` — landing page. Fetches `data/manifest.json`, lists weeks as cards (newest first), links to `study.html?week=<id>`.
- `study.html` — viewer shell. Left panel: passages/voices. Right panel: current question. `js/app.js` injects all content from `data/<week_id>/<week_id>.json`.
- `js/app.js` — all client logic:
  - Loads week JSON. Builds view sequence: Summary (if `summary` exists) → Passages → Q1..Qn → Voices (if any) → Prayer → All Questions. `?q=<n>` opens a question; `?v=<summary|passages|voices|prayer|allquestions>` opens another view; neither opens Summary (else Q1). The URL tracks the current view (`pushState` on navigation, `popstate` for Back).
  - Theme (light/dark, `localStorage`), font scaling, keys (Left/Right always navigate; Up/Down/PageUp/PageDown navigate only when the view does not scroll; `d` toggles theme), print-only overview.
- `js/i18n.js` — shared `I18N` helper for both pages. Loads `data/languages.json` and `data/strings.json`. Language order: `?lang=`, then `localStorage['bs-lang']`, then `en`. API: `I18N.t(key)` (UI copy), `I18N.apply()` (fills `data-i18n`, `data-i18n-aria`, `data-i18n-title`, `data-i18n-ph` attributes; use these for static HTML copy), `I18N.localize(url)` (per-language data URL), `I18N.withLang(url)` (adds or removes `?lang=`), `I18N.getJSON(url)` (no-cache fetch, `null` on failure), `I18N.buildSwitcher(el)` (`<select>` switcher), `I18N.loadWeekJSON(weekId)` (the only localized-file-with-English-fallback loader; used by `index.html` and `js/app.js`).
- `js/qrcode.js` — own minimal QR generator (byte mode, ECC M). `QR.svg(text)` feeds `js/share.js`. Lazy-loaded on first Share hover or click.
- `scripts/common.py` — shared paths and `load()` for the build scripts.
- `css/styles.css` — all styling. The HTML pages link this file.
  - Breakpoints: `<=900px` stacks the layout (question first, passage below), moves Watch/font/language/share/theme into the Settings menu, and uses 44px tap targets (also on `pointer: coarse`). `>=1600px` raises the root font size (`--base-font`) for TV; keep sizes in `rem` so they scale. `--font-mult` carries the user's A+/A- step.
- `data/languages.json` — `{ languages: [{ code, label }] }`. Switcher renders only with 2+ languages.
- `data/strings.json` — UI copy by language code (`{ "en": { "prev": "Prev" }, "es": {} }`). Missing keys fall back to `en`.
- `data/index.json`, `data/index.<lang>.json` — generated landing-card fields (`id`, `date`, `series`, `title`, `subtitle`) for every manifest week. `index.html` reads one file instead of every week JSON, and falls back to per-week fetches when the file is missing or lacks a manifest week. Never edit by hand; run `python scripts/build.py`.
- `data/manifest.json` — `{ "weeks": [{ id, videoUrl }] }`. One entry per week. Holds only the language-independent video link. Never duplicate `date`/`series`/`title`/`subtitle` here; they live in each week's JSON (`meta.date`, `meta.series`, `meta.title`, `meta.titleHighlight`).
- `data/<week_id>/` — one folder per week: rendered JSON plus source material. `week_id` = `<month>_<day>_<2-digit year>` (`9_1_26` = September 1, 2026). It matches the manifest `id` and `study.html?week=9_8_26`. The year suffix prevents cross-year collisions (`meta.date` stores no year).
  - `<week_id>.json` — English content: `meta`, `sections`, `questions`, `passages`, `scholars` ("Voices for the Discussion"), `prayer`, optional `summary` (`{ speaker, bigIdea, overview, points: [{ title, text, ref }], takeaway }`, 150–250 words; weeks without it skip that view). `meta.date` and `meta.series` drive the landing card and fold into `meta.eyebrow`/`meta.footer`. Summary rules: skill `references/content-rules.md`.
  - `<week_id>.<lang>.json` — optional translation, same shape (e.g. `9_8_26.es.json`). Missing file: both pages fall back to English; `study.html` shows a "not yet translated" notice.
  - Other files (`sermon.md`, `references.md`, `prompt.md`) are source material. The site ignores them.
- `.claude/skills/create-bible-study-deck/` — builds a week end to end (English JSON, manifest entry, Spanish and Burmese translations) from `sermon.md` and `references.md`. Run `/create-bible-study-deck <week_id> <youtube_url>`. `references/content-rules.md` owns question style; `references/translation-rules.md` owns translations. `prompt.md` files are historical.
- `s/<week_id>.html` — generated share stubs (OG meta, then JS redirect to `study.html`). Crawlers read the meta; browsers redirect and keep `q`/`lang`. `js/app.js` share and copy links point here. Regenerate with `python scripts/build.py` (deletes unknown files in `s/`). Absolute URLs use `BASE` in the script.
- `sitemap.xml`, `robots.txt` — generated by `scripts/gen_sitemap.py` (via `build.py`). Never edit by hand.
- `manifest.webmanifest`, `img/icon-192.png`, `img/icon-512.png`, `img/icon-512-maskable.png` — install metadata. Regenerate icons with `uv run --with playwright python scripts/make_icons.py`.

## Adding a new week
Preferred: `/create-bible-study-deck <week_id> <youtube_url>`. Manual:
1. Add `sermon.md` and `references.md` under `data/<week_id>/`.
2. Create `data/<week_id>/<week_id>.json`, copying the shape of an existing week (`data/9_8_26/9_8_26.json`).
3. Append `{ id, videoUrl }` to `weeks` in `data/manifest.json` (omit `videoUrl` if none).
4. Run `python scripts/build.py`.

### Question style
Full rules: skill `references/content-rules.md`. Summary for `questions[].text`:
- One short question. Exactly one question mark. Max ~25 words (50 with a one-sentence lead-in). No stacked or "and why...?" questions.
- No sermon recap, verse, or quote in `text`. Verses go in `passages`; quotes go in `scholars`.
- Not invasive. No confessions of sin or failure. No addictions, health, family crises, finances, or politics. Prefer observations, past lessons, other people, hypotheticals.
- Simple English (ESL-friendly), no idioms. Apply the same rules in translations.

## Adding a language
1. Add `{ code, label }` to `data/languages.json` (e.g. `{ "code": "my", "label": "မြန်မာ" }`).
2. Add a translated block to `data/strings.json` under the same code. Copy `en` first.
3. Optional per week: create `data/<week_id>/<week_id>.<code>.json` in the same shape, including `meta.date`/`series`/`title`/`titleHighlight` (they drive the landing card). Untranslated weeks show English plus a notice, so translation can be incremental.

## Python tooling
Use `uv` for any Python package. Run throwaway tools with `uv run --with <pkg> <script>`. Never `pip install` globally. Browser checks: `uv run --with playwright python <script>` with `channel="msedge"`, so no browser download. The site scripts in `scripts/` need only the standard library.

## Verifying changes
`fetch()` needs http(s), not `file://`. Serve the repo root:

```
python -m http.server 8000
```

Open `http://localhost:8000/index.html` and `http://localhost:8000/study.html?week=<id>`. Check the console for errors. Validate edited JSON: `python -m json.tool data/<week_id>/<week_id>.json`.

`python scripts/validate.py` (run first by `build.py`, which aborts on errors) checks the manifest, week structure, translation parity (keys, section/passage/scholar ids, counts), and reports missing translations. Style warnings (question marks, word counts, summary length) apply from `10_4_26` on (`STYLE_FROM`).

Smoke test (every language on the landing page, every week x language on the study page, walks all views, fails on console errors): `uv run --with playwright python scripts/smoke_test.py`. Run it after any change to `js/`, `css/`, HTML, or week data.

CI: `.github/workflows/ci.yml` runs `python scripts/build.py`, fails if it changes any tracked or new file (stale generated files), then runs the smoke test with `BROWSER_CHANNEL=chrome`. Run `python scripts/build.py` and commit the result before pushing.

## Cache-busting
`index.html` and `study.html` load `css/styles.css` and `js/*.js` with `?v=<hash>`. `python scripts/build.py` rewrites each hash from the file's content (via `scripts/stamp_versions.py`). Run it after any change to those files, and after any week or translation change (it also rebuilds `data/index*.json` and `s/`). Never edit `?v=` by hand.

Data files (`manifest.json`, week JSONs, `index*.json`, `strings.json`, `languages.json`) carry no version. Every `fetch()` of them uses `{ cache: 'no-cache' }` so new weeks show at once (GitHub Pages otherwise sends `max-age=600`). Keep that option on every new data fetch.

## Accessibility
- Brand colors: `--gold` (#e87517), `--gold2` (#f2984f), `--gold-dark` (#b85c10) are an organization's official colors. Never change their values or swap them for other oranges, even for contrast.
- `prefers-reduced-motion` disables transitions and animation at the end of `css/styles.css`. Add no motion outside that guard.
- Keyboard navigation moves focus to the new view's heading (`.q-num-large`, `tabindex="-1"`). The `#q-of-total` live region announces the question text.
