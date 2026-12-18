/* Stanford — admin two-factor enrollment UI */
(function () {
  async function api(path, opts = {}) {
    const res = await BLSAuth.apiFetch(path, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  async function mountAdmin2FA(container) {
    if (!container) return;
    const status = await api('/auth/2fa/status');
    container.innerHTML = `
      <div class="sec-card" style="padding:16px;margin-top:12px;">
        <h4 style="margin-bottom:8px;"><i class="ti ti-shield-lock"></i> Two-Factor Authentication (2FA)</h4>
        <p style="font-size:13px;color:#666;margin-bottom:12px;">Status: <strong>${status.enabled ? 'Enabled' : 'Disabled'}</strong></p>
        <div id="twofa-panel"></div>
      </div>`;
    const panel = container.querySelector('#twofa-panel');
    if (status.enabled) {
      panel.innerHTML = `
        <p style="font-size:12px;color:#888;">To disable 2FA, confirm your password and current authenticator or backup code.</p>
        <input class="form-control" id="twofa-disable-pw" type="password" placeholder="Password" style="margin:8px 0;"/>
        <input class="form-control" id="twofa-disable-code" placeholder="Authenticator code or backup code" style="margin-bottom:8px;"/>
        <button class="btn btn-outline btn-sm" type="button" id="twofa-disable-btn">Disable 2FA</button>`;
      panel.querySelector('#twofa-disable-btn').addEventListener('click', async () => {
        try {
          await api('/auth/2fa/disable', {
            method: 'POST',
            body: JSON.stringify({
              password: panel.querySelector('#twofa-disable-pw')?.value,
              code: panel.querySelector('#twofa-disable-code')?.value,
            }),
          });
          BLS.toast('2FA disabled');
          mountAdmin2FA(container);
        } catch (e) { BLS.toast(e.message, 'error'); }
      });
      return;
    }

    panel.innerHTML = `
      <button class="btn btn-primary btn-sm" type="button" id="twofa-setup-btn">Set up 2FA</button>
      <div id="twofa-enroll" style="display:none;margin-top:12px;"></div>`;
    panel.querySelector('#twofa-setup-btn').addEventListener('click', async () => {
      try {
        const setup = await api('/auth/2fa/setup', { method: 'POST', body: '{}' });
        const enroll = panel.querySelector('#twofa-enroll');
        enroll.style.display = 'block';
        enroll.innerHTML = `
          <p style="font-size:12px;">Add this secret to Google Authenticator / Authy:</p>
          <code style="display:block;padding:8px;background:#f5f5f5;margin:8px 0;word-break:break-all;">${setup.secret}</code>
          <p style="font-size:11px;color:#888;">URI: ${setup.otpauthUrl}</p>
          <input class="form-control" id="twofa-enable-code" placeholder="6-digit code" style="margin:8px 0;"/>
          <button class="btn btn-gold btn-sm" type="button" id="twofa-enable-btn">Confirm & Enable</button>`;
        enroll.querySelector('#twofa-enable-btn').addEventListener('click', async () => {
          try {
            const res = await api('/auth/2fa/enable', {
              method: 'POST',
              body: JSON.stringify({ secret: setup.secret, code: enroll.querySelector('#twofa-enable-code')?.value }),
            });
            enroll.innerHTML = `<p style="color:#2E7D52;font-weight:600;">2FA enabled. Save these backup codes (shown once):</p>
              <pre style="background:#f5f5f5;padding:10px;font-size:12px;">${res.backupCodes.join('\n')}</pre>`;
            BLS.toast('2FA enabled');
          } catch (e) { BLS.toast(e.message, 'error'); }
        });
      } catch (e) { BLS.toast(e.message, 'error'); }
    });
  }

  window.BLSAdmin2FA = { mountAdmin2FA };
})();
