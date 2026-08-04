/* Bristol Language School — Frontend Auth API client */

function readMetaApiBase() {
  const meta = typeof document !== 'undefined' && document.querySelector('meta[name="bls-api-base"]');
  return meta && meta.content ? meta.content.trim() : '';
}

/**
 * Resolve backend API base URL:
 *  1. window.BLS_API_BASE (config.js or inline)
 *  2. <meta name="bls-api-base" content="https://api.example.com/api">
 *  3. localhost dev → port 4000 or same port
 *  4. same-origin /api (VPS/Nginx) — NOT valid on static-only hosts without meta/config
 */
function resolveApiBase() {
  if (typeof window !== 'undefined' && window.BLS_API_BASE) return window.BLS_API_BASE;
  const meta = readMetaApiBase();
  if (meta) return meta.replace(/\/$/, '').endsWith('/api') ? meta.replace(/\/$/, '') : `${meta.replace(/\/$/, '')}/api`;
  const host = (typeof location !== 'undefined' && location.hostname) || '';
  const port = (typeof location !== 'undefined' && location.port) || '';
  if (host === 'localhost' || host === '127.0.0.1' || host === '') {
    if (port && port !== '80' && port !== '443') {
      return `${location.protocol}//${host}:${port}/api`;
    }
    return 'http://localhost:4000/api';
  }
  return `${location.origin}/api`;
}

