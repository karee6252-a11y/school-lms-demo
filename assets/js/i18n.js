/* Bristol LMS — Arabic / English language switch (full UI) */
(function earlyLang() {
  try {
    const v = localStorage.getItem('bls_lang');
    const deviceLanguages = Array.isArray(navigator.languages) ? navigator.languages : [navigator.language || ''];
    const deviceDefault = deviceLanguages.some((language) => /^ar(?:-|$)/i.test(String(language))) ? 'ar' : 'en';
    const selected = v === 'ar' || v === 'en' ? v : deviceDefault;
    document.documentElement.lang = selected;
    document.documentElement.dir = selected === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.dataset.lang = selected;
  } catch (_) {
    const deviceDefault = /^ar(?:-|$)/i.test(String(navigator.language || '')) ? 'ar' : 'en';
    document.documentElement.lang = deviceDefault;
    document.documentElement.dir = deviceDefault === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.dataset.lang = deviceDefault;
  }
})();

const BLSLang = {
  KEY: 'bls_lang',
  _lang: 'en',
  _langReady: false,
  _delegated: false,
  _textSrc: typeof WeakMap !== 'undefined' ? new WeakMap() : null,
  _attrSrc: typeof WeakMap !== 'undefined' ? new WeakMap() : null,

  dict: {
    en: {
      'nav.signout': 'Sign Out',
      'nav.language': 'Language',
      'nav.menu': 'Open menu',
      'lang.en': 'English',
      'lang.ar': 'عربي',
      'acc.search': 'Search by name or email…',
    },
    ar: {
      'nav.signout': 'تسجيل الخروج',
      'nav.language': 'اللغة',
      'nav.menu': 'فتح القائمة',
      'lang.en': 'English',
      'lang.ar': 'عربي',
      'acc.search': 'ابحث بالاسم أو الإيميل…',
    },
  },

  /* Exact English UI → Arabic (sidebar, buttons, tables, forms, toasts) */
  phrases: {
    /* —— Nav / chrome —— */
    'Dashboard': 'لوحة التحكم',
    'Assignments': 'الواجبات',
    'Attendance': 'الحضور',
    'My Grades': 'درجاتي',
    'Exams': 'الامتحانات',
    'Games': 'الألعاب',
    'Study Materials': 'المواد الدراسية',
    'Messages': 'الرسائل',
    'Notifications': 'الإشعارات',
    'Profile': 'الملف الشخصي',
    'Settings': 'الإعدادات',
    'Child Progress': 'تقدم الطالب',
    'Reports': 'التقارير',
    'Engagement & Participation': 'مشاركة وتفاعل المستخدمين',
    'Student Engagement': 'تفاعل الطلاب',
    'Parent Engagement': 'تفاعل أولياء الأمور',
    'Active Students': 'الطلاب المتفاعلون',
    'Inactive Students': 'الطلاب غير المتفاعلين',
    'Active Parents': 'أولياء الأمور المتفاعلون',
    'Inactive Parents': 'أولياء الأمور غير المتفاعلين',
    'Login Rate': 'نسبة تسجيل الدخول',
    'Engagement Rate': 'نسبة التفاعل',
    'Total Students': 'إجمالي الطلاب',
    'Total Parents': 'إجمالي أولياء الأمور',
    'Student Engagement %': 'نسبة تفاعل الطلاب',
    'Parent Engagement %': 'نسبة تفاعل أولياء الأمور',
    'Student Login %': 'نسبة تسجيل دخول الطلاب',
    'Parent Login %': 'نسبة تسجيل دخول أولياء الأمور',
    'No activity recorded during this period.': 'لا يوجد نشاط مسجل خلال هذه الفترة.',
    'Linked Children': 'الأبناء المرتبطون',
    'Last Activity': 'آخر نشاط',
    'Overview': 'نظرة عامة',
    'Parents': 'أولياء الأمور',
    'My Classes': 'فصولي',
    'Students': 'الطلاب',
    'Question Bank': 'بنك الأسئلة',
    'Leaderboard': 'لوحة المتصدرين',
    'Content Library': 'مكتبة المحتوى',
    'Announcements': 'الإعلانات',
    'Analytics': 'التحليلات',
    'Activity Log': 'سجل النشاط',
    'Student Enrollment': 'تسجيل الطلاب',
    'Teachers': 'المعلمون',
    'HODs': 'رؤساء الأقسام',
    'Head of Department': 'رئيس القسم',
    'My Teachers': 'معلمو القسم',
    'Teacher Uploads': 'محتوى المعلمين',
    'MONITORING': 'المراقبة',
    'Read only': 'عرض فقط',
    'Teacher Assignment': 'توزيع المعلمين',
    'Courses': 'المقررات',
    'Schedule': 'الجدول الدراسي',
    'Weekly Plan': 'الخطة الأسبوعية',
    'School Library': 'مكتبة المدرسة',
    'Password Requests': 'طلبات كلمة المرور',
    'Sign Out': 'تسجيل الخروج',
    'Language': 'اللغة',
    'LANGUAGE SCHOOL': 'مدرسة اللغات',
    'INTERNATIONAL SCHOOL': 'المدرسة الدولية',
    'MAIN': 'الرئيسية',
    'COMMUNICATION': 'التواصل',
    'ACCOUNT': 'الحساب',
    'OVERVIEW': 'نظرة عامة',
    'CONTENT': 'المحتوى',
    'MANAGEMENT': 'الإدارة',
    'SYSTEM': 'النظام',
    'Home': 'الرئيسية',
    'Tasks': 'المهام',
    'Chat': 'المحادثات',
    'Alerts': 'التنبيهات',
    'Progress': 'التقدم',
    'Open menu': 'فتح القائمة',
    'STUDENT': 'طالب',
    'PARENT': 'ولي الأمر',
    'TEACHER': 'معلم',
    'ADMIN': 'إدارة',

    /* —— Common actions —— */
    'View all': 'عرض الكل',
    'View All': 'عرض الكل',
    'Details': 'التفاصيل',
    'Refresh': 'تحديث',
    'Loading…': 'جاري التحميل…',
    'Loading...': 'جاري التحميل...',
    'Loading': 'جاري التحميل',
    'Loading dashboard…': 'جاري تحميل لوحة التحكم…',
    'Loading content…': 'جاري تحميل المحتوى…',
    'Loading progress…': 'جاري تحميل التقدم…',
    'Loading messages…': 'جاري تحميل الرسائل…',
    'Loading children…': 'جاري تحميل الأبناء…',
    'Loading classes…': 'جاري تحميل الفصول…',
    'Loading games…': 'جاري تحميل الألعاب…',
    'Loading reports…': 'جاري تحميل التقارير…',
    'Welcome': 'مرحباً',
    'Recent Content': 'أحدث المحتوى',
    'Course Progress': 'تقدم المقررات',
    'Attendance Rate': 'نسبة الحضور',
    'Pending Tasks': 'المهام المعلقة',
    'New Messages': 'رسائل جديدة',
    'Academic Performance': 'الأداء الأكاديمي',
    'School Notifications': 'إشعارات المدرسة',
    'Overall Average': 'المتوسط العام',
    'Subject Performance': 'أداء المواد',
    'Performance Chart': 'مخطط الأداء',
    'New Weekly Plan': 'خطة أسبوعية جديدة',
    'Online Exams': 'الامتحانات الإلكترونية',
    'Review Answers': 'مراجعة الإجابات',
    'Allow New Attempt': 'السماح بمحاولة جديدة',
    'Teacher Activity': 'نشاط المعلمين',
    'Inactive Teachers': 'المعلمون غير النشطين',
    'Time Remaining': 'الوقت المتبقي',
    'Submit Exam': 'تسليم الامتحان',
    'Save Answer': 'حفظ الإجابة',
    'Save Questions': 'حفظ الأسئلة',
    'Your answer…': 'إجابتك…',
    'Timed exam': 'امتحان محدد بوقت',
    'Save': 'حفظ',
    'Cancel': 'إلغاء',
    'Delete': 'حذف',
    'Delete Student': 'حذف الطالب',
    'Delete Parent': 'حذف ولي الأمر',
    'Delete Admin': 'حذف الأدمن',
    'Account deleted': 'تم حذف الحساب',
    'Delete failed': 'فشل الحذف',
    'No search results.': 'لا توجد نتائج للبحث.',
    'No students.': 'لا يوجد طلاب.',
    'No parents.': 'لا يوجد أولياء أمور.',
    'No admins.': 'لا يوجد أدمن.',
    'View': 'عرض',
    'you': 'أنت',
    'Admin account created': 'تم إنشاء حساب الأدمن',
    'Could not create admin': 'تعذّر إنشاء الأدمن',
    'Name, email, and password (6+) are required': 'الاسم والإيميل وكلمة المرور (6+) مطلوبين',
    'Delete this student account permanently?': 'حذف حساب الطالب نهائيًا مع الإيميل؟ لا يمكن التراجع.',
    'Delete this parent account permanently?': 'حذف حساب ولي الأمر نهائيًا مع الإيميل؟ لا يمكن التراجع.',
    'Delete this admin account permanently?': 'حذف حساب الأدمن نهائيًا؟ لا يمكن حذف آخر أدمن نشط.',
    'Choose a section, search by name, then delete an account permanently.': 'اختر القسم ثم ابحث بالاسم. زر الحذف يمسح الحساب والإيميل نهائيًا.',
    'Open the Admins tab and click Add Admin to create a new admin account.': 'تبويب الأدمن: اضغط «إضافة أدمن» لإنشاء حساب إدارة جديد.',
    'Edit': 'تعديل',
    'Add': 'إضافة',
    'Search': 'بحث',
    'Filter': 'تصفية',
    'Submit': 'إرسال',
    'Download': 'تحميل',
    'Upload': 'رفع',
    'Back': 'رجوع',
    'Next': 'التالي',
    'Previous': 'السابق',
    'Close': 'إغلاق',
    'Confirm': 'تأكيد',
    'Yes': 'نعم',
    'No': 'لا',
    'Create': 'إنشاء',
    'Publish': 'نشر',
    'Apply': 'تطبيق',
    'Export': 'تصدير',
    'Open': 'فتح',
    'All': 'الكل',
    'Active': 'نشط',
    'Inactive': 'غير نشط',
    'Draft': 'مسودة',
    'Published': 'منشور',
    'Completed': 'مكتمل',
    'Pending': 'قيد الانتظار',
    'Graded': 'مصحّح',
    'Present': 'حاضر',
    'Absent': 'غائب',
    'Late': 'متأخر',
    'Live': 'مباشر',
    'Status': 'الحالة',
    'STATUS': 'الحالة',
    'ACTION': 'إجراء',
    'ACTIONS': 'إجراءات',
    'TYPE': 'النوع',
    'GRADE': 'الصف',
    'CLASS': 'الفصل',
    'CLASSES': 'الفصول',
    'SUBJECT': 'المادة',
    'SUBJECTS': 'المواد',
    'TERM': 'الفصل الدراسي',
    'DATE': 'التاريخ',
    'Day': 'اليوم',
    'Date': 'التاريخ',
    'Title': 'العنوان',
    'Message': 'الرسالة',
    'Phone': 'الهاتف',
    'Email': 'البريد الإلكتروني',
    'Email *': 'البريد الإلكتروني *',
    'Full Name': 'الاسم الكامل',
    'Full Name *': 'الاسم الكامل *',
    'Subject': 'المادة',
    'Subject (optional)': 'المادة (اختياري)',
    'Description (optional)': 'الوصف (اختياري)',
    'Instructions': 'التعليمات',
    'Due Date': 'تاريخ التسليم',
    'DUE DATE': 'تاريخ التسليم',
    'Grade': 'الصف',
    'Points': 'النقاط',
    'POINTS': 'النقاط',
    'Questions': 'الأسئلة',
    'Parents': 'أولياء الأمور',
    'STUDENTS': 'الطلاب',
    'COURSES': 'المقررات',
    'LESSONS': 'الدروس',
    'Lessons': 'الدروس',
    'ROLE': 'الدور',
    'DEPARTMENT': 'القسم',
    'COURSE': 'المقرر',
    'ASSIGNMENT': 'الواجب',
    'GUARDIAN': 'ولي الأمر',
    'BREAKDOWN': 'التفصيل',
    'AVERAGE': 'المتوسط',
    'GRADES': 'الدرجات',
    'Grades': 'الدرجات',
    'Grading': 'التصحيح',
    'Library': 'المكتبة',
    'Images': 'صور',
    'Content': 'المحتوى',
    'Announcement': 'إعلان',
    'Appearance': 'المظهر',
    'Light': 'فاتح',
    'Dark': 'داكن',
    'Dark mode': 'الوضع الداكن',
    'Combo': 'مدمج',

    /* —— Buttons / CTAs —— */
    'Add Content': 'إضافة محتوى',
    'New Announcement': 'إعلان جديد',
    'School Announcement': 'إعلان مدرسي',
    'Create Assignment': 'إنشاء واجب',
    'Create Online Exam': 'إنشاء امتحان أونلاين',
    'Create Learning Game': 'إنشاء لعبة تعليمية',
    'Create Game — أضف لعبة': 'إنشاء لعبة',
    'Create Student': 'إنشاء طالب',
    'Create Teacher': 'إنشاء معلم',
    'Create Teacher Account': 'إنشاء حساب معلم',
    'Create Another Teacher': 'إنشاء معلم آخر',
    'Add Student': 'إضافة طالب',
    'Add Teacher': 'إضافة معلم',
    'Add Course': 'إضافة مقرر',
    'Add Question': 'إضافة سؤال',
    'Add round': 'إضافة جولة',
    'Add Selected to Bank': 'إضافة المحدد للبنك',
    '+ Add New': '+ إضافة جديد',
    'Assign Teacher': 'تعيين معلم',
    'Assign to Class': 'تعيين لفصل',
    'Enroll in Class': 'تسجيل في فصل',
    'Enroll Student': 'تسجيل طالب',
    'Edit Profile': 'تعديل الملف',
    'Edit Schedule': 'تعديل الجدول',
    'Edit Timetable': 'تعديل الجدول الدراسي',
    'Change Password': 'تغيير كلمة المرور',
    'Update Password': 'تحديث كلمة المرور',
    'Current Password': 'كلمة المرور الحالية',
    'New Password': 'كلمة المرور الجديدة',
    'Confirm Password': 'تأكيد كلمة المرور',
    'Mark all read': 'تعليم الكل كمقروء',
    'Download Report': 'تحميل التقرير',
    'Export Report': 'تصدير التقرير',
    'Full Report': 'التقرير الكامل',
    'Browse Files': 'استعراض الملفات',
    'Choose Image': 'اختيار صورة',
    'Import from Bank': 'استيراد من البنك',
    'Import from PDF': 'استيراد من PDF',
    'Extract Questions': 'استخراج الأسئلة',
    'From bank': 'من البنك',
    'Copy Credentials': 'نسخ بيانات الدخول',
    'Generate random password': 'توليد كلمة مرور عشوائية',
    'Go to Teacher Login →': 'الذهاب لتسجيل دخول المعلم ←',

    /* —— Login / portal —— */
    'Sign In': 'تسجيل الدخول',
    'Remember me': 'تذكرني',
    'Forgot password?': 'نسيت كلمة المرور؟',
    'Keep me signed in': 'البقاء متصلاً',
    'Student Sign In': 'تسجيل دخول الطالب',
    'Parent Sign In': 'تسجيل دخول ولي الأمر',
    'Teacher Sign In': 'تسجيل دخول المعلم',
    'Admin Secure Login': 'تسجيل دخول الإدارة',
    'Sign In to Student Portal': 'دخول بوابة الطالب',
    'Sign In to Parent Portal': 'دخول بوابة ولي الأمر',
    'Sign In to Teaching Portal': 'دخول بوابة المعلم',
    'Enter your ID / Email and password': 'أدخل رقم الطالب / البريد وكلمة المرور',
    'Enter your registered mobile or email': 'أدخل رقم الهاتف أو البريد المسجّل',
    'Student ID / Email': 'رقم الطالب / البريد',
    'Mobile / Email': 'الهاتف / البريد',
    'Password': 'كلمة المرور',
    'Student': 'طالب',
    'Parent': 'ولي أمر',
    'Teacher': 'معلم',
    'Bristol — Student Login': 'بريستول — تسجيل دخول الطالب',
    'Bristol — Parent Login': 'بريستول — تسجيل دخول ولي الأمر',
    'Student Login': 'دخول الطالب',
    'Parent Login': 'دخول ولي الأمر',
    'Teacher Login': 'دخول المعلم',
    'Sign in to access lessons, assignments and your academic progress.': 'سجّل الدخول للوصول إلى الدروس والواجبات وتقدّمك الدراسي.',
    "Follow your children's progress, attendance and school updates in one place.": 'تابع تقدّم أبنائك والحضور وتحديثات المدرسة في مكان واحد.',
    'Your Student ID is printed on your school card.': 'رقم الطالب مطبوع على بطاقة المدرسة.',
    'Your ID is printed on your school card.': 'الرقم التعريفي مطبوع على بطاقة المدرسة.',
    "Your account is linked to your child's enrollment.": 'حسابك مرتبط بتسجيل ابنك في المدرسة.',
    'Assignments': 'الواجبات',
    'Points': 'النقاط',
    'Updates': 'التحديثات',
    'Back to Main Portal': 'العودة للبوابة الرئيسية',
    '← Back to Main Portal': '→ العودة للبوابة الرئيسية',
    '← Back to Admin Dashboard': '→ العودة للوحة الإدارة',
    'Your Learning Journey Starts Here': 'رحلتك التعليمية تبدأ من هنا',
    'Empower Your Teaching': 'طوّر تجربة التعليم',
    'Secure School Operations': 'إدارة مدرسية آمنة',
    'Quick Register': 'تسجيل سريع',
    'Enter as Student': 'دخول كطالب',
    'Enter as Parent': 'دخول كولي أمر',
    'Enter as Teacher': 'دخول كمعلم',
    'Learning Portal': 'بوابة التعلم',
    'Administration Panel': 'لوحة الإدارة',
    'EDUCATIONAL PLATFORM': 'منصة تعليمية',
    'ADMIN LOGIN': 'دخول الإدارة',
    'ADMINISTRATION — RESTRICTED ACCESS': 'الإدارة — دخول مقيد',
    'Authorized personnel only — مصرح للإدارة فقط': 'مصرح للإدارة فقط',
    'Enter your password': 'أدخل كلمة المرور',
    'Enter your student ID and password — أدخل رقم الطالب وكلمة المرور': 'أدخل رقم الطالب وكلمة المرور',
    'Enter your registered mobile or email — أدخل رقم الهاتف أو البريد الإلكتروني': 'أدخل رقم الهاتف أو البريد الإلكتروني',
    'PASSWORD — كلمة المرور': 'كلمة المرور',
    'ADMIN USERNAME — اسم المستخدم': 'اسم المستخدم',
    'Class — الفصل': 'الفصل',

    /* —— Page subtitles / headers —— */
    'Student management': 'إدارة الطلاب',
    'Account settings': 'إعدادات الحساب',
    'Account preferences': 'تفضيلات الحساب',
    'Teacher information': 'بيانات المعلم',
    'Your student information': 'بياناتك كطالب',
    'Parent account information': 'بيانات حساب ولي الأمر',
    'Download center': 'مركز التحميل',
    'Academic performance overview': 'نظرة عامة على الأداء الدراسي',
    'Play and earn points': 'العب واكسب نقاط',
    'Online tests with questions': 'اختبارات أونلاين بأسئلة',
    'Your attendance record': 'سجل حضورك',
    'Download worksheets, complete, and upload': 'حمّل أوراق العمل وأنجزها ثم ارفعها',
    'School announcements and alerts': 'إعلانات المدرسة والتنبيهات',
    'Teacher communication': 'التواصل مع المعلم',
    'Manage your preferences': 'إدارة تفضيلاتك',
    'Downloadable academic reports': 'تقارير دراسية قابلة للتحميل',
    'Updates about your children': 'تحديثات عن أبنائك',
    'Parent-teacher communication': 'تواصل أولياء الأمور والمعلمين',
    'Monitor academic performance': 'متابعة الأداء الدراسي',
    'Track your child attendance': 'متابعة حضور ابنك/ابنتك',
    'Register teachers and assign them to classes': 'تسجيل المعلمين وتوزيعهم على الفصول',
    'Teaching staff management': 'إدارة الكادر التعليمي',
    'Student management (CRUD)': 'إدارة الطلاب',
    'Register students and manage class enrollments': 'تسجيل الطلاب وإدارة الالتحاق بالفصول',
    'Account security and notifications': 'أمان الحساب والإشعارات',
    'Timetable management': 'إدارة الجدول الدراسي',
    'Review requests and set a new password for the account': 'مراجعة الطلبات وتعيين كلمة مرور جديدة',
    'Review files, assignments, and exams uploaded by teachers': 'راجع الملفات والواجبات والامتحانات التي رفعها المعلمون',
    'Exportable school reports (PDF & CSV)': 'تقارير مدرسية قابلة للتصدير (PDF و CSV)',
    'School administration overview': 'نظرة عامة على إدارة المدرسة',
    'Course management': 'إدارة المقررات',
    'School-wide notifications': 'إشعارات على مستوى المدرسة',
    'Live counts from PostgreSQL': 'إحصاءات مباشرة من قاعدة البيانات',
    'Audit trail and user actions': 'سجل التدقيق وإجراءات المستخدمين',
    'Audit trail & activity log': 'سجل التدقيق والنشاط',
    'Performance and attendance reports': 'تقارير الأداء والحضور',
    'Class performance reports': 'تقارير أداء الفصل',
    'Reusable MCQ & essay questions for exams': 'أسئلة اختيار من متعدد ومقالية قابلة لإعادة الاستخدام',
    'Student submissions, exams, and alerts': 'تسليم الطلاب والامتحانات والتنبيهات',
    'Student & parent communication': 'التواصل مع الطلاب وأولياء الأمور',
    'Student engagement points': 'نقاط تفاعل الطلاب',
    'Create timed games anytime — students earn points by score': 'أنشئ ألعاباً مؤقتة — الطلاب يكسبون نقاطاً حسب النتيجة',
    'Create online tests with questions': 'إنشاء اختبارات أونلاين بأسئلة',
    'Upload and manage materials': 'رفع وإدارة المواد',
    'Class list and schedules': 'قائمة الفصول والجداول',
    'Mark and review attendance': 'تسجيل ومراجعة الحضور',
    'Create and grade assignments': 'إنشاء وتصحيح الواجبات',
    'Create and publish notices': 'إنشاء ونشر الإعلانات',
    'Download study materials and PDFs': 'تحميل المواد الدراسية وملفات PDF',
    'Access your courses, assignments, videos and academic progress': 'ادخل مقرراتك وواجباتك وفيديوهاتك وتقدمك الدراسي',
    'Exportable reports': 'تقارير قابلة للتصدير',
    'Fun timed quiz for the class': 'اختبار مرح مؤقت للفصل',
    'Push Notification Settings': 'إعدادات الإشعارات الفورية',

    /* —— Stats / cards —— */
    'Active Courses': 'المقررات النشطة',
    'Active Classes': 'الفصول النشطة',
    'Total Students': 'إجمالي الطلاب',
    'Attendance Rate': 'نسبة الحضور',
    'Due Assignments': 'واجبات مستحقة',
    'Late Arrivals': 'متأخرون',
    'Absences': 'غيابات',
    'Days Present': 'أيام الحضور',
    'Absence History': 'سجل الغياب',
    'Attendance Overview': 'نظرة عامة على الحضور',
    'Academic Performance': 'الأداء الأكاديمي',
    'Learning Engagement': 'التفاعل التعليمي',
    'Current Assignments': 'الواجبات الحالية',
    'Current Enrollments': 'التسجيلات الحالية',
    'Assignment Submissions': 'تسليمات الواجبات',
    'Grade Book': 'سجل الدرجات',
    'Grade Levels': 'المراحل الدراسية',
    'All Classes': 'كل الفصول',
    'All Actions': 'كل الإجراءات',
    'All requests': 'كل الطلبات',
    'All types': 'كل الأنواع',
    'All uploads': 'كل الرفعات',
    'Files': 'الملفات',
    'Files / materials': 'ملفات / مواد',
    'All teachers': 'كل المعلمين',
    'Content Review — مراجعة المحتوى': 'مراجعة المحتوى',
    'Files uploaded': 'ملفات مرفوعة',
    'Open file': 'فتح الملف',
    'Open link': 'فتح الرابط',
    'Review exam': 'مراجعة الامتحان',
    'Review game': 'مراجعة اللعبة',
    'Remove': 'حذف',
    'No teacher uploads yet.': 'لا توجد رفعات من المعلمين بعد.',
    'Remove this item from students?': 'حذف هذا العنصر عن الطلاب؟',
    'Draft': 'مسودة',
    'Published': 'منشور',
    'Library': 'المكتبة',
    'Search title, teacher, or class...': 'ابحث بالعنوان أو المعلم أو الفصل...',
    'Upload Audio — رفع صوت': 'رفع صوت',
    'Drop an audio file here or click to upload': 'أسقط ملف صوت هنا أو اضغط للرفع',
    'Send to class — إرسال لفصل': 'إرسال لفصل',
    'All students — كل الطلاب': 'كل الطلاب',
    'One person — شخص واحد': 'شخص واحد',
    'Whole class — فصل كامل': 'فصل كامل',
    'Play Audio': 'تشغيل الصوت',
    'Audio': 'صوت',
    'All students': 'كل الطلاب',
    'Default Class View': 'عرض الفصل الافتراضي',

    /* —— Forms / enrollment —— */
    'Student Code': 'كود الطالب',
    'Employee Code': 'كود الموظف',
    'Initial Password': 'كلمة المرور الأولية',
    'Auto-generated if empty': 'يُنشأ تلقائياً إن تُرك فارغاً',
    'Auto: 6-digit PIN': 'تلقائي: رمز من 6 أرقام',
    'Enrollment Date': 'تاريخ التسجيل',
    'Assigned Teacher': 'المعلم المعيّن',
    'Assistant Teacher': 'المعلم المساعد',
    'Guardian': 'ولي الأمر',
    'Guardian Information': 'بيانات ولي الأمر',
    'Address': 'العنوان',
    'Course Name': 'اسم المقرر',
    'Class / Course': 'الفصل / المقرر',
    'Exam Title': 'عنوان الامتحان',
    'Assignment title': 'عنوان الواجب',
    'Duration (minutes)': 'المدة (دقائق)',
    'Academic Term': 'الفصل الدراسي',
    'Academic Year / Term': 'العام / الفصل الدراسي',
    'Correct answer': 'الإجابة الصحيحة',
    'Correct': 'صحيح',
    'Essay': 'مقالي',
    'Essay / Short answer': 'مقالي / إجابة قصيرة',
    'Option 1': 'خيار 1',
    'Option 2': 'خيار 2',
    'Option 3': 'خيار 3',
    'Option 4': 'خيار 4',
    '— Select —': '— اختر —',
    '— Select class —': '— اختر الفصل —',
    '— Select term —': '— اختر الفصل الدراسي —',
    '— Select student —': '— اختر الطالب —',
    '— Select teacher —': '— اختر المعلم —',
    'Select a message': 'اختر رسالة',
    'Search students...': 'ابحث عن طلاب...',
    'e.g. Mid-Term Exam Reminder': 'مثال: تذكير باختبار منتصف الترم',
    'e.g. English': 'مثال: الإنجليزية',
    'e.g. Mr. Hassan Ali': 'مثال: أ. حسن علي',
    'e.g. 01012345678 or email@domain.com': 'مثال: 01012345678 أو email@domain.com',
    'e.g. BLS-2025-0142': 'مثال: BLS-2025-0142',
    'Write the announcement details…': 'اكتب تفاصيل الإعلان…',
    'Attachment (optional) — مرفق اختياري': 'مرفق اختياري',
    'PowerPoint, Excel, or image — max 80 MB': 'بوربوينت أو إكسل أو صورة — بحد أقصى 80 ميجا',
    'Title (optional — defaults to file name)': 'العنوان (اختياري — اسم الملف افتراضياً)',
    'Drop a file here or click to upload': 'أسقط ملفاً هنا أو اضغط للرفع',
    'Drop an image here or click to upload': 'أسقط صورة هنا أو اضغط للرفع',
    'Drop files or click to upload': 'أسقط ملفات أو اضغط للرفع',
    '6-digit authenticator code': 'رمز المصادقة المكوّن من 6 أرقام',
    'After creating:': 'بعد الإنشاء:',
    'After creating: add MCQ rounds →': 'بعد الإنشاء: أضف جولات اختيار من متعدد ←',

    /* —— Empty / status —— */
    'No notifications yet.': 'لا توجد إشعارات بعد.',
    'No announcements yet. Click “New Announcement” to publish one.': 'لا توجد إعلانات بعد. اضغط «إعلان جديد» للنشر.',
    'No teachers found.': 'لا يوجد معلمون.',
    'No students with points yet.': 'لا يوجد طلاب بنقاط بعد.',
    'Photo updated': 'تم تحديث الصورة',
    'Saved successfully': 'تم الحفظ بنجاح',
    'Failed': 'فشل',
    'PDF downloaded': 'تم تحميل PDF',
    'PDF export failed': 'فشل تصدير PDF',
    'Generating PDF…': 'جاري إنشاء PDF…',
    'Reports module not loaded — refresh the page': 'وحدة التقارير غير محمّلة — حدّث الصفحة',
    'Failed to load': 'فشل التحميل',

    /* —— Settings / notifs —— */
    'Email notifications': 'إشعارات البريد',
    'Email on new submissions': 'بريد عند التسليمات الجديدة',
    'Assignment reminders': 'تذكير بالواجبات',
    'Assignment submitted': 'تم تسليم الواجب',
    'Exam alerts': 'تنبيهات الامتحانات',
    'Exam submitted': 'تم تسليم الامتحان',
    'Attendance alerts': 'تنبيهات الحضور',
    'Attendance recorded': 'تم تسجيل الحضور',
    'Child grade updates': 'تحديثات درجات الأبناء',
    'Content uploaded': 'تم رفع المحتوى',

    /* —— Misc labels —— */
    /* Academic subject names are NOT translated here — use BLSSubjects.displayLabel(). */
    'Exam Questions': 'أسئلة الامتحان',
    'Add MCQ': 'إضافة اختيار من متعدد',
    'Add Essay': 'إضافة مقال',
    'Import from Bank': 'استيراد من البنك',
    'Grade Exam': 'تصحيح الامتحان',
    'Grade Submissions': 'تصحيح التسليمات',
    'No student submissions yet.': 'لا توجد تسليمات طلاب بعد.',
    'Results': 'النتائج',
    'Loading attempts…': 'جاري تحميل المحاولات…',
    'The exam submits automatically when time runs out.': 'يُسلَّم الامتحان تلقائيًا عند انتهاء الوقت.',
    'Time is up — submit your answers now. Auto-submit follows shortly.': 'انتهى الوقت — سلّم إجاباتك الآن. سيتم التسليم التلقائي بعد لحظات.',
    'DIGITAL': 'رقمي',
    'Learning Games — الألعاب': 'الألعاب التعليمية',
    'Learning Games — الألعاب التعليمية': 'الألعاب التعليمية',
    'Import Questions from PDF — استيراد من ملف PDF': 'استيراد أسئلة من ملف PDF',
    'Correct answer not detected — please verify': 'لم يُكتشف الجواب الصحيح — يرجى التحقق',
    'Manage reusable questions in': 'إدارة الأسئلة القابلة لإعادة الاستخدام في',
  },

  /* Regex templates for dynamic English strings */
  patterns: [
    [/^Good morning,\s*(.+)$/i, (_, n) => `صباح الخير، ${n}`],
    [/^Good afternoon,\s*(.+)$/i, (_, n) => `مساء الخير، ${n}`],
    [/^Good evening,\s*(.+)$/i, (_, n) => `مساء الخير، ${n}`],
    [/^Welcome,\s*(.+)$/i, (_, n) => `مرحباً، ${n}`],
    [/^You have (\d+) pending assignments and (\d+) exam\(s\) upcoming$/i,
      (_, a, e) => `لديك ${a} واجب${a === '1' ? '' : 'ات'} معلّق${a === '1' ? '' : 'ة'} و ${e} امتحان قادم`],
    [/^(\d+) students?\s*[·•]\s*(.+)$/i, (_, n, rest) => `${n} طالب · ${rest}`],
    [/^Failed to load:\s*(.+)$/i, (_, m) => `فشل التحميل: ${m}`],
    [/^Resolving password reset for:\s*(.+)$/i, (_, n) => `معالجة إعادة تعيين كلمة المرور لـ: ${n}`],
    [/^Could not load announcements:\s*(.+)$/i, (_, m) => `تعذر تحميل الإعلانات: ${m}`],
    [/^Announcement published\.\s*Students notified:\s*(\d+),\s*push sent:\s*(\d+)\.?$/i,
      (_, n, p) => `تم نشر الإعلان. تم إشعار ${n} طالب، وإرسال ${p} إشعار فوري.`],
    // Do NOT match "Published … — {authored body}" — announcements stay protected.
    [/^Please enter a title\.$/i, () => 'يرجى إدخال عنوان.'],
    [/^Failed to publish announcement\.$/i, () => 'فشل نشر الإعلان.'],
    [/^Could not open file$/i, () => 'تعذر فتح الملف'],
    [/^File too large \(max 100 MB\)\.$/i, () => 'الملف كبير جداً (الحد الأقصى 100 ميجا). للحصة الطويلة استخدم يوتيوب.'],
    [/^File too large \(max 80 MB\)\.$/i, () => 'الملف كبير جداً (الحد الأقصى 80 ميجا).'],
    [/^File too large \(max 30 MB\)\.$/i, () => 'الملف كبير جداً (الحد الأقصى 30 ميجا).'],
    [/^Failed to fetch$/i, () => 'فشل الرفع. خلّي الشاشة مفتوحة وجرب تاني على واي فاي.'],
    [/^Loading.+$/i, (full) => {
      const map = {
        'Loading…': 'جاري التحميل…',
        'Loading...': 'جاري التحميل...',
        'Loading dashboard…': 'جاري تحميل لوحة التحكم…',
        'Loading content…': 'جاري تحميل المحتوى…',
        'Loading progress…': 'جاري تحميل التقدم…',
        'Loading messages…': 'جاري تحميل الرسائل…',
        'Loading children…': 'جاري تحميل الأبناء…',
        'Loading classes…': 'جاري تحميل الفصول…',
        'Loading games…': 'جاري تحميل الألعاب…',
        'Loading reports…': 'جاري تحميل التقارير…',
      };
      return map[full] || full.replace(/^Loading/i, 'جاري التحميل');
    }],
  ],

  nav: {
    dashboard: { en: 'Dashboard', ar: 'لوحة التحكم' },
    assignments: { en: 'Assignments', ar: 'الواجبات' },
    attendance: { en: 'Attendance', ar: 'الحضور' },
    grades: { en: 'My Grades', ar: 'درجاتي' },
    exams: { en: 'Exams', ar: 'الامتحانات' },
    games: { en: 'Games', ar: 'الألعاب' },
    materials: { en: 'Study Materials', ar: 'المواد الدراسية' },
    messages: { en: 'Messages', ar: 'الرسائل' },
    notifications: { en: 'Notifications', ar: 'الإشعارات' },
    profile: { en: 'Profile', ar: 'الملف الشخصي' },
    settings: { en: 'Settings', ar: 'الإعدادات' },
    'child-progress': { en: 'Child Progress', ar: 'تقدم الطالب' },
    reports: { en: 'Reports', ar: 'التقارير' },
    classes: { en: 'My Classes', ar: 'فصولي' },
    students: { en: 'Students', ar: 'الطلاب' },
    'question-bank': { en: 'Question Bank', ar: 'بنك الأسئلة' },
    leaderboard: { en: 'Leaderboard', ar: 'لوحة المتصدرين' },
    'content-library': { en: 'Content Library', ar: 'مكتبة المحتوى' },
    announcements: { en: 'Announcements', ar: 'الإعلانات' },
    analytics: { en: 'Analytics', ar: 'التحليلات' },
    'activity-log': { en: 'Activity Log', ar: 'سجل النشاط' },
    'student-enrollment': { en: 'Student Enrollment', ar: 'تسجيل الطلاب' },
    parents: { en: 'Parents', ar: 'أولياء الأمور' },
    accounts: { en: 'Accounts Management', ar: 'إدارة الحسابات' },
    teachers: { en: 'Teachers', ar: 'المعلمون' },
    'teacher-assignment': { en: 'Teacher Assignment', ar: 'توزيع المعلمين' },
    admins: { en: 'Admins', ar: 'حسابات الإدارة' },
    courses: { en: 'Courses', ar: 'المقررات' },
    schedule: { en: 'Schedule', ar: 'الجدول الدراسي' },
    'weekly-plan': { en: 'Weekly Plan', ar: 'الخطة الأسبوعية' },
    'password-requests': { en: 'Password Requests', ar: 'طلبات كلمة المرور' },
    'content-review': { en: 'Content Review', ar: 'مراجعة المحتوى' },
    hods: { en: 'HODs', ar: 'رؤساء الأقسام' },
    points: { en: 'Student Points', ar: 'نقاط الطلاب' },
  },

  sections: {
    MAIN: { en: 'MAIN', ar: 'الرئيسية' },
    COMMUNICATION: { en: 'COMMUNICATION', ar: 'التواصل' },
    ACCOUNT: { en: 'ACCOUNT', ar: 'الحساب' },
    OVERVIEW: { en: 'OVERVIEW', ar: 'نظرة عامة' },
    CONTENT: { en: 'CONTENT', ar: 'المحتوى' },
    MANAGEMENT: { en: 'MANAGEMENT', ar: 'الإدارة' },
    MONITORING: { en: 'MONITORING', ar: 'المراقبة' },
    SYSTEM: { en: 'SYSTEM', ar: 'النظام' },
  },

  mobileBar: {
    Home: { en: 'Home', ar: 'الرئيسية' },
    Tasks: { en: 'Tasks', ar: 'واجبات' },
    Exams: { en: 'Exams', ar: 'امتحانات' },
    Chat: { en: 'Chat', ar: 'رسائل' },
    Alerts: { en: 'Alerts', ar: 'تنبيهات' },
    Progress: { en: 'Progress', ar: 'تقدم' },
    Profile: { en: 'Profile', ar: 'حسابي' },
    Students: { en: 'Students', ar: 'طلاب' },
    Reports: { en: 'Reports', ar: 'تقارير' },
    Settings: { en: 'Settings', ar: 'إعدادات' },
    Accounts: { en: 'Accounts', ar: 'حسابات' },
    Alerts: { en: 'Alerts', ar: 'تنبيهات' },
  },

  init() {
    this._buildReverse();
    const stored = this._readStored();
    this._lang = stored || 'en';
    this._langReady = true;
    this._bindClicks();
    this.apply();
    this.mountSwitcher();
    // If sidebar already rendered before i18n finished, rebuild chrome in current lang
    if (window.BLS && BLS._lastPageOpts) this._refreshUi();
    window.addEventListener('storage', (e) => {
      if (e.key === this.KEY && e.newValue) {
        this._lang = e.newValue === 'ar' ? 'ar' : 'en';
        this._langReady = true;
        this._refreshUi();
      }
    });
  },

  _readStored() {
    try {
      const v = localStorage.getItem(this.KEY);
      if (v === 'ar' || v === 'en') return v;
    } catch (_) { /* ignore */ }
    const d = document.documentElement.dataset.lang;
    return (d === 'ar' || d === 'en') ? d : '';
  },

  _buildReverse() {
    if (this._arToEn) return;
    const map = {};
    const add = (en, ar) => {
      if (!en || !ar || en === ar) return;
      map[String(ar).trim()] = String(en).trim();
    };
    Object.entries(this.phrases || {}).forEach(([en, ar]) => add(en, ar));
    Object.values(this.dict || {}).forEach((pack) => {
      if (pack && pack !== this.dict.en) {
        Object.entries(pack).forEach(([key, ar]) => add((this.dict.en && this.dict.en[key]) || key, ar));
      }
    });
    ['nav', 'sections', 'mobileBar'].forEach((group) => {
      Object.values(this[group] || {}).forEach((pack) => {
        if (pack && pack.en && pack.ar) add(pack.en, pack.ar);
      });
    });
    this._arToEn = map;
  },

  /**
   * Capture a stable UI English source for chrome nodes.
   * NEVER reverse-map Arabic → English — that turned authored Arabic into UI English.
   */
  _englishSource(text) {
    const s = String(text || '').trim();
    if (!s) return s;
    if (this.phrases[s]) return s; // already an English UI key
    // Do not strip " — " tails. Do not _arToEn reverse.
    return s;
  },

  _bindClicks() {
    if (this._delegated) return;
    this._delegated = true;
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-lang]');
      if (!btn) return;
      if (!btn.classList.contains('bls-lang-btn')
        && !btn.classList.contains('lang-btn')
        && !btn.classList.contains('sb-lang-btn')) return;
      e.preventDefault();
      this.set(btn.getAttribute('data-lang'));
    });
  },

  get() {
    if (this._langReady && (this._lang === 'ar' || this._lang === 'en')) return this._lang;
    return this._readStored() || 'en';
  },

  isAr() {
    return this.get() === 'ar';
  },

  t(key) {
    const lang = this.get();
    return (this.dict[lang] && this.dict[lang][key])
      || (this.dict.en && this.dict.en[key])
      || key;
  },

  /** Translate any UI string (for JS-built HTML / toasts) */
  tx(text) {
    if (text == null || text === '') return text;
    return this.phrase(String(text));
  },

  /** "English — عربي" → pick side by current language */
  bilingual(raw) {
    if (raw == null) return '';
    const s = String(raw);
    const parts = s.split(/\s+[—–]\s+/);
    if (parts.length >= 2) {
      return this.isAr() ? parts[parts.length - 1].trim() : parts[0].trim();
    }
    if (this.isAr() && this.phrases[s]) return this.phrases[s];
    return s;
  },

  /** Only split known UI bilingual labels — never arbitrary live/API content. */
  _isKnownBilingual(s) {
    if (!s || !/\s[—–]\s/.test(s)) return false;
    if (this.phrases[s]) return true;
    // Known static UI pattern: ASCII label — Arabic label (both short).
    const parts = s.split(/\s+[—–]\s+/);
    if (parts.length !== 2) return false;
    const [en, ar] = parts;
    if (en.length > 80 || ar.length > 80) return false;
    const hasArabic = /[\u0600-\u06FF]/.test(ar);
    const enLooksUi = /^[\w\s/&+',.():%-]+$/i.test(en.trim());
    return hasArabic && enLooksUi;
  },

  /**
   * UI dictionary only.
   * - AR mode: English UI key → Arabic (phrases / patterns)
   * - EN mode: leave text unchanged (never reverse Arabic authored → English)
   * Never bilingual-split. Never language-detect authored content.
   */
  phrase(text) {
    if (!text) return text;
    const s = String(text).trim();
    if (this._looksAuthored(s)) return s;
    // EN UI: keep as written. Chrome restore uses WeakMap English keys, not AR→EN.
    if (!this.isAr()) return s;
    if (this.phrases[s]) return this.phrases[s];
    for (let i = 0; i < this.patterns.length; i++) {
      const [re, fn] = this.patterns[i];
      const m = s.match(re);
      if (m) return fn(...m);
    }
    return s;
  },

  navLabel(item) {
    if (!item) return '';
    if (this.isAr()) {
      if (item.labelAr) return item.labelAr;
      const pack = this.nav[item.id];
      if (pack?.ar) return pack.ar;
      if (item.label && this.phrases[item.label]) return this.phrases[item.label];
    }
    return item.label || this.nav[item.id]?.en || '';
  },

  sectionTitle(title, titleAr) {
    if (this.isAr()) {
      if (titleAr) return titleAr;
      const pack = this.sections[title];
      if (pack?.ar) return pack.ar;
      if (title && this.phrases[title]) return this.phrases[title];
    }
    return title;
  },

  mobileLabel(label) {
    const pack = this.mobileBar[label];
    if (pack) return pack[this.get()] || pack.en || label;
    return this.isAr() ? (this.phrases[label] || label) : label;
  },

  signOutLabel() {
    return this.t('nav.signout');
  },

  set(lang) {
    const next = lang === 'ar' ? 'ar' : 'en';
    if (this._langReady && this._lang === next) {
      this.apply();
      this._syncSwitcher();
      return;
    }
    this._lang = next;
    this._langReady = true;
    try { localStorage.setItem(this.KEY, next); } catch (_) { /* ignore */ }
    try {
      document.documentElement.lang = next;
      document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr';
      document.documentElement.dataset.lang = next;
    } catch (_) { /* ignore */ }
    this._refreshUi();
    this._syncSwitcher();
  },

  toggle() {
    this.set(this.get() === 'ar' ? 'en' : 'ar');
  },

  /**
   * Regions the TreeWalker must NEVER enter.
   * Authored / live / identity content stays byte-stable across language switches.
   * Rule: if uncertain whether text is UI or authored → protect it.
   */
  PROTECTED_CLOSEST: [
    '[data-authored-content]',
    '[data-no-translate]',
    '[data-exam-authored]',
    '[data-no-i18n]',
    '[translate="no"]',
    '[contenteditable="true"]',
    'textarea',
    'input',
    '.bls-lang-switch',
    '.sb-lang',
    '.sb-user',
    '.i18n-en',
    '.i18n-ar',
    '.data-table tbody',
    '.msg-thread',
    '.msg-body',
    '.msg-bubble',
    '.msg-bubble-body',
    '[data-msg-body]',
    '.msg-preview',
    '.toast-container',
    '[data-live]',
    '.portal-hero-media',
    '.portal-icon',
    '.chart-area',
    '.academic-subject',
    '.teacher-label',
    '.exam-subject',
    '.exam-authored',
    '.exam-li-info h5',
    '.exam-question-prompt',
    '.exam-question-header',
    '.exam-choice-text',
    '.exam-choice',
    '.exam-question-points',
    '.exam-choices',
    '.exam-q-card',
    '#exam-take-modal [data-exam-authored]',
    '#exam-builder-modal [data-exam-authored]',
    '#exam-grader-modal [data-exam-authored]',
    '#exam-student-review-modal [data-exam-authored]',
    '#exam-attempt-review-modal [data-exam-authored]',
    '.announcement-body',
    '.announcement-title',
    '.announcement-meta',
    '.assign-body',
    '.assign-title',
    '.assign-card h5',
    '.assign-card > p',
    '.wp-card-title',
    '.wp-card-notes',
    '.nt-detail-title',
    '.nt-detail-body',
    '.nt-detail-meta',
    '.list-item .li-info h5',
    '.list-item .li-info p',
    '.lg-q-prompt',
    '.lg-start-title',
    '.lg-ans',
    '[data-game-authored]',
    '[data-lesson-authored]',
    '[data-message-authored]',
    '[data-announcement-authored]',
    '[data-assignment-authored]',
    '[data-schedule-authored]',
    '[data-material-authored]',
    '[data-weekly-plan-authored]',
    '[data-notification-authored]',
    '.person-name',
    '.student-name',
    '.user-name',
  ].join(', '),

  /**
   * Chrome-only roots — NEVER walk document.body or .content.
   * TreeWalker only touches known chrome shells.
   * Authored content inside these roots must use data-no-translate / data-*-authored.
   */
  _chromeScopes() {
    return [
      document.getElementById('sidebar'),
      document.getElementById('topbar'),
      document.querySelector('.topbar'),
      document.querySelector('.bls-mobile-bar'),
      document.querySelector('.login-card'),
      document.querySelector('.login-wrap'),
      document.querySelector('.login-wrapper'),
      document.querySelector('.auth-panel'),
      document.querySelector('.portal-nav'),
      document.querySelector('.portal-actions'),
      ...document.querySelectorAll('[data-bls-ui]'),
      ...document.querySelectorAll('.sec-header'),
      ...document.querySelectorAll('.modal-footer, .modal-header h3.bls-ui-label'),
      ...document.querySelectorAll('.filter-chips, .filter-chip'),
      ...document.querySelectorAll('.stat-card > p, .qa-card > h5, .qa-card > p'),
    ].filter(Boolean);
  },

  /** True if this node sits inside protected / authored content. */
  isProtectedNode(node) {
    const el = node?.nodeType === 1 ? node : node?.parentElement;
    if (!el || !el.closest) return true;
    if (el.closest(this.PROTECTED_CLOSEST)) return true;
    // Authored exam content only — UI chrome inside exam modals remains free to translate.
    if (el.closest('[data-exam-authored], [translate="no"], .exam-authored, .exam-question-prompt, .exam-question-header, .exam-choice-text, .exam-choice, .exam-question-points, .exam-choices, .exam-q-card')) return true;
    return false;
  },

  /**
   * Heuristic refuse for free-text (JS tx/phrase callers).
   * Dictionary collisions must NOT force translation of authored text —
   * DOM walking is opt-in via _isUiTranslateTarget instead.
   */
  _looksAuthored(text) {
    const s = String(text || '').trim();
    if (!s) return false;
    // Mixed EN+AR long strings stay untouched.
    const hasAr = /[\u0600-\u06FF]/.test(s);
    const hasLat = /[A-Za-z]{3,}/.test(s);
    if (hasAr && hasLat && s.length >= 12) return true;
    // Any Arabic free text that is not being walked as UI chrome stays as-is in phrase().
    // (UI Arabic labels are restored via WeakMap English keys / sidebar rebuild, not AR→EN.)
    if (hasAr && s.length >= 2 && !this.phrases[s]) return true;
    // Foreign-language academic content (German / French diacritics).
    if (/[äöüÄÖÜßéèêëàâçœŒîïùûÉÈÊÀÂÇÎÏÙÛ]/.test(s)) return true;
    if (/\?\s*$/.test(s) && s.length > 18) return true;
    if (s.length > 90) return true;
    if ((s.match(/[.!?](\s|$)/g) || []).length >= 2 && s.length > 40) return true;
    return false;
  },

  /** Opt-in UI chrome only — never translate arbitrary content nodes. */
  _isUiTranslateTarget(el) {
    if (!el || !el.closest) return false;
    return !!el.closest([
      '[data-bls-ui]',
      '[data-i18n]',
      '[data-en][data-ar]',
      '[data-bls-bi]',
      '[data-i18n-placeholder]',
      '.bls-ui-label',
      '.filter-chip',
      '.filter-chips',
      '.sb-nav',
      '.sb-link',
      '.sb-section-title',
      '.mobile-nav',
      '.bls-mobile-bar',
      '.topbar .tb-actions',
      'label.remember',
      '.login-card',
      '.login-wrap',
      '.auth-panel',
      '.portal-nav',
      '.portal-actions',
      '.modal-footer',
      '.stat-card > p',
      '.qa-card > h5',
      '.qa-card > p',
    ].join(', '));
  },

  _translateAttr(el, attr) {
    if (this.isProtectedNode(el)) return;
    if (!this._isUiTranslateTarget(el)) return;
    const cur = el.getAttribute(attr);
    if (!cur) return;
    if (this._looksAuthored(cur)) return;
    if (!this._attrSrc) this._attrSrc = new WeakMap();
    let bag = this._attrSrc.get(el);
    if (!bag) { bag = {}; this._attrSrc.set(el, bag); }
    if (bag[attr] == null) bag[attr] = this._englishSource(cur);
    const src = bag[attr] || cur;
    if (this._looksAuthored(src)) return;
    // Only rewrite known English UI keys / patterns.
    if (!(this.phrases[src] || this._matchedPattern(src))) return;
    el.setAttribute(attr, this.phrase(src));
  },

  _translateTextNode(node) {
    if (this.isProtectedNode(node)) return;
    const parent = node.parentElement;
    if (!this._isUiTranslateTarget(parent)) return;
    const raw = node.nodeValue;
    if (raw == null) return;
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (/^[\d.%+\-\s:/]+$/.test(trimmed)) return;
    if (/@/.test(trimmed) && !/\s/.test(trimmed)) return;
    if (this._looksAuthored(trimmed)) return;
    if (!this._textSrc) this._textSrc = new WeakMap();
    if (!this._textSrc.has(node)) this._textSrc.set(node, this._englishSource(trimmed));
    const src = this._textSrc.get(node) || trimmed;
    if (this._looksAuthored(src)) return;
    // Opt-in chrome: only known English UI keys / AR patterns.
    if (!(this.phrases[src] || this._matchedPattern(src))) return;
    const out = this.phrase(src);
    if (out !== trimmed) {
      node.nodeValue = raw.replace(trimmed, out);
    }
  },

  _matchedPattern(s) {
    if (!this.isAr()) return false;
    for (let i = 0; i < this.patterns.length; i++) {
      if (this.patterns[i][0].test(s)) return true;
    }
    return false;
  },

  _walkTranslate(root) {
    if (!root || this.isProtectedNode(root)) return;
    const skipTags = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'SVG', 'NOSCRIPT', 'INPUT']);
    const skipClosest = this.PROTECTED_CLOSEST;

    root.querySelectorAll('input[placeholder], textarea[placeholder]').forEach((el) => {
      if (el.closest(skipClosest) || this.isProtectedNode(el)) return;
      this._translateAttr(el, 'placeholder');
    });
    root.querySelectorAll('[title]').forEach((el) => {
      if (el.closest(skipClosest) || this.isProtectedNode(el)) return;
      this._translateAttr(el, 'title');
    });
    root.querySelectorAll('[aria-label]').forEach((el) => {
      if (el.closest(skipClosest) || this.isProtectedNode(el)) return;
      this._translateAttr(el, 'aria-label');
    });

    if (!document.createTreeWalker) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const p = node.parentElement;
        if (!p || skipTags.has(p.tagName)) return NodeFilter.FILTER_REJECT;
        if (p.closest(skipClosest)) return NodeFilter.FILTER_REJECT;
        if (this.isProtectedNode(node)) return NodeFilter.FILTER_REJECT;
        if (p.tagName === 'INPUT' || p.tagName === 'TEXTAREA') return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((n) => this._translateTextNode(n));
  },

  apply() {
    const lang = this.get();
    const root = document.documentElement;
    root.lang = lang;
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
    root.dataset.lang = lang;

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      if (this.isProtectedNode(el)) return;
      const key = el.getAttribute('data-i18n');
      if (!key) return;
      el.textContent = this.t(key);
    });

    document.querySelectorAll('[data-en][data-ar]').forEach((el) => {
      if (this.isProtectedNode(el)) return;
      el.textContent = this.isAr() ? el.getAttribute('data-ar') : el.getAttribute('data-en');
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      if (this.isProtectedNode(el)) return;
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.placeholder = this.t(key);
    });

    // Explicit bilingual UI only — never auto-split arbitrary headers (exam titles).
    document.querySelectorAll('[data-bls-bi]').forEach((el) => {
      if (this.isProtectedNode(el)) return;
      const raw = el.getAttribute('data-bls-bi-src') || el.getAttribute('data-bls-bi') || el.textContent;
      if (!raw || !/\s[—–]\s/.test(raw)) return;
      if (!el.getAttribute('data-bls-bi-src')) el.setAttribute('data-bls-bi-src', String(raw).trim());
      el.textContent = this.bilingual(el.getAttribute('data-bls-bi-src'));
    });

    // Chrome / explicit UI only — do NOT walk .content (that caused bad + exam translations).
    const scopes = this._chromeScopes();
    if (scopes.length) {
      scopes.forEach((el) => this._walkTranslate(el));
    }

    // Remember-me label: keep checkbox, translate trailing text
    document.querySelectorAll('label.remember').forEach((el) => {
      if (this.isProtectedNode(el)) return;
      const input = el.querySelector('input');
      if (!input) return;
      const src = el.getAttribute('data-bls-ph-src') || 'Remember me';
      if (!el.getAttribute('data-bls-ph-src')) el.setAttribute('data-bls-ph-src', src);
      el.innerHTML = '';
      el.appendChild(input);
      el.appendChild(document.createTextNode(' ' + this.phrase(el.getAttribute('data-bls-ph-src'))));
    });
  },

  _refreshUi() {
    if (this._refreshing) return;
    this._refreshing = true;
    try {
      if (window.BLS && BLS._lastPageOpts && (typeof BLS_NAV !== 'undefined' || window.BLS_NAV)) {
        const opts = BLS._lastPageOpts;
        const navCfg = typeof BLS_NAV !== 'undefined' ? BLS_NAV : window.BLS_NAV;
        const config = navCfg[opts.role];
        if (config) {
          try {
            BLS._renderSidebar(opts.role, config, opts.page);
            BLS._renderTopbar(opts);
            BLS._renderMobileBar(opts.role, opts.page);
            BLS._bindNavClose();
            if (window.BLSApp?.applyStoredPrefs) BLSApp.applyStoredPrefs();
          } catch (_) { /* ignore */ }
        }
      }
      this.apply();
      this.mountSwitcher();
      this._syncSwitcher();
      window.dispatchEvent(new CustomEvent('bls:lang', { detail: { lang: this.get() } }));
    } finally {
      this._refreshing = false;
    }
  },

  /** Floating EN/عربي on public pages; portal + dashboards use in-page controls */
  mountSwitcher() {
    const skipFloat = document.body.classList.contains('dashboard-layout')
      || document.body.classList.contains('portal-page');
    const existing = document.getElementById('bls-lang-switch');
    if (skipFloat) {
      if (existing) existing.remove();
      this._syncSwitcher();
      return;
    }
    if (existing) {
      this._syncSwitcher();
      return;
    }
    const wrap = document.createElement('div');
    wrap.id = 'bls-lang-switch';
    wrap.className = 'bls-lang-switch';
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', 'Language');
    wrap.innerHTML = `
      <button type="button" class="bls-lang-btn" data-lang="en" aria-label="English">EN</button>
      <button type="button" class="bls-lang-btn" data-lang="ar" aria-label="العربية">عربي</button>`;
    document.body.appendChild(wrap);
    this._syncSwitcher();
  },

  sidebarBlock() {
    const lang = this.get();
    return `
      <div class="sb-lang">
        <div class="sb-sec-title">${this.t('nav.language')}</div>
        <div class="sb-lang-row" role="group" aria-label="${this.t('nav.language')}">
          <button type="button" class="sb-lang-btn ${lang === 'en' ? 'active' : ''}" data-lang="en">EN</button>
          <button type="button" class="sb-lang-btn ${lang === 'ar' ? 'active' : ''}" data-lang="ar">عربي</button>
        </div>
      </div>`;
  },

  _syncSwitcher() {
    const lang = this.get();
    document.querySelectorAll('.bls-lang-btn, .lang-btn[data-lang], .sb-lang-btn[data-lang]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-lang') === lang);
    });
  },
};

window.BLSLang = BLSLang;
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => BLSLang.init());
} else {
  BLSLang.init();
}
