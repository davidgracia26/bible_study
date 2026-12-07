/* ════════════════════════════════════════
   I18N
   Shared language/translation helper used by
   both index.html and study.html. Loads
   data/languages.json (available languages)
   and data/strings.json (UI copy per language),
   remembers the chosen language in
   localStorage, and exposes helpers for
   translating UI strings and building the
   language switcher.
════════════════════════════════════════ */
const I18N = (function () {
  const NC = { cache: 'no-cache' };
  let strings = {};
  let languages = [{ code: 'en', label: 'English' }];
  let current = 'en';

  function detect() {
    try {
      const fromUrl = new URLSearchParams(location.search).get('lang');
      if (fromUrl) return fromUrl;
      const saved = localStorage.getItem('bs-lang');
      if (saved) return saved;
    } catch (e) {}
    return 'en';
  }

  async function init() {
    current = detect();
    try {
      const [sRes, lRes] = await Promise.all([
        fetch('data/strings.json', NC),
        fetch('data/languages.json', NC),
      ]);
      if (sRes.ok) strings = await sRes.json();
      if (lRes.ok) {
        const langData = await lRes.json();
        if (langData && Array.isArray(langData.languages) && langData.languages.length) {
          languages = langData.languages;
        }
      }
    } catch (e) {
      /* Fall back silently to English-only if the files can't be loaded. */
    }
    if (!strings[current]) current = 'en';
    try { document.documentElement.setAttribute('lang', current); } catch (e) {}
    return current;
  }

  function t(key, fallback) {
    return (strings[current] && strings[current][key])
      || (strings.en && strings.en[key])
      || fallback
      || key;
  }

  function get() { return current; }

  /* Fetches JSON; resolves to null when the file is missing or invalid. */
  const getJSON = url => fetch(url, NC).then(r => r.ok ? r.json() : null, () => null);

  /* Adds ?lang=<code> to a URL for non-English languages, else removes it. */
  function withLang(url) {
    if (current !== 'en') url.searchParams.set('lang', current);
    else url.searchParams.delete('lang');
    return url;
  }

  /* Fills data-i18n (text), data-i18n-aria, data-i18n-title and data-i18n-ph
     (placeholder) attributes from the current language. */
  function apply(root = document) {
    const each = (attr, fn) => root.querySelectorAll(`[${attr}]`).forEach(el => fn(el, t(el.getAttribute(attr))));
    each('data-i18n', (el, s) => { el.textContent = s; });
    each('data-i18n-aria', (el, s) => el.setAttribute('aria-label', s));
    each('data-i18n-title', (el, s) => { el.title = s; });
    each('data-i18n-ph', (el, s) => { el.placeholder = s; });
  }

  function set(code) {
    try { localStorage.setItem('bs-lang', code); } catch (e) {}
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    location.replace(url);
  }

  /* Given a base data URL like "data/9_8_26/9_8_26.json", returns the
     localized variant for the current language, e.g.
     "data/9_8_26/9_8_26.es.json". For the default language ("en") this
     just returns the base URL unchanged. */
  function localize(baseUrl) {
    if (current === 'en') return baseUrl;
    return baseUrl.replace(/\.json$/, `.${current}.json`);
  }

  /* Loads a week's content JSON for the current language, falling back to
     the base (English) file if no translated version exists yet. Used by
     both study.html (single week) and index.html (landing page cards) so
     there is exactly one place that knows how to resolve a week's
     localized data. Returns { data, usedFallback }. */
  async function loadWeekJSON(weekId) {
    const baseUrl = `data/${weekId}/${weekId}.json`;
    const localizedUrl = localize(baseUrl);
    let usedFallback = false;

    let res = await fetch(localizedUrl, NC);
    if (!res.ok && localizedUrl !== baseUrl) {
      usedFallback = true;
      res = await fetch(baseUrl, NC);
    }
    if (!res.ok) {
      const err = new Error(`Could not load ${baseUrl} (${res.status})`);
      err.status = res.status;
      throw err;
    }
    const data = await res.json();
    return { data, usedFallback };
  }

  function buildSwitcher(mountEl) {
    if (!mountEl || languages.length < 2) return;
    const select = document.createElement('select');
    select.className = 'lang-select';
    select.setAttribute('aria-label', t('language', 'Language'));
    languages.forEach(l => {
      const opt = document.createElement('option');
      opt.value = l.code;
      opt.textContent = l.label;
      if (l.code === current) opt.selected = true;
      select.appendChild(opt);
    });
    select.addEventListener('change', e => set(e.target.value));
    mountEl.appendChild(select);
  }

  return { init, t, get, set, localize, loadWeekJSON, buildSwitcher, getJSON, withLang, apply };
})();
