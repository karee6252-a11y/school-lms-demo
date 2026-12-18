/* Admin enrollment & teacher assignment pages — real API wiring */
(function () {
  'use strict';

  function api(path, opts) {
    if (!window.API) throw new Error('API not loaded');
    const parts = path.split('?');
    const route = parts[0];
    const q = parts[1] || '';
    const map = {
      '/school/terms': () => API.school.terms.list(),
      '/school/courses': () => API.school.courses.list(),
      '/school/enrollments': () => {
        if (opts?.method === 'POST') return API.school.enrollments.create(JSON.parse(opts.body));
        const params = Object.fromEntries(new URLSearchParams(q));
        return API.school.enrollments.list(params);
      },
      '/school/admin/students': () => API.school.admin.registerStudent(JSON.parse(opts.body)),
      '/school/admin/teachers': () => API.school.admin.registerTeacher(JSON.parse(opts.body)),
      '/school/teacher-assignments': () => {
        if (opts?.method === 'POST') return API.school.teacherAssignments.create(JSON.parse(opts.body));
        const params = Object.fromEntries(new URLSearchParams(q));
        return API.school.teacherAssignments.list(params);
      },
      '/school/teacher-assignments/conflicts': () => {
        const params = Object.fromEntries(new URLSearchParams(q));
        return API.school.teacherAssignments.conflicts(params);
      },
    };
    if (route.match(/^\/school\/enrollments\/[^/]+$/) && opts?.method === 'PATCH') {
      const id = route.split('/').pop();
      return API.school.enrollments.update(id, JSON.parse(opts.body));
    }
    if (route.match(/^\/school\/enrollments\/[^/]+$/) && opts?.method === 'DELETE') {
      return API.school.enrollments.remove(route.split('/').pop());
    }
    if (route.match(/^\/school\/enrollments\/[^/]+\/transfer$/) && opts?.method === 'POST') {
      const id = route.split('/')[3];
      return API.school.enrollments.transfer(id, JSON.parse(opts.body));
    }
    if (route.match(/^\/school\/teacher-assignments\/[^/]+\/swap$/) && opts?.method === 'POST') {
      const id = route.split('/')[3];
      return API.school.teacherAssignments.swap(id, JSON.parse(opts.body).otherAssignmentId);
    }
    if (route.match(/^\/school\/teacher-assignments\/[^/]+$/) && opts?.method === 'PATCH') {
      return API.school.teacherAssignments.update(route.split('/').pop(), JSON.parse(opts.body));
    }
    if (route.match(/^\/school\/teacher-assignments\/[^/]+$/) && opts?.method === 'DELETE') {
      return API.school.teacherAssignments.remove(route.split('/').pop());
    }
    if (route.startsWith('/users')) {
      const params = Object.fromEntries(new URLSearchParams(q));
      return API.users.list(params);
    }
    const fn = map[route];
    if (!fn) throw new Error('Unknown path: ' + path);
    return fn();
  }

  function showAlert(elId, msg, type, opts = {}) {
    const el = document.getElementById(elId);
    const text = msg == null ? '' : String(msg);
    if (el) {
      el.style.display = 'block';
      el.className = 'login-msg show ' + (type === 'error' ? 'login-msg-error' : 'login-msg-success');
      el.replaceChildren();
      const icon = document.createElement('i');
      icon.className = `ti ${type === 'error' ? 'ti-alert-circle' : 'ti-check'}`;
      const span = document.createElement('span');
      span.textContent = text;
      el.append(icon, document.createTextNode(' '), span);
      if (!opts.sticky) {
        setTimeout(() => { if (el.isConnected) el.style.display = 'none'; }, 6000);
      }
    }
    // Always toast — page alerts sit under open modals (z-index) so Save felt "dead".
    try {
      if (window.BLS?.toast) BLS.toast(text || (type === 'error' ? 'Error' : 'Done'), type === 'error' ? 'error' : 'success');
    } catch (_) { /* ignore */ }
  }

  function setBusy(btn, on, label) {
    if (!btn) return;
    if (on) {
      if (!btn.dataset.label) btn.dataset.label = btn.innerHTML;
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      btn.innerHTML = label || '<span class="login-spinner"></span> Saving…';
    } else {
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
      if (btn.dataset.label) btn.innerHTML = btn.dataset.label;
    }
  }

  function showNewStudentCredentials(credentials) {
    const box = document.getElementById('new-student-credentials');
    const body = document.getElementById('new-student-credentials-body');
    if (!box || !body || !credentials?.student) return;
    const c = credentials.student;
    const lines = [
      'Save these login details now (shown once):',
      `Student email: ${c.email || ''}`,
      `Student username: ${c.username || ''}`,
      `Student code: ${c.studentCode || ''}`,
      `Student password: ${c.password || ''}`,
    ];
    if (credentials.parent) {
      const p = credentials.parent;
      lines.push('', `Parent email: ${p.email || ''}`, `Parent username: ${p.username || ''}`, `Parent password: ${p.password || ''}`);
    }
    body.textContent = lines.join('\n');
    box.style.display = 'block';
  }

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function fillSelect(sel, items, valueKey, labelFn, placeholder) {
    sel.innerHTML = `<option value="">${placeholder}</option>` +
      items.map((it) => `<option value="${esc(it[valueKey])}">${labelFn(it)}</option>`).join('');
  }

  const AdminEnrollment = {
    students: [],
    courses: [],
    terms: [],
    selectedId: null,
    stuClassPicker: null,

    async init() {
      if (!BLSAuth.isAuthenticated || BLSAuth.currentUser?.role !== 'admin') {
        location.href = '04_admin_login.html';
        return;
      }
      if (window.BLSClassLevels) {
        this.stuClassPicker = BLSClassLevels.mountClassPicker(
          document.getElementById('new-stu-class-picker'),
          { levelId: 'new-stu-level', sectionId: 'new-stu-section' }
        );
      }
      document.getElementById('enroll-date').value = new Date().toISOString().slice(0, 10);
      this.wire();
      try {
        await this.loadMeta();
        await this.loadStudents();
      } catch (err) {
        showAlert('enroll-alert', err.message || 'Failed to load enrollment data', 'error');
      }
    },

    async loadMeta() {
      const [terms, courses] = await Promise.all([
        API.school.terms.list(),
        API.school.courses.list(),
      ]);
      this.terms = terms.terms || [];
      this.courses = courses.courses || [];
      fillSelect(document.getElementById('enroll-term'), this.terms, 'id',
        (t) => `${t.academicYear} — ${t.termName}`, '— Select term —');
      fillSelect(document.getElementById('enroll-course'), this.courses, 'id',
        (c) => `${c.name} (${c.grade || ''})`, '— Select class —');
      fillSelect(document.getElementById('transfer-term'), this.terms, 'id',
        (t) => `${t.academicYear} — ${t.termName}`, '— Term —');
      fillSelect(document.getElementById('transfer-course'), this.courses, 'id',
        (c) => c.name, '— Class —');
    },

    async loadStudents(search) {
      const params = { role: 'student', limit: 1000 };
      const q = String(search || '').trim();
      if (q) params.search = q;
      const { users } = await API.users.list(params);
      this.students = users || [];
      const sel = document.getElementById('stu-select');
      fillSelect(sel, this.students, 'id',
        (u) => `${u.fullName} (${u.studentCode || u.email || ''})`, '— Select student —');
    },

    wire() {
      let searchTimer = null;
      document.getElementById('stu-search').addEventListener('input', (e) => {
        const q = e.target.value.toLowerCase();
        const sel = document.getElementById('stu-select');
        Array.from(sel.options).forEach((opt, i) => {
          if (i === 0) return;
          const u = this.students.find((s) => s.id === opt.value);
          const show = !q || [u?.fullName, u?.studentCode, u?.email].some((x) => String(x || '').toLowerCase().includes(q));
          opt.hidden = !show;
        });
        // Server search when local filter may miss students beyond the first page.
        clearTimeout(searchTimer);
        if (q.length >= 2) {
          searchTimer = setTimeout(() => {
            this.loadStudents(q).catch(() => {});
          }, 300);
        }
      });
      document.getElementById('stu-select').addEventListener('change', (e) => this.selectStudent(e.target.value));
      document.getElementById('btn-new-student').addEventListener('click', () => BLS.openModal('modal-new-student'));
      document.getElementById('btn-save-student').addEventListener('click', () => this.createStudent());
      document.getElementById('btn-enroll').addEventListener('click', () => this.enroll());
      document.getElementById('btn-confirm-transfer').addEventListener('click', () => this.confirmTransfer());
      document.getElementById('btn-dismiss-credentials')?.addEventListener('click', () => {
        const box = document.getElementById('new-student-credentials');
        if (box) box.style.display = 'none';
      });
      document.getElementById('btn-copy-credentials')?.addEventListener('click', async () => {
        const body = document.getElementById('new-student-credentials-body');
        if (!body?.textContent) return;
        try {
          await navigator.clipboard.writeText(body.textContent);
          showAlert('enroll-alert', 'Credentials copied.', 'success');
        } catch {
          showAlert('enroll-alert', 'Could not copy — select and copy manually.', 'error');
        }
      });
    },

    selectStudent(id) {
      this.selectedId = id || null;
      const box = document.getElementById('stu-details');
      if (!id) { box.style.display = 'none'; this.renderEnrollments([]); return; }
      const u = this.students.find((s) => s.id === id);
      if (!u) return;
      box.style.display = 'grid';
      document.getElementById('stu-name').value = u.fullName || '';
      document.getElementById('stu-code').value = u.studentCode || '';
      document.getElementById('stu-email').value = u.email || '';
      document.getElementById('stu-phone').value = u.phone || '';
      document.getElementById('stu-grade').value = u.metadata?.grade || '';
      document.getElementById('stu-status').value = u.status || '';
      this.loadEnrollments();
    },

    async loadEnrollments() {
      if (!this.selectedId) return;
      const { enrollments } = await API.school.enrollments.list({ studentId: this.selectedId });
      this.renderEnrollments(enrollments || []);
    },

    renderEnrollments(rows) {
      const tbody = document.querySelector('#enrollments-table tbody');
      if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="5" style="padding:20px;color:#888;">No enrollments yet.</td></tr>';
        return;
      }
      tbody.innerHTML = rows.map((e) => `
        <tr>
          <td><strong>${esc(e.courseName)}</strong></td>
          <td>${esc(e.academicYear || '')} ${esc(e.termName || '')}</td>
          <td>${esc(e.enrolledAt || '')}</td>
          <td><span class="status-badge">${esc(e.status)}</span></td>
          <td>
            <button class="action-btn" data-transfer="${e.id}" title="Transfer"><i class="ti ti-arrows-exchange"></i></button>
            <button class="action-btn" data-deact="${e.id}" title="Deactivate"><i class="ti ti-player-pause"></i></button>
            <button class="action-btn" data-del="${e.id}" title="Remove"><i class="ti ti-trash"></i></button>
          </td>
        </tr>`).join('');
      tbody.querySelectorAll('[data-transfer]').forEach((b) => b.addEventListener('click', () => {
        document.getElementById('transfer-enroll-id').value = b.getAttribute('data-transfer');
        BLS.openModal('modal-transfer');
      }));
      tbody.querySelectorAll('[data-deact]').forEach((b) => b.addEventListener('click', () =>
        this.patchEnrollment(b.getAttribute('data-deact'), { status: 'inactive' })));
      tbody.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () =>
        BLS.confirmAction('Remove this enrollment?', () => this.removeEnrollment(b.getAttribute('data-del')))));
    },

    async createStudent() {
      try {
        const cls = this.stuClassPicker?.getValue() || {};
        const body = {
          fullName: document.getElementById('new-stu-name').value.trim(),
          studentCode: document.getElementById('new-stu-code').value.trim() || undefined,
          email: document.getElementById('new-stu-email').value.trim() || undefined,
          phone: document.getElementById('new-stu-phone').value.trim() || undefined,
          gradeLevel: cls.gradeLevel,
          section: cls.section,
          password: document.getElementById('new-stu-password').value.trim() || undefined,
        };
        const parName = document.getElementById('new-par-name').value.trim();
        const parEmail = document.getElementById('new-par-email').value.trim();
        const parPhone = document.getElementById('new-par-phone')?.value.trim();
        if (!body.fullName) throw new Error('Student name is required');
        if (!body.gradeLevel || !body.section) throw new Error('Select grade level and section');
        if (parName) {
          body.parentCreate = {
            fullName: parName,
            email: parEmail || undefined,
            phone: parPhone || undefined,
          };
        }
        const res = await API.school.admin.registerStudent(body);
        BLS.closeModal('modal-new-student');
        await this.loadStudents(res.student?.studentCode || res.student?.fullName || '');
        if (res.student && !this.students.some((s) => s.id === res.student.id)) {
          this.students.unshift(res.student);
          const sel = document.getElementById('stu-select');
          fillSelect(sel, this.students, 'id',
            (u) => `${u.fullName} (${u.studentCode || u.email || ''})`, '— Select student —');
        }
        document.getElementById('stu-select').value = res.student.id;
        this.selectStudent(res.student.id);
        showNewStudentCredentials(res.credentials);
        showAlert('enroll-alert', 'Student created successfully. Save the credentials below.', 'success', { sticky: true });
      } catch (err) {
        showAlert('enroll-alert', err.message || 'Failed to create student', 'error');
      }
    },

    async enroll() {
      try {
        if (!this.selectedId) throw new Error('Select a student first');
        const courseId = document.getElementById('enroll-course').value;
        if (!courseId) throw new Error('Select a class');
        await API.school.enrollments.create({
          studentId: this.selectedId,
          courseId,
          termId: document.getElementById('enroll-term').value || undefined,
          enrolledAt: document.getElementById('enroll-date').value,
          status: document.getElementById('enroll-status').value,
        });
        showAlert('enroll-alert', 'Student enrolled successfully.', 'success');
        await this.loadEnrollments();
      } catch (err) {
        showAlert('enroll-alert', err.message || 'Enrollment failed', 'error');
      }
    },

    async patchEnrollment(id, body) {
      try {
        await API.school.enrollments.update(id, body);
        showAlert('enroll-alert', 'Enrollment updated.', 'success');
        await this.loadEnrollments();
      } catch (err) {
        showAlert('enroll-alert', err.message, 'error');
      }
    },

    async confirmTransfer() {
      const id = document.getElementById('transfer-enroll-id').value;
      try {
        await API.school.enrollments.transfer(id, {
          courseId: document.getElementById('transfer-course').value,
          termId: document.getElementById('transfer-term').value || undefined,
        });
        BLS.closeModal('modal-transfer');
        showAlert('enroll-alert', 'Student transferred.', 'success');
        await this.loadEnrollments();
      } catch (err) {
        showAlert('enroll-alert', err.message, 'error');
      }
    },

    async removeEnrollment(id) {
      await API.school.enrollments.remove(id);
      showAlert('enroll-alert', 'Enrollment removed.', 'success');
      await this.loadEnrollments();
    },
  };

  const AdminTeacherAssignment = {
    teachers: [],
    courses: [],
    terms: [],
    assignments: [],
    selectedId: null,
    teaClassPicker: null,

    async init() {
      if (!BLSAuth.isAuthenticated || BLSAuth.currentUser?.role !== 'admin') {
        location.href = '04_admin_login.html';
        return;
      }
      if (window.BLSClassLevels) {
        this.teaClassPicker = BLSClassLevels.mountClassPicker(
          document.getElementById('new-tea-class-picker'),
          { levelId: 'new-tea-level', sectionId: 'new-tea-section' }
        );
      }
      if (window.BLSSubjects) {
        BLSSubjects.fillSelect(document.getElementById('assign-subject'));
        BLSSubjects.mountChecks(document.getElementById('new-tea-subjects'));
      }
      this.wire();
      try {
        await this.loadMeta();
        await this.loadTeachers();
      } catch (err) {
        showAlert('assign-alert', err.message || 'Failed to load assignment data', 'error');
      }
    },

    async loadMeta() {
      const [terms, courses] = await Promise.all([
        API.school.terms.list(),
        API.school.courses.list(),
      ]);
      this.terms = terms.terms || [];
      this.courses = courses.courses || [];
      fillSelect(document.getElementById('assign-term'), this.terms, 'id',
        (t) => `${t.academicYear} — ${t.termName}`, '— Select term —');
      fillSelect(document.getElementById('assign-course'), this.courses, 'id',
        (c) => `${c.name} (${c.grade || ''})`, '— Select class —');
      const editCourse = document.getElementById('edit-assign-course');
      const editTerm = document.getElementById('edit-assign-term');
      if (editCourse) {
        fillSelect(editCourse, this.courses, 'id',
          (c) => `${c.name} (${c.grade || ''})`, '— Select class —');
      }
      if (editTerm) {
        fillSelect(editTerm, this.terms, 'id',
          (t) => `${t.academicYear} — ${t.termName}`, '— Select term —');
      }
      if (window.BLSSubjects && document.getElementById('edit-assign-subject')) {
        BLSSubjects.fillSelect(document.getElementById('edit-assign-subject'));
      }
    },

    async loadTeachers() {
      const { users } = await API.users.list({ role: 'teacher', limit: 200 });
      this.teachers = users || [];
      fillSelect(document.getElementById('tea-select'), this.teachers, 'id',
        (u) => {
          if (window.BLSSubjects?.formatTeacherLabel) return BLSSubjects.formatTeacherLabel(u) || u.fullName || '—';
          const name = u.fullName || u.name || '';
          const list = (u.subjects || []).filter((s) => s && s !== 'undefined' && s !== 'null');
          return list.length ? `${name} (${list.join(', ')})` : (name || '—');
        },
        '— Select teacher —');
    },

    wire() {
      document.getElementById('tea-search').addEventListener('input', (e) => {
        const q = e.target.value.toLowerCase();
        const sel = document.getElementById('tea-select');
        Array.from(sel.options).forEach((opt, i) => {
          if (i === 0) return;
          const u = this.teachers.find((t) => t.id === opt.value);
          const show = !q || [u.fullName, u.email].some((x) => String(x || '').toLowerCase().includes(q));
          opt.hidden = !show;
        });
      });
      document.getElementById('tea-select').addEventListener('change', (e) => this.selectTeacher(e.target.value));
      document.getElementById('btn-new-teacher').addEventListener('click', () => BLS.openModal('modal-new-teacher'));
      document.getElementById('btn-save-teacher').addEventListener('click', () => this.createTeacher());
      document.getElementById('btn-assign').addEventListener('click', () => this.assign());
      document.getElementById('assign-course').addEventListener('change', () => this.checkConflicts());
      document.getElementById('btn-save-edit-assignment')?.addEventListener('click', () => this.saveEdit());
      document.getElementById('btn-swap-assignment')?.addEventListener('click', () => this.saveSwap());
    },

    selectTeacher(id) {
      this.selectedId = id || null;
      const box = document.getElementById('tea-details');
      if (!id) { box.style.display = 'none'; this.renderAssignments([]); return; }
      const u = this.teachers.find((t) => t.id === id);
      if (!u) return;
      box.style.display = 'grid';
      document.getElementById('tea-name').value = u.fullName || '';
      document.getElementById('tea-email').value = u.email || '';
      document.getElementById('tea-phone').value = u.phone || '';
      document.getElementById('tea-emp').value = u.metadata?.employeeCode || '';
      document.getElementById('tea-subjects').value = (u.metadata?.subjects || []).join(', ');
      document.getElementById('tea-status').value = u.status || '';
      if (u.status && u.status !== 'active') {
        showAlert('assign-alert', 'This teacher account is inactive. Activate the teacher first, then you can assign or change classes.', 'error');
      }
      this.loadAssignments();
    },

    async loadAssignments() {
      if (!this.selectedId) return;
      const { assignments } = await API.school.teacherAssignments.list({ teacherId: this.selectedId });
      this.renderAssignments(assignments || []);
    },

    renderAssignments(rows) {
      this.assignments = rows || [];
      const tbody = document.querySelector('#assignments-table tbody');
      if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="7" style="padding:20px;color:#888;">No assignments yet.</td></tr>';
        return;
      }
      tbody.innerHTML = rows.map((a) => {
        const active = a.status === 'active';
        const badgeStyle = active
          ? ''
          : 'style="background:rgba(226,75,74,.16);color:#c44"';
        const toggle = active
          ? `<button class="action-btn" data-deact="${a.id}" title="Deactivate / إيقاف"><i class="ti ti-player-pause"></i></button>`
          : `<button class="action-btn" data-act="${a.id}" title="Activate / تفعيل"><i class="ti ti-player-play"></i></button>`;
        return `
        <tr>
          <td><strong>${esc(a.courseName)}</strong></td>
          <td>${esc(a.subject || '')}</td>
          <td>${esc(a.role)}</td>
          <td>${esc(a.academicYear || '')} ${esc(a.termName || '')}</td>
          <td style="font-size:11px;">${esc(a.scheduleSummary || '—')}</td>
          <td><span class="status-badge" ${badgeStyle}>${esc(a.status)}</span></td>
          <td>
            <button class="action-btn" data-edit="${a.id}" title="Change / swap class — تغيير الفصل"><i class="ti ti-exchange"></i></button>
            ${toggle}
            <button class="action-btn" data-del="${a.id}" title="Remove"><i class="ti ti-trash"></i></button>
          </td>
        </tr>`;
      }).join('');
      tbody.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () =>
        this.openEdit(b.getAttribute('data-edit'))));
      tbody.querySelectorAll('[data-deact]').forEach((b) => b.addEventListener('click', () =>
        this.patchAssignment(b.getAttribute('data-deact'), { status: 'inactive' })));
      tbody.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () =>
        this.patchAssignment(b.getAttribute('data-act'), { status: 'active' })));
      tbody.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () =>
        BLS.confirmAction('Remove this assignment?', () => this.removeAssignment(b.getAttribute('data-del')))));
    },

    openEdit(id) {
      const a = this.assignments.find((x) => x.id === id);
      if (!a) return;
      const alertEl = document.getElementById('edit-assign-alert');
      if (alertEl) { alertEl.style.display = 'none'; alertEl.replaceChildren(); }
      document.getElementById('edit-assign-id').value = a.id;
      document.getElementById('edit-assign-course').value = a.courseId || '';
      document.getElementById('edit-assign-term').value = a.termId || '';
      document.getElementById('edit-assign-role').value = a.role || 'primary';
      const subj = document.getElementById('edit-assign-subject');
      if (subj) {
        if (a.subject && ![...subj.options].some((o) => o.value === a.subject)) {
          const opt = document.createElement('option');
          opt.value = a.subject;
          opt.textContent = a.subject;
          subj.appendChild(opt);
        }
        subj.value = a.subject || '';
      }
      const swapSel = document.getElementById('edit-assign-swap');
      const others = this.assignments.filter((x) => x.id !== a.id);
      swapSel.innerHTML = '<option value="">— لا، غيّر الفصل فقط / Change class only —</option>' +
        others.map((x) => `<option value="${esc(x.id)}">${esc(x.courseName)} — ${esc(x.subject || '')} (${esc(x.role)})</option>`).join('');
      BLS.openModal('modal-edit-assignment');
    },

    async saveEdit() {
      const btn = document.getElementById('btn-save-edit-assignment');
      const modalAlert = 'edit-assign-alert';
      try {
        const id = document.getElementById('edit-assign-id')?.value;
        const swapWith = document.getElementById('edit-assign-swap')?.value;
        if (swapWith) return this.saveSwap();
        const courseId = document.getElementById('edit-assign-course')?.value;
        const subjectEl = document.getElementById('edit-assign-subject');
        const subject = (subjectEl?.value || '').trim() || null;
        if (!id) throw new Error('Assignment not found');
        if (!courseId) throw new Error('Select a class / اختر الفصل');
        setBusy(btn, true);
        showAlert(modalAlert, 'Saving class change… جاري الحفظ', 'success', { sticky: true });
        await API.school.teacherAssignments.update(id, {
          courseId,
          termId: document.getElementById('edit-assign-term')?.value || null,
          subject,
          role: document.getElementById('edit-assign-role')?.value || 'primary',
        });
        BLS.closeModal('modal-edit-assignment');
        showAlert('assign-alert', 'Class updated for this teacher. تم تغيير الفصل.', 'success');
        await this.loadAssignments();
      } catch (err) {
        showAlert(modalAlert, err.message || 'Failed to change class', 'error', { sticky: true });
        showAlert('assign-alert', err.message || 'Failed to change class', 'error');
      } finally {
        setBusy(btn, false);
      }
    },

    async saveSwap() {
      const btn = document.getElementById('btn-swap-assignment');
      const modalAlert = 'edit-assign-alert';
      try {
        const id = document.getElementById('edit-assign-id')?.value;
        const otherId = document.getElementById('edit-assign-swap')?.value;
        if (!id) throw new Error('Assignment not found');
        if (!otherId) throw new Error('Pick another assignment to swap with, or use Save to change the class');
        setBusy(btn, true);
        showAlert(modalAlert, 'Swapping… جاري التبديل', 'success', { sticky: true });
        await API.school.teacherAssignments.swap(id, otherId);
        BLS.closeModal('modal-edit-assignment');
        showAlert('assign-alert', 'Classes swapped. تم التبديل.', 'success');
        await this.loadAssignments();
      } catch (err) {
        showAlert(modalAlert, err.message || 'Swap failed', 'error', { sticky: true });
        showAlert('assign-alert', err.message || 'Swap failed', 'error');
      } finally {
        setBusy(btn, false);
      }
    },

    async createTeacher() {
      try {
        const cls = this.teaClassPicker?.getValue() || {};
        const subjects = window.BLSSubjects
          ? BLSSubjects.selectedChecks(document.getElementById('new-tea-subjects'))
          : [];
        const body = {
          fullName: document.getElementById('new-tea-name').value.trim(),
          email: document.getElementById('new-tea-email').value.trim() || undefined,
          phone: document.getElementById('new-tea-phone').value.trim() || undefined,
          employeeCode: document.getElementById('new-tea-emp').value.trim() || undefined,
          subjects,
          gradeLevel: cls.gradeLevel,
          section: cls.section,
          password: document.getElementById('new-tea-password').value || undefined,
        };
        if (!body.fullName) throw new Error('Teacher name is required');
        if (!body.subjects.length) throw new Error('Subject is required');
        if (!body.gradeLevel || !body.section) throw new Error('Select grade level and section');
        const res = await API.school.admin.registerTeacher(body);
        BLS.closeModal('modal-new-teacher');
        if (res.credentials) {
          document.getElementById('credentials-hint').style.display = 'block';
          document.getElementById('credentials-hint').textContent =
            `Credentials: ${res.credentials.email} / ${res.credentials.password}`;
        }
        await this.loadTeachers();
        document.getElementById('tea-select').value = res.teacher.id;
        this.selectTeacher(res.teacher.id);
        showAlert('assign-alert', 'Teacher created successfully.', 'success');
      } catch (err) {
        showAlert('assign-alert', err.message || 'Failed to create teacher', 'error');
      }
    },

    async checkConflicts() {
      const courseId = document.getElementById('assign-course').value;
      const box = document.getElementById('conflict-box');
      if (!this.selectedId || !courseId) { box.style.display = 'none'; return; }
      try {
        const data = await API.school.teacherAssignments.conflicts({ teacherId: this.selectedId, courseId });
        if (data.hasConflicts && data.conflicts.length) {
          box.style.display = 'block';
          box.innerHTML = '<strong>Schedule conflicts detected:</strong><ul>' +
            data.conflicts.map((c) => `<li>${esc(c.conflictingCourse)} — day ${c.dayOfWeek} ${c.startTime}-${c.endTime}</li>`).join('') +
            '</ul>';
        } else {
          box.style.display = 'none';
        }
      } catch (_) {
        box.style.display = 'none';
      }
    },

    async assign() {
      try {
        if (!this.selectedId) throw new Error('Select a teacher first');
        const courseId = document.getElementById('assign-course').value;
        if (!courseId) throw new Error('Select a class');
        const res = await API.school.teacherAssignments.create({
          teacherId: this.selectedId,
          courseId,
          termId: document.getElementById('assign-term').value || undefined,
          subject: document.getElementById('assign-subject').value.trim() || undefined,
          role: document.getElementById('assign-role').value,
        });
        if (res.hasConflicts) {
          showAlert('assign-alert', 'Assigned with schedule conflicts — review schedule.', 'error');
        } else if (res.reactivated) {
          showAlert('assign-alert', 'Assignment reactivated (was inactive).', 'success');
        } else {
          showAlert('assign-alert', 'Teacher assigned successfully.', 'success');
        }
        await this.loadAssignments();
      } catch (err) {
        showAlert('assign-alert', err.message || 'Assignment failed', 'error');
      }
    },

    async patchAssignment(id, body) {
      try {
        await API.school.teacherAssignments.update(id, body);
        const msg = body.status === 'active'
          ? 'Assignment activated.'
          : body.status === 'inactive'
            ? 'Assignment deactivated.'
            : 'Assignment updated.';
        showAlert('assign-alert', msg, 'success');
        await this.loadAssignments();
      } catch (err) {
        showAlert('assign-alert', err.message || 'Update failed', 'error');
      }
    },

    async removeAssignment(id) {
      try {
        await API.school.teacherAssignments.remove(id);
        showAlert('assign-alert', 'Assignment removed.', 'success');
        await this.loadAssignments();
      } catch (err) {
        showAlert('assign-alert', err.message || 'Remove failed', 'error');
      }
    },
  };

  window.AdminEnrollment = AdminEnrollment;
  window.AdminTeacherAssignment = AdminTeacherAssignment;
})();
