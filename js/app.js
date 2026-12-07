/* ════════════════════════════════════════
   THEME
════════════════════════════════════════ */
function applyTheme(theme, persist = true) {
  document.documentElement.setAttribute('data-theme', theme);
  const icon  = document.getElementById('theme-icon');
  const label = document.getElementById('theme-label');
  if (theme === 'dark') {
    icon.textContent  = '\u2600';
    label.textContent = I18N.t('light', 'Light');
  } else {
    icon.innerHTML    = '&#9790;';
    label.textContent = I18N.t('dark', 'Dark');
  }
  if (persist) { try { localStorage.setItem('bs-theme', theme); } catch(e) {} }
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  applyTheme(current === 'dark' ? 'light' : 'dark');
}

/* Restore saved preference on load */
(function() {
  try {
    const saved = localStorage.getItem('bs-theme');
    if (saved === 'dark' || saved === 'light') applyTheme(saved);
    else applyTheme(window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light', false);
  } catch(e) {}
})();

/* ════════════════════════════════════════
   STATE
════════════════════════════════════════ */
let DATA = null;
let WEEK_ID = null;
let SECTION_Q_START = [];
let VIEWS = [];
let current = 0;
let fontScale = 0;
const FONT_MIN = -2;
const FONT_MAX = 6;
const MOBILE_MQ = window.matchMedia('(max-width: 900px)');

/* ════════════════════════════════════════
   LOAD WEEK DATA
════════════════════════════════════════ */
async function loadWeek() {
  const params = new URLSearchParams(location.search);
  const weekId = params.get('week');

  if (!weekId) {
    showAppError(
      `${I18N.t('noStudySpecified')} <a href="index.html">${I18N.t('indexLinkText')}</a> ${I18N.t('andPickAWeek')}`
    );
    return;
  }

  WEEK_ID = weekId;
  let usedFallback = false;

  const manifestP = I18N.getJSON('data/manifest.json');
  const baseP = I18N.get() === 'en' ? null : I18N.getJSON(`data/${weekId}/${weekId}.json`);

  try {
    const loaded = await I18N.loadWeekJSON(weekId);
    DATA = loaded.data;
    usedFallback = loaded.usedFallback;

    // A translated week file may not have its own summary yet; show the
    // English one rather than dropping the Summary view for that language.
    if (!DATA.summary && !usedFallback) {
      const base = await baseP;
      if (base && base.summary) DATA.summary = base.summary;
    }

    // videoUrl is language-independent, so it lives only in manifest.json
    // rather than being duplicated into every translated week file.
    const manifest = await manifestP;
    const entry = manifest && (manifest.weeks || []).find(w => w.id === weekId);
    if (entry && entry.videoUrl) DATA.meta.videoUrl = entry.videoUrl;
  } catch (err) {
    const notFound = err.status === 404;
    showAppError(
      `${I18N.t(notFound ? 'studyNotFound' : 'couldNotLoadStudy')}` +
      ` <a href="index.html">${I18N.t('backToIndex')}</a>`,
      { detail: err.message, retry: !notFound }
    );
    return;
  }

  initPage(usedFallback, params);
}

function escapeHTML(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function plainText(html) {
  const el = document.createElement('div');
  el.innerHTML = html || '';
  return el.textContent.replace(/\s+/g, ' ').trim();
}

function showAppError(html, { detail, retry } = {}) {
  document.body.classList.add('study-error');
  document.documentElement.classList.remove('study-loading');
  const stage = document.getElementById('q-stage');
  if (stage) {
    stage.className = 'q-stage';
    stage.innerHTML = `
      <div class="app-error" role="alert">
        <div class="app-error-msg">${html}</div>
        ${detail ? `<div class="app-error-detail">${escapeHTML(detail)}</div>` : ''}
        ${retry ? `<button type="button" class="nav-btn primary app-error-retry" onclick="location.reload()">${I18N.t('tryAgain')}</button>` : ''}
      </div>`;
  }
  const chromeTitle = document.getElementById('chrome-title');
  if (chromeTitle) chromeTitle.textContent = I18N.t('landingTitle');
  document.title = `${I18N.t('errorTitle')} | ${I18N.t('landingTitle')}`;
}

function baseTitle() {
  const m = DATA.meta || {};
  if (m.pageTitle) return m.pageTitle;
  const name = plainText(`${m.title || ''} ${m.titleHighlight || ''}`);
  return [m.series, m.date, name].filter(Boolean).join(' | ') || I18N.t('landingTitle');
}

function updatePageTitle(view) {
  const label = view.type === 'question' ? `${I18N.t('question')} ${DATA.questions[view.qIndex].n}` : I18N.t(VIEW_TITLES[view.type]);
  document.title = `${label} · ${baseTitle()}`;
}

/* ════════════════════════════════════════
   BUILD STATIC-ISH CHROME FROM DATA
════════════════════════════════════════ */
function initPage(usedFallback, params) {
  document.getElementById('chrome-eyebrow').innerHTML = DATA.meta.eyebrow || '';
  document.getElementById('chrome-title').innerHTML =
    `${DATA.meta.title || ''} <span>${DATA.meta.titleHighlight || ''}</span>`;

  const videoLink = document.getElementById('chrome-video-link');
  if (videoLink) {
    if (DATA.meta.videoUrl) {
      videoLink.href = DATA.meta.videoUrl;
      videoLink.classList.remove('hidden');
    } else {
      videoLink.classList.add('hidden');
    }
  }

  SECTION_Q_START = DATA.sections.map((_, i) =>
    DATA.questions.findIndex(q => q.section === i)
  );

  buildViews();
  buildSectionPills();
  buildOverview();

  document.getElementById('page-footer-text').innerHTML = DATA.meta.footer || '';

  if (usedFallback) {
    showFallbackNotice();
    ['left-panel', 'q-stage', 'overview-section', 'chrome-title'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.lang = 'en';
    });
  }

  current = viewIndexFromParams(params);
  render();
  syncUrl(false);
  document.documentElement.classList.remove('study-loading');
}

/* ?q=<n> opens question n, ?v=<type> opens summary/passages/voices/prayer/
   allquestions; anything else opens Summary (else Q1). */
function viewIndexFromParams(params) {
  const q = parseInt(params.get('q'), 10);
  const byQ = Number.isInteger(q)
    ? VIEWS.findIndex(v => v.type === 'question' && DATA.questions[v.qIndex].n === q)
    : -1;
  if (byQ !== -1) return byQ;
  const byType = VIEWS.findIndex(v => v.type !== 'question' && v.type === params.get('v'));
  if (byType !== -1) return byType;
  const summaryIdx = VIEWS.findIndex(v => v.type === 'summary');
  return summaryIdx !== -1 ? summaryIdx : VIEWS.findIndex(v => v.type === 'question');
}

/* Keep the address bar on the current view so refresh and Back behave. */
function syncUrl(push) {
  const view = VIEWS[current];
  const url = new URL(location.href);
  url.searchParams.delete('q');
  url.searchParams.delete('v');
  if (view.type === 'question') url.searchParams.set('q', DATA.questions[view.qIndex].n);
  else url.searchParams.set('v', view.type);
  if (url.href === location.href) return;
  try { history[push ? 'pushState' : 'replaceState'](null, '', url); } catch (e) {}
}

window.addEventListener('popstate', () => {
  if (!DATA) return;
  current = viewIndexFromParams(new URLSearchParams(location.search));
  render();
});

/* Translate the static HTML chrome (data-i18n attributes). */
function applyStaticStrings() {
  I18N.apply();
  document.title = I18N.t('loadingStudy');
  applyTheme(document.documentElement.getAttribute('data-theme') || 'light', false);
}

function showFallbackNotice() {
  const stage = document.getElementById('q-stage');
  if (!stage) return;
  const note = document.createElement('div');
  note.className = 'i18n-fallback-notice';
  note.textContent = I18N.t('notTranslatedNotice');
  stage.parentNode.insertBefore(note, stage);
}

/* ════════════════════════════════════════
   VIEWS
   One continuous sequence: Summary (if any),
   Passages, then each question, then Voices (if any), then
   Prayer. Prev/Next step through all of it.
════════════════════════════════════════ */
function buildViews() {
  VIEWS = [];
  if (hasSummary()) VIEWS.push({ type: 'summary' });
  VIEWS.push({ type: 'passages' });
  DATA.questions.forEach((q, i) => VIEWS.push({ type: 'question', qIndex: i }));
  if (Object.keys(DATA.scholars || {}).length) VIEWS.push({ type: 'voices' });
  VIEWS.push({ type: 'prayer' }, { type: 'allquestions' });
}

function hasSummary() {
  const s = DATA.summary;
  return !!(s && (s.bigIdea || s.overview || (s.points && s.points.length)));
}

function buildSectionPills() {
  const pill = (target, label, cls) =>
    `<button type="button"${cls ? ` class="${cls}"` : ''} onclick="jumpToSection('${target}')" data-target="${target}">${label}</button>`;
  const typed = type => VIEWS.some(v => v.type === type) ? pill(type, I18N.t(type)) : '';
  document.getElementById('section-pills').innerHTML =
    typed('summary') + typed('passages') +
    DATA.sections.map((sec, i) => pill(i, sec.label)).join('') +
    typed('voices') + typed('prayer') +
    pill('allquestions', `<span class="ltb-text">${I18N.t('allQuestions')}</span> <span aria-hidden="true">&#9776;</span>`, 'list-toggle-btn');
}

function allQuestionsHTML() {
  let html = '';
  DATA.sections.forEach((sec, sIdx) => {
    html += `<div class="list-section">${sec.label} &mdash; ${sec.name.replace(/<\/?em>/g, '')} &nbsp;&middot;&nbsp; ${sec.ref}</div>`;
    DATA.questions.forEach((q, qIdx) => {
      if (q.section !== sIdx) return;
      html += `
        <div class="list-q-item" id="li-${qIdx}" role="button" tabindex="0" onclick="goToQuestion(${qIdx});">
          <div class="lq-num">${q.n}</div>
          <div class="lq-text">${q.text}</div>
        </div>`;
    });
  });
  return html;
}

function summaryHTML() {
  const s = DATA.summary || {};
  let html = '';
  if (s.bigIdea) {
    html += `
      <div class="sum-big-idea">
        <div class="sum-label">${I18N.t('bigIdea')}${s.speaker ? ' &nbsp;&middot;&nbsp; ' + s.speaker : ''}</div>
        <div class="sum-idea-text">${s.bigIdea}</div>
      </div>`;
  }
  if (s.overview) html += `<div class="sum-overview">${s.overview}</div>`;
  (s.points || []).forEach((pt, i) => {
    html += `
      <div class="sum-point">
        <div class="sum-point-num">${i + 1}</div>
        <div>
          <div class="sum-point-title">${pt.title || ''}</div>
          <div class="sum-point-text">${pt.text || ''}</div>
          ${pt.ref ? `<div class="sum-point-ref">${refChips([pt.ref])}</div>` : ''}
        </div>
      </div>`;
  });
  if (s.takeaway) {
    html += `
      <div class="sum-takeaway">
        <div class="sum-label">${I18N.t('takeaway')}</div>
        <div class="sum-takeaway-text">${s.takeaway}</div>
      </div>`;
  }
  return html;
}

function newTabHint() {
  return `<span class="sr-only"> (${I18N.t('opensNewTab')})</span>`;
}

function stageHeading(text) {
  return `<div class="q-num-large" role="heading" aria-level="2" tabindex="-1">${text}</div>`;
}

const refChips = refs => refs.map(r => `<span>${r}</span>`).join('');

function passageCard(p) {
  return `
    <div class="passage-card">
      <div class="p-ref"><a href="${p.link}" target="_blank" rel="noopener">${p.ref}${newTabHint()}</a></div>
      <div class="p-text">${p.text}</div>
      <div class="p-trans">${DATA.meta.translation || 'NIV'}</div>
    </div>`;
}

function scholarCard(s, label, attr) {
  return `
    <div class="scholar-card">
      <div class="s-label">${label}</div>
      <div class="s-quote">&ldquo;${s.quote}&rdquo;</div>
      <div class="s-attr">&#x2014; ${attr}</div>
    </div>`;
}

const scholarWho = s => `${s.name}${s.role ? ' &nbsp;&middot;&nbsp; ' + s.role : ''}`;

function passagesHTML() {
  return Object.values(DATA.passages || {}).map(passageCard).join('');
}

function voicesHTML() {
  return Object.values(DATA.scholars || {}).map(s => scholarCard(s, scholarWho(s), s.name)).join('');
}

function prayerHTML() {
  const prayer = DATA.prayer || {};
  return `
    <div class="prayer-card">
      <div class="pc-label">${prayer.label || 'Closing Prayer'}</div>
      <div class="pc-text">${prayer.text || ''}</div>
      <div class="pc-source">${prayer.source || ''}</div>
    </div>`;
}

const VIEW_TITLES = { summary: 'sermonSummary', passages: 'scripturePassages', voices: 'voicesForDiscussion', prayer: 'prayer', allquestions: 'allQuestions' };
const VIEW_HTML = { summary: summaryHTML, passages: passagesHTML, voices: voicesHTML, prayer: prayerHTML, allquestions: allQuestionsHTML };

/* ════════════════════════════════════════
   OVERVIEW (auto-generated print view)
════════════════════════════════════════ */
function buildOverview() {
  let html = '';
  if (hasSummary()) {
    const s = DATA.summary;
    html += `<div class="overview-summary">
      <div class="os-heading">${I18N.t('sermonSummary')}${s.speaker ? ' &mdash; ' + s.speaker : ''}</div>
      ${s.bigIdea ? `<p class="os-big-idea"><strong>${I18N.t('bigIdea')}:</strong> ${s.bigIdea}</p>` : ''}
      ${s.overview ? `<p>${s.overview}</p>` : ''}
      ${(s.points || []).map((pt, i) => `<p><strong>${i + 1}. ${pt.title || ''}</strong>${pt.ref ? ' (' + pt.ref + ')' : ''}<br>${pt.text || ''}</p>`).join('')}
      ${s.takeaway ? `<p><strong>${I18N.t('takeaway')}:</strong> ${s.takeaway}</p>` : ''}
    </div>`;
  }
  DATA.sections.forEach((sec, sIdx) => {
    html += `
      <div class="overview-part-header">
        <span class="op-label">${sec.label}</span>
        <span class="op-title">${sec.name}</span>
        <span class="op-ref">${sec.ref}</span>
      </div>`;
    DATA.questions.forEach(q => {
      if (q.section !== sIdx) return;
      html += `
        <div class="overview-q-card">
          <div class="oq-num">${q.n}</div>
          <div>
            <div class="oq-text">${q.text}</div>
            <div class="oq-refs">${refChips(q.refs)}</div>
          </div>
        </div>`;
    });
  });
  document.getElementById('overview-section').innerHTML = html;
}

/* ════════════════════════════════════════
   RENDER
   `current` indexes into VIEWS, which is one
   continuous sequence: Summary, Passages, Q1..Qn,
   Voices, Prayer. All views render into the
   same main panel (#q-stage) — no overlays.
════════════════════════════════════════ */
let hasRendered = false;
function render({ focusHeading = false } = {}) {
  const view = VIEWS[current];
  updatePageTitle(view);
  const stage = document.getElementById('q-stage');
  const totalEl = document.getElementById('q-of-total');

  const leftPanel = document.getElementById('left-panel');
  const dotsEl = document.getElementById('q-dots');
  const focusInDots = dotsEl.contains(document.activeElement);
  const focusInStage = stage.contains(document.activeElement);

  if (view.type === 'question') {
    const q = DATA.questions[view.qIndex];
    leftPanel.classList.remove('hidden');
    renderLeftPanel(q);

    stage.className = 'q-stage';
    stage.innerHTML = `
      ${stageHeading(`${I18N.t('question')} ${q.n}`)}
      <div class="q-text-main">${q.text}</div>
      <div class="q-refs">${refChips(q.refs)}</div>
      <button type="button" class="copy-link-btn" onclick="copyQuestionLink(${q.n}, this)" title="${I18N.t('copyLink')}">
        <span class="clb-icon" aria-hidden="true">&#128279;</span> <span class="clb-label" role="status" aria-live="polite">${I18N.t('copyLink')}</span>
      </button>
    `;
    totalEl.innerHTML = `<strong>Q${q.n}</strong> ${I18N.t('of')} ${DATA.questions.length}<span class="sr-only">: ${escapeHTML(plainText(q.text))}</span>`;
  } else {
    leftPanel.classList.add('hidden');
    stage.className = 'q-stage list-view';
    const title = I18N.t(VIEW_TITLES[view.type]);
    stage.innerHTML = stageHeading(title) + VIEW_HTML[view.type]();
    totalEl.textContent = title;
  }

  /* Dots (questions only) */
  dotsEl.innerHTML = DATA.questions.map((_, i) => {
    const active = view.type === 'question' && i === view.qIndex;
    return `<button type="button" class="q-dot${active ? ' active' : ''}" onclick="goToQuestion(${i})" title="Q${i+1}" aria-label="${I18N.t('goToQuestion')} ${i+1}"${active ? ' aria-current="true"' : ''}></button>`;
  }).join('');

  /* Nav buttons */
  document.getElementById('btn-prev').disabled = current === 0;
  document.getElementById('btn-next').disabled = current === VIEWS.length - 1;
  document.getElementById('btn-next').innerHTML = current === VIEWS.length - 1
    ? I18N.t('theEnd')
    : `${I18N.t('next')} <span class="arrow" aria-hidden="true">&#8594;</span>`;

  /* Section pills */
  const activeTarget = view.type === 'question'
    ? String(DATA.questions[view.qIndex].section)
    : view.type;
  let activePill = null;
  document.querySelectorAll('.section-pills button[data-target]').forEach(btn => {
    const on = btn.dataset.target === activeTarget;
    btn.classList.toggle('active', on);
    if (on) { btn.setAttribute('aria-current', 'true'); activePill = btn; }
    else btn.removeAttribute('aria-current');
  });

  if (activePill) {
    requestAnimationFrame(() => {
      const pills = document.getElementById('section-pills');
      if (pills.scrollWidth > pills.clientWidth) {
        pills.scrollLeft = activePill.offsetLeft - (pills.clientWidth - activePill.offsetWidth) / 2;
      }
    });
  }

  /* New view: start at the top (stacked layout scrolls the page; wide layout scrolls the stage) */
  if (hasRendered) {
    stage.scrollTop = 0;
    document.getElementById('left-body').scrollTop = 0;
    if (MOBILE_MQ.matches) {
      const bar = document.querySelector('.q-counter-bar');
      if (bar.getBoundingClientRect().top < 0) bar.scrollIntoView({ block: 'start' });
    }
  }
  hasRendered = true;

  /* Rebuilt controls drop keyboard focus; hand it back. Keyboard shortcuts
     and list picks land on the new heading so screen readers announce the view. */
  const heading = stage.querySelector('.q-num-large');
  if (focusHeading && heading) {
    heading.focus({ preventScroll: true });
  } else if (focusInDots) {
    const activeDot = dotsEl.querySelector('.q-dot.active');
    if (activeDot) activeDot.focus();
  } else if (focusInStage && !stage.contains(document.activeElement)) {
    (heading || stage).focus({ preventScroll: true });
  }
}

function renderLeftPanel(q) {
  const sec = DATA.sections[q.section];
  document.getElementById('left-part-badge').textContent = sec.label;
  document.getElementById('left-part-name').innerHTML = sec.name;

  const passages = [...new Set(q.passages)].map(key => DATA.passages[key]).filter(Boolean);
  const scholars = (q.scholars || []).map(key => DATA.scholars[key]).filter(Boolean);
  const leftHTML = passages.map(passageCard).join('')
    + scholars.map(s => scholarCard(s, I18N.t('voiceForDiscussion'), scholarWho(s))).join('')
    || `<div class="no-scholar">${I18N.t('noCitation')}</div>`;

  document.getElementById('left-body').innerHTML = leftHTML;
}

/* ════════════════════════════════════════
   COPY / SHARE A QUESTION
════════════════════════════════════════ */
function questionLinkUrl(n) {
  const url = new URL(`s/${WEEK_ID}.html`, location.href);
  if (n) url.searchParams.set('q', n);
  return I18N.withLang(url).toString();
}

function currentPageUrl() {
  const view = VIEWS[current];
  return questionLinkUrl(view && view.type === 'question' ? DATA.questions[view.qIndex].n : 0);
}

function copyQuestionLink(n, btn) {
  const url = questionLinkUrl(n);
  copyToClipboard(url).then(() => showCopyFeedback(btn));
}

function copyToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text) {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.cssText = 'position:fixed;opacity:0';
  document.body.appendChild(textarea);
  textarea.select();
  try { document.execCommand('copy'); } catch (e) {}
  document.body.removeChild(textarea);
}

