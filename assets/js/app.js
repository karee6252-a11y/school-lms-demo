/* Bristol Language School — App Core (PWA, mobile onboarding, utilities) */

/** Cold-start splash for installed app (iPhone + Android). Runs ASAP on script load. */
(function blsBootSplash() {
  try {
    const standalone =
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
      || navigator.standalone === true
      || (window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches);
    const fromPwa = /(?:\?|&)source=pwa(?:&|$)/.test(location.search || '');
    const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
      || (window.matchMedia && window.matchMedia('(max-width: 767px)').matches);
    if (!mobile || (!standalone && !fromPwa)) return;
    if (sessionStorage.getItem('bls-splash-done')) return;
    sessionStorage.setItem('bls-splash-done', '1');

    const paint = () => {
      if (document.getElementById('bls-boot-splash')) return;
      const el = document.createElement('div');
      el.id = 'bls-boot-splash';
      el.setAttribute('aria-hidden', 'true');
      el.innerHTML = `
        <picture>
          <source srcset="assets/images/splash.webp?v=pwa7" type="image/webp"/>
          <img class="bls-boot-splash-bg" src="assets/images/splash.jpg?v=pwa7" alt="" decoding="async" fetchpriority="high"/>
        </picture>`;
      (document.body || document.documentElement).appendChild(el);
      const hide = () => {
        el.classList.add('is-hiding');
        setTimeout(() => el.remove(), 280);
      };
      // ~0.7s on screen, then fade out
      setTimeout(hide, 900);
      // Safety: never block UI longer than 1.2s
      setTimeout(() => { if (el.parentNode) el.remove(); }, 1400);
    };

    if (document.body) paint();
    else document.addEventListener('DOMContentLoaded', paint, { once: true });
  } catch (_) { /* ignore */ }
})();

(function blsLockPwaZoomEarly() {
  try {
    const standalone =
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
      || navigator.standalone === true
      || (window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches);
    const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')
      || (window.matchMedia && window.matchMedia('(max-width: 767px)').matches);
    if (!standalone && !mobile) return;
    document.documentElement.classList.add('pwa-app');
    const vp = document.querySelector('meta[name="viewport"]');
    if (vp) {
      vp.setAttribute(
        'content',
        'width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover'
      );
    }
  } catch (_) { /* ignore */ }
})();

/** True while student exam take-modal is open — must not force-reload mid-exam. */
window.__blsExamTakeActive = function () {
  if (window.__blsExamInProgress) return true;
  var m = document.getElementById('exam-take-modal');
  return !!(m && m.style && String(m.style.display) === 'flex');
};
window.__blsHandleSwControllerChange = function () {
  if (window.__blsSwReloading) return;
  if (window.__blsExamTakeActive && window.__blsExamTakeActive()) {
    window.__blsSwReloadAfterExam = true;
    return;
  }
  window.__blsSwReloading = true;
  location.reload();
};

/** Register the service worker immediately so Chrome can mark the site installable. */
(function blsRegisterSWEarly() {
  try {
    if (!('serviceWorker' in navigator)) return;
    if (!window.__blsSwReloadBound) {
      window.__blsSwReloadBound = true;
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        window.__blsHandleSwControllerChange();
      });
    }
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(function (reg) {
      try { reg.update(); } catch (_) { /* ignore */ }
      if (reg.waiting) reg.waiting.postMessage('SKIP_WAITING');
    }).catch(() => {});
  } catch (_) { /* ignore */ }
})();
(function blsCaptureInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    window.__blsDeferredInstall = e;
    if (window.BLSApp) {
      window.BLSApp._deferredInstall = e;
      try { window.BLSApp.mountAndroidInstallBar(); } catch (_) { /* ignore */ }
      try { window.BLSApp._syncInstallNowButton(); } catch (_) { /* ignore */ }
    }
  });
})();

