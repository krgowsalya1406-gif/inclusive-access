/* Applies the saved theme before the page is painted, so there is no flash of the wrong theme.
   Kept as a separate file because the site's content security policy blocks inline scripts. */
try {
  var p = JSON.parse(localStorage.getItem('ia_prefs') || '{}'), d = document.documentElement;
  d.dataset.theme = p.theme === 'dark' || (p.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  if (p.cb) d.dataset.cb = p.cb;
  if (JSON.parse(localStorage.getItem('ia_nav')) === 'mini') d.dataset.nav = 'mini';
} catch (e) { /* storage blocked: defaults apply */ }
try { document.documentElement.classList.add('no-anim'); } catch (e) { /* ignore */ }
