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

  function showAlert(elId, msg, type) {
    const el = document.getElementById(elId);
    if (!el) return;
    el.style.display = 'block';
    el.className = 'login-msg show ' + (type === 'error' ? 'login-msg-error' : 'login-msg-success');
    el.innerHTML = `<i class="ti ti-${type === 'error' ? 'alert-circle' : 'check'}"></i> <span>${msg}</span>`;
    setTimeout(() => { el.style.display = 'none'; }, 5000);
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

    async loadStudents() {
      const { users } = await API.users.list({ role: 'student', limit: 200 });
      this.students = users || [];
      const sel = document.getElementById('stu-select');
      fillSelect(sel, this.students, 'id',
        (u) => `${u.fullName} (${u.studentCode || u.email || ''})`, '— Select student —');
    },

    wire() {
      document.getElementById('stu-search').addEventListener('input', (e) => {
        const q = e.target.value.toLowerCase();
        const sel = document.getElementById('stu-select');
        Array.from(sel.options).forEach((opt, i) => {
          if (i === 0) return;
          const u = this.students.find((s) => s.id === opt.value);
          const show = !q || [u.fullName, u.studentCode, u.email].some((x) => String(x || '').toLowerCase().includes(q));
          opt.hidden = !show;
        });
      });
      document.getElementById('stu-select').addEventListener('change', (e) => this.selectStudent(e.target.value));
      document.getElementById('btn-new-student').addEventListener('click', () => BLS.openModal('modal-new-student'));
      document.getElementById('btn-save-student').addEventListener('click', () => this.createStudent());
      document.getElementById('btn-enroll').addEventListener('click', () => this.enroll());
      document.getElementById('btn-confirm-transfer').addEventListener('click', () => this.confirmTransfer());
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
        if (!body.fullName) throw new Error('Student name is required');
        if (!body.gradeLevel || !body.section) throw new Error('Select grade level and section');
        if (parName) {
          body.parentCreate = { fullName: parName, email: parEmail || undefined };
        }
        const res = await API.school.admin.registerStudent(body);
        BLS.closeModal('modal-new-student');
        await this.loadStudents();
        document.getElementById('stu-select').value = res.student.id;
        this.selectStudent(res.student.id);
        let msg = 'Student created successfully.';
        if (res.credentials?.student) {
          const c = res.credentials.student;
          msg += ` Login: ${c.email} / ${c.password} (code: ${c.studentCode})`;
          if (res.credentials.parent) {
            const p = res.credentials.parent;
            msg += ` | Parent: ${p.email} / ${p.password}`;
          }
        }
        showAlert('enroll-alert', msg, 'success');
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
    },

    async loadTeachers() {
      const { users } = await API.users.list({ role: 'teacher', limit: 200 });
      this.teachers = users || [];
      fillSelect(document.getElementById('tea-select'), this.teachers, 'id',
        (u) => `${u.fullName} (${u.email || ''})`, '— Select teacher —');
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
      this.loadAssignments();
    },

    async loadAssignments() {
      if (!this.selectedId) return;
      const { assignments } = await API.school.teacherAssignments.list({ teacherId: this.selectedId });
      this.renderAssignments(assignments || []);
    },

    renderAssignments(rows) {
      const tbody = document.querySelector('#assignments-table tbody');
      if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="7" style="padding:20px;color:#888;">No assignments yet.</td></tr>';
        return;
      }
      tbody.innerHTML = rows.map((a) => `
        <tr>
          <td><strong>${esc(a.courseName)}</strong></td>
          <td>${esc(a.subject || '')}</td>
          <td>${esc(a.role)}</td>
          <td>${esc(a.academicYear || '')} ${esc(a.termName || '')}</td>
          <td style="font-size:11px;">${esc(a.scheduleSummary || '—')}</td>
          <td><span class="status-badge">${esc(a.status)}</span></td>
          <td>
            <button class="action-btn" data-deact="${a.id}" title="Deactivate"><i class="ti ti-player-pause"></i></button>
            <button class="action-btn" data-del="${a.id}" title="Remove"><i class="ti ti-trash"></i></button>
          </td>
        </tr>`).join('');
      tbody.querySelectorAll('[data-deact]').forEach((b) => b.addEventListener('click', () =>
        this.patchAssignment(b.getAttribute('data-deact'), { status: 'inactive' })));
      tbody.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () =>
        BLS.confirmAction('Remove this assignment?', () => this.removeAssignment(b.getAttribute('data-del')))));
    },

    async createTeacher() {
      try {
        const cls = this.teaClassPicker?.getValue() || {};
        const subjects = document.getElementById('new-tea-subjects').value.split(',').map((s) => s.trim()).filter(Boolean);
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
        } else {
          showAlert('assign-alert', 'Teacher assigned successfully.', 'success');
        }
        await this.loadAssignments();
      } catch (err) {
        showAlert('assign-alert', err.message || 'Assignment failed', 'error');
      }
    },

    async patchAssignment(id, body) {
      await API.school.teacherAssignments.update(id, body);
      showAlert('assign-alert', 'Assignment updated.', 'success');
      await this.loadAssignments();
    },

    async removeAssignment(id) {
      await API.school.teacherAssignments.remove(id);
      showAlert('assign-alert', 'Assignment removed.', 'success');
      await this.loadAssignments();
    },
  };

  window.AdminEnrollment = AdminEnrollment;
  window.AdminTeacherAssignment = AdminTeacherAssignment;
})();
