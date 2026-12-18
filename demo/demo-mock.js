/* LMS DEMO MODE — no backend.
 * Every /api call is answered from demo/api-data.js (responses recorded from a seeded demo
 * school with fictional people). Writes are accepted but not saved. Loaded first on every page. */
(function (w) {
  'use strict';
  var DATA = w.__LMS_DEMO_DATA__ || { roles: {} };
  var ROLES = ['admin', 'teacher', 'student', 'parent'];

  /* ---------- keep recorded dates "fresh": shift by whole weeks ---------- */
  var recAt = new Date(DATA.recordedAt || Date.now());
  var shiftDays = Math.max(0, Math.floor((Date.now() - recAt.getTime()) / 86400000 / 7) * 7);
  var shiftMs = shiftDays * 86400000;
  function shiftDates(text) {
    if (!shiftDays) return text;
    return text.replace(/\b(\d{4})-(\d{2})-(\d{2})(T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)?\b/g, function (m, y, mo, d, t) {
      var dt = new Date(t ? m : (y + '-' + mo + '-' + d + 'T12:00:00Z'));
      if (isNaN(dt)) return m;
      var n = new Date(dt.getTime() + shiftMs);
      return t ? n.toISOString() : n.toISOString().slice(0, 10);
    });
  }

  function currentRole() {
    try { var u = JSON.parse(localStorage.getItem('bls_user') || 'null'); if (u && ROLES.indexOf(u.role) > -1) return u.role; } catch (_) {}
    var p = location.pathname.split('/').pop() || '';
    for (var i = 0; i < ROLES.length; i++) if (p.indexOf(ROLES[i] + '-') === 0) return ROLES[i];
    return 'admin';
  }
  function startSession(role) {
    var r = DATA.roles[role]; if (!r) return;
    localStorage.setItem('bls_access', 'demo-' + role);
    localStorage.setItem('bls_user', JSON.stringify(r.login.user));
    localStorage.setItem('bls_remember', '1');
  }
  w.LMSDemo = { startSession: startSession, roles: ROLES };

  /* auto-session from the file name (deep links into a role page work without login) */
  (function () {
    var p = location.pathname.split('/').pop() || '';
    var role = null;
    for (var i = 0; i < ROLES.length; i++) if (p.indexOf(ROLES[i] + '-') === 0) role = ROLES[i];
    if (!role && /^(notification-settings|lessons)\.html/.test(p)) role = currentRole();
    if (role) {
      var u = null; try { u = JSON.parse(localStorage.getItem('bls_user') || 'null'); } catch (_) {}
      if (!u || u.role !== role) startSession(role);
    }
  })();

  /* ---------- lookup ---------- */
  var UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
  function lookup(role, method, pathQ) {
    var resp = (DATA.roles[role] || {}).responses || {};
    var key = method + ' ' + pathQ;
    if (resp[key]) return resp[key];
    var path = pathQ.split('?')[0];
    if (resp[method + ' ' + path]) return resp[method + ' ' + path];
    var best = null, ks = Object.keys(resp);
    for (var i = 0; i < ks.length; i++) {
      var k = ks[i]; if (k.indexOf(method + ' ') !== 0) continue;
      var kp = k.slice(method.length + 1).split('?')[0];
      if (kp === path) { best = best || resp[k]; continue; }
      if (kp.replace(UUID, ':id') === path.replace(UUID, ':id') && !best) best = resp[k];
    }
    if (best) return best;
    if (role !== 'admin') return lookup('admin', method, pathQ);
    return null;
  }

  function jsonResponse(obj, status) {
    var body = typeof obj === 'string' ? obj : JSON.stringify(obj);
    return new Response(body, { status: status || 200, headers: { 'Content-Type': 'application/json' } });
  }
  var lastToast = 0;
  function toast(msg) {
    if (Date.now() - lastToast < 1500 || !document.body) return; lastToast = Date.now();
    var el = document.createElement('div');
    el.textContent = msg;
    el.style.cssText = 'position:fixed;left:50%;bottom:72px;transform:translateX(-50%);z-index:2147483647;background:#0F1D45;color:#fff;padding:10px 16px;border-radius:12px;font:600 13px/1.4 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.25)';
    document.body.appendChild(el); setTimeout(function () { el.remove(); }, 2600);
  }

  function handleApi(method, pathQ, bodyText) {
    var role = currentRole();
    if (pathQ.indexOf('/auth/login') === 0 && method === 'POST') {
      var want = role; try { want = JSON.parse(bodyText || '{}').role || role; } catch (_) {}
      if (want === 'hod') want = 'teacher';
      var r = DATA.roles[want] || DATA.roles.admin;
      startSession(want);
      return jsonResponse(Object.assign({}, r.login, { accessToken: 'demo-' + want }));
    }
    if (pathQ.indexOf('/auth/refresh') === 0) return jsonResponse({ accessToken: 'demo-' + role, user: (DATA.roles[role] || {}).login && DATA.roles[role].login.user });
    if (pathQ.indexOf('/auth/logout') === 0) return jsonResponse({ success: true });
    if (/download-token/.test(pathQ)) return jsonResponse({ token: 'demo', url: '#' });
    if (method === 'GET') {
      var hit = lookup(role, 'GET', pathQ);
      if (hit) return jsonResponse(shiftDates(hit.body), hit.status);
      return jsonResponse({ demo: true, items: [], data: [] });
    }
    var hitW = lookup(role, method, pathQ);
    if (hitW) return jsonResponse(shiftDates(hitW.body), hitW.status);
    if (!/\/read\b|\/view\b|nav-counts/.test(pathQ)) toast('Demo mode — changes are not saved / وضع تجريبي: التعديلات لا تُحفظ');
    return jsonResponse({ success: true, ok: true, demo: true });
  }

  function apiPath(url) {
    try {
      var u = new URL(url, location.href);
      var i = u.pathname.indexOf('/api/');
      if (i === -1) return null;
      return u.pathname.slice(i + 4) + u.search.replace(/([?&])(_|t|ts|_t|cb|v)=\d+&?/g, '$1').replace(/[?&]$/, '');
    } catch (_) { return null; }
  }

  /* ---------- fetch ---------- */
  var realFetch = w.fetch ? w.fetch.bind(w) : null;
  w.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || String(input);
    var p = apiPath(url);
    if (p == null) {
      if (/\/uploads\//.test(url)) return Promise.resolve(new Response('', { status: 404 }));
      return realFetch(input, init);
    }
    var method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    var body = init && typeof init.body === 'string' ? init.body : '';
    return new Promise(function (res) { setTimeout(function () { res(handleApi(method, p, body)); }, 60); });
  };

  /* ---------- XHR (uploads) ---------- */
  var RealXHR = w.XMLHttpRequest;
  function DemoXHR() {
    var x = new RealXHR(), self = this, api = null, method = 'GET';
    this.upload = { addEventListener: function () {}, onprogress: null };
    this.readyState = 0; this.status = 0; this.responseText = ''; this.response = '';
    this.open = function (m, u) { method = String(m).toUpperCase(); api = apiPath(u); if (api == null) return x.open.apply(x, arguments); self.readyState = 1; };
    this.setRequestHeader = function () { if (api == null) return x.setRequestHeader.apply(x, arguments); };
    this.getResponseHeader = function (h) { return api == null ? x.getResponseHeader(h) : (/content-type/i.test(h) ? 'application/json' : null); };
    this.getAllResponseHeaders = function () { return api == null ? x.getAllResponseHeaders() : 'content-type: application/json\r\n'; };
    this.abort = function () { if (api == null) x.abort(); };
    this.addEventListener = function (ev, fn) { (self['_' + ev] = self['_' + ev] || []).push(fn); if (api == null) x.addEventListener(ev, fn); };
    this.send = function (b) {
      if (api == null) {
        ['onload', 'onerror', 'onreadystatechange', 'onprogress', 'ontimeout'].forEach(function (k) { if (self[k]) x[k] = self[k]; });
        x.onreadystatechange = function () { self.readyState = x.readyState; self.status = x.status; self.responseText = x.responseText; self.response = x.response; if (self.onreadystatechange) self.onreadystatechange(); };
        return x.send(b);
      }
      handleApi(method, api, typeof b === 'string' ? b : '').text().then(function (t) {
        self.readyState = 4; self.status = 200; self.responseText = t; self.response = t;
        if (self.onreadystatechange) self.onreadystatechange();
        if (self.onload) self.onload({ target: self });
        (self._load || []).forEach(function (fn) { fn({ target: self }); });
        (self._loadend || []).forEach(function (fn) { fn({ target: self }); });
      });
    };
  }
  w.XMLHttpRequest = DemoXHR;

  /* ---------- no service worker / push in the demo ---------- */
  try {
    var fakeSW = {
      register: function () { return Promise.resolve({ update: function () {}, addEventListener: function () {}, pushManager: { getSubscription: function () { return Promise.resolve(null); } }, unregister: function () { return Promise.resolve(true); } }); },
      getRegistration: function () { return Promise.resolve(undefined); },
      getRegistrations: function () { return Promise.resolve([]); },
      addEventListener: function () {}, removeEventListener: function () {},
      ready: new Promise(function () {}), controller: null
    };
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, get: function () { return fakeSW; } });
  } catch (_) {}
  w.alert = function (m) { toast(String(m || '')); };
  w.confirm = function () { return true; };

  /* ---------- safety net: pretty URLs → files ---------- */
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a || !w.BLSUrls) return;
    var href = a.getAttribute('href');
    if (!href || href.charAt(0) !== '/') return;
    var path = href.split(/[?#]/)[0];
    var file = path === '/' ? 'index.html' : w.BLSUrls.PRETTY_TO_FILE[path];
    if (file) a.setAttribute('href', file + href.slice(path.length));
  }, true);

  /* ---------- demo ribbon with role switcher ---------- */
  function ribbon() {
    if (document.getElementById('lms-demo-ribbon') || /index\.html$|\/$/.test(location.pathname) && !/-/.test(location.pathname.split('/').pop())) return;
    var bar = document.createElement('div');
    bar.id = 'lms-demo-ribbon';
    bar.innerHTML = '<span class="d">DEMO</span><span>Fictional data</span>' + ROLES.map(function (r) {
      return '<button type="button" data-r="' + r + '"' + (r === currentRole() ? ' class="on"' : '') + '>' + r.charAt(0).toUpperCase() + r.slice(1) + '</button>';
    }).join('');
    var st = document.createElement('style');
    st.textContent = '#lms-demo-ribbon{position:fixed;left:12px;bottom:12px;z-index:2147483646;display:flex;align-items:center;gap:6px;flex-wrap:wrap;background:#0F1D45;color:#fff;padding:6px 8px;border-radius:14px;font:600 12px system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.25);max-width:calc(100vw - 24px)}#lms-demo-ribbon .d{background:#F5C518;color:#0F1D45;border-radius:8px;padding:2px 7px;font-weight:800}#lms-demo-ribbon button{font:inherit;color:#fff;background:transparent;border:1px solid rgba(255,255,255,.35);border-radius:9px;padding:5px 9px;cursor:pointer;min-height:28px}#lms-demo-ribbon button.on{background:#F5C518;color:#0F1D45;border-color:#F5C518}@media print{#lms-demo-ribbon{display:none}}';
    document.head.appendChild(st); document.body.appendChild(bar);
    bar.addEventListener('click', function (e) {
      var r = e.target.getAttribute && e.target.getAttribute('data-r'); if (!r) return;
      startSession(r); location.href = r + '-dashboard.html';
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ribbon); else ribbon();
})(window);