function showCopyFeedback(btn) {
  if (!btn) return;
  const label = btn.querySelector('.clb-label');
  if (!label) return;
  const original = label.textContent;
  btn.classList.add('copied');
  label.textContent = I18N.t('linkCopied');
  clearTimeout(btn._copyTimeout);
  btn._copyTimeout = setTimeout(() => {
    btn.classList.remove('copied');
    label.textContent = original;
  }, 1800);
}

/* ════════════════════════════════════════
   NAVIGATION
════════════════════════════════════════ */
function showView(idx, opts) {
  if (idx < 0 || idx >= VIEWS.length) return;
  const changed = idx !== current;
  current = idx;
  render(opts);
  if (changed) syncUrl(true);
}

function goToQuestion(i) {
  const qi = Math.max(0, Math.min(DATA.questions.length - 1, i));
  showView(VIEWS.findIndex(v => v.type === 'question' && v.qIndex === qi));
}
function nextQ(opts) { showView(Math.min(VIEWS.length - 1, current + 1), opts); }
function prevQ(opts) { showView(Math.max(0, current - 1), opts); }

function jumpToSection(target) {
  if (isNaN(target)) showView(VIEWS.findIndex(v => v.type === target));
  else goToQuestion(SECTION_Q_START[Number(target)]);
}

