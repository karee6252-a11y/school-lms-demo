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
          <source srcset="assets/images/splash.webp" type="image/webp"/>
          <img src="assets/images/splash.jpg" alt="" decoding="async" fetchpriority="high"/>
        </picture>`;
      (document.body || document.documentElement).appendChild(el);
      const hide = () => {
        el.classList.add('is-hiding');
        setTimeout(() => el.remove(), 280);
      };
      // ~0.7s on screen, then fade out
      setTimeout(hide, 700);
      // Safety: never block UI longer than 1.2s
      setTimeout(() => { if (el.parentNode) el.remove(); }, 1200);
    };

    if (document.body) paint();
    else document.addEventListener('DOMContentLoaded', paint, { once: true });
  } catch (_) { /* ignore */ }
})();

const BLSApp = {
  _deferredInstall: null,
  _onboardingRunning: false,

  init() {
    this.applyStoredPrefs();
    if (this.isStandalone()) document.body.classList.add('pwa-standalone');
    this.registerSW();
    this.setupUpdateNotification();
    this.setupPWAPrompt();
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
        <source srcset="assets/images/login-hero.webp" type="image/webp"/>
        <img src="assets/images/login-hero.jpg" alt="" decoding="async" loading="lazy"/>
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
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').then((reg) => {
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          nw?.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              this.showUpdateBanner();
            }
          });
        });
      }).catch(() => {});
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
    }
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

  setupPWAPrompt() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this._deferredInstall = e;
      // Capture native Android prompt; refresh modal if already open so Install button appears.
      if (this.isMobileDevice() && !this.isStandalone()) {
        const open = document.getElementById('pwa-install-overlay');
        if (open && !open.querySelector('#pwa-install-now')) {
          this._closeOverlay('pwa-install-overlay');
          this.showInstallModal();
        } else if (!open && !this._onboardingRunning) {
          this.runMobileOnboarding();
        }
      }
    });
    window.addEventListener('appinstalled', () => {
      this._deferredInstall = null;
      try { localStorage.removeItem('lms-install-skipped'); } catch (_) { /* ignore */ }
      this._closeOverlay('pwa-install-overlay');
      setTimeout(() => {
        if (this.isAuthenticated() && !this.isAuthSurface()) {
          this.maybeShowNotificationPrompt(true);
        }
      }, 600);
    });
  },

  /** Login / portal pages — install guide is OK here; notification wall is not. */
  isAuthSurface() {
    const p = (location.pathname || '').split('/').pop() || '';
    return /^(02_student_parent_login|03_teacher_login|04_admin_login|01_main_portal|index|forgot-password|reset-password|quick-register|teacher-register)\.html?$/i.test(p)
      || p === '' || p === '/';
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

  async runMobileOnboarding() {
    if (this._onboardingRunning) return;
    // Phones/tablets only — desktop/laptop must never see install steps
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
      // Give Android Chrome a moment to fire beforeinstallprompt so the Install button can appear.
      if (!this._deferredInstall && this.isAndroid()) {
        await new Promise((r) => setTimeout(r, 900));
      }
      // Blocks until the app is actually installed / opened from home screen.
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
    const hasNativePrompt = !!this._deferredInstall;
    const ua = navigator.userAgent || '';
    const isChromeIOS = /CriOS/i.test(ua);
    const isSamsung = /SamsungBrowser/i.test(ua);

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

      const androidMenuLabel = isSamsung
        ? 'قائمة المتصفح <strong>⋮</strong> أو أيقونة المنزل في شريط العنوان'
        : 'قائمة المتصفح <strong>⋮</strong> أعلى يمين Chrome';

      const androidSteps = `
        <ol class="pwa-onboard-steps">
          <li><span class="step-num">1</span><span>افتح ${androidMenuLabel}</span></li>
          <li><span class="step-num">2</span><span>اختر <strong>Install app</strong> / <strong>تثبيت التطبيق</strong> أو <strong>Add to Home screen</strong></span></li>
          <li><span class="step-num">3</span><span>أكّد الاسم <strong>LMS</strong> ثم افتح التطبيق من الشاشة الرئيسية</span></li>
        </ol>
        <div class="pwa-onboard-note"><i class="ti ti-lock"></i> <strong>التثبيت إجباري:</strong> لازم تثبّت التطبيق وتفتحه من الأيقونة عشان تقدر تستخدم المنصة على الموبايل.</div>`;

      const androidNativeBlock = `
        <p style="font-size:13px;color:#555;line-height:1.6;margin:0 0 12px;">
          اضغط <strong>تثبيت التطبيق</strong> بالأسفل — التثبيت مطلوب للمتابعة على الموبايل.
        </p>
        ${androidSteps}`;

      let bodyHtml;
      if (isIOS) {
        bodyHtml = iosSteps;
      } else if (isAndroid || platform === 'other') {
        bodyHtml = hasNativePrompt ? androidNativeBlock : androidSteps;
      } else {
        bodyHtml = androidSteps;
      }

      const subtitle = isIOS
        ? 'مطلوب على الآيفون — Safari'
        : 'مطلوب على أندرويد — Chrome';

      overlay.innerHTML = `
        <div class="pwa-onboard-modal">
          <div class="pwa-onboard-head">
            <div class="pwa-icon"><img src="assets/images/logo-mark.png" alt="LMS"/></div>
            <h3>ثبّت LMS للمتابعة</h3>
            <p>${subtitle}</p>
            ${deviceBadge}
          </div>
          <div class="pwa-onboard-body">
            ${bodyHtml}
            <div class="pwa-onboard-actions">
              ${!isIOS && hasNativePrompt
                ? '<button class="btn btn-gold" id="pwa-install-now"><i class="ti ti-download"></i> تثبيت التطبيق — Install</button>'
                : ''}
              <button class="btn btn-gold" id="pwa-install-confirm"><i class="ti ti-check"></i> ${isIOS ? 'فتحت من الأيقونة — Opened from icon' : 'تم التثبيت وفتحت من الأيقونة'}</button>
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

      const showMustInstallTip = () => {
        const tip = isIOS
          ? 'التثبيت إجباري: أضف التطبيق من Safari ثم افتحه من أيقونة الشاشة الرئيسية.'
          : 'التثبيت إجباري: ثبّت التطبيق من Chrome ثم افتحه من أيقونة الشاشة الرئيسية.';
        let tipEl = overlay.querySelector('.pwa-install-tip');
        if (!tipEl) {
          tipEl = document.createElement('p');
          tipEl.className = 'pwa-install-tip';
          tipEl.style.cssText = 'color:#B3261E;font-size:12px;font-weight:700;margin:0 0 10px;';
          overlay.querySelector('.pwa-onboard-note')?.insertAdjacentElement('beforebegin', tipEl)
            || overlay.querySelector('.pwa-onboard-actions')?.insertAdjacentElement('beforebegin', tipEl);
        }
        tipEl.innerHTML = `<i class="ti ti-alert-circle"></i> ${tip}`;
      };

      const onFocus = () => tryFinishIfInstalled();
      window.addEventListener('focus', onFocus);
      document.addEventListener('visibilitychange', onFocus);
      const poll = setInterval(tryFinishIfInstalled, 800);

      overlay.querySelector('#pwa-install-now')?.addEventListener('click', async () => {
        if (this._deferredInstall) {
          try {
            this._deferredInstall.prompt();
            const choice = await this._deferredInstall.userChoice;
            if (choice.outcome === 'accepted') {
              this._deferredInstall = null;
              // Chrome may still be in browser tab — wait for standalone/home open.
              showMustInstallTip();
              const tipEl = overlay.querySelector('.pwa-install-tip');
              if (tipEl) {
                tipEl.style.color = '#1F7A4D';
                tipEl.innerHTML = '<i class="ti ti-check"></i> تم التثبيت — افتح التطبيق الآن من الشاشة الرئيسية.';
              }
              return;
            }
            showMustInstallTip();
          } catch (_) {
            showMustInstallTip();
          }
        }
      });

      overlay.querySelector('#pwa-install-confirm')?.addEventListener('click', () => {
        if (this.isStandalone()) {
          finish();
          return;
        }
        showMustInstallTip();
      });
    });
  },

  async _loadPushScript() {
    if (window.BLSPush) return;
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = '/assets/js/push.js?v=87';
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

  showUpdateBanner() {
    if (document.getElementById('update-banner')) return;
    const banner = document.createElement('div');
    banner.id = 'update-banner';
    banner.className = 'pwa-banner show';
    banner.innerHTML = `
      <p><i class="ti ti-refresh"></i> A new version is available</p>
      <button class="btn btn-gold btn-sm" onclick="location.reload()">Update Now</button>`;
    document.body.appendChild(banner);
  },

  setupLiveSync() {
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
      this._livePollMs = this.isStandalone() ? 30000 : 45000;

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

  /** Refresh badges + current page content without full reload. */
  async refreshLive(reason = 'poll') {
    if (!this.isAuthenticated() || document.hidden) return;
    if (!window.API || typeof BLSAuth === 'undefined') return;

    try {
      const counts = await API.school.navCounts();
      const sig = JSON.stringify(counts);
      const changed = this._liveSig != null && sig !== this._liveSig;
      const prevNotif = this._lastNotifCount ?? counts.unreadNotifications;
      this._liveSig = sig;
      this._lastNotifCount = counts.unreadNotifications;

      if (window.BLS?.updateNavCounts) BLS.updateNavCounts(counts);

      const shouldHydrate =
        changed ||
        reason === 'boot' ||
        reason === 'visible' ||
        reason === 'focus' ||
        reason === 'push';

      if (shouldHydrate) {
        let user = null;
        try { user = JSON.parse(localStorage.getItem('bls_user') || 'null'); } catch (_) { /* ignore */ }
        const role = user?.role;
        const page = document.body.dataset.blsPage;
        if (role && page && window.BLSPages) {
          this._pulseSync();
          BLSPages.hydrate(role, page);
        }
        window.dispatchEvent(new CustomEvent('bls:live-refresh', { detail: { reason, counts } }));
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
  },

  _pulseSync() {
    document.body.classList.add('bls-syncing');
    clearTimeout(this._syncPulseTimer);
    this._syncPulseTimer = setTimeout(() => document.body.classList.remove('bls-syncing'), 700);
  },

  setupUpdateNotification() {
    navigator.serviceWorker?.addEventListener('controllerchange', () => {});
  },

  formatDate(d) {
    const locale = (window.BLSLang && BLSLang.isAr()) ? 'ar-EG' : 'en-GB';
    return new Date(d).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  },

  todaySubtitle() {
    return BLSApp.formatDate(new Date());
  },
};

window.BLSApp = BLSApp;
document.addEventListener('DOMContentLoaded', () => BLSApp.init());

// ========================================
// DEMO MODE BANNER (portfolio build only)
// ========================================
document.addEventListener('DOMContentLoaded', () => {
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;bottom:0;left:0;right:0;z-index:99999;background:#0F1D45;color:#fff;font-size:12px;padding:6px 12px;display:flex;justify-content:center;align-items:center;gap:10px;font-family:sans-serif;box-shadow:0 -2px 8px rgba(0,0,0,.15)';
  bar.innerHTML = '<span>نسخة عرض (Demo) — كل البيانات وهمية ومخزنة في متصفحك فقط</span>' +
    '<button id="__demoResetBtn2" style="background:#e8ecf5;color:#0F1D45;border:none;border-radius:6px;padding:3px 10px;cursor:pointer;font-size:12px">إعادة تعيين البيانات</button>';
  document.body.appendChild(bar);
  const btn = document.getElementById('__demoResetBtn2');
  if (btn) btn.addEventListener('click', () => { if (window.__resetPlatformDemoData) window.__resetPlatformDemoData(); });
});
