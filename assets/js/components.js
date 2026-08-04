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
      const runHydrate = () => BLSPages.hydrate(role, opts.page);
      runHydrate();
      window.addEventListener('load', runHydrate, { once: true });
      setTimeout(runHydrate, 250);
    }

    // Re-apply translations if language changes while page is open
    if (!this._langHooked) {
      this._langHooked = true;
      window.addEventListener('bls:lang', () => {
        if (window.BLSPages && this._lastPageOpts) {
          try { BLSPages.hydrate(this._lastPageOpts.role, this._lastPageOpts.page); } catch (_) { /* ignore */ }
        }
      });
    }
  },

  /** Build sidebar user block from the logged-in session (falls back to nav-config). */
  _sessionUser(role, config) {
    const u = (window.BLSAuth && BLSAuth.currentUser) || null;
    if (!u) return config.user;
    const initials = (u.fullName || u.username || 'U').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
    const badge = role === 'student'
      ? (u.metadata?.grade || u.studentCode || u.role || 'STUDENT')
      : (u.studentCode || u.metadata?.grade || (u.role || role).toUpperCase());
    const badgeClass = role === 'student' ? 'grade-badge' : 'role-badge';
    return {
      name: u.fullName || u.username || 'User',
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
    API.request('/school/nav-counts').then((c) => this.updateNavCounts(c)).catch(() => {});
  },

  /** Lightweight client-side guard. Returns false (and redirects) when access is denied. */
  _guard(role, loginPage) {
    let token = null, user = null;
    try {
      token = localStorage.getItem('bls_access');
      user = JSON.parse(localStorage.getItem('bls_user') || 'null');
    } catch (_) { /* ignore */ }

    if (!token) { location.replace(loginPage); return false; }

    // If a session exists for a different role, send the user to their own dashboard.
    if (user && user.role && user.role !== role) {
      const dash = {
        student: 'student-dashboard.html',
        parent: 'parent-dashboard.html',
        teacher: 'teacher-dashboard.html',
        admin: 'admin-dashboard.html',
      }[user.role];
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

    let navHtml = '';
    config.sections.forEach(sec => {
      navHtml += `<div class="sb-sec"><div class="sb-sec-title">${secLabel(sec)}</div>`;
      sec.items.forEach(item => {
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
    const schoolLine = ar ? 'مدرسة اللغات' : 'LANGUAGE SCHOOL';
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
        <div class="sb-logo-box"><img src="${BLS_LOGO_MARK}" alt="Bristol"/></div>
        <div class="sb-logo-text"><h3>BRISTOL</h3><p>${schoolLine}</p></div>
      </div>
      <div class="sb-user">
        ${u.avatarUrl
          ? `<img class="sb-avatar bls-avatar" data-bls-avatar="${escAttr(u.avatarUrl)}" alt="" style="width:48px;height:48px;border-radius:50%;object-fit:cover;"/>`
          : `<div class="sb-avatar">${escAttr(u.avatar)}</div>`}
        <h4>${escAttr(u.name)}</h4>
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
        { id: 'exams', label: 'Exams', icon: 'ti-clipboard-check', href: 'student-exams.html' },
        { id: 'messages', label: 'Chat', icon: 'ti-message', href: 'student-messages.html' },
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
        { id: 'accounts', label: 'Accounts', icon: 'ti-user-cog', href: 'admin-accounts.html' },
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
    if (m) m.classList.add('show');
  },

  closeModal(id) {
    const m = document.getElementById(id);
    if (m) m.classList.remove('show');
  },

  confirmAction(msg, callback) {
    const text = window.BLSLang ? BLSLang.tx(msg) : msg;
    if (confirm(text)) callback();
  }
};

window.BLS = BLS;

document.addEventListener('click', e => {
  if (e.target.classList.contains('modal-overlay')) {
    e.target.classList.remove('show');
  }
});
