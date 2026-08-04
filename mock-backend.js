// ========================================
// MOCK BACKEND (demo/portfolio build)
// Intercepts every fetch() call that targets the real Node/Express API
// and answers it from an in-memory + localStorage fake dataset instead.
// No real server, no real database, no real student data — everything
// here is invented for demo purposes only.
//
// MUST load before config.js / auth-api.js / api.js on every page.
// ========================================
(function () {
  const LS_KEY = 'mockPlatformData_v1';

  function loadStore() {
    try { const raw = localStorage.getItem(LS_KEY); if (raw) return JSON.parse(raw); } catch (_) {}
    return null;
  }
  function saveStore() { try { localStorage.setItem(LS_KEY, JSON.stringify(DB)); } catch (_) {} }
  function genId(prefix) { return `${prefix || 'id'}_${Math.random().toString(36).slice(2, 10)}`; }
  function nowIso() { return new Date().toISOString(); }

  // ---------------------------------------
  // Seed data (only used the first time — after that DB lives in localStorage)
  // ---------------------------------------
  function buildSeed() {
    const users = [
      { id: 'u_admin1', role: 'admin', fullName: 'Admin Demo', identifier: 'admin@demo-school.com', email: 'admin@demo-school.com', avatarUrl: '' },
      { id: 'u_teacher1', role: 'teacher', fullName: 'أ. محمود عبد الله', identifier: 'teacher@demo-school.com', email: 'teacher@demo-school.com', subject: 'اللغة الإنجليزية', avatarUrl: '' },
      { id: 'u_teacher2', role: 'teacher', fullName: 'أ. سارة كامل', identifier: 'teacher2@demo-school.com', email: 'teacher2@demo-school.com', subject: 'الرياضيات', avatarUrl: '' },
      { id: 'u_parent1', role: 'parent', fullName: 'ولي أمر تجريبي', identifier: 'parent@demo-school.com', email: 'parent@demo-school.com', avatarUrl: '' },
      { id: 'u_student1', role: 'student', fullName: 'يوسف إبراهيم', identifier: 'student@demo-school.com', email: 'student@demo-school.com', grade: 'Grade 4', points: 1250, avatarUrl: '' },
      { id: 'u_student2', role: 'student', fullName: 'ملك عبد الله', identifier: 'student2@demo-school.com', email: 'student2@demo-school.com', grade: 'Grade 3', points: 980, avatarUrl: '' },
      { id: 'u_student3', role: 'student', fullName: 'كريم الشريف', identifier: 'student3@demo-school.com', email: 'student3@demo-school.com', grade: 'Grade 5', points: 1540, avatarUrl: '' },
    ];

    const courses = [
      { id: 'c1', name: 'اللغة الإنجليزية', grade: 'Grade 4', teacherId: 'u_teacher1' },
      { id: 'c2', name: 'الرياضيات', grade: 'Grade 4', teacherId: 'u_teacher2' },
      { id: 'c3', name: 'العلوم', grade: 'Grade 5', teacherId: 'u_teacher1' },
    ];

    const terms = [{ id: 't1', name: 'الترم الأول', active: true }, { id: 't2', name: 'الترم الثاني', active: false }];

    const classLevels = ['KG1', 'KG2', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5'].map((g, i) => ({ id: `cl${i + 1}`, name: g }));

    const enrollments = users.filter(u => u.role === 'student').map((s, i) => ({
      id: `en_${i + 1}`, studentId: s.id, studentName: s.fullName, courseId: courses[i % courses.length].id,
      courseName: courses[i % courses.length].name, grade: s.grade, status: 'active',
    }));

    const teacherAssignments = [
      { id: 'ta1', teacherId: 'u_teacher1', teacherName: 'أ. محمود عبد الله', courseId: 'c1', courseName: 'اللغة الإنجليزية', day: 'Sunday', time: '09:00' },
      { id: 'ta2', teacherId: 'u_teacher2', teacherName: 'أ. سارة كامل', courseId: 'c2', courseName: 'الرياضيات', day: 'Monday', time: '10:00' },
    ];

    const assignments = [
      { id: 'as1', title: 'واجب القواعد - الوحدة 3', courseId: 'c1', courseName: 'اللغة الإنجليزية', dueDate: nowIso(), status: 'open' },
      { id: 'as2', title: 'تمارين الكسور', courseId: 'c2', courseName: 'الرياضيات', dueDate: nowIso(), status: 'open' },
    ];
    const submissions = [
      { id: 'sub1', assignmentId: 'as1', studentId: 'u_student1', studentName: 'يوسف إبراهيم', submittedAt: nowIso(), grade: null },
    ];

    const exams = [
      { id: 'ex1', title: 'اختبار الوحدة الأولى', courseId: 'c1', courseName: 'اللغة الإنجليزية', status: 'published', questionsCount: 10 },
      { id: 'ex2', title: 'اختبار منتصف الترم', courseId: 'c2', courseName: 'الرياضيات', status: 'draft', questionsCount: 15 },
    ];
    const examAttempts = [
      { id: 'att1', examId: 'ex1', studentId: 'u_student1', studentName: 'يوسف إبراهيم', score: 8, total: 10, submittedAt: nowIso() },
    ];

    const questionBank = [
      { id: 'q1', subject: 'اللغة الإنجليزية', type: 'mcq', text: 'Choose the correct answer', difficulty: 'easy' },
      { id: 'q2', subject: 'الرياضيات', type: 'mcq', text: '٥ + ٧ = ؟', difficulty: 'easy' },
    ];

    const games = [
      { id: 'g1', title: 'لعبة الحروف', courseId: 'c1', status: 'published', playsCount: 34 },
      { id: 'g2', title: 'سباق الأرقام', courseId: 'c2', status: 'published', playsCount: 51 },
    ];
    const gamePlays = [{ id: 'gp1', gameId: 'g1', studentId: 'u_student1', studentName: 'يوسف إبراهيم', score: 90, playedAt: nowIso() }];

    const schedule = [
      { id: 'sc1', courseId: 'c1', courseName: 'اللغة الإنجليزية', day: 'Sunday', time: '09:00', teacherName: 'أ. محمود عبد الله' },
      { id: 'sc2', courseId: 'c2', courseName: 'الرياضيات', day: 'Monday', time: '10:00', teacherName: 'أ. سارة كامل' },
    ];

    const attendance = [];
    users.filter(u => u.role === 'student').forEach((s, i) => {
      for (let d = 0; d < 6; d++) {
        attendance.push({ id: genId('att'), studentId: s.id, studentName: s.fullName, date: new Date(Date.now() - d * 86400000).toISOString().slice(0, 10), status: d % 5 === 0 ? 'absent' : (d % 3 === 0 ? 'late' : 'present') });
      }
    });

    const messages = [
      { id: 'm1', from: 'أ. محمود عبد الله', to: 'ولي أمر تجريبي', body: 'يوسف متفوق في الواجبات هذا الأسبوع', createdAt: nowIso(), read: false },
    ];

    const lessons = [
      { id: 'l1', title: 'شرح الوحدة الأولى - قواعد', courseId: 'c1', fileUrl: '', createdAt: nowIso() },
      { id: 'l2', title: 'ملخص الكسور', courseId: 'c2', fileUrl: '', createdAt: nowIso() },
    ];

    const announcements = [
      { id: 'an1', title: 'إجازة نصف العام', body: 'تبدأ الإجازة يوم الخميس القادم', createdAt: nowIso() },
    ];
    const notifications = [
      { id: 'no1', title: 'واجب جديد', body: 'تم إضافة واجب جديد لمادة اللغة الإنجليزية', read: false, createdAt: nowIso() },
    ];

    const passwordResetRequests = [];

    return {
      users, courses, terms, classLevels, enrollments, teacherAssignments,
      assignments, submissions, exams, examAttempts, questionBank, games, gamePlays,
      schedule, attendance, messages, lessons, announcements, notifications, passwordResetRequests,
    };
  }

  let DB = loadStore() || buildSeed();
  if (!loadStore()) saveStore();

  window.__resetPlatformDemoData = function () { DB = buildSeed(); saveStore(); location.reload(); };

  // ---------------------------------------
  // Small helpers
  // ---------------------------------------
  function jsonResponse(body, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  }
  function errorResponse(message, status = 400) { return jsonResponse({ error: message }, status); }

  function currentAuthUser() {
    try { return JSON.parse(localStorage.getItem('bls_user') || 'null'); } catch (_) { return null; }
  }

  // wraps a list under every plausible key name a page might destructure
  function listEnvelope(pluralKey, arr) {
    return { [pluralKey]: arr, items: arr, data: arr, list: arr, total: arr.length };
  }
  // wraps a single object under every plausible key name
  function itemEnvelope(singularKey, obj) {
    return { ...obj, [singularKey]: obj };
  }

  function parseBody(options) {
    if (!options || !options.body) return {};
    if (typeof options.body === 'string') {
      try { return JSON.parse(options.body); } catch (_) { return {}; }
    }
    return {}; // FormData -> handled per-route where needed
  }

  function collFor(name) { if (!DB[name]) DB[name] = []; return DB[name]; }

  // ---------------------------------------
  // Generic REST-ish handler for a DB collection at /school/<resource>[/:id[/:action]]
  // ---------------------------------------
  function genericResource(dbKey, envelopeKey, segments, method, body) {
    const coll = collFor(dbKey);
    const [id, action] = segments;

    if (!id) {
      if (method === 'GET') return jsonResponse(listEnvelope(envelopeKey, coll));
      if (method === 'POST') {
        const item = { id: genId(dbKey), ...body, createdAt: nowIso() };
        coll.push(item);
        saveStore();
        return jsonResponse(itemEnvelope(envelopeKey.replace(/s$/, ''), item), 201);
      }
    } else {
      const idx = coll.findIndex((x) => String(x.id) === String(id));
      if (idx === -1 && action !== 'plays' && action !== 'submissions' && action !== 'attempts') {
        return errorResponse('Not found', 404);
      }
      if (!action) {
        if (method === 'GET') return jsonResponse(itemEnvelope(envelopeKey.replace(/s$/, ''), coll[idx]));
        if (method === 'PATCH' || method === 'PUT') {
          coll[idx] = { ...coll[idx], ...body };
          saveStore();
          return jsonResponse(itemEnvelope(envelopeKey.replace(/s$/, ''), coll[idx]));
        }
        if (method === 'DELETE') { coll.splice(idx, 1); saveStore(); return jsonResponse({ success: true }); }
      }
      // sub-actions like /publish /unpublish /questions /submissions /plays /attempts /grade
      if (action) {
        if (action === 'publish') { coll[idx].status = 'published'; saveStore(); return jsonResponse(itemEnvelope('item', coll[idx])); }
        if (action === 'unpublish') { coll[idx].status = 'draft'; saveStore(); return jsonResponse(itemEnvelope('item', coll[idx])); }
        if (action === 'questions') { coll[idx].questions = body.questions || body; saveStore(); return jsonResponse({ success: true }); }
        if (action === 'submissions') return jsonResponse(listEnvelope('submissions', DB.submissions.filter(s => s.assignmentId === id)));
        if (action === 'plays') return jsonResponse(listEnvelope('plays', DB.gamePlays.filter(p => p.gameId === id)));
        if (action === 'play') { const rec = { id: genId('gp'), gameId: id, ...body, playedAt: nowIso() }; DB.gamePlays.push(rec); saveStore(); return jsonResponse(itemEnvelope('play', rec)); }
        if (action === 'attempts') return jsonResponse(listEnvelope('attempts', DB.examAttempts.filter(a => a.examId === id)));
        if (action === 'submit') {
          if (dbKey === 'assignments') { const rec = { id: genId('sub'), assignmentId: id, ...body, submittedAt: nowIso() }; DB.submissions.push(rec); saveStore(); return jsonResponse(itemEnvelope('submission', rec)); }
          if (dbKey === 'exams') { const rec = { id: genId('att'), examId: id, ...body, submittedAt: nowIso() }; DB.examAttempts.push(rec); saveStore(); return jsonResponse(itemEnvelope('attempt', rec)); }
        }
        if (action === 'transfer') { coll[idx] = { ...coll[idx], ...body, status: 'transferred' }; saveStore(); return jsonResponse(itemEnvelope('item', coll[idx])); }
      }
    }
    return jsonResponse({ success: true });
  }

  // ---------------------------------------
  // Main router
  // ---------------------------------------
  async function handleApiRequest(path, method, options) {
    const body = parseBody(options);
    const [, seg1, seg2, seg3, seg4] = path.split('?')[0].split('/'); // path starts with '/'

    // ---- AUTH ----
    if (path.startsWith('/auth/login') && method === 'POST') {
      const { identifier, role } = body;
      // Demo mode: login always succeeds, no matter what's typed.
      // Prefer an exact identifier match, then any seeded user with the
      // requested role, then just the first seeded user.
      const user = DB.users.find((u) => u.identifier === identifier)
        || DB.users.find((u) => u.role === role)
        || DB.users[0];
      return jsonResponse({ user, accessToken: 'demo-token', refreshToken: 'demo-refresh' });
    }
    if (path === '/auth/refresh' && method === 'POST') return jsonResponse({ accessToken: 'demo-token', refreshToken: 'demo-refresh' });
    if (path === '/auth/me') { const u = currentAuthUser(); return u ? jsonResponse({ user: u }) : errorResponse('Unauthorized', 401); }
    if (path === '/auth/profile' && method === 'PATCH') {
      const u = currentAuthUser(); if (!u) return errorResponse('Unauthorized', 401);
      const updated = { ...u, ...body };
      try { localStorage.setItem('bls_user', JSON.stringify(updated)); } catch (_) {}
      return jsonResponse(updated);
    }
    if (path === '/auth/forgot-password' && method === 'POST') return jsonResponse({ success: true, message: 'تم إرسال رابط تجريبي (لا يوجد بريد فعلي في نسخة الديمو)' });
    if (path === '/auth/reset-password' && method === 'POST') return jsonResponse({ success: true });
    if (path === '/auth/2fa/verify' && method === 'POST') {
      const u = DB.users.find((x) => x.role === 'admin');
      return jsonResponse({ user: u, accessToken: 'demo-token', refreshToken: 'demo-refresh' });
    }

    // ---- DASHBOARD ----
    if (path === '/dashboard') {
      const user = currentAuthUser() || DB.users[0];
      const stats = {
        coursesCount: DB.courses.length,
        studentsCount: DB.users.filter((u) => u.role === 'student').length,
        assignmentsOpen: DB.assignments.filter((a) => a.status === 'open').length,
        examsUpcoming: DB.exams.filter((e) => e.status === 'published').length,
        attendanceRate: 92,
        unreadMessages: DB.messages.filter((m) => !m.read).length,
        points: user.points || 0,
      };
      return jsonResponse({ user, stats });
    }

    // ---- NAV COUNTS ----
    if (path === '/school/nav-counts') {
      return jsonResponse({
        assignments: DB.assignments.length, exams: DB.exams.length,
        messages: DB.messages.filter((m) => !m.read).length,
        notifications: DB.notifications.filter((n) => !n.read).length,
      });
    }
    if (path === '/school/activity') return jsonResponse(listEnvelope('activity', DB.notifications));

    // ---- USERS ----
    if (seg1 === 'users') {
      if (!seg2) {
        if (method === 'GET') return jsonResponse(listEnvelope('users', DB.users));
        if (method === 'POST') { const u = { id: genId('u'), ...body }; DB.users.push(u); saveStore(); return jsonResponse(itemEnvelope('user', u), 201); }
      } else {
        const idx = DB.users.findIndex((u) => u.id === seg2);
        if (idx === -1) return errorResponse('Not found', 404);
        if (!seg3) {
          if (method === 'GET') return jsonResponse(itemEnvelope('user', DB.users[idx]));
          if (method === 'PATCH') { DB.users[idx] = { ...DB.users[idx], ...body }; saveStore(); return jsonResponse(itemEnvelope('user', DB.users[idx])); }
          if (method === 'DELETE') { DB.users.splice(idx, 1); saveStore(); return jsonResponse({ success: true }); }
        }
        if (seg3 === 'reset-password') return jsonResponse({ success: true, tempPassword: 'demo123' });
        if (seg3 === 'avatar') return jsonResponse(itemEnvelope('user', DB.users[idx]));
      }
      return jsonResponse({ success: true });
    }

    // ---- POINTS ----
    if (seg1 === 'points') {
      if (seg2 === 'leaderboard') {
        const board = DB.users.filter((u) => u.role === 'student').sort((a, b) => (b.points || 0) - (a.points || 0));
        return jsonResponse(listEnvelope('leaderboard', board));
      }
      if (seg2 === 'me') { const u = currentAuthUser(); return jsonResponse({ points: (u && u.points) || 0, rank: 1 }); }
      if (seg2 === 'rules') return jsonResponse({ rules: ['حل واجب: +10 نقاط', 'حضور اليوم: +5 نقاط', 'الفوز بلعبة: +15 نقطة'] });
      if (seg2 === 'tiers') return jsonResponse({ tiers: [{ name: 'برونزي', min: 0 }, { name: 'فضي', min: 500 }, { name: 'ذهبي', min: 1000 }] });
      if (seg2 === 'admin' && seg3 === 'students') {
        if (!seg4) return jsonResponse(listEnvelope('students', DB.users.filter((u) => u.role === 'student')));
        const stu = DB.users.find((u) => u.id === seg4);
        if (!stu) return errorResponse('Not found', 404);
        const action = path.split('/').pop();
        if (['adjust', 'set'].includes(action) && method === 'POST') {
          stu.points = action === 'set' ? (body.points || 0) : (stu.points || 0) + (body.amount || 0);
          saveStore(); return jsonResponse(itemEnvelope('student', stu));
        }
        if (action === 'reset') { stu.points = 0; saveStore(); return jsonResponse(itemEnvelope('student', stu)); }
        if (action === 'revoke-login') return jsonResponse({ success: true });
        return jsonResponse(itemEnvelope('student', stu));
      }
    }

    // ---- NOTIFICATIONS / ANNOUNCEMENTS ----
    if (path === '/notifications') return jsonResponse(listEnvelope('notifications', DB.notifications));
    if (path === '/notifications/read' && method === 'POST') { DB.notifications.forEach((n) => (n.read = true)); saveStore(); return jsonResponse({ success: true }); }
    if (path.startsWith('/notifications/announcements')) {
      if (method === 'GET') return jsonResponse(listEnvelope('announcements', DB.announcements));
      if (method === 'POST') { const an = { id: genId('an'), title: body.title, body: body.body, createdAt: nowIso() }; DB.announcements.push(an); saveStore(); return jsonResponse(itemEnvelope('announcement', an), 201); }
    }

    // ---- QUICK REGISTER ----
    if (path === '/quick-register' && method === 'POST') {
      const u = { id: genId('u'), role: 'student', ...body }; DB.users.push(u); saveStore();
      return jsonResponse(itemEnvelope('user', u), 201);
    }
    if (path === '/quick-register/teacher' && method === 'POST') {
      const u = { id: genId('u'), role: 'teacher', ...body }; DB.users.push(u); saveStore();
      return jsonResponse(itemEnvelope('user', u), 201);
    }

    // ---- LESSONS ----
    if (seg1 === 'lessons') {
      if (!seg2) {
        if (method === 'GET') return jsonResponse(listEnvelope('lessons', DB.lessons));
        if (method === 'POST') { const l = { id: genId('l'), ...body, createdAt: nowIso() }; DB.lessons.push(l); saveStore(); return jsonResponse(itemEnvelope('lesson', l), 201); }
      } else if (seg2 === 'upload') {
        const l = { id: genId('l'), title: 'ملف تجريبي', fileUrl: '', createdAt: nowIso() }; DB.lessons.push(l); saveStore();
        return jsonResponse(itemEnvelope('lesson', l), 201);
      } else {
        const idx = DB.lessons.findIndex((l) => l.id === seg2);
        if (seg3 === 'view') return jsonResponse({ success: true });
        if (method === 'DELETE') { if (idx > -1) DB.lessons.splice(idx, 1); saveStore(); return jsonResponse({ success: true }); }
      }
      return jsonResponse({ success: true });
    }

    // ---- SCHOOL.* generic resources ----
    if (seg1 === 'school') {
      const resource = seg2;
      const rest = [seg3, seg4].filter(Boolean);
      const resourceMap = {
        courses: ['courses', 'courses'],
        terms: ['terms', 'terms'],
        'class-levels': ['classLevels', 'classLevels'],
        enrollments: ['enrollments', 'enrollments'],
        'teacher-assignments': ['teacherAssignments', 'assignments'], // response uses "assignments" key per observed usage
        assignments: ['assignments', 'assignments'],
        submissions: ['submissions', 'submissions'],
        exams: ['exams', 'exams'],
        'exam-attempts': ['examAttempts', 'attempts'],
        'question-bank': ['questionBank', 'questionBank'],
        games: ['games', 'games'],
        schedule: ['schedule', 'schedule'],
        attendance: ['attendance', 'attendance'],
        students: ['users', 'students'],
        messages: ['messages', 'messages'],
        'password-reset-requests': ['passwordResetRequests', 'requests'],
      };

      if (resource === 'my-classes') {
        const list = DB.courses.map((c) => ({ ...c, studentsCount: DB.enrollments.filter((e) => e.courseId === c.id).length }));
        return jsonResponse(listEnvelope('classes', list));
      }
      if (resource === 'class-levels' && rest.length === 0) return jsonResponse(listEnvelope('classLevels', DB.classLevels));
      if (resource === 'admin' && seg3 === 'students' && method === 'POST') {
        const u = { id: genId('u'), role: 'student', ...body }; DB.users.push(u); saveStore(); return jsonResponse(itemEnvelope('user', u), 201);
      }
      if (resource === 'admin' && seg3 === 'teachers' && method === 'POST') {
        const u = { id: genId('u'), role: 'teacher', ...body }; DB.users.push(u); saveStore(); return jsonResponse(itemEnvelope('user', u), 201);
      }
      if (resource === 'teacher-assignments' && seg3 === 'conflicts') return jsonResponse({ conflicts: [] });
      if (resource === 'attendance' && seg3 === 'summary') {
        return jsonResponse({ summary: { present: 80, absent: 10, late: 10 } });
      }
      if (resource === 'attendance' && seg3 === 'bulk' && method === 'POST') {
        (body.records || []).forEach((r) => DB.attendance.push({ id: genId('att'), ...r }));
        saveStore(); return jsonResponse({ success: true });
      }
      if (resource === 'attendance' && (seg3 === 'checkin-token' || seg3 === 'checkin')) return jsonResponse({ success: true, token: 'demo-token' });
      if (resource === 'messages' && seg3 === undefined && method === 'POST') {
        const m = { id: genId('m'), ...body, createdAt: nowIso(), read: false }; DB.messages.push(m); saveStore();
        return jsonResponse(itemEnvelope('message', m), 201);
      }
      if (resource === 'question-bank' && seg3 === 'import') { return jsonResponse({ success: true, imported: (body.ids || []).length }); }
      if (resource === 'question-bank' && seg3 === 'import-pdf') { return jsonResponse({ success: true, imported: 0 }); }
      if (resource === 'question-bank' && seg3 === 'parse-text') { return jsonResponse({ questions: [] }); }
      if (resource === 'question-bank' && seg3 === 'bulk') {
        (body.items || []).forEach((q) => DB.questionBank.push({ id: genId('q'), ...q })); saveStore();
        return jsonResponse({ success: true });
      }
      if (resource === 'exams' && seg3 === 'assets' && method === 'POST') return jsonResponse({ url: '' });
      if (resource === 'submissions' && seg4 === 'grade') {
        const sub = DB.submissions.find((s) => s.id === seg3);
        if (sub) { Object.assign(sub, body); saveStore(); }
        return jsonResponse(itemEnvelope('submission', sub || {}));
      }
      if (resource === 'password-reset-requests' && seg4 === 'resolve') {
        const idx = DB.passwordResetRequests.findIndex((r) => r.id === seg3);
        if (idx > -1) { DB.passwordResetRequests[idx].status = 'resolved'; saveStore(); }
        return jsonResponse({ success: true });
      }
      if (resource === 'reports') {
        if (seg3 === 'export') return jsonResponse({ url: '', message: 'التصدير غير متاح في نسخة الديمو' });
        if (seg3 === 'teacher-engagement') return jsonResponse({ engagement: DB.users.filter((u) => u.role === 'teacher').map((t) => ({ teacherId: t.id, teacherName: t.fullName, score: 80 })) });
      }

      const mapping = resourceMap[resource];
      if (mapping) return genericResource(mapping[0], mapping[1], rest, method, body);
    }

    // Unknown route: don't break the page, just return an empty-ish success shape.
    console.warn('[mock-backend] unhandled route:', method, path);
    return jsonResponse({ success: true, users: [], items: [], data: [], list: [] });
  }

  // ---------------------------------------
  // Patch global fetch
  // ---------------------------------------
  const realFetch = window.fetch.bind(window);
  window.fetch = async function (input, options) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const apiIdx = url.indexOf('/api/');
    if (apiIdx === -1) return realFetch(input, options);
    const path = url.slice(apiIdx + 4); // keep leading '/'
    const method = (options && options.method) || 'GET';
    try {
      return await handleApiRequest(path, method.toUpperCase(), options);
    } catch (e) {
      console.error('[mock-backend] error handling', method, path, e);
      return errorResponse('Demo backend error: ' + e.message, 500);
    }
  };

  // Force API base to a relative path so it works on any static host (Vercel, etc.)
  window.BLS_API_BASE = '/api';
})();
