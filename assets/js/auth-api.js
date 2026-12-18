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


/** Prefer config/meta, then hostname. Stops cross-school "School not found" after file copies. */
function resolveSchoolSlug(fallback) {
  if (typeof window !== 'undefined' && window.BLS_SCHOOL_SLUG) {
    return String(window.BLS_SCHOOL_SLUG).trim();
  }
  const meta = typeof document !== 'undefined' && document.querySelector('meta[name="bls-school-slug"]');
  if (meta && meta.content) return String(meta.content).trim();
  const host = ((typeof location !== 'undefined' && location.hostname) || '').toLowerCase();
  if (host.includes('cardiff')) return 'cardiff';
  if (host.includes('stanford2') || host.includes('stanford-2')) return 'stanford2';
  if (host.includes('stanford')) return 'stanford';
  if (host.includes('bristol')) return 'bristol';
  return fallback || 'bristol';
}

const BLSAuth = {
  API_BASE: resolveApiBase(),
  SCHOOL_SLUG: 'bristol',

  schoolSlug() {
    return resolveSchoolSlug(this.SCHOOL_SLUG);
  },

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
        identifier, password, role, schoolSlug: this.schoolSlug(), rememberMe: !!rememberMe,
      }),
    });
    const raw = await res.text();
    let data = null;
    try {
      data = raw ? JSON.parse(raw) : null;
    } catch {
      throw new Error(
        res.status >= 500
          ? 'Server temporarily unavailable. Please try again in a moment.'
          : 'Login failed (unexpected server response).'
      );
    }
    if (!res.ok) throw new Error((data && data.error) || 'Login failed');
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

  _isAndroid() {
    return /Android/i.test(navigator.userAgent);
  },

  _pdfJsLoading: null,
  _pdfRenderToken: 0,

  async _ensurePdfJs() {
    if (window.pdfjsLib) return window.pdfjsLib;
    if (this._pdfJsLoading) return this._pdfJsLoading;
    this._pdfJsLoading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'assets/js/vendor/pdf.min.js';
      s.onload = () => {
        const lib = window.pdfjsLib;
        if (!lib) {
          reject(new Error('pdf.js missing'));
          return;
        }
        lib.GlobalWorkerOptions.workerSrc = 'assets/js/vendor/pdf.worker.min.js';
        resolve(lib);
      };
      s.onerror = () => reject(new Error('pdf.js failed to load'));
      document.head.appendChild(s);
    }).catch((err) => {
      this._pdfJsLoading = null;
      throw err;
    });
    return this._pdfJsLoading;
  },

  _clearPdfResize() {
    if (typeof this._pdfResizeCleanup === 'function') {
      this._pdfResizeCleanup();
      this._pdfResizeCleanup = null;
    }
  },

  _pdfDocumentOptions(data, extra = {}) {
    return {
      data,
      cMapUrl: 'assets/js/vendor/pdfjs/cmaps/',
      cMapPacked: true,
      standardFontDataUrl: 'assets/js/vendor/pdfjs/standard_fonts/',
      useSystemFonts: true,
      disableFontFace: false,
      isEvalSupported: true,
      ...extra,
    };
  },

  async _renderPdfJs(blob, name) {
    const token = ++this._pdfRenderToken;
    this._clearPdfResize();
    const stage = this._viewerStage();
    if (!stage) throw new Error('Viewer not ready');
    const ar = document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl';
    stage.setAttribute('dir', 'ltr');
    stage.style.cssText = [
      'flex:1',
      'min-height:0',
      'width:100%',
      'overflow-x:hidden',
      'overflow-y:auto',
      '-webkit-overflow-scrolling:touch',
      'overscroll-behavior:contain',
      'touch-action:pan-y',
      'background:#525659',
      'padding:0',
      'box-sizing:border-box',
      'direction:ltr',
      'unicode-bidi:isolate',
    ].join(';');
    stage.textContent = ar ? 'جاري فتح ملف PDF…' : 'Opening PDF…';
    const pdfjsLib = await this._ensurePdfJs();
    if (token !== this._pdfRenderToken || !this._viewerStage()) return;
    const data = new Uint8Array(await blob.arrayBuffer());
    let doc;
    try {
      doc = await pdfjsLib.getDocument(this._pdfDocumentOptions(data)).promise;
    } catch {
      doc = await pdfjsLib.getDocument(this._pdfDocumentOptions(data, { disableWorker: true })).promise;
    }
    if (token !== this._pdfRenderToken || !this._viewerStage()) return;
    stage.textContent = '';
    const wrap = document.createElement('div');
    wrap.setAttribute('dir', 'ltr');
    wrap.style.cssText = 'display:flex;flex-direction:column;align-items:stretch;gap:8px;width:100%;box-sizing:border-box;padding:8px;direction:ltr;unicode-bidi:isolate;';
    stage.appendChild(wrap);

    const fitWidth = () => Math.max(260, Math.floor(stage.clientWidth || window.innerWidth));

    const renderAll = async () => {
      if (token !== this._pdfRenderToken || !this._viewerStage()) return;
      wrap.innerHTML = '';
      const cssW = Math.max(260, fitWidth() - 16);
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      for (let i = 1; i <= doc.numPages; i += 1) {
        if (token !== this._pdfRenderToken || !document.getElementById('bls-blob-viewer')) return;
        const page = await doc.getPage(i);
        const base = page.getViewport({ scale: 1 });
        const scale = (cssW * dpr) / base.width;
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.setAttribute('dir', 'ltr');
        const ctx = canvas.getContext('2d', { alpha: false });
        try { ctx.direction = 'ltr'; } catch { /* older browsers */ }
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const cssH = Math.max(1, Math.round(cssW * (base.height / base.width)));
        canvas.style.cssText = `width:${cssW}px;height:${cssH}px;max-width:100%;display:block;margin:0 auto;background:#fff;box-shadow:0 2px 8px rgba(0,0,0,.28);direction:ltr;`;
        wrap.appendChild(canvas);
        await page.render({ canvasContext: ctx, viewport, intent: 'display', background: '#FFFFFF' }).promise;
        try { page.cleanup(); } catch { /* ignore */ }
      }
    };

    await renderAll();

    let resizeTimer = null;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        renderAll().catch(() => {});
      }, 200);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    this._pdfResizeCleanup = () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      clearTimeout(resizeTimer);
    };

    const save = document.getElementById('bls-viewer-share');
    if (save) {
      save.onclick = async () => {
        try { await this._saveBlob(blob, name, { openInline: false, skipViewer: true }); }
        catch (e) { if (window.BLS?.toast) BLS.toast(e.message || 'Could not save', 'error'); }
      };
    }
  },

  closeBlobViewer() {
    this._clearPdfResize();
    const el = document.getElementById('bls-blob-viewer');
    if (el) {
      el.querySelectorAll('audio, video').forEach((media) => {
        try {
          media.pause();
          media.removeAttribute('src');
          media.load();
        } catch { /* ignore */ }
      });
      el.remove();
    }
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

  _previewKind(name) {
    const n = String(name || '').split('?')[0].toLowerCase();
    if (/\.pdf$/.test(n)) return 'pdf';
    if (/\.(png|jpe?g|webp|gif|bmp)$/.test(n)) return 'image';
    if (/\.(mp4|webm|mov|m4v|3gp)$/.test(n)) return 'video';
    if (/\.(mp3|wav|m4a|aac|ogg|opus|flac|weba)$/.test(n)) return 'audio';
    return null;
  },

  /** MIME for File()/share when the blob type is empty (common on downloads). */
  _mimeForName(name) {
    const n = String(name || '').split('?')[0].toLowerCase();
    if (/\.pdf$/.test(n)) return 'application/pdf';
    if (/\.png$/.test(n)) return 'image/png';
    if (/\.jpe?g$/.test(n)) return 'image/jpeg';
    if (/\.webp$/.test(n)) return 'image/webp';
    if (/\.gif$/.test(n)) return 'image/gif';
    if (/\.(mp4|m4v|mov|3gp)$/.test(n)) return 'video/mp4';
    if (/\.webm$/.test(n)) return 'video/webm';
    if (/\.mp3$/.test(n)) return 'audio/mpeg';
    if (/\.wav$/.test(n)) return 'audio/wav';
    if (/\.m4a$/.test(n)) return 'audio/mp4';
    return 'application/octet-stream';
  },

  /** ~40 MiB — Web Share with files buffers the whole blob; keep phones alive. */
  _maxShareBytes: 40 * 1024 * 1024,

  _shareHint(name) {
    const ar = document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl';
    const kind = this._previewKind(name);
    if (kind === 'image') {
      return ar
        ? 'من شيت المشاركة اختري حفظ الصورة'
        : 'In the share sheet, choose Save Image';
    }
    if (kind === 'video') {
      return ar
        ? 'من شيت المشاركة اختري حفظ الفيديو'
        : 'In the share sheet, choose Save Video';
    }
    return ar
      ? 'من شيت المشاركة احفظي الملف'
      : 'Use the share sheet to save the file';
  },

  _viewerEscape(s) {
    return String(s).replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  },

  _openError(res, err) {
    const ar = document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl';
    if (res && res.status === 403) {
      return ar ? 'لا يمكن فتح الملف — مش لفصلك' : 'You do not have access to this file';
    }
    if (res && res.status === 404) {
      return ar ? 'الملف مش موجود على السيرفر' : 'File not found on server';
    }
    if (res && res.status === 400) {
      return (err && err.error) || (ar ? 'اسم الملف غير صالح' : 'Invalid file');
    }
    return (err && err.error) || (ar ? 'تعذر فتح الملف' : 'Could not open file');
  },

  async _downloadBlob(url) {
    const filePath = this._storedFilename(url);
    if (!filePath) throw new Error('Invalid file path');
    const res = await this.apiFetch(`/files/download/${encodeURIComponent(filePath)}?inline=1`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(this._openError(res, err));
    }
    return res.blob();
  },

  _viewerStage() {
    const overlay = document.getElementById('bls-blob-viewer');
    return overlay ? overlay.querySelector('#bls-viewer-stage') : null;
  },

  _wireViewerSave(getHref, name) {
    const save = document.getElementById('bls-viewer-share');
    if (!save) return;
    save.onclick = async () => {
      try {
        const href = typeof getHref === 'function' ? getHref() : getHref;
        if (!href) return;
        // iOS / PWA: <a download> on tokenized URLs is ignored — fetch + share/save.
        if (this._isMobileOrPwa()) {
          const filePath = this._storedFilename(href) || this._storedFilename(name);
          if (filePath) {
            await this.downloadFile(`/uploads/${filePath}`, name || filePath);
            return;
          }
        }
        const a = document.createElement('a');
        a.href = href;
        a.download = name || 'file';
        a.rel = 'noopener';
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        a.remove();
      } catch (e) {
        if (window.BLS?.toast) BLS.toast(e.message || 'Could not save', 'error');
      }
    };
  },

  _mountViewerShell(name) {
    this.closeBlobViewer();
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
      <span style="font-size:12px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;opacity:0.9;">${this._viewerEscape(name)}</span>
      <button type="button" id="bls-viewer-share" style="background:transparent;color:#C9A84C;border:1px solid #C9A84C;padding:8px 12px;border-radius:8px;font-size:12px;cursor:pointer;">حفظ</button>`;
    overlay.appendChild(bar);
    const stage = document.createElement('div');
    stage.id = 'bls-viewer-stage';
    stage.style.cssText = 'flex:1;display:flex;align-items:center;justify-content:center;background:#111;color:#C9A84C;font-weight:700;';
    stage.textContent = 'جاري الفتح…';
    overlay.appendChild(stage);
    document.body.appendChild(overlay);
    document.body.style.overflow = 'hidden';
    document.getElementById('bls-viewer-close').addEventListener('click', () => {
      if (history.state?.blsViewer) history.back();
      else this.closeBlobViewer();
    });
    history.pushState({ blsViewer: true }, '');
    this._viewerPopHandler = () => {
      if (document.getElementById('bls-blob-viewer')) this.closeBlobViewer();
    };
    window.addEventListener('popstate', this._viewerPopHandler);
    return overlay;
  },

  async issueFileStreamUrl(url, { inline = true } = {}) {
    const filePath = this._storedFilename(url);
    if (!filePath) throw new Error('Invalid file path');
    const res = await this.apiFetch(`/files/download-token/${encodeURIComponent(filePath)}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const ar = document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl';
      if (res.status === 403) {
        throw new Error(ar ? 'لا يمكن فتح الملف — مش لفصلك' : 'You do not have access to this file');
      }
      throw new Error(err.error || (ar ? 'تعذر فتح الملف' : 'Could not open file'));
    }
    const data = await res.json();
    const token = data.token;
    const name = data.filename || filePath;
    return `${this.API_BASE}/files/download/${encodeURIComponent(name)}?dt=${encodeURIComponent(token)}&inline=${inline ? '1' : '0'}`;
  },

  openStreamViewer(src, name, { kind = 'iframe' } = {}) {
    const overlay = document.getElementById('bls-blob-viewer') || this._mountViewerShell(name);
    const stage = overlay.querySelector('#bls-viewer-stage');
    if (!stage) return;
    stage.textContent = '';
    stage.setAttribute('dir', kind === 'iframe' ? 'ltr' : (stage.getAttribute('dir') || ''));
    stage.style.cssText = `flex:1;min-height:0;display:flex;align-items:stretch;justify-content:center;background:#111;padding:0;${kind === 'iframe' ? 'direction:ltr;unicode-bidi:isolate;' : ''}`;
    let media;
    if (kind === 'video') {
      media = document.createElement('video');
      media.controls = true;
      media.autoplay = true;
      media.playsInline = true;
      media.setAttribute('playsinline', '');
      media.style.cssText = 'flex:1;width:100%;height:100%;background:#000;';
    } else if (kind === 'image') {
      stage.style.alignItems = 'center';
      stage.style.background = '#000';
      stage.style.overflow = 'auto';
      media = document.createElement('img');
      media.alt = name;
      media.style.cssText = 'max-width:100%;max-height:calc(100vh - 72px);object-fit:contain;';
    } else if (kind === 'audio') {
      this._fillAudioStage(src, name);
      return;
    } else {
      media = document.createElement('iframe');
      media.title = name;
      media.setAttribute('dir', 'ltr');
      media.style.cssText = 'flex:1;width:100%;height:100%;border:none;background:#fff;direction:ltr;';
    }
    media.src = src;
    stage.appendChild(media);
    this._wireViewerSave(() => String(src).replace(/inline=1/, 'inline=0'), name);
  },

  _fillAudioStage(src, name) {
    const overlay = document.getElementById('bls-blob-viewer') || this._mountViewerShell(name);
    const stage = overlay.querySelector('#bls-viewer-stage');
    if (!stage) return;
    const ar = document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl';
    stage.style.cssText = 'flex:1;min-height:0;display:flex;align-items:center;justify-content:center;background:linear-gradient(180deg,#0A1630 0%,#111827 100%);padding:28px 18px;';
    stage.innerHTML = `
      <div style="width:min(520px,100%);display:flex;flex-direction:column;align-items:center;gap:18px;text-align:center;">
        <div style="width:96px;height:96px;border-radius:50%;background:#C9A84C;color:#0F1D45;display:flex;align-items:center;justify-content:center;box-shadow:0 10px 30px rgba(0,0,0,.35);">
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M9 18V6l12-2v12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="6" cy="18" r="3" fill="currentColor"/>
            <circle cx="18" cy="16" r="3" fill="currentColor"/>
          </svg>
        </div>
        <div style="color:#fff;font-weight:800;font-size:16px;line-height:1.4;word-break:break-word;">${this._viewerEscape(name)}</div>
        <p style="margin:0;color:#C9A84C;font-size:13px;font-weight:700;">${ar ? 'مشغّل الصوت' : 'Audio player'}</p>
        <audio controls autoplay playsinline style="width:100%;height:48px;"></audio>
      </div>`;
    const audio = stage.querySelector('audio');
    audio.src = src;
    audio.setAttribute('title', name);
    audio.play().catch(() => {});
    this._wireViewerSave(() => String(src).replace(/inline=1/, 'inline=0'), name);
  },

  /** In-app image viewer — pinch/zoom friendly, stays inside LMS. */
  openImageViewer(blob, filename) {
    const name = filename || 'image';
    const hadShell = !!document.getElementById('bls-blob-viewer');
    if (!hadShell) this._mountViewerShell(name);
    if (this._viewerUrl) URL.revokeObjectURL(this._viewerUrl);
    const blobUrl = URL.createObjectURL(blob);
    this._viewerUrl = blobUrl;
    const stage = this._viewerStage();
    if (stage) {
      stage.style.cssText = 'flex:1;min-height:0;overflow:auto;display:flex;align-items:center;justify-content:center;background:#000;padding:12px;';
      stage.innerHTML = '';
      const img = document.createElement('img');
      img.alt = name;
      img.src = blobUrl;
      img.style.cssText = 'max-width:100%;max-height:calc(100vh - 72px);object-fit:contain;';
      stage.appendChild(img);
    }
    const save = document.getElementById('bls-viewer-share');
    if (save) {
      save.onclick = async () => {
        try { await this._saveBlob(blob, name, { openInline: false, skipViewer: true }); }
        catch (e) { if (window.BLS?.toast) BLS.toast(e.message || 'Could not save', 'error'); }
      };
    }
  },

  /** In-app PDF/file viewer — closing returns to the current LMS page. */
  openBlobViewer(blob, filename) {
    const name = filename || 'document';
    if (this._isMobileOrPwa()) {
      this._mountViewerShell(name);
      this._renderPdfJs(blob, name).catch((e) => {
        if (window.BLS?.toast) BLS.toast(e.message || 'Could not open PDF', 'error');
      });
      return;
    }
    this.closeBlobViewer();
    const blobUrl = URL.createObjectURL(blob);
    this._viewerUrl = blobUrl;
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
    const mime = blob.type && blob.type !== 'application/octet-stream'
      ? blob.type
      : this._mimeForName(name);

    // Mobile / PWA only: in-app viewer (back button returns to LMS)
    if (openInline && isPdf && !skipViewer && mobile) {
      this.openBlobViewer(blob, name);
      return;
    }

    // Mobile / PWA save: Web Share with files (iOS ignores <a download>).
    // skipViewer only skips the PDF overlay — it must NOT disable share.
    if (mobile && !openInline && typeof navigator.share === 'function' && typeof File !== 'undefined') {
      if (blob.size > this._maxShareBytes) {
        const ar = document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl';
        throw new Error(ar
          ? 'الملف كبير — افتحيه من المشغّل واضغطي مشاركة ثم حفظ'
          : 'File is large — open it in the player, then Share → Save');
      }
      try {
        const file = new File([blob], name, { type: mime });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: name });
          if (window.BLS?.toast) BLS.toast(this._shareHint(name), 'info');
          return;
        }
      } catch (e) {
        if (e.name === 'AbortError') return;
        // Fall through to anchor download on Android / older WebViews.
      }
    }

    // Desktop (and mobile fallback when share unavailable)
    const typed = mime && blob.type !== mime ? new Blob([blob], { type: mime }) : blob;
    const blobUrl = URL.createObjectURL(typed);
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
      body: JSON.stringify({ identifier, schoolSlug: this.schoolSlug() }),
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

  MAX_UPLOAD_BYTES: 200 * 1024 * 1024,

  uploadFilename(file) {
    const raw = String((file && file.name) || 'upload').split(/[/\\]/).pop() || 'upload';
    if (/\.[a-z0-9]{2,5}$/i.test(raw)) return raw;
    const type = String((file && file.type) || '').toLowerCase();
    if (type.includes('pdf')) return `${raw}.pdf`;
    if (type === 'video/webm' || type === 'audio/webm') return `${raw}.webm`;
    if (type === 'video/3gpp' || type === 'video/3gpp2' || type === 'video/3gp') return `${raw}.3gp`;
    if (type.startsWith('video/') || type === 'application/mp4') return `${raw}.mp4`;
    if (type.startsWith('image/jpeg')) return `${raw}.jpg`;
    if (type === 'image/pjpeg') return `${raw}.jpg`;
    if (type.startsWith('image/png')) return `${raw}.png`;
    if (type.startsWith('image/avif')) return `${raw}.avif`;
    if (type.startsWith('image/webp')) return `${raw}.webp`;
    if (type.startsWith('image/gif')) return `${raw}.gif`;
    if (type === 'image/bmp' || type === 'image/x-ms-bmp') return `${raw}.bmp`;
    if (type.startsWith('audio/')) return `${raw}.m4a`;
    return raw;
  },

  friendlyUploadError(err) {
    const msg = String((err && err.message) || err || '');
    const name = String((err && err.name) || '');
    const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
    const ios = /iPad|iPhone|iPod/i.test(ua);
    const android = /Android/i.test(ua);
    if (/413|too large|entity too large|file too large|LIMIT_FILE_SIZE/i.test(msg)) {
      return 'الملف أكبر من الحد (200 ميجا). صغّر الفيديو أو ارفعه على YouTube من نفس الصفحة.';
    }
    if (/HEVC|H\.265|H\.?265|Most Compatible/i.test(msg)) {
      return msg.includes('HEVC') || msg.includes('H.265') || msg.includes('H.264')
        ? msg
        : 'الفيديو بصيغة HEVC/H.265، وقد لا يعمل على بعض المتصفحات. من فضلك أعد تصديره بصيغة H.264 (MP4 — Most Compatible) ثم ارفعه مرة أخرى.';
    }
    if (/could not be read|permission problems|NotReadableError|NotAllowedError|NotFoundError|the requested file/i.test(msg)
      || /NotReadableError|NotAllowedError|NotFoundError/i.test(name)) {
      return 'الموبايل قفل الملف بعد الاختيار. اختَر الملف تاني من Files، وبعدين اضغط Publish مباشرة من غير ما تسيب الصفحة.';
    }
    if (/cancelled|abort/i.test(msg) && /توقف|stall|iCloud|Photos/i.test(msg)) {
      return msg;
    }
    if (/request aborted|اتقطع|aborted|upload cancelled/i.test(msg)) {
      if (ios) {
        return 'الرفع اتقطع على الآيفون. خلّي الشاشة مفتوحة ومتخرجش من الصفحة، استخدم واي فاي، ولو الفيديو كبير صغّره أو ارفعه على YouTube من نفس الصفحة.';
      }
      return 'الرفع اتقطع. خلّي الشاشة مفتوحة ومتحولش لتطبيق تاني. جرب واي فاي، أو صغّر الفيديو / YouTube.';
    }
    if (/failed to fetch|networkerror|load failed|network request failed|the network connection was lost|upload cancelled/i.test(msg)) {
      if (ios) {
        return 'فشل الرفع على الآيفون. نزّل الملف على Files (مش iCloud فقط)، شغّل واي فاي، وخلّي الشاشة مفتوحة لحد ما يخلص.';
      }
      if (android) {
        return 'فشل الرفع على الأندرويد. اختَر الملف من Files/Downloads، شغّل واي فاي، وخلّي الشاشة مفتوحة.';
      }
      return 'فشل الرفع. خلّي الشاشة مفتوحة أثناء الرفع وجرب واي فاي. لو الملف من السحابة نزّله على الموبايل الأول.';
    }
    if (/timed out|timeout/i.test(msg)) {
      return 'الرفع استغرق وقت أطول من اللازم. جرب ملف أصغر أو نت أقوى، ومتقفلش الشاشة.';
    }
    return msg || 'Upload failed';
  },

  /**
   * Make a stable local File copy. Mobile Safari/Chrome often revoke the original
   * File handle after confirm()/backgrounding — cloning before upload fixes PDFs.
   */
  async ensureReadableFile(file, { onStatus } = {}) {
    if (!file) throw new Error('No file selected');
    if (file._blsLocalCopy) return file;

    const say = (t) => { if (typeof onStatus === 'function') onStatus(t); };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const name = this.uploadFilename(file);
    const type = file.type || 'application/octet-stream';
    const maxCloneBytes = 48 * 1024 * 1024; // PDFs/docs/images/audio — safe to hold in memory

    const markLocal = (out) => {
      try { Object.defineProperty(out, '_blsLocalCopy', { value: true }); }
      catch (_) { out._blsLocalCopy = true; }
      return out;
    };
    const cloneBuffer = (buf) => markLocal(new File([buf], name, { type, lastModified: Date.now() }));

    say('Preparing file… جاري تجهيز الملف…');
    let lastErr = null;

    // Prefer a full in-memory copy so later confirm()/focus loss cannot revoke it.
    if ((Number(file.size) || 0) > 0 && file.size <= maxCloneBytes) {
      for (let attempt = 0; attempt < 6; attempt += 1) {
        try {
          const buf = await file.arrayBuffer();
          if (!buf || !buf.byteLength) throw new Error('Empty file');
          return cloneBuffer(buf);
        } catch (err) {
          lastErr = err;
          say(`Waiting for file… انتظر (${attempt + 1}/6)`);
          await wait(300 + attempt * 250);
        }
      }
      throw new Error(
        this.friendlyUploadError(lastErr || new Error('The requested file could not be read'))
      );
    }

    // Large videos: only verify the handle is readable (do not clone whole file).
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const size = Number(file.size) || 0;
      if (size > 0) {
        try {
          const chunk = Math.min(size, 256 * 1024);
          await file.slice(0, chunk).arrayBuffer();
          return file;
        } catch (err) {
          lastErr = err;
          say(`Waiting for file… انتظر (${attempt + 1}/8)`);
        }
      } else {
        say(`Downloading from cloud… جاري التحميل من السحابة (${attempt + 1}/8)`);
      }
      await wait(350 + attempt * 250);
    }
    throw new Error(
      this.friendlyUploadError(lastErr || new Error('The requested file could not be read'))
    );
  },

  async ensureReadableFiles(list, { onStatus } = {}) {
    const out = [];
    for (const f of (list || [])) {
      out.push(await this.ensureReadableFile(f, { onStatus }));
    }
    return out;
  },

  cloneFormData(formData) {
    const next = new FormData();
    if (!formData || typeof formData.entries !== 'function') return next;
    for (const [key, value] of formData.entries()) {
      if (value && typeof value === 'object' && typeof value.size === 'number') {
        next.append(key, value, this.uploadFilename(value));
      } else {
        next.append(key, value);
      }
    }
    return next;
  },

  async withWakeLock(fn) {
    let lock = null;
    try {
      if (typeof navigator !== 'undefined' && navigator.wakeLock && navigator.wakeLock.request) {
        lock = await navigator.wakeLock.request('screen');
      }
    } catch (_) { /* unsupported or denied */ }
    try {
      return await fn();
    } finally {
      try { if (lock) await lock.release(); } catch (_) {}
    }
  },

  xhrUpload(url, formData, headers = {}, onProgress, method = 'POST') {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(String(method || 'POST').toUpperCase(), url);
      xhr.withCredentials = true;
      // Large phone videos on weak networks often need >10 minutes end-to-end.
      xhr.timeout = 20 * 60 * 1000;
      Object.entries(headers || {}).forEach(([k, v]) => {
        if (v != null && v !== '') xhr.setRequestHeader(k, v);
      });
      let loadedBytes = 0;
      let peakPercent = 0;
      let settled = false;
      let stallTimer = null;
      let processing = false;
      // 45s was killing real video uploads on mobile (progress gaps are normal).
      const START_MS = 2 * 60 * 1000;      // allow cold start / Photos iCloud hydrate
      const STALL_MS = 4 * 60 * 1000;      // no new bytes for 4 minutes → real stall
      const clearStall = () => {
        if (stallTimer) { clearTimeout(stallTimer); stallTimer = null; }
      };
      const fail = (err) => {
        if (settled) return;
        settled = true;
        clearStall();
        reject(err);
      };
      const armStall = (ms) => {
        clearStall();
        // Once bytes are fully sent, only xhr.timeout guards the server save.
        if (processing) return;
        stallTimer = setTimeout(() => {
          const err = new Error(
            'الرفع توقف في النص. تأكد إن الملف محفوظ على الموبايل (مش iCloud/Photos فقط) وجرب واي فاي ومتقفلش الشاشة.'
          );
          err.gotProgress = loadedBytes > 0;
          try { xhr.abort(); } catch (_) {}
          fail(err);
        }, ms);
      };
      const emitProgress = (payload) => {
        if (typeof onProgress === 'function') onProgress(payload);
      };
      xhr.upload.onprogress = (e) => {
        const loaded = e.loaded || 0;
        // Only reset stall when bytes actually moved (some browsers re-fire same loaded).
        if (loaded > loadedBytes) {
          loadedBytes = loaded;
          armStall(STALL_MS);
        }
        if (!e.lengthComputable || !(e.total > 0)) {
          // Android/iOS sometimes omit a stable total — keep bar moving forward gently.
          if (loaded > 0) {
            const soft = Math.max(peakPercent, Math.min(90, 5 + Math.floor(loaded / (2 * 1024 * 1024))));
            if (soft > peakPercent) peakPercent = soft;
            emitProgress({
              loaded,
              total: 0,
              percent: peakPercent || 5,
              phase: 'uploading',
              indeterminate: true,
            });
          }
          return;
        }
        // Mobile browsers often revise e.total upward mid-upload; never let % go backwards.
        const raw = Math.max(0, Math.min(100, Math.round((e.loaded / e.total) * 100)));
        const percent = Math.max(peakPercent, raw);
        peakPercent = percent;
        emitProgress({
          loaded: e.loaded,
          total: e.total,
          percent,
          phase: percent >= 100 ? 'processing' : 'uploading',
        });
      };
      // Body fully sent — server may still be saving / notifying.
      xhr.upload.onload = () => {
        processing = true;
        clearStall();
        emitProgress({
          loaded: loadedBytes,
          total: loadedBytes,
          percent: 100,
          phase: 'processing',
        });
      };
      xhr.onload = () => {
        if (settled) return;
        settled = true;
        clearStall();
        const body = xhr.responseText || '';
        resolve({
          ok: xhr.status >= 200 && xhr.status < 300,
          status: xhr.status,
          json: async () => {
            try { return JSON.parse(body || 'null'); } catch { return null; }
          },
          text: async () => body,
        });
      };
      xhr.onerror = () => {
        const err = new Error('Failed to fetch');
        err.gotProgress = loadedBytes > 0;
        fail(err);
      };
      xhr.ontimeout = () => fail(new Error('Upload timed out'));
      xhr.onabort = () => {
        // Stall path already rejected with a clearer message.
        if (settled) return;
        const err = new Error('Upload cancelled');
        err.gotProgress = loadedBytes > 0;
        fail(err);
      };
      armStall(START_MS);
      xhr.send(formData);
    });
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

  // ---- Client-side photo compression (2026-11-18) ----
  // Phone photos arrive at 2–5 MB each and were filling the uploads disk. Re-encode
  // large JPEG/WebP photos to max 2048px @ q0.82 before upload. PNG (screenshots,
  // transparency), GIF, HEIC, video and documents are never touched. Any failure
  // falls back to the original file, so compression can never block an upload.
  IMAGE_MAX_EDGE: 2048,
  IMAGE_QUALITY: 0.82,
  IMAGE_MIN_BYTES: 350 * 1024,

  async _decodeImage(file) {
    if (typeof createImageBitmap === 'function') {
      try {
        return await createImageBitmap(file, { imageOrientation: 'from-image' });
      } catch (_) { /* fall back to <img> */ }
    }
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      await (img.decode ? img.decode() : new Promise((ok, bad) => { img.onload = ok; img.onerror = bad; }));
      return img;
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 0);
    }
  },

  async compressImageFile(file) {
    try {
      if (!file || typeof file.size !== 'number' || file.size < this.IMAGE_MIN_BYTES) return file;
      const type = String(file.type || '').toLowerCase();
      const name = String(file.name || '');
      const isJpeg = /^image\/(jpe?g|pjpeg)$/.test(type) || (!type && /\.(jpe?g|jfif)$/i.test(name));
      const isWebp = type === 'image/webp' || (!type && /\.webp$/i.test(name));
      if (!isJpeg && !isWebp) return file;
      if (typeof document === 'undefined') return file;

      const src = await this._decodeImage(file);
      const w = src.width || src.naturalWidth;
      const h = src.height || src.naturalHeight;
      if (!w || !h) return file;
      const scale = Math.min(1, this.IMAGE_MAX_EDGE / Math.max(w, h));
      const tw = Math.max(1, Math.round(w * scale));
      const th = Math.max(1, Math.round(h * scale));
      const canvas = document.createElement('canvas');
      canvas.width = tw;
      canvas.height = th;
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;
      ctx.fillStyle = '#fff'; // JPEG has no alpha; WebP with transparency becomes white-backed
      ctx.fillRect(0, 0, tw, th);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(src, 0, 0, tw, th);
      if (typeof src.close === 'function') src.close();
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', this.IMAGE_QUALITY));
      canvas.width = 0; canvas.height = 0; // release iOS canvas memory early
      // Keep the original unless we actually saved at least 15%.
      if (!blob || blob.size >= file.size * 0.85) return file;
      const base = (name.replace(/\.[^.]+$/, '') || 'photo');
      return new File([blob], `${base}.jpg`, { type: 'image/jpeg', lastModified: file.lastModified || Date.now() });
    } catch (_) {
      return file;
    }
  },

  async compressFormDataImages(formData) {
    if (!formData || typeof formData.entries !== 'function') return formData;
    const entries = [...formData.entries()];
    if (!entries.some(([, v]) => v && typeof v === 'object' && typeof v.size === 'number'
      && v.size >= this.IMAGE_MIN_BYTES && /^image\/(jpe?g|pjpeg|webp)$/i.test(String(v.type || '')))) {
      return formData;
    }
    const next = new FormData();
    for (const [key, value] of entries) {
      if (value && typeof value === 'object' && typeof value.size === 'number') {
        // eslint-disable-next-line no-await-in-loop
        const out = await this.compressImageFile(value);
        next.append(key, out, this.uploadFilename(out));
      } else {
        next.append(key, value);
      }
    }
    return next;
  },

  async apiUpload(path, formData, opts = {}) {
    const retried = opts === true || !!(opts && opts.retried);
    if (!retried) formData = await this.compressFormDataImages(formData);
    const onProgress = opts && typeof opts === 'object' ? opts.onProgress : undefined;
    const method = (opts && typeof opts === 'object' && opts.method) || 'POST';
    const headers = {};
    if (this._store.access) headers.Authorization = `Bearer ${this._store.access}`;
    const sendOnce = async () => {
      try {
        const res = await this.xhrUpload(
          `${this.API_BASE}${path}`,
          this.cloneFormData(formData),
          headers,
          onProgress,
          method
        );
        if (res.status === 401 && !retried) {
          const refreshed = await this._refresh();
          if (refreshed) return this.apiUpload(path, formData, { retried: true, onProgress, method });
        }
        return res;
      } catch (err) {
        if (!retried && !err.gotProgress && /failed to fetch|networkerror/i.test(String(err && err.message))) {
          await new Promise((r) => setTimeout(r, 600));
          return this.apiUpload(path, formData, { retried: true, onProgress, method });
        }
        const wrapped = new Error(this.friendlyUploadError(err));
        wrapped.status = 0;
        wrapped.gotProgress = !!(err && err.gotProgress);
        throw wrapped;
      }
    };
    const res = await this.withWakeLock(sendOnce);
    if (res && !res.ok) {
      let data = null;
      try { data = await res.json(); } catch (_) {}
      const serverMsg = (data && (data.error || data.message)) || '';
      if (res.status === 413 || /too large|LIMIT_FILE_SIZE/i.test(serverMsg)) {
        throw new Error(this.friendlyUploadError(new Error('413 File too large')));
      }
      if (serverMsg) throw new Error(serverMsg);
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
  // In-flight fetches, so many <img> with the same URL share one request.
  _avatarInflight: new Map(),
  // URLs the server reported missing (404/410) → time of failure. A missing
  // avatar shown on every notification used to be re-requested on every render.
  _avatarMissing: new Map(),
  _AVATAR_MISSING_TTL_MS: 10 * 60 * 1000,

  /** Fetch an authenticated upload as a blob: URL (safe for <img src>). */
  async avatarBlobUrl(url) {
    if (!url) return '';
    if (/^https?:\/\//i.test(url) && !url.includes('/uploads/') && !url.includes('/api/files/')) return url;
    if (this._avatarBlobCache.has(url)) return this._avatarBlobCache.get(url);
    const missingAt = this._avatarMissing.get(url);
    if (missingAt && Date.now() - missingAt < this._AVATAR_MISSING_TTL_MS) throw new Error('Avatar unavailable');
    if (this._avatarInflight.has(url)) return this._avatarInflight.get(url);
    const load = (async () => {
      const filePath = String(url).replace(/^\/uploads\//, '').replace(/^\/api\/files\/download\//, '');
      const res = await this.apiFetch(`/files/download/${encodeURIComponent(filePath)}`);
      if (!res.ok) {
        if (res.status === 404 || res.status === 410) this._avatarMissing.set(url, Date.now());
        throw new Error('Avatar unavailable');
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      this._avatarBlobCache.set(url, blobUrl);
      this._avatarMissing.delete(url);
      return blobUrl;
    })();
    this._avatarInflight.set(url, load);
    try {
      return await load;
    } finally {
      this._avatarInflight.delete(url);
    }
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
    const mobile = this._isMobileOrPwa();

    // iOS / PWA: <a download> + Content-Disposition is unreliable — fetch then share/save.
    if (mobile) {
      const res = await this.apiFetch(`/files/download/${encodeURIComponent(filePath)}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Could not download file');
      }
      const len = Number(res.headers.get('content-length') || 0);
      if (len > this._maxShareBytes) {
        // Avoid buffering huge videos; open authenticated stream so user can Share/Save from player.
        const src = await this.issueFileStreamUrl(url, { inline: true });
        window.open(src, '_blank', 'noopener');
        if (window.BLS?.toast) BLS.toast(this._shareHint(name), 'info');
        return;
      }
      const blob = await res.blob();
      await this._saveBlob(blob, name, { openInline: false, skipViewer: true });
      return;
    }

    // Desktop: tokenized stream download (no full-file RAM).
    try {
      const src = await this.issueFileStreamUrl(url, { inline: false });
      const a = document.createElement('a');
      a.href = src;
      a.download = name;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (window.BLS?.toast) BLS.toast('Download started', 'success');
      return;
    } catch (_) { /* fall through to blob */ }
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
    if (/^https?:\/\//i.test(url) && !/\/uploads\//i.test(url) && !/\/api\/files\/download\//i.test(url)) {
      window.open(url, '_blank', 'noopener');
      return;
    }
    const filePath = this._storedFilename(url);
    if (!filePath) throw new Error('Invalid file path');
    let name = filename || filePath || 'file';
    const ext = filePath.includes('.') ? filePath.slice(filePath.lastIndexOf('.')) : '';
    if (ext && !name.toLowerCase().endsWith(ext.toLowerCase())) name += ext;
    const kind = this._previewKind(name) || this._previewKind(filePath);

    if (kind === 'image') {
      this._mountViewerShell(name);
      try {
        const blob = await this._downloadBlob(url);
        this.openImageViewer(blob, name);
      } catch (err) {
        this.closeBlobViewer();
        throw err;
      }
      return;
    }

    if (kind === 'audio') {
      this._mountViewerShell(name);
      try {
        const src = await this.issueFileStreamUrl(url, { inline: true });
        this._fillAudioStage(src, name);
      } catch (streamErr) {
        try {
          const blob = await this._downloadBlob(url);
          if (this._viewerUrl) URL.revokeObjectURL(this._viewerUrl);
          const blobUrl = URL.createObjectURL(blob);
          this._viewerUrl = blobUrl;
          this._fillAudioStage(blobUrl, name);
          this._wireViewerSave(null, name);
          const save = document.getElementById('bls-viewer-share');
          if (save) {
            save.onclick = async () => {
              try { await this._saveBlob(blob, name, { openInline: false, skipViewer: true }); }
              catch (e) { if (window.BLS?.toast) BLS.toast(e.message || 'Could not save', 'error'); }
            };
          }
        } catch {
          this.closeBlobViewer();
          throw streamErr;
        }
      }
      return;
    }

    if (kind === 'pdf') {
      this._mountViewerShell(name);
      try {
        if (this._isMobileOrPwa()) {
          const blob = await this._downloadBlob(url);
          await this._renderPdfJs(blob, name);
        } else {
          const src = await this.issueFileStreamUrl(url, { inline: true });
          this.openStreamViewer(src, name, { kind: 'iframe' });
        }
      } catch (err) {
        this.closeBlobViewer();
        throw err;
      }
      return;
    }

    if (kind === 'video') {
      this._mountViewerShell(name);
      try {
        const src = await this.issueFileStreamUrl(url, { inline: true });
        this.openStreamViewer(src, name, { kind: 'video' });
      } catch (err) {
        this.closeBlobViewer();
        throw err;
      }
      return;
    }

    const src = await this.issueFileStreamUrl(url, { inline: false });
    const a = document.createElement('a');
    a.href = src;
    a.download = name;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
  },

  _refreshPromise: null,

  async _refresh() {
    if (this._refreshPromise) return this._refreshPromise;
    this._refreshPromise = this._refreshOnce().finally(() => {
      this._refreshPromise = null;
    });
    return this._refreshPromise;
  },

  async _refreshOnce() {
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
      // Sync bls_user with the refreshed token's identity (role may have changed in DB).
      try {
        const meRes = await fetch(`${this.API_BASE}/auth/me`, {
          headers: { Authorization: `Bearer ${data.accessToken}`, Accept: 'application/json' },
          credentials: 'include',
        });
        if (meRes.ok) {
          const meData = await meRes.json();
          if (meData.user) {
            localStorage.setItem('bls_user', JSON.stringify(meData.user));
            this.applySchoolTheme(meData.user);
          }
        }
      } catch (_) { /* ignore me sync failure; next page load will retry */ }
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

  async logout(redirect = '/') {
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
      hod: 'hod-dashboard.html',
    }[role] || '/';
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
