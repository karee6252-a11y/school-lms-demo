/* Bristol Language School — Navigation Config (EN + AR labels) */
const BLS_NAV = {
  student: {
    css: 'student.css',
    bodyClass: '',
    logout: '02_student_parent_login.html',
    user: { name: 'Student', nameAr: 'طالب', id: '', avatar: 'ST', badge: 'STUDENT', badgeAr: 'طالب', badgeClass: 'grade-badge' },
    sections: [
      { title: 'MAIN', titleAr: 'الرئيسية', items: [
        { id: 'dashboard', label: 'Dashboard', labelAr: 'لوحة التحكم', icon: 'ti-layout-dashboard', href: 'student-dashboard.html' },
        { id: 'assignments', label: 'Assignments', labelAr: 'الواجبات', icon: 'ti-pencil', href: 'student-assignments.html' },
        { id: 'attendance', label: 'Attendance', labelAr: 'الحضور', icon: 'ti-calendar-check', href: 'student-attendance.html' },
        { id: 'grades', label: 'My Grades', labelAr: 'درجاتي', icon: 'ti-chart-line', href: 'student-grades.html' },
        { id: 'exams', label: 'Exams', labelAr: 'الامتحانات', icon: 'ti-clipboard-check', href: 'student-exams.html' },
        { id: 'games', label: 'Games', labelAr: 'الألعاب', icon: 'ti-device-gamepad-2', href: 'student-games.html' },
        { id: 'materials', label: 'Study Materials', labelAr: 'المواد الدراسية', icon: 'ti-file-type-pdf', href: 'student-materials.html' }
      ]},
      { title: 'COMMUNICATION', titleAr: 'التواصل', items: [
        { id: 'messages', label: 'Messages', labelAr: 'الرسائل', icon: 'ti-message', href: 'student-messages.html' },
        { id: 'notifications', label: 'Notifications', labelAr: 'الإشعارات', icon: 'ti-bell', href: 'student-notifications.html' }
      ]},
      { title: 'ACCOUNT', titleAr: 'الحساب', items: [
        { id: 'profile', label: 'Profile', labelAr: 'الملف الشخصي', icon: 'ti-user', href: 'student-profile.html' },
        { id: 'settings', label: 'Settings', labelAr: 'الإعدادات', icon: 'ti-settings', href: 'student-settings.html' }
      ]}
    ]
  },
  parent: {
    css: 'parent.css',
    bodyClass: '',
    logout: '02_student_parent_login.html',
    user: { name: 'Parent', nameAr: 'ولي الأمر', id: 'Parent / ولي الأمر', avatar: 'PA', badge: 'PARENT', badgeAr: 'ولي الأمر', badgeClass: 'role-badge' },
    sections: [
      { title: 'OVERVIEW', titleAr: 'نظرة عامة', items: [
        { id: 'dashboard', label: 'Dashboard', labelAr: 'لوحة التحكم', icon: 'ti-layout-dashboard', href: 'parent-dashboard.html' },
        { id: 'child-progress', label: 'Child Progress', labelAr: 'تقدم الأبناء', icon: 'ti-chart-line', href: 'parent-child-progress.html' },
        { id: 'attendance', label: 'Attendance', labelAr: 'الحضور', icon: 'ti-calendar-check', href: 'parent-attendance.html' },
        { id: 'materials', label: 'School Library', labelAr: 'مكتبة المدرسة', icon: 'ti-books', href: 'parent-materials.html' },
        { id: 'reports', label: 'Reports', labelAr: 'التقارير', icon: 'ti-report', href: 'parent-reports.html' }
      ]},
      { title: 'COMMUNICATION', titleAr: 'التواصل', items: [
        { id: 'notifications', label: 'Notifications', labelAr: 'الإشعارات', icon: 'ti-bell', href: 'parent-notifications.html' },
        { id: 'messages', label: 'Messages', labelAr: 'الرسائل', icon: 'ti-message', href: 'parent-messages.html' }
      ]},
      { title: 'ACCOUNT', titleAr: 'الحساب', items: [
        { id: 'profile', label: 'Profile', labelAr: 'الملف الشخصي', icon: 'ti-user', href: 'parent-profile.html' },
        { id: 'settings', label: 'Settings', labelAr: 'الإعدادات', icon: 'ti-settings', href: 'parent-settings.html' }
      ]}
    ]
  },
  teacher: {
    css: 'teacher.css',
    bodyClass: '',
    logout: '03_teacher_login.html',
    user: { name: 'Teacher', nameAr: 'معلم', id: '', avatar: 'TE', badge: 'TEACHER', badgeAr: 'معلم', badgeClass: 'role-badge' },
    sections: [
      { title: 'MAIN', titleAr: 'الرئيسية', items: [
        { id: 'dashboard', label: 'Dashboard', labelAr: 'لوحة التحكم', icon: 'ti-layout-dashboard', href: 'teacher-dashboard.html' },
        { id: 'classes', label: 'My Classes', labelAr: 'فصولي', icon: 'ti-users', href: 'teacher-classes.html' },
        { id: 'students', label: 'Students', labelAr: 'الطلاب', icon: 'ti-school', href: 'teacher-students.html' },
        { id: 'assignments', label: 'Assignments', labelAr: 'الواجبات', icon: 'ti-pencil', href: 'teacher-assignments.html' },
        { id: 'exams', label: 'Exams', labelAr: 'الامتحانات', icon: 'ti-clipboard-check', href: 'teacher-exams.html' },
        { id: 'question-bank', label: 'Question Bank', labelAr: 'بنك الأسئلة', icon: 'ti-database', href: 'teacher-question-bank.html' },
        { id: 'games', label: 'Games', labelAr: 'الألعاب', icon: 'ti-device-gamepad-2', href: 'teacher-games.html' },
        { id: 'attendance', label: 'Attendance', labelAr: 'الحضور', icon: 'ti-calendar-check', href: 'teacher-attendance.html' },
        { id: 'leaderboard', label: 'Leaderboard', labelAr: 'المتصدرون', icon: 'ti-trophy', href: 'teacher-leaderboard.html' }
      ]},
      { title: 'CONTENT', titleAr: 'المحتوى', items: [
        { id: 'content-library', label: 'Content Library', labelAr: 'مكتبة المحتوى', icon: 'ti-books', href: 'teacher-content-library.html' },
        { id: 'announcements', label: 'Announcements', labelAr: 'الإعلانات', icon: 'ti-speakerphone', href: 'teacher-announcements.html' },
        { id: 'reports', label: 'Reports', labelAr: 'التقارير', icon: 'ti-report', href: 'teacher-reports.html' }
      ]},
      { title: 'COMMUNICATION', titleAr: 'التواصل', items: [
        { id: 'notifications', label: 'Notifications', labelAr: 'الإشعارات', icon: 'ti-bell', href: 'teacher-notifications.html' },
        { id: 'messages', label: 'Messages', labelAr: 'الرسائل', icon: 'ti-message', href: 'teacher-messages.html' }
      ]},
      { title: 'ACCOUNT', titleAr: 'الحساب', items: [
        { id: 'profile', label: 'Profile', labelAr: 'الملف الشخصي', icon: 'ti-user', href: 'teacher-profile.html' },
        { id: 'settings', label: 'Settings', labelAr: 'الإعدادات', icon: 'ti-settings', href: 'teacher-settings.html' }
      ]}
    ]
  },
  admin: {
    css: 'admin.css',
    bodyClass: 'admin-theme',
    logout: '04_admin_login.html',
    user: { name: 'Admin', nameAr: 'مدير', id: 'System Administrator', idAr: 'مسؤول النظام', avatar: 'AD', badge: 'ADMIN', badgeAr: 'إدارة', badgeClass: 'role-badge' },
    sections: [
      { title: 'OVERVIEW', titleAr: 'نظرة عامة', items: [
        { id: 'dashboard', label: 'Dashboard', labelAr: 'لوحة التحكم', icon: 'ti-layout-dashboard', href: 'admin-dashboard.html' },
        { id: 'analytics', label: 'Analytics', labelAr: 'التحليلات', icon: 'ti-chart-bar', href: 'admin-analytics.html' },
        { id: 'activity-log', label: 'Activity Log', labelAr: 'سجل النشاط', icon: 'ti-activity', href: 'admin-activity-log.html' }
      ]},
      { title: 'MANAGEMENT', titleAr: 'الإدارة', items: [
        { id: 'accounts', label: 'Accounts Management', labelAr: 'إدارة الحسابات', icon: 'ti-user-cog', href: 'admin-accounts.html' },
        { id: 'students', label: 'Students', labelAr: 'الطلاب', icon: 'ti-users', href: 'admin-students.html' },
        { id: 'student-enrollment', label: 'Student Enrollment', labelAr: 'تسجيل الطلاب', icon: 'ti-school', href: 'admin-student-enrollment.html' },
        { id: 'teachers', label: 'Teachers', labelAr: 'المعلمون', icon: 'ti-chalkboard', href: 'admin-teachers.html' },
        { id: 'teacher-assignment', label: 'Teacher Assignment', labelAr: 'توزيع المعلمين', icon: 'ti-user-check', href: 'admin-teacher-assignment.html' },
        { id: 'courses', label: 'Courses', labelAr: 'المقررات', icon: 'ti-book', href: 'admin-courses.html' },
        { id: 'schedule', label: 'Schedule', labelAr: 'الجدول', icon: 'ti-calendar', href: 'admin-schedule.html' },
        { id: 'reports', label: 'Reports', labelAr: 'التقارير', icon: 'ti-report', href: 'admin-reports.html' }
      ]},
      { title: 'SYSTEM', titleAr: 'النظام', items: [
        { id: 'notifications', label: 'Notifications', labelAr: 'الإشعارات', icon: 'ti-bell', href: 'admin-notifications.html' },
        { id: 'announcements', label: 'Announcements', labelAr: 'الإعلانات', icon: 'ti-megaphone', href: 'admin-announcements.html' },
        { id: 'password-requests', label: 'Password Requests', labelAr: 'طلبات كلمة المرور', icon: 'ti-key', href: 'admin-password-requests.html' },
        { id: 'points', label: 'Student Points', labelAr: 'نقاط الطلاب', icon: 'ti-trophy', href: 'admin-points.html' },
        { id: 'settings', label: 'Settings', labelAr: 'الإعدادات', icon: 'ti-settings', href: 'admin-settings.html' }
      ]}
    ]
  }
};
