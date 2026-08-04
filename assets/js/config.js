/* Bristol Language School — Frontend runtime config
 * Load BEFORE auth-api.js on any page that talks to the backend.
 */
(function () {
  var API_BASE = '';
  if (API_BASE) window.BLS_API_BASE = API_BASE;

  // Apply saved theme immediately (avoid flash)
  try {
    var p = JSON.parse(localStorage.getItem('bls_prefs') || '{}');
    var theme = p.theme || 'light';
    if (theme === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      theme = 'dark';
    }
    document.documentElement.dataset.theme = theme === 'dark' ? 'dark' : 'light';
  } catch (_) { /* ignore */ }

  // PWA safe areas (notch / home indicator)
  var vp = document.querySelector('meta[name="viewport"]');
  if (vp && vp.content.indexOf('viewport-fit') === -1) {
    vp.content = vp.content.replace(/\s*$/, '') + ', viewport-fit=cover';
  }
})();
