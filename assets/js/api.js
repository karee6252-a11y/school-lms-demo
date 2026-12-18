/* Bristol Language School — Frontend API service layer
 * A thin, typed-ish wrapper over BLSAuth.apiFetch so pages never build URLs or
 * parse responses by hand. Automatically attaches the JWT and refreshes on 401.
 *
 * Requires assets/js/auth-api.js to be loaded first.
 *
 * Example (in a dashboard page):
 *   const { user, stats } = await API.dashboard.get();
 *   const { users } = await API.users.list({ role: 'student', search: 'ahmed' });
 */
(function () {
  if (typeof BLSAuth === 'undefined') {
    console.warn('[API] auth-api.js must be loaded before api.js');
  }

  async function request(path, options = {}) {
    const res = await BLSAuth.apiFetch(path, options);
    let data = null;
    try { data = await res.json(); } catch { /* empty body */ }
    if (!res.ok) {
      const err = new Error((data && data.error) || `Request failed (${res.status})`);
      err.status = res.status;
      err.details = data && data.details;
      throw err;
    }
    return data;
  }

  const toQuery = (params = {}) => {
    const q = Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join('&');
    return q ? `?${q}` : '';
  };

  async function parseUpload(res) {
    let data = null;
    try { data = await res.json(); } catch { /* empty */ }
    if (!res.ok) {
      const err = new Error((data && data.error) || `Upload failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  const API = {
    request,

    dashboard: {
      get: () => request('/dashboard'),
    },

    auth: {
      me: () => request('/auth/me'),
      updateProfile: (body) => request('/auth/profile', { method: 'PATCH', body: JSON.stringify(body) }),
    },

    users: {
      list: (params) => request(`/users${toQuery(params)}`),
      get: (id) => request(`/users/${id}`),
      create: (body) => request('/users', { method: 'POST', body: JSON.stringify(body) }),
      update: (id, body) => request(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
      remove: (id) => request(`/users/${id}`, { method: 'DELETE' }),
      resetPassword: (id, body) => request(`/users/${id}/reset-password`, { method: 'POST', body: JSON.stringify(body) }),
      uploadAvatar: async (id, file, onProgress) => {
        const fd = new FormData();
        fd.append('file', file);
        return parseUpload(await BLSAuth.apiUpload(`/users/${id}/avatar`, fd, { onProgress }));
      },
    },

    lessons: {
      list: (params) => request(`/lessons${toQuery(params)}`),
      /** Fetch every authorized lesson page (limit 100) — for materials UIs that need complete folders. */
      listAll: async (params = {}) => {
        const out = [];
        let offset = 0;
        const limit = 100;
        for (let guard = 0; guard < 100; guard += 1) {
          const res = await request(`/lessons${toQuery({ ...params, limit, offset })}`);
          const batch = res.lessons || [];
          out.push(...batch);
          const total = typeof res.total === 'number' ? res.total : out.length;
          offset += batch.length;
          if (!batch.length || batch.length < limit || out.length >= total) {
            return { lessons: out, total, limit, offset: 0 };
          }
        }
        return { lessons: out, total: out.length, limit, offset: 0 };
      },
      create: (body) => request('/lessons', { method: 'POST', body: JSON.stringify(body) }),
      // Upload a document or image (PDF/Word/PPT/PNG/JPG/...). `fields` = { title, subject, description }.
      upload: async (file, fields = {}, onProgress) => {
        const fd = new FormData();
        fd.append('file', file);
        Object.entries(fields).forEach(([k, v]) => {
          if (v === undefined || v === null || v === '') return;
          fd.append(k, Array.isArray(v) ? v.join(',') : v);
        });
        return parseUpload(await BLSAuth.apiUpload('/lessons/upload', fd, { onProgress }));
      },
      remove: (id) => request(`/lessons/${id}`, { method: 'DELETE' }),
      view: (id) => request(`/lessons/${id}/view`, { method: 'POST' }),
    },

    gallery: {
      list: (params) => request(`/gallery${toQuery(params)}`),
      upload: async (file, fields = {}, onProgress) => {
        const fd = new FormData();
        fd.append('file', file);
        Object.entries(fields).forEach(([key, value]) => {
          if (value == null || value === '') return;
          fd.append(key, Array.isArray(value) ? value.join(',') : String(value));
        });
        return parseUpload(await BLSAuth.apiUpload('/gallery/upload', fd, { onProgress }));
      },
      mediaUrl: async (id, inline = true) => {
        const data = await request(`/gallery/${encodeURIComponent(id)}/download-token`);
        const suffix = inline ? '&inline=1' : '';
        return `${BLSAuth.API_BASE}/gallery/${encodeURIComponent(id)}/download?dt=${encodeURIComponent(data.token)}${suffix}`;
      },
      remove: (id) => request(`/gallery/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    },

    points: {
      leaderboard: (params) => request(`/points/leaderboard${toQuery(params)}`),
      me: () => request('/points/me'),
      rules: () => request('/points/rules'),
      tiers: () => request('/points/tiers'),
      adminSearch: (params) => request(`/points/admin/students${toQuery(params)}`),
      adminGet: (id) => request(`/points/admin/students/${id}`),
      adminAdjust: (id, body) => request(`/points/admin/students/${id}/adjust`, { method: 'POST', body: JSON.stringify(body) }),
      adminSet: (id, body) => request(`/points/admin/students/${id}/set`, { method: 'POST', body: JSON.stringify(body) }),
      adminReset: (id) => request(`/points/admin/students/${id}/reset`, { method: 'POST', body: JSON.stringify({ confirm: true }) }),
      adminRevokeLogin: (id) => request(`/points/admin/students/${id}/revoke-login`, { method: 'POST', body: JSON.stringify({}) }),
      adminSearchTeachers: (params) => request(`/points/admin/teachers${toQuery(params)}`),
      adminGetTeacher: (id) => request(`/points/admin/teachers/${id}`),
      adminAdjustTeacher: (id, body) => request(`/points/admin/teachers/${id}/adjust`, { method: 'POST', body: JSON.stringify(body) }),
      adminSetTeacher: (id, body) => request(`/points/admin/teachers/${id}/set`, { method: 'POST', body: JSON.stringify(body) }),
      adminResetTeacher: (id) => request(`/points/admin/teachers/${id}/reset`, { method: 'POST', body: JSON.stringify({ confirm: true }) }),
      adminRevokeTeacherLogin: (id) => request(`/points/admin/teachers/${id}/revoke-login`, { method: 'POST', body: JSON.stringify({}) }),
    },

    notifications: {
      list: (params) => request(`/notifications${toQuery(params)}`),
      read: (notificationId) =>
        request('/notifications/read', {
          method: 'POST',
          body: JSON.stringify(notificationId ? { notificationId } : {}),
        }),
      listAnnouncements: (params) => request(`/notifications/announcements${toQuery(params)}`),
      createAnnouncement: async ({ title, body, file, grade } = {}) => {
        if (file && window.BLSAuth?.apiUpload) {
          const fd = new FormData();
          fd.append('title', title || '');
          fd.append('body', body || '');
          if (grade) fd.append('grade', grade);
          fd.append('file', file);
          return parseUpload(await BLSAuth.apiUpload('/notifications/announcements', fd));
        }
        return request('/notifications/announcements', {
          method: 'POST',
          body: JSON.stringify({ title, body, grade: grade || undefined }),
        });
      },
    },

    announcements: {
      list: (params) => request(`/notifications/announcements${toQuery(params)}`),
      create: async ({ title, body, file, files, grade, grades } = {}) => {
        const gradeVal = grades || grade;
        const gradeStr = Array.isArray(gradeVal) ? gradeVal.join(',') : gradeVal;
        const list = files && files.length ? [...files] : (file ? [file] : []);
        if (list.length && window.BLSAuth?.apiUpload) {
          const fd = new FormData();
          fd.append('title', title || '');
          fd.append('body', body || '');
          if (gradeStr) fd.append('grades', gradeStr);
          list.forEach((f) => fd.append('files', f));
          return parseUpload(await BLSAuth.apiUpload('/notifications/announcements', fd));
        }
        return request('/notifications/announcements', {
          method: 'POST',
          body: JSON.stringify({ title, body, grades: gradeStr || undefined }),
        });
      },
      update: async (id, { title, body, file, clearAttachment, onProgress } = {}) => {
        if (file && window.BLSAuth?.apiUpload) {
          const fd = new FormData();
          if (title != null) fd.append('title', title);
          if (body != null) fd.append('body', body);
          if (clearAttachment) fd.append('clearAttachment', 'true');
          fd.append('file', file);
          return parseUpload(await BLSAuth.apiUpload(`/notifications/announcements/${id}`, fd, {
            method: 'PATCH',
            onProgress,
          }));
        }
        return request(`/notifications/announcements/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title,
            body,
            clearAttachment: clearAttachment || undefined,
          }),
        });
      },
      remove: (id) => request(`/notifications/announcements/${id}`, { method: 'DELETE' }),
    },

    quickRegister: {
      studentParent: (body) =>
        request('/quick-register', { method: 'POST', body: JSON.stringify(body) }),
      teacher: (body) =>
        request('/quick-register/teacher', { method: 'POST', body: JSON.stringify(body) }),
    },

    school: {
      navCounts: (() => {
        let inflight = null;
        let cached = null;
        let cachedAt = 0;
        const TTL_MS = 2500;
        return (opts = {}) => {
          const force = !!(opts && opts.force);
          if (!force && cached && (Date.now() - cachedAt) < TTL_MS) {
            return Promise.resolve(cached);
          }
          if (inflight) return inflight;
          inflight = request('/school/nav-counts')
            .then((c) => {
              cached = c;
              cachedAt = Date.now();
              return c;
            })
            .finally(() => { inflight = null; });
          return inflight;
        };
      })(),
      courses: { list: () => request('/school/courses'), create: (b) => request('/school/courses', { method: 'POST', body: JSON.stringify(b) }), remove: (id) => request(`/school/courses/${id}`, { method: 'DELETE' }) },
      terms: { list: () => request('/school/terms'), create: (b) => request('/school/terms', { method: 'POST', body: JSON.stringify(b) }) },
      enrollments: {
        list: (p) => request(`/school/enrollments${toQuery(p)}`),
        create: (b) => request('/school/enrollments', { method: 'POST', body: JSON.stringify(b) }),
        update: (id, b) => request(`/school/enrollments/${id}`, { method: 'PATCH', body: JSON.stringify(b) }),
        transfer: (id, b) => request(`/school/enrollments/${id}/transfer`, { method: 'POST', body: JSON.stringify(b) }),
        remove: (id) => request(`/school/enrollments/${id}`, { method: 'DELETE' }),
      },
      teacherAssignments: {
        list: (p) => request(`/school/teacher-assignments${toQuery(p)}`),
        conflicts: (p) => request(`/school/teacher-assignments/conflicts${toQuery(p)}`),
        create: (b) => request('/school/teacher-assignments', { method: 'POST', body: JSON.stringify(b) }),
        update: (id, b) => request(`/school/teacher-assignments/${id}`, { method: 'PATCH', body: JSON.stringify(b) }),
        swap: (id, otherAssignmentId) => request(`/school/teacher-assignments/${id}/swap`, {
          method: 'POST',
          body: JSON.stringify({ otherAssignmentId }),
        }),
        remove: (id) => request(`/school/teacher-assignments/${id}`, { method: 'DELETE' }),
      },
      myClasses: (p) => request(`/school/my-classes${toQuery(p)}`),
      mySubjects: (p) => request(`/school/my-subjects${toQuery(p)}`),
      subjects: { list: () => request('/school/subjects') },
      language: {
        get: () => request('/school/language-config'),
        set: (b) => request('/school/language-config', { method: 'PUT', body: JSON.stringify(b) }),
        validate: (b) => request('/school/language-config/validate', { method: 'POST', body: JSON.stringify(b) }),
      },
      admin: {
        registerStudent: (b) => request('/school/admin/students', { method: 'POST', body: JSON.stringify(b) }),
        registerTeacher: (b) => request('/school/admin/teachers', { method: 'POST', body: JSON.stringify(b) }),
        registerHod: (b) => request('/school/admin/hods', { method: 'POST', body: JSON.stringify(b) }),
        importHods: (b) => request('/school/admin/hods/import', { method: 'POST', body: JSON.stringify(b) }),
        parentMergePreview: (b) => request('/school/admin/parent-account-merge/preview', { method: 'POST', body: JSON.stringify(b) }),
        parentMergeConfirm: (b) => request('/school/admin/parent-account-merge', { method: 'POST', body: JSON.stringify(b) }),
      },
      classLevels: { list: () => request('/school/class-levels') },
      assignments: {
        list: (p) => request(`/school/assignments${toQuery(p)}`),
        get: (id, p) => request(`/school/assignments/${id}${toQuery(p)}`),
        create: (b) => request('/school/assignments', { method: 'POST', body: JSON.stringify(b) }),
        createWithFile: async (file, fields = {}, onProgress) => {
          return API.school.assignments.createWithFiles(file ? [file] : [], fields, onProgress);
        },
        createWithFiles: async (files = [], fields = {}, onProgress) => {
          const list = (Array.isArray(files) ? files : [files]).filter(Boolean);
          const fd = new FormData();
          if (list.length === 1) fd.append('file', list[0]);
          else list.forEach((f) => fd.append('files', f));
          Object.entries(fields).forEach(([k, v]) => {
            if (v == null || v === '') return;
            fd.append(k, Array.isArray(v) ? v.join(',') : String(v));
          });
          return parseUpload(await BLSAuth.apiUpload('/school/assignments', fd, { onProgress }));
        },
        update: (id, b) => request(`/school/assignments/${id}`, { method: 'PATCH', body: JSON.stringify(b) }),
        updateWithFiles: async (id, files = [], fields = {}, onProgress) => {
          const list = (Array.isArray(files) ? files : [files]).filter(Boolean);
          const fd = new FormData();
          if (list.length === 1) fd.append('file', list[0]);
          else list.forEach((f) => fd.append('files', f));
          Object.entries(fields).forEach(([k, v]) => {
            if (v == null || v === '') return;
            fd.append(k, Array.isArray(v) ? v.join(',') : String(v));
          });
          return parseUpload(await BLSAuth.apiUpload(`/school/assignments/${id}`, fd, { method: 'PATCH', onProgress }));
        },
        submit: (id, b) => request(`/school/assignments/${id}/submit`, { method: 'POST', body: JSON.stringify(b) }),
        submitWithFile: async (id, fileOrFiles, fields = {}, onProgress) => {
          const list = Array.isArray(fileOrFiles)
            ? fileOrFiles.filter(Boolean)
            : (fileOrFiles ? [fileOrFiles] : []);
          const fd = new FormData();
          if (list.length === 1) fd.append('file', list[0]);
          else list.forEach((f) => fd.append('files', f));
          Object.entries(fields).forEach(([k, v]) => {
            if (v != null && v !== '') fd.append(k, String(v));
          });
          return parseUpload(await BLSAuth.apiUpload(`/school/assignments/${id}/submit`, fd, { onProgress }));
        },
        submitWithFiles: async (id, files, fields = {}, onProgress) => {
          return API.school.assignments.submitWithFile(id, files, fields, onProgress);
        },
        submissions: (id) => request(`/school/assignments/${id}/submissions`),
        grade: (id, b) => request(`/school/submissions/${id}/grade`, { method: 'PATCH', body: JSON.stringify(b) }),
        remove: (id) => request(`/school/assignments/${id}`, { method: 'DELETE' }),
      },
      exams: {
        list: () => request('/school/exams'),
        get: (id) => request(`/school/exams/${id}`),
        create: (b) => request('/school/exams', { method: 'POST', body: JSON.stringify(b) }),
        setQuestions: (id, b) => request(`/school/exams/${id}/questions`, { method: 'PUT', body: JSON.stringify(b) }),
        publish: (id) => request(`/school/exams/${id}/publish`, { method: 'POST' }),
        schedule: (id, b) => request(`/school/exams/${id}/schedule`, { method: 'POST', body: JSON.stringify(b || {}) }),
        cancelSchedule: (id) => request(`/school/exams/${id}/cancel-schedule`, { method: 'POST' }),
        submit: (id, b) => request(`/school/exams/${id}/submit`, { method: 'POST', body: JSON.stringify(b) }),
        attempts: (id) => request(`/school/exams/${id}/attempts`),
        reopenAttempt: (examId, attemptId, b) => request(`/school/exams/${examId}/attempts/${attemptId}/reopen`, { method: 'POST', body: JSON.stringify(b || {}) }),
        targetPreview: (b) => request('/school/exams/target-preview', { method: 'POST', body: JSON.stringify(b || {}) }),
        targetStudents: (p) => request(`/school/exams/target-students${toQuery(p)}`),
        gradeAttempt: (attemptId, b) => request(`/school/exam-attempts/${attemptId}/grade`, { method: 'PATCH', body: JSON.stringify(b) }),
        remove: (id) => request(`/school/exams/${id}`, { method: 'DELETE' }),
        uploadAsset: async (file, onProgress) => {
          const fd = new FormData();
          fd.append('file', file);
          return parseUpload(await BLSAuth.apiUpload('/school/exams/assets', fd, { onProgress }));
        },
      },
      questionBank: {
        list: (p) => request(`/school/question-bank${toQuery(p)}`),
        create: (b) => request('/school/question-bank', { method: 'POST', body: JSON.stringify(b) }),
        update: (id, b) => request(`/school/question-bank/${id}`, { method: 'PATCH', body: JSON.stringify(b) }),
        remove: (id) => request(`/school/question-bank/${id}`, { method: 'DELETE' }),
        import: (ids) => request('/school/question-bank/import', { method: 'POST', body: JSON.stringify({ ids }) }),
        importPdf: async (file, onProgress) => {
          const fd = new FormData();
          fd.append('file', file);
          return parseUpload(await BLSAuth.apiUpload('/school/question-bank/import-pdf', fd, { onProgress }));
        },
        parseText: (b) => request('/school/question-bank/parse-text', { method: 'POST', body: JSON.stringify(b) }),
        bulkCreate: (items) => request('/school/question-bank/bulk', { method: 'POST', body: JSON.stringify({ items }) }),
      },
      games: {
        list: () => request('/school/games'),
        get: (id) => request(`/school/games/${id}`),
        create: (b) => request('/school/games', { method: 'POST', body: JSON.stringify(b) }),
        update: (id, b) => request(`/school/games/${id}`, { method: 'PATCH', body: JSON.stringify(b) }),
        setQuestions: (id, b) => request(`/school/games/${id}/questions`, { method: 'PUT', body: JSON.stringify(b) }),
        publish: (id) => request(`/school/games/${id}/publish`, { method: 'POST' }),
        unpublish: (id) => request(`/school/games/${id}/unpublish`, { method: 'POST' }),
        plays: (id) => request(`/school/games/${id}/plays`),
        play: (id, b) => request(`/school/games/${id}/play`, { method: 'POST', body: JSON.stringify(b) }),
        remove: (id) => request(`/school/games/${id}`, { method: 'DELETE' }),
      },
      grades: { list: (p) => request(`/school/grades${toQuery(p)}`) },
      attendance: {
        list: (p) => request(`/school/attendance${toQuery(p)}`),
        summary: (p) => request(`/school/attendance/summary${toQuery(p)}`),
        record: (b) => request('/school/attendance', { method: 'POST', body: JSON.stringify(b) }),
        recordBulk: (b) => request('/school/attendance/bulk', { method: 'POST', body: JSON.stringify(b) }),
        checkinToken: (b) => request('/school/attendance/checkin-token', { method: 'POST', body: JSON.stringify(b) }),
        checkin: (b) => request('/school/attendance/checkin', { method: 'POST', body: JSON.stringify(b) }),
      },
      schedule: {
        list: () => request('/school/schedule'),
        create: (b) => request('/school/schedule', { method: 'POST', body: JSON.stringify(b) }),
        update: (id, b) => request(`/school/schedule/${id}`, { method: 'PATCH', body: JSON.stringify(b || {}) }),
        remove: (id) => request(`/school/schedule/${id}`, { method: 'DELETE' }),
        uploadImage: async (file, onProgress) => {
          const fd = new FormData();
          fd.append('file', file);
          return parseUpload(await BLSAuth.apiUpload('/school/schedule/assets', fd, { onProgress }));
        },
      },
      classLeaders: {
        list: (p) => request(`/school/class-leaders${toQuery(p)}`),
        assign: (b) => request('/school/class-leaders', { method: 'POST', body: JSON.stringify(b) }),
        remove: (id) => request(`/school/class-leaders/${id}`, { method: 'DELETE' }),
      },
      weeklyPlans: {
        list: (p) => request(`/school/weekly-plans${toQuery(p)}`),
        get: (id, p) => request(`/school/weekly-plans/${id}${toQuery(p)}`),
        upsert: async (file, fields = {}, onProgress) => {
          const fd = new FormData();
          if (file) fd.append('file', file);
          Object.entries(fields).forEach(([k, v]) => {
            if (v != null && v !== '') fd.append(k, String(v));
          });
          return parseUpload(await BLSAuth.apiUpload('/school/weekly-plans', fd, { onProgress }));
        },
        remove: (id) => request(`/school/weekly-plans/${id}`, { method: 'DELETE' }),
      },
      students: { list: (p) => request(`/school/students${toQuery(p)}`) },
      adminMessages: {
        users: (p) => request(`/school/admin/messages/users${toQuery(p)}`),
        inbox: (p) => request(`/school/admin/messages/inbox${toQuery(p)}`),
        conversations: (userId, p) => request(`/school/admin/messages/conversations/${encodeURIComponent(userId)}${toQuery(p)}`),
        thread: (p) => request(`/school/admin/messages/thread${toQuery(p)}`),
        search: (p) => request(`/school/admin/messages/search${toQuery(p)}`),
        recipientPreview: (b) => request('/school/admin/messages/recipient-preview', {
          method: 'POST',
          body: JSON.stringify(b || {}),
        }),
        send: async (fields = {}, files = [], onProgress) => {
          if (!(files || []).length) {
            return request('/school/admin/messages/send', { method: 'POST', body: JSON.stringify(fields) });
          }
          const fd = new FormData();
          files.forEach((f) => fd.append('files', f));
          Object.entries(fields).forEach(([k, v]) => {
            if (v == null || v === '') return;
            fd.append(k, Array.isArray(v) ? JSON.stringify(v) : String(v));
          });
          return parseUpload(await BLSAuth.apiUpload('/school/admin/messages/send', fd, { onProgress }));
        },
        sent: (p) => request(`/school/admin/messages/sent${toQuery(p)}`),
        sentDetail: (id, p) => request(`/school/admin/messages/sent/${encodeURIComponent(id)}${toQuery(p)}`),
      },
      messages: {
        list: (p) => request(`/school/messages${toQuery(p)}`),
        send: (b) => request('/school/messages', { method: 'POST', body: JSON.stringify(b) }),
        sendBulk: (b) => request('/school/messages/bulk', { method: 'POST', body: JSON.stringify(b) }),
        sendBulkWithFiles: async (files = [], fields = {}, onProgress) => {
          const fd = new FormData();
          (files || []).forEach((f) => fd.append('files', f));
          Object.entries(fields).forEach(([k, v]) => {
            if (v == null || v === '') return;
            fd.append(k, Array.isArray(v) ? JSON.stringify(v) : String(v));
          });
          return parseUpload(await BLSAuth.apiUpload('/school/messages/bulk', fd, { onProgress }));
        },
        edit: (id, b) => request(`/school/messages/${id}`, { method: 'PATCH', body: JSON.stringify(b) }),
        remove: (id) => request(`/school/messages/${encodeURIComponent(id)}`, { method: 'DELETE' }),
        markRead: (id) => request(`/school/messages/${id}/read`, { method: 'PATCH' }),
        markReadBatch: (ids) => request('/school/messages/read', {
          method: 'POST',
          body: JSON.stringify({ ids: ids || [] }),
        }),
        sendWithFile: async (file, fields = {}, onProgress) => {
          const fd = new FormData();
          if (file) fd.append('file', file);
          Object.entries(fields).forEach(([k, v]) => {
            if (v != null && v !== '') fd.append(k, String(v));
          });
          return parseUpload(await BLSAuth.apiUpload('/school/messages', fd, { onProgress }));
        },
        sendWithFiles: async (files, fields = {}, onProgress) => {
          const fd = new FormData();
          (files || []).forEach((f) => fd.append('files', f));
          Object.entries(fields).forEach(([k, v]) => {
            if (v != null && v !== '') fd.append(k, String(v));
          });
          return parseUpload(await BLSAuth.apiUpload('/school/messages', fd, { onProgress }));
        },
      },
      activity: () => request('/school/activity'),
      contentReview: () => request('/school/content-review'),
      passwordResetRequests: {
        list: (status) => request(`/school/password-reset-requests${toQuery({ status })}`),
        resolve: (id, body) => request(`/school/password-reset-requests/${id}/resolve`, { method: 'POST', body: JSON.stringify(body) }),
      },
      reports: {
        exportCsv: (type) => request(`/school/reports/export?type=${type}`),
        teacherEngagement: (days) => request(`/school/reports/teacher-engagement${toQuery({ days })}`),
        teacherEngagementDetail: (teacherId) => request(`/school/reports/teacher-engagement/${teacherId}`),
      },
    },
  };

  window.API = API;
})();
