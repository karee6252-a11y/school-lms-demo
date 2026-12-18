/* Bristol — Admin "Account Details" modal: full view + edit of any user account,
   including admin-controlled password reset. Shared across /admin/students
   and /admin/teachers. */
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const STATUS_OPTIONS = ['active', 'pending', 'inactive', 'suspended'];
  const METADATA_LABELS = {
    grade: 'Grade / Class', department: 'Department', subject: 'Subject',
    // Edited via dedicated Second Language dropdown (not listed twice)
    secondLanguage: null,
    second_language: null,
    guardian_name: 'Guardian Name', guardian_phone: 'Guardian Phone',
    avatar_url: null, // hidden — internal use only
  };

  function fmtDate(d) {
    return d ? new Date(d).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
  }

  function metadataRows(metadata) {
    const entries = Object.entries(metadata || {}).filter(([k, v]) => METADATA_LABELS[k] !== null && v !== null && v !== '');
    if (!entries.length) return '<p style="color:var(--text-muted);font-size:12.5px;margin:0;">No additional details.</p>';
    return entries.map(([k, v]) =>
      `<div style="display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-bottom:1px dashed var(--border-light);font-size:12.5px;">
        <span style="color:var(--text-muted);">${esc(METADATA_LABELS[k] || k)}</span>
        <span style="font-weight:700;color:var(--text);text-align:right;">${esc(typeof v === 'object' ? JSON.stringify(v) : v)}</span>
      </div>`
    ).join('');
  }

  function ensureModal() {
    let modal = document.getElementById('account-details-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.className = 'modal-overlay';
      modal.id = 'account-details-modal';
      document.body.appendChild(modal);
      modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
    }
    return modal;
  }

  function close() {
    const modal = document.getElementById('account-details-modal');
    if (!modal) return;
    if (window.BLS?.closeModal) {
      BLS.closeModal(modal.id);
      modal.style.removeProperty('display');
    }
    else modal.style.display = 'none';
  }

  function credentialBox(label, password) {
    return `<div style="margin-top:14px;background:var(--surface-elevated);border:1px solid var(--border);border-radius:var(--radius-md);padding:12px 14px;">
      <div style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:.04em;margin-bottom:6px;">${esc(label)}</div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
        <code style="font-family:'Courier New',monospace;font-size:15px;font-weight:800;color:var(--theme-primary);word-break:break-all;">${esc(password)}</code>
        <button class="btn btn-outline btn-sm" type="button" data-copy-pw="${esc(password)}"><i class="ti ti-copy"></i> Copy</button>
      </div>
    </div>`;
  }

  function wireCopyButtons(root) {
    root.querySelectorAll('[data-copy-pw]').forEach((btn) => btn.addEventListener('click', () => {
      const val = btn.getAttribute('data-copy-pw');
      navigator.clipboard?.writeText(val).then(() => BLS.toast('Password copied')).catch(() => {});
    }));
  }

  function renderResetSection(user) {
    return `
      <div id="ad-reset-panel" style="margin-top:6px;border-top:1px solid var(--border-light);padding-top:14px;">
        <h5 style="margin:0 0 10px;font-size:13px;color:var(--text);display:flex;align-items:center;gap:6px;"><i class="ti ti-key"></i> Reset Password</h5>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <button class="btn btn-outline btn-sm" type="button" id="ad-gen-pw"><i class="ti ti-dice"></i> Generate random password</button>
          <button class="btn btn-outline btn-sm" type="button" id="ad-custom-pw-toggle"><i class="ti ti-pencil"></i> Set a specific password</button>
        </div>
        <div id="ad-custom-pw-row" hidden style="gap:8px;margin-bottom:10px;" class="ad-custom-pw-row">
          <input class="form-control" id="ad-custom-pw" type="text" placeholder="New password (min 6 characters)" style="flex:1;"/>
          <button class="btn btn-primary btn-sm" type="button" id="ad-custom-pw-apply">Apply</button>
        </div>
        <div id="ad-reset-result"></div>
      </div>`;
  }

  function wireResetSection(root, userId) {
    const genBtn = root.querySelector('#ad-gen-pw');
    const toggleBtn = root.querySelector('#ad-custom-pw-toggle');
    const customRow = root.querySelector('#ad-custom-pw-row');
    const applyBtn = root.querySelector('#ad-custom-pw-apply');
    const resultBox = root.querySelector('#ad-reset-result');

    async function doReset(body) {
      try {
        const res = await API.users.resetPassword(userId, body);
        resultBox.innerHTML = credentialBox(
          res.generatedPassword ? 'New password (generated — share it with the user now)' : 'Password updated',
          res.generatedPassword || '••••••• (set successfully)'
        );
        wireCopyButtons(resultBox);
        BLS.toast('Password reset');
      } catch (e) {
        BLS.toast(e.message || 'Reset failed', 'error');
      }
    }

    genBtn?.addEventListener('click', () => doReset({ mode: 'generate' }));
    toggleBtn?.addEventListener('click', () => { customRow.hidden = !customRow.hidden; });
    applyBtn?.addEventListener('click', () => {
      const pw = root.querySelector('#ad-custom-pw')?.value?.trim();
      if (!pw || pw.length < 6) { BLS.toast('Password must be at least 6 characters', 'error'); return; }
      doReset({ mode: 'custom', newPassword: pw });
    });
  }

  async function open(userId, onSaved) {
    const modal = ensureModal();
    modal.innerHTML = `<div class="modal" style="max-width:560px;"><div class="modal-body" style="padding:40px;text-align:center;"><p class="bls-loading">Loading account…</p></div></div>`;
    if (window.BLS?.openModal) {
      modal.style.removeProperty('display');
      BLS.openModal(modal.id);
    }
    else modal.style.display = 'flex';

    let user;
    try {
      const data = await API.users.get(userId);
      user = data.user;
    } catch (e) {
      modal.querySelector('.modal-body').innerHTML = `<p style="color:var(--danger);padding:12px;">${esc(e.message)}</p>`;
      return;
    }

    modal.innerHTML = `
      <div class="modal" style="max-width:560px;">
        <div class="modal-header">
          <h3><i class="ti ti-user-circle"></i> ${esc(user.fullName)}</h3>
          <button class="modal-close" type="button" data-close><i class="ti ti-x"></i></button>
        </div>
        <div class="modal-body" style="max-height:72vh;overflow:auto;">
          <div style="display:flex;gap:8px;margin-bottom:16px;">
            <span class="status-badge s-active" style="text-transform:capitalize;">${esc(user.role)}</span>
            ${user.studentCode ? `<span class="status-badge" style="background:var(--surface-elevated);color:var(--text-muted);">${esc(user.studentCode)}</span>` : ''}
          </div>

          <div class="form-group"><label>Full Name</label><input class="form-control" id="ad-full-name" value="${esc(user.fullName)}"/></div>
          <div class="form-group"><label>Email</label><input class="form-control" id="ad-email" type="email" value="${esc(user.email || '')}"/></div>
          <div class="form-group"><label>Phone</label><input class="form-control" id="ad-phone" value="${esc(user.phone || '')}"/></div>
          <div class="form-group"><label>Status</label>
            <select class="form-control" id="ad-status">
              ${STATUS_OPTIONS.map((s) => `<option value="${s}" ${s === user.status ? 'selected' : ''}>${s[0].toUpperCase() + s.slice(1)}</option>`).join('')}
            </select>
          </div>

          ${user.role === 'student' ? `
          <div class="form-group">
            <label>Second Language / اللغة التانية</label>
            <select class="form-control" id="ad-second-lang">
              <option value="">— Not set —</option>
              <option value="French" ${(user.metadata?.secondLanguage || user.metadata?.second_language) === 'French' ? 'selected' : ''}>French — الفرنسية</option>
              <option value="German" ${(user.metadata?.secondLanguage || user.metadata?.second_language) === 'German' ? 'selected' : ''}>German — الألمانية</option>
            </select>
            <p style="margin:6px 0 0;font-size:11.5px;color:var(--text-muted);">Per-student academic subject. Independent of other students.</p>
          </div>` : ''}

          <div style="margin:14px 0;">
            <h5 style="margin:0 0 6px;font-size:13px;color:var(--text);">Additional Details</h5>
            ${metadataRows(user.metadata)}
          </div>

          <div style="font-size:11.5px;color:var(--text-light);margin-bottom:6px;">
            Created ${fmtDate(user.createdAt)} • Last login ${fmtDate(user.lastLoginAt)}
          </div>

          ${renderResetSection(user)}
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" type="button" data-close>Close</button>
          <button class="btn btn-primary" type="button" id="ad-save"><i class="ti ti-device-floppy"></i> Save Changes</button>
        </div>
      </div>`;

    modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    wireResetSection(modal, user.id);

    modal.querySelector('#ad-save').addEventListener('click', async (event) => {
      const saveButton = event.currentTarget;
      if (saveButton.disabled) return;
      const body = {
        full_name: modal.querySelector('#ad-full-name').value.trim(),
        email: modal.querySelector('#ad-email').value.trim() || null,
        phone: modal.querySelector('#ad-phone').value.trim() || null,
        status: modal.querySelector('#ad-status').value,
      };
      if (user.role === 'student') {
        const sl = modal.querySelector('#ad-second-lang')?.value || '';
        body.metadata = {
          ...(user.metadata || {}),
          secondLanguage: sl || null,
        };
        if ('second_language' in (body.metadata || {})) {
          if (sl) body.metadata.second_language = sl;
          else delete body.metadata.second_language;
        }
      }
      saveButton.disabled = true;
      saveButton.dataset.originalHtml = saveButton.innerHTML;
      saveButton.innerHTML = '<i class="ti ti-loader-2"></i> Saving…';
      try {
        await API.users.update(user.id, body);
        BLS.toast('Account updated');
        close();
        if (typeof onSaved === 'function') onSaved();
      } catch (e) {
        BLS.toast(e.message || 'Update failed', 'error');
      } finally {
        saveButton.disabled = false;
        saveButton.innerHTML = saveButton.dataset.originalHtml || '<i class="ti ti-device-floppy"></i> Save Changes';
      }
    });
  }

  window.BLSAccount = { open };
})();
