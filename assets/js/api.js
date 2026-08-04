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
      uploadAvatar: async (id, file) => {
        const fd = new FormData();
        fd.append('file', file);
        const res = await BLSAuth.apiUpload(`/users/${id}/avatar`, fd);
        let data = null;
        try { data = await res.json(); } catch { /* empty */ }
        if (!res.ok) {
          const err = new Error((data && data.error) || `Upload failed (${res.status})`);
          err.status = res.status;
          throw err;
        }
        return data;
      },
    },

    lessons: {
      list: (params) => request(`/lessons${toQuery(params)}`),
      create: (body) => request('/lessons', { method: 'POST', body: JSON.stringify(body) }),
      // Upload a document or image (PDF/Word/PPT/PNG/JPG/...). `fields` = { title, subject, description }.
      upload: async (file, fields = {}) => {
        const fd = new FormData();
        fd.append('file', file);
        Object.entries(fields).forEach(([k, v]) => {
          if (v !== undefined && v !== null && v !== '') fd.append(k, v);
        });
        const res = await BLSAuth.apiUpload('/lessons/upload', fd);
        let data = null;
        try { data = await res.json(); } catch { /* empty */ }
        if (!res.ok) {
          const err = new Error((data && data.error) || `Upload failed (${res.status})`);
          err.status = res.status;
          throw err;
        }
        return data;
      },
      remove: (id) => request(`/lessons/${id}`, { method: 'DELETE' }),
      view: (id) => request(`/lessons/${id}/view`, { method: 'POST' }),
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
    },

    notifications: {
      list: (params) => request(`/notifications${toQuery(params)}`),
      read: (notificationId) =>
        request('/notifications/read', {
          method: 'POST',
          body: JSON.stringify(notificationId ? { notificationId } : {}),
        }),
      listAnnouncements: (params) => request(`/notifications/announcements${toQuery(params)}`),
      createAnnouncement: async ({ title, body, file } = {}) => {
        if (file && window.BLSAuth?.apiUpload) {
          const fd = new FormData();
          fd.append('title', title || '');
          fd.append('body', body || '');
          fd.append('file', file);
          const res = await BLSAuth.apiUpload('/notifications/announcements', fd);
          let data = null;
          try { data = await res.json(); } catch (_) {}
          if (!res.ok) throw new Error((data && data.error) || `Request failed (${res.status})`);
          return data;
        }
        return request('/notifications/announcements', {
          method: 'POST',
          body: JSON.stringify({ title, body }),
        });
      },
    },

    announcements: {
      list: (params) => request(`/notifications/announcements${toQuery(params)}`),
      create: async ({ title, body, file } = {}) => {
        if (file && window.BLSAuth?.apiUpload) {
          const fd = new FormData();
          fd.append('title', title || '');
          fd.append('body', body || '');
          fd.append('file', file);
          const res = await BLSAuth.apiUpload('/notifications/announcements', fd);
          let data = null;
          try { data = await res.json(); } catch (_) {}
          if (!res.ok) throw new Error((data && data.error) || `Request failed (${res.status})`);
          return data;
        }
        return request('/notifications/announcements', {
          method: 'POST',
          body: JSON.stringify({ title, body }),
        });
      },
    },

    quickRegister: {
      studentParent: (body) =>
        request('/quick-register', { method: 'POST', body: JSON.stringify(body) }),
      teacher: (body) =>
        request('/quick-register/teacher', { method: 'POST', body: JSON.stringify(body) }),
    },

    school: {
      navCounts: () => request('/school/nav-counts'),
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
        remove: (id) => request(`/school/teacher-assignments/${id}`, { method: 'DELETE' }),
      },
      myClasses: (p) => request(`/school/my-classes${toQuery(p)}`),
      admin: {
        registerStudent: (b) => request('/school/admin/students', { method: 'POST', body: JSON.stringify(b) }),
        registerTeacher: (b) => request('/school/admin/teachers', { method: 'POST', body: JSON.stringify(b) }),
      },
      classLevels: { list: () => request('/school/class-levels') },
      assignments: {
        list: () => request('/school/assignments'),
        create: (b) => request('/school/assignments', { method: 'POST', body: JSON.stringify(b) }),
        createWithFile: async (file, fields = {}) => {
          const fd = new FormData();
          if (file) fd.append('file', file);
          Object.entries(fields).forEach(([k, v]) => {
            if (v != null && v !== '') fd.append(k, String(v));
          });
          const res = await BLSAuth.apiUpload('/school/assignments', fd);
          let data = null;
          try { data = await res.json(); } catch { /* empty */ }
          if (!res.ok) throw new Error((data && data.error) || `Upload failed (${res.status})`);
          return data;
        },
        submit: (id, b) => request(`/school/assignments/${id}/submit`, { method: 'POST', body: JSON.stringify(b) }),
        submitWithFile: async (id, file, fields = {}) => {
          const fd = new FormData();
          if (file) fd.append('file', file);
          Object.entries(fields).forEach(([k, v]) => {
            if (v != null && v !== '') fd.append(k, String(v));
          });
          const res = await BLSAuth.apiUpload(`/school/assignments/${id}/submit`, fd);
          let data = null;
          try { data = await res.json(); } catch { /* empty */ }
          if (!res.ok) throw new Error((data && data.error) || `Upload failed (${res.status})`);
          return data;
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
        submit: (id, b) => request(`/school/exams/${id}/submit`, { method: 'POST', body: JSON.stringify(b) }),
        attempts: (id) => request(`/school/exams/${id}/attempts`),
        gradeAttempt: (attemptId, b) => request(`/school/exam-attempts/${attemptId}/grade`, { method: 'PATCH', body: JSON.stringify(b) }),
        remove: (id) => request(`/school/exams/${id}`, { method: 'DELETE' }),
        uploadAsset: async (file) => {
          const fd = new FormData();
          fd.append('file', file);
          const res = await BLSAuth.apiUpload('/school/exams/assets', fd);
          const data = await res.json().catch(() => null);
          if (!res.ok) throw new Error((data && data.error) || 'Image upload failed');
          return data;
        },
      },
      questionBank: {
        list: (p) => request(`/school/question-bank${toQuery(p)}`),
        create: (b) => request('/school/question-bank', { method: 'POST', body: JSON.stringify(b) }),
        update: (id, b) => request(`/school/question-bank/${id}`, { method: 'PATCH', body: JSON.stringify(b) }),
        remove: (id) => request(`/school/question-bank/${id}`, { method: 'DELETE' }),
        import: (ids) => request('/school/question-bank/import', { method: 'POST', body: JSON.stringify({ ids }) }),
        importPdf: async (file) => {
          const fd = new FormData();
          fd.append('file', file);
          const res = await BLSAuth.apiUpload('/school/question-bank/import-pdf', fd);
          const data = await res.json().catch(() => null);
          if (!res.ok) throw new Error((data && data.error) || 'PDF import failed');
          return data;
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
      schedule: { list: () => request('/school/schedule'), create: (b) => request('/school/schedule', { method: 'POST', body: JSON.stringify(b) }), remove: (id) => request(`/school/schedule/${id}`, { method: 'DELETE' }) },
      students: { list: (p) => request(`/school/students${toQuery(p)}`) },
      messages: {
        list: (p) => request(`/school/messages${toQuery(p)}`),
        send: (b) => request('/school/messages', { method: 'POST', body: JSON.stringify(b) }),
        sendWithFile: async (file, fields = {}) => {
          const fd = new FormData();
          if (file) fd.append('file', file);
          Object.entries(fields).forEach(([k, v]) => {
            if (v != null && v !== '') fd.append(k, String(v));
          });
          const res = await BLSAuth.apiUpload('/school/messages', fd);
          const data = await res.json().catch(() => null);
          if (!res.ok) throw new Error((data && data.error) || 'Could not send message');
          return data;
        },
      },
      activity: () => request('/school/activity'),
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