const BLSApp = {
  _deferredInstall: null,
  _onboardingRunning: false,

  init() {
    this._deferredInstall = this._deferredInstall || window.__blsDeferredInstall || null;
    this.applyStoredPrefs();
    if (this.isStandalone()) document.body.classList.add('pwa-standalone');
    this.lockPwaChrome();
    this.registerSW();
    this.setupUpdateNotification();
    this.setupPWAPrompt();
    this.mountAndroidInstallBar();
    this.setupLiveSync();
    this.mountMobilePhotoBanner();
    setTimeout(() => this.runMobileOnboarding(), 400);
  },

  /**
   * Show the school photo on mobile outside login:
   * - portal: CSS handles hero
   * - dashboards / other pages: compact brand strip under the topbar
   */
  mountMobilePhotoBanner() {
    if (!this.isMobile()) return;
    if (document.getElementById('bls-mobile-brand')) return;
    if (document.querySelector('.login-wrapper')) return;
    if (document.querySelector('.portal-hero')) return;

    const host = document.querySelector('.content') || document.querySelector('.main');
    if (!host) return;

    const el = document.createElement('div');
    el.id = 'bls-mobile-brand';
    el.className = 'bls-mobile-brand';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `
      <picture>
        <source srcset="assets/images/login-hero.webp?v=pwa7" type="image/webp"/>
        <img src="assets/images/login-hero.jpg?v=pwa7" alt="" decoding="async" loading="lazy"/>
      </picture>
      <div class="bls-mobile-brand-fade"></div>`;

    if (host.classList.contains('content')) {
      host.prepend(el);
    } else {
      const content = host.querySelector('.content');
      if (content) content.prepend(el);
      else host.prepend(el);
    }
  },

  registerSW() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then((reg) => {
      this._swReg = reg;
      if (reg.waiting && navigator.serviceWorker.controller) {
        this.showUpdateBanner(reg);
      }
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        nw?.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) {
            this.showUpdateBanner(reg);
          }
        });
      });
      const check = () => { try { reg.update(); } catch (_) { /* ignore */ } };
      check();
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) check();
      });
      window.addEventListener('focus', check);
      if (!this._swUpdateTimer) {
        this._swUpdateTimer = setInterval(check, 5 * 60 * 1000);
      }
    }).catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      window.__blsHandleSwControllerChange();
    });
    navigator.serviceWorker.addEventListener('message', (event) => {
      const d = event.data || {};
      if (d.type === 'NAVIGATE' && d.url) {
        try {
          const u = new URL(d.url, location.origin);
          const cid = u.searchParams.get('child');
          if (cid && window.BLSParentChild) BLSParentChild.setSelected(cid);
        } catch (_) { /* ignore */ }
        location.href = d.url;
        return;
      }
      if (d.type === 'LIVE_REFRESH') {
        this.refreshLive(d.reason || 'push');
      }
    });
  },

  /** Real phone/tablet only (UA). Used for Add-to-Home-Screen onboarding. */
  isMobileDevice() {
    const ua = navigator.userAgent || '';
    if (/Android|iPhone|iPod/i.test(ua)) return true;
    if (/iPad/i.test(ua)) return true;
    // iPadOS 13+ often reports as Macintosh + touch
    if (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1) return true;
    return false;
  },

  /** Responsive UI helper — may be true on a narrow desktop window. */
  isMobile() {
    return this.isMobileDevice()
      || (window.matchMedia && window.matchMedia('(max-width: 767px)').matches);
  },

  isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
      || navigator.standalone === true
      || (window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches);
  },

  /** Mobile + installed PWA: no pinch/double-tap zoom, native chrome feel */
  lockPwaChrome() {
    const mobile = this.isMobile();
    const standalone = this.isStandalone();
    if ((!mobile && !standalone) || this._pwaChromeLocked) return;
    this._pwaChromeLocked = true;
    document.documentElement.classList.add('pwa-app');
    if (standalone) document.body.classList.add('pwa-standalone');
    document.body.classList.add('bls-mobile-app');

    const vp = document.querySelector('meta[name="viewport"]') || document.createElement('meta');
    vp.setAttribute('name', 'viewport');
    vp.setAttribute(
      'content',
      'width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover'
    );
    if (!vp.parentNode) document.head.appendChild(vp);

    const stopZoom = (event) => {
      if (event.touches && event.touches.length > 1) event.preventDefault();
    };
    document.addEventListener('touchstart', stopZoom, { passive: false, capture: true });
    document.addEventListener('touchmove', stopZoom, { passive: false, capture: true });
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((type) => {
      document.addEventListener(type, (event) => event.preventDefault(), { passive: false, capture: true });
    });
    document.addEventListener('wheel', (event) => {
      if (event.ctrlKey) event.preventDefault();
    }, { passive: false, capture: true });
  },

  /** iPhone / iPad (incl. iPadOS desktop UA) */
  isIOS() {
    const ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/.test(ua)) return true;
    if (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1) return true;
    return false;
  },

  isAndroid() {
    return /Android/i.test(navigator.userAgent || '');
  },

  /**
   * Platform for install instructions:
   * 'ios' | 'android' | 'other'
   */
  getInstallPlatform() {
    if (this.isIOS()) return 'ios';
    if (this.isAndroid()) return 'android';
    return 'other';
  },

  isAuthenticated() {
    try {
      return !!(localStorage.getItem('bls_access') && JSON.parse(localStorage.getItem('bls_user') || 'null'));
    } catch (_) {
      return !!localStorage.getItem('bls_access');
    }
  },

  applyPrefs(prefs) {
    let p = prefs;
    if (!p) {
      try { p = JSON.parse(localStorage.getItem('bls_prefs') || '{}'); } catch { p = {}; }
    }
    let theme = p.theme || 'light';
    if (theme === 'system' && window.matchMedia) {
      theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    const root = document.documentElement;
    root.classList.add('theme-switching');
    root.dataset.theme = theme === 'dark' ? 'dark' : 'light';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === 'dark' ? '#060912' : '#0F1D45';
    document.querySelectorAll('#theme-icon, .theme-toggle-icon').forEach((el) => {
      el.className = `ti theme-toggle-icon ti-${theme === 'dark' ? 'sun' : 'moon'}`;
    });
    clearTimeout(this._themeSwitchTimer);
    this._themeSwitchTimer = setTimeout(() => root.classList.remove('theme-switching'), 400);
  },

  toggleTheme() {
    const dark = document.documentElement.dataset.theme === 'dark';
    const next = dark ? 'light' : 'dark';
    let p = {};
    try { p = JSON.parse(localStorage.getItem('bls_prefs') || '{}'); } catch { /* ignore */ }
    p.theme = next;
    localStorage.setItem('bls_prefs', JSON.stringify(p));
    this.applyPrefs(p);
    if (window.BLS?.toast) BLS.toast(next === 'dark' ? 'Dark mode enabled' : 'Light mode enabled', 'info');
  },

  applyStoredPrefs() {
    this.applyPrefs();
  },

  _installPromptEvent() {
    return this._deferredInstall || window.__blsDeferredInstall || null;
  },

  isInAppBrowser() {
    const ua = navigator.userAgent || '';
    return /FBAN|FBAV|Instagram|Line\/|Twitter|WhatsApp|Snapchat|; wv\)|WebView/i.test(ua);
  },

  /** Samsung / Firefox / old WebViews never fire beforeinstallprompt. */
  androidBrowserKind() {
    const ua = navigator.userAgent || '';
    if (/SamsungBrowser/i.test(ua)) return 'samsung';
    if (/Firefox|FxiOS/i.test(ua)) return 'firefox';
    if (/OPR\/|Opera/i.test(ua)) return 'opera';
    if (/EdgA/i.test(ua)) return 'edge';
    if (/HuaweiBrowser|HBPC|MiuiBrowser|XiaoMi|UCBrowser|OPPO|HeyTap|VivoBrowser|HeyTapBrowser/i.test(ua)) return 'other';
    if (/Chrome/i.test(ua)) return 'chrome';
    return 'other';
  },

  androidManualInstallMessage() {
    const kind = this.androidBrowserKind();
    const appName = this.isAdminInstallSurface() ? 'LMS ADMIN' : 'LMS';
    if (kind === 'samsung') {
      return `من قائمة <strong>⋮</strong> اختَر <strong>إضافة صفحة إلى</strong> ثم <strong>الشاشة الرئيسية</strong> — الاسم <strong>${appName}</strong>.`;
    }
    if (kind === 'firefox') {
      return `من القائمة اختَر <strong>تثبيت</strong> أو <strong>إضافة إلى الشاشة الرئيسية</strong> — الاسم <strong>${appName}</strong>.`;
    }
    if (kind === 'opera') {
      return `من القائمة اختَر <strong>إضافة إلى</strong> → <strong>الشاشة الرئيسية</strong> — الاسم <strong>${appName}</strong>.`;
    }
    if (kind === 'edge') {
      return `من القائمة <strong>⋯</strong> اختَر <strong>إضافة إلى الهاتف</strong> أو <strong>تثبيت التطبيق</strong> — الاسم <strong>${appName}</strong>.`;
    }
    if (kind === 'other' || kind !== 'chrome') {
      return `افتح الصفحة في <strong>Chrome</strong>، وبعدين من قائمة <strong>⋮</strong> اختَر <strong>تثبيت التطبيق</strong> أو <strong>إضافة إلى الشاشة الرئيسية</strong> — الاسم <strong>${appName}</strong>.`;
    }
    return `من قائمة Chrome <strong>⋮</strong> اختَر <strong>تثبيت التطبيق</strong> (Install app) أو <strong>إضافة إلى الشاشة الرئيسية</strong>. لازم يظهر الاسم <strong>${appName}</strong>.`;
  },

  /** Admin / HOD login + admin dashboards use the separate admin PWA manifest. */
  isAdminInstallSurface() {
    const p = (location.pathname || '/').replace(/\/+$/, '') || '/';
    if (p === '04_admin_login.html' || p.startsWith('/admin/')) return true;
    if (p.startsWith('/hod')) return true;
    const file = (p.split('/').pop() || '').toLowerCase();
    return /^(04_admin_login|admin-|hod-)/.test(file);
  },

  openInAndroidChrome() {
    const href = location.href;
    const rest = href.replace(/^https:\/\//i, '');
    location.href = `intent://${rest}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(href)};end`;
  },

  setupPWAPrompt() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this._deferredInstall = e;
      window.__blsDeferredInstall = e;
      this.mountAndroidInstallBar();
      document.getElementById('pwa-android-install')?.classList.add('is-ready');
      this._syncInstallNowButton();
      const overlay = document.getElementById('pwa-install-overlay');
      if (overlay) {
        this._showInstallTip(overlay, true, 'جاهز للتثبيت — اضغط <strong>إضافة للشاشة الرئيسية</strong>.');
      }
    });
    window.addEventListener('appinstalled', () => {
      this._deferredInstall = null;
      window.__blsDeferredInstall = null;
      try { localStorage.removeItem('lms-install-skipped'); } catch (_) { /* ignore */ }
      document.getElementById('pwa-android-install')?.remove();
      document.body.classList.remove('has-android-install');
      const tip = document.querySelector('#pwa-install-overlay .pwa-install-tip');
      if (tip) {
        tip.style.color = '#1F7A4D';
        tip.innerHTML = '<i class="ti ti-check"></i> تم التثبيت — اقفل Chrome وافتح أيقونة <strong>LMS</strong> من الشاشة الرئيسية.';
      }
      setTimeout(() => {
        if (this.isStandalone()) this._closeOverlay('pwa-install-overlay');
        if (this.isAuthenticated() && !this.isAuthSurface() && this.isStandalone()) {
          this.maybeShowNotificationPrompt(true);
        }
      }, 600);
    });
  },

  /**
   * Chrome requires prompt() in the same user-gesture turn.
   * Do not await/sleep before calling prompt() or the tap is wasted.
   */
  triggerAndroidInstall() {
    if (this.isStandalone()) return Promise.resolve(true);
    const evt = this._installPromptEvent();
    if (!evt || typeof evt.prompt !== 'function') return Promise.resolve(false);
    try {
      this._deferredInstall = evt;
      evt.prompt();
      return Promise.resolve(evt.userChoice).then((choice) => {
        if (choice && choice.outcome === 'accepted') {
          this._deferredInstall = null;
          window.__blsDeferredInstall = null;
          return true;
        }
        return false;
      }).catch(() => false);
    } catch (_) {
      return Promise.resolve(false);
    }
  },

  _syncInstallNowButton() {
    const overlay = document.getElementById('pwa-install-overlay');
    if (!overlay || this.isIOS()) return;
    const evt = this._installPromptEvent();
    let btn = overlay.querySelector('#pwa-install-now');
    const actions = overlay.querySelector('.pwa-onboard-actions');
    if (!btn && actions && !this.isInAppBrowser()) {
      btn = document.createElement('button');
      btn.id = 'pwa-install-now';
      btn.type = 'button';
      btn.className = 'btn btn-gold';
      btn.innerHTML = '<i class="ti ti-home-plus"></i> <span id="pwa-install-now-label">إضافة للشاشة الرئيسية</span>';
      actions.prepend(btn);
      this._wireInstallNowButton(btn, overlay);
    }
    const label = overlay.querySelector('#pwa-install-now-label') || btn?.querySelector('span');
    if (btn) {
      btn.disabled = false;
      btn.removeAttribute('disabled');
      btn.dataset.ready = evt ? '1' : '0';
      if (label) label.textContent = 'إضافة للشاشة الرئيسية';
    }
    overlay.querySelector('#pwa-install-later')?.classList.remove('is-hidden');
  },

  _wireInstallNowButton(btn, overlay) {
    if (!btn || btn.dataset.wired === '1') return;
    btn.dataset.wired = '1';
    btn.addEventListener('click', async () => {
      if (this.isInAppBrowser()) {
        this.openInAndroidChrome();
        return;
      }
      // Wait briefly for Chrome to fire beforeinstallprompt after SW is ready
      btn.disabled = true;
      const label = overlay?.querySelector('#pwa-install-now-label') || btn.querySelector('span');
      if (label) label.textContent = 'جاري التحضير…';
      if (!this._installPromptEvent()) {
        await this._waitForAndroidInstallPrompt(12000);
      }
      if (this._installPromptEvent()) {
        if (label) label.textContent = 'إضافة للشاشة الرئيسية';
        const ok = await this.triggerAndroidInstall();
        btn.disabled = false;
        if (ok) {
          const name = this.isAdminInstallSurface() ? 'LMS ADMIN' : 'LMS';
          this._showInstallTip(overlay, true,
            `تم التثبيت — اقفل التبويب وافتح أيقونة <strong>${name}</strong> من الشاشة الرئيسية.`);
          return;
        }
      }
      btn.disabled = false;
      if (label) label.textContent = 'إضافة للشاشة الرئيسية';
      this._showInstallTip(overlay, false, this.androidManualInstallMessage());
      // Extra CTA: open Chrome when not already Chrome
      if (this.androidBrowserKind() !== 'chrome') {
        let chromeBtn = overlay.querySelector('#pwa-open-chrome-fallback');
        if (!chromeBtn) {
          chromeBtn = document.createElement('button');
          chromeBtn.id = 'pwa-open-chrome-fallback';
          chromeBtn.type = 'button';
          chromeBtn.className = 'btn btn-gold';
          chromeBtn.style.marginTop = '8px';
          chromeBtn.innerHTML = '<i class="ti ti-brand-chrome"></i> فتح في Chrome للتثبيت';
          chromeBtn.addEventListener('click', () => this.openInAndroidChrome());
          overlay.querySelector('.pwa-onboard-actions')?.prepend(chromeBtn);
        }
      }
      overlay.querySelector('#pwa-install-later')?.classList.remove('is-hidden');
    });
  },

  _showInstallTip(overlay, ok, html) {
    if (!overlay) return;
    let tipEl = overlay.querySelector('.pwa-install-tip');
    if (!tipEl) {
      tipEl = document.createElement('p');
      tipEl.className = 'pwa-install-tip';
      overlay.querySelector('.pwa-onboard-note')?.insertAdjacentElement('beforebegin', tipEl)
        || overlay.querySelector('.pwa-onboard-actions')?.insertAdjacentElement('beforebegin', tipEl);
    }
    tipEl.style.cssText = ok
      ? 'color:#1F7A4D;font-size:13px;font-weight:700;margin:0 0 10px;line-height:1.55;'
      : 'color:#B3261E;font-size:13px;font-weight:700;margin:0 0 10px;line-height:1.55;';
    tipEl.innerHTML = `<i class="ti ti-${ok ? 'check' : 'alert-circle'}"></i> ${html}`;
  },

  mountAndroidInstallBar() {
    if (!this.isAndroid() || this.isStandalone()) return;
    if (document.getElementById('pwa-android-install')) {
      if (this._installPromptEvent()) {
        document.getElementById('pwa-android-install').classList.add('is-ready');
      }
      return;
    }
    const bar = document.createElement('button');
    bar.id = 'pwa-android-install';
    bar.type = 'button';
    bar.className = 'pwa-android-install' + (this._installPromptEvent() ? ' is-ready' : '');
    bar.setAttribute('aria-label', 'Add to Home screen');
    bar.innerHTML = '<i class="ti ti-home-plus"></i><span>إضافة للشاشة الرئيسية</span>';
    bar.addEventListener('click', () => {
      if (this.isInAppBrowser()) {
        this.openInAndroidChrome();
        return;
      }
      if (this._installPromptEvent()) {
        bar.disabled = true;
        Promise.resolve(this.triggerAndroidInstall()).then((ok) => {
          bar.disabled = false;
          if (!ok && !document.getElementById('pwa-install-overlay')) this.showInstallModal();
        });
        return;
      }
      if (!document.getElementById('pwa-install-overlay')) this.showInstallModal();
    });
    const mount = () => {
      if (!document.body) return;
      document.body.appendChild(bar);
      document.body.classList.add('has-android-install');
    };
    if (document.body) mount();
    else document.addEventListener('DOMContentLoaded', mount, { once: true });
  },

  /** Login / portal pages — install guide is OK here; notification wall is not. */
  isAuthSurface() {
    const p = (location.pathname || '/').replace(/\/+$/, '') || '/';
    if (p === '/' || p === '04_admin_login.html' || p === 'offline.html') return true;
    if (p.startsWith('/login') || p.startsWith('quick-register.html')) return true;
    if (p === 'forgot-password.html' || p === 'reset-password.html') return true;
    const file = (p.split('/').pop() || '').toLowerCase();
    return /^(01_main_portal|02_student_parent_login|03_teacher_login|04_admin_login|index|offline|forgot-password|reset-password|quick-register|teacher-register|hod-register)\.html$/.test(file);
  },

  /** Skip lasts 3 days (legacy "1" is cleared so the prompt returns after this fix). */
  wasInstallSkippedRecently() {
    try {
      const raw = localStorage.getItem('lms-install-skipped');
      if (!raw) return false;
      if (raw === '1' || raw === 'true') {
        localStorage.removeItem('lms-install-skipped');
        return false;
      }
      const ts = Number(raw);
      if (!Number.isFinite(ts)) return false;
      return (Date.now() - ts) < (3 * 24 * 60 * 60 * 1000);
    } catch (_) {
      return false;
    }
  },

  /** Skip helper kept only to clear old skips — install is mandatory on mobile. */
  clearInstallSkip() {
    try { localStorage.removeItem('lms-install-skipped'); } catch (_) { /* ignore */ }
  },

  async _waitForAndroidInstallPrompt(ms = 35000) {
    if (this._installPromptEvent()) return true;
    if ('serviceWorker' in navigator) {
      try {
        await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((r) => setTimeout(r, 8000)),
        ]);
      } catch (_) { /* ignore */ }
    }
    const start = Date.now();
    while (Date.now() - start < ms) {
      if (this._installPromptEvent()) return true;
      await new Promise((r) => setTimeout(r, 250));
    }
    return !!this._installPromptEvent();
  },

  async runMobileOnboarding() {
    if (this._onboardingRunning) return;
    if (!this.isMobileDevice()) return;
    if (this.isStandalone()) {
      if (this.isAuthenticated() && !this.isAuthSurface()) {
        await this.maybeShowNotificationPrompt(true);
      }
      return;
    }

    this._onboardingRunning = true;
    try {
      this.clearInstallSkip();
      if (this.isAndroid() && !this.isInAppBrowser()) {
        this.mountAndroidInstallBar();
        this._waitForAndroidInstallPrompt(8000).then(() => this._syncInstallNowButton());
      }
      await this.showInstallModal();
      if (this.isAuthenticated() && !this.isAuthSurface() && this.isStandalone()) {
        await this.maybeShowNotificationPrompt(true);
      }
    } finally {
      this._onboardingRunning = false;
    }
  },

  /** Called after successful login — show install (if needed) + notification prompt. */
  afterLogin() {
    setTimeout(() => this.runMobileOnboarding(), 500);
  },

  showInstallModal() {
    if (this.isStandalone()) return Promise.resolve();
    if (!this.isMobileDevice()) return Promise.resolve();
    if (document.getElementById('pwa-install-overlay')) return Promise.resolve();

    const platform = this.getInstallPlatform();
    const isIOS = platform === 'ios';
    const isAndroid = platform === 'android';
    const inApp = !isIOS && this.isInAppBrowser();
    const ua = navigator.userAgent || '';
    const isChromeIOS = /CriOS/i.test(ua);
    const androidKind = this.androidBrowserKind();

    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.id = 'pwa-install-overlay';
      overlay.className = 'pwa-onboard-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.dataset.platform = platform;

      const deviceBadge = isIOS
        ? '<span class="pwa-device-badge"><i class="ti ti-brand-apple"></i> iPhone / iPad</span>'
        : isAndroid
          ? '<span class="pwa-device-badge"><i class="ti ti-brand-android"></i> Android</span>'
          : '<span class="pwa-device-badge"><i class="ti ti-device-mobile"></i> Mobile</span>';

      const iosSteps = `
        <ol class="pwa-onboard-steps">
          <li><span class="step-num">1</span><span>${isChromeIOS
            ? 'لازم تفتح الموقع في <strong>Safari</strong> فقط (Chrome على الآيفون لا يدعم التثبيت)'
            : 'اضغط زر <strong>Share</strong> <i class="ti ti-share"></i> في أسفل شريط <strong>Safari</strong>'}</span></li>
          <li><span class="step-num">2</span><span>اختر <strong>Add to Home Screen</strong> / <strong>إضافة إلى الشاشة الرئيسية</strong></span></li>
          <li><span class="step-num">3</span><span>تأكد إن الاسم <strong>LMS</strong> ثم اضغط <strong>Add</strong> وافتح التطبيق من الشاشة الرئيسية</span></li>
        </ol>
        <div class="pwa-onboard-note"><i class="ti ti-lock"></i> <strong>التثبيت إجباري:</strong> لازم تضيف التطبيق من Safari وتفتحه من الأيقونة عشان تقدر تستخدم المنصة على الموبايل.</div>`;

      const androidMenuLabel = androidKind === 'samsung'
        ? 'قائمة المتصفح <strong>⋮</strong> أو أيقونة القائمة'
        : androidKind === 'firefox'
          ? 'قائمة <strong>Firefox</strong>'
          : 'قائمة المتصفح <strong>⋮</strong> أعلى يمين الشاشة';

      const androidStepTwo = androidKind === 'samsung'
        ? 'اختر <strong>إضافة صفحة إلى</strong> ثم <strong>الشاشة الرئيسية</strong>'
        : 'اختر <strong>تثبيت التطبيق</strong> / <strong>Install app</strong> — أو <strong>إضافة إلى الشاشة الرئيسية</strong>';

      const installAppName = this.isAdminInstallSurface() ? 'LMS ADMIN' : 'LMS';

      const androidSteps = `
        <ol class="pwa-onboard-steps">
          <li><span class="step-num">1</span><span>استخدم <strong>Chrome</strong> (مش واتساب / فيسبوك)</span></li>
          <li><span class="step-num">2</span><span>افتح ${androidMenuLabel}</span></li>
          <li><span class="step-num">3</span><span>${androidStepTwo}</span></li>
          <li><span class="step-num">4</span><span>أكّد الاسم <strong>${installAppName}</strong> ثم افتح الأيقونة من الشاشة الرئيسية</span></li>
        </ol>
        <div class="pwa-onboard-note"><i class="ti ti-home-plus"></i> ${this.androidManualInstallMessage()}</div>`;

      const androidNativeBlock = `
        <p style="font-size:13px;color:#555;line-height:1.6;margin:0 0 12px;">
          اضغط <strong>إضافة للشاشة الرئيسية</strong> عشان تظهر نافذة التثبيت. لو مظهرتش، نفّذ الخطوات تحت من قائمة Chrome.
        </p>`;

      const inAppBlock = `
        <p style="font-size:13px;color:#555;line-height:1.6;margin:0 0 12px;">
          أنت داخل متصفح التطبيق (مش Chrome). التثبيت بيشتغل من <strong>Chrome</strong> فقط.
        </p>
        <div class="pwa-onboard-note"><i class="ti ti-brand-chrome"></i> اضغط الزر بالأسفل عشان تفتح الموقع في Chrome، وبعدين ثبّت التطبيق من هناك.</div>`;

      let bodyHtml;
      if (isIOS) {
        bodyHtml = iosSteps;
      } else if (inApp) {
        bodyHtml = inAppBlock;
      } else if (isAndroid || platform === 'other') {
        bodyHtml = `${androidNativeBlock}${androidSteps}`;
      } else {
        bodyHtml = androidSteps;
      }

      const subtitle = isIOS
        ? 'مطلوب على الآيفون — Safari'
        : inApp
          ? 'افتح Chrome للتثبيت'
          : (this.isAdminInstallSurface() ? 'ثبّت تطبيق الإدارة LMS ADMIN' : 'ثبّت التطبيق من Chrome');

      const primaryBtn = isIOS
        ? ''
        : inApp
          ? '<button class="btn btn-gold" id="pwa-open-chrome" type="button"><i class="ti ti-brand-chrome"></i> فتح في Chrome</button>'
          : '<button class="btn btn-gold" id="pwa-install-now" type="button"><i class="ti ti-home-plus"></i> <span id="pwa-install-now-label">إضافة للشاشة الرئيسية</span></button>';

      const headTitle = this.isAdminInstallSurface() ? 'ثبّت LMS ADMIN' : 'ثبّت LMS للمتابعة';

      overlay.innerHTML = `
        <div class="pwa-onboard-modal">
          <div class="pwa-onboard-head">
            <div class="pwa-icon"><img src="assets/images/logo-mark.png" alt="LMS"/></div>
            <h3>${headTitle}</h3>
            <p>${subtitle}</p>
            ${deviceBadge}
          </div>
          <div class="pwa-onboard-body">
            ${bodyHtml}
            <div class="pwa-onboard-actions">
              ${primaryBtn}
              <button class="btn btn-gold" id="pwa-install-confirm" type="button"><i class="ti ti-check"></i> ${isIOS ? 'فتحت من الأيقونة — Opened from icon' : 'تم التثبيت وفتحت من الأيقونة'}</button>
              <button class="btn btn-ghost" id="pwa-install-later" type="button">متابعة في المتصفح</button>
            </div>
          </div>
        </div>`;

      document.body.appendChild(overlay);
      document.body.classList.add('pwa-onboard-lock');

      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearInterval(poll);
        window.removeEventListener('focus', onFocus);
        document.removeEventListener('visibilitychange', onFocus);
        this._closeOverlay('pwa-install-overlay');
        resolve();
      };

      const tryFinishIfInstalled = () => {
        if (this.isStandalone()) finish();
      };

      const onFocus = () => tryFinishIfInstalled();
      window.addEventListener('focus', onFocus);
      document.addEventListener('visibilitychange', onFocus);
      const poll = setInterval(tryFinishIfInstalled, 800);

      this._wireInstallNowButton(overlay.querySelector('#pwa-install-now'), overlay);
      this._syncInstallNowButton();
      if (isAndroid && !inApp) {
        this._waitForAndroidInstallPrompt(8000).then((ok) => {
          this._syncInstallNowButton();
          if (ok) {
            this._showInstallTip(overlay, true, 'جاهز — اضغط <strong>إضافة للشاشة الرئيسية</strong>.');
          } else {
            this._showInstallTip(overlay, false, this.androidManualInstallMessage());
          }
        });
      }
      overlay.querySelector('#pwa-open-chrome')?.addEventListener('click', () => this.openInAndroidChrome());
      overlay.querySelector('#pwa-install-later')?.addEventListener('click', finish);
      overlay.querySelector('#pwa-install-confirm')?.addEventListener('click', () => {
        if (this.isStandalone()) {
          finish();
          return;
        }
        this._showInstallTip(overlay, false, isIOS
          ? 'لسه فاتح من Safari. بعد ما تضيف الأيقونة، اقفل الصفحة وافتح <strong>LMS</strong> من الشاشة الرئيسية.'
          : 'لسه فاتح من المتصفح. بعد التثبيت اقفل التبويب وافتح أيقونة <strong>LMS</strong> من الشاشة الرئيسية.');
        overlay.querySelector('#pwa-install-later')?.classList.remove('is-hidden');
      });
    });
  },

  async _loadPushScript() {
    if (window.BLSPush) return;
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'assets/js/push.js?v=87';
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  },

  _notifyToast(msg, type = 'info') {
    if (window.BLS?.toast) BLS.toast(msg, type);
    else if (type === 'error') console.warn('[push]', msg);
  },

  async maybeShowNotificationPrompt(force = false) {
    if (!this.isAuthenticated()) return;
    if (!('Notification' in window)) return;
    if (document.getElementById('pwa-notif-overlay')) return;
    // Honor "Not now" for the rest of this browser session (even if force=true).
    if (sessionStorage.getItem('lms-notif-skipped')) return;
    if (!force && localStorage.getItem('lms-notif-done')) return;

    let configured = false;
    try {
      await this._loadPushScript();
      configured = await BLSPush.isConfigured();
    } catch {
      configured = false;
    }
    // Don't auto-prompt when server push is off — settings page covers that case.
    if (!configured) return;

    if (Notification.permission === 'granted') {
      try {
        await this._loadPushScript();
        const st = await BLSPush.status();
        if (st.subscribed) {
          localStorage.setItem('lms-notif-done', '1');
          return;
        }
      } catch (_) { /* continue to prompt subscribe */ }
    }

    if (Notification.permission === 'denied') {
      if (!force || localStorage.getItem('lms-notif-denied-hint')) return;
      localStorage.setItem('lms-notif-denied-hint', '1');
      this._showNotificationModal({ denied: true, configured });
      return;
    }

    if (Notification.permission !== 'default' && !force) {
      try {
        await this._loadPushScript();
        const st = await BLSPush.status();
        if (st.subscribed) {
          localStorage.setItem('lms-notif-done', '1');
          return;
        }
      } catch (_) { /* show prompt */ }
    }

    this._showNotificationModal({ denied: false, configured });
  },

  _showNotificationModal({ denied, configured = true }) {
    if (document.getElementById('pwa-notif-overlay')) return;

    const overlay = document.createElement('div');
    overlay.id = 'pwa-notif-overlay';
    overlay.className = 'pwa-onboard-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');

    const serverOff = !configured && !denied;
    overlay.innerHTML = `
      <div class="pwa-onboard-modal">
        <div class="pwa-onboard-head">
          <div class="pwa-icon"><i class="ti ti-bell"></i></div>
          <h3>${serverOff ? 'الإشعارات غير جاهزة' : 'فعّل الإشعارات'}</h3>
          <p>${serverOff
            ? 'Push is not configured on the server yet'
            : 'Enable notifications — stay updated on assignments, messages &amp; exams'}</p>
        </div>
        <div class="pwa-onboard-body">
          ${denied
            ? `<p style="font-size:13px;color:#555;line-height:1.6;">الإشعارات متوقفة. فعّلها من إعدادات المتصفح/الجهاز ثم ارجع للتطبيق.</p>
               <div class="pwa-onboard-note">Settings → Site Settings → Notifications → Allow</div>`
            : serverOff
              ? `<p style="font-size:13px;color:#555;line-height:1.6;margin:0 0 12px;">
                   السيرفر مش جاهز لإرسال إشعارات الأجهزة دلوقتي. جرّب تاني بعد شوية، أو من الإعدادات: Push Notification Settings.
                 </p>
                 <div class="pwa-onboard-note"><i class="ti ti-info-circle"></i> للإدارة: فعّل VAPID بمفتاحي الدفع ثم أعد تشغيل الـ API.</div>`
              : `<p style="font-size:13px;color:#555;line-height:1.6;margin:0 0 12px;">
                 فعّل الإشعارات عشان توصلك رسائل المدرسين، الواجبات، والامتحانات فوراً.
               </p>
               <div class="pwa-onboard-note"><i class="ti ti-info-circle"></i> على الموبايل: ثبّت التطبيق على الشاشة الرئيسية وافتحه من هناك، بعدين فعّل الإشعارات.</div>`}
          <div id="pwa-notif-error" style="display:none;color:#B3261E;font-size:12px;font-weight:700;margin:0 0 10px;"></div>
          <div class="pwa-onboard-actions">
            ${denied || serverOff
              ? '<button class="btn btn-gold" id="pwa-notif-close">حسناً — OK</button>'
              : `<button class="btn btn-gold" id="pwa-notif-enable"><i class="ti ti-bell-ringing"></i> Enable Notifications — تفعيل</button>
                 <button class="btn btn-ghost" id="pwa-notif-later">Not now — ليس الآن</button>`}
          </div>
        </div>
      </div>`;

    document.body.appendChild(overlay);
    document.body.classList.add('pwa-onboard-lock');

    const close = () => {
      this._closeOverlay('pwa-notif-overlay');
    };

    overlay.querySelector('#pwa-notif-close')?.addEventListener('click', close);

    overlay.querySelector('#pwa-notif-later')?.addEventListener('click', () => {
      sessionStorage.setItem('lms-notif-skipped', '1');
      close();
    });

    overlay.querySelector('#pwa-notif-enable')?.addEventListener('click', async () => {
      const btn = overlay.querySelector('#pwa-notif-enable');
      const errEl = overlay.querySelector('#pwa-notif-error');
      if (errEl) { errEl.style.display = 'none'; errEl.textContent = ''; }
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="ti ti-loader"></i> جاري التفعيل…';
      }
      try {
        await this._loadPushScript();
        await BLSPush.enable();
        localStorage.setItem('lms-notif-done', '1');
        this._notifyToast('تم تفعيل الإشعارات على هذا الجهاز', 'success');
        close();
      } catch (err) {
        const msg = err?.message || 'تعذّر تفعيل الإشعارات';
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = '<i class="ti ti-bell-ringing"></i> Enable Notifications — تفعيل';
        }
        if (errEl) {
          errEl.style.display = 'block';
          errEl.innerHTML = `<i class="ti ti-alert-circle"></i> ${msg}`;
        }
        if (Notification.permission === 'denied') {
          localStorage.setItem('lms-notif-denied-hint', '1');
        }
        this._notifyToast(msg, 'error');
      }
    });
  },

  _closeOverlay(id) {
    const el = document.getElementById(id);
    if (el) el.remove();
    if (!document.querySelector('.pwa-onboard-overlay')) {
      document.body.classList.remove('pwa-onboard-lock');
    }
  },

  showUpdateBanner(reg) {
    const waiting = (reg && reg.waiting) || (this._swReg && this._swReg.waiting);
    if (waiting) {
      this._swUserReload = true;
      waiting.postMessage({ type: 'SKIP_WAITING' });
      waiting.postMessage('SKIP_WAITING');
      return;
    }
    if (window.__blsSwReloading) return;
    window.__blsSwReloading = true;
    location.reload();
  },

  setupLiveSync() {
    if (this._liveSetup) return;
    this._liveSetup = true;
    this._liveBootTries = 0;
    const boot = () => {
      if (!this.isAuthenticated()) return;
      if (!document.body.classList.contains('dashboard-layout')) {
        if (this._liveBootTries++ < 40) setTimeout(boot, 250);
        return;
      }
      if (!window.API) {
        if (this._liveBootTries++ < 40) setTimeout(boot, 250);
        return;
      }
      this._liveBootTries = 0;

      this._liveSig = null;
      this._livePollMs = this.isStandalone() ? 120000 : 180000;

      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) this.refreshLive('visible');
      });
      window.addEventListener('focus', () => this.refreshLive('focus'));

      this._liveTimer = setInterval(() => {
        if (!document.hidden) this.refreshLive('poll');
      }, this._livePollMs);

      setTimeout(() => this.refreshLive('boot'), 1500);
    };
    boot();
  },

  /** Refresh badges; hydrate current page only when explicitly warranted. */
  async refreshLive(reason = 'poll') {
    if (!this.isAuthenticated() || document.hidden) return;
    if (!window.API || typeof BLSAuth === 'undefined') return;
    // Coalesce concurrent calls so a push arriving mid-poll is not dropped.
    if (this._liveBusy) {
      this._livePendingReason = reason;
      return;
    }
    this._liveBusy = true;

    try {
      const forceCounts = reason === 'force' || reason === 'manual' || reason === 'push';
      const counts = await API.school.navCounts({ force: forceCounts });
      const sig = JSON.stringify(counts);
      const changed = this._liveSig != null && sig !== this._liveSig;
      const prevNotif = this._lastNotifCount ?? counts.unreadNotifications;
      const prevMsg = this._lastMsgCount ?? counts.unreadMessages;
      this._liveSig = sig;
      this._lastNotifCount = counts.unreadNotifications;
      this._lastMsgCount = counts.unreadMessages;

      if (window.BLS?.updateNavCounts) BLS.updateNavCounts(counts);

      const page = document.body.dataset.blsPage || '';
      // Pages that keep their own live listeners (notifications) or are cheap dashboards.
      const HYDRATE_ON_CHANGE = new Set(['dashboard', 'progress', 'attendance']);
      // Never full-hydrate messages from live/push/boot — use soft path instead.
      const isMessages = page === 'messages';
      const forceHydrate = reason === 'force' || reason === 'manual';
      const shouldHydrate = forceHydrate
        || (changed && HYDRATE_ON_CHANGE.has(page) && !isMessages);

      if (shouldHydrate) {
        let user = null;
        try { user = JSON.parse(localStorage.getItem('bls_user') || 'null'); } catch (_) { /* ignore */ }
        const role = user?.role;
        if (role && page && window.BLSPages) {
          this._pulseSync();
          BLSPages.hydrate(role, page);
        }
      }

      // Soft message refresh: badge already updated; merge inbound without wiping composer.
      if (isMessages && (changed || reason === 'push' || reason === 'visible' || reason === 'focus')) {
        const msgBump = (counts.unreadMessages || 0) !== (prevMsg || 0) || reason === 'push';
        if (msgBump && typeof window.BLSMessages?.softRefresh === 'function') {
          window.BLSMessages.softRefresh({ reason, counts }).catch(() => {});
        }
      }

      // Always notify lightweight listeners (notifications pages reload list).
      if (changed || reason === 'push' || reason === 'boot' || forceHydrate) {
        window.dispatchEvent(new CustomEvent('bls:live-refresh', {
          detail: { reason, counts, hydrated: !!shouldHydrate },
        }));
      }

      if (changed && counts.unreadNotifications > prevNotif && this.isMobile() && navigator.vibrate) {
        navigator.vibrate(12);
      }
      if (changed && counts.unreadNotifications > prevNotif) {
        document.querySelectorAll('.tb-icon').forEach((el) => {
          if (el.querySelector('.ti-bell') || el.querySelector('.notif-dot')) {
            el.classList.remove('bls-bell-shake');
            void el.offsetWidth;
            el.classList.add('bls-bell-shake');
          }
        });
      }
    } catch (_) { /* offline or session expired */ }
    finally {
      this._liveBusy = false;
      const pending = this._livePendingReason;
      this._livePendingReason = null;
      if (pending) {
        queueMicrotask(() => this.refreshLive(pending));
      }
    }
  },

  _pulseSync() {
    document.body.classList.add('bls-syncing');
    clearTimeout(this._syncPulseTimer);
    this._syncPulseTimer = setTimeout(() => document.body.classList.remove('bls-syncing'), 700);
  },

  setupUpdateNotification() {
    /* SW update banner is wired in registerSW() */
  },

  formatDate(d) {
    const iso = String(d ?? '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) {
      const y = Number(iso[1]); const mo = Number(iso[2]); const day = Number(iso[3]);
      const dow = new Date(Date.UTC(y, mo - 1, day, 12, 0, 0)).getUTCDay();
      const daysEn = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const daysAr = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
      const monthsEn = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
      const ar = window.BLSLang && BLSLang.isAr();
      return `${ar ? daysAr[dow] : daysEn[dow]}, ${day} ${monthsEn[mo - 1]} ${y}`;
    }
    const locale = (window.BLSLang && BLSLang.isAr()) ? 'ar-EG' : 'en-GB';
    return new Date(d).toLocaleDateString(locale, {
      timeZone: 'Africa/Cairo',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  },

  /** Upload / event timestamps in Egypt time (Africa/Cairo). */
  formatDateTime(d) {
    if (d == null || d === '') return '—';
    const date = d instanceof Date ? d : new Date(d);
    if (Number.isNaN(date.getTime())) return '—';
    const locale = (window.BLSLang && BLSLang.isAr()) ? 'ar-EG' : 'en-GB';
    return date.toLocaleString(locale, {
      timeZone: 'Africa/Cairo',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  },

  todaySubtitle() {
    return BLSApp.formatDate(new Date());
  },
};

window.BLSApp = BLSApp;
document.addEventListener('DOMContentLoaded', () => BLSApp.init());
