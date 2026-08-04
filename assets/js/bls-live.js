/* Bristol — Live page hydrators: connect dashboard pages to the API */
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const av = (name, url, size = 36) =>
    (window.BLS && typeof BLS.avatarHtml === 'function')
      ? BLS.avatarHtml(name, url, size)
      : `<div style="width:${size}px;height:${size}px;border-radius:50%;background:#1B2E6B;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;">${esc(String(name || '?').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase())}</div>`;

  const afterAvatars = (root) => {
    if (window.BLS?.hydrateAvatars) BLS.hydrateAvatars(root || document);
  };

  async function uploadAvatarFor(user, inputEl, reloadFn) {
    const file = inputEl?.files?.[0];
    if (!file || !user?.id) return;
    const data = await API.users.uploadAvatar(user.id, file);
    if (window.BLSAuth?.patchSessionUser) {
      BLSAuth.patchSessionUser({ avatarUrl: data.avatarUrl, metadata: { ...(user.metadata || {}), avatar_url: data.avatarUrl } });
    }
    BLS.toast('Photo updated');
    if (typeof reloadFn === 'function') reloadFn();
  }

  const SKIP = new Set([
    'content-library', 'announcements', 'materials', 'notifications',
  ]);

  const api = (path, opts) => {
    if (!window.API) throw new Error('API not loaded');
    return API.request(path, opts);
  };

  const fmtDate = (d) => d ? new Date(d).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
  const empty = (msg) => `<div class="cl-empty" style="padding:22px;color:#888;text-align:center;font-size:13px;">${esc(msg)}</div>`;

  function setHtml(sel, html) {
    const el = document.querySelector(sel);
    if (el) el.innerHTML = html;
  }

  function wireForm(modalId, onSubmit) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    const btn = modal.querySelector('.btn-primary, .btn-gold');
    if (!btn || btn.dataset.live) return;
    btn.dataset.live = '1';
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      try {
        await onSubmit(modal);
        BLS.closeModal(modalId);
        BLS.toast('Saved successfully');
      } catch (err) {
        BLS.toast(err.message || 'Failed', 'error');
      }
    });
  }

  function wirePdfButtons(root) {
    if (!root) return;
    root.querySelectorAll('[data-pdf]').forEach((btn) => btn.addEventListener('click', async () => {
      if (!window.BLSReports) {
        BLS.toast('Reports module not loaded — refresh the page', 'error');
        return;
      }
      const label = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<i class="ti ti-loader"></i> Generating PDF…';
      try {
        const params = {};
        const studentId = btn.getAttribute('data-student');
        if (studentId) params.studentId = studentId;
        await BLSReports.downloadPdf(btn.getAttribute('data-pdf'), params);
        BLS.toast('PDF downloaded');
      } catch (e) {
        BLS.toast(e.message || 'PDF export failed', 'error');
      } finally {
        btn.disabled = false;
        btn.innerHTML = label;
      }
    }));
  }

  function openResolvePasswordRequestModal(requestId, name, onDone) {
    const modal = document.getElementById('pr-resolve');
    if (!modal) return;
    modal.querySelector('#pr-resolve-who').textContent = `Resolving password reset for: ${name}`;
    modal.querySelector('#pr-resolve-result').innerHTML = '';
    modal.querySelector('#pr-custom-pw-row').hidden = true;
    modal.querySelector('#pr-custom-pw').value = '';
    BLS.openModal('pr-resolve');

    const resultBox = modal.querySelector('#pr-resolve-result');
    const doResolve = async (body) => {
      try {
        const res = await api(`/school/password-reset-requests/${requestId}/resolve`, { method: 'POST', body: JSON.stringify(body) });
        resultBox.innerHTML = `<div style="margin-top:4px;background:var(--surface-elevated);border:1px solid var(--border);border-radius:var(--radius-md);padding:12px 14px;">
          <div style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:.04em;margin-bottom:6px;">${res.generatedPassword ? 'New password — share with the user now' : 'Password updated'}</div>
          <code id="pr-pw-code" style="font-family:'Courier New',monospace;font-size:15px;font-weight:800;color:var(--theme-primary);word-break:break-all;">${esc(res.generatedPassword || '••••••• (set successfully)')}</code>
          ${res.generatedPassword ? `<button type="button" class="btn btn-outline btn-sm" id="pr-copy-pw" style="margin-top:10px;"><i class="ti ti-copy"></i> Copy</button>` : ''}
        </div>`;
        const copyBtn = resultBox.querySelector('#pr-copy-pw');
        if (copyBtn && res.generatedPassword) {
          copyBtn.onclick = async () => {
            try {
              await navigator.clipboard.writeText(res.generatedPassword);
              BLS.toast('Password copied');
            } catch (_) {
              BLS.toast('Could not copy', 'error');
            }
          };
        }
        BLS.toast('Request resolved');
        if (typeof onDone === 'function') onDone();
      } catch (e) {
        BLS.toast(e.message || 'Failed to resolve', 'error');
      }
    };

    modal.querySelector('#pr-gen-pw').onclick = () => doResolve({ mode: 'generate' });
    modal.querySelector('#pr-custom-pw-toggle').onclick = () => {
      modal.querySelector('#pr-custom-pw-row').hidden = !modal.querySelector('#pr-custom-pw-row').hidden;
    };
    modal.querySelector('#pr-custom-pw-apply').onclick = () => {
      const pw = modal.querySelector('#pr-custom-pw').value.trim();
      if (!pw || pw.length < 6) { BLS.toast('Password must be at least 6 characters', 'error'); return; }
      doResolve({ mode: 'custom', newPassword: pw });
    };
  }

  const TE_ICONS = {
    lesson: 'ti-upload', assignment: 'ti-clipboard-text', exam: 'ti-file-certificate',
    game: 'ti-device-gamepad-2', question: 'ti-database', attendance: 'ti-calendar-check',
    message: 'ti-message', grading: 'ti-checkbox',
  };

  function teTimelineItem(item) {
    return `<div style="display:flex;gap:10px;padding:8px 0;border-bottom:1px solid var(--border-light);">
      <i class="ti ${TE_ICONS[item.kind] || 'ti-point'}" style="color:var(--theme-primary);margin-top:2px;font-size:15px;"></i>
      <div style="flex:1;min-width:0;">
        <p style="margin:0;font-size:13px;color:var(--text);">${esc(item.label)}</p>
        <span style="font-size:11px;color:var(--text-muted);">${fmtDate(item.date)}</span>
      </div>
    </div>`;
  }

  async function openTeacherEngagementDetail(teacherId, fullName) {
    let modal = document.getElementById('te-detail-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.className = 'modal-overlay';
      modal.id = 'te-detail-modal';
      document.body.appendChild(modal);
    }
    modal.innerHTML = `
      <div class="modal" style="max-width:640px;">
        <div class="modal-header"><h3>${esc(fullName)} — سجل النشاط بالتفصيل</h3>
          <button class="modal-close" type="button" data-close><i class="ti ti-x"></i></button></div>
        <div class="modal-body" style="max-height:70vh;overflow:auto;"><p class="bls-loading">Loading…</p></div>
      </div>`;
    modal.style.display = 'flex';
    modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { modal.style.display = 'none'; }));

    try {
      const data = await api(`/school/reports/teacher-engagement/${teacherId}`);
      const body = modal.querySelector('.modal-body');
      const counts = [
        { label: 'مواد مرفوعة', value: data.lessons.length },
        { label: 'واجبات', value: data.assignments.length },
        { label: 'امتحانات', value: data.exams.length },
        { label: 'ألعاب تعليمية', value: data.games.length },
        { label: 'بنك أسئلة', value: data.questionBank.length },
        { label: 'جلسات حضور', value: data.attendanceSessions.length },
        { label: 'رسائل مُرسلة', value: data.messages.length },
        { label: 'تصحيح واجبات', value: data.gradedSubmissions.length },
      ];
      body.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:18px;">
          ${counts.map((c) => `<div style="text-align:center;background:var(--surface-elevated);border-radius:8px;padding:10px 4px;">
            <div style="font-size:18px;font-weight:700;color:var(--theme-primary);">${c.value}</div>
            <div style="font-size:10px;color:var(--text-muted);">${esc(c.label)}</div></div>`).join('')}
        </div>
        <h5 style="margin:0 0 6px;font-size:13px;color:var(--text);">آخر الأنشطة (الرفع والتحديثات)</h5>
        ${data.timeline.length ? data.timeline.map(teTimelineItem).join('') : empty('لا يوجد نشاط مسجل بعد لهذا المعلم')}
      `;
    } catch (e) {
      modal.querySelector('.modal-body').innerHTML = `<p style="color:#c44;padding:12px;">${esc(e.message)}</p>`;
    }
  }

  async function renderTeacherEngagementTable(days) {
    const tbody = document.querySelector('#te-table tbody');
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="11" style="padding:20px;color:#888;">Loading…</td></tr>`;
    try {
      const { teachers } = await api(`/school/reports/teacher-engagement?days=${days}`);
      if (!teachers.length) {
        tbody.innerHTML = `<tr><td colspan="11" style="padding:20px;color:#888;">No teachers found.</td></tr>`;
        return;
      }
      tbody.innerHTML = teachers.map((t) => {
        const barColor = t.participationRate >= 60 ? '#2E7D52' : t.participationRate >= 30 ? '#C9A84C' : '#C44';
        const lastActive = t.lastActivityAt ? fmtDate(t.lastActivityAt) : 'لم ينشط بعد';
        return `<tr>
          <td>${esc(t.fullName)}<br><span style="font-size:11px;color:var(--text-muted);">${esc(t.email || '')}</span></td>
          <td>
            <div style="display:flex;align-items:center;gap:6px;">
              <div style="width:60px;height:6px;border-radius:4px;background:var(--border);overflow:hidden;">
                <div style="width:${t.participationRate}%;height:100%;background:${barColor};"></div>
              </div>
              <span style="font-size:12px;font-weight:700;">${t.participationRate}%</span>
            </div>
          </td>
          <td class="hide-mobile">${t.lessons}</td>
          <td class="hide-mobile">${t.assignments}</td>
          <td class="hide-mobile">${t.examsPublished}/${t.exams}</td>
          <td class="hide-mobile">${t.gamesPublished}/${t.games}</td>
          <td class="hide-mobile">${t.questionBank}</td>
          <td class="hide-mobile">${t.attendanceDays}</td>
          <td class="hide-mobile">${t.messages}</td>
          <td>${lastActive}</td>
          <td><button class="btn btn-outline btn-sm" data-te-detail="${t.id}" data-te-name="${esc(t.fullName)}" title="التفاصيل الكاملة"><i class="ti ti-eye"></i></button></td>
        </tr>`;
      }).join('');
      tbody.querySelectorAll('[data-te-detail]').forEach((btn) => btn.addEventListener('click', () => {
        openTeacherEngagementDetail(btn.getAttribute('data-te-detail'), btn.getAttribute('data-te-name'));
      }));
    } catch (e) {
      tbody.innerHTML = `<tr><td colspan="11" style="padding:20px;color:#c44;">${esc(e.message)}</td></tr>`;
    }
  }

  function parentReload() {
    const page = document.body.dataset.blsPage;
    if (page && window.BLSPages) BLSPages.hydrate('parent', page);
  }

  async function parentChildCtx() {
    if (!window.BLSParentChild) {
      const d = await api('/dashboard');
      const children = d.children || [];
      return { children, child: children[0] || null };
    }
    return BLSParentChild.getActiveChild(parentReload);
  }

  function parentNotifNavigate(rawUrl, body, children) {
    let dest = (rawUrl || 'parent-notifications.html').replace(/^\//, '');
    let cid = null;
    try {
      const u = new URL(rawUrl || dest, location.origin);
      cid = u.searchParams.get('child');
      dest = u.pathname.replace(/^\//, '') + u.search;
    } catch (_) {}
    if (!cid && body) {
      const m = String(body).match(/^([^:]+):\s*/);
      if (m) {
        const name = m[1].trim().toLowerCase();
        const hit = (children || []).find((c) => {
          const fn = (c.fullName || '').trim().toLowerCase();
          return fn === name || fn.startsWith(name) || name.startsWith(fn);
        });
        cid = hit?.id || null;
      }
    }
    if (cid && window.BLSParentChild) {
      BLSParentChild.setSelected(cid);
      const child = (children || []).find((c) => c.id === cid);
      if (child && window.BLS?.toast) BLS.toast(`Viewing: ${child.fullName}`);
      if (!dest.includes('child=')) {
        dest += (dest.includes('?') ? '&' : '?') + `child=${encodeURIComponent(cid)}`;
      }
    }
    location.href = dest;
  }

  const LOADERS = {
    'student:dashboard': async () => {
      const d = await api('/dashboard');
      const u = d.user || {};
      const s = d.stats || {};
      const wb = document.querySelector('.welcome-bar');
      if (wb) {
        wb.querySelector('h3').textContent = `Good morning, ${u.fullName || 'Student'}`;
        wb.querySelector('p').textContent = `You have ${s.pendingAssignments || 0} pending assignments and ${s.upcomingExams || 0} exam(s) upcoming`;
        const stats = wb.querySelectorAll('.w-stat h4');
        if (stats[0]) stats[0].textContent = s.averageScore != null ? `${s.averageScore}%` : '—';
        if (stats[1]) stats[1].textContent = s.lessons || 0;
        if (stats[2]) stats[2].textContent = s.pendingAssignments || 0;
      }
      const cards = document.querySelectorAll('.stats-row .stat-card h4');
      if (cards[0]) cards[0].textContent = s.lessons || 0;
      if (cards[1]) cards[1].textContent = s.pendingAssignments || 0;
      if (cards[2]) cards[2].textContent = s.upcomingExams || 0;
      if (cards[3]) cards[3].textContent = s.averageScore != null ? `${s.averageScore}%` : '—';

      const sec = document.querySelector('.grid-2 .sec-card');
      const listCard = document.querySelector('.grid-2 .sec-card:first-child');
      if (listCard) {
        const lessons = d.recentLessons || [];
        listCard.innerHTML = `<div class="sec-header"><h4>Recent Content</h4><a class="link" href="student-materials.html">View all</a></div>` +
          (lessons.length
            ? lessons.slice(0, 3).map((l) =>
              `<div class="list-item" onclick="location.href='student-materials.html'"><div class="li-icon" style="background:#E8F0FF;color:#1B2E6B;"><i class="ti ti-file"></i></div><div class="li-info"><h5>${esc(l.title)}</h5><p>${esc(l.teacherName || '')}</p></div></div>`
            ).join('')
            : `<p style="padding:16px;color:#888;font-size:13px;">No content yet. Check back when your teacher uploads materials.</p>`);
      }
      const prog = document.querySelector('.grid-2 .sec-card:last-child');
      if (prog) {
        const grades = d.recentGrades || [];
        prog.innerHTML = `<div class="sec-header"><h4>Course Progress</h4><a class="link" href="student-grades.html">Details</a></div>` +
          (grades.length
            ? grades.map((g) =>
              `<div class="prog-item"><div class="pt"><h5>${esc(g.subject || g.title)}</h5><span>${g.score != null ? g.score + '%' : esc(g.gradeLetter || '—')}</span></div><div class="prog-bar"><div class="prog-fill" style="width:${Number(g.score) || 0}%;background:#1B2E6B;"></div></div></div>`
            ).join('')
            : `<p style="padding:16px;color:#888;font-size:13px;">No grades recorded yet.</p>`);
      }

      // Points / gamification widget
      try {
        const pts = await api('/points/me');
        let box = document.getElementById('student-points-widget');
        if (!box) {
          const content = document.querySelector('.content');
          if (content) {
            box = document.createElement('div');
            box.id = 'student-points-widget';
            box.className = 'grid-2';
            box.style.marginTop = '16px';
            content.appendChild(box);
          }
        }
        if (box) {
          const top = (pts.topStudents || []).slice(0, 5);
          const next = pts.nextTier || {};
          const classLabel = pts.scope?.grade || '';
          const rankScope = classLabel ? `in class (${classLabel})` : 'in your class';
          box.innerHTML = `
            <div class="sec-card">
              <div class="sec-header"><h4>My Progress</h4><span class="tier-badge" style="background:${esc(pts.tierColor || '#888')};color:#fff;padding:4px 10px;border-radius:8px;font-weight:700;font-size:12px;">Tier ${esc(pts.tier || '—')}</span></div>
              <div style="padding:16px;">
                <p style="font-size:28px;font-weight:700;color:#1B2E6B;margin:0;">${Math.round(pts.totalPoints || 0)} <span style="font-size:13px;font-weight:500;color:#888;">points</span></p>
                <p style="font-size:13px;color:#666;margin:8px 0;">Rank #${pts.rank || '—'} of ${pts.totalStudents || '—'} ${esc(rankScope)}</p>
                <p style="font-size:12px;color:#2E7D52;margin:0;">${esc(next.progressLabel || 'Keep earning points!')}</p>
                <p style="font-size:11px;color:#888;margin-top:10px;">${esc(pts.breakdownLabel || '')}</p>
              </div>
            </div>
            <div class="sec-card">
              <div class="sec-header"><h4>Top in Class</h4></div>
              ${top.length ? top.map((s, i) => `
                <div class="list-item" style="gap:10px;">
                  <span style="width:20px;font-weight:700;color:#888;">${i + 1}</span>
                  ${av(s.fullName, s.avatarUrl, 32)}
                  <div class="li-info"><h5>${esc(s.fullName)}</h5><p>${Math.round(s.totalPoints)} pts · Tier ${esc(s.tier)}</p></div>
                </div>`).join('') : `<p style="padding:16px;color:#888;font-size:13px;">Be the first on the board — log in daily and complete work!</p>`}
            </div>`;
          afterAvatars(box);
        }
      } catch (_) { /* points optional */ }
    },

    'teacher:leaderboard': async () => {
      const limitEl = document.getElementById('lb-limit');
      const searchEl = document.getElementById('lb-search');
      const body = document.getElementById('lb-body');
      const meta = document.getElementById('lb-meta');
      if (!body) return;

      const load = async () => {
        const limit = limitEl?.value || 25;
        const data = await api(`/points/leaderboard?limit=${limit}`);
        let rows = data.students || [];
        const q = (searchEl?.value || '').trim().toLowerCase();
        if (q) rows = rows.filter((s) => (s.fullName || '').toLowerCase().includes(q));
        if (meta) {
          const scopeNote = data.scope?.type === 'per-class'
            ? ' · rank/tier within each class'
            : (data.scope?.grade ? ` · class ${data.scope.grade}` : '');
          meta.textContent = `${data.total || rows.length} students · ${data.strategy || 'percentile'} tiers${scopeNote}`;
        }
        if (!rows.length) {
          body.innerHTML = `<tr><td colspan="5">${empty('No students with points yet.')}</td></tr>`;
          return;
        }
        body.innerHTML = rows.map((s) => `
          <tr class="lb-row" data-id="${esc(s.studentId)}">
            <td><strong>${s.rank}</strong></td>
            <td><div style="display:flex;align-items:center;gap:10px;">${av(s.fullName, s.avatarUrl, 36)}<div><strong>${esc(s.fullName)}</strong><div class="lb-breakdown hide-mobile">${esc(s.grade || s.studentCode || '')}</div></div></div></td>
            <td><span class="tier-badge" style="background:${esc(s.tierColor || '#888')};color:#fff;padding:4px 10px;border-radius:8px;font-weight:700;font-size:12px;">${esc(s.tier)}</span></td>
            <td><strong>${Math.round(s.totalPoints)}</strong></td>
            <td class="hide-mobile" style="font-size:12px;color:#666;">${esc(s.breakdownLabel || '—')}</td>
          </tr>
          <tr class="lb-row-detail"><td colspan="5" style="font-size:12px;color:#555;background:#FAFBFF;padding:8px 16px;">${esc(s.breakdownLabel || 'No breakdown')}${s.grade ? ` · ${esc(s.grade)}` : ''}</td></tr>
        `).join('');
        body.querySelectorAll('tr.lb-row').forEach((tr) => {
          tr.addEventListener('click', () => {
            const next = tr.nextElementSibling;
            if (next && next.classList.contains('lb-row-detail')) {
              next.style.display = next.style.display === 'table-row' ? 'none' : 'table-row';
            }
          });
        });
        body.querySelectorAll('tr.lb-row-detail').forEach((tr) => { tr.style.display = 'none'; });
        afterAvatars(body);
      };

      if (limitEl && !limitEl.dataset.live) {
        limitEl.dataset.live = '1';
        limitEl.addEventListener('change', load);
      }
      if (searchEl && !searchEl.dataset.live) {
        searchEl.dataset.live = '1';
        searchEl.addEventListener('input', () => load());
      }
      await load();
    },

    'student:assignments': async () => {
      const { assignments } = await api('/school/assignments');
      const grid = document.querySelector('.assign-grid');
      if (!grid) return;
      if (!assignments.length) { grid.innerHTML = empty('No assignments yet.'); return; }
      grid.innerHTML = assignments.map((a) => {
        const st = a.studentStatus || 'pending';
        const tag = st === 'graded' ? 'tag-done' : st === 'submitted' ? 'tag-info' : 'tag-due';
        const label = st === 'graded' ? 'Graded' : st === 'submitted' ? 'Submitted' : 'Pending';
        const typeTag = a.attachmentUrl
          ? '<span class="tag tag-info" style="margin-left:6px;">PDF Worksheet</span>'
          : '<span class="tag" style="margin-left:6px;">Written</span>';
        const pdfBtn = a.attachmentUrl
          ? `<button class="btn btn-outline btn-sm" data-file="${esc(a.attachmentUrl)}" data-fname="${esc(a.attachmentName || 'worksheet.pdf')}"><i class="ti ti-file-type-pdf"></i> ${esc(a.attachmentName || 'Download Worksheet')}</button>`
          : '';
        const submitLabel = a.attachmentUrl ? 'Submit Completed Work' : 'Submit Answer';
        return `<div class="assign-card" data-status="${st}"><h5>${esc(a.title)}</h5><div class="meta">${esc(a.grade || '')} • ${esc(a.teacherName || '')}</div><div class="due"><i class="ti ti-clock"></i> Due: ${fmtDate(a.dueDate)}</div><span class="tag ${tag}">${label}</span>${typeTag}${a.description ? `<p style="font-size:12px;color:#666;margin-top:8px;">${esc(a.description)}</p>` : ''}${pdfBtn ? `<div class="mt-md">${pdfBtn}</div>` : ''}${st === 'pending' ? `<div class="mt-md"><button class="btn btn-primary btn-sm" data-submit="${a.id}"><i class="ti ti-upload"></i> ${submitLabel}</button></div>` : ''}</div>`;
      }).join('');
      grid.querySelectorAll('[data-file]').forEach((btn) => btn.addEventListener('click', () =>
        BLSAuth.openFile(btn.getAttribute('data-file'), btn.getAttribute('data-fname')).catch((e) => BLS.toast(e.message, 'error'))
      ));
      grid.querySelectorAll('[data-submit]').forEach((btn) => btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-submit');
        const assignment = assignments.find((x) => x.id === id);
        if (!assignment) return;
        if (!window.BLSAssignUI) { BLS.toast('Assignment module not loaded', 'error'); return; }
        BLSAssignUI.openStudentSubmit(assignment, () => LOADERS['student:assignments']());
      }));
      if (window.BLSDashboard) BLSDashboard.initFilters('#assign-filters', '.assign-card');
    },

    'student:grades': async () => {
      const { grades } = await api('/school/grades');
      const tbody = document.querySelector('.data-table tbody');
      if (!tbody) return;
      if (!grades.length) {
        tbody.innerHTML = `<tr><td colspan="4">${empty('No grades yet.')}</td></tr>`;
        const wb = document.querySelector('.welcome-bar h3');
        if (wb) wb.textContent = 'No grades recorded yet';
        return;
      }
      tbody.innerHTML = grades.map((g) =>
        `<tr><td><strong>${esc(g.title)}</strong>${g.subject ? `<br><span style="font-size:11px;color:#888;">${esc(g.subject)}</span>` : ''}</td><td class="hide-mobile">${esc(g.type)}</td><td>${g.score != null ? g.score + '%' : '—'}</td><td><span class="tag tag-done">${esc(g.gradeLetter || '—')}</span></td></tr>`
      ).join('');
      const scored = grades.filter((g) => g.score != null);
      const avg = scored.length
        ? Math.round(scored.reduce((s, g) => s + (Number(g.score) || 0), 0) / scored.length)
        : null;
      const wb = document.querySelector('.welcome-bar h3');
      if (wb) wb.textContent = avg != null ? `Overall Average: ${avg}%` : 'Grades recorded';
      const hdr = document.querySelector('.sec-header');
      if (hdr) wirePdfButtons(hdr);
    },

    'student:exams': async () => {
      const { exams } = await api('/school/exams');
      const box = document.querySelector('.sec-card');
      if (!box) return;
      if (!exams.length) {
        box.innerHTML = `<div class="sec-header"><h4>Online Exams — امتحانات أونلاين</h4></div>${empty('No online exams available. Your teacher will publish exams here.')}`;
        return;
      }
      const html = `<div class="sec-header"><h4>Online Exams — امتحانات أونلاين</h4><p style="font-size:12px;color:#888;">Answer questions directly in the browser</p></div>` +
        exams.map((e) => {
        const done = e.attemptStatus && e.attemptStatus !== 'in_progress';
        const score = e.attemptScore != null ? `Score: ${e.attemptScore}` : (e.studentScore != null ? `Score: ${e.studentScore}` : '');
        return `<div class="list-item"><div class="li-icon" style="background:#FFF3E0;color:#BA7517;"><i class="ti ti-clipboard-check"></i></div>
          <div class="li-info"><h5>${esc(e.title)}</h5><p>${esc(e.grade || '')} • ${e.questionCount || 0} questions • ${esc(e.teacherName || '')}${e.durationMin ? ` • ${e.durationMin} min` : ''}</p></div>
          ${done ? `<span class="tag tag-done">${esc(score || 'Submitted')}</span>` : `<button class="btn btn-primary btn-sm" data-take="${e.id}"><i class="ti ti-pencil"></i> Start Exam</button>`}
        </div>`;
      }).join('');
      box.innerHTML = html;
      box.querySelectorAll('[data-take]').forEach((btn) => btn.addEventListener('click', () => {
        if (!window.BLSExamUI) { BLS.toast('Exam module not loaded', 'error'); return; }
        BLSExamUI.openStudentExam(btn.getAttribute('data-take'), () => LOADERS['student:exams']());
      }));
    },

    'student:attendance': async () => {
      const [{ records }, { summary }] = await Promise.all([
        api('/school/attendance'),
        api('/school/attendance/summary'),
      ]);
      const stats = document.querySelectorAll('.stats-row .stat-card h4');
      if (summary && stats.length >= 4) {
        stats[0].textContent = `${summary.rate}%`;
        stats[1].textContent = summary.present ?? 0;
        stats[2].textContent = summary.absent ?? 0;
        stats[3].textContent = summary.late ?? 0;
      }
      const chart = document.getElementById('att-chart');
      if (chart && summary) {
        chart.innerHTML = `<div style="padding:16px;text-align:center;"><h4 style="font-size:28px;color:#1B2E6B;">${summary.rate}%</h4><p style="color:#888;font-size:12px;">Attendance rate • ${summary.present + (summary.late || 0)} attended (present+late) / ${summary.total} days</p></div>`;
      }
      const absentCard = document.querySelector('.grid-2 .sec-card:nth-child(2)');
      if (absentCard) {
        const absentRows = records.filter((r) => r.status === 'absent' || r.status === 'late');
        const body = absentRows.length
          ? absentRows.map((r) => {
            const tag = r.status === 'late' ? 'tag-late' : 'absent';
            const label = r.status === 'late' ? 'Late' : 'Absent';
            const icon = r.status === 'late' ? 'ti-clock' : 'ti-x';
            const bg = r.status === 'late' ? '#FFF3E0;color:#BA7517' : '#FFE8E8;color:#E24B4A';
            return `<div class="list-item"><div class="li-icon" style="background:${bg};"><i class="ti ${icon}"></i></div><div class="li-info"><h5>${fmtDate(r.date)}</h5><p>${esc(r.status)}</p></div><span class="tag ${tag}">${label}</span></div>`;
          }).join('')
          : `<div style="padding:20px;color:#888;font-size:13px;">No absences or late arrivals recorded.</div>`;
        const hdr = absentCard.querySelector('.sec-header');
        absentCard.innerHTML = hdr ? hdr.outerHTML + body : body;
      }
      const tbody = document.querySelector('.data-table tbody');
      if (tbody) {
        tbody.innerHTML = records.length ? records.map((r) =>
          `<tr><td>${fmtDate(r.date)}</td><td class="hide-mobile">${esc(r.status)}</td><td><span class="status-badge s-active">${esc(r.status)}</span></td></tr>`
        ).join('') : `<tr><td colspan="3">${empty('No attendance records.')}</td></tr>`;
      }
    },

    'student:messages': async () => {
      const [{ messages }, { contacts }] = await Promise.all([
        api('/school/messages'),
        api('/school/messages/contacts'),
      ]);
      const layout = document.querySelector('.msg-layout');
      if (!layout) return;
      layout.innerHTML = `
        <div class="msg-list" id="msg-list"></div>
        <div class="msg-detail" id="msg-detail">${empty('Select a message')}</div>
        <div class="msg-compose" style="padding:12px;border-top:1px solid #eee;">
          <h5 style="font-size:13px;margin-bottom:8px;">New message</h5>
          <select class="form-control" id="msg-to" style="margin-bottom:8px;">
            <option value="">Select recipient…</option>
            ${contacts.map((c) => `<option value="${esc(c.id)}">${esc(c.fullName)} (${esc(c.role)})</option>`).join('')}
          </select>
          <input class="form-control" id="msg-subject" placeholder="Subject" style="margin-bottom:8px;"/>
          <textarea class="form-control" id="msg-body-new" rows="3" placeholder="Message…"></textarea>
          <input type="file" class="form-control" id="msg-file" style="margin-top:8px;" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.txt"/>
          <button class="btn btn-primary btn-sm mt-md" id="msg-send">Send</button>
        </div>`;
      const listEl = document.getElementById('msg-list');
      const detailEl = document.getElementById('msg-detail');
      if (!messages.length) {
        listEl.innerHTML = empty('No messages.');
      } else {
        listEl.innerHTML = messages.map((m) =>
          `<div class="msg-item${m.read ? '' : ' unread'}" data-id="${m.id}" data-from="${esc(m.senderId)}" style="display:flex;gap:10px;align-items:flex-start;">
            ${av(m.senderName, m.senderAvatar, 36)}
            <div style="min-width:0;flex:1;"><h5 style="font-size:13px;font-weight:700;">${esc(m.senderName)}</h5><p style="font-size:11px;color:#888;">${esc(m.subject)}</p><span style="font-size:10px;color:#AAA;">${fmtDate(m.createdAt)}</span></div>
          </div>`
        ).join('');
        afterAvatars(listEl);
        listEl.querySelectorAll('.msg-item').forEach((item) => item.addEventListener('click', async () => {
          const m = messages.find((x) => x.id === item.getAttribute('data-id'));
          if (!m) return;
          const attach = m.attachmentUrl
            ? `<div style="margin-top:10px;"><button type="button" class="btn btn-outline btn-sm" data-msg-file="${esc(m.attachmentUrl)}" data-msg-fname="${esc(m.attachmentName || 'attachment')}"><i class="ti ti-paperclip"></i> ${esc(m.attachmentName || 'Attachment')}</button></div>`
            : '';
          detailEl.innerHTML = `
            <div class="msg-detail-header" style="display:flex;gap:12px;align-items:center;">
              ${av(m.senderName, m.senderAvatar, 44)}
              <div><h4>${esc(m.senderName)}</h4><p class="text-muted" style="font-size:12px;">${esc(m.subject)} • ${fmtDate(m.createdAt)}</p></div>
            </div>
            <div class="msg-bubble">${esc(m.body || '')}</div>
            ${attach}
            <div class="mt-md"><textarea class="form-control" id="msg-reply" rows="2" placeholder="Type your reply…"></textarea>
            <input type="file" class="form-control" id="msg-reply-file" style="margin-top:8px;" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.txt"/>
            <button class="btn btn-primary btn-sm mt-md" id="msg-reply-btn">Send Reply</button></div>`;
          afterAvatars(detailEl);
          detailEl.querySelector('[data-msg-file]')?.addEventListener('click', async (ev) => {
            const btn = ev.currentTarget;
            try {
              await BLSAuth.openFile(btn.getAttribute('data-msg-file'), btn.getAttribute('data-msg-fname'));
            } catch (e) {
              BLS.toast(e.message || 'Could not open attachment', 'error');
            }
          });
          if (!m.read) await api(`/school/messages/${m.id}/read`, { method: 'PATCH' });
          document.getElementById('msg-reply-btn')?.addEventListener('click', async () => {
            const body = document.getElementById('msg-reply')?.value?.trim();
            const file = document.getElementById('msg-reply-file')?.files?.[0];
            if (!body && !file) return;
            const btn = document.getElementById('msg-reply-btn');
            if (btn) btn.disabled = true;
            try {
              if (file && window.API?.school?.messages?.sendWithFile) {
                await API.school.messages.sendWithFile(file, { recipientId: m.senderId, subject: `Re: ${m.subject}`, body: body || '' });
              } else {
                await api('/school/messages', { method: 'POST', body: JSON.stringify({ recipientId: m.senderId, subject: `Re: ${m.subject}`, body }) });
              }
              BLS.toast('Message sent');
              LOADERS['student:messages']();
            } catch (e) {
              BLS.toast(e.message || 'Could not send reply', 'error');
            } finally {
              if (btn) btn.disabled = false;
            }
          });
        }));
      }
      document.getElementById('msg-send')?.addEventListener('click', async () => {
        const recipientId = document.getElementById('msg-to')?.value;
        const subject = document.getElementById('msg-subject')?.value?.trim();
        const body = document.getElementById('msg-body-new')?.value?.trim();
        const file = document.getElementById('msg-file')?.files?.[0];
        if (!recipientId || !subject) { BLS.toast('Recipient and subject required', 'error'); return; }
        const btn = document.getElementById('msg-send');
        if (btn) btn.disabled = true;
        try {
          if (file && window.API?.school?.messages?.sendWithFile) {
            await API.school.messages.sendWithFile(file, { recipientId, subject, body: body || '' });
          } else {
            await api('/school/messages', { method: 'POST', body: JSON.stringify({ recipientId, subject, body }) });
          }
          BLS.toast('Message sent');
          LOADERS['student:messages']();
        } catch (e) {
          BLS.toast(e.message || 'Could not send message', 'error');
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    },

    'student:settings': async () => {
      const pwdBtn = document.getElementById('pwd-update');
      if (pwdBtn && !pwdBtn.dataset.live) {
        pwdBtn.dataset.live = '1';
        pwdBtn.addEventListener('click', async () => {
          const inputs = document.querySelectorAll('input[type=password]');
          const [cur, neu, conf] = inputs;
          if (!neu?.value || neu.value !== conf?.value) { BLS.toast('Passwords do not match', 'error'); return; }
          pwdBtn.disabled = true;
          try {
            await api('/auth/profile', { method: 'PATCH', body: JSON.stringify({ currentPassword: cur?.value, newPassword: neu.value }) });
            BLS.toast('Password updated');
            if (cur) cur.value = '';
            if (neu) neu.value = '';
            if (conf) conf.value = '';
          } catch (e) {
            BLS.toast(e.message || 'Could not update password', 'error');
          } finally {
            pwdBtn.disabled = false;
          }
        });
      }
      const themeSel = document.getElementById('pref-theme');
      const saveBtn = document.getElementById('pref-save');
      if (saveBtn && !saveBtn.dataset.live) {
        saveBtn.dataset.live = '1';
        const load = () => {
          try { return JSON.parse(localStorage.getItem('bls_prefs') || '{}'); } catch { return {}; }
        };
        const prefs = load();
        if (themeSel && prefs.theme) themeSel.value = prefs.theme;
        saveBtn.addEventListener('click', () => {
          const next = { theme: themeSel?.value || 'light' };
          localStorage.setItem('bls_prefs', JSON.stringify(next));
          if (window.BLSApp?.applyPrefs) BLSApp.applyPrefs(next);
          BLS.toast('Theme saved');
        });
      }
    },

    'student:profile': async () => {
      const data = await api('/auth/me');
      const user = data.user || {};
      const guardians = data.guardians || [];
      const classes = data.classes || [];
      const initials = (user.fullName || '?').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
      const gradeLabel = user.metadata?.grade || '—';
      const enrolled = user.createdAt ? fmtDate(user.createdAt) : '—';
      const homeroom = classes.length
        ? classes.map((c) => c.name + (c.termName ? ` (${c.termName})` : '')).join(', ')
        : '—';

      const studentBody = document.getElementById('student-info-body');
      if (studentBody) {
        studentBody.innerHTML = `
          <div style="display:flex;align-items:center;gap:16px;margin-bottom:20px;">
            ${av(user.fullName, user.avatarUrl, 64)}
            <div>
              <h4>${esc(user.fullName)}</h4>
              <p class="text-muted">${esc(user.studentCode || user.username || '')}</p>
              <span class="grade-badge">${esc(gradeLabel)}</span>
            </div>
          </div>
          <div style="margin-bottom:16px;">
            <label class="btn btn-outline btn-sm" style="cursor:pointer;">
              <i class="ti ti-camera"></i> Change photo
              <input type="file" id="avatar-file" accept="image/png,image/jpeg,image/webp" style="display:none;"/>
            </label>
          </div>
          <p style="font-size:13px;margin-bottom:8px;"><strong>Username:</strong> ${esc(user.username || '—')}</p>
          <p style="font-size:13px;margin-bottom:8px;"><strong>Email:</strong> ${esc(user.email || '—')}</p>
          <p style="font-size:13px;margin-bottom:8px;"><strong>Phone:</strong> ${esc(user.phone || '—')}</p>
          <p style="font-size:13px;margin-bottom:8px;"><strong>Status:</strong> ${esc(user.status || '—')}</p>
          <p style="font-size:13px;margin-bottom:8px;"><strong>Registered:</strong> ${esc(enrolled)}</p>
          <p style="font-size:13px;"><strong>Class:</strong> ${esc(homeroom)}</p>`;
        afterAvatars(studentBody);
        const avInput = document.getElementById('avatar-file');
        if (avInput) {
          avInput.onchange = async () => {
            try { await uploadAvatarFor(user, avInput, () => LOADERS['student:profile']()); }
            catch (e) { BLS.toast(e.message || 'Upload failed', 'error'); }
          };
        }
      }

      const guardianBody = document.getElementById('guardian-info-body');
      if (guardianBody) {
        if (!guardians.length) {
          guardianBody.innerHTML = '<p style="font-size:13px;color:#888;">No guardian linked to this account yet.</p>';
        } else {
          guardianBody.innerHTML = guardians.map((g) => `
            <div style="margin-bottom:${guardians.length > 1 ? '16px' : '0'};padding-bottom:${guardians.length > 1 ? '12px' : '0'};border-bottom:${guardians.length > 1 ? '1px solid #EEE' : 'none'};">
              <p style="font-size:13px;margin-bottom:8px;"><strong>Name:</strong> ${esc(g.fullName)}</p>
              <p style="font-size:13px;margin-bottom:8px;"><strong>Relationship:</strong> ${esc(g.relationship || 'Guardian')}</p>
              <p style="font-size:13px;margin-bottom:8px;"><strong>Phone:</strong> ${esc(g.phone || '—')}</p>
              <p style="font-size:13px;"><strong>Email:</strong> ${esc(g.email || '—')}</p>
            </div>`).join('');
        }
      }

      const phoneInput = document.getElementById('profile-phone');
      if (phoneInput) phoneInput.value = user.phone || '';

      const saveBtn = document.getElementById('profile-save-btn');
      if (saveBtn && !saveBtn.dataset.live) {
        saveBtn.dataset.live = '1';
        saveBtn.onclick = async (e) => {
          e.preventDefault();
          const phone = phoneInput?.value?.trim();
          await api('/auth/profile', { method: 'PATCH', body: JSON.stringify({ phone }) });
          BLS.closeModal('edit-profile');
          BLS.toast('Profile updated');
          LOADERS['student:profile']();
        };
      }
    },

    'teacher:profile': async () => {
      const data = await api('/auth/me');
      const user = data.user || {};
      const courses = data.classes || [];
      const initials = (user.fullName || '?').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
      const body = document.getElementById('teacher-profile-body');
      if (body) {
        body.innerHTML = `
          <div style="display:flex;gap:16px;align-items:center;margin-bottom:20px;">
            ${av(user.fullName, user.avatarUrl, 64)}
            <div><h4>${esc(user.fullName)}</h4><p class="text-muted">${esc(user.metadata?.department || user.email || '')}</p><span class="role-badge">TEACHER</span></div>
          </div>
          <div style="margin-bottom:16px;">
            <label class="btn btn-outline btn-sm" style="cursor:pointer;">
              <i class="ti ti-camera"></i> Change photo
              <input type="file" id="teacher-avatar-file" accept="image/png,image/jpeg,image/webp" style="display:none;"/>
            </label>
          </div>
          <p style="font-size:13px;margin-bottom:8px;"><strong>Email:</strong> ${esc(user.email || '—')}</p>
          <p style="font-size:13px;margin-bottom:8px;"><strong>Phone:</strong> ${esc(user.phone || '—')}</p>
          <p style="font-size:13px;"><strong>Classes:</strong> ${courses.length ? courses.map((c) => esc(c.name)).join(', ') : '—'}</p>`;
      }
      const phoneInput = document.getElementById('teacher-profile-phone');
      if (phoneInput) phoneInput.value = user.phone || '';
      afterAvatars(body);
      const avInput = document.getElementById('teacher-avatar-file');
      if (avInput) {
        avInput.onchange = async () => {
          try { await uploadAvatarFor(user, avInput, () => LOADERS['teacher:profile']()); }
          catch (e) { BLS.toast(e.message || 'Upload failed', 'error'); }
        };
      }
      const saveBtn = document.getElementById('teacher-profile-save');
      if (saveBtn && !saveBtn.dataset.live) {
        saveBtn.dataset.live = '1';
        saveBtn.onclick = async (e) => {
          e.preventDefault();
          await api('/auth/profile', { method: 'PATCH', body: JSON.stringify({ phone: phoneInput?.value?.trim() }) });
          BLS.closeModal('edit-teacher');
          BLS.toast('Profile updated');
          LOADERS['teacher:profile']();
        };
      }
    },

    'parent:profile': async () => {
      const data = await api('/auth/me');
      const user = data.user || {};
      const children = data.children || [];
      const body = document.getElementById('parent-profile-body');
      if (body) {
        const childLabel = children.length
          ? `Parent of ${children.map((c) => c.fullName).join(' & ')}`
          : 'Parent account';
        body.innerHTML = `
          <div style="display:flex;gap:16px;align-items:center;margin-bottom:20px;">
            ${av(user.fullName, user.avatarUrl, 64)}
            <div><h4>${esc(user.fullName)}</h4><p class="text-muted">${esc(childLabel)}</p></div>
          </div>
          <div style="margin-bottom:16px;">
            <label class="btn btn-outline btn-sm" style="cursor:pointer;">
              <i class="ti ti-camera"></i> Change photo
              <input type="file" id="parent-avatar-file" accept="image/png,image/jpeg,image/webp" style="display:none;"/>
            </label>
          </div>
          <p style="font-size:13px;margin-bottom:8px;"><strong>Email:</strong> ${esc(user.email || '—')}</p>
          <p style="font-size:13px;margin-bottom:8px;"><strong>Phone:</strong> ${esc(user.phone || '—')}</p>
          <p style="font-size:13px;"><strong>Address:</strong> ${esc(user.metadata?.address || '—')}</p>`;
        afterAvatars(body);
        const avInput = document.getElementById('parent-avatar-file');
        if (avInput) {
          avInput.onchange = async () => {
            try { await uploadAvatarFor(user, avInput, () => LOADERS['parent:profile']()); }
            catch (e) { BLS.toast(e.message || 'Upload failed', 'error'); }
          };
        }
      }
      const phoneInput = document.getElementById('parent-profile-phone');
      const addrInput = document.getElementById('parent-profile-address');
      if (phoneInput) phoneInput.value = user.phone || '';
      if (addrInput) addrInput.value = user.metadata?.address || '';
      const saveBtn = document.getElementById('parent-profile-save');
      if (saveBtn && !saveBtn.dataset.live) {
        saveBtn.dataset.live = '1';
        saveBtn.onclick = async (e) => {
          e.preventDefault();
          await api('/auth/profile', {
            method: 'PATCH',
            body: JSON.stringify({
              phone: phoneInput?.value?.trim(),
              metadata: { address: addrInput?.value?.trim() || '' },
            }),
          });
          BLS.closeModal('edit-parent');
          BLS.toast('Profile updated');
          LOADERS['parent:profile']();
        };
      }
    },

    'teacher:dashboard': async () => {
      const d = await api('/dashboard');
      const s = d.stats || {};
      document.querySelectorAll('.stats-row .stat-card h4').forEach((el, i) => {
        const vals = [s.students, s.classes, s.pendingReviews, s.exams];
        if (vals[i] != null) el.textContent = vals[i];
      });
      const classesBox = document.getElementById('teacher-dash-classes');
      const courses = d.courses || [];
      if (classesBox) {
        classesBox.innerHTML = courses.length
          ? courses.slice(0, 4).map((c, i) => {
            const colors = ['#1B2E6B', '#C9A84C', '#2E7D52', '#BA7517'];
            return `<div class="list-item"><div style="width:4px;height:38px;background:${colors[i % colors.length]};border-radius:2px;"></div><div class="li-info"><h5>${esc(c.name)}</h5><p>${esc(c.grade || '')}${c.subject ? ` • ${esc(c.subject)}` : ''}</p></div></div>`;
          }).join('')
          : `<p style="padding:12px;color:#888;font-size:13px;">No classes assigned yet.</p>`;
      }
    },

    'teacher:classes': async () => {
      const { courses } = await api('/school/courses');
      const box = document.querySelector('#teacher-classes-grid, .assign-grid');
      if (!box) return;
      if (!courses.length) { box.innerHTML = empty('No classes yet.'); return; }
      box.innerHTML = courses.map((c) =>
        `<div class="assign-card"><h5>${esc(c.name)}</h5><div class="meta">${esc(c.subject || c.grade || '')}</div>
          <p style="font-size:12px;margin:12px 0;color:#888;">${esc(c.grade || '')}</p>
          <button class="btn btn-primary btn-sm btn-block" onclick="location.href='teacher-students.html'">View Students</button></div>`
      ).join('');
    },

    'teacher:students': async () => {
      const { students } = await api('/school/students');
      const tbody = document.querySelector('.data-table tbody');
      if (!tbody) return;
      tbody.innerHTML = students.length ? students.map((s) =>
        `<tr class="stu-row"><td><div style="display:flex;align-items:center;gap:10px;">${av(s.fullName, s.avatarUrl, 34)}<div><strong>${esc(s.fullName)}</strong><br><span style="color:#AAA;font-size:10px;">${esc(s.studentCode || '')}</span></div></div></td><td class="hide-mobile">${esc(s.grade || s.metadata?.grade || '')}</td><td><span class="status-badge s-active">Active</span></td><td></td></tr>`
      ).join('') : `<tr><td colspan="4">${empty('No students.')}</td></tr>`;
      afterAvatars(tbody);
      if (window.BLSDashboard) BLSDashboard.initSearch('stu-search', '.stu-row');
    },

    'teacher:assignments': async () => {
      const [{ assignments }, { classes }] = await Promise.all([
        api('/school/assignments'),
        api('/school/my-classes'),
      ]);
      const tbody = document.querySelector('.data-table tbody');
      if (!tbody) return;
      tbody.innerHTML = assignments.length ? assignments.map((a) =>
        `<tr><td><strong>${esc(a.title)}</strong>${a.attachmentName ? `<br><span style="color:#888;font-size:10px;"><i class="ti ti-paperclip"></i> PDF: ${esc(a.attachmentName)}</span>` : '<br><span style="color:#888;font-size:10px;">Written response</span>'}</td><td class="hide-mobile">${esc(a.grade || '')}</td><td>${fmtDate(a.dueDate)}</td><td>${a.submissionCount || 0}</td><td>
          <button class="action-btn" data-grade="${a.id}" data-title="${esc(a.title)}" title="View submissions"><i class="ti ti-pencil"></i></button>
          <button class="action-btn" data-del="${a.id}"><i class="ti ti-trash"></i></button></td></tr>`
      ).join('') : `<tr><td colspan="5">${empty('No assignments.')}</td></tr>`;
      tbody.querySelectorAll('[data-grade]').forEach((b) => b.addEventListener('click', () => {
        if (!window.BLSAssignUI) { BLS.toast('Assignment module not loaded', 'error'); return; }
        BLSAssignUI.openTeacherGrader(b.getAttribute('data-grade'), b.getAttribute('data-title'), () => LOADERS['teacher:assignments']());
      }));
      tbody.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
        BLS.confirmAction('Delete assignment?', () =>
          api(`/school/assignments/${b.getAttribute('data-del')}`, { method: 'DELETE' }).then(() => LOADERS['teacher:assignments']())
        );
      }));
      const modal = document.getElementById('new-assign');
      if (modal) {
        const sel = modal.querySelector('#assign-class') || modal.querySelector('select');
        if (sel && classes?.length) {
          sel.innerHTML = classes.map((c) => `<option value="${esc(c.grade || c.name)}">${esc(c.name)} (${esc(c.grade || '')})</option>`).join('');
        }
        if (!modal.querySelector('#assign-file') && modal.querySelector('.modal-body')) {
          const fg = document.createElement('div');
          fg.className = 'form-group';
          fg.innerHTML = '<label>Worksheet PDF — ارفع ملف PDF للطلاب *</label><input type="file" class="form-control" id="assign-file" accept="application/pdf,.pdf"/><p style="font-size:11px;color:#888;margin-top:6px;">Students will download this, complete it, and upload their finished work.</p>';
          modal.querySelector('.modal-body').appendChild(fg);
        }
      }
      wireForm('new-assign', async (m) => {
        const title = m.querySelector('input:not([type=file]):not([type=date])')?.value?.trim();
        const grade = m.querySelector('#assign-class, select')?.value;
        const due = m.querySelector('input[type=date]')?.value;
        const desc = m.querySelector('textarea')?.value;
        const file = m.querySelector('#assign-file')?.files?.[0];
        if (!title) throw new Error('Title required');
        if (!grade) throw new Error('Select a class');
        if (file && window.API?.school?.assignments?.createWithFile) {
          await API.school.assignments.createWithFile(file, { title, grade, dueDate: due, description: desc });
        } else {
          await api('/school/assignments', { method: 'POST', body: JSON.stringify({ title, grade, dueDate: due, description: desc }) });
        }
        LOADERS['teacher:assignments']();
      });
    },

    'teacher:exams': async () => {
      const [{ exams }, { classes }] = await Promise.all([
        api('/school/exams'),
        api('/school/my-classes'),
      ]);
      const box = document.querySelector('.sec-card');
      if (!box) return;
      box.innerHTML = exams.length ? exams.map((e) =>
        `<div class="list-item"><div class="li-icon" style="background:#E8F0FF;color:#1B2E6B;"><i class="ti ti-clipboard-check"></i></div>
          <div class="li-info"><h5>${esc(e.title)}</h5><p>${esc(e.grade || '')} • ${e.questionCount || 0} questions • ${e.published ? 'Published' : 'Draft'}</p></div>
          <button class="btn btn-outline btn-sm" data-manage="${e.id}">Questions</button>
          <button class="btn btn-gold btn-sm" data-grade="${e.id}" title="Grade essay answers">Grade</button>
          <button class="action-btn" data-del="${e.id}" style="margin-left:6px;"><i class="ti ti-trash"></i></button>
        </div>`
      ).join('') : empty('No exams yet. Create one below.');
      box.querySelectorAll('[data-manage]').forEach((b) => b.addEventListener('click', () => {
        if (!window.BLSExamUI) { BLS.toast('Exam module not loaded', 'error'); return; }
        BLSExamUI.openTeacherExamBuilder(b.getAttribute('data-manage'), () => LOADERS['teacher:exams']());
      }));
      box.querySelectorAll('[data-grade]').forEach((b) => b.addEventListener('click', () => {
        if (!window.BLSExamUI?.openTeacherExamGrader) { BLS.toast('Exam module not loaded', 'error'); return; }
        BLSExamUI.openTeacherExamGrader(b.getAttribute('data-grade'), () => LOADERS['teacher:exams']());
      }));
      box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () =>
        BLS.confirmAction('Delete exam?', () =>
          api(`/school/exams/${b.getAttribute('data-del')}`, { method: 'DELETE' }).then(() => LOADERS['teacher:exams']())
        )
      ));
      wireForm('new-exam', async (modal) => {
        const title = modal.querySelector('#exam-title')?.value?.trim()
          || modal.querySelector('input:not([type=date]):not([type=time]):not([type=number])')?.value?.trim();
        const gradeSel = modal.querySelector('#exam-class, select');
        const grade = gradeSel?.value;
        const examDate = modal.querySelector('#exam-date, input[type=date]')?.value;
        const durationMin = parseInt(modal.querySelector('#exam-duration')?.value || '30', 10);
        const studentIds = [...(modal.querySelectorAll('#exam-students option:checked') || [])]
          .map((o) => o.value)
          .filter(Boolean);
        if (!title) throw new Error('Title required');
        if (!grade) throw new Error('Select a class');
        if (!Number.isFinite(durationMin) || durationMin < 5) throw new Error('Duration must be at least 5 minutes');
        const payload = { title, grade, examDate, durationMin, examMode: 'online' };
        if (studentIds.length) payload.studentIds = studentIds;
        await api('/school/exams', { method: 'POST', body: JSON.stringify(payload) });
        LOADERS['teacher:exams']();
      });
      const examModal = document.getElementById('new-exam');
      if (examModal) {
        const sel = examModal.querySelector('#exam-class, select:not(#exam-students)');
        if (sel) {
          if (classes?.length) {
            sel.innerHTML = classes.map((c) =>
              `<option value="${esc(c.grade || c.name)}">${esc(c.name)} (${esc(c.grade || '')})</option>`
            ).join('');
          } else {
            sel.innerHTML = '<option value="">No classes assigned</option>';
          }
        }
        const fillTargets = async () => {
          const box = examModal.querySelector('#exam-students');
          if (!box) return;
          const g = examModal.querySelector('#exam-class')?.value;
          try {
            const { students } = await api('/school/students');
            const list = (students || []).filter((s) => !g || s.grade === g);
            box.innerHTML = list.map((s) =>
              `<option value="${esc(s.id)}">${esc(s.fullName)}</option>`
            ).join('') || '<option disabled>No students in this class</option>';
          } catch { /* ignore */ }
        };
        examModal.querySelector('#exam-class')?.addEventListener('change', fillTargets);
        fillTargets();
      }
    },

    'teacher:attendance': async () => {
      const { students } = await api('/school/students');
      const tbody = document.querySelector('.data-table tbody');
      if (!tbody) return;
      const today = new Date().toISOString().slice(0, 10);
      const dateInput = document.querySelector('.filter-bar input[type=date]');
      if (dateInput && !dateInput.value) dateInput.value = today;
      const getDate = () => (dateInput?.value || today);

      let toolbar = document.getElementById('att-toolbar');
      if (!toolbar) {
        const header = document.querySelector('.sec-card .sec-header');
        if (header) {
          toolbar = document.createElement('div');
          toolbar.id = 'att-toolbar';
          toolbar.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;';
          toolbar.innerHTML = `
            <button class="btn btn-outline btn-sm" type="button" id="att-all-present"><i class="ti ti-checks"></i> Mark all present</button>
            <button class="btn btn-outline btn-sm" type="button" id="att-all-absent"><i class="ti ti-user-off"></i> Mark all absent</button>
            <button class="btn btn-primary btn-sm" type="button" id="att-save-all"><i class="ti ti-device-floppy"></i> Save all</button>`;
          header.appendChild(toolbar);
        }
      }

      tbody.innerHTML = students.map((s) =>
        `<tr><td><div style="display:flex;align-items:center;gap:10px;">${av(s.fullName, s.avatarUrl, 32)}<strong>${esc(s.fullName)}</strong></div></td><td class="hide-mobile">${esc(s.grade || '')}</td><td><select class="form-control att-sel" data-sid="${s.id}" style="padding:6px;"><option value="present">Present</option><option value="absent">Absent</option><option value="late">Late</option><option value="excused">Excused</option></select></td><td><button class="btn btn-primary btn-sm att-save" data-sid="${s.id}">Save</button></td></tr>`
      ).join('');
      afterAvatars(tbody);

      const saveOne = async (sid, status) => {
        await api('/school/attendance', { method: 'POST', body: JSON.stringify({ studentId: sid, date: getDate(), status }) });
      };

      tbody.querySelectorAll('.att-save').forEach((btn) => btn.addEventListener('click', async () => {
        const sid = btn.getAttribute('data-sid');
        const sel = tbody.querySelector(`.att-sel[data-sid="${sid}"]`);
        btn.disabled = true;
        try {
          await saveOne(sid, sel.value);
          BLS.toast('Attendance saved');
        } catch (e) {
          BLS.toast(e.message || 'Could not save attendance', 'error');
        } finally {
          btn.disabled = false;
        }
      }));

      document.getElementById('att-all-present')?.addEventListener('click', () => {
        tbody.querySelectorAll('.att-sel').forEach((sel) => { sel.value = 'present'; });
        BLS.toast('All marked present — click Save all');
      });
      document.getElementById('att-all-absent')?.addEventListener('click', () => {
        tbody.querySelectorAll('.att-sel').forEach((sel) => { sel.value = 'absent'; });
        BLS.toast('All marked absent — click Save all');
      });

      document.getElementById('att-save-all')?.addEventListener('click', async () => {
        const btn = document.getElementById('att-save-all');
        const records = [...tbody.querySelectorAll('.att-sel')].map((sel) => ({
          studentId: sel.getAttribute('data-sid'),
          status: sel.value,
        }));
        if (!records.length) return;
        if (btn) btn.disabled = true;
        try {
          const res = await (window.API?.school?.attendance?.recordBulk
            ? API.school.attendance.recordBulk({ date: getDate(), records })
            : api('/school/attendance/bulk', { method: 'POST', body: JSON.stringify({ date: getDate(), records }) }));
          BLS.toast(`Saved ${res.saved || records.length} students`);
        } catch (e) {
          BLS.toast(e.message || 'Bulk save failed', 'error');
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    },

    'teacher:reports': async () => {
      const grid = document.querySelector('.grid-2, .assign-grid');
      if (!grid) return;
      grid.innerHTML = `
        <div class="assign-card"><h5>Class Performance Report</h5><div class="meta">Graded assignments &amp; exams — your classes</div>
          <button class="btn btn-primary btn-sm btn-block" data-pdf="performance"><i class="ti ti-download"></i> Download PDF</button></div>
        <div class="assign-card"><h5>Attendance Report</h5><div class="meta">Attendance for your assigned classes</div>
          <button class="btn btn-primary btn-sm btn-block" data-pdf="attendance"><i class="ti ti-download"></i> Download PDF</button></div>`;
      wirePdfButtons(grid);
    },

    'parent:dashboard': async () => {
      const { child, children } = await parentChildCtx();
      if (!child) return;
      const [{ grades, pendingAssignments }, { summary }, notifRes, navRes] = await Promise.all([
        api(`/school/grades?studentId=${child.id}`),
        api(`/school/attendance/summary?studentId=${child.id}`),
        api('/notifications?limit=5').catch(() => ({ notifications: [] })),
        api('/school/nav-counts').catch(() => ({})),
      ]);
      const notifications = notifRes.notifications || [];
      const scored = grades.filter((g) => g.score != null);
      const avg = scored.length
        ? Math.round(scored.reduce((s, g) => s + (Number(g.score) || 0), 0) / scored.length)
        : '—';
      document.querySelectorAll('.stats-row .stat-card h4').forEach((el, i) => {
        const vals = [
          avg === '—' ? '—' : `${avg}%`,
          `${summary?.rate ?? 0}%`,
          pendingAssignments ?? 0,
          navRes.unreadMessages || 0,
        ];
        if (vals[i] != null) el.textContent = vals[i];
      });
      const perf = document.querySelector('.grid-2 .sec-card:first-child');
      if (perf) {
        perf.innerHTML = `<div class="sec-header"><h4>Academic Performance — ${esc(child.fullName)}</h4><a class="link" href="parent-child-progress.html">Full Report</a></div>` +
          (grades.length ? grades.slice(0, 4).map((g) =>
            `<div class="prog-item"><div class="pt"><h5>${esc(g.title || g.subject || 'Subject')}</h5><span>${g.score != null ? g.score + '%' : '—'}</span></div>
              <div class="prog-bar"><div class="prog-fill" style="width:${g.score || 0}%;background:#1B2E6B;"></div></div></div>`
          ).join('') : `<p style="padding:12px;color:#888;">No grades yet.</p>`);
      }
      const notifCard = document.getElementById('parent-dash-notifications');
      if (notifCard) {
        const items = notifications || [];
        notifCard.innerHTML = `<div class="sec-header"><h4>School Notifications</h4><a class="link" href="parent-notifications.html">All</a></div>` +
          (items.length
            ? items.slice(0, 4).map((n) => {
              const body = esc(n.body || '');
              return `<div class="list-item" style="cursor:pointer;" data-parent-notif="1" data-url="${esc(n.url || 'parent-notifications.html')}" data-body="${body}">
                <div class="li-icon" style="background:#E8F0FF;color:#1B2E6B;"><i class="ti ti-bell"></i></div>
                <div class="li-info"><h5>${esc(n.title)}</h5><p>${body}</p></div></div>`;
            }).join('')
            : `<p style="padding:12px;color:#888;font-size:13px;">No notifications yet.</p>`);
        notifCard.querySelectorAll('[data-parent-notif]').forEach((el) => {
          el.addEventListener('click', () => {
            parentNotifNavigate(el.getAttribute('data-url'), el.getAttribute('data-body'), children);
          });
        });
      }
      if (navRes.unreadMessages > 0 && window.BLS) BLS.updateNavCounts(navRes);
    },

    'parent:child-progress': async () => {
      const { child } = await parentChildCtx();
      if (!child) { setHtml('.sec-card', empty('No linked children.')); return; }
      const hdr = document.querySelector('.sec-card .sec-header h4');
      if (hdr) hdr.textContent = `Subject Performance — ${child.fullName}`;
      const { grades } = await api(`/school/grades?studentId=${child.id}`);
      const tbody = document.querySelector('.data-table tbody');
      if (tbody) {
        tbody.innerHTML = grades.length ? grades.map((g) =>
          `<tr><td><strong>${esc(g.title)}</strong>${g.subject ? `<br><span style="font-size:11px;color:#888;">${esc(g.subject)}</span>` : ''}</td><td>${esc(g.type)}</td><td>${g.score != null ? g.score + '%' : '—'}</td><td><span class="tag tag-done">${esc(g.gradeLetter || '—')}</span></td></tr>`
        ).join('') : `<tr><td colspan="4">${empty('No grades.')}</td></tr>`;
      }
      const chart = document.getElementById('progress-chart');
      if (chart) {
        chart.innerHTML = '';
        const scored = grades.filter((g) => g.score != null);
        if (scored.length && window.BLSDashboard) {
          BLSDashboard.renderBarChart('progress-chart', scored.slice(0, 6).map((g) => ({
            month: (g.subject || g.title || 'S').slice(0, 4).toUpperCase(),
            value: Number(g.score) || 0,
          })), (d, h) => (h > 85 ? '#2E7D52' : '#1B2E6B'));
        } else {
          chart.innerHTML = `<p style="padding:16px;color:#888;font-size:13px;">No scored grades to chart yet.</p>`;
        }
      }
      const exportBtn = document.querySelector('.sec-card .sec-header [data-pdf], .sec-card .sec-header button');
      if (exportBtn) {
        exportBtn.setAttribute('data-pdf', 'report-card');
        exportBtn.setAttribute('data-student', child.id);
        exportBtn.onclick = null;
        wirePdfButtons(exportBtn.closest('.sec-header') || document);
      }
    },

    'parent:attendance': async () => {
      const { child } = await parentChildCtx();
      if (!child) return;
      const [{ records }, { summary }] = await Promise.all([
        api(`/school/attendance?studentId=${child.id}`),
        api(`/school/attendance/summary?studentId=${child.id}`),
      ]);
      setHtml('.stats-row', `
        <div class="stat-card"><h4>${summary.rate}%</h4><p>Attendance Rate</p></div>
        <div class="stat-card"><h4>${summary.present}</h4><p>Present Days</p></div>
        <div class="stat-card"><h4>${summary.absent}</h4><p>Absences</p></div>`);
      const sec = document.querySelector('.sec-card');
      if (sec) {
        sec.innerHTML = `<div class="sec-header"><h4>Recent Attendance — ${esc(child.fullName)}</h4></div>` +
          (records.length ? records.slice(0, 10).map((r) =>
            `<div class="list-item"><div class="li-info"><h5>${fmtDate(r.date)}</h5></div><span class="tag ${r.status === 'present' ? 'tag-done' : 'absent'}">${esc(r.status)}</span></div>`
          ).join('') : empty('No attendance records.'));
      }
    },

    'parent:messages': async () => {
      await LOADERS['student:messages']();
    },

    'teacher:messages': async () => {
      await LOADERS['student:messages']();
    },

    'parent:reports': async () => {
      const { children } = await parentChildCtx();
      const grid = document.querySelector('.assign-grid');
      if (!grid) return;
      if (!children.length) {
        grid.innerHTML = empty('No linked children. Contact the school admin.');
        return;
      }
      grid.innerHTML = children.map((c) => `
        <div class="assign-card">
          <div class="li-icon" style="background:#E8F0FF;color:#1B2E6B;width:48px;height:48px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:24px;margin-bottom:12px;"><i class="ti ti-report"></i></div>
          <h5>Report Card — ${esc(c.fullName)}</h5>
          <div class="meta">${esc(c.studentCode || c.grade || '')}</div>
          <button class="btn btn-primary btn-sm btn-block" data-pdf="report-card" data-student="${c.id}"><i class="ti ti-download"></i> Download PDF</button>
          <button class="btn btn-outline btn-sm btn-block" style="margin-top:8px;" data-pdf="attendance" data-student="${c.id}"><i class="ti ti-calendar-check"></i> Attendance PDF</button>
        </div>`).join('');
      wirePdfButtons(grid);
    },

    'admin:dashboard': async () => {
      const d = await api('/dashboard');
      const s = d.stats || {};
      document.querySelectorAll('.stats-row .stat-card h4').forEach((el, i) => {
        const v = [s.totalStudents, s.totalTeachers, s.totalUsers, s.totalParents][i];
        if (v != null) el.textContent = v;
      });
      document.querySelectorAll('.stats-row .stat-trend').forEach((el) => { el.style.display = 'none'; });
      const tbody = document.querySelector('.data-table tbody');
      if (tbody && d.recentUsers) {
        tbody.innerHTML = d.recentUsers.map((u) =>
          `<tr><td><strong>${esc(u.fullName)}</strong><br><span style="color:#AAA;font-size:10px;">${esc(u.studentCode || u.email || '')}</span></td><td class="hide-mobile">${esc(u.metadata?.grade || u.role || '')}</td><td><span class="status-badge s-active">${esc(u.status)}</span></td><td></td></tr>`
        ).join('');
      }
      const chartData = [
        { month: 'STU', value: s.totalStudents || 0 },
        { month: 'TEA', value: s.totalTeachers || 0 },
        { month: 'PAR', value: s.totalParents || 0 },
        { month: 'ADM', value: s.totalAdmins || 0 },
      ];
      if (window.BLSDashboard) {
        const enrollChart = document.getElementById('enroll-chart');
        if (enrollChart) {
          enrollChart.innerHTML = '';
          BLSDashboard.renderBarChart('enroll-chart', chartData, (d, h) => h > 50 ? '#C9A84C' : '#1B2E6B');
        }
      }
      const actItem = document.querySelector('.grid-2 .activity-item');
      if (actItem && d.recentActivity?.length) {
        const actSec = actItem.closest('.sec-card');
        if (actSec) {
          const header = actSec.querySelector('.sec-header');
          actSec.innerHTML = (header ? header.outerHTML : '') + d.recentActivity.map((a) =>
            `<div class="activity-item" style="display:flex;gap:10px;align-items:center;">${av(a.actorName || 'System', a.actorAvatar, 32)}<div class="act-info"><h5>${esc(a.action)}</h5><p>${esc(a.actorName || 'System')}</p></div><div class="act-time">${fmtDate(a.createdAt)}</div></div>`
          ).join('');
          afterAvatars(actSec);
        }
      }
    },

    'admin:points': async () => {
      const listEl = document.getElementById('pts-list');
      const detailEl = document.getElementById('pts-detail-body');
      const countEl = document.getElementById('pts-count');
      const searchEl = document.getElementById('pts-search');
      if (!listEl || !detailEl) return;

      let selectedId = null;
      let debounce = null;

      const loadList = async () => {
        const q = (searchEl?.value || '').trim();
        const data = await (window.API?.points?.adminSearch
          ? API.points.adminSearch({ q, limit: 50 })
          : api(`/points/admin/students?q=${encodeURIComponent(q)}&limit=50`));
        const students = data.students || [];
        if (countEl) countEl.textContent = `${students.length} shown`;
        if (!students.length) {
          listEl.innerHTML = `<div class="pts-empty">${empty('No students found.')}</div>`;
          return;
        }
        listEl.innerHTML = students.map((s) => `
          <div class="pts-row${s.studentId === selectedId ? ' active' : ''}" data-id="${esc(s.studentId)}">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;">
              ${av(s.fullName, s.avatarUrl, 34)}
              <div style="min-width:0;">
                <strong>${esc(s.fullName)}</strong>
                <span>${esc(s.grade || s.studentCode || s.email || '')}</span>
              </div>
            </div>
            <div class="pts-score">${Math.round(s.totalPoints || 0)} pts</div>
          </div>`).join('');
        afterAvatars(listEl);
        listEl.querySelectorAll('.pts-row').forEach((row) => {
          row.addEventListener('click', () => openStudent(row.getAttribute('data-id')));
        });
      };

      const openStudent = async (id) => {
        selectedId = id;
        listEl.querySelectorAll('.pts-row').forEach((r) => {
          r.classList.toggle('active', r.getAttribute('data-id') === id);
        });
        detailEl.innerHTML = `<div class="pts-empty">Loading…</div>`;
        const data = await (window.API?.points?.adminGet
          ? API.points.adminGet(id)
          : api(`/points/admin/students/${id}`));
        const stu = data.student || {};
        const recent = data.recent || [];
        detailEl.innerHTML = `
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
            ${av(stu.fullName, stu.avatarUrl, 48)}
            <div>
              <h4 style="margin:0;">${esc(stu.fullName || '—')}</h4>
              <p style="margin:4px 0 0;font-size:12px;color:#888;">${esc(stu.metadata?.grade || stu.studentCode || stu.email || '')}</p>
            </div>
          </div>
          <p class="pts-total">${Math.round(data.totalPoints || 0)} <span style="font-size:14px;font-weight:600;color:#888;">points</span></p>
          <p style="font-size:12px;color:#666;margin:6px 0 12px;">${esc(data.breakdownLabel || 'No breakdown')}</p>
          <div class="pts-actions">
            <button type="button" class="btn btn-outline btn-sm" data-act="revoke-login"><i class="ti ti-login"></i> Remove login points</button>
            <button type="button" class="btn btn-outline btn-sm" data-act="add"><i class="ti ti-plus"></i> Add points</button>
            <button type="button" class="btn btn-outline btn-sm" data-act="sub"><i class="ti ti-minus"></i> Subtract points</button>
            <button type="button" class="btn btn-outline btn-sm" data-act="set"><i class="ti ti-edit"></i> Set total</button>
            <button type="button" class="btn btn-gold btn-sm" data-act="reset"><i class="ti ti-trash"></i> Reset to 0</button>
          </div>
          <h5 style="margin:18px 0 8px;">History</h5>
          <div class="pts-hist">
            ${recent.length ? recent.map((t) => `
              <div>
                <strong style="color:${Number(t.pointsAwarded) < 0 ? '#B3261E' : '#1F7A4D'};">${Number(t.pointsAwarded) > 0 ? '+' : ''}${Math.round(t.pointsAwarded)}</strong>
                · ${esc(t.ruleKey || '')}
                <span style="color:#999;"> · ${fmtDate(t.createdAt)}</span>
                ${t.note ? `<div style="color:#888;">${esc(t.note)}</div>` : ''}
              </div>`).join('') : '<div class="pts-empty" style="padding:8px 0;">No transactions yet.</div>'}
          </div>`;
        afterAvatars(detailEl);

        const run = async (fn, okMsg) => {
          try {
            await fn();
            BLS.toast(okMsg || 'Updated');
            await openStudent(id);
            await loadList();
          } catch (e) {
            BLS.toast(e.message || 'Failed', 'error');
          }
        };

        detailEl.querySelector('[data-act="revoke-login"]')?.addEventListener('click', () => {
          BLS.confirmAction('Remove all daily-login points for this student?', () =>
            run(() => API.points.adminRevokeLogin(id), 'Login points removed'));
        });
        detailEl.querySelector('[data-act="reset"]')?.addEventListener('click', () => {
          BLS.confirmAction('Reset ALL points for this student to 0? This cannot be undone.', () =>
            run(() => API.points.adminReset(id), 'Points reset to 0'));
        });
        detailEl.querySelector('[data-act="add"]')?.addEventListener('click', () => {
          const raw = prompt('How many points to ADD?', '10');
          if (raw == null) return;
          const delta = Number(raw);
          if (!Number.isFinite(delta) || delta <= 0) return BLS.toast('Enter a positive number', 'error');
          run(() => API.points.adminAdjust(id, { delta, note: 'admin manual add' }), 'Points added');
        });
        detailEl.querySelector('[data-act="sub"]')?.addEventListener('click', () => {
          const raw = prompt('How many points to SUBTRACT?', '10');
          if (raw == null) return;
          const n = Number(raw);
          if (!Number.isFinite(n) || n <= 0) return BLS.toast('Enter a positive number', 'error');
          run(() => API.points.adminAdjust(id, { delta: -n, note: 'admin manual subtract' }), 'Points subtracted');
        });
        detailEl.querySelector('[data-act="set"]')?.addEventListener('click', () => {
          const raw = prompt('Set total points to exactly:', String(Math.round(data.totalPoints || 0)));
          if (raw == null) return;
          const total = Number(raw);
          if (!Number.isFinite(total) || total < 0) return BLS.toast('Enter a number ≥ 0', 'error');
          run(() => API.points.adminSet(id, { total, note: 'admin set total' }), 'Total updated');
        });
      };

      if (searchEl && !searchEl.dataset.live) {
        searchEl.dataset.live = '1';
        searchEl.addEventListener('input', () => {
          clearTimeout(debounce);
          debounce = setTimeout(loadList, 250);
        });
      }
      await loadList();
    },

    'admin:accounts': async () => {
      const me = (typeof BLSAuth !== 'undefined' && BLSAuth.currentUser) || {};
      const state = { students: [], parents: [], admins: [], tab: 'students' };
      const t = (en) => (window.BLSLang ? BLSLang.tx(en) : en);

      const matchQ = (u, q) => {
        if (!q) return true;
        const hay = `${u.fullName || ''} ${u.email || ''} ${u.phone || ''} ${u.studentCode || ''} ${u.metadata?.grade || ''}`.toLowerCase();
        return hay.includes(q);
      };

      const delAccount = (confirmKey, id, reload) => {
        BLS.confirmAction(t(confirmKey), async () => {
          try {
            await api(`/users/${id}`, { method: 'DELETE' });
            BLS.toast(t('Account deleted'));
            reload();
          } catch (e) {
            BLS.toast(e.message || t('Delete failed'), 'error');
          }
        });
      };

      const renderStudents = () => {
        const tbody = document.getElementById('acc-tbody-students');
        if (!tbody) return;
        const q = (document.getElementById('acc-search')?.value || '').trim().toLowerCase();
        const rows = state.students.filter((u) => matchQ(u, q));
        tbody.innerHTML = rows.length ? rows.map((u) =>
          `<tr class="acc-row"><td><div style="display:flex;align-items:center;gap:10px;">${av(u.fullName, u.avatarUrl, 34)}<div><strong>${esc(u.fullName)}</strong></div></div></td><td class="hide-mobile">${esc(u.metadata?.grade || '—')}</td><td class="hide-mobile" style="font-size:12px;">${esc(u.email || u.studentCode || '—')}</td><td style="white-space:nowrap;"><button type="button" class="action-btn" data-view="${u.id}" title="${esc(t('View'))}"><i class="ti ti-eye"></i></button> <button type="button" class="acc-del" data-del="${u.id}"><i class="ti ti-trash"></i> ${esc(t('Delete Student'))}</button></td></tr>`
        ).join('') : `<tr><td colspan="4">${empty(q ? t('No search results.') : t('No students.'))}</td></tr>`;
        afterAvatars(tbody);
        tbody.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () =>
          window.BLSAccount?.open(b.getAttribute('data-view'), () => LOADERS['admin:accounts']())
        ));
        tbody.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () =>
          delAccount('Delete this student account permanently?', b.getAttribute('data-del'), () => LOADERS['admin:accounts']())
        ));
      };

      const renderParents = () => {
        const tbody = document.getElementById('acc-tbody-parents');
        if (!tbody) return;
        const q = (document.getElementById('acc-search')?.value || '').trim().toLowerCase();
        const rows = state.parents.filter((u) => matchQ(u, q));
        tbody.innerHTML = rows.length ? rows.map((u) =>
          `<tr class="acc-row"><td><div style="display:flex;align-items:center;gap:10px;">${av(u.fullName, u.avatarUrl, 34)}<div><strong>${esc(u.fullName)}</strong></div></div></td><td class="hide-mobile" style="font-size:12px;">${esc(u.email || '—')}</td><td class="hide-mobile">${esc(u.phone || '—')}</td><td style="white-space:nowrap;"><button type="button" class="action-btn" data-view="${u.id}" title="${esc(t('View'))}"><i class="ti ti-eye"></i></button> <button type="button" class="acc-del" data-del="${u.id}"><i class="ti ti-trash"></i> ${esc(t('Delete Parent'))}</button></td></tr>`
        ).join('') : `<tr><td colspan="4">${empty(q ? t('No search results.') : t('No parents.'))}</td></tr>`;
        afterAvatars(tbody);
        tbody.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () =>
          window.BLSAccount?.open(b.getAttribute('data-view'), () => LOADERS['admin:accounts']())
        ));
        tbody.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () =>
          delAccount('Delete this parent account permanently?', b.getAttribute('data-del'), () => LOADERS['admin:accounts']())
        ));
      };

      const renderAdmins = () => {
        const tbody = document.getElementById('acc-tbody-admins');
        if (!tbody) return;
        const q = (document.getElementById('acc-search')?.value || '').trim().toLowerCase();
        const rows = state.admins.filter((u) => matchQ(u, q));
        tbody.innerHTML = rows.length ? rows.map((u) => {
          const isMe = u.id === me.id;
          const you = isMe ? ` <span style="font-size:10px;color:#C9A84C;">(${esc(t('you'))})</span>` : '';
          return `<tr class="acc-row"><td><div style="display:flex;align-items:center;gap:10px;">${av(u.fullName, u.avatarUrl, 34)}<div><strong>${esc(u.fullName)}</strong>${you}</div></div></td><td class="hide-mobile">${esc(u.email || '—')}</td><td><span class="status-badge s-active">${esc(u.status)}</span></td><td style="white-space:nowrap;"><button type="button" class="action-btn" data-view="${u.id}" title="${esc(t('View'))}"><i class="ti ti-eye"></i></button>${isMe ? '' : ` <button type="button" class="acc-del" data-del="${u.id}"><i class="ti ti-trash"></i> ${esc(t('Delete Admin'))}</button>`}</td></tr>`;
        }).join('') : `<tr><td colspan="4">${empty(q ? t('No search results.') : t('No admins.'))}</td></tr>`;
        afterAvatars(tbody);
        tbody.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () =>
          window.BLSAccount?.open(b.getAttribute('data-view'), () => LOADERS['admin:accounts']())
        ));
        tbody.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () =>
          delAccount('Delete this admin account permanently?', b.getAttribute('data-del'), () => LOADERS['admin:accounts']())
        ));
      };

      const renderActive = () => {
        if (state.tab === 'students') renderStudents();
        else if (state.tab === 'parents') renderParents();
        else renderAdmins();
      };

      const setHint = (tab) => {
        const hint = document.getElementById('acc-hint');
        if (!hint) return;
        const en = tab === 'admins'
          ? 'Open the Admins tab and click Add Admin to create a new admin account.'
          : 'Choose a section, search by name, then delete an account permanently.';
        const ar = tab === 'admins'
          ? 'تبويب الأدمن: اضغط «إضافة أدمن» لإنشاء حساب إدارة جديد.'
          : 'اختر القسم ثم ابحث بالاسم. زر الحذف يمسح الحساب والإيميل نهائيًا.';
        hint.setAttribute('data-en', en);
        hint.setAttribute('data-ar', ar);
        hint.textContent = (window.BLSLang && BLSLang.isAr()) ? ar : en;
      };

      const setTab = (tab) => {
        state.tab = tab;
        document.querySelectorAll('[data-acc-tab]').forEach((btn) => {
          btn.classList.toggle('active', btn.getAttribute('data-acc-tab') === tab);
        });
        document.querySelectorAll('[data-acc-panel]').forEach((panel) => {
          panel.classList.toggle('active', panel.getAttribute('data-acc-panel') === tab);
        });
        const addBtn = document.getElementById('acc-add-admin-btn');
        if (addBtn) addBtn.style.display = tab === 'admins' ? '' : 'none';
        setHint(tab);
        renderActive();
        if (window.BLSLang) BLSLang.apply();
      };

      const [stu, par, adm] = await Promise.all([
        api('/users?role=student&limit=200'),
        api('/users?role=parent&limit=200'),
        api('/users?role=admin&limit=200'),
      ]);
      state.students = stu.users || [];
      state.parents = par.users || [];
      state.admins = adm.users || [];

      document.querySelectorAll('[data-acc-tab]').forEach((btn) => {
        btn.onclick = () => setTab(btn.getAttribute('data-acc-tab'));
      });
      const search = document.getElementById('acc-search');
      if (search && !search.dataset.live) {
        search.dataset.live = '1';
        search.addEventListener('input', () => renderActive());
      }

      if (!window.__blsAccLangBound) {
        window.__blsAccLangBound = true;
        window.addEventListener('bls:lang', () => {
          if (document.getElementById('acc-tbody-students')) {
            setHint(state.tab);
            renderActive();
          }
        });
      }

      const createBtn = document.getElementById('adm-create-btn');
      if (createBtn && !createBtn.dataset.live) {
        createBtn.dataset.live = '1';
        createBtn.addEventListener('click', async () => {
          const fullName = document.getElementById('adm-name')?.value?.trim();
          const email = document.getElementById('adm-email')?.value?.trim();
          const phone = document.getElementById('adm-phone')?.value?.trim();
          const password = document.getElementById('adm-pass')?.value || '';
          if (!fullName || !email || password.length < 6) {
            BLS.toast(t('Name, email, and password (6+) are required'), 'error');
            return;
          }
          createBtn.disabled = true;
          try {
            await api('/users', {
              method: 'POST',
              body: JSON.stringify({ role: 'admin', fullName, email, phone: phone || undefined, password }),
            });
            BLS.toast(t('Admin account created'));
            BLS.closeModal('add-admin');
            ['adm-name', 'adm-email', 'adm-phone', 'adm-pass'].forEach((id) => {
              const el = document.getElementById(id);
              if (el) el.value = '';
            });
            LOADERS['admin:accounts']();
          } catch (e) {
            BLS.toast(e.message || t('Could not create admin'), 'error');
          } finally {
            createBtn.disabled = false;
          }
        });
      }

      const hashTab = (location.hash || '').replace('#', '');
      setTab(['students', 'parents', 'admins'].includes(hashTab) ? hashTab : 'students');
    },

    'admin:parents': async () => { location.replace('admin-accounts.html#parents'); },
    'admin:admins': async () => { location.replace('admin-accounts.html#admins'); },

    'admin:students': async () => {
      const { users } = await api('/users?role=student&limit=200');
      const tbody = document.querySelector('.data-table tbody');
      if (!tbody) return;
      tbody.innerHTML = users.length ? users.map((u) =>
        `<tr class="admin-stu-row"><td><div style="display:flex;align-items:center;gap:10px;">${av(u.fullName, u.avatarUrl, 34)}<div><strong>${esc(u.fullName)}</strong><br><span style="color:#AAA;font-size:10px;">${esc(u.studentCode || u.email || '')}</span></div></div></td><td class="hide-mobile">${esc(u.metadata?.grade || '')}</td><td class="hide-mobile">—</td><td><span class="status-badge s-active">${esc(u.status)}</span></td><td><button class="action-btn" data-view="${u.id}" title="View / edit account"><i class="ti ti-eye"></i></button> <button class="action-btn" data-del="${u.id}" title="Delete account permanently"><i class="ti ti-trash"></i></button></td></tr>`
      ).join('') : `<tr><td colspan="5">${empty('No students.')}</td></tr>`;
      afterAvatars(tbody);
      tbody.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () =>
        window.BLSAccount?.open(b.getAttribute('data-view'), () => LOADERS['admin:students']())
      ));
      tbody.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () =>
        BLS.confirmAction(
          'حذف حساب الطالب نهائيًا مع الإيميل؟ هذا لا يمكن التراجع عنه.\nDelete this student account permanently (including email/login)?',
          async () => {
            try {
              await api(`/users/${b.getAttribute('data-del')}`, { method: 'DELETE' });
              BLS.toast('Student account deleted');
              LOADERS['admin:students']();
            } catch (e) {
              BLS.toast(e.message || 'Delete failed', 'error');
            }
          }
        )
      ));
      if (window.BLSDashboard) BLSDashboard.initSearch('admin-stu-search', '.admin-stu-row');
    },

    'admin:teachers': async () => {
      const { users } = await api('/users?role=teacher&limit=200');
      const tbody = document.querySelector('.data-table tbody');
      if (!tbody) return;
      tbody.innerHTML = users.length ? users.map((u) =>
        `<tr class="tea-row"><td><div style="display:flex;align-items:center;gap:10px;">${av(u.fullName, u.avatarUrl, 34)}<div><strong>${esc(u.fullName)}</strong><br><span style="color:#AAA;font-size:10px;">${esc(u.email || '')}</span></div></div></td><td class="hide-mobile">${esc(u.metadata?.department || '—')}</td><td class="hide-mobile">—</td><td><span class="status-badge s-active">${esc(u.status)}</span></td><td><button class="action-btn" data-view="${u.id}" title="View / edit account"><i class="ti ti-eye"></i></button> <button class="action-btn" data-del="${u.id}" title="Delete teacher account"><i class="ti ti-trash"></i></button></td></tr>`
      ).join('') : `<tr><td colspan="5">${empty('No teachers.')}</td></tr>`;
      afterAvatars(tbody);
      tbody.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () =>
        window.BLSAccount?.open(b.getAttribute('data-view'), () => LOADERS['admin:teachers']())
      ));
      tbody.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () =>
        BLS.confirmAction(
          'حذف حساب المعلم نهائيًا؟\nDelete this teacher account permanently?',
          async () => {
            try {
              await api(`/users/${b.getAttribute('data-del')}`, { method: 'DELETE' });
              BLS.toast('Teacher account deleted');
              LOADERS['admin:teachers']();
            } catch (e) {
              BLS.toast(e.message || 'Delete failed', 'error');
            }
          }
        )
      ));
      if (window.BLSDashboard) BLSDashboard.initSearch('admin-tea-search', '.tea-row');
    },

    'admin:courses': async () => {
      const { courses } = await api('/school/courses');
      const tbody = document.querySelector('.data-table tbody');
      if (!tbody) return;
      tbody.innerHTML = courses.length ? courses.map((c) =>
        `<tr><td><strong>${esc(c.name)}</strong></td><td class="hide-mobile">${esc(c.grade || '')}</td><td>${esc(c.teacherName || '')}</td><td><button class="action-btn" data-del="${c.id}"><i class="ti ti-trash"></i></button></td></tr>`
      ).join('') : `<tr><td colspan="4">${empty('No courses.')}</td></tr>`;
      wireForm('add-course', async (modal) => {
        const name = modal.querySelector('input')?.value?.trim();
        if (!name) throw new Error('Name required');
        await api('/school/courses', { method: 'POST', body: JSON.stringify({ name }) });
        LOADERS['admin:courses']();
      });
    },

    'admin:schedule': async () => {
      const { schedule } = await api('/school/schedule');
      const tbody = document.querySelector('.data-table tbody');
      const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      if (!tbody) return;
      tbody.innerHTML = schedule.length ? schedule.map((s) =>
        `<tr><td><strong>${esc(s.title)}</strong></td><td>${days[s.dayOfWeek] || s.dayOfWeek}</td><td>${esc(s.startTime)}–${esc(s.endTime)}</td><td>${esc(s.room || '')}</td><td><button class="action-btn" data-del="${s.id}"><i class="ti ti-trash"></i></button></td></tr>`
      ).join('') : `<tr><td colspan="5">${empty('No schedule.')}</td></tr>`;
      wireForm('add-slot', async (modal) => {
        const inputs = modal.querySelectorAll('input, select');
        await api('/school/schedule', { method: 'POST', body: JSON.stringify({
          title: inputs[0]?.value, dayOfWeek: parseInt(inputs[1]?.value || '0', 10),
          startTime: inputs[2]?.value, endTime: inputs[3]?.value, room: inputs[4]?.value,
        }) });
        LOADERS['admin:schedule']();
      });
    },

    'admin:activity-log': async () => {
      const { activity } = await api('/school/activity');
      const box = document.querySelector('.sec-card');
      if (!box) return;
      box.innerHTML = activity.length ? activity.map((a) =>
        `<div class="activity-item" style="display:flex;gap:10px;align-items:center;">${av(a.actorName || 'System', a.actorAvatar, 32)}<div class="act-info"><h5>${esc(a.action)}</h5><p>${esc(a.actorName || 'System')} • ${esc(a.entityType || '')}</p></div><div class="act-time">${fmtDate(a.createdAt)}</div></div>`
      ).join('') : empty('No activity yet.');
      afterAvatars(box);
    },

    'admin:password-requests': async () => {
      const statusFilter = document.getElementById('pr-status-filter');
      const tbody = document.querySelector('#pr-table tbody');
      if (!tbody) return;

      const render = async () => {
        const status = statusFilter ? statusFilter.value : 'pending';
        tbody.innerHTML = `<tr><td colspan="5" style="padding:20px;color:#888;">Loading…</td></tr>`;
        try {
          const { requests } = await api(`/school/password-reset-requests${status ? `?status=${status}` : ''}`);
          if (!requests.length) {
            tbody.innerHTML = `<tr><td colspan="5">${empty('No requests found.')}</td></tr>`;
            return;
          }
          tbody.innerHTML = requests.map((r) => {
            const identifier = r.email || r.phone || r.username || r.student_code || '';
            const statusBadge = r.status === 'pending'
              ? `<span class="status-badge" style="background:#FFF3E0;color:#BA7517;">Pending</span>`
              : `<span class="status-badge s-active">Resolved</span>`;
            const action = r.status === 'pending'
              ? `<button class="btn btn-primary btn-sm" data-resolve="${r.id}" data-name="${esc(r.full_name)}">Resolve</button>`
              : `<span style="font-size:11px;color:var(--text-muted);">by ${esc(r.resolved_by_name || '—')}</span>`;
            return `<tr class="pr-row"><td><strong>${esc(r.full_name)}</strong><br><span style="color:#AAA;font-size:10px;">${esc(identifier)}</span></td><td class="hide-mobile" style="text-transform:capitalize;">${esc(r.role)}</td><td class="hide-mobile">${fmtDate(r.requested_at)}</td><td>${statusBadge}</td><td>${action}</td></tr>`;
          }).join('');
          tbody.querySelectorAll('[data-resolve]').forEach((b) => b.addEventListener('click', () =>
            openResolvePasswordRequestModal(b.getAttribute('data-resolve'), b.getAttribute('data-name'), render)
          ));
        } catch (e) {
          tbody.innerHTML = `<tr><td colspan="5">${empty(e.message || 'Failed to load requests.')}</td></tr>`;
        }
      };

      if (statusFilter && !statusFilter.dataset.live) {
        statusFilter.dataset.live = '1';
        statusFilter.addEventListener('change', render);
      }
      await render();
      if (window.BLSDashboard) BLSDashboard.initSearch('pr-search', '.pr-row');
    },

    'admin:analytics': async () => {
      const [dash, engage] = await Promise.all([
        api('/dashboard'),
        api('/school/engagement-stats').catch(() => ({ stats: {} })),
      ]);
      const s = dash.stats || {};
      const e = engage.stats || {};
      const cards = document.querySelectorAll('.stats-row .stat-card');
      const vals = [
        { h: s.totalStudents ?? 0, p: 'Total Students' },
        { h: s.totalTeachers ?? 0, p: 'Teachers' },
        { h: s.totalParents ?? 0, p: 'Parents' },
        { h: e.submissions ?? 0, p: 'Assignment Submissions' },
      ];
      cards.forEach((card, i) => {
        const h4 = card.querySelector('h4');
        const p = card.querySelector('p');
        if (h4 && vals[i]) h4.textContent = vals[i].h;
        if (p && vals[i]) p.textContent = vals[i].p;
      });
      const enrollData = [
        { month: 'STU', value: s.totalStudents || 0 },
        { month: 'TEA', value: s.totalTeachers || 0 },
        { month: 'PAR', value: s.totalParents || 0 },
        { month: 'ADM', value: s.totalAdmins || 0 },
      ];
      if (window.BLSDashboard) {
        const enrollChart = document.getElementById('analytics-enroll');
        const deptChart = document.getElementById('dept-chart');
        if (enrollChart) BLSDashboard.renderBarChart('analytics-enroll', enrollData, (d, h) => h > 50 ? '#C9A84C' : '#1B2E6B');
        if (deptChart) {
          BLSDashboard.renderBarChart('dept-chart', [
            { month: 'SUB', value: e.submissions || 0 },
            { month: 'EXM', value: e.examAttempts || 0 },
            { month: 'ATT', value: e.attendanceRecords || 0 },
            { month: 'CRS', value: e.courses || 0 },
          ], () => '#1B2E6B');
        }
      }
    },

    'admin:reports': async () => {
      const d = await api('/dashboard');
      const grid = document.querySelector('.assign-grid');
      const panel = document.querySelector('.reports-panel');
      const target = grid || panel;
      if (!target) return;
      target.innerHTML = `
        <div class="assign-card"><h5>Enrollment Report</h5><div class="meta">${d.stats?.totalStudents || 0} students enrolled</div>
          <button class="btn btn-gold btn-sm btn-block" data-pdf="enrollment"><i class="ti ti-download"></i> Export PDF</button></div>
        <div class="assign-card"><h5>Academic Performance</h5><div class="meta">Graded assignments &amp; exams</div>
          <button class="btn btn-gold btn-sm btn-block" data-pdf="performance"><i class="ti ti-download"></i> Export PDF</button></div>
        <div class="assign-card"><h5>Teacher Performance</h5><div class="meta">Assignments, grading &amp; activity</div>
          <button class="btn btn-gold btn-sm btn-block" data-pdf="teacher-performance"><i class="ti ti-download"></i> Export PDF</button></div>
        <div class="assign-card"><h5>Teacher Participation Report</h5><div class="meta">مشاركة المعلمين، الرفع، وكل التفاصيل</div>
          <button class="btn btn-gold btn-sm btn-block" data-pdf="teacher-engagement"><i class="ti ti-download"></i> Export PDF</button></div>
        <div class="assign-card"><h5>Student Engagement</h5><div class="meta">Submissions, exams &amp; attendance</div>
          <button class="btn btn-gold btn-sm btn-block" data-pdf="student-engagement"><i class="ti ti-download"></i> Export PDF</button></div>
        <div class="assign-card"><h5>Attendance Summary</h5><div class="meta">School-wide records</div>
          <button class="btn btn-gold btn-sm btn-block" data-pdf="attendance"><i class="ti ti-download"></i> Export PDF</button></div>
        <div class="sec-card" style="grid-column:1/-1;margin-top:8px;padding:16px;">
          <p style="margin:0 0 10px;font-weight:600;">Export CSV / Excel (branded)</p>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
            <button class="btn btn-primary btn-sm" data-export="users">All users</button>
            <button class="btn btn-outline btn-sm" data-export="students">Students</button>
            <button class="btn btn-outline btn-sm" data-export="teachers">Teachers</button>
            <button class="btn btn-outline btn-sm" data-export="attendance">Attendance</button>
            <button class="btn btn-outline btn-sm" data-export="enrollment">Enrollment</button>
            <button class="btn btn-outline btn-sm" data-export="performance">Performance</button>
            <button class="btn btn-outline btn-sm" data-export="teacher-performance">Teacher performance</button>
            <button class="btn btn-outline btn-sm" data-export="teacher-engagement">Teacher participation</button>
            <button class="btn btn-outline btn-sm" data-export="student-engagement">Student engagement</button>
          </div>
          <p style="margin:0;font-size:12px;color:#888;">CSV includes school header. Use Excel buttons for full color styling.</p>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;">
            <button class="btn btn-gold btn-sm" data-export="teacher-performance" data-format="excel"><i class="ti ti-table"></i> Teacher Excel</button>
            <button class="btn btn-gold btn-sm" data-export="teacher-engagement" data-format="excel"><i class="ti ti-table"></i> Participation Excel</button>
            <button class="btn btn-gold btn-sm" data-export="student-engagement" data-format="excel"><i class="ti ti-table"></i> Engagement Excel</button>
          </div>
        </div>
        <div class="sec-card" style="grid-column:1/-1;margin-top:8px;">
          <div class="sec-header">
            <h4>تقرير مشاركة المعلمين — كل التفاصيل</h4>
            <div style="display:flex;gap:8px;align-items:center;">
              <select id="te-days" class="form-control" style="width:auto;padding:6px 10px;font-size:12px;">
                <option value="7">آخر 7 أيام</option>
                <option value="30" selected>آخر 30 يوم</option>
                <option value="90">آخر 90 يوم</option>
              </select>
            </div>
          </div>
          <p style="margin:0;padding:0 16px 10px;font-size:12px;color:var(--text-muted);">
            نسبة المشاركة = عدد الأيام التي قام فيها المعلم بأي نشاط (رفع مادة، واجب، امتحان، لعبة، حضور، رسالة، تصحيح) ÷ عدد أيام الفترة المختارة. اضغط على أيقونة العين لعرض كل ما رفعه المعلم وكل ما قام به بالتفصيل.
          </p>
          <div class="table-wrap">
            <table class="data-table" id="te-table">
              <thead><tr>
                <th>المعلم</th><th>نسبة المشاركة</th>
                <th class="hide-mobile">مواد مرفوعة</th><th class="hide-mobile">واجبات</th>
                <th class="hide-mobile">امتحانات</th><th class="hide-mobile">ألعاب</th>
                <th class="hide-mobile">بنك أسئلة</th><th class="hide-mobile">حضور</th>
                <th class="hide-mobile">رسائل</th><th>آخر نشاط</th><th>التفاصيل</th>
              </tr></thead>
              <tbody><tr><td colspan="11" style="padding:20px;color:#888;">Loading…</td></tr></tbody>
            </table>
          </div>
        </div>`;
      wirePdfButtons(target);
      target.querySelectorAll('[data-export]').forEach((btn) => btn.addEventListener('click', async () => {
        try {
          const type = btn.getAttribute('data-export');
          const format = btn.getAttribute('data-format') || 'csv';
          await BLSReports.downloadCsv(type, { format });
          BLS.toast(format === 'excel' ? 'Excel file downloaded' : 'CSV downloaded');
        } catch (e) { BLS.toast(e.message, 'error'); }
      }));
      const daysSelect = document.getElementById('te-days');
      if (daysSelect) daysSelect.addEventListener('change', () => renderTeacherEngagementTable(daysSelect.value));
      renderTeacherEngagementTable(daysSelect ? daysSelect.value : 30);
    },

    'teacher:settings': async () => { await LOADERS['student:settings'](); },
    'parent:settings': async () => { await LOADERS['student:settings'](); },
    'admin:settings': async () => {
      const me = await api('/auth/me');
      const user = me.user || {};
      const content = document.querySelector('.content');
      if (content) {
        content.innerHTML = `
          <div class="sec-card" style="margin-bottom:16px;"><div class="sec-header"><h4>Admin Profile</h4></div>
            <div style="padding:20px;display:flex;gap:16px;align-items:center;flex-wrap:wrap;">
              ${av(user.fullName, user.avatarUrl, 72)}
              <div style="flex:1;min-width:180px;">
                <h4 style="margin:0 0 4px;">${esc(user.fullName || 'Admin')}</h4>
                <p class="text-muted" style="margin:0 0 10px;">${esc(user.email || '')}</p>
                <label class="btn btn-outline btn-sm" style="cursor:pointer;">
                  <i class="ti ti-camera"></i> Change photo
                  <input type="file" id="admin-avatar-file" accept="image/png,image/jpeg,image/webp" style="display:none;"/>
                </label>
              </div>
            </div>
          </div>
          <div class="grid-2">
            <div class="sec-card"><div class="sec-header"><h4>Change Password</h4></div><div style="padding:20px;">
              <div class="form-group"><label>Current Password</label><input type="password" class="form-control"/></div>
              <div class="form-group"><label>New Password</label><input type="password" class="form-control"/></div>
              <div class="form-group"><label>Confirm Password</label><input type="password" class="form-control"/></div>
              <button class="btn btn-primary" id="pwd-update">Update Password</button>
            </div></div>
            <div class="sec-card"><div class="sec-header"><h4>School Branding</h4></div>
              <div style="padding:16px;font-size:13px;color:#555;">
                <p>School-wide branding is managed via static assets and portal pages. No settings API is available.</p>
              </div>
            </div>
          </div>
          <div id="admin-2fa-slot"></div>
          <div class="sec-card"><div class="sec-header"><h4>Notifications</h4></div>
            <div style="padding:20px;">
              <button class="btn btn-outline" onclick="location.href='notification-settings.html'"><i class="ti ti-bell"></i> Push Notification Settings</button>
            </div>
          </div>`;
        afterAvatars(content);
        const avInput = document.getElementById('admin-avatar-file');
        if (avInput) {
          avInput.onchange = async () => {
            try { await uploadAvatarFor(user, avInput, () => LOADERS['admin:settings']()); }
            catch (e) { BLS.toast(e.message || 'Upload failed', 'error'); }
          };
        }
      }
      await LOADERS['student:settings']();
      if (window.BLSAdmin2FA) {
        const slot = document.getElementById('admin-2fa-slot');
        if (slot) BLSAdmin2FA.mountAdmin2FA(slot);
      }
    },
  };

  window.BLSPages = {
    hydrate(role, page, attempt = 0) {
      if (SKIP.has(page)) return;
      const key = `${role}:${page}`;
      const fn = LOADERS[key];
      if (!fn) return;
      const token = typeof localStorage !== 'undefined' && localStorage.getItem('bls_access');
      const needsChild = role === 'parent' && document.querySelector('.child-switch');
      const ready = window.API && typeof BLSAuth !== 'undefined' && token
        && (!page.includes('reports') || window.BLSReports)
        && (!needsChild || window.BLSParentChild);
      if (!ready) {
        if (attempt < 30) setTimeout(() => this.hydrate(role, page, attempt + 1), 100);
        return;
      }
      Promise.resolve()
        .then(() => fn())
        .then(() => {
          if (window.BLSLang) {
            try { BLSLang.apply(); } catch (_) { /* ignore */ }
          }
        })
        .catch((err) => {
          console.warn('[BLSPages]', key, err.message);
          document.querySelectorAll('.assign-grid, .data-table tbody').forEach((el) => {
            if (el && /loading/i.test(el.textContent)) {
              const msg = window.BLSLang
                ? BLSLang.tx(`Failed to load: ${err.message}`)
                : `Failed to load: ${esc(err.message)}`;
              el.innerHTML = `<div style="padding:20px;color:#c44;">${msg}</div>`;
            }
          });
        });
    },
  };
})();
