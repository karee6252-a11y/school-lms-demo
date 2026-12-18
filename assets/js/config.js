/* Stanford Language School — Frontend runtime config
 * Load BEFORE auth-api.js on any page that talks to the backend.
 */
(function () {
  window.BLS_SCHOOL_SLUG = 'stanford';
  window.BLS_SCHOOL_NAME = 'Stanford Language School';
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

  // PWA: lock scale like a native app (installed / standalone only)
  var standalone = (window.matchMedia && (
      window.matchMedia('(display-mode: standalone)').matches
      || window.matchMedia('(display-mode: fullscreen)').matches
    )) || navigator.standalone === true;
  var vp = document.querySelector('meta[name="viewport"]');
  if (!vp) {
    vp = document.createElement('meta');
    vp.name = 'viewport';
    document.head.appendChild(vp);
  }
  if (standalone) {
    document.documentElement.classList.add('pwa-app');
    vp.setAttribute(
      'content',
      'width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover'
    );
  } else if (vp.content.indexOf('viewport-fit') === -1) {
    vp.content = vp.content.replace(/\s*$/, '') + ', viewport-fit=cover';
  }
})();