/* ════════════════════════════════════════
   FONT SIZE
════════════════════════════════════════ */
function applyFontScale() {
  document.documentElement.style.setProperty('--font-mult', 1 + fontScale * 0.125);
  const smaller = document.getElementById('font-btn-smaller');
  const larger = document.getElementById('font-btn-larger');
  if (smaller) smaller.disabled = fontScale <= FONT_MIN;
  if (larger) larger.disabled = fontScale >= FONT_MAX;
}

function adjustFont(dir) {
  fontScale = Math.max(FONT_MIN, Math.min(FONT_MAX, fontScale + dir));
  applyFontScale();
  try { localStorage.setItem('bs-font', fontScale); } catch(e) {}
}

(function() {
  try {
    const saved = parseInt(localStorage.getItem('bs-font'), 10);
    if (Number.isInteger(saved)) fontScale = Math.max(FONT_MIN, Math.min(FONT_MAX, saved));
  } catch(e) {}
})();

/* ════════════════════════════════════════
   SETTINGS MENU (narrow screens)
════════════════════════════════════════ */
function toggleMenu(force) {
  const chrome = document.getElementById('top-chrome');
  const btn = document.getElementById('menu-toggle-btn');
  const open = typeof force === 'boolean' ? force : !chrome.classList.contains('menu-open');
  chrome.classList.toggle('menu-open', open);
  btn.setAttribute('aria-expanded', String(open));
}

