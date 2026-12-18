/* Admin — Parent Account Merge UI (read-only preview + confirm) */
(function () {
  const state = {
    preview: null,
    primaryParentId: null,
    busy: false,
  };

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }

  function $all(sel, root) {
    return [...(root || document).querySelectorAll(sel)];
  }

  function setMsg(el, type, text) {
    if (!el) return;
    el.className = type === 'ok' ? 'pam-ok' : type === 'warn' ? 'pam-warn' : 'pam-err';
    el.textContent = text || '';
    el.classList.toggle('pam-hidden', !text);
  }

  function codesFromInputs() {
    return $all('.pam-code')
      .map((i) => i.value.trim())
      .filter(Boolean);
  }

  function show(el, on) {
    if (!el) return;
    el.classList.toggle('pam-hidden', !on);
  }

  function setBusy(on) {
    state.busy = on;
    const findBtn = $('#pam-find-btn');
    const previewBtn = $('#pam-preview-btn');
    const confirmBtn = $('#pam-confirm-btn');
    if (findBtn) {
      findBtn.disabled = on;
      findBtn.innerHTML = on
        ? '<span class="login-spinner"></span> Searching…'
        : '<i class="ti ti-search"></i> Find Students';
    }
    if (previewBtn) previewBtn.disabled = on || !state.primaryParentId || !state.preview?.canMerge;
    if (confirmBtn) {
      confirmBtn.disabled = on;
      confirmBtn.innerHTML = on
        ? '<span class="login-spinner"></span> Merging…'
        : '<i class="ti ti-check"></i> Confirm Merge';
    }
  }

  function renderStudents(preview) {
    const host = $('#pam-students');
    host.innerHTML = preview.students
      .map((s) => {
        const parents = (s.currentParents || [])
          .map(
            (p) =>
              `<div><strong>${esc(p.fullName)}</strong><br>${esc(p.email || '—')}<br>Status: ${esc(p.status)}</div>`
          )
          .join('');
        return `<div class="pam-card">
          <h5>${esc(s.fullName)}</h5>
          <div class="pam-meta">
            <div><strong>Student Code:</strong> ${esc(s.studentCode)}</div>
            <div><strong>Class:</strong> ${esc(s.classLabel || '—')}</div>
            <div><strong>Status:</strong> ${esc(s.status)}</div>
            <div style="margin-top:8px;"><strong>Current Parent Account:</strong></div>
            ${parents || '<div>—</div>'}
          </div>
        </div>`;
      })
      .join('');
    show($('#pam-students-panel'), true);
  }

  function renderParents(preview) {
    const summary = $('#pam-parents-summary');
    const list = $('#pam-parents-list');
    const same = $('#pam-same-msg');

    summary.innerHTML = `<p class="pam-meta" style="margin:0 0 12px;"><strong>${esc(preview.summary?.message || '')}</strong></p>`;

    list.innerHTML = (preview.parents || [])
      .map((p) => {
        const kids = (p.selectedChildren || [])
          .map((c) => `<li>${esc(c.fullName)} — ${esc(c.studentCode)}</li>`)
          .join('');
        const remain = (p.remainingIfSelectedMoved || [])
          .map((c) => `<li>${esc(c.fullName)} — ${esc(c.studentCode)}</li>`)
          .join('');
        const badge = p.canDisable
          ? '<span class="pam-badge disable">Eligible to disable if not kept</span>'
          : '<span class="pam-badge retain">Has other children — cannot disable yet</span>';
        return `<div class="pam-card" style="margin-bottom:10px;">
          <h5>${esc(p.fullName)} ${badge}</h5>
          <div class="pam-meta">
            <div><strong>Email:</strong> ${esc(p.email || '—')}</div>
            <div><strong>Phone:</strong> ${esc(p.phone || '—')}</div>
            <div><strong>Status:</strong> ${esc(p.status)}</div>
            <div style="margin-top:6px;"><strong>Selected children:</strong></div>
            <ul>${kids || '<li>—</li>'}</ul>
            ${
              remain
                ? `<div class="pam-warn" style="margin-top:8px;">Other students not selected:<ul>${remain}</ul>${esc(p.disableBlockReason || '')}</div>`
                : ''
            }
          </div>
        </div>`;
      })
      .join('');

    show($('#pam-parents-panel'), true);

    if (preview.alreadySameParent) {
      setMsg(same, 'ok', 'All selected students are already linked to the same Parent account.');
      show($('#pam-primary-panel'), false);
      return;
    }

    same.classList.add('pam-hidden');
    renderPrimaryChoices(preview);
    show($('#pam-primary-panel'), true);
  }

  function renderPrimaryChoices(preview) {
    const host = $('#pam-primary-list');
    state.primaryParentId = null;
    host.innerHTML = (preview.parents || [])
      .map((p, i) => {
        const disabled = p.status !== 'active';
        return `<label class="pam-parent-opt${disabled ? '' : ''}" data-parent-id="${esc(p.id)}">
          <input type="radio" name="pam-primary" value="${esc(p.id)}" ${disabled ? 'disabled' : ''} ${i === 0 && !disabled ? '' : ''}/>
          <div class="pam-meta">
            <strong>${esc(p.fullName)}</strong><br>
            ${esc(p.email || '—')}<br>
            Status: ${esc(p.status)}
            ${disabled ? '<div class="pam-err" style="margin-top:6px;">Inactive — cannot keep</div>' : ''}
          </div>
        </label>`;
      })
      .join('');

    $all('input[name="pam-primary"]', host).forEach((inp) => {
      inp.addEventListener('change', () => {
        state.primaryParentId = inp.value;
        $all('.pam-parent-opt', host).forEach((el) => el.classList.toggle('active', el.dataset.parentId === inp.value));
        const btn = $('#pam-preview-btn');
        if (btn) btn.disabled = !state.primaryParentId || !state.preview?.canMerge || state.busy;
      });
    });

    const btn = $('#pam-preview-btn');
    if (btn) btn.disabled = true;
  }

  function openConfirmModal() {
    const preview = state.preview;
    const primaryId = state.primaryParentId;
    if (!preview || !primaryId) return;
    const primary = (preview.parents || []).find((p) => p.id === primaryId);
    if (!primary) return;

    const studentsHtml = (preview.students || [])
      .map((s) => `<li>✓ ${esc(s.fullName)} — ${esc(s.studentCode)}</li>`)
      .join('');

    const accountsHtml = (preview.parents || [])
      .map((p) => {
        if (p.id === primaryId) {
          return `<li><strong>${esc(p.fullName)}</strong> — <span class="pam-badge keep">KEEP / ACTIVE</span></li>`;
        }
        if (p.canDisable) {
          return `<li><strong>${esc(p.fullName)}</strong> — students moved — <span class="pam-badge disable">WILL BE DISABLED</span></li>`;
        }
        return `<li><strong>${esc(p.fullName)}</strong> — students moved — <span class="pam-badge retain">LEFT ACTIVE (other children remain)</span></li>`;
      })
      .join('');

    const tree = (preview.students || [])
      .map((s) => `<li>${esc(s.fullName)}</li>`)
      .join('');

    $('#pam-confirm-body').innerHTML = `
      <p><strong>Selected Students</strong></p>
      <ul>${studentsHtml}</ul>
      <p><strong>Primary Parent Account</strong></p>
      <ul><li>✓ ${esc(primary.fullName)}<br>${esc(primary.email || '—')}</li></ul>
      <p><strong>Parent Accounts affected</strong></p>
      <ul>${accountsHtml}</ul>
      <p><strong>After merge</strong></p>
      <p>${esc(primary.fullName)}</p>
      <ul>${tree}</ul>
      <div class="pam-warn">This action changes parent–child relationships and may disable redundant Parent accounts. Passwords and historical messages are not modified.</div>
    `;
    if (window.BLS?.openModal) BLS.openModal('pam-confirm-modal');
    else $('#pam-confirm-modal').classList.add('open');
  }

  function closeConfirmModal() {
    if (window.BLS?.closeModal) BLS.closeModal('pam-confirm-modal');
    else $('#pam-confirm-modal')?.classList.remove('open');
  }

  async function findStudents() {
    if (state.busy) return;
    const codes = codesFromInputs();
    const msg = $('#pam-find-msg');
    if (codes.length < 2 || codes.length > 5) {
      setMsg(msg, 'err', 'Enter between 2 and 5 student codes.');
      return;
    }
    const lower = codes.map((c) => c.toLowerCase());
    if (new Set(lower).size !== codes.length) {
      setMsg(msg, 'err', 'Duplicate student codes are not allowed.');
      return;
    }

    setBusy(true);
    setMsg(msg, 'warn', 'Looking up students…');
    try {
      const data = await API.school.admin.parentMergePreview({ studentCodes: codes });
      state.preview = data.preview;
      state.primaryParentId = null;
      setMsg(msg, 'ok', 'Students loaded. Review Parent accounts below.');
      renderStudents(data.preview);
      renderParents(data.preview);
      if (data.preview.blockers?.length && !data.preview.alreadySameParent) {
        const extra = data.preview.blockers.map((b) => b.message).join(' ');
        setMsg(msg, 'warn', extra);
      }
    } catch (err) {
      state.preview = null;
      show($('#pam-students-panel'), false);
      show($('#pam-parents-panel'), false);
      show($('#pam-primary-panel'), false);
      setMsg(msg, 'err', err.message || 'Lookup failed');
    } finally {
      setBusy(false);
    }
  }

  async function confirmMerge() {
    if (state.busy || !state.preview || !state.primaryParentId) return;
    setBusy(true);
    try {
      const codes = (state.preview.students || []).map((s) => s.studentCode);
      const data = await API.school.admin.parentMergeConfirm({
        studentCodes: codes,
        primaryParentId: state.primaryParentId,
        expectedLinkSnapshot: state.preview.linkSnapshot,
      });
      closeConfirmModal();
      const retained = data.merge?.retainedParents?.length || 0;
      const disabled = data.merge?.disabledParentIds?.length || 0;
      let note = `Merge complete. Disabled ${disabled} redundant Parent account(s).`;
      if (retained) note += ` ${retained} Parent account(s) left active because they still have other children.`;
      setMsg($('#pam-find-msg'), 'ok', note);
      if (window.BLS?.toast) BLS.toast(note, 'success');
      // Refresh preview state to show post-merge reality
      state.preview = null;
      show($('#pam-primary-panel'), false);
      try {
        const refreshed = await API.school.admin.parentMergePreview({ studentCodes: codes });
        state.preview = refreshed.preview;
        renderStudents(refreshed.preview);
        renderParents(refreshed.preview);
      } catch (_) {
        /* ignore refresh errors */
      }
    } catch (err) {
      setMsg($('#pam-find-msg'), 'err', err.message || 'Merge failed');
      if (window.BLS?.toast) BLS.toast(err.message || 'Merge failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  function resetAll() {
    $all('.pam-code').forEach((i) => { i.value = ''; });
    state.preview = null;
    state.primaryParentId = null;
    show($('#pam-students-panel'), false);
    show($('#pam-parents-panel'), false);
    show($('#pam-primary-panel'), false);
    setMsg($('#pam-find-msg'), 'ok', '');
    $('#pam-find-msg')?.classList.add('pam-hidden');
    closeConfirmModal();
  }

  function init() {
    $('#pam-find-btn')?.addEventListener('click', findStudents);
    $('#pam-reset-btn')?.addEventListener('click', resetAll);
    $('#pam-preview-btn')?.addEventListener('click', openConfirmModal);
    $('#pam-confirm-btn')?.addEventListener('click', confirmMerge);
    $all('[data-pam-close]').forEach((btn) => btn.addEventListener('click', closeConfirmModal));

    // Authoritative role check — merge APIs are admin-only (not HOD).
    if (window.BLSAuth?.me) {
      BLSAuth.me().then((user) => {
        if (user && user.role !== 'admin') {
          const dash = BLSAuth.dashboardFor?.(user.role) || '/';
          location.replace(dash);
        }
      }).catch(() => {});
    }
  }

  window.BLSParentMerge = { init };
})();
