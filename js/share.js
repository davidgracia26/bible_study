/* ════════════════════════════════════════
   SHARE (QR code popover)
   Shared by index.html and study.html.
   Share.mount(btn, getUrl) opens a dialog with a
   QR code for getUrl() when btn is clicked.
   Needs js/qrcode.js and js/i18n.js.
════════════════════════════════════════ */
const Share = (function () {
  let dialog = null;

  function build() {
    dialog = document.createElement('dialog');
    dialog.className = 'share-dialog';
    dialog.setAttribute('aria-labelledby', 'share-title');
    dialog.innerHTML = `
      <div class="share-title" id="share-title"></div>
      <div class="share-qr" id="share-qr"></div>
      <div class="share-url" id="share-url"></div>
      <button type="button" class="nav-btn primary share-close" id="share-close"></button>`;
    document.body.appendChild(dialog);
    dialog.querySelector('#share-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  }

  let qrLoad = null;

  function loadQR() {
    if (typeof qrcode === 'function') return Promise.resolve();
    if (!qrLoad) qrLoad = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = document.getElementById('qr-src').getAttribute('src');
      s.onload = resolve;
      s.onerror = () => { qrLoad = null; reject(new Error('qrcode.js failed to load')); };
      document.head.appendChild(s);
    });
    return qrLoad;
  }

  async function open(url) {
    const ready = await loadQR().then(() => true, () => false);
    if (!dialog) build();
    dialog.querySelector('#share-title').textContent = I18N.t('shareScan');
    const qrEl = dialog.querySelector('#share-qr');
    qrEl.textContent = '';
    if (ready) {
      const qr = qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      qrEl.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
      const svgEl = qrEl.querySelector('svg');
      svgEl.setAttribute('role', 'img');
      svgEl.setAttribute('aria-label', I18N.t('shareQrLabel'));
    }
    dialog.querySelector('#share-url').textContent = url;
    dialog.querySelector('#share-close').textContent = I18N.t('close');
    if (!dialog.open) dialog.showModal();
  }

  function mount(btn, getUrl) {
    if (!btn) return;
    const warm = () => { loadQR().catch(() => {}); };
    btn.addEventListener('pointerenter', warm, { once: true });
    btn.addEventListener('focus', warm, { once: true });
    btn.addEventListener('click', () => open(getUrl()));
  }

  function isOpen() { return !!(dialog && dialog.open); }

  return { mount, open, isOpen };
})();