/* ════════════════════════════════════════
   KEYBOARD SHORTCUTS
════════════════════════════════════════ */
function viewScrolls() {
  const stage = document.getElementById('q-stage');
  const page = document.scrollingElement;
  return stage.scrollHeight > stage.clientHeight + 1 || page.scrollHeight > page.clientHeight + 1;
}

document.addEventListener('keydown', e => {
  if (!DATA || Share.isOpen()) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('list-q-item')) {
    e.preventDefault();
    e.target.click();
    return;
  }
  /* Left/Right always step. Up/Down/PageUp/PageDown step only when nothing
     can scroll, so long views (Summary, Passages, All Questions) stay readable
     by keyboard while presenter remotes still work on short views. */
  const next = e.key === 'ArrowRight' || (!viewScrolls() && (e.key === 'ArrowDown' || e.key === 'PageDown'));
  const prev = e.key === 'ArrowLeft'  || (!viewScrolls() && (e.key === 'ArrowUp'   || e.key === 'PageUp'));
  if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'].includes(e.key) && viewScrolls()) {
    const stage = document.getElementById('q-stage');
    if (!stage.contains(document.activeElement)) stage.focus({ preventScroll: true });
  }
  if (next) { e.preventDefault(); nextQ({ focusHeading: true }); }
  if (prev) { e.preventDefault(); prevQ({ focusHeading: true }); }
  if (e.key === 'd' || e.key === 'D') { toggleTheme(); }
  if (e.key === 'Escape') toggleMenu(false);
});

