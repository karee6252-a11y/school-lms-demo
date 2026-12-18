/* Bristol Language School — UI Components */
const BLS_LOGO_MARK = 'assets/images/logo-mark.png';

const BLS = {
  initPage(opts) {
    const role = opts.role;
    const config = BLS_NAV[role];
    if (!config) return;

    this._lastPageOpts = opts;

    if (opts.page) document.body.dataset.blsPage = opts.page;

    if (window.BLS_REQUIRE_AUTH !== false && !this._guard(role, config.logout)) return;

    document.body.classList.add('dashboard-layout');
    document.body.dataset.blsRole = role;
    if (config.bodyClass) document.body.classList.add(config.bodyClass);

    if (window.BLSAuth?.applySchoolTheme) {
      BLSAuth.applySchoolTheme(BLSAuth.currentUser);
    }

    this._applyDocumentBrand();
    this._renderSidebar(role, config, opts.page);
    this._renderTopbar(opts);
    this._renderMobileBar(role, opts.page);
    this._bindNavClose();
    if (window.BLSLang) {
      BLSLang.apply();
      BLSLang.mountSwitcher();
      BLSLang._syncSwitcher();
    }

    // Hydrate page content from API when bls-live.js is loaded.
    if (window.BLSPages && typeof BLSPages.hydrate === 'function') {
      BLSPages.hydrate(role, opts.page);
    }

    // Re-apply translations if language changes while page is open
    if (!this._langHooked) {
      this._langHooked = true;
      window.addEventListener('bls:lang', () => {
        if (window.BLSLang) {
          try { BLSLang.apply(); } catch (_) { /* ignore */ }
        }
        if (this._lastPageOpts && window.BLSPages?.hydrate) {
          try { BLSPages.hydrate(this._lastPageOpts.role, this._lastPageOpts.page, { force: true }); } catch (_) { /* ignore */ }
        }
      });
    }

    if (window.BLSAuth?.isAuthenticated && typeof BLSAuth.me === 'function') {
      BLSAuth.me().then((fresh) => {
        if (!fresh || !this._lastPageOpts) return;
        const expected = this._lastPageOpts.role;
        // Re-check after authoritative /auth/me (covers role changes + stale localStorage).
        if (expected && fresh.role && fresh.role !== expected) {
          const login = BLS_NAV[expected]?.logout || '/';
          const dash = (window.BLSAuth && BLSAuth.dashboardFor)
            ? BLSAuth.dashboardFor(fresh.role)
            : login;
          location.replace(dash || login);
          return;
        }
        const cfg = BLS_NAV[this._lastPageOpts.role];
        if (!cfg) return;
        this._applyDocumentBrand();
        this._renderSidebar(this._lastPageOpts.role, cfg, this._lastPageOpts.page);
      }).catch(() => {});
    }
  },

  arabicNameOf(user) {
    if (!user) return '';
    const meta = user.metadata || {};
    return String(meta.arabicName || meta.arabic_name || user.arabicName || user.fullNameAr || '').trim();
  },

  displayName(user) {
    const en = String(user?.fullName || user?.full_name || user?.username || '').trim();
    const arName = this.arabicNameOf(user);
    const ar = window.BLSLang
      ? BLSLang.isAr()
      : (document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl');
    if (ar && arName) return arName;
    return en || arName || 'User';
  },

  /**
   * School branding for sidebar/chrome.
   * Prefer deployment BLS_SCHOOL_NAME (official display), then /auth/me schoolName.
   */
  schoolBrand() {
    const u = (window.BLSAuth && BLSAuth.currentUser) || null;
    const fromAuth = String(u?.schoolName || u?.school_name || '').trim();
    const fromCfg = String(window.BLS_SCHOOL_NAME || '').trim();
    const slug = String(
      u?.schoolSlug || u?.school_slug || window.BLS_SCHOOL_SLUG || ''
    ).trim();
    // Config is the official per-deployment display name; auth backs it up.
    let full = fromCfg || fromAuth;
    if (!full && slug) {
      full = slug.replace(/\d+$/, '').replace(/[-_]+/g, ' ').trim();
    }
    if (!full) full = 'School';
    const parts = full.split(/\s+/).filter(Boolean);
    const title = (parts[0] || 'School').toUpperCase();
    const subtitle = parts.length > 1 ? parts.slice(1).join(' ').toUpperCase() : '';
    const shortName = parts[0] || title;
    return { full, title, subtitle, shortName, alt: full };
  },

  /** Keep browser tab title aligned with the active school brand. */
  _applyDocumentBrand() {
    try {
      const { shortName } = this.schoolBrand();
      if (!shortName || !document.title) return;
      if (/^[—–-]\s*/.test(document.title)) return;
      document.title = document.title.replace(
        /^[^—–-]+?\s*[—–-]\s*/,
        `${shortName} — `
      );
    } catch (_) { /* ignore */ }
  },

  /** Build sidebar user block from the logged-in session (falls back to nav-config). */
  _sessionUser(role, config) {
    const u = (window.BLSAuth && BLSAuth.currentUser) || null;
    if (!u) return config.user;
    const shown = this.displayName(u);
    const initials = (shown || u.username || 'U').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
    const badge = role === 'student'
      ? (u.metadata?.grade || u.studentCode || u.role || 'STUDENT')
      : (u.studentCode || u.metadata?.grade || (u.role || role).toUpperCase());
    const badgeClass = role === 'student' ? 'grade-badge' : 'role-badge';
    return {
      name: shown || u.username || 'User',
      id: u.studentCode || u.email || u.username || '',
      avatar: initials,
      avatarUrl: u.avatarUrl || u.metadata?.avatar_url || null,
      badge,
      badgeClass,
    };
  },

  /** Initials fallback or img placeholder; call hydrateAvatars() after insert. */
  avatarHtml(name, avatarUrl, size = 36) {
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const initials = String(name || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';
    const style = `width:${size}px;height:${size}px;border-radius:50%;object-fit:cover;flex-shrink:0;`;
    if (avatarUrl) {
      return `<img class="bls-avatar" data-bls-avatar="${esc(avatarUrl)}" alt="" width="${size}" height="${size}" style="${style}background:#E8EBF2;"/>`;
    }
    return `<div class="bls-avatar" style="${style}background:#1B2E6B;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:${Math.max(10, Math.round(size * 0.34))}px;font-weight:700;">${esc(initials)}</div>`;
  },

  hydrateAvatars(root = document) {
    if (!window.BLSAuth?.avatarBlobUrl) return;
    root.querySelectorAll('img[data-bls-avatar]').forEach((img) => {
      if (img.dataset.blsHydrated) return;
      img.dataset.blsHydrated = '1';
      const url = img.getAttribute('data-bls-avatar');
      BLSAuth.avatarBlobUrl(url).then((blobUrl) => {
        img.src = blobUrl;
      }).catch(() => {
        const initials = (img.alt || '?').slice(0, 2);
        const ph = document.createElement('div');
        ph.className = 'bls-avatar';
        ph.style.cssText = img.style.cssText + 'background:#1B2E6B;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-weight:700;';
        ph.textContent = initials;
        img.replaceWith(ph);
      });
    });
  },

  /** Patch sidebar + topbar badges from nav-counts (shared with live sync). */
  updateNavCounts(c) {
    if (!c) return;
    const role = window.BLSAuth?.currentUser?.role;
    const byType = c.unreadByType || {};
    const sum = (...types) => types.reduce((n, t) => n + (byType[t] || 0), 0);
    // Every nav item that can be the target of a notification gets its own
    // badge (in addition to the Notifications bell), keyed by a substring
    // of its href so it works across every role's page names.
    const map = {
      assignments: role === 'teacher' ? c.pendingSubmissions : c.pendingAssignments,
      exams: role === 'teacher' ? c.pendingEssayGrading : sum('exam', 'grading'),
      messages: c.unreadMessages,
      notifications: c.unreadNotifications,
      materials: role === 'student' ? sum('lesson') : undefined,
      announcements: (role === 'teacher' || role === 'admin') ? sum('announcement') : undefined,
      'password-requests': role === 'admin' ? (c.pendingPasswordResets || sum('password_reset')) : undefined,
      'child-progress': role === 'parent' ? sum('lesson', 'assignment', 'exam', 'grading') : undefined,
      'weekly-plan': sum('weekly_plan'),
    };
    document.querySelectorAll('.sb-item').forEach((el) => {
      const href = el.getAttribute('href') || '';
      Object.entries(map).forEach(([key, val]) => {
        if (val == null) return;
        if (!href.includes(key)) return;
        const b = el.querySelector('.sb-badge');
        if (!val || val < 1) {
          if (b) b.remove();
          return;
        }
        let badge = b;
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'sb-badge';
          el.appendChild(badge);
        }
        badge.textContent = val;
      });
    });
    document.querySelectorAll('.tb-icon .notif-dot').forEach((dot) => {
      dot.style.display = c.unreadNotifications > 0 ? '' : 'none';
    });
  },

  /** Fetch nav badge counts and patch sidebar badges asynchronously. */
  _loadNavCounts(role) {
    if (!window.API || !BLSAuth.isAuthenticated) return;
    const get = API.school?.navCounts
      ? API.school.navCounts()
      : API.request('/school/nav-counts');
    get.then((c) => this.updateNavCounts(c)).catch(() => {});
  },

  /** Lightweight client-side guard. Returns false (and redirects) when access is denied. */
  _guard(role, loginPage) {
    let token = null, user = null;
    try {
      token = localStorage.getItem('bls_access');
      user = JSON.parse(localStorage.getItem('bls_user') || 'null');
    } catch (_) { /* ignore */ }

    if (!token) { location.replace(loginPage); return false; }

    // Prefer JWT role — bls_user can be stale after refresh / multi-tab login,
    // while APIs authorize from the access token only.
    let jwtRole = null;
    try {
      const payload = JSON.parse(atob(String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (payload && typeof payload.role === 'string') jwtRole = payload.role;
    } catch (_) { /* ignore malformed token; API will reject */ }

    const effectiveRole = jwtRole || (user && user.role) || null;

    // Keep bls_user.role aligned with the token so nav/me stay consistent.
    if (jwtRole && user && user.role !== jwtRole) {
      try {
        user.role = jwtRole;
        localStorage.setItem('bls_user', JSON.stringify(user));
      } catch (_) { /* ignore */ }
    }

    // If a session exists for a different role, send the user to their own dashboard.
    if (effectiveRole && effectiveRole !== role) {
      const dash = {
        student: 'student-dashboard.html',
        parent: 'parent-dashboard.html',
        teacher: 'teacher-dashboard.html',
        admin: 'admin-dashboard.html',
        hod: 'hod-dashboard.html',
      }[effectiveRole];
      location.replace(dash || loginPage);
      return false;
    }
    return true;
  },

  /** Clear the session and return to the login page. Wired into the Sign Out button. */
  logout(loginPage) {
    // Revoke on the server first (needs refresh token), then clear local storage.
    if (window.BLSAuth && typeof BLSAuth.logout === 'function') {
      BLSAuth.logout(loginPage);
    } else {
      try {
        localStorage.removeItem('bls_access');
        localStorage.removeItem('bls_refresh');
        localStorage.removeItem('bls_user');
      } catch (_) { /* ignore */ }
      location.href = loginPage;
    }
    return false;
  },

  _renderSidebar(role, config, activePage) {
    const existing = document.getElementById('sidebar');
    if (existing) existing.remove();
    const overlay = document.getElementById('overlay');
    if (!overlay) {
      const ov = document.createElement('div');
      ov.className = 'sb-overlay';
      ov.id = 'overlay';
      ov.onclick = () => BLSSidebar.close();
      document.body.prepend(ov);
    }

    const ar = (() => {
      if (window.BLSLang) return BLSLang.isAr();
      try { return localStorage.getItem('bls_lang') === 'ar'; } catch (_) { /* ignore */ }
      return document.documentElement.dataset.lang === 'ar';
    })();
    const u = this._sessionUser(role, config);
    const escAttr = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const itemLabel = (item) => {
      if (window.BLSLang) return BLSLang.navLabel(item);
      return ar && item.labelAr ? item.labelAr : item.label;
    };
    const secLabel = (sec) => {
      if (window.BLSLang) return BLSLang.sectionTitle(sec.title, sec.titleAr);
      return ar && sec.titleAr ? sec.titleAr : sec.title;
    };

    const kgAdmin = (() => {
      const u = window.BLSAuth?.currentUser;
      if (!u || u.role !== 'admin') return false;
      const meta = u.metadata || {};
      if (meta.kgStageAdmin === true || meta.kg_stage_admin === true) return true;
      const scope = String(meta.scope || meta.hodStage || meta.stage || '').toLowerCase().trim();
      return /^(kg|kindergarten|pre-?kg|kg-?only|kg-?stage)$/.test(scope);
    })();
    const kgHidden = new Set(['hods', 'analytics']);

    let navHtml = '';
    config.sections.forEach(sec => {
      const items = (sec.items || []).filter((item) => !(kgAdmin && kgHidden.has(item.id)));
      if (!items.length) return;
      navHtml += `<div class="sb-sec"><div class="sb-sec-title">${secLabel(sec)}</div>`;
      items.forEach(item => {
        const active = item.id === activePage ? ' active' : '';
        const badge = item.badge ? `<span class="sb-badge">${item.badge}</span>` : '';
        navHtml += `<a class="sb-item${active}" href="${item.href}"><i class="ti ${item.icon}"></i><span class="sb-item-label">${itemLabel(item)}</span>${badge}</a>`;
      });
      navHtml += '</div>';
    });

    const sidebar = document.createElement('aside');
    sidebar.className = 'sidebar';
    sidebar.id = 'sidebar';
    const signOut = window.BLSLang ? BLSLang.signOutLabel() : (ar ? 'تسجيل الخروج' : 'Sign Out');
    const langBlock = window.BLSLang ? BLSLang.sidebarBlock() : '';
    const brand = this.schoolBrand();
    const schoolLine = brand.subtitle
      || (ar ? 'مدرسة اللغات' : 'LANGUAGE SCHOOL');
    const badgeText = (() => {
      if (ar) {
        if (config.user?.badgeAr && (!u.badge || u.badge === config.user.badge)) return config.user.badgeAr;
        const roleMap = { STUDENT: 'طالب', PARENT: 'ولي الأمر', TEACHER: 'معلم', ADMIN: 'إدارة' };
        if (roleMap[String(u.badge || '').toUpperCase()]) return roleMap[String(u.badge).toUpperCase()];
      }
      return u.badge;
    })();

    sidebar.innerHTML = `
      <div class="sb-logo">
        <div class="sb-logo-box"><img src="${BLS_LOGO_MARK}" alt="${escAttr(brand.alt)}"/></div>
        <div class="sb-logo-text"><h3>${escAttr(brand.title)}</h3><p>${escAttr(schoolLine)}</p></div>
      </div>
      <div class="sb-user" data-no-i18n>
        ${u.avatarUrl
          ? `<img class="sb-avatar bls-avatar" data-bls-avatar="${escAttr(u.avatarUrl)}" alt="" style="width:48px;height:48px;border-radius:50%;object-fit:cover;"/>`
          : `<div class="sb-avatar">${escAttr(u.avatar)}</div>`}
        <h4 data-no-i18n>${escAttr(u.name)}</h4>
        <p>${escAttr(u.id)}</p>
        <div class="${escAttr(u.badgeClass)}">${escAttr(badgeText)}</div>
      </div>
      <nav class="sb-nav">${navHtml}</nav>
      ${langBlock}
      <div class="sb-logout">
        <a class="logout-btn" href="${config.logout}" onclick="return BLS.logout('${config.logout}')"><i class="ti ti-logout"></i> ${signOut}</a>
      </div>`;
    document.body.prepend(sidebar);
    this.hydrateAvatars(sidebar);
    this._loadNavCounts(role);
  },

  _renderTopbar(opts) {
    const topbar = document.getElementById('topbar');
    if (!topbar) return;

    const bi = (t) => (window.BLSLang ? BLSLang.bilingual(t) : t);
    const ph = (t) => (window.BLSLang ? BLSLang.phrase(t) : t);
    const title = bi(opts.title);
    let subtitle = opts.subtitle || '';
    if (window.BLSLang && /^\w+day,/.test(String(subtitle))) {
      /* leave dynamic dates; reformatted below if App helper exists */
    }
    if (window.BLSApp?.formatDate && opts.subtitleIsToday) {
      subtitle = BLSApp.formatDate(new Date());
    } else {
      subtitle = ph(subtitle);
    }

    let actions = opts.actions || '';
    if (!actions) {
      actions = `
        <div class="tb-icon" onclick="BLSApp.toggleTheme()" title="Toggle dark mode"><i class="ti ti-moon theme-toggle-icon" id="theme-icon"></i></div>
        <div class="tb-icon" onclick="location.href='${opts.notifLink || '#'}'" title="Notifications"><i class="ti ti-bell"></i><div class="notif-dot"></div></div>
        <div class="tb-icon" onclick="location.href='${opts.profileLink || '#'}'" title="Profile"><i class="ti ti-user"></i></div>`;
    }

    const menuLabel = window.BLSLang ? BLSLang.t('nav.menu') : 'Open menu';
    topbar.innerHTML = `
      <div class="topbar-left">
        <button class="menu-toggle" onclick="BLSSidebar.toggle()" aria-label="${menuLabel}"><i class="ti ti-menu-2"></i></button>
        <div>
          <h2>${title}</h2>
          <p>${subtitle}</p>
        </div>
      </div>
      <div class="tb-right">${actions}</div>`;
    if (window.BLSApp?.applyStoredPrefs) BLSApp.applyStoredPrefs();
  },

  _bindNavClose() {
    document.querySelectorAll('.sb-item').forEach(el => {
      el.addEventListener('click', () => {
        if (window.innerWidth <= 767) BLSSidebar.close();
      });
    });
  },

  /** Bottom quick nav for PWA on mobile (native app feel). */
  _renderMobileBar(role, activePage) {
    const existing = document.getElementById('bls-mobile-bar');
    if (existing) existing.remove();

    const tabs = {
      student: [
        { id: 'dashboard', label: 'Home', icon: 'ti-layout-dashboard', href: 'student-dashboard.html' },
        { id: 'assignments', label: 'Tasks', icon: 'ti-pencil', href: 'student-assignments.html' },
        { id: 'notifications', label: 'Alerts', icon: 'ti-bell', href: 'student-notifications.html' },
        { id: 'profile', label: 'Profile', icon: 'ti-user', href: 'student-profile.html' },
      ],
      teacher: [
        { id: 'dashboard', label: 'Home', icon: 'ti-layout-dashboard', href: 'teacher-dashboard.html' },
        { id: 'assignments', label: 'Tasks', icon: 'ti-pencil', href: 'teacher-assignments.html' },
        { id: 'exams', label: 'Exams', icon: 'ti-clipboard-check', href: 'teacher-exams.html' },
        { id: 'notifications', label: 'Alerts', icon: 'ti-bell', href: 'teacher-notifications.html' },
      ],
      parent: [
        { id: 'dashboard', label: 'Home', icon: 'ti-layout-dashboard', href: 'parent-dashboard.html' },
        { id: 'child-progress', label: 'Progress', icon: 'ti-chart-line', href: 'parent-child-progress.html' },
        { id: 'notifications', label: 'Alerts', icon: 'ti-bell', href: 'parent-notifications.html' },
        { id: 'profile', label: 'Profile', icon: 'ti-user', href: 'parent-profile.html' },
      ],
      admin: [
        { id: 'dashboard', label: 'Home', icon: 'ti-layout-dashboard', href: 'admin-dashboard.html' },
        { id: 'gallery', label: 'Gallery', icon: 'ti-photo', href: '/admin/gallery' },
        { id: 'notifications', label: 'Alerts', icon: 'ti-bell', href: 'admin-notifications.html' },
        { id: 'settings', label: 'Settings', icon: 'ti-settings', href: 'admin-settings.html' },
      ],
    }[role];

    if (!tabs) return;

    const bar = document.createElement('nav');
    bar.className = 'bls-mobile-bar';
    bar.id = 'bls-mobile-bar';
    bar.setAttribute('aria-label', 'Quick navigation');
    bar.innerHTML = tabs.map((t) => {
      const label = window.BLSLang ? BLSLang.mobileLabel(t.label) : t.label;
      return `<a href="${t.href}" class="${t.id === activePage ? 'active' : ''}"><i class="ti ${t.icon}"></i>${label}</a>`;
    }).join('');
    document.body.appendChild(bar);
  },

  toast(message, type = 'success') {
    let container = document.querySelector('.toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const icons = { success: 'ti-check', error: 'ti-x', info: 'ti-info-circle' };
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.setAttribute('role', 'alert');
    toast.innerHTML = `<i class="ti ${icons[type] || icons.info}"></i>`;
    const span = document.createElement('span');
    span.textContent = window.BLSLang ? BLSLang.tx(message) : message;
    toast.appendChild(span);
    container.appendChild(toast);

    const dismiss = () => {
      if (toast.classList.contains('toast-exit')) return;
      toast.classList.add('toast-exit');
      toast.addEventListener('animationend', () => toast.remove(), { once: true });
      setTimeout(() => toast.remove(), 400);
    };
    toast.addEventListener('click', dismiss);
    setTimeout(dismiss, 4000);
  },

  openModal(id) {
    const m = document.getElementById(id);
    if (!m) return;
    // Keep overlays on <body> so position:fixed tracks the viewport
    // (ancestors with transform/filter/overflow break fixed positioning).
    if (m.parentElement !== document.body) {
      document.body.appendChild(m);
    }
    m.classList.add('show');
    document.body.classList.add('bls-modal-open');
    document.body.dataset.blsModal = id;
    try {
      window.scrollTo({ top: window.scrollY, left: 0 });
    } catch (_) { /* ignore */ }
  },

  closeModal(id) {
    const m = id ? document.getElementById(id) : document.querySelector('.modal-overlay.show');
    if (m) {
      m.classList.remove('show');
      try {
        m.dispatchEvent(new CustomEvent('bls:modal-close', { bubbles: true }));
      } catch (_) { /* ignore */ }
    }
    if (!document.querySelector('.modal-overlay.show')) {
      document.body.classList.remove('bls-modal-open');
      delete document.body.dataset.blsModal;
    }
  },

  confirmAction(msg, callback) {
    const text = window.BLSLang ? BLSLang.tx(msg) : msg;
    if (confirm(text)) callback();
  },

  formatDateTime(d) {
    if (window.BLSApp && typeof BLSApp.formatDateTime === 'function') {
      return BLSApp.formatDateTime(d);
    }
    if (d == null || d === '') return '—';
    const date = d instanceof Date ? d : new Date(d);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleString('en-GB', {
      timeZone: 'Africa/Cairo',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  },
};

window.BLS = BLS;

window.BLSGradePick = {
  fill(el, classes, { allLabel, showAll = true } = {}) {
    if (!el) return [];
    if (!document.getElementById('bls-grade-check-css')) {
      const s = document.createElement('style');
      s.id = 'bls-grade-check-css';
      s.textContent = '.grade-checks{display:flex;flex-direction:column;gap:6px;max-height:180px;overflow:auto;padding:8px 10px;border:1px solid var(--border,#ddd);border-radius:10px;background:var(--bg,#fff)}.grade-checks label{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;cursor:pointer;margin:0}.grade-checks input{width:16px;height:16px;accent-color:var(--theme-primary,#1B2E6B);flex-shrink:0}.grade-checks .gc-all{border-bottom:1px solid var(--border,#eee);padding-bottom:6px;margin-bottom:2px}';
      document.head.appendChild(s);
    }
    const unique = [];
    const seen = new Set();
    (classes || []).forEach((c) => {
      const g = c.grade || c.name;
      if (!g || seen.has(g)) return;
      seen.add(g);
      unique.push({
        grade: g,
        label: c.name && c.grade && c.name !== c.grade ? `${c.name} (${c.grade})` : (c.grade ? `${c.grade}${c.subject ? ' · ' + c.subject : ''}` : g),
        subject: c.subject || '',
      });
    });
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (ch) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    el.classList.add('grade-checks');
    const allRow = showAll
      ? `<label class="gc-all"><input type="checkbox" data-all> ${esc(allLabel || 'كل فصولي — All my classes')}</label>`
      : '';
    el.innerHTML = unique.length
      ? allRow + unique.map((u) => `<label><input type="checkbox" value="${esc(u.grade)}" data-subject="${esc(u.subject)}"> ${esc(u.label)}</label>`).join('')
      : '<span style="color:#888;font-size:12px;">No classes assigned</span>';
    const all = el.querySelector('[data-all]');
    const boxes = [...el.querySelectorAll('input[type=checkbox]:not([data-all])')];
    all?.addEventListener('change', () => boxes.forEach((b) => { b.checked = all.checked; }));
    boxes.forEach((b) => b.addEventListener('change', () => {
      if (all) all.checked = boxes.length > 0 && boxes.every((x) => x.checked);
    }));
    if (unique.length === 1) {
      boxes[0].checked = true;
      if (all) all.checked = true;
    }
    return unique;
  },
  selected(el) {
    if (!el) return [];
    return [...el.querySelectorAll('input[type=checkbox]:not([data-all]):checked')].map((i) => i.value);
  },
  firstSubject(el) {
    const box = el?.querySelector('input[type=checkbox]:not([data-all]):checked');
    return box?.getAttribute('data-subject') || '';
  },
  /** Distinct subjects for currently checked classes (stable ids from data-subject). */
  subjectsForSelected(el) {
    if (!el) return [];
    const set = new Set();
    el.querySelectorAll('input[type=checkbox]:not([data-all]):checked').forEach((b) => {
      const s = (b.getAttribute('data-subject') || '').trim();
      if (s) set.add(s);
    });
    return [...set].sort((a, b) => a.localeCompare(b));
  },
};

document.addEventListener('click', e => {
  if (e.target.classList.contains('modal-overlay')) {
    const id = e.target.id;
    if (id) BLS.closeModal(id);
    else e.target.classList.remove('show');
    if (!document.querySelector('.modal-overlay.show')) {
      document.body.classList.remove('bls-modal-open');
      delete document.body.dataset.blsModal;
    }
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const open = document.querySelector('.modal-overlay.show');
  if (!open) return;
  BLS.closeModal(open.id || undefined);
});

if (!document.getElementById('bls-modal-lock-css')) {
  const s = document.createElement('style');
  s.id = 'bls-modal-lock-css';
  s.textContent = 'body.bls-modal-open{overflow:hidden;}';
  document.head.appendChild(s);
}
