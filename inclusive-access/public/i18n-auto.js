/* English text for the newer pages lives in the page itself. This fills the English dictionary from it,
   so each sentence is written once. Other languages are in i18n-modules.js (missing ones fall back to English). */
(() => {
  const en = window.I18N.en;
  const take = (sel, attr, read) => document.querySelectorAll(sel).forEach((el) => {
    const k = el.getAttribute(attr); if (k && en[k] === undefined) { const v = read(el); if (v) en[k] = v; }
  });
  take('[data-i18n]', 'data-i18n', (el) => el.textContent.trim());
  take('[data-i18n-ph]', 'data-i18n-ph', (el) => el.getAttribute('placeholder'));
  take('[data-i18n-aria]', 'data-i18n-aria', (el) => el.getAttribute('aria-label'));
  take('[data-i18n-alt]', 'data-i18n-alt', (el) => el.getAttribute('alt'));
})();