/* ════════════════════════════════════════
   SWIPE GESTURES (mobile)
   Swipe left/right over the main workspace to
   go next/prev, mirroring the arrow-key nav.
   Vertical scrolling is left untouched.
════════════════════════════════════════ */
(function() {
  const MIN_DISTANCE = 50;   // px, minimum horizontal travel to count as a swipe
  const MAX_DURATION = 600;  // ms, ignore slow drags
  let start = null;
  const workspace = document.getElementById('main-workspace');
  workspace.addEventListener('touchstart', e => {
    const t = e.touches[0];
    start = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, time: Date.now() } : null;
  }, { passive: true });
  workspace.addEventListener('touchend', e => {
    const t = e.changedTouches[0], s = start;
    start = null;
    if (!s || !t || !DATA || Date.now() - s.time > MAX_DURATION) return;
    const dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (Math.abs(dx) < MIN_DISTANCE || Math.abs(dx) < Math.abs(dy) * 1.5) return; // too short, or mostly vertical (scroll)
    if (dx < 0) nextQ(); else prevQ();
  }, { passive: true });
})();

/* ════════════════════════════════════════
   INIT
════════════════════════════════════════ */
(async function main() {
  await I18N.init();
  applyStaticStrings();
  applyFontScale();
  document.getElementById('menu-toggle-btn').addEventListener('click', () => toggleMenu());
  I18N.buildSwitcher(document.getElementById('lang-switcher'));
  Share.mount(document.getElementById('share-btn'), currentPageUrl);
  loadWeek();
})();
