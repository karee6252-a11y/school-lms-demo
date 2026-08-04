/* Bristol — login form wiring + admin 2FA step + remember me */
const BLSLogin = {
  bind({ role, btn, identifier, password, msg, otpRow, otpBackup, remember }) {
    const btnEl = document.getElementById(btn);
    const idEl = document.getElementById(identifier);
    const pwEl = document.getElementById(password);
    const msgEl = document.getElementById(msg);
    const otpEl = document.getElementById(otpRow);
    const backupEl = otpBackup ? document.getElementById(otpBackup) : null;
    const rememberEl = remember ? document.getElementById(remember) : null;
    if (!btnEl || !idEl || !pwEl) return;

    let pendingToken = null;
    let rememberMe = false;

    const saved = typeof BLSAuth !== 'undefined' ? BLSAuth.getSavedIdentifier(role) : null;
    if (saved) {
      idEl.value = saved;
      if (rememberEl) rememberEl.checked = true;
    }

    BLSLogin.tryRestoreSession(role).catch(() => {});

    const readOtp = () => {
      if (!otpEl) return '';
      const codeInput = otpEl.querySelector('#admin-otp, input[autocomplete="one-time-code"], input[inputmode="numeric"]');
      return codeInput ? codeInput.value.replace(/\s/g, '') : '';
    };

    const submit = async () => {
      this._clear(msgEl);
      if (typeof BLSAuth === 'undefined') {
        this._error(msgEl, 'Auth service unavailable. Is the backend running?');
        return;
      }

      this._loading(btnEl, true);
      try {
        if (pendingToken) {
          const code = readOtp();
          const backupCode = backupEl?.value?.trim();
          if (!code && !backupCode) {
            this._error(msgEl, 'Enter your authenticator code or a backup code.');
            this._loading(btnEl, false);
            return;
          }
          const { user } = await BLSAuth.verify2FA({
            pendingToken,
            code: code || undefined,
            backupCode: backupCode || undefined,
            rememberMe,
          });
          this._success(msgEl, `Welcome, ${user.fullName}! Redirecting…`);
          setTimeout(() => { location.href = BLSAuth.dashboardFor(user.role); }, 600);
          return;
        }

        // Demo: sign-in always works — credentials are optional (form stays for UI).
        const id = idEl.value.trim() || role;
        const pw = pwEl.value || 'demo';

        rememberMe = rememberEl ? rememberEl.checked : false;
        const data = await BLSAuth.login({ identifier: id, password: pw, role, rememberMe });
        if (data.requires2FA) {
          // Skip 2FA in demo — proceed with verify using a dummy code
          const verified = await BLSAuth.verify2FA({
            pendingToken: data.pendingToken,
            code: '000000',
            rememberMe,
          });
          this._success(msgEl, `Welcome, ${verified.user.fullName}! Redirecting…`);
          setTimeout(() => { location.href = BLSAuth.dashboardFor(verified.user.role); }, 400);
          return;
        }
        if (idEl.value.trim() && rememberMe) BLSAuth.saveIdentifier(role, id);
        else BLSAuth.clearSavedIdentifier(role);
        this._success(msgEl, `Welcome, ${data.user.fullName}! Redirecting…`);
        setTimeout(() => { location.href = BLSAuth.dashboardFor(data.user.role); }, 400);
      } catch (err) {
        this._error(msgEl, err.message || 'Login failed.');
        this._loading(btnEl, false);
      }
    };

    btnEl.addEventListener('click', submit);
    pwEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    idEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
  },

  async tryRestoreSession(expectedRole) {
    if (typeof BLSAuth === 'undefined') return;
    if (localStorage.getItem('bls_remember') !== '1') return;
    if (BLSAuth.isAuthenticated) {
      const user = await BLSAuth.me();
      if (user && (!expectedRole || user.role === expectedRole)) {
        location.href = BLSAuth.dashboardFor(user.role);
      }
      return;
    }
    const ok = await BLSAuth._refresh();
    if (!ok) return;
    const user = await BLSAuth.me();
    if (user && (!expectedRole || user.role === expectedRole)) {
      location.href = BLSAuth.dashboardFor(user.role);
    }
  },

  _loading(btn, on) {
    if (on) {
      btn.dataset.label = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span class="login-spinner"></span> Signing in…';
    } else {
      btn.disabled = false;
      if (btn.dataset.label) btn.innerHTML = btn.dataset.label;
    }
  },
  _clear(el) { if (el) { el.className = 'login-msg'; el.replaceChildren(); } },
  _setMsg(el, text, kind) {
    if (!el) {
      if (kind === 'error') alert(text);
      return;
    }
    el.className = `login-msg login-msg-${kind} show`;
    el.replaceChildren();
    const icon = document.createElement('i');
    icon.className = `ti ${kind === 'error' ? 'ti-alert-circle' : 'ti-check'}`;
    const span = document.createElement('span');
    span.textContent = text == null ? '' : String(text);
    el.append(icon, document.createTextNode(' '), span);
  },
  _error(el, text) { this._setMsg(el, text, 'error'); },
  _success(el, text) { this._setMsg(el, text, 'success'); },
};
window.BLSLogin = BLSLogin;