const BLSAuth = {
  API_BASE: resolveApiBase(),
  SCHOOL_SLUG: 'bristol',

  _store: {
    set(tokens, user, rememberMe = true) {
      localStorage.setItem('bls_access', tokens.accessToken);
      localStorage.setItem('bls_user', JSON.stringify(user));
      if (rememberMe) {
        localStorage.setItem('bls_remember', '1');
        if (tokens.refreshToken) localStorage.setItem('bls_refresh', tokens.refreshToken);
      } else {
        localStorage.setItem('bls_remember', '0');
        localStorage.removeItem('bls_refresh');
      }
      if (window.BLSAuth?.applySchoolTheme) {
        BLSAuth.applySchoolTheme(user);
      }
      if (window.BLSApp?.afterLogin) {
        setTimeout(() => BLSApp.afterLogin(), 300);
      }
    },
    clear() {
      localStorage.removeItem('bls_access');
      localStorage.removeItem('bls_refresh');
      localStorage.removeItem('bls_user');
      localStorage.removeItem('bls_remember');
      if (window.BLSAuth?.clearSchoolTheme) BLSAuth.clearSchoolTheme();
    },
    get access() { return localStorage.getItem('bls_access'); },
    get refresh() { return localStorage.getItem('bls_refresh'); },
    get user() {
      try { return JSON.parse(localStorage.getItem('bls_user') || 'null'); }
      catch { return null; }
    },
  },

  async login({ identifier, password, role, rememberMe = false }) {
    const res = await fetch(`${this.API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        identifier, password, role, schoolSlug: this.SCHOOL_SLUG, rememberMe: !!rememberMe,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Login failed');
    if (data.requires2FA) return data;
    this._store.set(
      { accessToken: data.accessToken, refreshToken: data.refreshToken },
      data.user,
      rememberMe
    );
    return data;
  },

  async verify2FA({ pendingToken, code, backupCode, rememberMe = true }) {
    const res = await fetch(`${this.API_BASE}/auth/2fa/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ pendingToken, code, backupCode }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Verification failed');
    this._store.set(
      { accessToken: data.accessToken, refreshToken: data.refreshToken },
      data.user,
      rememberMe
    );
    return data;
  },

  saveIdentifier(role, identifier) {
    localStorage.setItem(`bls_saved_id_${role}`, identifier);
  },

  getSavedIdentifier(role) {
    return localStorage.getItem(`bls_saved_id_${role}`) || '';
  },

  clearSavedIdentifier(role) {
    localStorage.removeItem(`bls_saved_id_${role}`);
  },

  _viewerUrl: null,
  _viewerPopHandler: null,

  _isMobileOrPwa() {
    const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
      || navigator.standalone === true;
    return standalone || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  },

  closeBlobViewer() {
    const el = document.getElementById('bls-blob-viewer');
    if (el) el.remove();
    if (this._viewerUrl) {
      URL.revokeObjectURL(this._viewerUrl);
      this._viewerUrl = null;
    }
    document.body.style.overflow = '';
    if (this._viewerPopHandler) {
      window.removeEventListener('popstate', this._viewerPopHandler);
      this._viewerPopHandler = null;
    }
  },

  /** In-app image viewer — pinch/zoom friendly, stays inside LMS. */
  openImageViewer(blob, filename) {
    this.closeBlobViewer();
    const blobUrl = URL.createObjectURL(blob);
    this._viewerUrl = blobUrl;
    const name = filename || 'image';
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const overlay = document.createElement('div');
    overlay.id = 'bls-blob-viewer';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#0F1D45;display:flex;flex-direction:column;';

    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;align-items:center;gap:10px;padding:10px 12px;padding-top:max(10px,env(safe-area-inset-top));background:#0A1630;color:#fff;flex-shrink:0;';
    bar.innerHTML = `
      <button type="button" id="bls-viewer-close" style="background:#C9A84C;color:#0F1D45;border:none;padding:10px 14px;border-radius:8px;font-weight:700;font-size:14px;cursor:pointer;white-space:nowrap;">
        ← رجوع
      </button>
      <span style="font-size:12px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;opacity:0.9;">${esc(name)}</span>
      <button type="button" id="bls-viewer-share" style="background:transparent;color:#C9A84C;border:1px solid #C9A84C;padding:8px 12px;border-radius:8px;font-size:12px;cursor:pointer;">حفظ</button>`;

    const wrap = document.createElement('div');
    wrap.style.cssText = 'flex:1;overflow:auto;display:flex;align-items:center;justify-content:center;background:#000;padding:8px;';
    const img = document.createElement('img');
    img.alt = name;
    img.src = blobUrl;
    img.style.cssText = 'max-width:100%;max-height:100%;object-fit:contain;';
    wrap.appendChild(img);

    overlay.appendChild(bar);
    overlay.appendChild(wrap);
    document.body.appendChild(overlay);
    document.body.style.overflow = 'hidden';

    document.getElementById('bls-viewer-close').addEventListener('click', () => {
      if (history.state?.blsViewer) history.back();
      else this.closeBlobViewer();
    });
    document.getElementById('bls-viewer-share').addEventListener('click', async () => {
      try {
        await this._saveBlob(blob, name, { openInline: false, skipViewer: true });
      } catch (e) {
        if (window.BLS?.toast) BLS.toast(e.message || 'Could not save', 'error');
      }
    });

    history.pushState({ blsViewer: true }, '');
    this._viewerPopHandler = () => {
      if (document.getElementById('bls-blob-viewer')) this.closeBlobViewer();
    };
    window.addEventListener('popstate', this._viewerPopHandler);
  },

  /** In-app PDF/file viewer — closing returns to the current LMS page. */
  openBlobViewer(blob, filename) {
    this.closeBlobViewer();
    const blobUrl = URL.createObjectURL(blob);
    this._viewerUrl = blobUrl;
    const name = filename || 'document';
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const overlay = document.createElement('div');
    overlay.id = 'bls-blob-viewer';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#0F1D45;display:flex;flex-direction:column;';

    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;align-items:center;gap:10px;padding:10px 12px;padding-top:max(10px,env(safe-area-inset-top));background:#0A1630;color:#fff;flex-shrink:0;';
    bar.innerHTML = `
      <button type="button" id="bls-viewer-close" style="background:#C9A84C;color:#0F1D45;border:none;padding:10px 14px;border-radius:8px;font-weight:700;font-size:14px;cursor:pointer;white-space:nowrap;">
        ← رجوع
      </button>
      <span style="font-size:12px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;opacity:0.9;">${esc(name)}</span>
      <button type="button" id="bls-viewer-share" style="background:transparent;color:#C9A84C;border:1px solid #C9A84C;padding:8px 12px;border-radius:8px;font-size:12px;cursor:pointer;">حفظ</button>`;

    const frame = document.createElement('iframe');
    frame.title = name;
    frame.src = blobUrl;
    frame.style.cssText = 'flex:1;width:100%;border:none;background:#fff;';

    overlay.appendChild(bar);
    overlay.appendChild(frame);
    document.body.appendChild(overlay);
    document.body.style.overflow = 'hidden';

    document.getElementById('bls-viewer-close').addEventListener('click', () => {
      if (history.state?.blsViewer) history.back();
      else this.closeBlobViewer();
    });

    document.getElementById('bls-viewer-share').addEventListener('click', async () => {
      try {
        await this._saveBlob(blob, name, { openInline: false, skipViewer: true });
      } catch (e) {
        if (window.BLS?.toast) BLS.toast(e.message || 'Could not save', 'error');
      }
    });

    history.pushState({ blsViewer: true }, '');
    this._viewerPopHandler = () => {
      if (document.getElementById('bls-blob-viewer')) this.closeBlobViewer();
    };
    window.addEventListener('popstate', this._viewerPopHandler);
  },

  async _saveBlob(blob, filename, { openInline = false, skipViewer = false } = {}) {
    const name = filename || 'download';
    const isPdf = name.toLowerCase().endsWith('.pdf') || blob.type === 'application/pdf';
    const mobile = this._isMobileOrPwa();

    // Mobile / PWA only: in-app viewer (back button returns to LMS)
    if (openInline && isPdf && !skipViewer && mobile) {
      this.openBlobViewer(blob, name);
      return;
    }

    // Mobile only: native share sheet when saving (not inline view)
    if (mobile && !skipViewer && !openInline && navigator.share && typeof File !== 'undefined') {
      try {
        const file = new File([blob], name, { type: blob.type || 'application/octet-stream' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: name });
          return;
        }
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }

    // Desktop (and mobile fallback): direct download
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = name;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 120000);
  },

  async forgotPassword(identifier) {
    const res = await fetch(`${this.API_BASE}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, schoolSlug: this.SCHOOL_SLUG }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  },

  async resetPassword(token, newPassword) {
    const res = await fetch(`${this.API_BASE}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, newPassword }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Reset failed');
    return data;
  },

  async apiFetch(path, options = {}, _retried = false) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (this._store.access) headers.Authorization = `Bearer ${this._store.access}`;

    const res = await fetch(`${this.API_BASE}${path}`, { ...options, headers, credentials: 'include' });

    if (res.status === 401 && !_retried && (this._store.refresh || true)) {
      const refreshed = await this._refresh();
      if (refreshed) return this.apiFetch(path, options, true);
    }
    return res;
  },

  async apiUpload(path, formData, _retried = false) {
    const headers = {};
    if (this._store.access) headers.Authorization = `Bearer ${this._store.access}`;

    const res = await fetch(`${this.API_BASE}${path}`, { method: 'POST', body: formData, headers, credentials: 'include' });

    if (res.status === 401 && !_retried && (this._store.refresh || true)) {
      const refreshed = await this._refresh();
      if (refreshed) return this.apiUpload(path, formData, true);
    }
    return res;
  },

  get apiOrigin() {
    return this.API_BASE.replace(/\/api\/?$/, '');
  },

  fileUrl(url) {
    if (!url) return '';
    if (/^https?:\/\//i.test(url)) return url;
    const origin = this.apiOrigin;
    if (url.startsWith('/uploads/')) {
      const name = url.slice('/uploads/'.length);
      return `${origin}/api/files/download/${encodeURIComponent(name)}`;
    }
    return `${origin}${url.startsWith('/') ? '' : '/'}${url}`;
  },

  _avatarBlobCache: new Map(),

  /** Fetch an authenticated upload as a blob: URL (safe for <img src>). */
  async avatarBlobUrl(url) {
    if (!url) return '';
    if (/^https?:\/\//i.test(url) && !url.includes('/uploads/') && !url.includes('/api/files/')) return url;
    if (this._avatarBlobCache.has(url)) return this._avatarBlobCache.get(url);
    const filePath = String(url).replace(/^\/uploads\//, '').replace(/^\/api\/files\/download\//, '');
    const res = await this.apiFetch(`/files/download/${encodeURIComponent(filePath)}`);
    if (!res.ok) throw new Error('Avatar unavailable');
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    this._avatarBlobCache.set(url, blobUrl);
    return blobUrl;
  },

  /** Persist updated user fields into the local session (e.g. after avatar upload). */
  patchSessionUser(patch) {
    const cur = this._store.user || {};
    const next = { ...cur, ...patch };
    localStorage.setItem('bls_user', JSON.stringify(next));
    if (patch.primaryColor || patch.accentColor || patch.primary_color || patch.accent_color) {
      this.applySchoolTheme(next);
    }
    return next;
  },

  /** Normalize /uploads/… or /api/files/download/… (absolute or relative) → stored filename. */
  _storedFilename(url) {
    if (!url) return '';
    let s = String(url).trim();
    try {
      if (/^https?:\/\//i.test(s)) s = new URL(s).pathname;
    } catch { /* keep s */ }
    s = s.replace(/^\/api\/files\/download\//, '').replace(/^\/uploads\//, '');
    return decodeURIComponent(s.split('/').pop() || '');
  },

  async downloadFile(url, filename) {
    if (!url) return;
    const filePath = this._storedFilename(url);
    const name = filename || filePath || 'download';
    if (!filePath) throw new Error('Invalid file path');
    const res = await this.apiFetch(`/files/download/${encodeURIComponent(filePath)}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Could not download file');
    }
    const blob = await res.blob();
    await this._saveBlob(blob, name, { openInline: false, skipViewer: true });
    if (window.BLS?.toast) BLS.toast('Download started', 'success');
  },

  async openFile(url, filename) {
    if (!url) return;
    // External non-upload URLs open in a new tab; school uploads always go through auth.
    if (/^https?:\/\//i.test(url) && !/\/uploads\//i.test(url) && !/\/api\/files\/download\//i.test(url)) {
      window.open(url, '_blank', 'noopener');
      return;
    }
    const filePath = this._storedFilename(url);
    const name = filename || filePath || 'file';
    if (!filePath) throw new Error('Invalid file path');
    const res = await this.apiFetch(`/files/download/${encodeURIComponent(filePath)}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Could not open file');
    }
    const blob = await res.blob();
    const isImage = /^image\//i.test(blob.type) || /\.(png|jpe?g|webp)$/i.test(name);
    if (isImage) {
      this.openImageViewer(blob, name);
      return;
    }
    const isPdf = name.toLowerCase().endsWith('.pdf') || blob.type === 'application/pdf';
    await this._saveBlob(blob, name, { openInline: isPdf && this._isMobileOrPwa() });
  },

  async _refresh() {
    try {
      const body = this._store.refresh ? JSON.stringify({ refreshToken: this._store.refresh }) : '{}';
      const res = await fetch(`${this.API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body,
      });
      if (!res.ok) { this._store.clear(); return false; }
      const data = await res.json();
      localStorage.setItem('bls_access', data.accessToken);
      if (data.refreshToken) localStorage.setItem('bls_refresh', data.refreshToken);
      return true;
    } catch { return false; }
  },

  async me() {
    const res = await this.apiFetch('/auth/me');
    if (!res.ok) return null;
    const data = await res.json();
    if (data.user) {
      localStorage.setItem('bls_user', JSON.stringify(data.user));
      this.applySchoolTheme(data.user);
    }
    return data.user;
  },

  /** Parse #RGB / #RRGGBB into { r, g, b } or null. */
  _parseHexColor(input) {
    if (!input || typeof input !== 'string') return null;
    let h = input.trim();
    if (!h.startsWith('#')) h = `#${h}`;
    if (/^#[0-9a-fA-F]{3}$/.test(h)) {
      h = `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}`;
    }
    if (!/^#[0-9a-fA-F]{6}$/.test(h)) return null;
    return {
      r: parseInt(h.slice(1, 3), 16),
      g: parseInt(h.slice(3, 5), 16),
      b: parseInt(h.slice(5, 7), 16),
      hex: h.toUpperCase(),
    };
  },

  /** WCAG-ish relative luminance → light text on dark surfaces, dark on light. */
  _onColor(hex) {
    const c = this._parseHexColor(hex);
    if (!c) return '#FFFFFF';
    const lin = [c.r, c.g, c.b].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    const L = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    return L > 0.45 ? '#0F1D45' : '#FFFFFF';
  },

  /**
   * Apply school brand colors from the session user onto CSS --theme-* tokens.
   * Accepts a user object or { primary, accent } / { primaryColor, accentColor }.
   */
  applySchoolTheme(source) {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const primary =
      source?.primaryColor || source?.primary_color || source?.primary || null;
    const accent =
      source?.accentColor || source?.accent_color || source?.accent || null;
    const p = this._parseHexColor(primary);
    const a = this._parseHexColor(accent);
    if (!p && !a) return;
    if (p) {
      root.style.setProperty('--theme-primary', p.hex);
      root.style.setProperty('--theme-sidebar', `color-mix(in srgb, ${p.hex} 82%, #000)`);
      root.style.setProperty('--theme-avatar', p.hex);
      root.style.setProperty('--theme-on-primary', this._onColor(p.hex));
      root.style.setProperty(
        '--focus-ring',
        `0 0 0 3px color-mix(in srgb, ${p.hex} 22%, transparent)`
      );
      root.style.setProperty(
        '--hover-tint',
        `color-mix(in srgb, ${p.hex} 4%, var(--surface))`
      );
    }
    if (a) {
      root.style.setProperty('--theme-accent', a.hex);
      root.style.setProperty('--theme-on-accent', this._onColor(a.hex));
    }
  },

  /** Remove inline theme overrides (logout → Bristol CSS defaults). */
  clearSchoolTheme() {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    [
      '--theme-primary', '--theme-sidebar', '--theme-accent', '--theme-avatar',
      '--theme-on-primary', '--theme-on-accent', '--focus-ring', '--hover-tint',
    ].forEach((k) => root.style.removeProperty(k));
  },

  async logout(redirect = '01_main_portal.html') {
    try {
      const body = this._store.refresh ? JSON.stringify({ refreshToken: this._store.refresh }) : '{}';
      await fetch(`${this.API_BASE}/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body,
      });
    } catch { /* ignore */ }
    this._store.clear();
    if (redirect) location.href = redirect;
  },

  get currentUser() { return this._store.user; },
  get isAuthenticated() { return !!this._store.access; },

  dashboardFor(role) {
    return {
      student: 'student-dashboard.html',
      parent: 'parent-dashboard.html',
      teacher: 'teacher-dashboard.html',
      admin: 'admin-dashboard.html',
    }[role] || '01_main_portal.html';
  },

  async requireRole(expectedRole, loginPage) {
    if (!this.isAuthenticated) { location.href = loginPage; return null; }
    const user = await this.me();
    if (!user || (expectedRole && user.role !== expectedRole)) {
      location.href = loginPage;
      return null;
    }
    return user;
  },
};

window.BLSAuth = BLSAuth;

// Re-apply tenant theme from persisted session as early as possible (reduces FOUC).
if (BLSAuth.currentUser) {
  try { BLSAuth.applySchoolTheme(BLSAuth.currentUser); } catch (_) { /* ignore */ }
}
