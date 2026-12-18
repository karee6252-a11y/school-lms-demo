/* Bristol — Live page hydrators: connect dashboard pages to the API */
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dn = (u) => (window.BLS && typeof BLS.displayName === 'function')
    ? BLS.displayName(u)
    : (u?.fullName || '');

  /** Unified Teacher Name (Subject) label — never empty parentheses. */
  const tLabel = (itemOrName, subjectsOpt) => {
    if (window.BLSSubjects?.formatTeacherFromItem && itemOrName && typeof itemOrName === 'object' && subjectsOpt == null) {
      return BLSSubjects.formatTeacherFromItem(itemOrName) || '';
    }
    if (window.BLSSubjects?.formatTeacherLabel) {
      return BLSSubjects.formatTeacherLabel(itemOrName, subjectsOpt) || '';
    }
    const name = typeof itemOrName === 'string'
      ? itemOrName
      : (itemOrName?.fullName || itemOrName?.teacherName || itemOrName?.uploaderName
        || itemOrName?.actorName || itemOrName?.name || itemOrName?.peerName || '');
    let subjects = subjectsOpt;
    if (subjects == null && itemOrName && typeof itemOrName === 'object') {
      if (Array.isArray(itemOrName.subjects) && itemOrName.subjects.length) subjects = itemOrName.subjects;
      else if (Array.isArray(itemOrName.peerSubjects) && itemOrName.peerSubjects.length) subjects = itemOrName.peerSubjects;
      else if (Array.isArray(itemOrName.teacherSubjects) && itemOrName.teacherSubjects.length) subjects = itemOrName.teacherSubjects;
      else if (itemOrName.subject || itemOrName.courseSubject || itemOrName.folderSubject) {
        subjects = [itemOrName.subject || itemOrName.courseSubject || itemOrName.folderSubject];
      } else if (itemOrName.metadata?.subjects) subjects = itemOrName.metadata.subjects;
      else if (itemOrName.metadata?.subject || itemOrName.metadata?.department) {
        subjects = [itemOrName.metadata.subject || itemOrName.metadata.department];
      }
    }
    const list = [...new Set((Array.isArray(subjects) ? subjects : [])
      .map((s) => String(s || '').trim())
      .filter((s) => s && s !== 'undefined' && s !== 'null'))];
    if (!name) return '';
    if (!list.length) return name;
    return `${name} (${list.join(', ')})`;
  };
  const tLabelEsc = (itemOrName, subjectsOpt) => esc(tLabel(itemOrName, subjectsOpt));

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

  const fmtDate = (d) => {
    if (!d) return '—';
    const iso = String(d).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) {
      const y = Number(iso[1]); const mo = Number(iso[2]); const day = Number(iso[3]);
      const dow = new Date(Date.UTC(y, mo - 1, day, 12, 0, 0)).getUTCDay();
      const daysEn = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const daysAr = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
      const monthsEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const ar = window.BLSLang && BLSLang.isAr();
      const wd = ar ? daysAr[dow] : daysEn[dow];
      return `${wd} — ${day} ${monthsEn[mo - 1]} ${y}`;
    }
    const locale = (window.BLSLang && BLSLang.isAr()) ? 'ar-EG' : 'en-GB';
    return new Date(d).toLocaleDateString(locale, {
      timeZone: 'Africa/Cairo',
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };
  const fmtDateTime = (d) => {
    if (window.BLS?.formatDateTime) return BLS.formatDateTime(d);
    if (window.BLSApp?.formatDateTime) return BLSApp.formatDateTime(d);
    if (!d) return '—';
    return new Date(d).toLocaleString('en-GB', {
      timeZone: 'Africa/Cairo',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };
  const empty = (msg) => `<div class="cl-empty" style="padding:22px;color:#888;text-align:center;font-size:13px;">${esc(msg)}</div>`;
  const monthlyGradeValue = (item) => {
    if (item.result_status === 'absent') return 'غ — Absent';
    if (item.grade_label != null && String(item.grade_label).trim()) return esc(item.grade_label);
    if (item.score != null && item.max_score != null) return `${esc(item.score)} / ${esc(item.max_score)}`;
    return '—';
  };
  const monthlyGradesMarkup = (months, emptyMessage = 'No monthly grades recorded yet.') => {
    if (!Array.isArray(months) || !months.length) return empty(emptyMessage);
    const groups = new Map();
    months.forEach((item) => {
      if (!groups.has(item.month_key)) groups.set(item.month_key, { label: item.month_label || item.month_key, items: [] });
      groups.get(item.month_key).items.push(item);
    });
    return [...groups.values()].map((group, index) => `
      <details${index === 0 ? ' open' : ''} style="border:1px solid #e5e7eb;border-radius:10px;padding:12px;margin:10px 0;">
        <summary style="cursor:pointer;font-weight:700;color:#1B2E6B;margin-bottom:10px;">${esc(group.label)}</summary>
        <div class="table-wrap"><table class="data-table"><thead><tr><th>SUBJECT</th><th>SCORE / GRADE</th></tr></thead><tbody>
          ${group.items.map((item) => `<tr><td><strong>${esc(item.subject)}</strong></td><td>${monthlyGradeValue(item)}</td></tr>`).join('')}
        </tbody></table></div>
      </details>`).join('');
  };

  const SCHEDULE_IMG_ACCEPT = 'image/png,image/jpeg,image/jpg,image/webp,.png,.jpg,.jpeg,.webp';
  const SCHEDULE_IMG_MAX = 5 * 1024 * 1024;

  function hydrateScheduleImages(root) {
    if (!root) return;
    root.querySelectorAll('[data-sched-img]').forEach((img) => {
      const url = img.getAttribute('data-sched-img');
      if (!url) return;
      if (/^(blob:|data:)/i.test(url)) { img.src = url; return; }
      const load = async () => {
        try {
          if (window.BLSAuth?.avatarBlobUrl) img.src = await BLSAuth.avatarBlobUrl(url);
          else if (window.BLSAuth?.fileUrl) img.src = BLSAuth.fileUrl(url);
          else img.src = url;
        } catch {
          img.removeAttribute('src');
          img.alt = 'Image unavailable';
        }
      };
      load();
    });
  }

  function scheduleImageHtml(imageUrl) {
    if (!imageUrl) return '';
    return `<div class="week-slot-img" data-exam-authored data-no-translate translate="no">
      <img data-sched-img="${esc(imageUrl)}" alt="" loading="lazy"/>
    </div>`;
  }

  function validateScheduleImageFile(file) {
    if (!file) return 'Choose an image';
    const mime = String(file.type || '').toLowerCase();
    const name = String(file.name || '').toLowerCase();
    const okMime = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(mime);
    const okExt = /\.(png|jpe?g|webp)$/.test(name);
    if (!okMime && !okExt) return 'Only PNG, JPG, or WEBP images are allowed';
    if (file.size > SCHEDULE_IMG_MAX) return 'Image too large (max 5 MB)';
    return null;
  }

  /** Render weekly timetable from schedule_slots (day 0=Sun … 6=Sat). */
  function renderWeekSchedule(schedule, opts = {}) {
    const meId = opts.currentUserId || window.BLSAuth?.user?.id || '';
    const canManage = !!opts.canManage;
    const days = [
      { i: 6, en: 'Saturday', ar: 'السبت' },
      { i: 0, en: 'Sunday', ar: 'الأحد' },
      { i: 1, en: 'Monday', ar: 'الإثنين' },
      { i: 2, en: 'Tuesday', ar: 'الثلاثاء' },
      { i: 3, en: 'Wednesday', ar: 'الأربعاء' },
      { i: 4, en: 'Thursday', ar: 'الخميس' },
      { i: 5, en: 'Friday', ar: 'الجمعة' },
    ];
    const byDay = new Map(days.map((d) => [d.i, []]));
    for (const s of schedule || []) {
      const day = Number(s.dayOfWeek);
      if (!byDay.has(day)) byDay.set(day, []);
      byDay.get(day).push(s);
    }
    for (const list of byDay.values()) {
      list.sort((a, b) => String(a.startTime || '').localeCompare(String(b.startTime || '')));
    }
    const blocks = days.map((d) => {
      const slots = byDay.get(d.i) || [];
      const rows = slots.length
        ? slots.map((s, idx) => {
          const teacher = s.teacherName
            ? tLabel({ teacherName: s.teacherName, subject: s.subject, subjects: s.subjects })
            : '';
          const mine = canManage && meId && String(s.teacherId || '') === String(meId);
          const actions = mine
            ? `<div class="week-slot-actions">
                <button type="button" class="btn btn-outline btn-sm" data-sched-edit="${esc(s.id)}"><i class="ti ti-edit"></i> Edit</button>
                <button type="button" class="btn btn-outline btn-sm" data-sched-del="${esc(s.id)}"><i class="ti ti-trash"></i> Delete</button>
              </div>`
            : '';
          return `<li class="week-slot" data-slot-id="${esc(s.id)}">
            <span class="week-period">Period ${idx + 1}</span>
            <span class="week-title" data-authored-content data-schedule-authored data-no-translate translate="no">${esc(s.title || '—')}</span>
            ${s.grade ? `<span class="week-meta">${esc(s.grade)}</span>` : ''}
            ${teacher ? `<span class="week-meta">${esc(teacher)}</span>` : ''}
            <span class="week-time">${esc(s.startTime || '')}${s.endTime ? ` – ${esc(s.endTime)}` : ''}${s.room ? ` · ${esc(s.room)}` : ''}</span>
            ${scheduleImageHtml(s.imageUrl)}
            ${actions}
          </li>`;
        }).join('')
        : '<li class="week-slot empty">No lessons scheduled</li>';
      return `<section class="week-day">
        <h5>${esc(d.en)} <span class="text-muted">— ${esc(d.ar)}</span></h5>
        <ul>${rows}</ul>
      </section>`;
    }).join('');
    if (!(schedule || []).length) return empty('No schedule slots yet for your classes.');
    return `<div class="week-schedule-grid">${blocks}</div>`;
  }

  function ensureScheduleSlotModal() {
    let overlay = document.getElementById('sched-slot-modal');
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'sched-slot-modal';
    overlay.innerHTML = `<div class="modal" style="max-width:520px;">
      <div class="modal-header"><h3 id="sched-slot-title">Schedule Slot</h3>
        <button class="modal-close" type="button" data-close><i class="ti ti-x"></i></button></div>
      <div class="modal-body">
        <input type="hidden" id="sched-slot-id"/>
        <div class="form-group"><label>Title</label><input class="form-control" id="sched-f-title" placeholder="e.g. English"/></div>
        <div class="form-row">
          <div class="form-group"><label>Day</label>
            <select class="form-control" id="sched-f-day">
              <option value="0">Sunday</option><option value="1">Monday</option><option value="2">Tuesday</option>
              <option value="3">Wednesday</option><option value="4">Thursday</option>
              <option value="5">Friday</option><option value="6">Saturday</option>
            </select>
          </div>
          <div class="form-group"><label>Room (optional)</label><input class="form-control" id="sched-f-room" placeholder="e.g. Lab 1"/></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Start</label><input class="form-control" id="sched-f-start" type="time" value="08:00"/></div>
          <div class="form-group"><label>End</label><input class="form-control" id="sched-f-end" type="time" value="09:00"/></div>
        </div>
        <div class="form-group"><label>Class / Grade</label><select class="form-control" id="sched-f-grade"><option value="">— Select class —</option></select></div>
        <div class="form-group">
          <label>Image (Optional)</label>
          <input class="form-control" id="sched-f-image" type="file" accept="${SCHEDULE_IMG_ACCEPT}"/>
          <p style="font-size:11px;color:#888;margin:6px 0 0;">PNG, JPG, or WEBP — max 5 MB</p>
          <div class="sched-img-preview" id="sched-f-preview" hidden></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
            <button type="button" class="btn btn-outline btn-sm" id="sched-f-clear-img" hidden>Remove image</button>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-outline" type="button" data-close>Cancel</button>
        <button class="btn btn-primary" type="button" id="sched-f-save">Save</button>
      </div>
    </div>`;
    document.body.appendChild(overlay);
    return overlay;
  }

  async function openScheduleSlotEditor({ slot = null, grades = [], onSaved } = {}) {
    const overlay = ensureScheduleSlotModal();
    const gradeSel = overlay.querySelector('#sched-f-grade');
    const opts = ['<option value="">— Select class —</option>']
      .concat((grades || []).map((g) => `<option value="${esc(g)}">${esc(g)}</option>`));
    gradeSel.innerHTML = opts.join('');
    overlay.querySelector('#sched-slot-title').textContent = slot ? 'Edit Schedule Slot' : 'Add Schedule Slot';
    overlay.querySelector('#sched-slot-id').value = slot?.id || '';
    overlay.querySelector('#sched-f-title').value = slot?.title || '';
    overlay.querySelector('#sched-f-day').value = String(slot?.dayOfWeek ?? 0);
    overlay.querySelector('#sched-f-start').value = String(slot?.startTime || '08:00').slice(0, 5);
    overlay.querySelector('#sched-f-end').value = String(slot?.endTime || '09:00').slice(0, 5);
    overlay.querySelector('#sched-f-room').value = slot?.room || '';
    if (slot?.grade) gradeSel.value = slot.grade;
    const fileInput = overlay.querySelector('#sched-f-image');
    fileInput.value = '';
    let pendingFile = null;
    let imageUrl = slot?.imageUrl || null;
    let clearImage = false;
    const preview = overlay.querySelector('#sched-f-preview');
    const clearBtn = overlay.querySelector('#sched-f-clear-img');

    const paintPreview = async () => {
      if (pendingFile) {
        const url = URL.createObjectURL(pendingFile);
        preview.hidden = false;
        preview.innerHTML = `<img src="${url}" alt="Preview"/>`;
        clearBtn.hidden = false;
        return;
      }
      if (imageUrl && !clearImage) {
        preview.hidden = false;
        preview.innerHTML = `<img data-sched-img="${esc(imageUrl)}" alt="Current"/>`;
        hydrateScheduleImages(preview);
        clearBtn.hidden = false;
        return;
      }
      preview.hidden = true;
      preview.innerHTML = '';
      clearBtn.hidden = true;
    };
    await paintPreview();

    const close = () => { overlay.style.display = 'none'; };
    overlay.querySelectorAll('[data-close]').forEach((b) => {
      b.onclick = close;
    });
    fileInput.onchange = () => {
      const f = fileInput.files?.[0] || null;
      if (!f) { pendingFile = null; paintPreview(); return; }
      const err = validateScheduleImageFile(f);
      if (err) {
        BLS.toast(err, 'error');
        fileInput.value = '';
        pendingFile = null;
        return;
      }
      pendingFile = f;
      clearImage = false;
      paintPreview();
    };
    clearBtn.onclick = () => {
      pendingFile = null;
      clearImage = true;
      imageUrl = null;
      fileInput.value = '';
      paintPreview();
    };

    const saveBtn = overlay.querySelector('#sched-f-save');
    saveBtn.onclick = async () => {
      const title = overlay.querySelector('#sched-f-title').value.trim();
      const dayOfWeek = parseInt(overlay.querySelector('#sched-f-day').value || '0', 10);
      const startTime = overlay.querySelector('#sched-f-start').value;
      const endTime = overlay.querySelector('#sched-f-end').value;
      const room = overlay.querySelector('#sched-f-room').value.trim();
      const grade = gradeSel.value.trim();
      if (!title || !startTime || !endTime) {
        BLS.toast('Title, start, and end time are required', 'error');
        return;
      }
      const isAdmin = (window.BLSAuth?.user?.role === 'admin');
      if (!grade && !isAdmin) {
        BLS.toast('Select a class', 'error');
        return;
      }
      saveBtn.disabled = true;
      try {
        let nextImageUrl = imageUrl;
        if (pendingFile) {
          const up = await API.school.schedule.uploadImage(pendingFile);
          nextImageUrl = up.url || up.file?.url;
          if (!nextImageUrl) throw new Error('Upload failed');
        } else if (clearImage) {
          nextImageUrl = null;
        }
        const body = {
          title, dayOfWeek, startTime, endTime,
          room: room || undefined,
          grade: grade || undefined,
        };
        if (pendingFile || clearImage) body.imageUrl = nextImageUrl;
        if (slot?.id) {
          await API.school.schedule.update(slot.id, body);
          BLS.toast('Schedule updated');
        } else {
          await API.school.schedule.create(body);
          BLS.toast('Schedule slot saved');
        }
        close();
        if (onSaved) onSaved();
      } catch (e) {
        BLS.toast(e.message || 'Could not save slot', 'error');
      } finally {
        saveBtn.disabled = false;
      }
    };

    overlay.style.display = 'flex';
  }

  /** Fetch every user for a role (paginated). Optional server-side search. */
  /** One page of users (server-side). Prefer this over loading entire rosters. */
  async function fetchUsersPage(role, { search = '', limit = 50, offset = 0 } = {}) {
    const params = new URLSearchParams({
      role: String(role),
      limit: String(Math.min(Math.max(limit, 1), 100)),
      offset: String(Math.max(offset, 0)),
    });
    const q = String(search || '').trim();
    if (q) params.set('search', q);
    const res = await api(`/users?${params}`);
    return {
      users: res.users || [],
      total: typeof res.total === 'number' ? res.total : (res.users || []).length,
      limit: res.limit ?? limit,
      offset: res.offset ?? offset,
    };
  }

  /** @deprecated Prefer fetchUsersPage — kept for rare full scans (HOD lists). Cap pages. */
  async function fetchAllUsers(role, { search = '', pageSize = 100 } = {}) {
    const out = [];
    let offset = 0;
    const size = Math.min(Math.max(pageSize, 50), 100);
    for (let guard = 0; guard < 50; guard += 1) {
      const page = await fetchUsersPage(role, { search, limit: size, offset });
      out.push(...page.users);
      if (out.length >= page.total || page.users.length < size) break;
      offset += size;
    }
    return out;
  }

  function debounce(fn, ms = 280) {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), ms);
    };
  }

  function setHtml(sel, html) {
    const el = document.querySelector(sel);
    if (el) el.innerHTML = html;
  }

  function setUploadProgress(modal, pct, text) {
    if (!modal) return;
    let bar = modal.querySelector('.bls-upload-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'bls-upload-bar';
      bar.innerHTML = '<div class="bls-upload-bar-track"><div class="bls-upload-bar-fill"></div></div><span class="bls-upload-bar-txt"></span>';
      const footer = modal.querySelector('.modal-footer');
      if (footer) footer.insertBefore(bar, footer.firstChild);
      else modal.appendChild(bar);
    }
    bar.classList.add('show');
    const fill = bar.querySelector('.bls-upload-bar-fill');
    const txt = bar.querySelector('.bls-upload-bar-txt');
    if (fill) fill.style.width = `${Math.max(0, Math.min(100, pct || 0))}%`;
    if (txt) txt.textContent = text || `${pct || 0}%`;
  }

  function hideUploadBar(modal) {
    const bar = modal && modal.querySelector('.bls-upload-bar');
    if (bar) bar.classList.remove('show');
  }

  function assertUploadFile(file, { required = false, acceptExt } = {}) {
    const max = (window.BLSAuth && BLSAuth.MAX_UPLOAD_BYTES) || (200 * 1024 * 1024);
    if (!file) {
      if (required) throw new Error('Please choose a file first.');
      return;
    }
    /* size===0 may still hydrate on Android after ensureReadableFile — only hard-fail
       when the caller already cloned/verified and size is still empty. */
    if (file._blsLocalCopy && !file.size) {
      throw new Error('Could not read this file. Download it to the phone first, then upload.');
    }
    if (file.size > max) throw new Error('File too large (max 200 MB).');
    if (acceptExt && acceptExt.length) {
      const name = String(file.name || '').toLowerCase();
      if (!acceptExt.some((ext) => name.endsWith(ext))) {
        throw new Error('Please upload a PDF or image (JPG, PNG, WEBP).');
      }
    }
  }

  function wireForm(modalId, onSubmit) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    const nodes = modal.querySelectorAll('[data-assign-save], .modal-footer .btn-primary, .modal-footer .btn-gold, .modal-header .btn-primary');
    const buttons = nodes.length ? [...nodes] : [...modal.querySelectorAll('.btn-primary, .btn-gold')];
    buttons.forEach((btn) => {
      if (!btn || btn.dataset.live) return;
      btn.dataset.live = '1';
      btn.type = 'button';
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (btn.disabled) return;
        const prev = btn.innerHTML;
        buttons.forEach((b) => { b.disabled = true; });
        btn.innerHTML = '<i class="ti ti-loader"></i> Saving…';
        try {
          await onSubmit(modal, {
            onProgress: (p) => {
              const pct = (p && p.percent) || 0;
              const processing = p && (p.phase === 'processing' || pct >= 100);
              if (processing) {
                setUploadProgress(modal, 100, 'Saving…');
                btn.innerHTML = '<i class="ti ti-loader"></i> Saving…';
              } else {
                setUploadProgress(modal, pct, `Uploading ${pct}%`);
                btn.innerHTML = `<i class="ti ti-loader"></i> ${pct}%`;
              }
            },
          });
          BLS.closeModal(modalId);
          BLS.toast('Saved successfully');
        } catch (err) {
          BLS.toast(err.message || 'Failed', 'error');
        } finally {
          buttons.forEach((b) => { b.disabled = false; });
          btn.innerHTML = prev;
          hideUploadBar(modal);
        }
      });
    });
  }

  function ensureAssignCreateVisible() {
    const modal = document.getElementById('new-assign');
    if (!modal) return;
    if (!document.getElementById('bls-assign-create-css')) {
      const s = document.createElement('style');
      s.id = 'bls-assign-create-css';
      s.textContent = '#new-assign .modal{display:flex !important;flex-direction:column !important;max-height:88vh;max-height:88dvh;overflow:hidden !important}#new-assign .modal-body{overflow-y:auto !important;flex:1 1 auto !important;min-height:0 !important}#new-assign .modal-header,#new-assign .modal-footer{flex-shrink:0 !important}#new-assign .modal-footer{display:flex !important;flex-direction:column !important;gap:10px;z-index:6;background:var(--surface,#fff)}#new-assign .modal-footer .btn,#new-assign [data-assign-save]{width:100%;min-height:48px}#new-assign [data-assign-save],#new-assign #assign-create-btn{order:-1}#new-assign .modal-header [data-assign-save]{width:auto;min-height:40px;margin-inline-start:auto;order:0}@media(min-width:768px){#new-assign .modal-footer{flex-direction:row !important;justify-content:flex-end}#new-assign .modal-footer .btn{width:auto}#new-assign .modal-footer [data-assign-save]{order:2;width:auto}}';
      document.head.appendChild(s);
    }
    const header = modal.querySelector('.modal-header');
    const footer = modal.querySelector('.modal-footer');
    let btn = modal.querySelector('#assign-create-btn') || footer?.querySelector('.btn-primary');
    if (btn) {
      btn.setAttribute('data-assign-save', '1');
      btn.type = 'button';
      if (footer && footer.firstElementChild !== btn) footer.insertBefore(btn, footer.firstChild);
    }
    if (header && btn && !header.querySelector('[data-assign-save]')) {
      const top = btn.cloneNode(true);
      top.id = 'assign-create-btn-top';
      top.setAttribute('data-assign-save', '1');
      top.type = 'button';
      top.style.cssText = 'min-height:40px;padding:8px 14px;flex-shrink:0;margin-inline-start:auto;';
      const close = header.querySelector('.modal-close');
      header.insertBefore(top, close || null);
    }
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

  async function renderTeacherEngagementTable(days, extraQs = '') {
    const tbody = document.querySelector('#te-table tbody');
    if (!tbody) return;
    const sheet = (document.querySelector('[data-te-sheet].active')?.getAttribute('data-te-sheet'))
      || document.getElementById('te-sheet')?.value
      || 'active';
    const inactive = sheet === 'inactive';
    tbody.innerHTML = `<tr><td colspan="12" style="padding:20px;color:#888;">Loading…</td></tr>`;
    try {
      const q = new URLSearchParams();
      if (days) q.set('days', String(days));
      if (extraQs) {
        const more = new URLSearchParams(extraQs);
        more.forEach((v, k) => { if (v) q.set(k, v); });
      }
      if (!q.has('sheet')) q.set('sheet', sheet);
      const data = await api(`/school/reports/teacher-engagement?${q.toString()}`);
      const teachers = data.teachers || [];
      const summary = data.summary || {};
      const kpiEl = document.getElementById('te-kpi');
      if (kpiEl) {
        kpiEl.innerHTML = `
          <div class="rpt-kpi"><div class="lbl">Total Teachers</div><div class="val">${summary.totalTeachers ?? '—'}</div></div>
          <div class="rpt-kpi"><div class="lbl">Active Teachers</div><div class="val">${summary.activeTeachers ?? summary.active ?? '—'}</div></div>
          <div class="rpt-kpi"><div class="lbl">Inactive Teachers</div><div class="val">${summary.inactiveTeachers ?? summary.none ?? '—'}</div></div>`;
      }
      const thead = document.querySelector('#te-table thead tr');
      if (thead) {
        if (inactive) {
          thead.innerHTML = `<th>Teacher</th><th>Subject</th>
            <th class="hide-mobile">Stage</th><th class="hide-mobile">Grade</th><th class="hide-mobile">Class</th>
            <th>Status</th><th>Last Qualifying Activity</th><th></th>`;
        } else {
          thead.innerHTML = `<th>Teacher</th><th>Subject</th>
            <th class="hide-mobile">Stage</th><th class="hide-mobile">Grade</th><th class="hide-mobile">Class</th>
            <th>Assignments</th><th>Exams</th><th class="hide-mobile">Content</th>
            <th class="hide-mobile">Games</th><th class="hide-mobile">Announcements</th>
            <th>Last Qualifying Activity</th><th>Status</th><th></th>`;
        }
      }
      if (!teachers.length) {
        tbody.innerHTML = `<tr><td colspan="13" class="rpt-state">${inactive
          ? 'No inactive teachers for the current filters — every scoped teacher has at least one qualifying activity.'
          : 'No active teachers match the current filters.'}</td></tr>`;
        return;
      }
      tbody.innerHTML = teachers.map((t) => {
        const isInactive = t.activityStatus === 'inactive' || t.activityStatus === 'none';
        const statusColor = isInactive ? '#C44' : '#2E7D52';
        const statusLabel = t.activityStatusLabel || (isInactive ? 'Inactive' : 'Active');
        const lastActive = t.lastActivityAt || t.lastQualifyingActivityAt
          ? fmtDate(t.lastActivityAt || t.lastQualifyingActivityAt)
          : 'Never';
        const teacherCell = `<td data-label="Teacher"><strong>${esc(t.fullName)}</strong>${t.subject && t.subject !== '—' ? ` <span style="font-size:12px;color:var(--text-muted);">(${esc(t.subject)})</span>` : ''}<div style="font-size:11px;color:#888;">${esc(t.email || '')}</div></td>
          <td data-label="Subject">${esc(t.subject || '—')}</td>
          <td class="hide-mobile" data-label="Stage">${esc(t.stage || '—')}</td>
          <td class="hide-mobile" data-label="Grade">${esc(t.grade || '—')}</td>
          <td class="hide-mobile" data-label="Class">${esc(t.className || '—')}</td>`;
        if (inactive || isInactive) {
          return `<tr>
            ${teacherCell}
            <td data-label="Status"><span style="font-weight:700;color:${statusColor};">${esc(statusLabel)}</span></td>
            <td data-label="Last Qualifying Activity">${esc(lastActive)}</td>
            <td data-label=""><button class="btn btn-outline btn-sm" data-te-detail="${t.id}" data-te-name="${esc(t.fullName)}" title="Details"><i class="ti ti-eye"></i> Details</button></td>
          </tr>`;
        }
        return `<tr>
          ${teacherCell}
          <td data-label="Assignments">${t.assignments ?? 0}</td>
          <td data-label="Exams">${t.exams ?? 0}</td>
          <td class="hide-mobile" data-label="Content">${t.lessons ?? 0}</td>
          <td class="hide-mobile" data-label="Games">${t.games ?? 0}</td>
          <td class="hide-mobile" data-label="Announcements">${t.announcements ?? 0}</td>
          <td data-label="Last Qualifying Activity">${esc(lastActive)}</td>
          <td data-label="Status"><span style="font-weight:700;color:${statusColor};">${esc(statusLabel)}</span></td>
          <td data-label=""><button class="btn btn-outline btn-sm" data-te-detail="${t.id}" data-te-name="${esc(t.fullName)}" title="Details"><i class="ti ti-eye"></i> Details</button></td>
        </tr>`;
      }).join('');
      tbody.querySelectorAll('[data-te-detail]').forEach((btn) => btn.addEventListener('click', () => {
        openTeacherEngagementDetail(btn.getAttribute('data-te-detail'), btn.getAttribute('data-te-name'));
      }));
    } catch (e) {
      tbody.innerHTML = `<tr><td colspan="13" style="padding:20px;color:#c44;">${esc(e.message)}</td></tr>`;
    }
  }

  function parentReload() {
    const page = document.body.dataset.blsPage;
    if (page && window.BLSPages) BLSPages.hydrate('parent', page, { force: true });
  }

  async function parentChildCtx() {
    if (!window.BLSParentChild) {
      const d = await api('/dashboard');
      const children = d.children || [];
      return { children, child: children[0] || null };
    }
    return BLSParentChild.getActiveChild(parentReload);
  }

  function parentStill(child) {
    const id = window.BLSParentChild && typeof BLSParentChild.currentId === 'function'
      ? BLSParentChild.currentId()
      : null;
    return !id || !child || id === child.id;
  }

  function parentNotifNavigate(rawUrl, body, children) {
    let dest = rawUrl || 'parent-notifications.html';
    let cid = null;
    try {
      const u = new URL(rawUrl || dest, location.origin);
      cid = u.searchParams.get('child');
      dest = u.origin === location.origin ? (u.pathname + u.search + u.hash) : 'parent-notifications.html';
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
      if (child && window.BLS?.toast) BLS.toast(`Viewing: ${dn(child)}`);
      if (!dest.includes('child=')) {
        dest += (dest.includes('?') ? '&' : '?') + `child=${encodeURIComponent(cid)}`;
      }
    }
    location.href = dest;
  }

  /** Student/Parent weekly-plan cards — no horizontal table scroll on mobile. */
  function renderWeeklyPlanCards(plans, { emptyMsg = 'No weekly plans yet.' } = {}) {
    const list = document.getElementById('plans-list');
    if (!list) return;
    if (!plans || !plans.length) {
      list.innerHTML = empty(emptyMsg);
      return;
    }
    list.innerHTML = plans.map((p) => {
      const week = fmtDate(p.weekStart) || '—';
      const classLabel = p.courseGrade || p.courseName || '—';
      const teacher = p.uploaderName
        ? tLabelEsc({ teacherName: p.uploaderName, subject: p.courseSubject, subjects: p.subjects })
        : '';
      const openBtn = p.attachmentUrl
        ? `<button type="button" class="btn btn-primary wp-open-btn" data-plan-id="${esc(p.id)}" data-file="${esc(p.attachmentUrl)}" data-fname="${esc(p.attachmentName || 'weekly-plan')}">
             <i class="ti ti-calendar-week"></i> Open Weekly Plan — فتح الخطة
           </button>`
        : `<span class="wp-no-file">No file attached</span>`;
      return `<article class="wp-card">
        <div class="wp-card-head">
          <div class="wp-day-badge"><i class="ti ti-calendar-week"></i></div>
          <div class="wp-card-titles">
            <h5 class="wp-card-title" data-authored-content data-weekly-plan-authored data-no-translate translate="no">${esc(p.title || 'Weekly Plan')}</h5>
            <div class="wp-card-week">${esc(week)}</div>
          </div>
        </div>
        <div class="wp-card-meta">
          <div class="wp-meta-row"><span class="wp-meta-label">Class</span><span>${esc(classLabel)}${p.courseName && p.courseGrade ? ` · ${esc(p.courseName)}` : ''}</span></div>
          ${teacher ? `<div class="wp-meta-row"><span class="wp-meta-label">Teacher</span><span>${teacher}</span></div>` : ''}
          ${p.notes ? `<div class="wp-card-notes" data-authored-content data-weekly-plan-authored data-no-translate translate="no">${esc(p.notes)}</div>` : ''}
        </div>
        <div class="wp-card-actions">${openBtn}</div>
      </article>`;
    }).join('');
    list.querySelectorAll('[data-file]').forEach((b) => b.addEventListener('click', async () => {
      try { await BLSAuth.openFile(b.getAttribute('data-file'), b.getAttribute('data-fname')); }
      catch (e) { BLS.toast(e.message || 'Could not open file', 'error'); }
    }));
    const planId = new URLSearchParams(location.search).get('planId');
    if (planId) requestAnimationFrame(() => {
      const button = list.querySelector(`[data-plan-id="${CSS.escape(planId)}"]`);
      button?.closest('.wp-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      button?.classList.add('notification-target');
      button?.click();
    });
  }

  const LOADERS = {
    'student:dashboard': async () => {
      const d = await api('/dashboard');
      const u = d.user || {};
      const s = d.stats || {};
      const wb = document.querySelector('.welcome-bar');
      if (wb) {
        wb.querySelector('h3').textContent = `Good morning, ${dn(u) || 'Student'}`;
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
              `<div class="list-item" onclick="location.href='student-materials.html'"><div class="li-icon" style="background:#E8F0FF;color:#1B2E6B;"><i class="ti ti-file"></i></div><div class="li-info"><h5 data-lesson-authored data-no-translate>${esc(l.title)}</h5><p>${tLabelEsc(l)}${l.createdAt ? ` · ${fmtDateTime(l.createdAt)}` : ''}</p></div></div>`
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
      const state = { audience: document.querySelector('[data-lb-tab].active')?.getAttribute('data-lb-tab') || 'students' };

      const load = async () => {
        const limit = limitEl?.value || 25;
        const data = await api(`/points/leaderboard?limit=${limit}&audience=${encodeURIComponent(state.audience)}`);
        let rows = data.students || data.teachers || [];
        const q = (searchEl?.value || '').trim().toLowerCase();
        if (q) rows = rows.filter((s) => (s.fullName || '').toLowerCase().includes(q));
        if (meta) {
          if (state.audience === 'teachers') {
            meta.textContent = `${data.total || rows.length} teachers · ${data.strategy || 'percentile'} tiers`;
          } else {
            const scopeNote = data.scope?.type === 'per-class'
              ? ' · rank/tier within each class'
              : (data.scope?.grade ? ` · class ${data.scope.grade}` : '');
            meta.textContent = `${data.total || rows.length} students · ${data.strategy || 'percentile'} tiers${scopeNote}`;
          }
        }
        if (!rows.length) {
          body.innerHTML = `<tr><td colspan="5">${empty(state.audience === 'teachers' ? 'No teachers with points yet.' : 'No students with points yet.')}</td></tr>`;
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
      document.querySelectorAll('[data-lb-tab]').forEach((btn) => {
        btn.onclick = () => {
          state.audience = btn.getAttribute('data-lb-tab');
          document.querySelectorAll('[data-lb-tab]').forEach((b) => b.classList.toggle('active', b === btn));
          const title = document.getElementById('lb-title');
          if (title) title.textContent = state.audience === 'teachers' ? 'Teacher Points Leaderboard' : 'Student Points Leaderboard';
          if (searchEl) searchEl.placeholder = state.audience === 'teachers' ? 'Search teachers…' : 'Search students…';
          load();
        };
      });
      await load();
    },

    'student:assignments': async () => {
      const { assignments } = await api('/school/assignments');
      const grid = document.querySelector('.assign-grid');
      if (!grid) return;
      if (!assignments.length) { grid.innerHTML = empty('No assignments yet.'); return; }
      const fmtRelease = (iso) => {
        if (!iso) return '';
        try {
          return new Date(iso).toLocaleString('en-GB', {
            timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', year: 'numeric',
            hour: 'numeric', minute: '2-digit', hour12: true,
          });
        } catch { return String(iso); }
      };
      grid.innerHTML = assignments.map((a) => {
        const scheduled = a.released === false || a.availability === 'scheduled';
        if (scheduled) {
          return `<div class="assign-card" data-assignment-id="${esc(a.id)}" data-status="scheduled"><h5 class="assign-title" data-assignment-authored data-no-translate>${esc(a.title)}</h5><div class="meta">${esc(a.grade || '')} • ${tLabelEsc(a)}</div><div class="due" style="color:#1B2E6B;"><i class="ti ti-lock"></i> Available from: ${esc(fmtRelease(a.releaseAt))}</div><span class="tag tag-info">Scheduled</span><p style="font-size:12px;color:#666;margin-top:8px;">This assignment is not open yet.</p></div>`;
        }
        const st = a.studentStatus || 'pending';
        const tag = st === 'graded' ? 'tag-done' : st === 'submitted' ? 'tag-info' : 'tag-due';
        const label = st === 'graded' ? 'Graded' : st === 'submitted' ? 'Submitted' : 'Pending';
        const atts = Array.isArray(a.attachments) && a.attachments.length
          ? a.attachments
          : (a.attachmentUrl ? [{ url: a.attachmentUrl, name: a.attachmentName || 'Worksheet' }] : []);
        const typeTag = atts.length
          ? `<span class="tag tag-info" style="margin-left:6px;">${atts.length > 1 ? `${atts.length} files` : 'Worksheet'}</span>`
          : '<span class="tag" style="margin-left:6px;">Written</span>';
        const fileBtns = atts.map((f) => {
          const name = f.name || f.url || 'file';
          const isImg = /\.(png|jpe?g|webp)$/i.test(name) || /\.(png|jpe?g|webp)$/i.test(f.url || '');
          const icon = isImg ? 'ti-photo' : 'ti-file-type-pdf';
          return `<button class="btn btn-outline btn-sm" data-file="${esc(f.url)}" data-fname="${esc(name)}"><i class="ti ${icon}"></i> ${esc(name)}</button>`;
        }).join(' ');
        const submitLabel = atts.length ? 'Submit Completed Work' : 'Submit Answer';
        return `<div class="assign-card" data-assignment-id="${esc(a.id)}" data-status="${st}"><h5 class="assign-title" data-assignment-authored data-no-translate>${esc(a.title)}</h5><div class="meta">${esc(a.grade || '')} • ${tLabelEsc(a)}</div><div class="due"><i class="ti ti-upload"></i> Uploaded: ${fmtDateTime(a.createdAt)}</div><div class="due"><i class="ti ti-clock"></i> Due: ${fmtDate(a.dueDate)}</div><span class="tag ${tag}">${label}</span>${typeTag}${a.description ? `<p class="assign-body" data-assignment-authored data-no-translate style="font-size:12px;color:#666;margin-top:8px;">${esc(a.description)}</p>` : ''}${fileBtns ? `<div class="mt-md" style="display:flex;flex-wrap:wrap;gap:6px;">${fileBtns}</div>` : ''}${st === 'pending' ? `<div class="mt-md"><button class="btn btn-primary btn-sm" data-submit="${a.id}"><i class="ti ti-upload"></i> ${submitLabel}</button></div>` : ''}</div>`;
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
      const assignmentId = new URLSearchParams(location.search).get('assignmentId');
      if (assignmentId) requestAnimationFrame(() => {
        const target = grid.querySelector(`[data-assignment-id="${CSS.escape(assignmentId)}"]`);
        target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target?.classList.add('notification-target');
      });
      if (window.BLSDashboard) BLSDashboard.initFilters('#assign-filters', '.assign-card');
    },

    'student:grades': async () => {
      const monthlyBox = document.getElementById('monthly-grades-content');
      if (monthlyBox) {
        try {
          const { months = [] } = await api('/school/monthly-grades');
          if (!months.length) {
            monthlyBox.innerHTML = `<div style="padding:8px 0;color:#888;">No monthly grades recorded yet.</div>`;
          } else {
            const byMonth = new Map();
            months.forEach((item) => {
              if (!byMonth.has(item.month_key)) byMonth.set(item.month_key, { label: item.month_label, items: [] });
              byMonth.get(item.month_key).items.push(item);
            });
            const groups = [...byMonth.entries()];
            monthlyBox.innerHTML = `<div class="monthly-grade-tabs" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;">${groups.map(([key, group], index) =>
              `<button type="button" class="btn ${index === 0 ? 'btn-primary' : 'btn-outline'} btn-sm" data-month-key="${esc(key)}">${esc(group.label)}</button>`
            ).join('')}</div><div class="table-wrap"><table class="data-table"><thead><tr><th>SUBJECT</th><th>SCORE / GRADE</th></tr></thead><tbody id="monthly-grades-rows"></tbody></table></div>`;
            const renderMonth = (key) => {
              const selected = byMonth.get(key);
              const rows = document.getElementById('monthly-grades-rows');
              if (rows) rows.innerHTML = selected.items.map((item) =>
                `<tr><td><strong>${esc(item.subject)}</strong></td><td>${monthlyGradeValue(item)}</td></tr>`
              ).join('');
              monthlyBox.querySelectorAll('[data-month-key]').forEach((button) => {
                const active = button.dataset.monthKey === key;
                button.classList.toggle('btn-primary', active);
                button.classList.toggle('btn-outline', !active);
              });
            };
            monthlyBox.querySelectorAll('[data-month-key]').forEach((button) =>
              button.addEventListener('click', () => renderMonth(button.dataset.monthKey))
            );
            renderMonth(groups[0][0]);
          }
        } catch (error) {
          monthlyBox.innerHTML = `<div style="padding:8px 0;color:#888;">Monthly grades are temporarily unavailable.</div>`;
        }
      }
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
      const wb = document.querySelector('.welcome-bar h3');
      if (wb) wb.textContent = 'Grades recorded';
      const hdr = document.querySelector('.sec-header');
      if (hdr) wirePdfButtons(hdr);
    },

    'student:exams': async () => {
      const { exams } = await api('/school/exams');
      const box = document.querySelector('.sec-card');
      if (!box) return;
      if (!exams.length) {
        box.innerHTML = `<div class="sec-header"><h4 data-bls-bi>Online Exams — امتحانات أونلاين</h4></div>${empty('No online exams available. Your teacher will publish exams here.')}`;
        return;
      }
      const html = `<div class="sec-header"><h4 data-bls-bi>Online Exams — امتحانات أونلاين</h4><p style="font-size:12px;color:#888;" data-en="Answer questions directly in the browser" data-ar="أجب عن الأسئلة مباشرة من المتصفح">Answer questions directly in the browser</p></div>` +
        exams.map((e) => {
        const status = e.attemptStatus || null;
        const n = e.attemptNumber || 1;
        const done = status === 'submitted' || status === 'graded';
        const score = e.attemptScore != null ? `Score: ${e.attemptScore}` : (e.studentScore != null ? `Score: ${e.studentScore}` : '');
        const hist = Array.isArray(e.attempts) ? e.attempts : [];
        const statusName = { available: 'Available', in_progress: 'In progress', submitted: 'Submitted', graded: 'Graded' };
        const histHtml = hist.length > 1 || (hist.length === 1 && status === 'available')
          ? `<div class="exam-attempt-hist">${hist.map((a) => `<span>Attempt ${esc(a.attemptNumber)}: ${esc(statusName[a.status] || a.status)}${a.score != null ? ` · ${esc(a.score)}` : ''}</span>`).join('')}</div>`
          : '';
        let action;
        if (done) action = `<span class="tag tag-done">${esc(score || 'Submitted')}</span>
          <button class="btn btn-outline btn-sm" data-take="${e.id}"><i class="ti ti-eye"></i> Review answers</button>`;
        else if (status === 'available') action = `<button class="btn btn-primary btn-sm" data-take="${e.id}"><i class="ti ti-pencil"></i> Start Attempt ${esc(n)}</button>`;
        else if (status === 'in_progress') action = `<button class="btn btn-primary btn-sm" data-take="${e.id}"><i class="ti ti-pencil"></i> ${n > 1 ? `Continue Attempt ${esc(n)}` : 'Continue Exam'}</button>`;
        else action = `<button class="btn btn-primary btn-sm" data-take="${e.id}"><i class="ti ti-pencil"></i> Start Exam</button>`;
        return `<div class="list-item exam-li"><div class="li-icon" style="background:#FFF3E0;color:#BA7517;"><i class="ti ti-clipboard-check"></i></div>
          <div class="li-info exam-li-info"><h5 data-exam-authored data-no-translate>${esc(e.title)}</h5><p>${esc(e.grade || '')} • ${e.questionCount || 0} questions • ${tLabelEsc(e)}${e.durationMin ? ` • ${e.durationMin} min` : ''}</p>${histHtml}</div>
          <div class="exam-li-actions">${action}</div>
        </div>`;
      }).join('');
      box.innerHTML = html;
      box.querySelectorAll('[data-take]').forEach((btn) => btn.addEventListener('click', () => {
        if (!window.BLSExamUI) { BLS.toast('Exam module not loaded', 'error'); return; }
        BLSExamUI.openStudentExam(btn.getAttribute('data-take'), () => LOADERS['student:exams']());
      }));
      const examId = new URLSearchParams(location.search).get('examId');
      if (examId) {
        const target = box.querySelector(`[data-take="${CSS.escape(examId)}"]`);
        if (target) requestAnimationFrame(() => target.click());
        else {
          const exam = exams.find((item) => String(item.id) === String(examId));
          const title = new URLSearchParams(location.search).get('title');
          if (exam && title && window.BLS?.toast) BLS.toast(title, 'info');
          else if (!exam && window.BLS?.toast) BLS.toast('This exam is no longer available.', 'info');
        }
      }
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
      const me = window.BLSAuth?.currentUser || {};
      const meRole = me.role || '';
      const roleLabel = (r) => ({ student: 'طالب', parent: 'ولي أمر', teacher: 'معلم' }[r] || r || '');
      const contactLabel = (c) => {
        if (c?.role === 'teacher') {
          return tLabel(c) || c?.fullName || 'User';
        }
        const base = c?.fullName || 'User';
        return c?.role ? `${base} (${roleLabel(c.role)})` : base;
      };
      const peerDisplayName = (t) => {
        if (t?.peerRole === 'teacher') {
          return tLabel({ teacherName: t.peerName, subjects: t.peerSubjects || [] }) || t?.peerName || '';
        }
        return t?.peerName || '';
      };
      const peerSubLabel = (t) => roleLabel(t?.peerRole);
      const composeHint = (meRole === 'student' || meRole === 'parent')
        ? 'اختَر معلم فقط. الرسايل للمعلمين والطلاب وأولياء الأمور.'
        : 'اختَر طالب أو ولي أمر. للإعلان على فصل كامل استخدم Announcements.';
      const composePlaceholder = (meRole === 'student' || meRole === 'parent')
        ? 'Select teacher… — معلم'
        : 'Select recipient… — طالب أو ولي أمر';

      const layout = document.querySelector('.msg-layout');
      if (!layout) return;

      const keepPeer = layout.dataset.activePeer || '';
      const showCompose = layout.dataset.showCompose === '1' || meRole === 'teacher';
      if (!layout._markedRead) layout._markedRead = new Set();

      const contactsKey = 'blsMsgContacts';
      const contactsAtKey = 'blsMsgContactsAt';
      const CACHE_MS = 60_000;

      const isComposing = () => {
        const reply = document.getElementById('msg-reply');
        const bodyNew = document.getElementById('msg-body-new');
        const replyFile = document.getElementById('msg-reply-file');
        const newFile = document.getElementById('msg-file');
        const active = document.activeElement;
        if (active && (active.id === 'msg-reply' || active.id === 'msg-body-new'
          || active.id === 'msg-reply-subject' || active.id === 'msg-subject'
          || active.id === 'msg-to' || active.id === 'msg-reply-file' || active.id === 'msg-file')) {
          return true;
        }
        if (reply && String(reply.value || '').trim()) return true;
        if (bodyNew && String(bodyNew.value || '').trim()) return true;
        if (replyFile?.files?.length) return true;
        if (newFile?.files?.length) return true;
        return false;
      };

      const renderAttach = (m) => {
        const attachFiles = (Array.isArray(m.attachments) && m.attachments.length)
          ? m.attachments
          : (m.attachmentUrl ? [{ url: m.attachmentUrl, name: m.attachmentName || 'attachment' }] : []);
        if (!attachFiles.length) return '';
        return `<div class="msg-attach">${attachFiles.map((f) =>
          `<button type="button" class="btn btn-outline btn-sm" data-msg-file="${esc(f.url)}" data-msg-fname="${esc(f.name || 'attachment')}"><i class="ti ti-paperclip"></i> ${esc(f.name || 'Attachment')}</button>`
        ).join('')}</div>`;
      };

      const bubbleHtml = (m, peerName) => {
        const mine = m.direction === 'out';
        const who = mine ? 'أنت' : esc(m.senderName || peerName || '');
        const canEdit = mine
          && m.id
          && (meRole === 'teacher' || meRole === 'admin');
        const editedMark = m.editedAt
          ? '<span class="msg-edited" style="font-size:10px;color:#888;margin-inline-start:6px;">Edited</span>'
          : '';
        const editBtn = canEdit
          ? `<div class="msg-own-actions" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;"><button type="button" class="btn btn-outline btn-sm msg-edit-btn" data-edit-msg="${esc(m.id)}" style="padding:2px 8px;font-size:11px;"><i class="ti ti-pencil"></i> Edit</button><button type="button" class="btn btn-outline btn-sm msg-delete-btn" data-delete-msg="${esc(m.id)}" style="padding:2px 8px;font-size:11px;color:#b3261e;"><i class="ti ti-trash"></i> Delete</button></div>`
          : '';
        return `<div class="msg-bubble ${mine ? 'mine' : 'theirs'}" data-msg-id="${esc(m.id || '')}" data-authored-content data-message-authored data-no-translate translate="no">
          <div class="msg-bubble-meta">${who} · ${fmtDate(m.createdAt)}${m.subject ? ` · ${esc(m.subject)}` : ''}${editedMark}</div>
          <div class="msg-bubble-body" data-msg-body>${esc(m.body || (m.attachmentName ? '(Attachment)' : ''))}</div>
          ${renderAttach(m)}
          ${editBtn}
        </div>`;
      };

      const bindEditButtons = (root) => {
        (root || document).querySelectorAll('[data-edit-msg]').forEach((btn) => {
          if (btn._editBound) return;
          btn._editBound = true;
          btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-edit-msg');
            const bubble = btn.closest('.msg-bubble');
            if (!bubble || bubble.querySelector('.msg-edit-box')) return;
            const bodyEl = bubble.querySelector('[data-msg-body]');
            const original = bodyEl?.textContent || '';
            const box = document.createElement('div');
            box.className = 'msg-edit-box';
            box.style.cssText = 'margin-top:8px;';
            box.innerHTML = `
              <textarea class="form-control" rows="3" data-edit-text style="font-size:13px;">${esc(original)}</textarea>
              <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;">
                <button type="button" class="btn btn-primary btn-sm" data-edit-save>Save</button>
                <button type="button" class="btn btn-outline btn-sm" data-edit-cancel>Cancel</button>
              </div>`;
            bodyEl.style.display = 'none';
            btn.style.display = 'none';
            bodyEl.after(box);
            const cancel = () => {
              box.remove();
              bodyEl.style.display = '';
              btn.style.display = '';
            };
            box.querySelector('[data-edit-cancel]')?.addEventListener('click', cancel);
            box.querySelector('[data-edit-save]')?.addEventListener('click', async () => {
              const ta = box.querySelector('[data-edit-text]');
              const next = String(ta?.value || '').trim();
              if (!next) {
                BLS.toast('Message body is required', 'error');
                return;
              }
              const saveBtn = box.querySelector('[data-edit-save]');
              if (saveBtn.disabled) return;
              saveBtn.disabled = true;
              saveBtn.textContent = 'Saving…';
              try {
                const res = await (window.API?.school?.messages?.edit
                  ? API.school.messages.edit(id, { body: next })
                  : api(`/school/messages/${encodeURIComponent(id)}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ body: next }),
                  }));
                const updated = res.message || {};
                bodyEl.textContent = updated.body || next;
                const t = layout._threads?.get(String(layout.dataset.activePeer || ''));
                const msg = t?.messages?.find((x) => String(x.id) === String(id));
                if (msg) {
                  msg.body = updated.body || next;
                  msg.editedAt = updated.editedAt || new Date().toISOString();
                }
                let mark = bubble.querySelector('.msg-edited');
                if (!mark) {
                  const meta = bubble.querySelector('.msg-bubble-meta');
                  if (meta) {
                    meta.insertAdjacentHTML('beforeend',
                      '<span class="msg-edited" style="font-size:10px;color:#888;margin-inline-start:6px;">Edited</span>');
                  }
                }
                BLS.toast('Message updated');
                cancel();
              } catch (e) {
                BLS.toast(e.message || 'Could not edit message', 'error');
                saveBtn.disabled = false;
                saveBtn.textContent = 'Save';
              }
            });
          });
        });
      };

      const bindDeleteButtons = (root) => {
        (root || document).querySelectorAll('[data-delete-msg]').forEach((btn) => {
          if (btn._deleteBound) return;
          btn._deleteBound = true;
          btn.addEventListener('click', async () => {
            const id = btn.getAttribute('data-delete-msg');
            const ar = window.BLSLang?.isAr?.();
            const prompt = ar ? 'حذف الرسالة؟ هتتشال من المحادثة عندك وعند المستلم.' : 'Delete this message for you and the recipient?';
            if (!window.confirm(prompt)) return;
            btn.disabled = true;
            try {
              if (window.API?.school?.messages?.remove) await API.school.messages.remove(id);
              else await api(`/school/messages/${encodeURIComponent(id)}`, { method: 'DELETE' });
              const bubble = btn.closest('.msg-bubble');
              const peer = String(layout.dataset.activePeer || '');
              const thread = layout._threads?.get(peer);
              if (thread?.messages) thread.messages = thread.messages.filter((message) => String(message.id) !== String(id));
              bubble?.remove();
              BLS.toast(ar ? 'اتحذفت الرسالة' : 'Message deleted');
            } catch (err) {
              BLS.toast(err.message || 'Could not delete message', 'error');
              btn.disabled = false;
            }
          });
        });
      };

      const buildThreads = (messages) => {
        const threads = new Map();
        for (const m of messages) {
          const peerId = String(m.peerId || (m.direction === 'in' ? m.senderId : m.recipientId) || '');
          if (!peerId) continue;
          let t = threads.get(peerId);
          if (!t) {
            t = {
              peerId,
              peerName: m.peerName || (m.direction === 'in' ? m.senderName : m.recipientName) || 'User',
              peerAvatar: m.peerAvatar || null,
              peerRole: m.peerRole || null,
              peerSubjects: m.peerSubjects || [],
              messages: [],
              unread: 0,
            };
            threads.set(peerId, t);
          }
          if ((!t.peerSubjects || !t.peerSubjects.length) && m.peerSubjects?.length) {
            t.peerSubjects = m.peerSubjects;
          }
          t.messages.push(m);
          if (m.direction === 'in' && !m.read && !layout._markedRead.has(String(m.id))) t.unread += 1;
        }
        const threadList = [...threads.values()].map((t) => {
          t.messages.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
          t.last = t.messages[t.messages.length - 1];
          return t;
        }).sort((a, b) => new Date(b.last?.createdAt || 0) - new Date(a.last?.createdAt || 0));
        return { threads, threadList };
      };

      const bindAttachButtons = (root) => {
        root?.querySelectorAll('[data-msg-file]').forEach((btn) => {
          btn.addEventListener('click', async (ev) => {
            const el = ev.currentTarget;
            try {
              await BLSAuth.openFile(el.getAttribute('data-msg-file'), el.getAttribute('data-msg-fname'));
            } catch (e) {
              BLS.toast(e.message || 'Could not open attachment', 'error');
            }
          });
        });
        bindEditButtons(root);
        bindDeleteButtons(root);
      };

      const markUnreadBatch = (t) => {
        const unreadIds = (t?.messages || [])
          .filter((m) => m.direction === 'in' && !m.read && !layout._markedRead.has(String(m.id)))
          .map((m) => m.id)
          .filter(Boolean);
        if (!unreadIds.length) return;
        unreadIds.forEach((id) => {
          layout._markedRead.add(String(id));
          const msg = t.messages.find((m) => String(m.id) === String(id));
          if (msg) msg.read = true;
        });
        t.unread = 0;
        const run = window.API?.school?.messages?.markReadBatch
          ? API.school.messages.markReadBatch(unreadIds)
          : Promise.all(unreadIds.map((id) => api(`/school/messages/${id}/read`, { method: 'PATCH' }).catch(() => {})));
        run.catch(() => {
          unreadIds.forEach((id) => layout._markedRead.delete(String(id)));
        });
      };

      const updateListItem = (peerId) => {
        const listEl = document.getElementById('msg-list');
        const t = layout._threads?.get(String(peerId));
        if (!listEl || !t) return;
        let item = listEl.querySelector(`.msg-item[data-peer="${CSS.escape(String(peerId))}"]`);
        const preview = t.last?.body || t.last?.attachmentName || t.last?.subject || '';
        const unreadBadge = t.unread ? `<span class="msg-unread-badge">${t.unread}</span>` : '';
        const html = `<div class="msg-item${t.unread ? ' unread' : ''}${layout.dataset.activePeer === String(peerId) ? ' active' : ''}" data-peer="${esc(t.peerId)}" style="display:flex;gap:10px;align-items:flex-start;">
            ${av(t.peerName, t.peerAvatar, 36)}
            <div style="min-width:0;flex:1;">
              <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">
                <h5 class="teacher-label" style="font-size:13px;font-weight:700;margin:0;">${esc(peerDisplayName(t))}</h5>
                ${unreadBadge}
              </div>
              <p class="msg-preview" data-authored-content data-message-authored data-no-translate translate="no" style="font-size:11px;color:#888;margin:2px 0 0;">${esc(peerSubLabel(t))} · ${esc(String(preview).slice(0, 80))}</p>
              <span style="font-size:10px;color:#AAA;">${fmtDate(t.last?.createdAt)}</span>
            </div>
          </div>`;
        if (item) {
          item.outerHTML = html;
        } else {
          listEl.insertAdjacentHTML('afterbegin', html);
        }
        afterAvatars(listEl);
        listEl.querySelector(`.msg-item[data-peer="${CSS.escape(String(peerId))}"]`)?.addEventListener('click', () => openThread(peerId));
      };

      const PEER_PAGE = 40;

      const appendBubble = (peerId, m, { forceScroll = false } = {}) => {
        const threadEl = document.getElementById('msg-thread');
        const t = layout._threads?.get(String(peerId));
        if (!threadEl || !t) return;
        if (m.id && threadEl.querySelector(`[data-msg-id="${CSS.escape(String(m.id))}"]`)) return;
        const emptyEl = threadEl.querySelector('.bls-empty, [data-empty]');
        if (emptyEl) emptyEl.remove();
        if (!threadEl.querySelector('[data-msg-id]') && /اكتب أول|No messages|empty/i.test(threadEl.textContent || '')) {
          threadEl.innerHTML = '';
        }
        const nearBottom = threadEl.scrollHeight - threadEl.scrollTop - threadEl.clientHeight < 100;
        threadEl.insertAdjacentHTML('beforeend', bubbleHtml(m, t.peerName));
        bindAttachButtons(threadEl.lastElementChild);
        if (forceScroll || nearBottom) threadEl.scrollTop = threadEl.scrollHeight;
      };

      const ensureThread = (peerId, seed = {}) => {
        if (!layout._threads) layout._threads = new Map();
        let t = layout._threads.get(String(peerId));
        if (!t) {
          const contact = (layout._blsContacts || []).find((c) => String(c.id) === String(peerId));
          t = {
            peerId: String(peerId),
            peerName: seed.peerName || contact?.fullName || 'User',
            peerAvatar: seed.peerAvatar || contact?.avatarUrl || null,
            peerRole: seed.peerRole || contact?.role || null,
            peerSubjects: seed.peerSubjects || contact?.subjects || [],
            messages: [],
            unread: 0,
            last: null,
            hasMore: false,
            _peerLoaded: false,
          };
          layout._threads.set(String(peerId), t);
        }
        if (seed.peerName) t.peerName = seed.peerName;
        if (seed.peerAvatar) t.peerAvatar = seed.peerAvatar;
        if (seed.peerRole) t.peerRole = seed.peerRole;
        if (seed.peerSubjects) t.peerSubjects = seed.peerSubjects;
        if (!t.peerSubjects?.length) {
          const contact = (layout._blsContacts || []).find((c) => String(c.id) === String(peerId));
          if (contact?.subjects?.length) t.peerSubjects = contact.subjects;
        }
        return t;
      };

      const mergeIntoThread = (t, msgs) => {
        const ids = new Set((t.messages || []).map((m) => String(m.id)).filter(Boolean));
        let added = 0;
        for (const m of msgs || []) {
          if (!m?.id || ids.has(String(m.id))) continue;
          ids.add(String(m.id));
          t.messages.push(m);
          added += 1;
        }
        t.messages.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
        t.last = t.messages[t.messages.length - 1] || t.last || null;
        t.unread = t.messages.filter(
          (m) => m.direction === 'in' && !m.read && !layout._markedRead.has(String(m.id))
        ).length;
        return added;
      };

      const mergeThreadsPreserve = (prev, freshMessages) => {
        const { threads: incoming } = buildThreads(freshMessages);
        const out = prev instanceof Map ? new Map(prev) : new Map();
        for (const [peerId, ft] of incoming) {
          const existing = out.get(peerId);
          if (!existing) {
            out.set(peerId, { ...ft, messages: [...ft.messages], hasMore: false, _peerLoaded: false });
            continue;
          }
          mergeIntoThread(existing, ft.messages);
          existing.peerName = ft.peerName || existing.peerName;
          existing.peerAvatar = ft.peerAvatar || existing.peerAvatar;
          existing.peerRole = ft.peerRole || existing.peerRole;
          if (ft.peerSubjects?.length) existing.peerSubjects = ft.peerSubjects;
        }
        const threadList = [...out.values()].sort(
          (a, b) => new Date(b.last?.createdAt || 0) - new Date(a.last?.createdAt || 0)
        );
        return { threads: out, threadList };
      };

      const fetchPeerPage = async (peerId, before = null) => {
        let url = `/school/messages?box=all&peerId=${encodeURIComponent(peerId)}&limit=${PEER_PAGE}`;
        if (before) url += `&before=${encodeURIComponent(before)}`;
        return api(url);
      };

      const ingestOutbound = (peerId, msg) => {
        const t = ensureThread(peerId, msg);
        if (msg.id && t.messages.some((x) => String(x.id) === String(msg.id))) return t;
        const normalized = {
          ...msg,
          direction: 'out',
          peerId: String(peerId),
          read: true,
          createdAt: msg.createdAt || new Date().toISOString(),
        };
        t.messages.push(normalized);
        t.last = normalized;
        if (layout.dataset.activePeer === String(peerId)) appendBubble(peerId, normalized, { forceScroll: true });
        updateListItem(peerId);
        return t;
      };

      const renderThreadChrome = (t, { isNew = false } = {}) => {
        const detailEl = document.getElementById('msg-detail');
        if (!detailEl) return null;
        const bubbles = (t.messages || []).map((m) => bubbleHtml(m, t.peerName)).join('');
        const countLabel = isNew && !t.messages.length
          ? 'محادثة جديدة'
          : `${t.messages.length} رسالة`;
        detailEl.innerHTML = `
          <div class="msg-detail-header" style="display:flex;gap:12px;align-items:center;">
            <button type="button" class="btn btn-outline btn-sm msg-back" id="msg-back"><i class="ti ti-arrow-left"></i></button>
            ${av(t.peerName, t.peerAvatar, 44)}
            <div style="min-width:0;flex:1;">
              <h4 class="teacher-label">${esc(peerDisplayName(t))}</h4>
              <p class="text-muted" style="font-size:12px;">${esc(peerSubLabel(t))} · ${countLabel}</p>
            </div>
          </div>
          <div class="msg-thread" id="msg-thread">${bubbles || empty(isNew ? 'اكتب أول رسالة في المحادثة.' : 'لا توجد رسائل.')}</div>
          <div class="msg-reply-box">
            ${isNew && !t.messages.length ? '<input class="form-control" id="msg-reply-subject" placeholder="Subject — العنوان" value="Message"/>' : ''}
            <textarea class="form-control" id="msg-reply" rows="2" placeholder="${isNew && !t.messages.length ? 'اكتب رسالتك…' : 'اكتب ردك…'}"></textarea>
            <input type="file" class="form-control" id="msg-reply-file" multiple accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.txt,.mp3,.wav,.m4a,audio/*"/>
            <button class="btn btn-primary btn-sm" id="msg-reply-btn" type="button" data-peer="${esc(t.peerId)}"><i class="ti ti-send"></i> ${isNew && !t.messages.length ? 'Send — إرسال' : 'Send Reply — إرسال الرد'}</button>
          </div>`;
        return document.getElementById('msg-thread');
      };

      const bindOlderLoader = (peerId, threadEl) => {
        if (!threadEl || threadEl._olderBound) return;
        threadEl._olderBound = true;
        threadEl.addEventListener('scroll', async () => {
          if (layout.dataset.activePeer !== String(peerId)) return;
          if (threadEl.scrollTop > 48) return;
          const t = layout._threads?.get(String(peerId));
          if (!t || t._loadingOlder || !t.hasMore) return;
          const oldest = t.messages[0]?.createdAt;
          if (!oldest) return;
          t._loadingOlder = true;
          try {
            const res = await fetchPeerPage(peerId, oldest);
            const batch = res.messages || [];
            t.hasMore = !!res.hasMore;
            if (!batch.length) return;
            const prevHeight = threadEl.scrollHeight;
            const prevTop = threadEl.scrollTop;
            const beforeIds = new Set(t.messages.map((m) => String(m.id)));
            mergeIntoThread(t, batch);
            const olderAsc = t.messages.filter((m) => m.id && !beforeIds.has(String(m.id)));
            if (olderAsc.length) {
              const html = olderAsc.map((m) => bubbleHtml(m, t.peerName)).join('');
              threadEl.insertAdjacentHTML('afterbegin', html);
              bindAttachButtons(threadEl);
              threadEl.scrollTop = threadEl.scrollHeight - prevHeight + prevTop;
            }
          } catch {
            /* keep existing thread */
          } finally {
            t._loadingOlder = false;
          }
        });
      };

      const openThread = async (peerId) => {
        const detailEl = document.getElementById('msg-detail');
        const listEl = document.getElementById('msg-list');
        const contacts = layout._blsContacts || [];
        if (!detailEl) return;
        layout.dataset.activePeer = String(peerId || '');
        layout.classList.add('msg-thread-open');
        listEl?.querySelectorAll('.msg-item').forEach((el) => {
          el.classList.toggle('active', el.getAttribute('data-peer') === String(peerId));
        });

        const contact = contacts.find((c) => String(c.id) === String(peerId));
        const existed = layout._threads?.has(String(peerId));
        const t = ensureThread(peerId, {
          peerName: contact?.fullName,
          peerAvatar: contact?.avatarUrl,
          peerRole: contact?.role,
        });

        // Latest page for this peer (not the global 200-window).
        if (!t._peerLoaded) {
          try {
            const res = await fetchPeerPage(peerId);
            mergeIntoThread(t, res.messages || []);
            t.hasMore = !!res.hasMore;
            t._peerLoaded = true;
          } catch {
            t._peerLoaded = true;
          }
        }

        const threadEl = renderThreadChrome(t, { isNew: !existed && !t.messages.length });
        afterAvatars(detailEl);
        if (threadEl) threadEl.scrollTop = threadEl.scrollHeight;
        bindAttachButtons(detailEl);
        bindOlderLoader(peerId, threadEl);
        setupMsgViewport();

        document.getElementById('msg-back')?.addEventListener('click', () => {
          layout.dataset.activePeer = '';
          layout.classList.remove('msg-thread-open');
          detailEl.innerHTML = empty('اختَر محادثة من القائمة — أو ابدأ رسالة جديدة بالأسفل.');
          listEl?.querySelectorAll('.msg-item.active').forEach((el) => el.classList.remove('active'));
        });

        markUnreadBatch(t);
        updateListItem(peerId);

        const sendReply = async () => {
          const body = document.getElementById('msg-reply')?.value?.trim() || '';
          let files = document.getElementById('msg-reply-file')?.files
            ? [...document.getElementById('msg-reply-file').files]
            : [];
          const subjEl = document.getElementById('msg-reply-subject');
          const thread = layout._threads?.get(String(peerId));
          const lastSubj = thread?.last?.subject || 'Message';
          const subject = (subjEl?.value?.trim())
            || (lastSubj.startsWith('Re:') ? lastSubj : `Re: ${lastSubj}`);
          if (!body && !files.length) {
            BLS.toast('اكتب رد أو ارفق ملف.', 'error');
            return;
          }
          const btn = document.getElementById('msg-reply-btn');
          if (btn) btn.disabled = true;
          try {
            if (files.length && window.BLSAuth?.ensureReadableFiles) {
              files = await BLSAuth.ensureReadableFiles(files);
            }
            const payload = { recipientId: String(peerId), subject, body: body || '' };
            let res;
            if (files.length && window.API?.school?.messages?.sendWithFiles) {
              res = await API.school.messages.sendWithFiles(files, payload);
            } else if (files[0] && window.API?.school?.messages?.sendWithFile) {
              res = await API.school.messages.sendWithFile(files[0], payload);
            } else {
              res = await api('/school/messages', { method: 'POST', body: JSON.stringify(payload) });
            }
            BLS.toast('تم إرسال الرد');
            const created = res?.message || {
              id: `local-${Date.now()}`,
              subject, body, peerId: String(peerId), direction: 'out',
              createdAt: new Date().toISOString(),
            };
            ingestOutbound(peerId, created);
            const replyEl = document.getElementById('msg-reply');
            if (replyEl) replyEl.value = '';
            const fileEl = document.getElementById('msg-reply-file');
            if (fileEl) fileEl.value = '';
          } catch (e) {
            BLS.toast((window.BLSAuth && BLSAuth.friendlyUploadError(e)) || e.message || 'Could not send reply', 'error');
          } finally {
            if (btn) btn.disabled = false;
          }
        };
        document.getElementById('msg-reply-btn')?.addEventListener('click', sendReply);
      };

      const renderShell = (contacts, threadList) => {
        const teacherComposer = meRole === 'teacher';
        const selectedRecipients = new Map();
        const excludedParentIds = new Set();
        layout.innerHTML = `
        <div class="msg-list" id="msg-list"></div>
        <div class="msg-detail" id="msg-detail">${empty('اختَر محادثة من القائمة — أو ابدأ رسالة جديدة بالأسفل.')}</div>
        <div class="msg-compose" id="msg-compose-wrap" style="${showCompose ? '' : 'display:none;'}padding:12px;border-top:1px solid #eee;grid-column:1 / -1;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
            <h5 style="font-size:13px;margin:0;">New message — رسالة جديدة</h5>
            <button type="button" class="btn btn-outline btn-sm" id="msg-compose-close">إخفاء</button>
          </div>
          <p style="font-size:11px;color:#888;margin:0 0 8px;">${composeHint}</p>
          ${teacherComposer ? `
          <label for="msg-recipient-search" style="display:block;font-size:12px;font-weight:700;margin:0 0 6px;">ابحث بالاسم أو الكود — اختر أكثر من طالب</label>
          <input class="form-control" id="msg-recipient-search" type="search" placeholder="اسم الطالب أو ولي الأمر…" autocomplete="off" style="margin-bottom:6px;"/>
          <div id="msg-recipient-results" role="listbox" aria-label="جهات الاتصال" style="display:grid;gap:5px;max-height:190px;overflow:auto;margin-bottom:8px;"><div style="padding:8px;color:#888;font-size:12px;">اكتب جزءًا من الاسم لعرض الطلاب وأولياء الأمور في فصولك.</div></div>
          <div id="msg-recipient-chips" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;"></div>
          <div id="msg-recipient-count" style="font-size:12px;color:#667;margin-bottom:8px;">اختر مستلمًا واحدًا أو أكثر.</div>
          <small style="display:block;color:#667;margin-bottom:8px;">عند اختيار طالب، يُضاف ولي أمره المرتبط تلقائيًا. يمكنك إزالة أي مستلم قبل الإرسال.</small>
          ` : `
          <select class="form-control" id="msg-to" style="margin-bottom:8px;">
            <option value="">${composePlaceholder}</option>
            ${contacts.map((c) => `<option value="${esc(c.id)}">${esc(contactLabel(c))}</option>`).join('')}
          </select>`}
          <input class="form-control" id="msg-subject" placeholder="Subject — العنوان" style="margin-bottom:8px;"/>
          <textarea class="form-control" id="msg-body-new" rows="3" placeholder="Message…"></textarea>
          <input type="file" class="form-control" id="msg-file" multiple style="margin-top:8px;" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.txt,.mp3,.wav,.m4a,.aac,.ogg,.flac,audio/*"/>
          <button class="btn btn-primary btn-sm mt-md" id="msg-send" type="button"><i class="ti ti-send"></i> Send — إرسال</button>
        </div>
        <div class="msg-compose-bar" id="msg-compose-bar" style="${showCompose ? 'display:none;' : ''}padding:10px 12px;border-top:1px solid #eee;">
          <button class="btn btn-primary btn-sm" id="msg-compose-open" type="button" style="width:100%;"><i class="ti ti-plus"></i> New message — رسالة جديدة</button>
        </div>`;

        const listEl = document.getElementById('msg-list');
        if (!threadList.length) {
          listEl.innerHTML = empty('لا توجد محادثات بعد. ابدأ برسالة جديدة.');
        } else {
          listEl.innerHTML = threadList.map((t) => {
            const preview = t.last?.body || t.last?.attachmentName || t.last?.subject || '';
            const unreadBadge = t.unread
              ? `<span class="msg-unread-badge">${t.unread}</span>`
              : '';
            return `<div class="msg-item${t.unread ? ' unread' : ''}" data-peer="${esc(t.peerId)}" style="display:flex;gap:10px;align-items:flex-start;">
            ${av(t.peerName, t.peerAvatar, 36)}
            <div style="min-width:0;flex:1;">
              <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">
                <h5 class="teacher-label" style="font-size:13px;font-weight:700;margin:0;">${esc(peerDisplayName(t))}</h5>
                ${unreadBadge}
              </div>
              <p class="msg-preview" data-authored-content data-message-authored data-no-translate translate="no" style="font-size:11px;color:#888;margin:2px 0 0;">${esc(peerSubLabel(t))} · ${esc(String(preview).slice(0, 80))}</p>
              <span style="font-size:10px;color:#AAA;">${fmtDate(t.last?.createdAt)}</span>
            </div>
          </div>`;
          }).join('');
          afterAvatars(listEl);
          listEl.querySelectorAll('.msg-item').forEach((item) => {
            item.addEventListener('click', () => openThread(item.getAttribute('data-peer')));
          });
        }

        document.getElementById('msg-compose-open')?.addEventListener('click', () => {
          layout.dataset.showCompose = '1';
          document.getElementById('msg-compose-wrap').style.display = '';
          document.getElementById('msg-compose-bar').style.display = 'none';
        });
        document.getElementById('msg-compose-close')?.addEventListener('click', () => {
          layout.dataset.showCompose = '0';
          document.getElementById('msg-compose-wrap').style.display = 'none';
          document.getElementById('msg-compose-bar').style.display = '';
        });

        const recipientSearch = document.getElementById('msg-recipient-search');
        const recipientResults = document.getElementById('msg-recipient-results');
        const recipientChips = document.getElementById('msg-recipient-chips');
        const recipientCount = document.getElementById('msg-recipient-count');
        const syncAutoParents = () => {
          for (const [id, person] of [...selectedRecipients.entries()]) {
            if (person.source === 'auto') selectedRecipients.delete(id);
          }
          const wanted = new Map();
          for (const student of selectedRecipients.values()) {
            if (student.role !== 'student' || student.source !== 'manual') continue;
            for (const parent of student.parents || []) {
              const id = String(parent.id || '');
              if (!id || excludedParentIds.has(id)) continue;
              if (!wanted.has(id)) wanted.set(id, { ...parent, id, studentNames: [] });
              wanted.get(id).studentNames.push(student.fullName || 'Student');
            }
          }
          for (const [id, parent] of wanted) {
            if (selectedRecipients.has(id)) continue;
            selectedRecipients.set(id, {
              id, fullName: parent.fullName || 'Parent', role: 'parent', source: 'auto',
              studentNames: parent.studentNames,
            });
          }
        };
        const renderTeacherRecipients = () => {
          if (!teacherComposer || !recipientResults || !recipientSearch) return;
          const q = recipientSearch.value.trim().toLocaleLowerCase();
          if (q.length < 1) {
            recipientResults.innerHTML = '<div style="padding:8px;color:#888;font-size:12px;">اكتب جزءًا من الاسم أو الكود للبحث.</div>';
          } else {
            const matches = contacts.filter((c) => ['student', 'parent'].includes(c.role)
              && [c.fullName, c.email, c.studentCode, c.grade, roleLabel(c.role)].some((v) => String(v || '').toLocaleLowerCase().includes(q)))
              .slice(0, 60);
            recipientResults.innerHTML = matches.length ? matches.map((c) => {
              const selected = selectedRecipients.has(String(c.id));
              const meta = [roleLabel(c.role), c.grade, c.studentCode].filter(Boolean).join(' · ');
              return `<button type="button" data-msg-contact="${esc(c.id)}" aria-pressed="${selected}" style="display:flex;justify-content:space-between;gap:8px;align-items:center;text-align:start;padding:8px 10px;border:1px solid ${selected ? '#1B2E6B' : 'var(--border,#ddd)'};border-radius:9px;background:${selected ? 'rgba(27,46,107,.08)' : 'var(--surface,#fff)'};cursor:pointer;">
                <span><strong>${esc(c.fullName || 'User')}</strong><small style="display:block;color:#778;font-size:11px;">${esc(meta)}</small></span><span aria-hidden="true">${selected ? '✓' : '+'}</span></button>`;
            }).join('') : '<div style="padding:8px;color:#888;font-size:12px;">لا توجد نتائج مطابقة في فصولك.</div>';
            recipientResults.querySelectorAll('[data-msg-contact]').forEach((button) => button.addEventListener('click', () => {
              const contact = contacts.find((c) => String(c.id) === button.getAttribute('data-msg-contact'));
              if (!contact) return;
              const id = String(contact.id);
              if (selectedRecipients.has(id)) {
                const current = selectedRecipients.get(id);
                if (contact.role === 'parent') excludedParentIds.add(id);
                selectedRecipients.delete(id);
                if (current.role === 'student') syncAutoParents();
              } else {
                if (contact.role === 'parent') excludedParentIds.delete(id);
                selectedRecipients.set(id, { ...contact, id, source: 'manual' });
                if (contact.role === 'student') syncAutoParents();
              }
              renderTeacherRecipients();
            }));
          }
          recipientChips.innerHTML = [...selectedRecipients.values()].map((c) => {
            const label = c.source === 'auto'
              ? `${c.fullName} — ولي أمر ${c.studentNames.join('، ')}`
              : `${c.fullName} (${roleLabel(c.role)})`;
            return `<span style="display:inline-flex;align-items:center;gap:5px;padding:5px 9px;border-radius:999px;background:rgba(27,46,107,.08);font-size:12px;">${esc(label)}<button type="button" data-msg-remove="${esc(c.id)}" aria-label="إزالة ${esc(c.fullName)}" style="border:0;background:transparent;cursor:pointer;font-size:16px;line-height:1;">×</button></span>`;
          }).join('');
          recipientChips.querySelectorAll('[data-msg-remove]').forEach((button) => button.addEventListener('click', () => {
            const id = button.getAttribute('data-msg-remove');
            const current = selectedRecipients.get(id);
            if (!current) return;
            if (current.role === 'parent') excludedParentIds.add(id);
            selectedRecipients.delete(id);
            if (current.role === 'student') syncAutoParents();
            renderTeacherRecipients();
          }));
          const students = [...selectedRecipients.values()].filter((c) => c.role === 'student').length;
          const parents = [...selectedRecipients.values()].filter((c) => c.role === 'parent').length;
          recipientCount.textContent = `${selectedRecipients.size} مستلم · ${students} طالب · ${parents} ولي أمر`;
        };
        if (recipientSearch) recipientSearch.addEventListener('input', renderTeacherRecipients);
        renderTeacherRecipients();

        document.getElementById('msg-send')?.addEventListener('click', async () => {
          const recipientIds = teacherComposer
            ? [...selectedRecipients.keys()]
            : [document.getElementById('msg-to')?.value].filter(Boolean);
          const subject = document.getElementById('msg-subject')?.value?.trim();
          const body = document.getElementById('msg-body-new')?.value?.trim();
          let files = document.getElementById('msg-file')?.files
            ? [...document.getElementById('msg-file').files]
            : [];
          if (!subject || !recipientIds.length) {
            BLS.toast(teacherComposer
              ? 'ابحث واختر طالبًا أو أكثر، ثم اكتب عنوان الرسالة.'
              : 'اختَر معلم واكتب عنوان الرسالة.', 'error');
            return;
          }
          if (!body && !files.length) {
            BLS.toast('اكتب رسالة أو ارفق ملف.', 'error');
            return;
          }
          const payload = teacherComposer
            ? { recipientIds, subject, body: body || '' }
            : { recipientId: recipientIds[0], subject, body: body || '' };
          const btn = document.getElementById('msg-send');
          if (btn) { btn.disabled = true; btn.textContent = teacherComposer ? `جاري الإرسال إلى ${recipientIds.length} مستلم…` : 'Sending…'; }
          try {
            if (files.length && window.BLSAuth?.ensureReadableFiles) {
              files = await BLSAuth.ensureReadableFiles(files);
            }
            let res;
            if (teacherComposer) {
              res = files.length
                ? await API.school.messages.sendBulkWithFiles(files, payload)
                : await API.school.messages.sendBulk(payload);
              BLS.toast(`تم إرسال الرسالة إلى ${res.sentCount || recipientIds.length} مستلم`, 'success');
              layout.dataset.showCompose = '0';
              await LOADERS['student:messages']();
              return;
            }
            if (files.length && window.API?.school?.messages?.sendWithFiles) {
              res = await API.school.messages.sendWithFiles(files, payload);
            } else if (files[0] && window.API?.school?.messages?.sendWithFile) {
              res = await API.school.messages.sendWithFile(files[0], payload);
            } else {
              res = await api('/school/messages', { method: 'POST', body: JSON.stringify(payload) });
            }
            BLS.toast('تم إرسال الرسالة');
            layout.dataset.activePeer = String(recipientIds[0]);
            layout.dataset.showCompose = '0';
            const created = res?.message || {
              id: `local-${Date.now()}`,
              subject, body, peerId: String(recipientIds[0]), direction: 'out',
              createdAt: new Date().toISOString(),
            };
            ingestOutbound(recipientIds[0], created);
            // Clear the composer so reopening it cannot resend the same message.
            ['msg-subject', 'msg-body-new', 'msg-file', 'msg-to'].forEach((id) => {
              const el = document.getElementById(id);
              if (el) el.value = '';
            });
            document.getElementById('msg-compose-wrap').style.display = 'none';
            document.getElementById('msg-compose-bar').style.display = '';
            await openThread(recipientIds[0]);
          } catch (e) {
            BLS.toast((window.BLSAuth && BLSAuth.friendlyUploadError(e)) || e.message || 'Could not send message', 'error');
          } finally {
            if (btn) { btn.disabled = false; btn.innerHTML = '<i class="ti ti-send"></i> Send — إرسال'; }
          }
        });
      };

      function setupMsgViewport() {
        if (layout._vvBound) return;
        if (!window.visualViewport) return;
        layout._vvBound = true;
        const apply = () => {
          const vv = window.visualViewport;
          if (!vv) return;
          const keyboard = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
          layout.style.setProperty('--msg-keyboard-inset', `${Math.round(keyboard)}px`);
          const reply = layout.querySelector('.msg-reply-box');
          const compose = layout.querySelector('.msg-compose');
          // Keep the CSS calc() offsets for the bottom nav and safe area; inline
          // bottom values used to replace that full expression when the keyboard opened.
          if (reply) reply.style.removeProperty('bottom');
          if (compose) compose.style.removeProperty('bottom');
        };
        window.visualViewport.addEventListener('resize', apply);
        window.visualViewport.addEventListener('scroll', apply);
        apply();
      }

      // Soft refresh: merge new inbound without wiping composer / peer history / full layout.
      window.BLSMessages = {
        softRefresh: async () => {
          if (!document.querySelector('.msg-layout')) return;
          if (isComposing()) return;
          if (layout._softBusy) return;
          layout._softBusy = true;
          try {
            const msgRes = await api('/school/messages?box=all&limit=200');
            const messages = msgRes.messages || [];
            const active = layout.dataset.activePeer || '';
            const { threads, threadList } = mergeThreadsPreserve(layout._threads, messages);
            layout._threads = threads;
            layout._threadList = threadList;

            // If shell not built yet, fall through to full render path below.
            if (!document.getElementById('msg-list')) return;

            const listEl = document.getElementById('msg-list');
            if (listEl) {
              listEl.innerHTML = threadList.length
                ? threadList.map((t) => {
                  const preview = t.last?.body || t.last?.attachmentName || t.last?.subject || '';
                  const unreadBadge = t.unread ? `<span class="msg-unread-badge">${t.unread}</span>` : '';
                  return `<div class="msg-item${t.unread ? ' unread' : ''}${active === String(t.peerId) ? ' active' : ''}" data-peer="${esc(t.peerId)}" style="display:flex;gap:10px;align-items:flex-start;">
            ${av(t.peerName, t.peerAvatar, 36)}
            <div style="min-width:0;flex:1;">
              <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">
                <h5 class="teacher-label" style="font-size:13px;font-weight:700;margin:0;">${esc(peerDisplayName(t))}</h5>
                ${unreadBadge}
              </div>
              <p class="msg-preview" data-authored-content data-message-authored data-no-translate translate="no" style="font-size:11px;color:#888;margin:2px 0 0;">${esc(peerSubLabel(t))} · ${esc(String(preview).slice(0, 80))}</p>
              <span style="font-size:10px;color:#AAA;">${fmtDate(t.last?.createdAt)}</span>
            </div>
          </div>`;
                }).join('')
                : empty('لا توجد محادثات بعد. ابدأ برسالة جديدة.');
              afterAvatars(listEl);
              listEl.querySelectorAll('.msg-item').forEach((item) => {
                item.addEventListener('click', () => openThread(item.getAttribute('data-peer')));
              });
            }

            if (active) {
              const t = threads.get(String(active));
              const threadEl = document.getElementById('msg-thread');
              if (t && threadEl) {
                // Pull latest page for the open peer so new messages are not missed
                // even when they fall outside the global overview window.
                try {
                  const peerRes = await fetchPeerPage(active);
                  mergeIntoThread(t, peerRes.messages || []);
                  if (peerRes.hasMore != null) t.hasMore = t.hasMore || !!peerRes.hasMore;
                } catch { /* keep local */ }
                const known = new Set([...threadEl.querySelectorAll('[data-msg-id]')].map((el) => el.getAttribute('data-msg-id')));
                for (const m of t.messages) {
                  if (m.id && !known.has(String(m.id))) {
                    appendBubble(active, m);
                  }
                }
                markUnreadBatch(t);
              }
            }
          } finally {
            layout._softBusy = false;
          }
        },
      };

      let contactPromise;
      const cachedAt = Number(layout.dataset[contactsAtKey] || 0);
      if (layout._blsContacts && Date.now() - cachedAt < CACHE_MS) {
        contactPromise = Promise.resolve({ contacts: layout._blsContacts });
      } else {
        contactPromise = api('/school/messages/contacts').then((res) => {
          layout._blsContacts = res.contacts || [];
          layout.dataset[contactsAtKey] = String(Date.now());
          return res;
        });
      }
      const [msgRes, contactRes] = await Promise.all([
        api('/school/messages?box=all&limit=200'),
        contactPromise,
      ]);
      const messages = msgRes.messages || [];
      const contacts = (contactRes.contacts || layout._blsContacts || [])
        .filter((c) => c.role !== 'admin' && c.role !== 'hod');
      layout._blsContacts = contacts;

      const { threads, threadList } = buildThreads(messages);
      layout._threads = threads;
      layout._threadList = threadList;

      renderShell(contacts, threadList);
      setupMsgViewport();

      const deepPeer = new URLSearchParams(location.search).get('peer') || keepPeer;
      if (deepPeer) {
        await openThread(deepPeer);
      }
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
      const initials = (dn(user) || '?').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
      const gradeLabel = user.metadata?.grade || '—';
      const enrolled = user.createdAt ? fmtDate(user.createdAt) : '—';
      const homeroom = classes.length
        ? classes.map((c) => c.name + (c.termName ? ` (${c.termName})` : '')).join(', ')
        : '—';

      const studentBody = document.getElementById('student-info-body');
      if (studentBody) {
        studentBody.innerHTML = `
          <div style="display:flex;align-items:center;gap:16px;margin-bottom:20px;">
            ${av(dn(user), user.avatarUrl, 64)}
            <div>
              <h4>${esc(dn(user))}</h4>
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
              <p style="font-size:13px;margin-bottom:8px;"><strong>Name:</strong> ${esc(dn(g))}</p>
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
      const initials = (dn(user) || '?').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
      const body = document.getElementById('teacher-profile-body');
      if (body) {
        body.innerHTML = `
          <div style="display:flex;gap:16px;align-items:center;margin-bottom:20px;">
            ${av(dn(user), user.avatarUrl, 64)}
            <div><h4>${esc(dn(user))}</h4><p class="text-muted">${esc(user.metadata?.department || user.email || '')}</p><span class="role-badge">TEACHER</span></div>
          </div>
          <div style="margin-bottom:16px;">
            <label class="btn btn-outline btn-sm" style="cursor:pointer;">
              <i class="ti ti-camera"></i> Change photo
              <input type="file" id="teacher-avatar-file" accept="image/png,image/jpeg,image/webp" style="display:none;"/>
            </label>
          </div>
          <p style="font-size:13px;margin-bottom:8px;"><strong>Email:</strong> ${esc(user.email || '—')}</p>
          <p style="font-size:13px;margin-bottom:8px;"><strong>Phone:</strong> ${esc(user.phone || '—')}</p>
          <p style="font-size:13px;"><strong>Classes:</strong> ${courses.length ? courses.map((c) => esc(c.grade || c.name)).join(', ') : '—'}</p>`;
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
          ? `Parent of ${children.map((c) => dn(c)).join(' & ')}`
          : 'Parent account';
        body.innerHTML = `
          <div style="display:flex;gap:16px;align-items:center;margin-bottom:20px;">
            ${av(dn(user), user.avatarUrl, 64)}
            <div><h4>${esc(dn(user))}</h4><p class="text-muted">${esc(childLabel)}</p></div>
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
            return `<div class="list-item"><div style="width:4px;height:38px;background:${colors[i % colors.length]};border-radius:2px;"></div><div class="li-info"><h5>${esc(c.grade || c.name)}</h5><p>${esc(c.assignmentSubject || c.subject || '')}${c.assignmentRole ? ` • ${esc(c.assignmentRole)}` : ''}</p></div></div>`;
          }).join('')
          : `<p style="padding:12px;color:#888;font-size:13px;">No classes assigned yet.</p>`;
      }
      try {
        const pts = await api('/points/me');
        let box = document.getElementById('teacher-points-widget');
        if (!box) {
          const content = document.querySelector('.content');
          if (content) {
            box = document.createElement('div');
            box.id = 'teacher-points-widget';
            box.className = 'grid-2';
            box.style.marginTop = '16px';
            content.appendChild(box);
          }
        }
        if (box) {
          const top = (pts.topTeachers || pts.topStudents || []).slice(0, 5);
          const next = pts.nextTier || {};
          box.innerHTML = `
            <div class="sec-card">
              <div class="sec-header"><h4>My Progress</h4><span class="tier-badge" style="background:${esc(pts.tierColor || '#888')};color:#fff;padding:4px 10px;border-radius:8px;font-weight:700;font-size:12px;">Tier ${esc(pts.tier || '—')}</span></div>
              <div style="padding:16px;">
                <p style="font-size:28px;font-weight:700;color:#1B2E6B;margin:0;">${Math.round(pts.totalPoints || 0)} <span style="font-size:13px;font-weight:500;color:#888;">points</span></p>
                <p style="font-size:13px;color:#666;margin:8px 0;">Rank #${pts.rank || '—'} of ${pts.totalTeachers || pts.totalStudents || '—'} teachers</p>
                <p style="font-size:12px;color:#2E7D52;margin:0;">${esc(next.progressLabel || 'Keep earning points!')}</p>
                <p style="font-size:11px;color:#888;margin-top:10px;">${esc(pts.breakdownLabel || '')}</p>
              </div>
            </div>
            <div class="sec-card">
              <div class="sec-header"><h4>Top Teachers</h4><a class="link" href="teacher-leaderboard.html">Leaderboard</a></div>
              ${top.length ? top.map((row, i) => `
                <div class="list-item" style="gap:10px;">
                  <span style="width:20px;font-weight:700;color:#888;">${i + 1}</span>
                  ${av(row.fullName, row.avatarUrl, 32)}
                  <div class="li-info"><h5>${esc(row.fullName)}</h5><p>${Math.round(row.totalPoints)} pts · Tier ${esc(row.tier)}</p></div>
                </div>`).join('') : `<p style="padding:16px;color:#888;font-size:13px;">Be the first on the board — log in daily and upload work!</p>`}
            </div>`;
          afterAvatars(box);
        }
      } catch (_) { /* points optional */ }
    },

    'teacher:classes': async () => {
      const data = await api('/school/my-classes');
      const courses = data.classes || [];
      const box = document.querySelector('#teacher-classes-grid, .assign-grid');
      if (!box) return;
      if (!courses.length) { box.innerHTML = empty('No classes assigned yet. Ask admin to assign you in Teacher Assignment.'); return; }
      box.innerHTML = courses.map((c) =>
        `<div class="assign-card"><h5>${esc(c.grade || c.name)}</h5>
          <div class="meta">${esc(c.assignmentSubject || c.subject || '')}${c.assignmentRole ? ` • ${esc(c.assignmentRole)}` : ''}</div>
          <p style="font-size:12px;margin:12px 0;color:#888;">${esc(c.name || '')}</p>
          <button class="btn btn-primary btn-sm btn-block" onclick="location.href='teacher-students.html?grade=${encodeURIComponent(c.grade || c.name || '')}'">View Students</button></div>`
      ).join('');
    },

    'teacher:students': async () => {
      const urlGrade = new URLSearchParams(location.search).get('grade') || '';
      const [{ students }, { classes }] = await Promise.all([
        api(`/school/students${urlGrade ? `?grade=${encodeURIComponent(urlGrade)}` : ''}`),
        api('/school/my-classes'),
      ]);
      const filter = document.getElementById('stu-class-filter')
        || document.querySelector('.filter-bar select');
      if (filter && filter.tagName === 'SELECT' && !filter.dataset.live) {
        filter.id = 'stu-class-filter';
        filter.dataset.live = '1';
        const seen = new Set();
        const opts = ['<option value="">All Classes — كل الفصول</option>'];
        (classes || []).forEach((c) => {
          const g = c.grade || c.name;
          if (!g || seen.has(g)) return;
          seen.add(g);
          opts.push(`<option value="${esc(g)}">${esc(c.name || g)}${c.grade && c.name !== c.grade ? ` (${esc(c.grade)})` : ''}</option>`);
        });
        filter.innerHTML = opts.join('');
        if (urlGrade) filter.value = urlGrade;
        filter.addEventListener('change', () => {
          const g = filter.value;
          const next = g ? `teacher-students.html?grade=${encodeURIComponent(g)}` : 'teacher-students.html';
          history.replaceState(null, '', next);
          LOADERS['teacher:students']();
        });
      }
      const tbody = document.querySelector('.data-table tbody');
      if (!tbody) return;
      const gradeOf = (s) => s.grade || s.metadata?.grade || '';
      const grouped = {};
      students.forEach((s) => {
        const g = gradeOf(s) || '—';
        if (!grouped[g]) grouped[g] = [];
        grouped[g].push(s);
      });
      const keys = Object.keys(grouped);
      const showHeads = !urlGrade && keys.length > 1;
      const rows = [];
      keys.forEach((g) => {
        if (showHeads) {
          rows.push(`<tr class="stu-group"><td colspan="4" style="background:color-mix(in srgb,var(--theme-primary,#1B2E6B) 8%,transparent);font-weight:700;font-size:12px;">${esc(g)}</td></tr>`);
        }
        grouped[g].forEach((s) => {
          rows.push(`<tr class="stu-row"><td><div style="display:flex;align-items:center;gap:10px;">${av(s.fullName, s.avatarUrl, 34)}<div><strong>${esc(s.fullName)}</strong><br><span style="color:#AAA;font-size:10px;">${esc(s.studentCode || '')}</span></div></div></td><td class="hide-mobile">${esc(gradeOf(s))}</td><td><span class="status-badge s-active">Active</span></td><td></td></tr>`);
        });
      });
      tbody.innerHTML = rows.length ? rows.join('') : `<tr><td colspan="4">${empty('No students.')}</td></tr>`;
      afterAvatars(tbody);
      if (window.BLSDashboard) BLSDashboard.initSearch('stu-search', '.stu-row');
    },

    'teacher:assignments': async ({ asHod = false } = {}) => {
      const isHod = Boolean(asHod);
      const [{ assignments }, classData] = await Promise.all([
        api('/school/assignments'),
        api('/school/my-classes'),
      ]);
      const classes = classData.classes || [];
      const hodScopeData = classData.hodScope || {};
      const refreshAssignments = () => LOADERS[isHod ? 'hod:assignments' : 'teacher:assignments']();
      const tbody = document.querySelector('.data-table tbody');
      if (!tbody) return;
      const fmtRelease = (iso) => {
        if (!iso) return 'Immediate';
        try {
          return new Date(iso).toLocaleString('en-GB', {
            timeZone: 'Africa/Cairo', day: 'numeric', month: 'short',
            hour: 'numeric', minute: '2-digit', hour12: true,
          });
        } catch { return String(iso); }
      };
      const availBadge = (a) => {
        if (a.availability === 'scheduled') return '<span class="tag tag-info">Scheduled</span>';
        if (a.availability === 'past_due') return '<span class="tag">Past due</span>';
        return '<span class="tag tag-done">Available</span>';
      };
      tbody.innerHTML = assignments.length ? assignments.map((a) => {
        const nAtt = (Array.isArray(a.attachments) && a.attachments.length)
          ? a.attachments.length
          : (a.attachmentUrl ? 1 : 0);
        const attLabel = nAtt
          ? `<br><span style="color:#888;font-size:10px;"><i class="ti ti-paperclip"></i> ${nAtt} file${nAtt > 1 ? 's' : ''}${a.attachmentName ? `: ${esc(a.attachmentName)}` : ''}</span>`
          : '<br><span style="color:#888;font-size:10px;">Written response</span>';
        const actionCell = isHod
          ? '<td><span style="font-size:11px;color:#888;">Department assignment</span></td>'
          : `<td>
          <button class="action-btn" data-edit="${a.id}" title="Edit"><i class="ti ti-edit"></i></button>
          <button class="action-btn" data-grade="${a.id}" data-title="${esc(a.title)}" title="View submissions"><i class="ti ti-pencil"></i></button>
          <button class="action-btn" data-del="${a.id}"><i class="ti ti-trash"></i></button></td>`;
        return `<tr data-assignment-id="${esc(a.id)}"><td><strong class="assign-title" data-assignment-authored data-no-translate>${esc(a.title)}</strong>${attLabel}<div style="margin-top:4px;">${availBadge(a)} <span style="font-size:10px;color:#666;">Release: ${esc(fmtRelease(a.releaseAt))}</span></div></td><td class="hide-mobile">${esc(a.grade || '')}</td><td>${fmtDate(a.dueDate)}</td><td>${a.submissionCount || 0}</td>${actionCell}</tr>`;
      }).join('') : `<tr><td colspan="5">${empty('No assignments.')}</td></tr>`;
      tbody.querySelectorAll('[data-grade]').forEach((b) => b.addEventListener('click', () => {
        if (!window.BLSAssignUI) { BLS.toast('Assignment module not loaded', 'error'); return; }
        BLSAssignUI.openTeacherGrader(b.getAttribute('data-grade'), b.getAttribute('data-title'), refreshAssignments);
      }));
      tbody.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
        BLS.confirmAction('Delete assignment?', () =>
          api(`/school/assignments/${b.getAttribute('data-del')}`, { method: 'DELETE' }).then(refreshAssignments)
        );
      }));
      tbody.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', async () => {
        const id = b.getAttribute('data-edit');
        const a = assignments.find((x) => x.id === id);
        if (!a) return;
        const modal = document.getElementById('new-assign');
        if (!modal) return;
        modal.dataset.editId = id;
        const titleEl = modal.querySelector('input:not([type=file]):not([type=date]):not([type=time])');
        if (titleEl) titleEl.value = a.title || '';
        const dueEl = modal.querySelector('#assign-due') || modal.querySelector('input[type=date]');
        if (dueEl) dueEl.value = (a.dueDate || '').toString().slice(0, 10);
        const rd = modal.querySelector('#assign-release-date');
        const rt = modal.querySelector('#assign-release-time');
        if (rd && rt && a.releaseAt) {
          try {
            const parts = new Intl.DateTimeFormat('en-CA', {
              timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit',
              hour: '2-digit', minute: '2-digit', hour12: false,
            }).formatToParts(new Date(a.releaseAt));
            const get = (t) => parts.find((p) => p.type === t)?.value;
            rd.value = `${get('year')}-${get('month')}-${get('day')}`;
            rt.value = `${get('hour')}:${get('minute')}`;
          } catch { rd.value = ''; rt.value = ''; }
        } else if (rd && rt) { rd.value = ''; rt.value = ''; }
        const ta = modal.querySelector('textarea');
        if (ta) ta.value = a.description || '';
        const hdr = modal.querySelector('.modal-header h3');
        if (hdr) hdr.textContent = 'Edit Assignment';
        const saveBtns = modal.querySelectorAll('[data-assign-save]');
        saveBtns.forEach((btn) => { btn.textContent = 'Save'; });
        BLS.openModal('new-assign');
      }));
      const modal = document.getElementById('new-assign');
      if (modal) {
        const box = modal.querySelector('#assign-class');
        let hodSubjectSelect = modal.querySelector('#assign-hod-subject');
        const hodSubjects = [...new Set(classes.map((c) => String(c.subject || '').trim()).filter(Boolean))]
          .sort((a, b) => a.localeCompare(b));
        if (isHod && !hodSubjectSelect && modal.querySelector('.modal-body')) {
          const field = document.createElement('div');
          field.className = 'form-group';
          field.id = 'assign-hod-subject-group';
          field.innerHTML = '<label>Subject — المادة</label><select class="form-control" id="assign-hod-subject"></select>';
          const classField = box?.closest('.form-group');
          if (classField) classField.parentNode.insertBefore(field, classField);
          hodSubjectSelect = field.querySelector('#assign-hod-subject');
        }
        if (isHod && hodSubjectSelect) {
          const field = hodSubjectSelect.closest('.form-group');
          hodSubjectSelect.innerHTML = hodSubjects.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
          if (field) field.style.display = hodSubjects.length > 1 ? '' : 'none';
          const selectedSubject = hodSubjectSelect.value || hodScopeData.subject || hodSubjects[0] || '';
          if (selectedSubject && hodSubjects.includes(selectedSubject)) hodSubjectSelect.value = selectedSubject;
          const fillHodClasses = () => {
            if (box && window.BLSGradePick) {
              BLSGradePick.fill(box, classes.filter((c) => String(c.subject || '').trim() === hodSubjectSelect.value));
            }
          };
          hodSubjectSelect.onchange = fillHodClasses;
          fillHodClasses();
        } else if (box && window.BLSGradePick) {
          BLSGradePick.fill(box, classes || []);
        } else {
          const sel = modal.querySelector('select');
          if (sel && classes?.length) {
            sel.innerHTML = classes.map((c) => `<option value="${esc(c.grade || c.name)}">${esc(c.name)} (${esc(c.grade || '')})</option>`).join('');
          }
        }
        // Ensure multi-file input exists with image+pdf accept (may already be in HTML)
        let fileInput = modal.querySelector('#assign-file');
        if (!fileInput && modal.querySelector('.modal-body')) {
          const fg = document.createElement('div');
          fg.className = 'form-group';
          fg.innerHTML = '<label>Attachments — المرفقات (PDF / images)</label><input type="file" class="form-control" id="assign-file" multiple accept=".pdf,application/pdf,.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"/><p style="font-size:11px;color:#888;margin-top:6px;">Optional. PDF, JPG, JPEG, PNG, WEBP. Up to 10 files.</p>';
          modal.querySelector('.modal-body').appendChild(fg);
          fileInput = fg.querySelector('#assign-file');
        } else if (fileInput) {
          fileInput.multiple = true;
          fileInput.setAttribute('accept', '.pdf,application/pdf,.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp');
        }
        modal.addEventListener('click', (ev) => {
          if (ev.target?.closest?.('.modal-close') || ev.target?.closest?.('[onclick*="closeModal"]')) {
            delete modal.dataset.editId;
            const hdr = modal.querySelector('.modal-header h3');
            if (hdr) hdr.textContent = 'Create Assignment';
            modal.querySelectorAll('[data-assign-save]').forEach((btn) => { btn.textContent = 'Create'; });
          }
        }, { once: false });
      }
      ensureAssignCreateVisible();
      wireForm('new-assign', async (m, { onProgress } = {}) => {
        const title = m.querySelector('input:not([type=file]):not([type=date]):not([type=time])')?.value?.trim();
        const gradeBox = m.querySelector('#assign-class');
        const grades = window.BLSGradePick ? BLSGradePick.selected(gradeBox) : [m.querySelector('select')?.value].filter(Boolean);
        const due = m.querySelector('#assign-due')?.value || m.querySelector('input[type=date]')?.value;
        const releaseDate = m.querySelector('#assign-release-date')?.value || '';
        const releaseTime = m.querySelector('#assign-release-time')?.value || '';
        const desc = m.querySelector('textarea')?.value;
        const fileInput = m.querySelector('#assign-file');
        let files = fileInput?.files ? Array.from(fileInput.files) : [];
        if (!title) throw new Error('Title required');
        const editId = m.dataset.editId;
        if (!editId && !grades.length) throw new Error('Select at least one class');
        const acceptExt = ['.pdf', '.jpg', '.jpeg', '.png', '.webp'];
        for (let i = 0; i < files.length; i += 1) {
          /* Hydrate Android content:// / Gallery handles BEFORE size checks. */
          if (window.BLSAuth && typeof BLSAuth.ensureReadableFile === 'function') {
            // eslint-disable-next-line no-await-in-loop
            files[i] = await BLSAuth.ensureReadableFile(files[i]);
          }
          assertUploadFile(files[i], { acceptExt });
        }
        if (files.length > 10) throw new Error('Too many files (max 10)');
        const payload = { title, dueDate: due, description: desc };
        if (releaseDate && releaseTime) {
          payload.releaseDate = releaseDate;
          payload.releaseTime = releaseTime;
        } else if (editId && (!releaseDate || !releaseTime)) {
          payload.clearRelease = true;
        }
        if (editId) {
          if (files.length && window.API?.school?.assignments?.updateWithFiles) {
            await API.school.assignments.updateWithFiles(editId, files, payload, onProgress);
          } else {
            await api(`/school/assignments/${editId}`, { method: 'PATCH', body: JSON.stringify(payload) });
          }
        } else {
          payload.grades = grades;
          payload.grade = grades[0];
          if (isHod) {
            payload.subject = m.querySelector('#assign-hod-subject')?.value || hodScopeData.subject || '';
            if (!payload.subject) throw new Error('Choose a subject');
          }
          if (files.length && window.API?.school?.assignments?.createWithFiles) {
            await API.school.assignments.createWithFiles(files, payload, onProgress);
          } else if (files[0] && window.API?.school?.assignments?.createWithFile) {
            await API.school.assignments.createWithFile(files[0], payload, onProgress);
          } else {
            await api('/school/assignments', { method: 'POST', body: JSON.stringify(payload) });
          }
        }
        delete m.dataset.editId;
        const hdr = m.querySelector('.modal-header h3');
        if (hdr) hdr.textContent = 'Create Assignment';
        m.querySelectorAll('[data-assign-save]').forEach((btn) => { btn.textContent = 'Create'; });
        if (fileInput) fileInput.value = '';
        refreshAssignments();
      });
    },

    'teacher:exams': async () => {
      const [{ exams }, { classes }] = await Promise.all([
        api('/school/exams'),
        api('/school/my-classes'),
      ]);
      const box = document.querySelector('.sec-card');
      if (!box) return;
      const fmtExamWhen = (iso) => {
        if (!iso) return '';
        try {
          return new Date(iso).toLocaleString('en-GB', {
            timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', year: 'numeric',
            hour: 'numeric', minute: '2-digit', hour12: true,
          });
        } catch { return ''; }
      };
      const statusLine = (e) => {
        if (e.published && e.status !== 'scheduled') {
          return `Published${e.publishedAt ? ` · ${fmtExamWhen(e.publishedAt)}` : ''}`;
        }
        if (e.status === 'scheduled' && e.scheduledPublishAt) {
          return `Scheduled · ${fmtExamWhen(e.scheduledPublishAt)}`;
        }
        return 'Draft';
      };
      box.innerHTML = exams.length ? exams.map((e) =>
        `<div class="list-item exam-li"><div class="li-icon" style="background:#E8F0FF;color:#1B2E6B;"><i class="ti ti-clipboard-check"></i></div>
          <div class="li-info exam-li-info"><h5 data-exam-authored data-no-translate>${esc(e.title)}</h5><p>${esc(e.grade || '')} • ${e.questionCount || 0} questions • ${esc(statusLine(e))}</p></div>
          <div class="exam-li-actions">
          <button class="btn btn-outline btn-sm" data-manage="${e.id}">Questions</button>
          ${!e.published ? `<button class="btn btn-gold btn-sm" data-pub-now="${e.id}">Publish Now</button>` : ''}
          ${e.status === 'scheduled' && !e.published ? `<button class="btn btn-outline btn-sm" data-cancel-sched="${e.id}">Cancel Schedule</button>` : ''}
          <button class="btn btn-outline btn-sm" data-results="${e.id}" title="Attempts, scores and reopen">Results</button>
          <button class="btn btn-gold btn-sm" data-grade="${e.id}" title="Grade essay answers">Grade</button>
          <button class="action-btn" data-del="${e.id}" aria-label="Delete exam"><i class="ti ti-trash"></i></button>
          </div>
        </div>`
      ).join('') : empty('No exams yet. Create one below.');
      box.querySelectorAll('[data-manage]').forEach((b) => b.addEventListener('click', () => {
        if (!window.BLSExamUI) { BLS.toast('Exam module not loaded', 'error'); return; }
        BLSExamUI.openTeacherExamBuilder(b.getAttribute('data-manage'), () => LOADERS['teacher:exams']());
      }));
      box.querySelectorAll('[data-pub-now]').forEach((b) => b.addEventListener('click', () => {
        BLS.confirmAction('Publish this exam now?', () =>
          api(`/school/exams/${b.getAttribute('data-pub-now')}/publish`, { method: 'POST' })
            .then(() => { BLS.toast('Published'); LOADERS['teacher:exams'](); })
            .catch((e) => BLS.toast(e.message || 'Publish failed', 'error'))
        );
      }));
      box.querySelectorAll('[data-cancel-sched]').forEach((b) => b.addEventListener('click', () => {
        BLS.confirmAction('Cancel schedule and return to Draft?', () =>
          api(`/school/exams/${b.getAttribute('data-cancel-sched')}/cancel-schedule`, { method: 'POST' })
            .then(() => { BLS.toast('Schedule cancelled'); LOADERS['teacher:exams'](); })
            .catch((e) => BLS.toast(e.message || 'Cancel failed', 'error'))
        );
      }));
      box.querySelectorAll('[data-results]').forEach((b) => b.addEventListener('click', () => {
        if (!window.BLSExamUI?.openExamResults) { BLS.toast('Exam module not loaded', 'error'); return; }
        BLSExamUI.openExamResults(b.getAttribute('data-results'), () => LOADERS['teacher:exams']());
      }));
      const examId = new URLSearchParams(location.search).get('examId');
      if (examId) requestAnimationFrame(() => {
        const shouldGrade = new URLSearchParams(location.search).get('grade') === '1';
        const target = box.querySelector(`[data-${shouldGrade ? 'grade' : 'results'}="${CSS.escape(examId)}"]`);
        target?.closest('.list-item')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target?.click();
      });
      box.querySelectorAll('[data-grade]').forEach((b) => b.addEventListener('click', () => {
        if (!window.BLSExamUI?.openTeacherExamGrader) { BLS.toast('Exam module not loaded', 'error'); return; }
        BLSExamUI.openTeacherExamGrader(b.getAttribute('data-grade'), () => LOADERS['teacher:exams']());
      }));
      box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () =>
        BLS.confirmAction('Delete exam?', () =>
          api(`/school/exams/${b.getAttribute('data-del')}`, { method: 'DELETE' }).then(() => LOADERS['teacher:exams']())
        )
      ));
      const collectExamSubjects = (classList, gradeLabels) => {
        const labels = Array.isArray(gradeLabels) && gradeLabels.length
          ? new Set(gradeLabels.map((g) => String(g)))
          : null;
        const set = new Set();
        (classList || []).forEach((c) => {
          const g = c.grade || c.name;
          if (labels && g && !labels.has(g)) return;
          const s = String(c.assignmentSubject || c.subject || '').trim();
          if (s) set.add(s);
        });
        return [...set].sort((a, b) => a.localeCompare(b));
      };

      const syncExamSubjectPicker = (modal, classList, picker) => {
        const sel = modal.querySelector('#exam-subject');
        const hint = modal.querySelector('#exam-subject-hint');
        const createBtn = modal.querySelector('.modal-footer .btn-primary[type="submit"], .modal-footer button.btn-primary');
        if (!sel) return;
        const prev = sel.value;
        const labels = picker?.getTargetGradeLabels?.() || null;
        const subjects = collectExamSubjects(classList, labels);
        sel.innerHTML = '';
        if (!subjects.length) {
          sel.appendChild(new Option('— No subject assigned —', ''));
          sel.value = '';
          sel.disabled = true;
          sel.required = true;
          if (hint) {
            hint.textContent = 'No subject is assigned for the selected classes. Ask an admin to assign a subject before creating an exam.';
            hint.style.color = '#B42318';
          }
          if (createBtn) createBtn.disabled = true;
          return;
        }
        if (subjects.length === 1) {
          sel.appendChild(new Option(subjects[0], subjects[0]));
          sel.value = subjects[0];
          sel.disabled = true;
          sel.required = false;
          if (hint) {
            hint.textContent = `Subject: ${subjects[0]} (from your class assignment). French/German exams reach only students enrolled in that language.`;
            hint.style.color = '';
          }
          if (createBtn) createBtn.disabled = false;
          return;
        }
        sel.appendChild(new Option('— Select subject —', ''));
        subjects.forEach((s) => sel.appendChild(new Option(s, s)));
        sel.disabled = false;
        sel.required = true;
        sel.value = subjects.includes(prev) ? prev : '';
        if (hint) {
          hint.textContent = 'Select the exam subject. French and German exams reach only students enrolled in that language.';
          hint.style.color = '';
        }
        if (createBtn) createBtn.disabled = !sel.value;
      };

      wireForm('new-exam', async (modal) => {
        const title = modal.querySelector('#exam-title')?.value?.trim()
          || modal.querySelector('input:not([type=date]):not([type=time]):not([type=number]):not([type=radio])')?.value?.trim();
        const examDate = modal.querySelector('#exam-date')?.value;
        const durationMin = parseInt(modal.querySelector('#exam-duration')?.value || '30', 10);
        if (!title) throw new Error('Title required');
        const picker = modal.querySelector('#exam-target')?.__examTarget;
        if (!picker) throw new Error('Target picker not loaded — refresh the page');
        const target = picker.getPayload();
        const subjectEl = modal.querySelector('#exam-subject');
        const subject = subjectEl?.value?.trim() || '';
        const subjects = collectExamSubjects(classes || [], picker.getTargetGradeLabels?.());
        if (!subjects.length) {
          throw new Error('No subject assigned for the selected classes — ask an admin to assign a subject');
        }
        if (subjects.length > 1 && !subject) {
          throw new Error('Select a subject');
        }
        if (subject && !subjects.includes(subject)) {
          throw new Error('Selected subject is not assigned for the selected classes');
        }
        if (!Number.isFinite(durationMin) || durationMin < 5) throw new Error('Duration must be at least 5 minutes');
        const wantSchedule = modal.querySelector('#exam-avail-schedule')?.checked;
        const publishDate = modal.querySelector('#exam-publish-date')?.value;
        const publishTime = modal.querySelector('#exam-publish-time')?.value;
        if (wantSchedule) {
          if (!publishDate || !publishTime) throw new Error('Publish date and time are required for scheduling');
        }
        const payload = {
          title,
          examDate,
          durationMin,
          examMode: 'online',
          subject: subject || subjects[0],
          ...target,
        };
        const created = await api('/school/exams', { method: 'POST', body: JSON.stringify(payload) });
        const nCreated = created?.exams?.length || 1;
        if (wantSchedule) {
          window.__blsPendingExamSchedule = { publishDate, publishTime, examId: created?.exam?.id || created?.exams?.[0]?.id };
          BLS.toast(`Exam created${nCreated > 1 ? ` for ${nCreated} classes` : ''}. Add questions, then confirm Schedule in the builder.`);
        }
        picker.reset();
        if (subjectEl) subjectEl.value = '';
        syncExamSubjectPicker(modal, classes || [], picker);
        LOADERS['teacher:exams']();
        const newId = created?.exam?.id || created?.exams?.[0]?.id;
        if (newId && window.BLSExamUI) {
          setTimeout(() => BLSExamUI.openTeacherExamBuilder(newId, () => LOADERS['teacher:exams']()), 200);
        }
      });
      const examModal = document.getElementById('new-exam');
      if (examModal) {
        const toggleSched = () => {
          const on = examModal.querySelector('#exam-avail-schedule')?.checked;
          const fields = examModal.querySelector('#exam-schedule-fields');
          if (fields) fields.style.display = on ? '' : 'none';
        };
        examModal.querySelectorAll('input[name="exam-avail"]').forEach((r) => {
          if (!r.dataset.schedBound) {
            r.dataset.schedBound = '1';
            r.addEventListener('change', toggleSched);
          }
        });
        toggleSched();
        const targetRoot = examModal.querySelector('#exam-target');
        if (targetRoot && window.BLSExamUI?.mountTargetPicker) {
          if (targetRoot.__examTarget?.setClasses) {
            targetRoot.__examTarget.setClasses(classes || []);
          } else {
            targetRoot.__examTarget = BLSExamUI.mountTargetPicker(targetRoot, classes || []);
          }
          const picker = targetRoot.__examTarget;
          picker.onChange?.(() => syncExamSubjectPicker(examModal, classes || [], picker));
          const subjectEl = examModal.querySelector('#exam-subject');
          if (subjectEl && !subjectEl.dataset.subjBound) {
            subjectEl.dataset.subjBound = '1';
            subjectEl.addEventListener('change', () => {
              const createBtn = examModal.querySelector('.modal-footer .btn-primary[type="submit"], .modal-footer button.btn-primary');
              if (createBtn && !subjectEl.disabled) createBtn.disabled = !subjectEl.value;
            });
          }
          syncExamSubjectPicker(examModal, classes || [], picker);
        }
      }
    },

    'teacher:attendance': async () => {
      // Attendance management removed from teacher experience (admin-only).
      location.replace('teacher-dashboard.html');
    },

    'admin:attendance': async () => {
      const CL = window.BLSClassLevels;
      const user = window.BLSAuth?.currentUser || null;
      const levels = CL?.levelsForUser?.(user) || CL?.CLASS_LEVELS || [];
      // Students are stored as full labels ("Grade 1 — 1a"), not bare levels ("Grade 1").
      const classOptions = [];
      levels.forEach((level) => {
        const sections = Array.isArray(level.sections) ? level.sections : [];
        if (!sections.length) {
          const label = level.label || level.id;
          if (label) classOptions.push({ value: label, label });
          return;
        }
        sections.forEach((sec) => {
          const value = CL.classLabel
            ? CL.classLabel(level.id, sec.id || sec.label)
            : `${level.label} — ${sec.label || sec.id}`;
          if (value) classOptions.push({ value, label: value });
        });
      });
      const tbody = document.querySelector('.data-table tbody');
      if (!tbody) return;
      const today = new Date().toISOString().slice(0, 10);
      const dateInput = document.querySelector('.filter-bar input[type=date]');
      if (dateInput && !dateInput.value) dateInput.value = today;
      const getDate = () => (dateInput?.value || today);

      let classSel = document.getElementById('att-class-filter');
      if (!classSel) {
        const bar = document.querySelector('.filter-bar');
        classSel = document.createElement('select');
        classSel.id = 'att-class-filter';
        classSel.className = 'form-control';
        classSel.style.cssText = 'width:auto;min-width:200px;';
        bar?.appendChild(classSel);
      }

      // Build options + bind change once (rebuilding <select> on every reload races with user picks).
      if (!classSel.dataset.live) {
        classSel.dataset.live = '1';
        const opts = ['<option value="">Select class — اختر الفصل</option>'];
        classOptions.forEach((c) => {
          opts.push(`<option value="${esc(c.value)}">${esc(c.label)}</option>`);
        });
        classSel.innerHTML = opts.join('');
        const reload = () => {
          if (window.BLSPages?.hydrate) {
            BLSPages.hydrate('admin', 'attendance', { force: true });
          } else {
            LOADERS['admin:attendance']();
          }
        };
        classSel.addEventListener('change', reload);
        dateInput?.addEventListener('change', reload);
      }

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
            <button class="btn btn-gold btn-sm" type="button" id="att-save-all"><i class="ti ti-device-floppy"></i> Save all</button>`;
          header.appendChild(toolbar);
        }
      }
      if (toolbar && !toolbar.dataset.live) {
        toolbar.dataset.live = '1';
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
      }

      const grade = classSel.value;
      // Ignore stale async responses when the user switches class/date quickly.
      if (!LOADERS._attSeq) LOADERS._attSeq = 0;
      const seq = ++LOADERS._attSeq;
      if (!grade) {
        tbody.innerHTML = `<tr><td colspan="4">${empty('Select a class to mark attendance.')}</td></tr>`;
        return;
      }
      tbody.innerHTML = `<tr><td colspan="4" style="padding:20px;color:#888;">Loading students…</td></tr>`;
      const [{ students }, attRes] = await Promise.all([
        api(`/school/students?grade=${encodeURIComponent(grade)}&limit=2000`),
        api(`/school/attendance?grade=${encodeURIComponent(grade)}&date=${encodeURIComponent(getDate())}&limit=2000`).catch(() => ({ records: [] })),
      ]);
      if (seq !== LOADERS._attSeq || classSel.value !== grade) return;
      const day = getDate();
      const byStudent = new Map();
      (attRes.records || []).forEach((r) => {
        const d = String(r.date || '').slice(0, 10);
        if (d === day && r.studentId) byStudent.set(r.studentId, r.status);
      });
      tbody.innerHTML = students.length ? students.map((s) => {
        const cur = byStudent.get(s.id) || 'present';
        const optsStatus = ['present', 'absent', 'late', 'excused'].map((st) =>
          `<option value="${st}"${st === cur ? ' selected' : ''}>${st.charAt(0).toUpperCase()}${st.slice(1)}</option>`
        ).join('');
        return `<tr><td><div style="display:flex;align-items:center;gap:10px;">${av(s.fullName, s.avatarUrl, 32)}<strong>${esc(s.fullName)}</strong></div></td><td class="hide-mobile">${esc(s.grade || grade)}</td><td><select class="form-control att-sel" data-sid="${s.id}" style="padding:6px;">${optsStatus}</select></td><td><button class="btn btn-gold btn-sm att-save" data-sid="${s.id}">Save</button></td></tr>`;
      }).join('') : `<tr><td colspan="4">${empty('No students in this class.')}</td></tr>`;
      afterAvatars(tbody);
      tbody.querySelectorAll('.att-save').forEach((btn) => btn.addEventListener('click', async () => {
        const sid = btn.getAttribute('data-sid');
        const sel = tbody.querySelector(`.att-sel[data-sid="${sid}"]`);
        btn.disabled = true;
        try {
          await api('/school/attendance', { method: 'POST', body: JSON.stringify({ studentId: sid, date: getDate(), status: sel.value }) });
          BLS.toast('Attendance saved');
        } catch (e) {
          BLS.toast(e.message || 'Could not save attendance', 'error');
        } finally {
          btn.disabled = false;
        }
      }));
    },

    'teacher:reports': async () => {
      const grid = document.querySelector('.grid-2, .assign-grid');
      if (!grid) return;
      grid.innerHTML = `
        <div class="assign-card"><h5>Class Performance Report</h5><div class="meta">Graded assignments &amp; exams — your classes</div>
          <button class="btn btn-primary btn-sm btn-block" data-pdf="performance"><i class="ti ti-download"></i> Download PDF</button></div>`;
      wirePdfButtons(grid);
    },

    'parent:dashboard': async () => {
      const { child, children } = await parentChildCtx();
      if (!child) return;
      const grade = child.metadata?.grade || child.grade || '';
      let banner = document.getElementById('parent-viewing');
      if (!banner) {
        banner = document.createElement('div');
        banner.id = 'parent-viewing';
        banner.className = 'parent-viewing';
        document.querySelector('.child-switch')?.after(banner);
      }
      banner.innerHTML = `<strong>${esc(dn(child))}</strong><span>${esc(child.studentCode || '')}</span><span>${esc(grade)}</span>`;
      const [{ grades, pendingAssignments }, { summary }, notifRes, navRes, lessonRes] = await Promise.all([
        api(`/school/grades?studentId=${encodeURIComponent(child.id)}`),
        api(`/school/attendance/summary?studentId=${encodeURIComponent(child.id)}`),
        api('/notifications?limit=5').catch(() => ({ notifications: [] })),
        (API.school?.navCounts ? API.school.navCounts() : api('/school/nav-counts')).catch(() => ({})),
        api(`/lessons?studentId=${encodeURIComponent(child.id)}&limit=8`).catch(() => ({ lessons: [] })),
      ]);
      if (!parentStill(child)) return;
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
        perf.innerHTML = `<div class="sec-header"><h4>Academic Performance — <span class="person-name" data-no-translate>${esc((dn(child) || '').trim().split(/\s+/)[0] || dn(child))}</span> · ${esc(grade)}</h4><a class="link" href="parent-child-progress.html">Full Report</a></div>` +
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
                <div class="li-info"><h5 data-authored-content data-notification-authored data-no-translate translate="no">${esc(n.title)}</h5><p data-authored-content data-notification-authored data-no-translate translate="no">${body}</p></div></div>`;
            }).join('')
            : `<p style="padding:12px;color:#888;font-size:13px;">No notifications yet.</p>`);
        notifCard.querySelectorAll('[data-parent-notif]').forEach((el) => {
          el.addEventListener('click', () => {
            parentNotifNavigate(el.getAttribute('data-url'), el.getAttribute('data-body'), children);
          });
        });
      }
      if (navRes.unreadMessages > 0 && window.BLS) BLS.updateNavCounts(navRes);
      const classLessons = (lessonRes.lessons || []).filter((l) => !l.isSchoolLibrary);
      let mats = document.getElementById('parent-dash-materials');
      if (!mats) {
        mats = document.createElement('div');
        mats.id = 'parent-dash-materials';
        mats.className = 'sec-card';
        mats.style.marginTop = '16px';
        document.querySelector('.grid-2')?.after(mats);
      }
      mats.innerHTML = `<div class="sec-header"><h4>Class materials — <span class="person-name" data-no-translate>${esc(grade || 'selected child')}</span></h4><a class="link" href="parent-materials.html?child=${encodeURIComponent(child.id)}">Library</a></div>` +
        (classLessons.length
          ? classLessons.slice(0, 5).map((l) =>
            `<div class="list-item" style="cursor:pointer;" onclick="location.href='parent-materials.html?child=${encodeURIComponent(child.id)}'">
              <div class="li-icon" style="background:#E8F0FF;color:#1B2E6B;"><i class="ti ti-book"></i></div>
              <div class="li-info"><h5 data-lesson-authored data-no-translate>${esc(l.title)}</h5><p class="teacher-label">${tLabelEsc(l)}${l.createdAt ? ` · Uploaded ${fmtDateTime(l.createdAt)}` : ''}</p></div>
            </div>`
          ).join('')
          : `<p style="padding:12px;color:#888;font-size:13px;">No class materials for ${esc(grade || 'this child')} yet.</p>`);

      let assigns = document.getElementById('parent-dash-assignments');
      if (!assigns) {
        assigns = document.createElement('div');
        assigns.id = 'parent-dash-assignments';
        assigns.className = 'sec-card';
        assigns.style.marginTop = '16px';
        mats.after(assigns);
      }
      let childAssignments = [];
      try {
        const ar = await api(`/school/assignments?studentId=${encodeURIComponent(child.id)}`);
        childAssignments = ar.assignments || [];
      } catch (_) { /* ignore */ }
      if (!parentStill(child)) return;
      assigns.innerHTML = `<div class="sec-header"><h4>Assignments — <span class="person-name" data-no-translate>${esc(dn(child))}</span></h4></div>` +
        (childAssignments.length
          ? childAssignments.slice(0, 6).map((a) =>
            `<div class="list-item">
              <div class="li-icon" style="background:#FFF3E0;color:#BA7517;"><i class="ti ti-pencil"></i></div>
              <div class="li-info"><h5 class="assign-title" data-assignment-authored data-no-translate>${esc(a.title)}</h5><p class="teacher-label">${tLabelEsc(a)} · Uploaded: ${fmtDateTime(a.createdAt)}${a.dueDate ? ` · Due: ${fmtDate(a.dueDate)}` : ''}</p></div>
            </div>`
          ).join('')
          : `<p style="padding:12px;color:#888;font-size:13px;">No assignments for ${esc(dn(child))} yet.</p>`);
    },

    'parent:child-progress': async () => {
      const { child } = await parentChildCtx();
      if (!child) { setHtml('.sec-card', empty('No linked children.')); return; }
      const [gradeRes, monthlyRes] = await Promise.all([
        api(`/school/grades?studentId=${encodeURIComponent(child.id)}`),
        api(`/school/monthly-grades?studentId=${encodeURIComponent(child.id)}`)
          .then((data) => ({ data }))
          .catch((error) => ({ error })),
      ]);
      if (!parentStill(child)) return;
      const { grades = [] } = gradeRes;
      const hdr = document.querySelector('#parent-subject-performance .sec-header h4, .sec-card .sec-header h4');
      if (hdr) hdr.textContent = `Subject Performance — ${dn(child)}`;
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
      const monthlyBox = document.getElementById('parent-monthly-grades-content');
      if (monthlyBox) {
        monthlyBox.innerHTML = monthlyRes.error
          ? empty('Monthly grades are temporarily unavailable.')
          : monthlyGradesMarkup(monthlyRes.data?.months || []);
      }
      const monthlyHeader = document.querySelector('#parent-monthly-grades-card .sec-header h4');
      if (monthlyHeader) monthlyHeader.textContent = `Monthly Grades — ${dn(child)}`;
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
      if (!parentStill(child)) return;
      setHtml('.stats-row', `
        <div class="stat-card"><h4>${summary.rate}%</h4><p>Attendance Rate</p></div>
        <div class="stat-card"><h4>${summary.present}</h4><p>Present Days</p></div>
        <div class="stat-card"><h4>${summary.absent}</h4><p>Absences</p></div>`);
      const sec = document.querySelector('.sec-card');
      if (sec) {
        sec.innerHTML = `<div class="sec-header"><h4>Recent Attendance — <span class="person-name" data-no-translate>${esc(dn(child))}</span></h4></div>` +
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
      const cards = await Promise.all(children.map(async (c) => {
        let gradeMarkup = '';
        try {
          const { months = [] } = await api(`/school/monthly-grades?studentId=${encodeURIComponent(c.id)}`);
          gradeMarkup = monthlyGradesMarkup(months);
        } catch (_) {
          gradeMarkup = empty('Monthly grades are temporarily unavailable.');
        }
        return `
        <div class="assign-card">
          <div class="li-icon" style="background:#E8F0FF;color:#1B2E6B;width:48px;height:48px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:24px;margin-bottom:12px;"><i class="ti ti-report"></i></div>
          <h5>Report Card — ${esc(dn(c))}</h5>
          <div class="meta">${esc(c.studentCode || c.grade || '')}</div>
          <button class="btn btn-primary btn-sm btn-block" data-pdf="report-card" data-student="${c.id}"><i class="ti ti-download"></i> Download PDF</button>
          <button class="btn btn-outline btn-sm btn-block" style="margin-top:8px;" data-pdf="attendance" data-student="${c.id}"><i class="ti ti-calendar-check"></i> Attendance PDF</button>
          <div style="margin-top:16px;"><h6 style="margin:0 0 10px;">Monthly Grades</h6>${gradeMarkup}</div>
        </div>`;
      }));
      grid.innerHTML = cards.join('');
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
      const state = { audience: document.querySelector('[data-pts-tab].active')?.getAttribute('data-pts-tab') || 'students' };
      const isTeachers = () => state.audience === 'teachers';

      const loadList = async () => {
        const q = (searchEl?.value || '').trim();
        const data = isTeachers()
          ? await (window.API?.points?.adminSearchTeachers
            ? API.points.adminSearchTeachers({ q, limit: 50 })
            : api(`/points/admin/teachers?q=${encodeURIComponent(q)}&limit=50`))
          : await (window.API?.points?.adminSearch
            ? API.points.adminSearch({ q, limit: 50 })
            : api(`/points/admin/students?q=${encodeURIComponent(q)}&limit=50`));
        const students = data.teachers || data.students || [];
        if (countEl) countEl.textContent = `${students.length} shown`;
        if (!students.length) {
          listEl.innerHTML = `<div class="pts-empty">${empty(isTeachers() ? 'No teachers found.' : 'No students found.')}</div>`;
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
        const data = isTeachers()
          ? await (window.API?.points?.adminGetTeacher
            ? API.points.adminGetTeacher(id)
            : api(`/points/admin/teachers/${id}`))
          : await (window.API?.points?.adminGet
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
          ${window.BLSAuth?.currentUser?.role === 'hod' ? '<p style="font-size:12px;color:#888;">View only — HOD cannot change points.</p>' : `<div class="pts-actions">
            <button type="button" class="btn btn-outline btn-sm" data-act="revoke-login"><i class="ti ti-login"></i> Remove login points</button>
            <button type="button" class="btn btn-outline btn-sm" data-act="add"><i class="ti ti-plus"></i> Add points</button>
            <button type="button" class="btn btn-outline btn-sm" data-act="sub"><i class="ti ti-minus"></i> Subtract points</button>
            <button type="button" class="btn btn-outline btn-sm" data-act="set"><i class="ti ti-edit"></i> Set total</button>
            <button type="button" class="btn btn-gold btn-sm" data-act="reset"><i class="ti ti-trash"></i> Reset to 0</button>
          </div>`}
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

        const noun = isTeachers() ? 'teacher' : 'student';
        const apiAdj = isTeachers() ? API.points.adminAdjustTeacher : API.points.adminAdjust;
        const apiSet = isTeachers() ? API.points.adminSetTeacher : API.points.adminSet;
        const apiReset = isTeachers() ? API.points.adminResetTeacher : API.points.adminReset;
        const apiRevoke = isTeachers() ? API.points.adminRevokeTeacherLogin : API.points.adminRevokeLogin;
        detailEl.querySelector('[data-act="revoke-login"]')?.addEventListener('click', () => {
          BLS.confirmAction(`Remove all daily-login points for this ${noun}?`, () =>
            run(() => apiRevoke(id), 'Login points removed'));
        });
        detailEl.querySelector('[data-act="reset"]')?.addEventListener('click', () => {
          BLS.confirmAction(`Reset ALL points for this ${noun} to 0? This cannot be undone.`, () =>
            run(() => apiReset(id), 'Points reset to 0'));
        });
        detailEl.querySelector('[data-act="add"]')?.addEventListener('click', () => {
          const raw = prompt('How many points to ADD?', '10');
          if (raw == null) return;
          const delta = Number(raw);
          if (!Number.isFinite(delta) || delta <= 0) return BLS.toast('Enter a positive number', 'error');
          run(() => apiAdj(id, { delta, note: 'admin manual add' }), 'Points added');
        });
        detailEl.querySelector('[data-act="sub"]')?.addEventListener('click', () => {
          const raw = prompt('How many points to SUBTRACT?', '10');
          if (raw == null) return;
          const n = Number(raw);
          if (!Number.isFinite(n) || n <= 0) return BLS.toast('Enter a positive number', 'error');
          run(() => apiAdj(id, { delta: -n, note: 'admin manual subtract' }), 'Points subtracted');
        });
        detailEl.querySelector('[data-act="set"]')?.addEventListener('click', () => {
          const raw = prompt('Set total points to exactly:', String(Math.round(data.totalPoints || 0)));
          if (raw == null) return;
          const total = Number(raw);
          if (!Number.isFinite(total) || total < 0) return BLS.toast('Enter a number ≥ 0', 'error');
          run(() => apiSet(id, { total, note: 'admin set total' }), 'Total updated');
        });
      };

      if (searchEl && !searchEl.dataset.live) {
        searchEl.dataset.live = '1';
        searchEl.addEventListener('input', () => {
          clearTimeout(debounce);
          debounce = setTimeout(loadList, 250);
        });
      }
      document.querySelectorAll('[data-pts-tab]').forEach((btn) => {
        btn.onclick = () => {
          state.audience = btn.getAttribute('data-pts-tab');
          selectedId = null;
          document.querySelectorAll('[data-pts-tab]').forEach((b) => b.classList.toggle('active', b === btn));
          if (searchEl) searchEl.placeholder = isTeachers()
            ? 'Search teacher by name or email…'
            : 'Search student by name, email, or code…';
          if (detailEl) detailEl.innerHTML = `<div class="pts-empty">Select a ${isTeachers() ? 'teacher' : 'student'} from the list.</div>`;
          const listHead = document.getElementById('pts-list-title');
          if (listHead) listHead.textContent = isTeachers() ? 'Teachers' : 'Students';
          loadList();
        };
      });
      await loadList();
    },

    'admin:accounts': async () => {
      const me = (typeof BLSAuth !== 'undefined' && BLSAuth.currentUser) || {};
      const state = { students: [], parents: [], admins: [], tab: 'students' };
      const t = (en) => (window.BLSLang ? BLSLang.tx(en) : en);

      const matchQ = (u, q) => {
        if (!q) return true;
        const hay = `${u.fullName || ''} ${u.email || ''} ${u.phone || ''} ${u.username || ''} ${u.studentCode || ''} ${u.metadata?.grade || ''} ${u.metadata?.arabicName || ''} ${u.metadata?.arabic_name || ''} ${u.metadata?.employeeCode || ''}`.toLowerCase();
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

      const countEl = document.getElementById('acc-count');
      const setCount = () => {
        if (!countEl) return;
        const n = state.total || (
          state.tab === 'students' ? state.students.length
            : state.tab === 'parents' ? state.parents.length
              : state.admins.length
        );
        const label = state.tab === 'students' ? t('students')
          : state.tab === 'parents' ? t('parents')
            : t('admins');
        countEl.textContent = n ? `${n} ${label}` : '';
      };

      const renderStudents = () => {
        const tbody = document.getElementById('acc-tbody-students');
        if (!tbody) return;
        const q = state.q;
        const rows = state.students;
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
        setCount();
      };

      const renderParents = () => {
        const tbody = document.getElementById('acc-tbody-parents');
        if (!tbody) return;
        const q = state.q;
        const rows = state.parents;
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
        setCount();
      };

      const renderAdmins = () => {
        const tbody = document.getElementById('acc-tbody-admins');
        if (!tbody) return;
        const q = state.q;
        const rows = state.admins;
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
        setCount();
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
          : 'Choose a section, search by name / phone / email / code, then open or delete an account.';
        const ar = tab === 'admins'
          ? 'تبويب الأدمن: اضغط «إضافة أدمن» لإنشاء حساب إدارة جديد.'
          : 'اختر القسم ثم ابحث بالاسم أو الهاتف أو الإيميل أو الكود.';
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
        if (addBtn) {
          const cur = window.BLSAuth?.currentUser;
          const meta = cur?.metadata || {};
          const kgOnly = cur?.role === 'admin' && (
            meta.kgStageAdmin === true
            || meta.kg_stage_admin === true
            || /^(kg|kindergarten|pre-?kg|kg-?only|kg-?stage)$/.test(String(meta.scope || '').toLowerCase().trim())
          );
          addBtn.style.display = (tab === 'admins' && !kgOnly) ? '' : 'none';
        }
        setHint(tab);
        renderActive();
        if (window.BLSLang) BLSLang.apply();
      };

      const PAGE = 50;
      state.offset = 0;
      state.total = 0;
      state.q = '';

      const loadActive = async () => {
        const role = state.tab === 'students' ? 'student'
          : state.tab === 'parents' ? 'parent' : 'admin';
        const page = await fetchUsersPage(role, { search: state.q, limit: PAGE, offset: state.offset });
        state.total = page.total;
        if (role === 'student') state.students = page.users;
        else if (role === 'parent') state.parents = page.users;
        else state.admins = page.users;
        renderActive();
        let pager = document.getElementById('acc-pager');
        if (!pager) {
          pager = document.createElement('div');
          pager.id = 'acc-pager';
          pager.style.cssText = 'display:flex;gap:8px;align-items:center;justify-content:flex-end;margin:8px 0;';
          document.getElementById('acc-count')?.parentElement?.appendChild(pager)
            || document.querySelector('[data-acc-panel].active')?.appendChild(pager);
        }
        const list = role === 'student' ? state.students
          : role === 'parent' ? state.parents : state.admins;
        const from = page.total ? page.offset + 1 : 0;
        const to = Math.min(page.offset + list.length, page.total);
        pager.innerHTML = `
          <span style="font-size:12px;color:#666;">${from}–${to} of ${page.total}</span>
          <button type="button" class="btn btn-outline btn-sm" data-prev ${page.offset <= 0 ? 'disabled' : ''}>Prev</button>
          <button type="button" class="btn btn-outline btn-sm" data-next ${page.offset + list.length >= page.total ? 'disabled' : ''}>Next</button>`;
        pager.querySelector('[data-prev]')?.addEventListener('click', () => {
          state.offset = Math.max(0, state.offset - PAGE);
          loadActive();
        });
        pager.querySelector('[data-next]')?.addEventListener('click', () => {
          state.offset += PAGE;
          loadActive();
        });
      };

      document.querySelectorAll('[data-acc-tab]').forEach((btn) => {
        btn.onclick = () => {
          state.offset = 0;
          setTab(btn.getAttribute('data-acc-tab'));
          loadActive();
        };
      });
      const search = document.getElementById('acc-search');
      if (search && !search.dataset.live) {
        search.dataset.live = '1';
        search.placeholder = (window.BLSLang && BLSLang.isAr())
          ? 'ابحث بالاسم / الهاتف / الإيميل / الكود…'
          : 'Search name / phone / email / code…';
        search.addEventListener('input', debounce(() => {
          state.q = (search.value || '').trim();
          state.offset = 0;
          loadActive();
        }, 280));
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
            const kgOnly = !!document.getElementById('adm-kg-scope')?.checked;
            const payload = {
              role: 'admin',
              fullName,
              email,
              phone: phone || undefined,
              password,
            };
            if (kgOnly) {
              payload.metadata = {
                scope: 'kg',
                kgStageAdmin: true,
                allSubjects: true,
              };
            }
            await api('/users', {
              method: 'POST',
              body: JSON.stringify(payload),
            });
            BLS.toast(kgOnly ? t('KG admin account created') : t('Admin account created'));
            BLS.closeModal('add-admin');
            ['adm-name', 'adm-email', 'adm-phone', 'adm-pass'].forEach((id) => {
              const el = document.getElementById(id);
              if (el) el.value = '';
            });
            const kg = document.getElementById('adm-kg-scope');
            if (kg) kg.checked = false;
            LOADERS['admin:accounts']();
          } catch (e) {
            BLS.toast(e.message || t('Could not create admin'), 'error');
          } finally {
            createBtn.disabled = false;
          }
        });
      }

      const hashTab = (location.hash || '').replace('#', '');
      const initial = ['students', 'parents', 'admins'].includes(hashTab) ? hashTab : 'students';
      state.tab = initial;
      setTab(initial);
      await loadActive();
    },

    'admin:parents': async () => { location.replace('admin-accounts.html#parents'); },
    'admin:admins': async () => { location.replace('admin-accounts.html#admins'); },

    'admin:students': async () => {
      const tbody = document.querySelector('.data-table tbody');
      if (!tbody) return;
      const PAGE = 50;
      const state = { offset: 0, total: 0, q: '' };
      const pagerId = 'admin-stu-pager';
      let pager = document.getElementById(pagerId);
      if (!pager) {
        pager = document.createElement('div');
        pager.id = pagerId;
        pager.style.cssText = 'display:flex;gap:8px;align-items:center;justify-content:flex-end;margin:8px 0;flex-wrap:wrap;';
        tbody.closest('.sec-card, .table-wrap, .card')?.appendChild(pager)
          || tbody.parentElement?.parentElement?.appendChild(pager);
      }
      const paint = (list, meta) => {
        tbody.innerHTML = list.length ? list.map((u) =>
          `<tr class="admin-stu-row"><td><div style="display:flex;align-items:center;gap:10px;">${av(u.fullName, u.avatarUrl, 34)}<div><strong>${esc(u.fullName)}</strong><br><span style="color:#AAA;font-size:10px;">${esc(u.studentCode || u.email || u.phone || '')}</span></div></div></td><td class="hide-mobile">${esc(u.metadata?.grade || '')}</td><td class="hide-mobile">—</td><td><span class="status-badge s-active">${esc(u.status)}</span></td><td><button class="action-btn" data-view="${u.id}" title="View / edit account"><i class="ti ti-eye"></i></button> <button class="action-btn" data-del="${u.id}" title="Delete account permanently"><i class="ti ti-trash"></i></button></td></tr>`
        ).join('') : `<tr><td colspan="5">${empty(state.q ? 'No search results.' : 'No students.')}</td></tr>`;
        afterAvatars(tbody);
        tbody.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () =>
          window.BLSAccount?.open(b.getAttribute('data-view'), () => load())
        ));
        tbody.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () =>
          BLS.confirmAction(
            'حذف حساب الطالب نهائيًا مع الإيميل؟ هذا لا يمكن التراجع عنه.\nDelete this student account permanently (including email/login)?',
            async () => {
              try {
                await api(`/users/${b.getAttribute('data-del')}`, { method: 'DELETE' });
                BLS.toast('Student account deleted');
                load();
              } catch (e) {
                BLS.toast(e.message || 'Delete failed', 'error');
              }
            }
          )
        ));
        const from = meta.total ? meta.offset + 1 : 0;
        const to = Math.min(meta.offset + list.length, meta.total);
        pager.innerHTML = `
          <span style="font-size:12px;color:#666;">${from}–${to} of ${meta.total}</span>
          <button type="button" class="btn btn-outline btn-sm" data-prev ${meta.offset <= 0 ? 'disabled' : ''}>Prev</button>
          <button type="button" class="btn btn-outline btn-sm" data-next ${meta.offset + list.length >= meta.total ? 'disabled' : ''}>Next</button>`;
        pager.querySelector('[data-prev]')?.addEventListener('click', () => {
          state.offset = Math.max(0, state.offset - PAGE);
          load();
        });
        pager.querySelector('[data-next]')?.addEventListener('click', () => {
          state.offset += PAGE;
          load();
        });
      };
      const load = async () => {
        tbody.innerHTML = `<tr><td colspan="5" style="padding:20px;color:#888;">Loading…</td></tr>`;
        const page = await fetchUsersPage('student', { search: state.q, limit: PAGE, offset: state.offset });
        state.total = page.total;
        if (state.offset > 0 && !page.users.length) {
          state.offset = 0;
          return load();
        }
        paint(page.users, page);
      };
      const input = document.getElementById('admin-stu-search');
      if (input && !input.dataset.livePage) {
        input.dataset.livePage = '1';
        input.placeholder = 'Search name / code / email / phone…';
        input.addEventListener('input', debounce(() => {
          state.q = (input.value || '').trim();
          state.offset = 0;
          load();
        }, 280));
      }
      await load();
    },

    'admin:teachers': async () => {
      const tbody = document.querySelector('.data-table tbody');
      if (!tbody) return;
      const PAGE = 50;
      const state = { offset: 0, total: 0, q: '' };
      const pagerId = 'admin-tea-pager';
      let pager = document.getElementById(pagerId);
      if (!pager) {
        pager = document.createElement('div');
        pager.id = pagerId;
        pager.style.cssText = 'display:flex;gap:8px;align-items:center;justify-content:flex-end;margin:8px 0;flex-wrap:wrap;';
        tbody.closest('.sec-card, .table-wrap, .card')?.appendChild(pager)
          || tbody.parentElement?.parentElement?.appendChild(pager);
      }
      const paint = (list, meta) => {
        tbody.innerHTML = list.length ? list.map((u) =>
          `<tr class="tea-row"><td><div style="display:flex;align-items:center;gap:10px;">${av(u.fullName, u.avatarUrl, 34)}<div><strong class="teacher-label">${esc(tLabel(u))}</strong><br><span style="color:#AAA;font-size:10px;">${esc(u.email || u.phone || '')}</span></div></div></td><td class="hide-mobile">${esc((u.subjects || []).join(', ') || u.metadata?.department || u.metadata?.subject || '—')}</td><td class="hide-mobile">${esc(u.metadata?.grade || '—')}</td><td><span class="status-badge s-active">${esc(u.status)}</span></td><td><button class="action-btn" data-view="${u.id}" title="View / edit account"><i class="ti ti-eye"></i></button> <button class="action-btn" data-del="${u.id}" title="Delete teacher account"><i class="ti ti-trash"></i></button></td></tr>`
        ).join('') : `<tr><td colspan="5">${empty(state.q ? 'No search results.' : 'No teachers.')}</td></tr>`;
        afterAvatars(tbody);
        tbody.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () =>
          window.BLSAccount?.open(b.getAttribute('data-view'), () => load())
        ));
        tbody.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () =>
          BLS.confirmAction(
            'حذف حساب المعلم نهائيًا؟\nDelete this teacher account permanently?',
            async () => {
              try {
                await api(`/users/${b.getAttribute('data-del')}`, { method: 'DELETE' });
                BLS.toast('Teacher account deleted');
                load();
              } catch (e) {
                BLS.toast(e.message || 'Delete failed', 'error');
              }
            }
          )
        ));
        const from = meta.total ? meta.offset + 1 : 0;
        const to = Math.min(meta.offset + list.length, meta.total);
        pager.innerHTML = `
          <span style="font-size:12px;color:#666;">${from}–${to} of ${meta.total}</span>
          <button type="button" class="btn btn-outline btn-sm" data-prev ${meta.offset <= 0 ? 'disabled' : ''}>Prev</button>
          <button type="button" class="btn btn-outline btn-sm" data-next ${meta.offset + list.length >= meta.total ? 'disabled' : ''}>Next</button>`;
        pager.querySelector('[data-prev]')?.addEventListener('click', () => {
          state.offset = Math.max(0, state.offset - PAGE);
          load();
        });
        pager.querySelector('[data-next]')?.addEventListener('click', () => {
          state.offset += PAGE;
          load();
        });
      };
      const load = async () => {
        tbody.innerHTML = `<tr><td colspan="5" style="padding:20px;color:#888;">Loading…</td></tr>`;
        const page = await fetchUsersPage('teacher', { search: state.q, limit: PAGE, offset: state.offset });
        state.total = page.total;
        if (state.offset > 0 && !page.users.length) {
          state.offset = 0;
          return load();
        }
        paint(page.users, page);
      };
      const input = document.getElementById('admin-tea-search');
      if (input && !input.dataset.livePage) {
        input.dataset.livePage = '1';
        input.placeholder = 'Search name / email / phone / subject…';
        input.addEventListener('input', debounce(() => {
          state.q = (input.value || '').trim();
          state.offset = 0;
          load();
        }, 280));
      }
      await load();
    },

    'admin:courses': async () => {
      const [{ courses }, teachersRes] = await Promise.all([
        api('/school/courses'),
        api('/users?role=teacher&limit=2000').catch(() => ({ users: [] })),
      ]);
      const teachers = teachersRes.users || [];
      const tbody = document.querySelector('#courses-table tbody') || document.querySelector('.data-table tbody');
      if (!tbody) return;
      tbody.innerHTML = courses.length ? courses.map((c) =>
        `<tr><td><strong>${esc(c.name)}</strong>${c.subject ? `<div style="font-size:11px;color:#888;">${esc(c.subject)}</div>` : ''}</td><td class="hide-mobile">${esc(c.grade || '—')}</td><td class="hide-mobile">${tLabelEsc({ teacherName: c.teacherName, subject: c.subject, subjects: c.subjects })}</td><td><button class="action-btn" data-del="${c.id}" title="Delete"><i class="ti ti-trash"></i></button></td></tr>`
      ).join('') : `<tr><td colspan="4">${empty('No courses yet.')}</td></tr>`;
      tbody.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () =>
        BLS.confirmAction('Delete this course?', async () => {
          try {
            await api(`/school/courses/${b.getAttribute('data-del')}`, { method: 'DELETE' });
            BLS.toast('Course deleted');
            LOADERS['admin:courses']();
          } catch (e) {
            BLS.toast(e.message || 'Delete failed', 'error');
          }
        })
      ));
      const sel = document.getElementById('course-teacher');
      if (sel && !sel.dataset.filled) {
        sel.dataset.filled = '1';
        sel.innerHTML = '<option value="">— Unassigned —</option>'
          + teachers.map((t) => `<option value="${esc(t.id)}">${esc(t.fullName)}</option>`).join('');
      }
      const saveBtn = document.getElementById('course-save');
      if (saveBtn && !saveBtn.dataset.live) {
        saveBtn.dataset.live = '1';
        saveBtn.addEventListener('click', async () => {
          const name = document.getElementById('course-name')?.value?.trim();
          const grade = document.getElementById('course-grade')?.value?.trim();
          const subject = document.getElementById('course-subject')?.value?.trim();
          const teacherId = document.getElementById('course-teacher')?.value || undefined;
          if (!name) { BLS.toast('Course name required', 'error'); return; }
          saveBtn.disabled = true;
          try {
            await api('/school/courses', {
              method: 'POST',
              body: JSON.stringify({ name, grade: grade || undefined, subject: subject || undefined, teacherId }),
            });
            BLS.closeModal('add-course');
            BLS.toast('Course saved');
            ['course-name', 'course-grade', 'course-subject'].forEach((id) => {
              const el = document.getElementById(id); if (el) el.value = '';
            });
            if (sel) sel.value = '';
            LOADERS['admin:courses']();
          } catch (e) {
            BLS.toast(e.message || 'Could not save course', 'error');
          } finally {
            saveBtn.disabled = false;
          }
        });
      }
    },

    'student:schedule': async () => {
      const root = document.getElementById('week-schedule');
      if (!root) return;
      const { schedule } = await api('/school/schedule');
      root.innerHTML = renderWeekSchedule(schedule);
      hydrateScheduleImages(root);
    },

    'parent:schedule': async () => {
      const root = document.getElementById('week-schedule');
      if (!root) return;
      const childId = window.BLSParent?.getSelectedChildId?.() || localStorage.getItem('bls_selected_child') || '';
      const q = childId ? `?studentId=${encodeURIComponent(childId)}` : '';
      const { schedule } = await api(`/school/schedule${q}`);
      root.innerHTML = renderWeekSchedule(schedule);
      hydrateScheduleImages(root);
    },

    'teacher:schedule': async () => {
      const root = document.getElementById('week-schedule');
      if (!root) return;
      const me = window.BLSAuth?.user || {};
      const [{ schedule }, classesRes] = await Promise.all([
        api('/school/schedule'),
        api('/school/my-classes').catch(() => ({ classes: [] })),
      ]);
      const grades = [...new Set((classesRes.classes || classesRes || [])
        .map((c) => c.grade || c.name).filter(Boolean))];
      const toolbar = document.getElementById('sched-teacher-actions');
      if (toolbar && !toolbar.dataset.bound) {
        toolbar.dataset.bound = '1';
        toolbar.innerHTML = `<button class="btn btn-primary btn-sm" type="button" id="sched-add-btn"><i class="ti ti-plus"></i> Add Slot</button>`;
        toolbar.querySelector('#sched-add-btn').addEventListener('click', () => {
          openScheduleSlotEditor({
            grades,
            onSaved: () => LOADERS['teacher:schedule'](),
          });
        });
      }
      root.innerHTML = renderWeekSchedule(schedule, { canManage: true, currentUserId: me.id });
      hydrateScheduleImages(root);
      root.querySelectorAll('[data-sched-edit]').forEach((b) => {
        b.addEventListener('click', () => {
          const slot = (schedule || []).find((s) => String(s.id) === b.getAttribute('data-sched-edit'));
          if (!slot) return;
          openScheduleSlotEditor({
            slot,
            grades: [...new Set([...(grades || []), slot.grade].filter(Boolean))],
            onSaved: () => LOADERS['teacher:schedule'](),
          });
        });
      });
      root.querySelectorAll('[data-sched-del]').forEach((b) => {
        b.addEventListener('click', () => {
          BLS.confirmAction('Delete this schedule slot?', async () => {
            try {
              await API.school.schedule.remove(b.getAttribute('data-sched-del'));
              BLS.toast('Slot deleted');
              LOADERS['teacher:schedule']();
            } catch (e) {
              BLS.toast(e.message || 'Delete failed', 'error');
            }
          });
        });
      });
    },

    'admin:schedule': async () => {
      const { schedule } = await api('/school/schedule');
      const tbody = document.querySelector('#schedule-table tbody') || document.querySelector('.data-table tbody');
      const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      if (!tbody) return;
      tbody.innerHTML = schedule.length ? schedule.map((s) =>
        `<tr>
          <td><strong data-exam-authored data-no-translate>${esc(s.title)}</strong>
            ${s.grade ? `<div style="font-size:11px;color:#888;">${esc(s.grade)}</div>` : ''}
            ${s.teacherName ? `<div class="teacher-label" style="font-size:11px;color:#666;">${tLabelEsc(s)}</div>` : ''}
            ${s.imageUrl ? `<div class="week-slot-img" style="margin-top:8px;max-width:140px;"><img data-sched-img="${esc(s.imageUrl)}" alt=""/></div>` : ''}
          </td>
          <td>${esc(days[s.dayOfWeek] || s.dayOfWeek)}</td>
          <td>${esc(s.startTime)}–${esc(s.endTime)}</td>
          <td class="hide-mobile">${esc(s.room || '—')}</td>
          <td style="white-space:nowrap;">
            <button class="action-btn" data-edit="${esc(s.id)}" title="Edit"><i class="ti ti-edit"></i></button>
            <button class="action-btn" data-del="${esc(s.id)}" title="Delete"><i class="ti ti-trash"></i></button>
          </td>
        </tr>`
      ).join('') : `<tr><td colspan="5">${empty('No schedule slots yet.')}</td></tr>`;
      hydrateScheduleImages(tbody);
      tbody.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () =>
        BLS.confirmAction('Delete this schedule slot?', async () => {
          try {
            await api(`/school/schedule/${b.getAttribute('data-del')}`, { method: 'DELETE' });
            BLS.toast('Slot deleted');
            LOADERS['admin:schedule']();
          } catch (e) {
            BLS.toast(e.message || 'Delete failed', 'error');
          }
        })
      ));
      tbody.querySelectorAll('[data-edit]').forEach((b) => {
        b.addEventListener('click', () => {
          const slot = (schedule || []).find((s) => String(s.id) === b.getAttribute('data-edit'));
          if (!slot) return;
          const grades = [...new Set((schedule || []).map((x) => x.grade).filter(Boolean))];
          if (slot.grade && !grades.includes(slot.grade)) grades.push(slot.grade);
          openScheduleSlotEditor({
            slot,
            grades,
            onSaved: () => LOADERS['admin:schedule'](),
          });
        });
      });
      const saveBtn = document.getElementById('slot-save');
      const imgInput = document.getElementById('slot-image');
      const imgPreview = document.getElementById('slot-image-preview');
      const imgClear = document.getElementById('slot-image-clear');
      if (imgInput && !imgInput.dataset.live) {
        imgInput.dataset.live = '1';
        let pendingAdminFile = null;
        const paint = () => {
          if (!imgPreview) return;
          if (pendingAdminFile) {
            imgPreview.hidden = false;
            imgPreview.innerHTML = `<img src="${URL.createObjectURL(pendingAdminFile)}" alt=""/>`;
            if (imgClear) imgClear.hidden = false;
          } else {
            imgPreview.hidden = true;
            imgPreview.innerHTML = '';
            if (imgClear) imgClear.hidden = true;
          }
        };
        imgInput.addEventListener('change', () => {
          const f = imgInput.files?.[0] || null;
          if (!f) { pendingAdminFile = null; paint(); return; }
          const err = validateScheduleImageFile(f);
          if (err) {
            BLS.toast(err, 'error');
            imgInput.value = '';
            pendingAdminFile = null;
            paint();
            return;
          }
          pendingAdminFile = f;
          paint();
        });
        if (imgClear) {
          imgClear.addEventListener('click', () => {
            pendingAdminFile = null;
            imgInput.value = '';
            paint();
          });
        }
        window.__schedAdminPendingFile = () => pendingAdminFile;
        window.__schedAdminClearPending = () => { pendingAdminFile = null; paint(); };
      }
      if (saveBtn && !saveBtn.dataset.live) {
        saveBtn.dataset.live = '1';
        saveBtn.addEventListener('click', async () => {
          const title = document.getElementById('slot-title')?.value?.trim();
          const dayOfWeek = parseInt(document.getElementById('slot-day')?.value || '0', 10);
          const startTime = document.getElementById('slot-start')?.value;
          const endTime = document.getElementById('slot-end')?.value;
          const room = document.getElementById('slot-room')?.value?.trim();
          const grade = document.getElementById('slot-grade')?.value?.trim();
          if (!title || !startTime || !endTime) {
            BLS.toast('Title, start, and end time are required', 'error');
            return;
          }
          saveBtn.disabled = true;
          try {
            const body = {
              title, dayOfWeek, startTime, endTime,
              room: room || undefined, grade: grade || undefined,
            };
            const pending = window.__schedAdminPendingFile?.();
            if (pending) {
              const up = await API.school.schedule.uploadImage(pending);
              body.imageUrl = up.url || up.file?.url;
            }
            await api('/school/schedule', {
              method: 'POST',
              body: JSON.stringify(body),
            });
            BLS.closeModal('add-slot');
            BLS.toast('Schedule slot saved');
            const titleEl = document.getElementById('slot-title');
            if (titleEl) titleEl.value = '';
            if (imgInput) imgInput.value = '';
            window.__schedAdminClearPending?.();
            LOADERS['admin:schedule']();
          } catch (e) {
            BLS.toast(e.message || 'Could not save slot', 'error');
          } finally {
            saveBtn.disabled = false;
          }
        });
      }
    },

    'admin:weekly-plan': async () => {
      const PAGE_SIZE = 20;
      const withTimeout = (promise, ms, label) => Promise.race([
        promise,
        new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} timed out`)), ms)),
      ]);
      const state = window.__wpAdminState || (window.__wpAdminState = {
        stage: '', grade: '', className: '', teacherId: '', weekStart: '', q: '', page: 1,
      });

      const STAGES = (window.BLSClassLevels?.STAGES || []).map((s) => ({
        id: s.id,
        label: s.label,
        grades: (window.BLSClassLevels.levelsForStage
          ? BLSClassLevels.levelsForStage(s.id)
          : (BLSClassLevels.CLASS_LEVELS || []).filter((l) => (s.levelIds || []).includes(l.id))
        ).map((l) => l.label),
      }));
      if (!STAGES.length) {
        [
          { id: 'kg', label: 'Kindergarten', grades: ['Pre-KG', 'KG 1', 'KG 2'] },
          { id: 'primary', label: 'Primary', grades: ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6'] },
          { id: 'prep', label: 'Prep', grades: ['Prep 1', 'Prep 2', 'Prep 3'] },
          { id: 'secondary', label: 'Secondary', grades: ['Secondary 1'] },
        ].forEach((s) => STAGES.push(s));
      }
      const SECTIONS = {};
      (window.BLSClassLevels?.CLASS_LEVELS || []).forEach((l) => {
        SECTIONS[l.label] = (l.sections || []).map((sec) => `${l.label} — ${sec.label}`);
      });
      if (!Object.keys(SECTIONS).length) {
        STAGES.forEach((s) => s.grades.forEach((g) => { SECTIONS[g] = []; }));
      }

      // Render the core cascading filters immediately; auxiliary user/course
      // requests may take several seconds and must not leave this panel blank.
      const filtersEl = document.getElementById('wp-admin-filters');
      const renderCoreFilters = () => {
        if (!filtersEl) return;
        const grades = state.stage ? (STAGES.find((s) => s.id === state.stage)?.grades || []) : STAGES.flatMap((s) => s.grades);
        const classes = state.grade ? (SECTIONS[state.grade] || []) : [];
        filtersEl.innerHTML = `
          <label style="font-size:12px;min-width:140px;">Stage — المرحلة
            <select class="form-control" id="wp-f-stage" aria-label="Filter by stage"><option value="">All stages</option>${STAGES.map((s) => `<option value="${esc(s.id)}" ${state.stage === s.id ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select>
          </label>
          <label style="font-size:12px;min-width:140px;">Grade — الصف
            <select class="form-control" id="wp-f-grade" aria-label="Filter by grade"><option value="">All grades</option>${grades.map((g) => `<option value="${esc(g)}" ${state.grade === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
          </label>
          <label style="font-size:12px;min-width:140px;">Class — الفصل
            <select class="form-control" id="wp-f-class" aria-label="Filter by class" ${classes.length ? '' : 'disabled'}><option value="">All classes</option>${classes.map((c) => `<option value="${esc(c)}" ${state.className === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
          </label>`;
        document.getElementById('wp-f-stage')?.addEventListener('change', () => {
          state.stage = document.getElementById('wp-f-stage').value;
          state.grade = ''; state.className = ''; state.page = 1;
          renderCoreFilters(); loadPlans();
        });
        document.getElementById('wp-f-grade')?.addEventListener('change', () => {
          state.grade = document.getElementById('wp-f-grade').value;
          state.className = ''; state.page = 1;
          renderCoreFilters(); loadPlans();
        });
        document.getElementById('wp-f-class')?.addEventListener('change', () => {
          state.className = document.getElementById('wp-f-class').value;
          state.page = 1; loadPlans();
        });
      };
      renderCoreFilters();

      // Keep the plans table available even if an auxiliary admin list fails.
      // Promise.all previously rejected on leaders/courses and left both tables on Loading…
      const plansJob = loadPlans();
      const [leadersRes, coursesRes, teachersRes] = await Promise.allSettled([
        withTimeout(API.school.classLeaders.list(), 12000, 'Class leaders'),
        withTimeout(API.school.courses.list(), 12000, 'Courses'),
        withTimeout(api('/users?role=teacher&limit=2000'), 12000, 'Teachers'),
      ]);
      const leaders = leadersRes.status === 'fulfilled' && Array.isArray(leadersRes.value?.leaders)
        ? leadersRes.value.leaders : [];
      const courses = coursesRes.status === 'fulfilled' && Array.isArray(coursesRes.value?.courses)
        ? coursesRes.value.courses : [];
      const teachers = teachersRes.status === 'fulfilled' && Array.isArray(teachersRes.value?.users)
        ? teachersRes.value.users : [];

      const leadersBody = document.querySelector('#leaders-table tbody');
      if (leadersBody) {
      leadersBody.innerHTML = leadersRes.status === 'rejected'
        ? `<tr><td colspan="4" style="padding:20px;color:#c44;">Could not load class leaders: ${esc(leadersRes.reason?.message || 'Request failed')}</td></tr>`
        : leaders.length ? leaders.map((l) =>
          `<tr>
            <td><strong>${esc(l.courseName || '—')}</strong>${l.courseSubject ? `<div style="font-size:11px;color:#888;">${esc(l.courseSubject)}</div>` : ''}</td>
            <td>${esc(l.courseGrade || '—')}</td>
            <td>${tLabelEsc({ teacherName: l.teacherName, subject: l.courseSubject, subjects: l.subjects })}</td>
            <td><button class="action-btn" data-del-leader="${l.id}" title="Remove"><i class="ti ti-trash"></i></button></td>
          </tr>`
        ).join('') : `<tr><td colspan="4">${empty('No class leaders yet.')}</td></tr>`;
        leadersBody.querySelectorAll('[data-del-leader]').forEach((b) => b.addEventListener('click', () =>
          BLS.confirmAction('Remove this class leader?', async () => {
            try {
              await API.school.classLeaders.remove(b.getAttribute('data-del-leader'));
              BLS.toast('Leader removed');
              LOADERS['admin:weekly-plan']();
            } catch (e) {
              BLS.toast(e.message || 'Remove failed', 'error');
            }
          })
        ));
      }

      const gradeOpts = state.stage
        ? (STAGES.find((s) => s.id === state.stage)?.grades || [])
        : STAGES.flatMap((s) => s.grades);
      const classOpts = state.grade ? (SECTIONS[state.grade] || []) : [];
      if (filtersEl) {
        filtersEl.innerHTML = `
          <label style="font-size:12px;">Stage
            <select class="form-control" id="wp-f-stage" style="min-width:120px;">
              <option value="">All stages</option>
              ${STAGES.map((s) => `<option value="${esc(s.id)}" ${state.stage === s.id ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
            </select>
          </label>
          <label style="font-size:12px;">Grade
            <select class="form-control" id="wp-f-grade" style="min-width:120px;">
              <option value="">All grades</option>
              ${gradeOpts.map((g) => `<option value="${esc(g)}" ${state.grade === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}
            </select>
          </label>
          <label style="font-size:12px;">Class
            <select class="form-control" id="wp-f-class" style="min-width:120px;" ${classOpts.length ? '' : 'disabled'}>
              <option value="">All classes</option>
              ${classOpts.map((c) => `<option value="${esc(c)}" ${state.className === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
            </select>
          </label>
          <label style="font-size:12px;">Teacher
            <select class="form-control" id="wp-f-teacher" style="min-width:140px;">
              <option value="">All teachers</option>
              ${teachers.map((t) => `<option value="${esc(t.id)}" ${state.teacherId === t.id ? 'selected' : ''}>${esc(t.fullName || t.email || t.id)}</option>`).join('')}
            </select>
          </label>
          <label style="font-size:12px;">Week
            <input type="date" class="form-control" id="wp-f-week" value="${esc(state.weekStart || '')}" style="min-width:140px;">
          </label>
          <label style="font-size:12px;flex:1;min-width:160px;">Search
            <input type="search" class="form-control" id="wp-f-q" value="${esc(state.q || '')}" placeholder="Teacher, grade, class, title, week…">
          </label>
          <button type="button" class="btn btn-gold" id="wp-f-apply"><i class="ti ti-filter"></i> Apply</button>
          <button type="button" class="btn btn-outline" id="wp-f-clear">Clear</button>
        `;
        const syncFromDom = () => {
          state.stage = document.getElementById('wp-f-stage')?.value || '';
          state.grade = document.getElementById('wp-f-grade')?.value || '';
          state.className = document.getElementById('wp-f-class')?.value || '';
          state.teacherId = document.getElementById('wp-f-teacher')?.value || '';
          state.weekStart = document.getElementById('wp-f-week')?.value || '';
          state.q = document.getElementById('wp-f-q')?.value || '';
        };
        document.getElementById('wp-f-stage')?.addEventListener('change', () => {
          state.stage = document.getElementById('wp-f-stage').value;
          state.grade = '';
          state.className = '';
          state.page = 1;
          LOADERS['admin:weekly-plan']();
        });
        document.getElementById('wp-f-grade')?.addEventListener('change', () => {
          state.grade = document.getElementById('wp-f-grade').value;
          state.className = '';
          state.page = 1;
          LOADERS['admin:weekly-plan']();
        });
        document.getElementById('wp-f-class')?.addEventListener('change', () => {
          state.className = document.getElementById('wp-f-class').value;
          state.page = 1;
          loadPlans();
        });
        document.getElementById('wp-f-teacher')?.addEventListener('change', () => {
          state.teacherId = document.getElementById('wp-f-teacher').value;
          state.page = 1;
          loadPlans();
        });
        document.getElementById('wp-f-week')?.addEventListener('change', () => {
          state.weekStart = document.getElementById('wp-f-week').value;
          state.page = 1;
          loadPlans();
        });
        document.getElementById('wp-f-apply')?.addEventListener('click', () => {
          syncFromDom();
          state.page = 1;
          loadPlans();
        });
        document.getElementById('wp-f-q')?.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            syncFromDom();
            state.page = 1;
            loadPlans();
          }
        });
        document.getElementById('wp-f-clear')?.addEventListener('click', () => {
          Object.assign(state, { stage: '', grade: '', className: '', teacherId: '', weekStart: '', q: '', page: 1 });
          LOADERS['admin:weekly-plan']();
        });
      }

      async function loadPlans() {
        const plansBody = document.querySelector('#plans-table tbody');
        const metaEl = document.getElementById('wp-admin-meta');
        const pagerEl = document.getElementById('wp-admin-pager');
        if (plansBody) {
          plansBody.innerHTML = `<tr><td colspan="6" style="padding:20px;color:#888;">Loading…</td></tr>`;
        }
        const params = { page: state.page, limit: PAGE_SIZE };
        if (state.className) params.grade = state.className;
        else if (state.grade) params.gradePrefix = state.grade;
        else if (state.stage) params.stage = state.stage;
        if (state.teacherId) params.teacherId = state.teacherId;
        if (state.weekStart) params.weekStart = state.weekStart;
        if (state.q && state.q.trim()) params.q = state.q.trim();

        let plans = [];
        let total = 0;
        let page = state.page;
        let pageSize = PAGE_SIZE;
        try {
      const data = await withTimeout(API.school.weeklyPlans.list(params), 20000, 'Weekly plans');
          plans = data.plans || [];
          total = Number(data.total != null ? data.total : plans.length);
          page = Number(data.page || state.page);
          pageSize = Number(data.pageSize || PAGE_SIZE);
        } catch (err) {
          if (plansBody) {
            plansBody.innerHTML = `<tr><td colspan="6" style="padding:20px;color:#c44;">${esc(err.message || 'Failed to load')}</td></tr>`;
          }
          return;
        }

        const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
        const to = Math.min(page * pageSize, total);
        if (metaEl) {
          metaEl.textContent = total
            ? `Showing ${from}–${to} of ${total} Weekly Plans`
            : 'No weekly plans match the current filters.';
        }

        if (plansBody) {
          plansBody.innerHTML = plans.length ? plans.map((p) =>
            `<tr>
              <td>${esc(fmtDate(p.weekStart))}</td>
              <td>${esc(p.courseName || '—')}${p.courseGrade ? `<div style="font-size:11px;color:#888;">${esc(p.courseGrade)}</div>` : ''}</td>
              <td><strong>${esc(p.title || '—')}</strong>${p.notes ? `<div style="font-size:11px;color:#888;">${esc(p.notes)}</div>` : ''}</td>
              <td class="hide-mobile">${tLabelEsc({ teacherName: p.uploaderName, subject: p.courseSubject, subjects: p.subjects })}</td>
              <td>${p.attachmentUrl
                ? `<button type="button" class="btn btn-outline btn-sm" data-file="${esc(p.attachmentUrl)}"><i class="ti ti-download"></i> ${esc(p.attachmentName || 'File')}</button>`
                : '—'}</td>
              <td><button class="action-btn" data-del-plan="${p.id}" title="Delete"><i class="ti ti-trash"></i></button></td>
            </tr>`
          ).join('') : `<tr><td colspan="6">${empty('No weekly plans match the current filters.')}</td></tr>`;
          plansBody.querySelectorAll('[data-file]').forEach((b) => b.addEventListener('click', async () => {
            try { await BLSAuth.openFile(b.getAttribute('data-file')); }
            catch (e) { BLS.toast(e.message || 'Could not open file', 'error'); }
          }));
          plansBody.querySelectorAll('[data-del-plan]').forEach((b) => b.addEventListener('click', () =>
            BLS.confirmAction('Delete this weekly plan?', async () => {
              try {
                await API.school.weeklyPlans.remove(b.getAttribute('data-del-plan'));
                BLS.toast('Plan deleted');
                LOADERS['admin:weekly-plan']();
              } catch (e) {
                BLS.toast(e.message || 'Delete failed', 'error');
              }
            })
          ));
        }

        const pageCount = Math.max(1, Math.ceil(total / pageSize) || 1);
        if (pagerEl) {
          if (total <= pageSize) {
            pagerEl.innerHTML = '';
          } else {
            const buttons = [];
            for (let i = 1; i <= pageCount; i += 1) {
              buttons.push(
                `<button type="button" class="btn ${i === page ? 'btn-gold' : 'btn-outline'} btn-sm" data-wp-page="${i}">${i}</button>`
              );
            }
            pagerEl.innerHTML = `<div style="display:flex;flex-wrap:wrap;gap:6px;">${buttons.join('')}</div>`;
            pagerEl.querySelectorAll('[data-wp-page]').forEach((b) => b.addEventListener('click', () => {
              state.page = Number(b.getAttribute('data-wp-page')) || 1;
              loadPlans();
            }));
          }
        }
      }

      const courseSel = document.getElementById('leader-course');
      if (courseSel) {
        courseSel.innerHTML = '<option value="">Select course…</option>' +
          (courses || []).map((c) =>
            `<option value="${esc(c.id)}">${esc(c.name)}${c.grade ? ` (${esc(c.grade)})` : ''}</option>`
          ).join('');
      }
      const teacherSel = document.getElementById('leader-teacher');
      if (teacherSel) {
        teacherSel.innerHTML = '<option value="">Select teacher…</option>' +
          teachers.map((t) => `<option value="${esc(t.id)}">${esc(t.fullName || t.email || t.id)}</option>`).join('');
      }

      const saveBtn = document.getElementById('leader-save');
      if (saveBtn && !saveBtn.dataset.live) {
        saveBtn.dataset.live = '1';
        saveBtn.addEventListener('click', async () => {
          const courseId = document.getElementById('leader-course')?.value;
          const teacherId = document.getElementById('leader-teacher')?.value;
          if (!courseId || !teacherId) {
            BLS.toast('Course and teacher are required', 'error');
            return;
          }
          saveBtn.disabled = true;
          try {
            await API.school.classLeaders.assign({ courseId, teacherId });
            BLS.closeModal('assign-leader');
            BLS.toast('Class leader assigned');
            LOADERS['admin:weekly-plan']();
          } catch (e) {
            BLS.toast(e.message || 'Could not assign', 'error');
          } finally {
            saveBtn.disabled = false;
          }
        });
      }

      await plansJob;
    },

    'teacher:weekly-plan': async () => {
      const [{ leaders }, { plans }] = await Promise.all([
        API.school.classLeaders.list(),
        API.school.weeklyPlans.list(),
      ]);
      const emptyEl = document.getElementById('wp-leader-empty');
      const panel = document.getElementById('wp-leader-panel');
      if (!leaders.length) {
        if (emptyEl) emptyEl.style.display = '';
        if (panel) panel.style.display = 'none';
        return;
      }
      if (emptyEl) emptyEl.style.display = 'none';
      if (panel) panel.style.display = '';

      const classesEl = document.getElementById('wp-leader-classes');
      if (classesEl) {
        classesEl.innerHTML = leaders.map((l) =>
          `<span class="tag" style="margin:0 6px 6px 0;display:inline-block;">${esc(l.courseName || 'Course')}${l.courseGrade ? ` · ${esc(l.courseGrade)}` : ''}</span>`
        ).join('');
      }

      const courseSel = document.getElementById('plan-course');
      if (courseSel) {
        courseSel.innerHTML = '<option value="">Select…</option>' +
          leaders.map((l) =>
            `<option value="${esc(l.courseId)}">${esc(l.courseName || 'Course')}${l.courseGrade ? ` (${esc(l.courseGrade)})` : ''}</option>`
          ).join('');
      }

      const plansBody = document.querySelector('#plans-table tbody');
      if (plansBody) {
        plansBody.innerHTML = plans.length ? plans.map((p) =>
          `<tr>
            <td>${esc(fmtDate(p.weekStart))}</td>
            <td>${esc(p.courseName || '—')}</td>
            <td><strong>${esc(p.title || '—')}</strong>${p.notes ? `<div style="font-size:11px;color:#888;">${esc(p.notes)}</div>` : ''}</td>
            <td>${p.attachmentUrl
              ? `<button type="button" class="btn btn-outline btn-sm" data-file="${esc(p.attachmentUrl)}"><i class="ti ti-download"></i> ${esc(p.attachmentName || 'File')}</button>`
              : '—'}</td>
          </tr>`
        ).join('') : `<tr><td colspan="4">${empty('No plans uploaded yet.')}</td></tr>`;
        plansBody.querySelectorAll('[data-file]').forEach((b) => b.addEventListener('click', async () => {
          try { await BLSAuth.openFile(b.getAttribute('data-file')); }
          catch (e) { BLS.toast(e.message || 'Could not open file', 'error'); }
        }));
      }

      const saveBtn = document.getElementById('plan-save');
      const weekInput = document.getElementById('plan-week');
      const weekHint = document.getElementById('plan-week-weekday');
      const syncWeekdayHint = () => {
        if (!weekHint) return;
        const v = weekInput?.value;
        if (!v) { weekHint.textContent = ''; return; }
        weekHint.textContent = fmtDate(v);
      };
      if (weekInput && !weekInput.dataset.weekdayLive) {
        weekInput.dataset.weekdayLive = '1';
        weekInput.addEventListener('change', syncWeekdayHint);
        weekInput.addEventListener('input', syncWeekdayHint);
        syncWeekdayHint();
      }
      if (saveBtn && !saveBtn.dataset.live) {
        saveBtn.dataset.live = '1';
        saveBtn.addEventListener('click', async () => {
          const courseId = document.getElementById('plan-course')?.value;
          const weekStart = document.getElementById('plan-week')?.value;
          const title = document.getElementById('plan-title')?.value?.trim();
          const notes = document.getElementById('plan-notes')?.value?.trim();
          const file = document.getElementById('plan-file')?.files?.[0] || null;
          if (!courseId || !weekStart) {
            BLS.toast('Course and week start are required', 'error');
            return;
          }
          saveBtn.disabled = true;
          try {
            await API.school.weeklyPlans.upsert(file, {
              courseId,
              weekStart,
              title: title || undefined,
              notes: notes || undefined,
            });
            BLS.closeModal('upload-plan');
            BLS.toast('Weekly Plan published successfully.');
            const fileEl = document.getElementById('plan-file');
            if (fileEl) fileEl.value = '';
            LOADERS['teacher:weekly-plan']();
          } catch (e) {
            BLS.toast(e.message || 'Could not save plan', 'error');
          } finally {
            saveBtn.disabled = false;
          }
        });
      }
    },

    'student:weekly-plan': async () => {
      const { plans } = await API.school.weeklyPlans.list();
      renderWeeklyPlanCards(plans, {
        emptyMsg: 'No weekly plans for your classes yet.',
        emptyMsgAr: 'لا توجد خطط أسبوعية لفصولك بعد.',
      });
    },

    'parent:weekly-plan': async () => {
      const { child } = await parentChildCtx();
      const list = document.getElementById('plans-list');
      if (!list) return;
      if (!child?.id) {
        list.innerHTML = empty('Select a child to view weekly plans.');
        return;
      }
      if (!parentStill(child)) return;
      const { plans } = await API.school.weeklyPlans.list({ studentId: child.id });
      if (!parentStill(child)) return;
      renderWeeklyPlanCards(plans, {
        emptyMsg: 'No weekly plans for this child yet.',
        emptyMsgAr: 'لا توجد خطط أسبوعية لهذا الطالب بعد.',
      });
    },

    'admin:activity-log': async () => {
      const box = document.getElementById('act-list') || document.querySelector('.sec-card');
      if (!box) return;
      try {
        const { activity } = await api('/school/activity');
        box.innerHTML = activity.length ? activity.map((a) =>
          `<div class="activity-item act-row" style="display:flex;gap:10px;align-items:center;">${av(a.actorName || 'System', a.actorAvatar, 32)}<div class="act-info"><h5>${esc(a.action)}</h5><p>${esc(a.actorName || 'System')} • ${esc(a.entityType || '')}</p></div><div class="act-time">${fmtDate(a.createdAt)}</div></div>`
        ).join('') : empty('No activity yet.');
        afterAvatars(box);
        if (window.BLSDashboard) BLSDashboard.initSearch('act-search', '.act-row');
      } catch (e) {
        box.innerHTML = empty(e.message || 'Could not load activity.');
      }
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

    'admin:exams': async () => {
      const tbody = document.querySelector('#admin-exams-table tbody');
      if (!tbody) return;

      const fmtWhen = (iso) => {
        if (!iso) return '—';
        try {
          return new Date(iso).toLocaleString('en-GB', {
            timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', year: 'numeric',
            hour: 'numeric', minute: '2-digit', hour12: true,
          });
        } catch { return '—'; }
      };
      const pubState = (e) => {
        if (e.published && e.status !== 'scheduled') return 'published';
        if (!e.published && e.status === 'scheduled') return 'scheduled';
        return 'draft';
      };
      const statusBadge = (e) => {
        const st = pubState(e);
        if (st === 'published') return '<span class="tag tag-done">Published</span>';
        if (st === 'scheduled') return '<span class="tag tag-warn">Scheduled</span>';
        return '<span class="tag tag-muted">Draft</span>';
      };
      const gradeLabel = (grade) => {
        const lv = (window.BLSClassLevels?.CLASS_LEVELS || []).find((l) => l.id === grade || l.label === grade);
        return lv?.label || grade || '—';
      };
      const stageLabel = (grade) => {
        const id = String(grade || '');
        const stage = (window.BLSClassLevels?.STAGES || []).find((s) => (s.levelIds || []).includes(id));
        return stage?.label || '';
      };
      const targetText = (e) => {
        const n = Array.isArray(e.targetStudentIds) ? e.targetStudentIds.filter(Boolean).length : 0;
        const g = gradeLabel(e.grade);
        const stage = stageLabel(e.grade);
        if (n) return `${stage ? `${stage} · ` : ''}${g} · ${n} student${n === 1 ? '' : 's'}`;
        return [stage, g].filter(Boolean).join(' · ') || '—';
      };
      const scheduleCol = (e) => {
        const st = pubState(e);
        if (st === 'published') return `Published ${fmtWhen(e.publishedAt)}`;
        if (st === 'scheduled') return `Scheduled ${fmtWhen(e.scheduledPublishAt)}`;
        return '—';
      };
      const subjectText = (e) => {
        if (e.subject) return e.subject;
        if (Array.isArray(e.subjects) && e.subjects.length) return e.subjects.join(', ');
        return '—';
      };

      let exams = [];
      try {
        const data = await api('/school/exams');
        exams = data.exams || [];
      } catch (err) {
        tbody.innerHTML = `<tr><td colspan="7" style="padding:20px;color:#c44;">${esc(err.message || 'Failed to load exams')}</td></tr>`;
        return;
      }

      const statusSel = document.getElementById('admin-exam-status');
      const qInput = document.getElementById('admin-exam-q');
      const refreshBtn = document.getElementById('admin-exam-refresh');

      const render = () => {
        const stFilter = (statusSel?.value || '').trim();
        const q = (qInput?.value || '').trim().toLowerCase();
        const list = exams.filter((e) => {
          if (stFilter && pubState(e) !== stFilter) return false;
          if (!q) return true;
          const hay = [e.title, e.subject, e.grade, e.teacherName, ...(e.subjects || [])]
            .filter(Boolean).join(' ').toLowerCase();
          return hay.includes(q);
        });
        if (!list.length) {
          tbody.innerHTML = `<tr><td colspan="7" style="padding:20px;color:#888;">No exams match.</td></tr>`;
          return;
        }
        tbody.innerHTML = list.map((e) => {
          const st = pubState(e);
          const actions = [
            `<button class="btn btn-outline btn-sm" type="button" data-view="${esc(e.id)}">View</button>`,
            `<button class="btn btn-primary btn-sm" type="button" data-results="${esc(e.id)}"><i class="ti ti-list-numbers"></i> Results</button>`,
          ];
          if (st !== 'published') {
            actions.push(`<button class="btn btn-gold btn-sm" type="button" data-pub-now="${esc(e.id)}">Publish Now</button>`);
            actions.push(`<button class="btn btn-outline btn-sm" type="button" data-schedule="${esc(e.id)}">Schedule</button>`);
          }
          if (st === 'scheduled') {
            actions.push(`<button class="btn btn-outline btn-sm" type="button" data-cancel-sched="${esc(e.id)}">Cancel Schedule</button>`);
          }
          actions.push(`<button class="action-btn" type="button" data-del="${esc(e.id)}" aria-label="Delete exam"><i class="ti ti-trash"></i></button>`);
          return `<tr>
            <td data-label="Exam"><strong>${esc(e.title || '')}</strong>
              <div style="font-size:11px;color:#888;">${esc(e.questionCount || 0)} questions</div></td>
            <td data-label="Subject">${esc(subjectText(e))}</td>
            <td data-label="Class / Target">${esc(targetText(e))}</td>
            <td data-label="Teacher">${tLabelEsc(e)}</td>
            <td data-label="Status">${statusBadge(e)}</td>
            <td data-label="Schedule / Published">${esc(scheduleCol(e))}</td>
            <td class="admin-exam-actions" data-label="Actions"><div class="exam-li-actions" style="display:flex;flex-wrap:wrap;gap:6px;">${actions.join('')}</div></td>
          </tr>`;
        }).join('');

        tbody.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', async () => {
          const id = b.getAttribute('data-view');
          try {
            const data = await api(`/school/exams/${id}`);
            const exam = data.exam || {};
            const qs = data.questions || [];
            const st = pubState(exam);
            const body = `<h4 style="margin:0 0 6px;">${esc(exam.title || '')}</h4>
              <p style="color:#888;font-size:12px;margin:0 0 12px;">${esc([subjectText(exam), targetText(exam), tLabel(exam)].filter(Boolean).join(' · '))}</p>
              <p style="margin:0 0 12px;">${statusBadge(exam)}
                ${st === 'scheduled' ? ` · ${esc(fmtWhen(exam.scheduledPublishAt))}` : ''}
                ${st === 'published' ? ` · ${esc(fmtWhen(exam.publishedAt))}` : ''}
                ${exam.durationMin ? ` · ${esc(exam.durationMin)} min` : ''}</p>
              <button class="btn btn-primary btn-sm" type="button" data-open-results="${esc(exam.id)}" style="margin-bottom:12px;"><i class="ti ti-list-numbers"></i> Results / Attempts</button>
              <div style="font-size:13px;">${qs.length ? qs.map((q, i) =>
                `<div style="padding:8px 0;border-bottom:1px solid #eef0f6;"><strong>${i + 1}.</strong> ${esc(q.prompt || '')}
                  <span style="font-size:11px;color:#888;">(${esc(q.questionType || 'mcq')} · ${esc(q.points ?? 1)} pts)</span></div>`
              ).join('') : '<p style="color:#888;">No questions yet.</p>'}</div>`;
            let modal = document.getElementById('admin-exam-view');
            if (!modal) {
              modal = document.createElement('div');
              modal.className = 'modal-overlay';
              modal.id = 'admin-exam-view';
              document.body.appendChild(modal);
            }
            modal.innerHTML = `<div class="modal" style="max-width:640px;">
              <div class="modal-header"><h3>Exam details</h3>
                <button class="modal-close" type="button" data-close><i class="ti ti-x"></i></button></div>
              <div class="modal-body" style="max-height:70vh;overflow:auto;">${body}</div>
              <div class="modal-footer"><button class="btn btn-outline" type="button" data-close>Close</button></div>
            </div>`;
            modal.style.display = 'flex';
            const close = () => { modal.style.display = 'none'; };
            modal.querySelectorAll('[data-close]').forEach((x) => x.addEventListener('click', close));
            modal.querySelector('[data-open-results]')?.addEventListener('click', () => {
              close();
              if (!window.BLSExamUI?.openExamResults) { BLS.toast('Exam module not loaded', 'error'); return; }
              BLSExamUI.openExamResults(exam.id, () => LOADERS['admin:exams']());
            });
          } catch (err) {
            BLS.toast(err.message || 'Failed to load exam', 'error');
          }
        }));
        tbody.querySelectorAll('[data-results]').forEach((b) => b.addEventListener('click', () => {
          if (!window.BLSExamUI?.openExamResults) { BLS.toast('Exam module not loaded', 'error'); return; }
          BLSExamUI.openExamResults(b.getAttribute('data-results'), () => LOADERS['admin:exams']());
        }));
        tbody.querySelectorAll('[data-pub-now]').forEach((b) => b.addEventListener('click', () => {
          BLS.confirmAction('Publish this exam now to students?', () =>
            api(`/school/exams/${b.getAttribute('data-pub-now')}/publish`, { method: 'POST' })
              .then(() => { BLS.toast('Published'); LOADERS['admin:exams'](); })
              .catch((e) => BLS.toast(e.message || 'Publish failed', 'error'))
          );
        }));
        tbody.querySelectorAll('[data-schedule]').forEach((b) => b.addEventListener('click', () => {
          const id = b.getAttribute('data-schedule');
          const exam = exams.find((x) => x.id === id);
          window.__adminScheduleExamId = id;
          const titleEl = document.getElementById('admin-exam-schedule-title');
          if (titleEl) titleEl.textContent = exam?.title || id;
          const dateEl = document.getElementById('admin-eq-pub-date');
          const timeEl = document.getElementById('admin-eq-pub-time');
          if (exam?.scheduledPublishAt) {
            try {
              const d = new Date(exam.scheduledPublishAt);
              const parts = new Intl.DateTimeFormat('en-CA', {
                timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit',
                hour: '2-digit', minute: '2-digit', hour12: false,
              }).formatToParts(d);
              const get = (t) => parts.find((p) => p.type === t)?.value || '';
              if (dateEl) dateEl.value = `${get('year')}-${get('month')}-${get('day')}`;
              if (timeEl) timeEl.value = `${get('hour')}:${get('minute')}`;
            } catch { /* ignore */ }
          } else {
            if (dateEl) dateEl.value = '';
            if (timeEl) timeEl.value = '';
          }
          BLS.openModal('admin-exam-schedule');
        }));
        tbody.querySelectorAll('[data-cancel-sched]').forEach((b) => b.addEventListener('click', () => {
          BLS.confirmAction('Cancel schedule and return to Draft?', () =>
            api(`/school/exams/${b.getAttribute('data-cancel-sched')}/cancel-schedule`, { method: 'POST' })
              .then(() => { BLS.toast('Schedule cancelled'); LOADERS['admin:exams'](); })
              .catch((e) => BLS.toast(e.message || 'Cancel failed', 'error'))
          );
        }));
        tbody.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () =>
          BLS.confirmAction('Delete this exam?', () =>
            api(`/school/exams/${b.getAttribute('data-del')}`, { method: 'DELETE' })
              .then(() => { BLS.toast('Deleted'); LOADERS['admin:exams'](); })
              .catch((e) => BLS.toast(e.message || 'Delete failed', 'error'))
          )
        ));
      };

      const saveSched = document.getElementById('admin-exam-schedule-save');
      if (saveSched && !saveSched.dataset.bound) {
        saveSched.dataset.bound = '1';
        saveSched.addEventListener('click', async () => {
          const id = window.__adminScheduleExamId;
          const publishDate = document.getElementById('admin-eq-pub-date')?.value;
          const publishTime = document.getElementById('admin-eq-pub-time')?.value;
          if (!id) return;
          if (!publishDate || !publishTime) {
            BLS.toast('Publish date and time are required', 'error');
            return;
          }
          try {
            saveSched.disabled = true;
            const res = await api(`/school/exams/${id}/schedule`, {
              method: 'POST',
              body: JSON.stringify({ publishDate, publishTime }),
            });
            BLS.toast(`Scheduled for ${res.scheduledLocal || fmtWhen(res.exam?.scheduledPublishAt)}`);
            BLS.closeModal('admin-exam-schedule');
            LOADERS['admin:exams']();
          } catch (e) {
            BLS.toast(e.message || 'Schedule failed', 'error');
          } finally {
            saveSched.disabled = false;
          }
        });
      }

      if (statusSel && !statusSel.dataset.bound) {
        statusSel.dataset.bound = '1';
        statusSel.addEventListener('change', render);
      }
      if (qInput && !qInput.dataset.bound) {
        qInput.dataset.bound = '1';
        qInput.addEventListener('input', () => {
          clearTimeout(qInput._t);
          qInput._t = setTimeout(render, 180);
        });
      }
      if (refreshBtn && !refreshBtn.dataset.bound) {
        refreshBtn.dataset.bound = '1';
        refreshBtn.addEventListener('click', () => {
          if (window.BLSPages?.hydrate) window.BLSPages.hydrate('admin', 'exams', { force: true });
          else LOADERS['admin:exams']();
        });
      }

      render();
    },

    'admin:assignments': async () => {
      const tbody = document.querySelector('#aa-table tbody');
      if (!tbody) return;
      const statusFilter = document.getElementById('aa-status');
      const qInput = document.getElementById('aa-q');
      const gradeInput = document.getElementById('aa-grade');
      const refreshBtn = document.getElementById('aa-refresh');
      const pager = document.getElementById('aa-pager');
      const prevBtn = document.getElementById('aa-prev');
      const nextBtn = document.getElementById('aa-next');
      const pageLabel = document.getElementById('aa-page-label');
      const PAGE_SIZE = 40;
      let page = 1;
      let lastCount = 0;

      const fmtCairo = (iso) => {
        if (!iso) return '—';
        try {
          return new Date(iso).toLocaleString('en-GB', {
            timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', year: 'numeric',
            hour: 'numeric', minute: '2-digit', hour12: true,
          });
        } catch { return String(iso); }
      };

      const statusBadge = (avail) => {
        if (avail === 'scheduled') return '<span class="tag tag-info">Scheduled</span>';
        if (avail === 'past_due') return '<span class="tag">Past due</span>';
        return '<span class="tag tag-done">Available</span>';
      };

      const openFile = (url, name) => {
        if (!url) return;
        const fail = (e) => BLS.toast(e?.message || 'Could not open file', 'error');
        if (window.BLSAuth?.openFile) BLSAuth.openFile(url, name || 'file').catch(fail);
        else window.open(url, '_blank', 'noopener');
      };

      const collectAtts = (a) => {
        if (Array.isArray(a.attachments) && a.attachments.length) {
          return a.attachments.filter((f) => f && f.url);
        }
        if (a.attachmentUrl) return [{ url: a.attachmentUrl, name: a.attachmentName || 'Worksheet' }];
        return [];
      };

      const isImgAtt = (f) => {
        const n = `${f.name || ''} ${f.url || ''}`;
        return /\.(png|jpe?g|webp)(\?|$)/i.test(n);
      };

      const openDetail = async (id) => {
        try {
          const [{ assignment: a }, subsRes] = await Promise.all([
            api(`/school/assignments/${id}`),
            api(`/school/assignments/${id}/submissions`).catch(() => ({ submissions: [] })),
          ]);
          if (!a) throw new Error('Not found');

          let students = [];
          if (a.grade) {
            try {
              const sr = await api(`/school/students?grade=${encodeURIComponent(a.grade)}&limit=2000`);
              students = sr.students || [];
            } catch (_) { students = []; }
          }

          const submissions = subsRes.submissions || [];
          const submitted = submissions.filter((s) => s.status === 'submitted' || s.status === 'graded').length;
          const graded = submissions.filter((s) => s.status === 'graded').length;
          const studentTotal = students.length || null;
          const pending = studentTotal != null ? Math.max(0, studentTotal - submitted) : null;

          const atts = collectAtts(a);
          const imgAtts = atts.filter(isImgAtt);
          const fileAtts = atts;

          const attButtons = fileAtts.length
            ? `<div class="aa-att-row">${fileAtts.map((f, i) => {
              const n = f.name || `Attachment ${i + 1}`;
              const isImg = isImgAtt(f);
              return `<button type="button" class="btn btn-outline btn-sm" data-aa-file="${esc(f.url)}" data-aa-fname="${esc(n)}"><i class="ti ${isImg ? 'ti-photo' : 'ti-file-type-pdf'}"></i> ${esc(n)}</button>`;
            }).join('')}</div>`
            : '<p style="color:#888;font-size:13px;margin:8px 0 0;">No attachments</p>';

          const inlineImgs = imgAtts.length
            ? `<div class="aa-inline-imgs">${imgAtts.map((f) =>
              `<div><p style="font-size:12px;color:#667;margin:0 0 4px;">${esc(f.name || 'Image')}</p>
               <img src="${esc(f.url)}" alt="${esc(f.name || 'Assignment image')}" loading="lazy" data-aa-file="${esc(f.url)}" data-aa-fname="${esc(f.name || 'image')}" style="cursor:pointer;"/></div>`
            ).join('')}</div>`
            : '';

          const subsHtml = submissions.length
            ? submissions.map((s) => {
              const satts = Array.isArray(s.attachments) && s.attachments.length
                ? s.attachments
                : (s.attachmentUrl ? [{ url: s.attachmentUrl, name: s.attachmentName || 'file' }] : []);
              const sFiles = satts.map((f, i) =>
                `<button type="button" class="btn btn-outline btn-sm" data-aa-file="${esc(f.url)}" data-aa-fname="${esc(f.name || `File ${i + 1}`)}"><i class="ti ti-paperclip"></i> ${esc(f.name || `File ${i + 1}`)}</button>`
              ).join(' ');
              return `<div class="aa-sub-card">
                <h5>${esc(s.studentName || 'Student')}${s.studentCode ? ` · ${esc(s.studentCode)}` : ''}</h5>
                <p style="font-size:12px;color:#667;margin:0 0 6px;">
                  Status: <strong>${esc(s.status || '—')}</strong>
                  ${s.submittedAt ? ` · Submitted: ${esc(fmtCairo(s.submittedAt))}` : ''}
                  ${s.score != null ? ` · Score: ${esc(s.score)}` : ''}
                  ${s.gradeLetter ? ` · Grade: ${esc(s.gradeLetter)}` : ''}
                </p>
                ${s.content ? `<p style="white-space:pre-wrap;font-size:13px;margin:6px 0;">${esc(s.content)}</p>` : ''}
                ${s.feedback ? `<p style="font-size:12px;color:#444;margin:6px 0;"><strong>Feedback:</strong> ${esc(s.feedback)}</p>` : ''}
                ${sFiles ? `<div class="aa-att-row">${sFiles}</div>` : ''}
              </div>`;
            }).join('')
            : '<p style="color:#888;font-size:13px;">No submissions yet.</p>';

          const body = document.getElementById('aa-detail-body');
          const titleEl = document.getElementById('aa-detail-title');
          if (titleEl) {
            titleEl.textContent = a.title || 'Assignment';
            titleEl.setAttribute('data-assignment-authored', '');
            titleEl.setAttribute('data-no-translate', '');
          }
          if (body) {
            body.innerHTML = `
              <div class="aa-ro-banner">ADMIN VIEW — READ ONLY</div>
              <div class="aa-student-view">
                <h4 class="aa-full-title" data-assignment-authored data-no-translate>${esc(a.title || '')}</h4>
                <div class="meta" style="font-size:13px;color:#667;">
                  ${esc(a.grade || '—')} · ${esc(a.subject || a.teacherName || '—')}
                  ${a.teacherName ? ` · Teacher: ${esc(a.teacherName)}` : ''}
                </div>
                <div style="margin-top:8px;">${statusBadge(a.availability)}</div>
                <div class="aa-meta-grid">
                  <div><strong>Release</strong><br>${a.releaseAt ? esc(fmtCairo(a.releaseAt)) : 'Immediate'}</div>
                  <div><strong>Due</strong><br>${esc(fmtDate(a.dueDate) || '—')}</div>
                  <div><strong>Created</strong><br>${esc(fmtDateTime(a.createdAt) || '—')}</div>
                  <div><strong>Class / Grade</strong><br>${esc(a.grade || '—')}</div>
                </div>
                <div style="margin-top:14px;">
                  <strong>Instructions / Description</strong>
                  <p class="aa-desc" data-assignment-authored data-no-translate>${esc(a.description || '—')}</p>
                </div>
                <div style="margin-top:14px;">
                  <strong>Attachments${atts.length ? ` (${atts.length})` : ''}</strong>
                  ${attButtons}
                  ${inlineImgs}
                </div>
              </div>
              <div style="margin-top:18px;">
                <strong>Assigned scope &amp; submissions</strong>
                <div class="aa-stats">
                  <div class="aa-stat"><strong>${studentTotal != null ? studentTotal : '—'}</strong><span>Students in class</span></div>
                  <div class="aa-stat"><strong>${submitted}</strong><span>Submitted</span></div>
                  <div class="aa-stat"><strong>${pending != null ? pending : '—'}</strong><span>Pending</span></div>
                  <div class="aa-stat"><strong>${graded}</strong><span>Graded</span></div>
                </div>
                ${subsHtml}
              </div>
            `;
            body.querySelectorAll('[data-aa-file]').forEach((el) => {
              el.addEventListener('click', () => openFile(el.getAttribute('data-aa-file'), el.getAttribute('data-aa-fname')));
            });
            // Authenticated inline image preview (same ACL as student download)
            body.querySelectorAll('.aa-inline-imgs img[data-aa-file]').forEach(async (img) => {
              const url = img.getAttribute('data-aa-file');
              try {
                if (window.BLSAuth?.avatarBlobUrl) {
                  img.src = await BLSAuth.avatarBlobUrl(url);
                }
              } catch (_) { /* keep click-to-open via data-aa-file */ }
            });
          }
          BLS.openModal('aa-detail');
        } catch (e) {
          BLS.toast(e.message || 'Failed to load', 'error');
        }
      };

      const render = (rows) => {
        if (!rows.length) {
          tbody.innerHTML = `<tr><td colspan="10" style="padding:20px;color:#888;">No assignments found.</td></tr>`;
          return;
        }
        tbody.innerHTML = rows.map((a) => `<tr>
            <td data-label="Assignment"><strong data-assignment-authored data-no-translate>${esc(a.title)}</strong></td>
            <td data-label="Teacher">${esc(a.teacherName || '—')}</td>
            <td data-label="Subject" class="hide-mobile">${esc(a.subject || '—')}</td>
            <td data-label="Class">${esc(a.grade || '—')}</td>
            <td data-label="Created" class="hide-mobile">${esc(fmtDate(a.createdAt) || '—')}</td>
            <td data-label="Release">${a.releaseAt ? esc(fmtCairo(a.releaseAt)) : 'Immediate'}</td>
            <td data-label="Due">${esc(fmtDate(a.dueDate) || '—')}</td>
            <td data-label="Submissions">${a.submissionCount != null ? a.submissionCount : '—'}</td>
            <td data-label="Status">${statusBadge(a.availability)}</td>
            <td data-label="Action" class="aa-actions"><button type="button" class="btn btn-gold btn-sm" data-aa-open="${a.id}"><i class="ti ti-eye"></i> Open</button></td>
          </tr>`).join('');
        tbody.querySelectorAll('[data-aa-open]').forEach((b) => {
          b.addEventListener('click', () => openDetail(b.getAttribute('data-aa-open')));
        });
      };

      const updatePager = () => {
        if (!pager) return;
        pager.hidden = false;
        if (pageLabel) pageLabel.textContent = `Page ${page} · ${lastCount} shown`;
        if (prevBtn) prevBtn.disabled = page <= 1;
        if (nextBtn) nextBtn.disabled = lastCount < PAGE_SIZE;
      };

      const load = async () => {
        tbody.innerHTML = `<tr><td colspan="10" style="padding:20px;color:#888;">Loading…</td></tr>`;
        const st = statusFilter?.value || '';
        const q = (qInput?.value || '').trim();
        const grade = (gradeInput?.value || '').trim();
        const params = new URLSearchParams();
        params.set('limit', String(PAGE_SIZE));
        params.set('page', String(page));
        if (q) params.set('q', q);
        if (grade) params.set('grade', grade);
        const { assignments } = await api(`/school/assignments?${params.toString()}`);
        let rows = assignments || [];
        if (st) rows = rows.filter((a) => a.availability === st);
        lastCount = rows.length;
        render(rows);
        updatePager();
      };

      if (statusFilter && !statusFilter.dataset.wired) {
        statusFilter.dataset.wired = '1';
        statusFilter.addEventListener('change', () => { page = 1; load(); });
      }
      const debounceLoad = (el) => {
        if (!el || el.dataset.wired) return;
        el.dataset.wired = '1';
        el.addEventListener('input', () => {
          clearTimeout(el._t);
          el._t = setTimeout(() => { page = 1; load(); }, 280);
        });
      };
      debounceLoad(qInput);
      debounceLoad(gradeInput);
      if (refreshBtn && !refreshBtn.dataset.wired) {
        refreshBtn.dataset.wired = '1';
        refreshBtn.addEventListener('click', () => {
          if (window.BLSPages?.hydrate) window.BLSPages.hydrate('admin', 'assignments', { force: true });
          else load();
        });
      }
      if (prevBtn && !prevBtn.dataset.wired) {
        prevBtn.dataset.wired = '1';
        prevBtn.addEventListener('click', () => { if (page > 1) { page -= 1; load(); } });
      }
      if (nextBtn && !nextBtn.dataset.wired) {
        nextBtn.dataset.wired = '1';
        nextBtn.addEventListener('click', () => { if (lastCount >= PAGE_SIZE) { page += 1; load(); } });
      }

      await load();
    },

    'admin:content-review': async () => {
      const tbody = document.querySelector('#cr-table tbody');
      const kindFilter = document.getElementById('cr-kind-filter');
      const teacherFilter = document.getElementById('cr-teacher-filter');
      const classFilter = document.getElementById('cr-class-filter');
      if (!tbody) return;

      const KIND = {
        material: { en: 'File', ar: 'ملف', cls: 'cr-kind-material' },
        assignment: { en: 'Assignment', ar: 'واجب', cls: 'cr-kind-assignment' },
        exam: { en: 'Exam', ar: 'امتحان', cls: 'cr-kind-exam' },
        game: { en: 'Game', ar: 'لعبة', cls: 'cr-kind-game' },
        announcement: { en: 'Notice', ar: 'إعلان', cls: 'cr-kind-announcement' },
        'weekly-plan': { en: 'Weekly plan', ar: 'خطة أسبوعية', cls: 'cr-kind-assignment' },
      };
      const ar = document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl';

      const statusLabel = (item) => {
        if (item.status === 'draft') return `<span class="status-badge" style="background:#FFF3E0;color:#BA7517;">${ar ? 'مسودة' : 'Draft'}</span>`;
        if (item.status === 'scheduled') return `<span class="status-badge" style="background:#E8F0FF;color:#1B2E6B;">${ar ? 'مجدول' : 'Scheduled'}</span>`;
        if (item.status === 'published') return `<span class="status-badge s-active">${ar ? 'منشور' : 'Published'}</span>`;
        if (item.status === 'library') return `<span class="status-badge" style="background:#E8F0FF;color:#1B2E6B;">${ar ? 'المكتبة' : 'Library'}</span>`;
        return `<span class="status-badge s-active">${ar ? 'متاح' : 'Live'}</span>`;
      };

      const openUpload = (url, name) => {
        if (!url) return;
        if (/^https?:\/\//i.test(url) && !url.includes('/uploads/')) {
          window.open(url, '_blank', 'noopener');
          return;
        }
        const fail = (e) => {
          const msg = e?.message || (ar ? 'تعذر فتح الملف' : 'Could not open file');
          if (window.BLS?.toast) BLS.toast(msg, 'error');
          else window.alert(msg);
        };
        if (window.BLSAuth?.openFile) {
          BLSAuth.openFile(url, name || 'file').catch(fail);
        } else {
          window.open(url, '_blank', 'noopener');
        }
      };

      const fileBtn = (item) => {
        const bits = [];
        if (item.hasFile && item.fileUrl) {
          bits.push(`<button class="btn btn-gold btn-sm" type="button" data-open-file="${esc(item.fileUrl)}" data-fname="${esc(item.fileName || 'file')}"><i class="ti ti-file"></i> ${ar ? 'فتح الملف' : 'Open file'}</button>`);
        } else if (item.hasLink && item.fileUrl) {
          bits.push(`<button class="btn btn-outline btn-sm" type="button" data-open-link="${esc(item.fileUrl)}"><i class="ti ti-external-link"></i> ${ar ? 'فتح الرابط' : 'Open link'}</button>`);
        }
        if (item.kind === 'exam') {
          bits.push(`<button class="btn btn-primary btn-sm" type="button" data-review-exam="${esc(item.id)}">${ar ? 'مراجعة الامتحان' : 'Review exam'}</button>`);
        }
        if (item.kind === 'game') {
          bits.push(`<button class="btn btn-primary btn-sm" type="button" data-review-game="${esc(item.id)}">${ar ? 'مراجعة اللعبة' : 'Review game'}</button>`);
        }
        if ((item.kind === 'material' || item.kind === 'assignment' || item.kind === 'exam' || item.kind === 'game')
            && window.BLSAuth?.currentUser?.role !== 'hod') {
          bits.push(`<button class="btn btn-outline btn-sm" type="button" data-cr-del="${esc(item.id)}" data-cr-kind="${esc(item.kind)}" style="color:#B42318;">${ar ? 'حذف' : 'Remove'}</button>`);
        }
        return bits.join('');
      };

      const renderQuestions = (questions, { showImages = true } = {}) => {
        if (!questions || !questions.length) return `<p style="color:#888;">${ar ? 'لا توجد أسئلة بعد.' : 'No questions yet.'}</p>`;
        return questions.map((q, i) => {
          const opts = Array.isArray(q.options) ? q.options : [];
          const img = (showImages && q.imageUrl)
            ? `<img data-cr-img="${esc(q.imageUrl)}" alt=""/>`
            : '';
          const letters = ['A', 'B', 'C', 'D'];
          const optHtml = opts.map((o, oi) =>
            `<div class="cr-opt${oi === q.correctIndex ? ' correct' : ''}">${letters[oi] || oi + 1}. ${esc(o || '—')}${oi === q.correctIndex ? ` <span>(${ar ? 'الإجابة الصحيحة' : 'correct'})</span>` : ''}</div>`
          ).join('');
          const type = q.questionType === 'essay' ? (ar ? 'مقالي' : 'Essay') : (ar ? 'اختيار من متعدد' : 'MCQ');
          return `<div class="cr-q"><strong>${i + 1}.</strong> <span style="font-size:11px;color:#888;">${esc(type)}</span>
            <div style="margin-top:6px;">${esc(q.prompt || '')}</div>${img}${optHtml}</div>`;
        }).join('');
      };

      const hydrateReviewImages = (root) => {
        root.querySelectorAll('[data-cr-img]').forEach((img) => {
          const url = img.getAttribute('data-cr-img');
          img.style.cursor = 'zoom-in';
          img.alt = ar ? 'جاري التحميل…' : 'Loading…';
          const load = async () => {
            try {
              if (window.BLSAuth?.avatarBlobUrl) img.src = await BLSAuth.avatarBlobUrl(url);
              else img.src = url;
            } catch {
              img.alt = ar ? 'الصورة مش متاحة' : 'Image unavailable';
            }
          };
          load();
          img.addEventListener('click', () => {
            if (window.BLSAuth?.openFile) {
              BLSAuth.openFile(url, 'question.png').catch((e) => BLS.toast(e.message || 'Could not open image', 'error'));
            }
          });
        });
      };

      const openExamReview = async (id) => {
        const body = document.getElementById('cr-detail-body');
        const title = document.getElementById('cr-detail-title');
        if (!body) return;
        body.innerHTML = `<p style="color:#888;">${ar ? 'جاري التحميل…' : 'Loading…'}</p>`;
        if (title) title.innerHTML = `<i class="ti ti-file-search"></i> ${ar ? 'مراجعة الامتحان' : 'Review exam'}`;
        BLS.openModal('cr-detail');
        try {
          const data = await api(`/school/exams/${id}`);
          const exam = data.exam || {};
          const meta = [
            tLabel(exam), exam.grade, exam.subject,
            (() => {
              if (exam.published && exam.status !== 'scheduled') return ar ? 'منشور' : 'Published';
              if (!exam.published && exam.status === 'scheduled') return ar ? 'مجدول' : 'Scheduled';
              return ar ? 'مسودة' : 'Draft';
            })(),
            exam.durationMin ? `${exam.durationMin} ${ar ? 'دقيقة' : 'min'}` : '',
          ].filter(Boolean).join(' • ');
          const isAdminViewer = (window.BLSAuth?.currentUser?.role || document.body.dataset.role) === 'admin'
            || location.pathname.startsWith('04_admin_login.html');
          body.innerHTML = `<h4 style="margin:0 0 6px;">${esc(exam.title || '')}</h4>
            <p style="color:#888;font-size:12px;margin:0 0 12px;">${esc(meta)}</p>
            ${isAdminViewer && window.BLSExamUI?.openExamResults ? `<button class="btn btn-outline btn-sm" type="button" data-exam-results="${esc(exam.id)}" style="margin:0 0 12px;"><i class="ti ti-list-numbers"></i> ${ar ? 'النتائج والمحاولات' : 'Results & attempts'}</button>` : ''}
            ${exam.description ? `<p style="font-size:13px;margin:0 0 14px;">${esc(exam.description)}</p>` : ''}
            ${renderQuestions(data.questions || [])}`;
          body.querySelector('[data-exam-results]')?.addEventListener('click', () => BLSExamUI.openExamResults(exam.id));
          hydrateReviewImages(body);
        } catch (e) {
          body.innerHTML = empty(e.message || 'Failed to load exam.');
        }
      };

      const openGameReview = async (id) => {
        const body = document.getElementById('cr-detail-body');
        const title = document.getElementById('cr-detail-title');
        if (!body) return;
        body.innerHTML = `<p style="color:#888;">${ar ? 'جاري التحميل…' : 'Loading…'}</p>`;
        if (title) title.innerHTML = `<i class="ti ti-device-gamepad-2"></i> ${ar ? 'مراجعة اللعبة' : 'Review game'}`;
        BLS.openModal('cr-detail');
        try {
          const data = await api(`/school/games/${id}`);
          const game = data.game || {};
          const qs = (data.questions || []).map((q) => ({
            prompt: q.prompt,
            options: q.options,
            correctIndex: q.correctIndex,
            questionType: 'mcq',
          }));
          body.innerHTML = `<h4 style="margin:0 0 6px;" data-game-authored data-no-translate>${esc(game.title || '')}</h4>
            <p style="color:#888;font-size:12px;margin:0 0 12px;">${esc([tLabel(game), game.grade, game.published ? (ar ? 'منشور' : 'Published') : (ar ? 'مسودة' : 'Draft')].filter(Boolean).join(' • '))}</p>
            ${renderQuestions(qs, { showImages: false })}`;
        } catch (e) {
          body.innerHTML = empty(e.message || 'Failed to load game.');
        }
      };

      const removeItem = (kind, id, reload) => {
        const paths = {
          material: `/lessons/${id}`,
          assignment: `/school/assignments/${id}`,
          exam: `/school/exams/${id}`,
          game: `/school/games/${id}`,
        };
        const path = paths[kind];
        if (!path) return;
        BLS.confirmAction(ar ? 'حذف هذا العنصر عن الطلاب؟' : 'Remove this item from students?', async () => {
          try {
            await api(path, { method: 'DELETE' });
            BLS.toast(ar ? 'تم الحذف' : 'Removed');
            reload();
          } catch (e) {
            BLS.toast(e.message || 'Failed', 'error');
          }
        });
      };

      let cache = [];
      let shown = 40;

      const officialClassLabels = () => {
        const labels = [];
        const levels = window.BLSClassLevels?.CLASS_LEVELS || [];
        levels.forEach((lvl) => {
          (lvl.sections || []).forEach((sec) => {
            labels.push(`${lvl.label} — ${sec.label}`);
          });
        });
        return labels;
      };

      const itemMatchesClass = (item, grade) => {
        if (!grade) return true;
        if (item.extra && item.extra.isSchoolLibrary) return true;
        const g = String(item.grade || '').trim();
        if (g === grade) return true;
        if (item.kind === 'weekly-plan' && item.extra?.courseName) {
          const [level, section] = String(grade).split(/\s*—\s*/);
          const courseName = String(item.extra.courseName).trim();
          if (courseName === grade || (g === level && section && courseName.toLocaleLowerCase().includes(section.toLocaleLowerCase()))) return true;
        }
        // School-wide announcements reach every class.
        if (!g && item.kind === 'announcement') return true;
        return false;
      };

      const fillClassFilter = () => {
        if (!classFilter || classFilter.dataset.filled === '1') return;
        const seen = new Set();
        const add = (label) => {
          const v = String(label || '').trim();
          if (!v || seen.has(v)) return;
          seen.add(v);
          const opt = document.createElement('option');
          opt.value = v;
          opt.textContent = v;
          classFilter.appendChild(opt);
        };
        officialClassLabels().forEach(add);
        cache.forEach((item) => {
          add(item.grade);
          if (item.kind === 'weekly-plan' && item.grade && item.extra?.courseName) {
            add(`${item.grade} — ${item.extra.courseName}`);
          }
        });
        classFilter.dataset.filled = '1';
      };

      const paint = () => {
        const kind = kindFilter ? kindFilter.value : '';
        const teacher = teacherFilter ? teacherFilter.value : '';
        const grade = classFilter ? classFilter.value : '';
        const inClass = cache.filter((item) => itemMatchesClass(item, grade));
        const search = String(document.getElementById('cr-search')?.value || '').trim().toLocaleLowerCase();
        const rows = inClass.filter((item) => {
          if (kind && item.kind !== kind) return false;
          if (teacher && (item.teacherName || '') !== teacher) return false;
          if (search) {
            const haystack = [item.title, item.teacherName, item.grade, item.subject, item.fileName, item.description, item.extra?.courseName]
              .filter(Boolean).join(' ').toLocaleLowerCase();
            if (!haystack.includes(search)) return false;
          }
          return true;
        });
        const set = (id, n) => { const el = document.getElementById(id); if (el) el.textContent = n; };
        set('cr-stat-all', inClass.length);
        set('cr-stat-files', inClass.filter((i) => i.kind === 'material' && i.hasFile).length);
        set('cr-stat-assign', inClass.filter((i) => i.kind === 'assignment').length);
        set('cr-stat-exams', inClass.filter((i) => i.kind === 'exam').length);
        set('cr-stat-plans', inClass.filter((i) => i.kind === 'weekly-plan').length);

        const summary = document.getElementById('cr-class-summary');
        if (summary) {
          if (!grade) {
            summary.style.display = 'none';
            summary.innerHTML = '';
          } else {
            const counts = {};
            inClass.forEach((item) => {
              const name = tLabel(item) || item.teacherName || (ar ? 'غير معروف' : 'Unknown');
              counts[name] = (counts[name] || 0) + 1;
            });
            const teachers = Object.entries(counts).sort((a, b) => b[1] - a[1]);
            const chips = teachers.map(([name, n]) =>
              `<span style="display:inline-flex;align-items:center;gap:6px;background:#F4F6FB;border:1px solid #E3E7F2;border-radius:999px;padding:5px 10px;font-size:12px;font-weight:700;">
                <i class="ti ti-chalkboard"></i> ${esc(name)} <span style="color:#667;font-weight:600;">${n}</span>
              </span>`
            ).join('');
            summary.style.display = 'block';
            summary.innerHTML = `
              <p style="margin:0 0 8px;font-size:14px;font-weight:700;">${esc(grade)} — ${inClass.length} ${ar ? 'مادة' : 'items'} · ${teachers.length} ${ar ? 'مدرس' : 'teachers'}</p>
              <div style="display:flex;flex-wrap:wrap;gap:8px;">${chips || `<span style="color:#888;font-size:13px;">${ar ? 'مفيش مدرسين رفعوا للفصل ده لسه.' : 'No teachers uploaded for this class yet.'}</span>`}</div>`;
          }
        }

        if (!rows.length) {
          const msg = grade
            ? (ar ? 'مفيش مواد مرفوعة للفصل ده.' : 'No uploads for this class yet.')
            : (ar ? 'لا توجد رفعات من المعلمين بعد.' : 'No teacher uploads yet.');
          tbody.innerHTML = `<tr><td colspan="7">${empty(msg)}</td></tr>`;
          return;
        }
        const visible = rows.slice(0, shown);
        tbody.innerHTML = visible.map((item) => {
          const meta = KIND[item.kind] || KIND.material;
          const fileHint = item.hasFile
            ? `<br><span style="color:#AAA;font-size:10px;">${esc(item.fileName || 'file')}</span>`
            : (item.description ? `<br><span style="color:#AAA;font-size:10px;">${esc(String(item.description).slice(0, 80))}</span>` : '');
          const subj = item.subject ? ` · ${item.subject}` : '';
          const classLabel = item.extra && item.extra.isSchoolLibrary
            ? (ar ? 'مكتبة المدرسة' : 'School library')
            : (item.kind === 'weekly-plan' && item.extra?.courseName
              ? [item.grade, item.extra.courseName].filter(Boolean).join(' — ')
              : (item.grade || item.subject || '—'));
          return `<tr class="cr-row">
            <td><span class="cr-kind ${meta.cls}">${esc(ar ? meta.ar : meta.en)}</span></td>
            <td><strong>${esc(item.title || '—')}</strong>${subj ? `<span style="color:#888;font-size:11px;">${esc(subj)}</span>` : ''}${fileHint}</td>
            <td>${tLabelEsc(item) || '—'}</td>
            <td class="hide-mobile">${esc(classLabel)}</td>
            <td class="hide-mobile">${fmtDateTime(item.createdAt)}</td>
            <td>${statusLabel(item)}</td>
            <td><div class="cr-actions">${fileBtn(item)}</div></td>
          </tr>`;
        }).join('');

        tbody.querySelectorAll('[data-open-file]').forEach((b) => b.addEventListener('click', () =>
          openUpload(b.getAttribute('data-open-file'), b.getAttribute('data-fname'))
        ));
        tbody.querySelectorAll('[data-open-link]').forEach((b) => b.addEventListener('click', () =>
          openUpload(b.getAttribute('data-open-link'))
        ));
        tbody.querySelectorAll('[data-review-exam]').forEach((b) => b.addEventListener('click', () =>
          openExamReview(b.getAttribute('data-review-exam'))
        ));
        tbody.querySelectorAll('[data-review-game]').forEach((b) => b.addEventListener('click', () =>
          openGameReview(b.getAttribute('data-review-game'))
        ));
        tbody.querySelectorAll('[data-cr-del]').forEach((b) => b.addEventListener('click', () =>
          removeItem(b.getAttribute('data-cr-kind'), b.getAttribute('data-cr-del'), load)
        ));
        if (rows.length > visible.length) {
          const more = document.createElement('tr');
          more.innerHTML = `<td colspan="7" style="text-align:center;padding:14px;">
            <button class="btn btn-outline btn-sm" type="button" data-cr-more>
              ${ar ? `عرض المزيد (${rows.length - visible.length})` : `Show more (${rows.length - visible.length})`}
            </button>
          </td>`;
          tbody.appendChild(more);
          more.querySelector('[data-cr-more]').addEventListener('click', () => {
            shown += 40;
            paint();
          });
        }
      };

      const load = async () => {
        tbody.innerHTML = `<tr><td colspan="7" style="padding:20px;color:#888;">Loading…</td></tr>`;
        try {
          const data = await (window.API?.school?.contentReview
            ? API.school.contentReview()
            : api('/school/content-review'));
          cache = data.items || [];
          fillClassFilter();
          if (teacherFilter && !teacherFilter.dataset.filled) {
            const names = [...new Set(cache.map((i) => i.teacherName).filter(Boolean))].sort((a, b) => a.localeCompare(b));
            names.forEach((name) => {
              const opt = document.createElement('option');
              opt.value = name;
              opt.textContent = name;
              teacherFilter.appendChild(opt);
            });
            teacherFilter.dataset.filled = '1';
          }
          paint();
        } catch (e) {
          tbody.innerHTML = `<tr><td colspan="7">${empty(e.message || 'Failed to load uploads.')}</td></tr>`;
        }
      };

      if (kindFilter && !kindFilter.dataset.live) {
        kindFilter.dataset.live = '1';
        kindFilter.addEventListener('change', () => { shown = 40; paint(); });
      }
      if (teacherFilter && !teacherFilter.dataset.live) {
        teacherFilter.dataset.live = '1';
        teacherFilter.addEventListener('change', () => { shown = 40; paint(); });
      }
      if (classFilter && !classFilter.dataset.live) {
        classFilter.dataset.live = '1';
        classFilter.addEventListener('change', () => { shown = 40; paint(); });
      }
      const searchInput = document.getElementById('cr-search');
      if (searchInput && !searchInput.dataset.live) {
        searchInput.dataset.live = '1';
        searchInput.addEventListener('input', () => { shown = 40; paint(); });
      }
      await load();
    },

    'admin:analytics': async () => {
      const cards = document.querySelectorAll('.stats-row .stat-card h4');
      cards.forEach((h4) => { h4.textContent = '…'; });
      try {
        const [dash, engage] = await Promise.all([
          api('/dashboard'),
          api('/school/engagement-stats').catch(() => ({ stats: {} })),
        ]);
        const s = dash.stats || {};
        const e = engage.stats || {};
        const vals = [
          { h: s.totalStudents ?? 0, p: 'Total Students' },
          { h: s.totalTeachers ?? 0, p: 'Teachers' },
          { h: s.totalParents ?? 0, p: 'Parents' },
          { h: e.submissions ?? 0, p: 'Assignment Submissions' },
        ];
        document.querySelectorAll('.stats-row .stat-card').forEach((card, i) => {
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
          if (document.getElementById('analytics-enroll')) {
            BLSDashboard.renderBarChart('analytics-enroll', enrollData, (d, h) => h > 50 ? '#C9A84C' : '#1B2E6B');
          }
          if (document.getElementById('dept-chart')) {
            BLSDashboard.renderBarChart('dept-chart', [
              { month: 'SUB', value: e.submissions || 0 },
              { month: 'EXM', value: e.examAttempts || 0 },
              { month: 'ATT', value: e.attendanceRecords || 0 },
              { month: 'CRS', value: e.courses || 0 },
            ], () => '#1B2E6B');
          }
        }
      } catch (err) {
        cards.forEach((h4) => { h4.textContent = '—'; });
        const enrollChart = document.getElementById('analytics-enroll');
        if (enrollChart) {
          enrollChart.innerHTML = `<div style="padding:20px;color:#B3261E;font-size:13px;">${esc(err.message || 'Failed to load analytics')}</div>`;
        }
        BLS.toast(err.message || 'Analytics failed to load', 'error');
      }
    },

    'admin:reports': async () => {
      const target = document.getElementById('reports-panel') || document.querySelector('.assign-grid');
      if (!target) return;

      const isAr = () => Boolean(window.BLSLang && BLSLang.isAr && BLSLang.isAr());
      const L = (en, ar) => (isAr() ? ar : en);

      /* ---------- School structure (Stage → Grade → Class) ---------- */
      const STAGES = (window.BLSClassLevels?.STAGES || []).map((s) => ({
        id: s.id,
        label: s.label,
        grades: (window.BLSClassLevels.levelsForStage
          ? BLSClassLevels.levelsForStage(s.id)
          : (BLSClassLevels.CLASS_LEVELS || []).filter((l) => (s.levelIds || []).includes(l.id))
        ).map((l) => l.label),
      }));
      if (!STAGES.length) {
        STAGES.push(
          { id: 'kg', label: 'Kindergarten', grades: ['Pre-KG', 'KG 1', 'KG 2'] },
          { id: 'primary', label: 'Primary', grades: ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6'] },
          { id: 'prep', label: 'Prep', grades: ['Prep 1', 'Prep 2', 'Prep 3'] },
          { id: 'secondary', label: 'Secondary', grades: ['Secondary 1'] },
        );
      }
      const SECTIONS = {};
      (window.BLSClassLevels?.CLASS_LEVELS || []).forEach((l) => {
        SECTIONS[l.label] = (l.sections || []).map((sec) => sec.label);
      });

      /* ---------- Dates (Africa/Cairo) ---------- */
      const todayIso = () => new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit',
      }).format(new Date());
      const addDays = (iso, n) => {
        const [y, m, d] = iso.split('-').map(Number);
        return new Date(Date.UTC(y, m - 1, d) + n * 86400000).toISOString().slice(0, 10);
      };
      const RANGES = [
        ['today', 'Today', 'اليوم'],
        ['last7', 'Last 7 days', 'آخر 7 أيام'],
        ['last30', 'Last 30 days', 'آخر 30 يوم'],
        ['thisMonth', 'This month', 'الشهر الحالي'],
        ['prevMonth', 'Last month', 'الشهر الماضي'],
        ['year', 'Academic year', 'العام الدراسي'],
        ['custom', 'Custom', 'فترة مخصصة'],
      ];
      function rangeDates(key) {
        const t = todayIso();
        const [y, m] = t.split('-').map(Number);
        const mm = (n) => String(n).padStart(2, '0');
        switch (key) {
          case 'today': return [t, t];
          case 'last7': return [addDays(t, -6), t];
          case 'thisMonth': return [`${y}-${mm(m)}-01`, t];
          case 'prevMonth': {
            const py = m === 1 ? y - 1 : y; const pm = m === 1 ? 12 : m - 1;
            return [`${py}-${mm(pm)}-01`, addDays(`${y}-${mm(m)}-01`, -1)];
          }
          case 'year': return [`${m >= 9 ? y : y - 1}-09-01`, t];
          case 'last30':
          default: return [addDays(t, -29), t];
        }
      }

      const [f0, t0] = rangeDates('last30');
      const state = {
        range: 'last30', from: f0, to: t0,
        stage: '', grade: '', className: '',
        tab: 'summary', people: 'students',
        show: 'all', search: '', page: 1,
      };
      let report = null;
      let loading = false;
      let loadSeq = 0;
      const PAGE = 50;

      /* ---------- Formatting ---------- */
      const num = (n) => (n == null || Number.isNaN(Number(n)) ? '—' : Number(n).toLocaleString('en-GB'));
      const pctTxt = (r) => (r == null ? '—' : `${r}%`);
      const tone = (r) => (r == null ? 'none' : r >= 75 ? 'good' : r >= 50 ? 'mid' : 'low');
      const pill = (r) => `<span class="rp-pill rp-${tone(r)}">${pctTxt(r)}</span>`;
      const status = (on) => `<span class="rp-status ${on ? 'on' : 'off'}">${on ? L('Active', 'نشط') : L('Inactive', 'غير نشط')}</span>`;
      const yesNo = (v) => (v ? `<i class="ti ti-check rp-yes"></i>` : `<i class="ti ti-minus rp-no"></i>`);
      const when = (d) => (d ? esc(fmtDateTime(d)) : `<span class="rp-muted">${L('Never in this period', 'لا يوجد في الفترة')}</span>`);
      const whenEver = (d) => (d ? esc(fmtDateTime(d)) : `<span class="rp-muted">${L('Never', 'لم يدخل أبداً')}</span>`);
      const ratio = (a, b) => (b ? `${num(a)} / ${num(b)}` : '<span class="rp-muted">—</span>');

      function scopeLabel() {
        const bits = [];
        if (state.stage) bits.push(STAGES.find((s) => s.id === state.stage)?.label || state.stage);
        if (state.grade) bits.push(state.grade);
        if (state.className) bits.push(state.className);
        return bits.length ? bits.join(' · ') : L('Whole school', 'المدرسة كلها');
      }

      /* ---------- Shell ---------- */
      function filtersHtml() {
        const grades = state.stage ? (STAGES.find((s) => s.id === state.stage)?.grades || []) : STAGES.flatMap((s) => s.grades);
        const classes = state.grade ? (SECTIONS[state.grade] || []) : [];
        return `
          <div class="rp-filters">
            <div class="rp-chips" role="group" aria-label="${L('Period', 'الفترة')}">
              ${RANGES.map(([k, en, ar]) => `<button type="button" class="rp-chip ${state.range === k ? 'on' : ''}" data-range="${k}">${L(en, ar)}</button>`).join('')}
            </div>
            <div class="rp-row">
              <label class="rp-field ${state.range === 'custom' ? '' : 'rp-hide'}">${L('From', 'من')}<input type="date" id="rp-from" value="${esc(state.from)}"></label>
              <label class="rp-field ${state.range === 'custom' ? '' : 'rp-hide'}">${L('To', 'إلى')}<input type="date" id="rp-to" value="${esc(state.to)}"></label>
              <label class="rp-field">${L('Stage', 'المرحلة')}
                <select id="rp-stage"><option value="">${L('All stages', 'كل المراحل')}</option>
                  ${STAGES.map((s) => `<option value="${esc(s.id)}" ${state.stage === s.id ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
                </select></label>
              <label class="rp-field">${L('Grade', 'الصف')}
                <select id="rp-grade"><option value="">${L('All grades', 'كل الصفوف')}</option>
                  ${grades.map((g) => `<option value="${esc(g)}" ${state.grade === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}
                </select></label>
              <label class="rp-field">${L('Class', 'الفصل')}
                <select id="rp-class" ${classes.length ? '' : 'disabled'}><option value="">${L('All classes', 'كل الفصول')}</option>
                  ${classes.map((c) => `<option value="${esc(c)}" ${state.className === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
                </select></label>
              <button type="button" class="btn btn-outline btn-sm rp-print" id="rp-print"><i class="ti ti-printer"></i> ${L('Print / PDF', 'طباعة / PDF')}</button>
            </div>
            <p class="rp-period" id="rp-period"></p>
          </div>
          <div class="rp-tabs" role="tablist">
            ${[['summary', 'Summary', 'الملخص', 'ti-layout-dashboard'], ['teachers', 'Teachers', 'المعلمين', 'ti-school'], ['people', 'Students & Parents', 'الطلاب وأولياء الأمور', 'ti-users']]
              .map(([id, en, ar, ic]) => `<button type="button" role="tab" class="rp-tab ${state.tab === id ? 'on' : ''}" data-tab="${id}" aria-selected="${state.tab === id}"><i class="ti ${ic}"></i> ${L(en, ar)}</button>`).join('')}
          </div>
          <div id="rp-body"><div class="rp-state">${L('Loading…', 'جاري التحميل…')}</div></div>`;
      }

      function setPeriodLabel() {
        const el = document.getElementById('rp-period');
        if (!el) return;
        const p = report?.period;
        const from = p?.from || state.from;
        const to = p?.to || state.to;
        const days = p?.days;
        el.innerHTML = `<i class="ti ti-calendar"></i> ${esc(fmtDate(from))} → ${esc(fmtDate(to))}${days ? ` · ${days} ${L(days === 1 ? 'day' : 'days', 'يوم')}` : ''} · <strong>${esc(scopeLabel())}</strong>`;
      }

      /* ---------- Summary ---------- */
      function card(icon, title, big, line1, line2) {
        return `<div class="rp-card">
          <div class="rp-card-h"><i class="ti ${icon}"></i> ${title}</div>
          <div class="rp-card-v">${big}</div>
          <div class="rp-card-s">${line1}</div>
          ${line2 ? `<div class="rp-card-s">${line2}</div>` : ''}
        </div>`;
      }

      function summaryHtml() {
        const s = report.summary;
        const people = (o, verbEn, verbAr) => `${num(o.active)} ${L('of', 'من')} ${num(o.total)} ${L(verbEn, verbAr)}`;
        const att = s.attendance;
        const cards = [
          card('ti-user', L('Students', 'الطلاب'), pctTxt(s.students.rate),
            people(s.students, 'were active', 'كانوا نشطين')),
          card('ti-users-group', L('Parents', 'أولياء الأمور'), pctTxt(s.parents.rate),
            people(s.parents, 'opened the platform', 'دخلوا المنصة')),
          card('ti-school', L('Teachers', 'المعلمين'), pctTxt(s.teachers.rate),
            people(s.teachers, 'posted content', 'نزّلوا محتوى')),
          card('ti-clipboard-check', L('Assignment submission', 'تسليم الواجبات'), pctTxt(s.assignments.rate),
            `${num(s.assignments.submitted)} ${L('of', 'من')} ${num(s.assignments.due)} ${L('submissions due', 'تسليم مطلوب')}`,
            `${num(s.assignments.posted)} ${L('assignments posted', 'واجب منشور')}`),
          card('ti-file-certificate', L('Online exams', 'الامتحانات الإلكترونية'), pctTxt(s.exams.rate),
            `${num(s.exams.completed)} ${L('of', 'من')} ${num(s.exams.due)} ${L('exam entries completed', 'دخول امتحان مكتمل')}`,
            `${L('Average score', 'متوسط الدرجات')}: ${pctTxt(s.exams.average)} · ${num(s.exams.posted)} ${L('exams', 'امتحان')}`),
          card('ti-calendar-check', L('Attendance', 'الحضور'), pctTxt(att.rate),
            att.records
              ? `${num(att.absent)} ${L('absences', 'غياب')} · ${num(att.late)} ${L('late', 'تأخير')} · ${num(att.excused)} ${L('excused', 'بعذر')}`
              : L('No attendance recorded in this period', 'لم يتم تسجيل حضور في هذه الفترة')),
        ];
        const rows = report.byClass || [];
        const table = rows.length ? `
          <div class="rp-section">
            <h4>${L('By class', 'حسب الفصل')}</h4>
            <div class="table-wrap"><table class="data-table rp-table mobile-stack">
              <thead><tr>
                <th>${L('Class', 'الفصل')}</th><th>${L('Students', 'الطلاب')}</th><th>${L('Active students', 'الطلاب النشطين')}</th>
                <th>${L('Assignment submission', 'تسليم الواجبات')}</th><th>${L('Exam completion', 'حل الامتحانات')}</th><th>${L('Attendance', 'الحضور')}</th>
              </tr></thead>
              <tbody>${rows.map((c) => `<tr>
                <td data-label="${L('Class', 'الفصل')}"><strong>${esc(c.classLabel)}</strong></td>
                <td data-label="${L('Students', 'الطلاب')}">${num(c.students)}</td>
                <td data-label="${L('Active students', 'الطلاب النشطين')}">${pill(c.activeRate)} <span class="rp-muted">${num(c.active)}</span></td>
                <td data-label="${L('Assignment submission', 'تسليم الواجبات')}">${pill(c.submissionRate)}</td>
                <td data-label="${L('Exam completion', 'حل الامتحانات')}">${pill(c.examRate)}</td>
                <td data-label="${L('Attendance', 'الحضور')}">${pill(c.attendanceRate)}</td>
              </tr>`).join('')}</tbody>
            </table></div>
          </div>` : `<div class="rp-state">${L('No students found for this selection.', 'لا يوجد طلاب في هذا الاختيار.')}</div>`;
        return `<div class="rp-cards">${cards.join('')}</div>${table}${howHtml()}`;
      }

      function howHtml() {
        const items = isAr() ? [
          'الأعداد تشمل الحسابات المفعّلة فقط (لا تشمل الموقوفة أو غير المفعّلة).',
          'الطالب النشط: دخل المنصة، أو سلّم واجب، أو حلّ امتحان، أو فتح درس، أو لعب لعبة خلال الفترة.',
          'ولي الأمر النشط: دخل المنصة أو أرسل رسالة خلال الفترة. يُحسب فقط ولي الأمر المرتبط بطالب مفعّل.',
          'المعلم النشط: نزّل على الأقل واجب أو امتحان منشور أو درس/محتوى أو لعبة أو إعلان أو خطة أسبوعية خلال الفترة. الامتحان أو اللعبة المنسوخة لأكثر من فصل تُحسب مرة واحدة.',
          'تسليم الواجبات: من الواجبات المنشورة خلال الفترة، كم طالب سلّم من إجمالي الطلاب المطلوب منهم (حسب فصل الطالب ولغته الثانية).',
          'حل الامتحانات: من الامتحانات الإلكترونية المنشورة خلال الفترة، كم طالب أنهى الامتحان. المتوسط يعتمد على آخر محاولة مصححة لكل طالب، من مجموع درجات أسئلة الامتحان.',
          'الحضور = (حاضر + متأخر) ÷ كل سجلات الحضور في الفترة.',
          'كل التواريخ بتوقيت القاهرة، والفترة تشمل يوم البداية ويوم النهاية.',
        ] : [
          'Counts include active accounts only (suspended / pending accounts are excluded).',
          'Active student: opened the platform, submitted an assignment, finished an exam, opened a lesson or played a game in the period.',
          'Active parent: opened the platform or sent a message in the period. Only parents linked to an active student are counted.',
          'Active teacher: posted at least one assignment, published exam, lesson/content, game, announcement or weekly plan in the period. An exam or game copied to several classes counts once.',
          'Assignment submission: for assignments posted in the period, how many of the students who should submit (by class and second language) did.',
          'Exam completion: for online exams published in the period, how many expected students finished. Average uses each student\'s latest graded attempt, out of the exam\'s total question points.',
          'Attendance = (present + late) ÷ all attendance records in the period.',
          'All dates use Cairo time; the period includes both the start and end day.',
        ];
        return `<details class="rp-how"><summary><i class="ti ti-info-circle"></i> ${L('How are these numbers calculated?', 'إزاي الأرقام دي بتتحسب؟')}</summary>
          <ul>${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></details>`;
      }

      /* ---------- Lists (teachers / students / parents) ---------- */
      function listToolbar(kind, counts) {
        const showOpts = [['all', L('All', 'الكل')], ['inactive', L('Inactive only', 'غير النشطين فقط')], ['active', L('Active only', 'النشطين فقط')]];
        return `
          <div class="rp-toolbar">
            ${kind !== 'teachers' ? `<div class="rp-seg">
              <button type="button" class="${state.people === 'students' ? 'on' : ''}" data-people="students">${L('Students', 'الطلاب')}</button>
              <button type="button" class="${state.people === 'parents' ? 'on' : ''}" data-people="parents">${L('Parents', 'أولياء الأمور')}</button>
            </div>` : ''}
            <div class="rp-seg">
              ${showOpts.map(([k, lab]) => `<button type="button" class="${state.show === k ? 'on' : ''}" data-show="${k}">${lab} <span class="rp-count">${num(counts[k])}</span></button>`).join('')}
            </div>
            <input type="search" id="rp-search" class="form-control rp-search" placeholder="${L('Search by name…', 'ابحث بالاسم…')}" value="${esc(state.search)}">
            <button type="button" class="btn btn-gold btn-sm" id="rp-csv"><i class="ti ti-file-spreadsheet"></i> ${L('Export Excel', 'تصدير Excel')}</button>
          </div>`;
      }

      function filterList(list) {
        const needle = state.search.trim().toLowerCase();
        return list.filter((x) => {
          if (state.show === 'active' && !x.active) return false;
          if (state.show === 'inactive' && x.active) return false;
          if (!needle) return true;
          return [x.name, x.code, x.email, x.contact, x.classLabel, x.subjects, x.children]
            .filter(Boolean).join(' ').toLowerCase().includes(needle);
        });
      }

      function pager(total) {
        const pages = Math.max(1, Math.ceil(total / PAGE));
        if (state.page > pages) state.page = pages;
        if (pages <= 1) return `<div class="rp-pager"><span>${num(total)} ${L('rows', 'صف')}</span></div>`;
        const a = (state.page - 1) * PAGE + 1;
        const b = Math.min(total, state.page * PAGE);
        return `<div class="rp-pager"><span>${num(a)}–${num(b)} ${L('of', 'من')} ${num(total)}</span><span>
          <button type="button" class="btn btn-outline btn-sm" data-page="-1" ${state.page <= 1 ? 'disabled' : ''}>${L('Previous', 'السابق')}</button>
          <button type="button" class="btn btn-outline btn-sm" data-page="1" ${state.page >= pages ? 'disabled' : ''}>${L('Next', 'التالي')}</button>
        </span></div>`;
      }

      const COLS = {
        teachers: () => [
          ['name', L('Teacher', 'المعلم'), (t) => `<strong>${esc(t.name)}</strong>${t.subjects ? `<div class="rp-sub">${esc(t.subjects)}</div>` : ''}`],
          ['classes', L('Classes', 'الفصول'), (t) => (t.classes ? `<span class="rp-small">${esc(t.classes)}</span>` : '—'), 'hide-mobile'],
          ['assignments', L('Assignments', 'واجبات'), (t) => num(t.assignments)],
          ['exams', L('Exams', 'امتحانات'), (t) => num(t.exams)],
          ['lessons', L('Lessons', 'دروس'), (t) => num(t.lessons)],
          ['games', L('Games', 'ألعاب'), (t) => num(t.games), 'hide-mobile'],
          ['announcements', L('Announcements', 'إعلانات'), (t) => num(t.announcements), 'hide-mobile'],
          ['weeklyPlans', L('Weekly plans', 'خطط أسبوعية'), (t) => num(t.weeklyPlans), 'hide-mobile'],
          ['lastPostAt', L('Last post', 'آخر محتوى'), (t) => when(t.lastPostAt)],
          ['lastSeenAt', L('Last seen', 'آخر دخول'), (t) => whenEver(t.lastSeenAt), 'hide-mobile'],
          ['active', L('Status', 'الحالة'), (t) => status(t.active)],
        ],
        students: () => [
          ['name', L('Student', 'الطالب'), (s) => `<strong>${esc(s.name)}</strong>${s.code ? `<div class="rp-sub">${esc(s.code)}</div>` : ''}`],
          ['classLabel', L('Class', 'الفصل'), (s) => `<span class="rp-nowrap">${esc(s.classLabel || '—')}</span>`],
          ['openedPlatform', L('Opened platform', 'دخل المنصة'), (s) => yesNo(s.openedPlatform)],
          ['assignments', L('Assignments submitted', 'واجبات مسلّمة'), (s) => ratio(s.assignmentsSubmitted, s.assignmentsDue)],
          ['exams', L('Exams completed', 'امتحانات محلولة'), (s) => ratio(s.examsCompleted, s.examsDue)],
          ['examAverage', L('Exam average', 'متوسط الامتحانات'), (s) => pctTxt(s.examAverage), 'hide-mobile'],
          ['absent', L('Absences', 'أيام الغياب'), (s) => (s.attendanceDays ? num(s.absent) : '—'), 'hide-mobile'],
          ['lastActivityAt', L('Last activity', 'آخر نشاط'), (s) => when(s.lastActivityAt)],
          ['active', L('Status', 'الحالة'), (s) => status(s.active)],
        ],
        parents: () => [
          ['name', L('Parent', 'ولي الأمر'), (p) => `<strong>${esc(p.name)}</strong>${p.contact ? `<div class="rp-sub" dir="ltr">${esc(p.contact)}</div>` : ''}`],
          ['children', L('Children', 'الأبناء'), (p) => `<span class="rp-small">${esc(p.children)}</span>`],
          ['openedPlatform', L('Opened platform', 'دخل المنصة'), (p) => yesNo(p.openedPlatform)],
          ['messagesSent', L('Sent a message', 'أرسل رسالة'), (p) => yesNo(p.messagesSent), 'hide-mobile'],
          ['lastActivityAt', L('Last activity', 'آخر نشاط'), (p) => when(p.lastActivityAt)],
          ['active', L('Status', 'الحالة'), (p) => status(p.active)],
        ],
      };

      function currentKind() { return state.tab === 'teachers' ? 'teachers' : state.people; }
      function currentList() { return report?.[currentKind()] || []; }

      function listHtml() {
        const kind = currentKind();
        const all = currentList();
        const counts = { all: all.length, active: all.filter((x) => x.active).length, inactive: all.filter((x) => !x.active).length };
        const rows = filterList(all);
        const cols = COLS[kind]();
        const pageRows = rows.slice((state.page - 1) * PAGE, state.page * PAGE);
        const note = {
          teachers: L('Active = posted at least one assignment, published exam, lesson, game, announcement or weekly plan in this period. Click a teacher to see everything they posted.',
            'النشط = نزّل واجب أو امتحان منشور أو درس أو لعبة أو إعلان أو خطة أسبوعية خلال الفترة. اضغط على اسم المعلم لعرض كل اللي نزّله.'),
          students: L('Active = opened the platform, submitted an assignment, finished an exam, opened a lesson or played a game in this period. "Assignments submitted" = submitted / due for the student\'s class.',
            'النشط = دخل المنصة أو سلّم واجب أو حلّ امتحان أو فتح درس أو لعب لعبة خلال الفترة. "واجبات مسلّمة" = اللي سلّمه ÷ المطلوب منه حسب فصله.'),
          parents: L('Active = opened the platform or sent a message in this period.',
            'النشط = دخل المنصة أو أرسل رسالة خلال الفترة.'),
        }[kind];
        const body = rows.length ? `
          <div class="table-wrap"><table class="data-table rp-table mobile-stack">
            <thead><tr>${cols.map(([, lab, , cls]) => `<th class="${cls || ''}">${esc(lab)}</th>`).join('')}</tr></thead>
            <tbody>${pageRows.map((r) => `<tr ${kind === 'teachers' ? `class="rp-click" data-teacher="${esc(r.id)}" data-name="${esc(r.name)}"` : ''}>
              ${cols.map(([, lab, fn, cls]) => `<td class="${cls || ''}" data-label="${esc(lab)}">${fn(r)}</td>`).join('')}
            </tr>`).join('')}</tbody>
          </table></div>${pager(rows.length)}`
          : `<div class="rp-state">${L('Nothing matches this selection.', 'لا يوجد نتائج لهذا الاختيار.')}</div>`;
        return `${listToolbar(kind, counts)}<p class="rp-note">${esc(note)}</p>${body}`;
      }

      /* ---------- Excel (CSV, UTF-8 with BOM so Arabic opens correctly) ---------- */
      function exportCsv() {
        const kind = currentKind();
        const rows = filterList(currentList());
        const dt = (d) => (d ? new Date(d).toLocaleString('en-GB', { timeZone: 'Africa/Cairo' }) : '');
        const yn = (v) => (v ? L('Yes', 'نعم') : L('No', 'لا'));
        const st = (v) => (v ? L('Active', 'نشط') : L('Inactive', 'غير نشط'));
        const defs = {
          teachers: [
            [L('Teacher', 'المعلم'), (t) => t.name], [L('Email', 'البريد'), (t) => t.email],
            [L('Subjects', 'المواد'), (t) => t.subjects], [L('Classes', 'الفصول'), (t) => t.classes],
            [L('Assignments', 'واجبات'), (t) => t.assignments], [L('Exams', 'امتحانات'), (t) => t.exams],
            [L('Lessons', 'دروس'), (t) => t.lessons], [L('Games', 'ألعاب'), (t) => t.games],
            [L('Announcements', 'إعلانات'), (t) => t.announcements], [L('Weekly plans', 'خطط أسبوعية'), (t) => t.weeklyPlans],
            [L('Last post', 'آخر محتوى'), (t) => dt(t.lastPostAt)], [L('Last seen', 'آخر دخول'), (t) => dt(t.lastSeenAt)],
            [L('Status', 'الحالة'), (t) => st(t.active)],
          ],
          students: [
            [L('Student', 'الطالب'), (s) => s.name], [L('Code', 'الكود'), (s) => s.code],
            [L('Stage', 'المرحلة'), (s) => s.stage], [L('Class', 'الفصل'), (s) => s.classLabel],
            [L('Opened platform', 'دخل المنصة'), (s) => yn(s.openedPlatform)],
            [L('Assignments due', 'واجبات مطلوبة'), (s) => s.assignmentsDue], [L('Assignments submitted', 'واجبات مسلّمة'), (s) => s.assignmentsSubmitted],
            [L('Exams due', 'امتحانات مطلوبة'), (s) => s.examsDue], [L('Exams completed', 'امتحانات محلولة'), (s) => s.examsCompleted],
            [L('Exam average %', 'متوسط الامتحانات %'), (s) => (s.examAverage == null ? '' : s.examAverage)],
            [L('Lessons opened', 'دروس مفتوحة'), (s) => s.lessonsOpened], [L('Games played', 'ألعاب'), (s) => s.gamesPlayed],
            [L('Attendance records', 'أيام مسجلة'), (s) => s.attendanceDays], [L('Absences', 'غياب'), (s) => s.absent],
            [L('Late', 'تأخير'), (s) => s.late], [L('Last activity', 'آخر نشاط'), (s) => dt(s.lastActivityAt)],
            [L('Status', 'الحالة'), (s) => st(s.active)],
          ],
          parents: [
            [L('Parent', 'ولي الأمر'), (p) => p.name], [L('Contact', 'التواصل'), (p) => p.contact],
            [L('Children', 'الأبناء'), (p) => p.children], [L('Opened platform', 'دخل المنصة'), (p) => yn(p.openedPlatform)],
            [L('Sent a message', 'أرسل رسالة'), (p) => yn(p.messagesSent)], [L('Last activity', 'آخر نشاط'), (p) => dt(p.lastActivityAt)],
            [L('Status', 'الحالة'), (p) => st(p.active)],
          ],
        }[kind];
        const cell = (v) => {
          const s = v == null ? '' : String(v);
          return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        };
        const lines = [defs.map(([h]) => cell(h)).join(',')]
          .concat(rows.map((r) => defs.map(([, fn]) => cell(fn(r))).join(',')));
        const blob = new Blob([`﻿${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
        const name = `report-${kind}-${state.from}_to_${state.to}.csv`;
        if (window.BLSAuth?._saveBlob) { BLSAuth._saveBlob(blob, name); return; }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      }

      /* ---------- Render + wiring ---------- */
      function renderBody() {
        const body = document.getElementById('rp-body');
        if (!body) return;
        setPeriodLabel();
        if (loading && !report) { body.innerHTML = `<div class="rp-state"><i class="ti ti-loader"></i> ${L('Loading…', 'جاري التحميل…')}</div>`; return; }
        if (!report) return;
        body.innerHTML = state.tab === 'summary' ? summaryHtml() : listHtml();
        body.classList.toggle('rp-dim', loading);
        wireBody(body);
      }

      function wireBody(body) {
        body.querySelectorAll('[data-show]').forEach((b) => b.addEventListener('click', () => {
          state.show = b.getAttribute('data-show'); state.page = 1; renderBody();
        }));
        body.querySelectorAll('[data-people]').forEach((b) => b.addEventListener('click', () => {
          state.people = b.getAttribute('data-people'); state.page = 1; state.search = ''; renderBody();
        }));
        body.querySelectorAll('[data-page]').forEach((b) => b.addEventListener('click', () => {
          state.page += Number(b.getAttribute('data-page')) || 0; renderBody();
        }));
        const search = body.querySelector('#rp-search');
        if (search) {
          search.addEventListener('input', () => {
            clearTimeout(search._t);
            search._t = setTimeout(() => {
              state.search = search.value; state.page = 1; renderBody();
              const again = document.getElementById('rp-search');
              if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); }
            }, 250);
          });
        }
        body.querySelector('#rp-csv')?.addEventListener('click', () => {
          try { exportCsv(); BLS.toast(L('Excel file downloaded', 'تم تنزيل ملف Excel')); } catch (e) { BLS.toast(e.message, 'error'); }
        });
        body.querySelectorAll('[data-teacher]').forEach((tr) => tr.addEventListener('click', () => {
          openTeacherEngagementDetail(tr.getAttribute('data-teacher'), tr.getAttribute('data-name'));
        }));
      }

      async function load() {
        const seq = ++loadSeq;
        loading = true;
        renderBody();
        const q = new URLSearchParams({ from: state.from, to: state.to });
        if (state.stage) q.set('stage', state.stage);
        if (state.grade) q.set('grade', state.grade);
        if (state.className) q.set('class', state.className);
        try {
          const data = await api(`/school/reports/v2?${q.toString()}`);
          if (seq !== loadSeq) return;
          report = data;
        } catch (e) {
          if (seq !== loadSeq) return;
          report = null;
          const body = document.getElementById('rp-body');
          if (body) body.innerHTML = `<div class="rp-state rp-err">${L('Could not load the report.', 'تعذّر تحميل التقرير.')}<br><span>${esc(e.message || '')}</span></div>`;
          loading = false;
          return;
        }
        loading = false;
        renderBody();
      }

      function renderShell() {
        target.innerHTML = filtersHtml();
        wireShell();
        renderBody();
      }

      function wireShell() {
        target.querySelectorAll('[data-range]').forEach((b) => b.addEventListener('click', () => {
          const key = b.getAttribute('data-range');
          state.range = key;
          if (key !== 'custom') [state.from, state.to] = rangeDates(key);
          renderShell();
          if (key !== 'custom') load();
        }));
        const onDate = () => {
          const f = document.getElementById('rp-from')?.value;
          const t = document.getElementById('rp-to')?.value;
          if (!f || !t) return;
          if (f > t) { BLS.toast(L('"From" must be before "To"', 'تاريخ البداية لازم يكون قبل تاريخ النهاية'), 'error'); return; }
          state.from = f; state.to = t; load();
        };
        document.getElementById('rp-from')?.addEventListener('change', onDate);
        document.getElementById('rp-to')?.addEventListener('change', onDate);
        document.getElementById('rp-stage')?.addEventListener('change', (e) => {
          state.stage = e.target.value; state.grade = ''; state.className = ''; state.page = 1; renderShell(); load();
        });
        document.getElementById('rp-grade')?.addEventListener('change', (e) => {
          state.grade = e.target.value; state.className = ''; state.page = 1; renderShell(); load();
        });
        document.getElementById('rp-class')?.addEventListener('change', (e) => {
          state.className = e.target.value; state.page = 1; load();
        });
        document.getElementById('rp-print')?.addEventListener('click', () => window.print());
        target.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
          state.tab = b.getAttribute('data-tab'); state.page = 1; state.show = 'all'; state.search = '';
          target.querySelectorAll('[data-tab]').forEach((x) => {
            const on = x.getAttribute('data-tab') === state.tab;
            x.classList.toggle('on', on); x.setAttribute('aria-selected', String(on));
          });
          renderBody();
        }));
      }

      if (!target._rpLangWired) {
        target._rpLangWired = true;
        window.addEventListener('bls:lang', () => { if (document.getElementById('rp-body')) renderShell(); });
      }
      renderShell();
      await load();
    },

    'teacher:settings': async () => { await LOADERS['student:settings'](); },
    'parent:settings': async () => { await LOADERS['student:settings'](); },
    'hod:settings': async () => { await LOADERS['admin:settings'](); },
    'hod:content-review': async () => { await LOADERS['admin:content-review'](); },
    'hod:points': async () => { await LOADERS['admin:points'](); },
    'hod:assignments': async () => { await LOADERS['teacher:assignments']({ asHod: true }); },

    'hod:dashboard': async () => {
      const d = await api('/dashboard');
      const s = d.stats || {};
      const banner = document.getElementById('hod-subject-banner');
      if (banner && d.subject) {
        if (d.allSubjects || d.subject === 'All') {
          const stageLabel = d.stage === 'kg' ? 'Pre-KG + KG' : 'all grades';
          banner.textContent = `Monitoring ${stageLabel} (all subjects) — مراقبة ${stageLabel} (كل المواد). View only.`;
        } else {
          banner.textContent = `Monitoring ${d.subject} — مراقبة مادة ${d.subject}. View only.`;
        }
      }
      document.querySelectorAll('.stats-row .stat-card h4').forEach((el, i) => {
        const v = [s.totalTeachers, s.totalStudents, s.totalUploads, s.exams][i];
        if (v != null) el.textContent = v;
      });
      const tbody = document.querySelector('.data-table tbody');
      if (!tbody) return;
      const rows = d.recentUploads || [];
      tbody.innerHTML = rows.length ? rows.map((item) =>
        `<tr><td>${esc(item.kind || '')}</td><td><strong>${esc(item.title || '—')}</strong></td><td class="hide-mobile">${tLabelEsc(item) || '—'}</td><td>${fmtDateTime(item.createdAt)}</td></tr>`
      ).join('') : `<tr><td colspan="4">${empty('No uploads from your teachers yet.')}</td></tr>`;
    },

    'hod:teachers': async () => {
      const users = await fetchAllUsers('teacher');
      const tbody = document.querySelector('.data-table tbody');
      if (!tbody) return;
      tbody.innerHTML = users.length ? users.map((u) =>
        `<tr class="tea-row"><td><div style="display:flex;align-items:center;gap:10px;">${av(u.fullName, u.avatarUrl, 34)}<div><strong>${esc(u.fullName)}</strong><br><span style="color:#AAA;font-size:10px;">${esc(u.email || u.username || '')}</span></div></div></td><td class="hide-mobile">${esc(u.metadata?.subject || u.metadata?.department || '—')}</td><td class="hide-mobile">${esc(u.metadata?.grade || '—')}</td><td><span class="status-badge s-active">${esc(u.status)}</span></td></tr>`
      ).join('') : `<tr><td colspan="4">${empty('No teachers in your subject yet.')}</td></tr>`;
      afterAvatars(tbody);
      if (window.BLSDashboard) BLSDashboard.initSearch('hod-tea-search', '.tea-row');
    },

    'hod:students': async () => {
      const users = await fetchAllUsers('student');
      const tbody = document.querySelector('.data-table tbody');
      if (!tbody) return;
      tbody.innerHTML = users.length ? users.map((u) =>
        `<tr class="hod-stu-row"><td><div style="display:flex;align-items:center;gap:10px;">${av(u.fullName, u.avatarUrl, 34)}<div><strong>${esc(u.fullName)}</strong><br><span style="color:#AAA;font-size:10px;">${esc(u.studentCode || u.email || '')}</span></div></div></td><td class="hide-mobile">${esc(u.metadata?.grade || '')}</td><td><span class="status-badge s-active">${esc(u.status)}</span></td></tr>`
      ).join('') : `<tr><td colspan="3">${empty('No students in your department classes yet.')}</td></tr>`;
      afterAvatars(tbody);
      if (window.BLSDashboard) BLSDashboard.initSearch('hod-stu-search', '.hod-stu-row');
    },

    'admin:hods': async () => {
      const tbody = document.getElementById('hod-tbody');
      if (!tbody) return;
      const users = await fetchAllUsers('hod');
      const paint = (list) => {
        tbody.innerHTML = list.length ? list.map((u) =>
          `<tr class="hod-row"><td><div style="display:flex;align-items:center;gap:10px;">${av(u.fullName, u.avatarUrl, 34)}<div><strong>${esc(u.fullName)}</strong><br><span style="color:#AAA;font-size:10px;">${esc(u.username || '')}</span></div></div></td><td class="hide-mobile">${esc(u.metadata?.subject || u.metadata?.department || '—')}</td><td class="hide-mobile">${esc(u.email || '')}</td><td><span class="status-badge s-active">${esc(u.status)}</span></td><td><button class="action-btn" data-del="${u.id}" title="Delete HOD"><i class="ti ti-trash"></i></button></td></tr>`
        ).join('') : `<tr><td colspan="5">${empty('No HOD accounts yet.')}</td></tr>`;
        afterAvatars(tbody);
        tbody.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () =>
          BLS.confirmAction('Delete this HOD account permanently?', async () => {
            try {
              await api(`/users/${b.getAttribute('data-del')}`, { method: 'DELETE' });
              BLS.toast('HOD deleted');
              LOADERS['admin:hods']();
            } catch (e) {
              BLS.toast(e.message || 'Delete failed', 'error');
            }
          })
        ));
      };
      paint(users || []);
      const search = document.getElementById('hod-search');
      if (search && !search.dataset.live) {
        search.dataset.live = '1';
        search.addEventListener('input', () => {
          const q = search.value.trim().toLowerCase();
          const rows = (users || []).filter((u) =>
            `${u.fullName || ''} ${u.email || ''} ${u.username || ''} ${u.metadata?.subject || ''}`.toLowerCase().includes(q)
          );
          paint(rows);
        });
      }
      const tpl = document.getElementById('hod-csv-template');
      if (tpl && !tpl.dataset.live) {
        tpl.dataset.live = '1';
        tpl.addEventListener('click', () => {
          const csv = 'Full Name,Subject\nSara Ali,English\n';
          const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'bristol-hod-template.csv';
          a.click();
        });
      }
      const fileEl = document.getElementById('hod-csv-file');
      if (fileEl && !fileEl.dataset.live) {
        fileEl.dataset.live = '1';
        fileEl.addEventListener('change', async () => {
          const file = fileEl.files?.[0];
          if (!file) return;
          const text = await file.text();
          const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          const rows = [];
          for (let i = 0; i < lines.length; i += 1) {
            const line = lines[i];
            if (/^full\s*name/i.test(line) || /^name\s*,/i.test(line)) continue;
            const parts = line.split(',').map((p) => p.replace(/^"|"$/g, '').trim());
            if (parts.length < 2) continue;
            rows.push({ fullName: parts[0], subject: parts.slice(1).join(',').trim() });
          }
          if (!rows.length) {
            BLS.toast('No valid rows. Use: Full Name,Subject', 'error');
            return;
          }
          try {
            const data = await API.school.admin.importHods({ rows });
            const n = (data.created || []).length;
            const e = (data.errors || []).length;
            BLS.toast(`Imported ${n} HOD(s)${e ? `, ${e} failed` : ''}`);
            if (e) console.warn(data.errors);
            LOADERS['admin:hods']();
          } catch (err) {
            BLS.toast(err.message || 'Import failed', 'error');
          } finally {
            fileEl.value = '';
          }
        });
      }
    },
    'admin:settings': async () => {
      const me = await api('/auth/me');
      const user = me.user || {};
      const content = document.querySelector('.content');
      if (content) {
        content.innerHTML = `
          <div class="sec-card" style="margin-bottom:16px;"><div class="sec-header"><h4>${user.role === 'hod' ? 'HOD Profile' : 'Admin Profile'}</h4></div>
            <div style="padding:20px;display:flex;gap:16px;align-items:center;flex-wrap:wrap;">
              ${av(dn(user), user.avatarUrl, 72)}
              <div style="flex:1;min-width:180px;">
                <h4 style="margin:0 0 4px;">${esc(dn(user) || 'Admin')}</h4>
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
                <p>School-wide branding is managed via static assets and portal pages.</p>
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
      if (window.BLSAdmin2FA && user.role === 'admin') {
        const slot = document.getElementById('admin-2fa-slot');
        if (slot) BLSAdmin2FA.mountAdmin2FA(slot);
      }
      if (window.BLSLang) {
        try { BLSLang.apply(); } catch (_) { /* ignore */ }
      }
    },
  };

  window.BLSPages = {
    hydrate(role, page, extra = 0) {
      const opts = extra && typeof extra === 'object' ? extra : { attempt: extra };
      const attempt = Number(opts.attempt || (typeof extra === 'number' ? extra : 0)) || 0;
      const force = !!opts.force;
      if (SKIP.has(page)) return Promise.resolve();
      const key = `${role}:${page}`;
      const fn = LOADERS[key];
      if (!fn) return Promise.resolve();
      const token = typeof localStorage !== 'undefined' && localStorage.getItem('bls_access');
      const needsChild = role === 'parent' && document.querySelector('.child-switch');
      const ready = window.API && typeof BLSAuth !== 'undefined' && token
        && (!page.includes('reports') || window.BLSReports)
        && (!needsChild || window.BLSParentChild);
      if (!ready) {
        if (attempt < 30) {
          return new Promise((resolve) => {
            setTimeout(() => resolve(this.hydrate(role, page, { attempt: attempt + 1, force })), 100);
          });
        }
        return Promise.resolve();
      }
      if (!this._jobs) this._jobs = new Map();
      if (!this._seq) this._seq = 0;
      if (this._jobs.has(key) && !force) return this._jobs.get(key);

      // Force: bump sequence so rapid child-switches keep the latest winner.
      const seq = force ? (++this._seq) : this._seq;
      const prev = force ? this._jobs.get(key) : null;

      const job = Promise.resolve()
        .then(async () => {
          if (prev) await prev.catch(() => {});
          if (force && seq !== this._seq) return; // superseded
          await fn();
          if (force && seq !== this._seq) return; // stale DOM write may have happened; next job will fix
        })
        .then(() => {
          if (force && seq !== this._seq) return;
          if (window.BLSLang) {
            try { BLSLang.apply(); } catch (_) { /* ignore */ }
          }
        })
        .catch((err) => {
          if (force && seq !== this._seq) return;
          console.warn('[BLSPages]', key, err.message);
          document.querySelectorAll('.assign-grid, .data-table tbody').forEach((el) => {
            if (el && /loading/i.test(el.textContent)) {
              const msg = window.BLSLang
                ? BLSLang.tx(`Failed to load: ${err.message}`)
                : `Failed to load: ${esc(err.message)}`;
              el.innerHTML = `<div style="padding:20px;color:#c44;">${msg}</div>`;
            }
          });
          if (key === 'teacher:messages') {
            const list = document.querySelector('.msg-list');
            const detail = document.querySelector('.msg-detail');
            const text = `تعذر تحميل الرسائل: ${esc(err.message || 'مشكلة اتصال')}`;
            if (list && /loading messages/i.test(list.textContent)) list.innerHTML = `<div style="padding:20px;color:#b3261e;">${text}</div>`;
            if (detail && /select a message/i.test(detail.textContent)) detail.innerHTML = `<div style="padding:20px;color:#888;">افحص الاتصال ثم حدّث الصفحة.</div>`;
          }
        })
        .finally(() => {
          if (this._jobs.get(key) === job) this._jobs.delete(key);
        });
      this._jobs.set(key, job);
      return job;
    },
  };
})();
