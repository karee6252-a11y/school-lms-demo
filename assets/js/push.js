/* Stanford Language School — Web Push (VAPID) client helper
 * Requires assets/js/auth-api.js (BLSAuth) to be loaded first and the user
 * to be logged in (subscriptions are tied to the authenticated user).
 *
 *   await BLSPush.enable();   // request permission + subscribe + save to server
 *   await BLSPush.status();   // { supported, permission, subscribed }
 */
const BLSPush = {
  supported() {
    return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  },

  async isConfigured() {
    if (typeof BLSAuth === 'undefined') return false;
    try {
      const res = await fetch(`${BLSAuth.API_BASE}/push/vapid-public-key`);
      const info = await res.json();
      return !!(info.enabled && info.publicKey);
    } catch {
      return false;
    }
  },

  _urlB64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(base64);
    const output = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
    return output;
  },

  async _registration() {
    // Always use site-root SW so push works from any page depth.
    if (!navigator.serviceWorker.controller) {
      try { await navigator.serviceWorker.register('/sw.js'); } catch (_) { /* ignore */ }
    }
    return navigator.serviceWorker.ready;
  },

  async status() {
    const supported = this.supported();
    const permission = supported ? Notification.permission : 'unsupported';
    let subscribed = false;
    if (supported) {
      try {
        const reg = await this._registration();
        subscribed = !!(await reg.pushManager.getSubscription());
      } catch (_) { /* ignore */ }
    }
    return { supported, permission, subscribed };
  },

  async enable() {
    if (!this.supported()) {
      throw new Error('هذا المتصفح لا يدعم الإشعارات. استخدم Chrome على أندرويد أو Safari بعد إضافة التطبيق للشاشة الرئيسية.');
    }
    if (typeof BLSAuth === 'undefined' || !BLSAuth.isAuthenticated) {
      throw new Error('سجّل الدخول أولًا قبل تفعيل الإشعارات.');
    }

    // Secure context required for Push API (HTTPS or localhost).
    if (!window.isSecureContext) {
      throw new Error('الإشعارات تحتاج اتصال آمن (HTTPS). افتح الموقع من الرابط الرسمي.');
    }

    // 1. Get the server's VAPID public key.
    let info;
    try {
      const res = await fetch(`${BLSAuth.API_BASE}/push/vapid-public-key`);
      info = await res.json();
    } catch {
      throw new Error('تعذّر الاتصال بالسيرفر. تحقق من الإنترنت وحاول مرة أخرى.');
    }
    if (!info.enabled || !info.publicKey) {
      throw new Error('الإشعارات غير مفعّلة على السيرفر حاليًا. تواصل مع إدارة المنصة.');
    }

    // 2. Ask the user for permission.
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      throw new Error('تم رفض إذن الإشعارات. فعّلها من إعدادات المتصفح/الجهاز ثم حاول مرة أخرى.');
    }

    // 3. Subscribe via the service worker.
    const reg = await this._registration();
    let sub = await reg.pushManager.getSubscription();
    if (sub) {
      // Re-subscribe if key changed (e.g. after server VAPID rotation).
      try {
        const curKey = sub.options && sub.options.applicationServerKey;
        const want = this._urlB64ToUint8Array(info.publicKey);
        const same = curKey && curKey.byteLength === want.byteLength
          && new Uint8Array(curKey).every((b, i) => b === want[i]);
        if (!same) {
          await sub.unsubscribe();
          sub = null;
        }
      } catch (_) {
        try { await sub.unsubscribe(); } catch (_) { /* ignore */ }
        sub = null;
      }
    }
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: this._urlB64ToUint8Array(info.publicKey),
      });
    }

    // 4. Persist the subscription on the server (auth token attached by apiFetch).
    const save = await BLSAuth.apiFetch('/push/subscribe', {
      method: 'POST',
      body: JSON.stringify({ subscription: sub }),
    });
    if (!save.ok) throw new Error('فشل حفظ الاشتراك على السيرفر. حاول مرة أخرى.');
    return true;
  },

  /** Send a test push to the current user's own devices. */
  async sendTest() {
    const res = await BLSAuth.apiFetch('/push/test', { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || data.message || 'فشل إرسال إشعار تجريبي.');
    return data;
  },
};
window.BLSPush = BLSPush;
