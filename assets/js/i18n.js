/* Bristol LMS — Arabic / English language switch (full UI) */
(function earlyLang() {
  try {
    const v = localStorage.getItem('bls_lang');
    if (v === 'ar' || v === 'en') {
      document.documentElement.lang = v;
      document.documentElement.dir = v === 'ar' ? 'rtl' : 'ltr';
      document.documentElement.dataset.lang = v;
    } else {
      document.documentElement.dataset.lang = 'en';
    }
  } catch (_) {
    document.documentElement.dataset.lang = 'en';
  }
})();

const BLSLang = {
  KEY: 'bls_lang',
  _lang: 'en',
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
    'Child Progress': 'تقدم الأبناء',
    'Reports': 'التقارير',
    'My Classes': 'فصولي',
    'Students': 'الطلاب',
    'Question Bank': 'بنك الأسئلة',
    'Leaderboard': 'المتصدرون',
    'Content Library': 'مكتبة المحتوى',
    'Announcements': 'الإعلانات',
    'Analytics': 'التحليلات',
    'Activity Log': 'سجل النشاط',
    'Student Enrollment': 'تسجيل الطلاب',
    'Teachers': 'المعلمون',
    'Teacher Assignment': 'توزيع المعلمين',
    'Courses': 'المقررات',
    'Schedule': 'الجدول',
    'Password Requests': 'طلبات كلمة المرور',
    'Sign Out': 'تسجيل الخروج',
    'Language': 'اللغة',
    'LANGUAGE SCHOOL': 'مدرسة اللغات',
    'MAIN': 'الرئيسية',
    'COMMUNICATION': 'التواصل',
    'ACCOUNT': 'الحساب',
    'OVERVIEW': 'نظرة عامة',
    'CONTENT': 'المحتوى',
    'MANAGEMENT': 'الإدارة',
    'SYSTEM': 'النظام',
    'Home': 'الرئيسية',
    'Tasks': 'واجبات',
    'Chat': 'رسائل',
    'Alerts': 'تنبيهات',
    'Progress': 'تقدم',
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
    'Recent Content': 'المحتوى الأخير',
    'Course Progress': 'تقدم المقررات',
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
    'Exportable school reports (PDF & CSV)': 'تقارير مدرسية قابلة للتصدير (PDF و CSV)',
    'School administration overview': 'نظرة عامة على إدارة المدرسة',
    'Course management': 'إدارة المقررات',
    'School-wide notifications': 'إشعارات على مستوى المدرسة',
    'Live counts from PostgreSQL': 'إحصاءات مباشرة من قاعدة البيانات',
    'Audit trail and user actions': 'سجل التدقيق وإجراءات المستخدمين',
    'Audit trail & activity log': 'سجل التدقيق والنشاط',
    'Performance and attendance reports': 'تقارير الأداء والحضور',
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
    'Academic Performance': 'الأداء الدراسي',
    'Learning Engagement': 'التفاعل التعليمي',
    'Current Assignments': 'الواجبات الحالية',
    'Current Enrollments': 'التسجيلات الحالية',
    'Assignment Submissions': 'تسليمات الواجبات',
    'Grade Book': 'سجل الدرجات',
    'Grade Levels': 'المراحل الدراسية',
    'All Classes': 'كل الفصول',
    'All Actions': 'كل الإجراءات',
    'All requests': 'كل الطلبات',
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
    'PowerPoint, Excel, or image — max 30 MB': 'بوربوينت أو إكسل أو صورة — بحد أقصى 30 ميجا',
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
    'Mathematics': 'الرياضيات',
    'Science': 'العلوم',
    'Arabic': 'العربية',
    'English': 'الإنجليزية',
    'English Language': 'اللغة الإنجليزية',
    'Social Studies': 'الدراسات الاجتماعية',
    'Advanced English': 'إنجليزية متقدمة',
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
    [/^Published\s+(.+)\s+[•·]\s*(.+)$/i, (_, when, reach) => `نُشر ${when} • ${reach}`],
    [/^No announcements yet\. Click .New Announcement. to publish one\.$/i,
      () => 'لا توجد إعلانات بعد. اضغط «إعلان جديد» للنشر.'],
    [/^Please enter a title\.$/i, () => 'يرجى إدخال عنوان.'],
    [/^Failed to publish announcement\.$/i, () => 'فشل نشر الإعلان.'],
    [/^Could not open file$/i, () => 'تعذر فتح الملف'],
    [/^File too large \(max 30 MB\)\.$/i, () => 'الملف كبير جداً (الحد الأقصى 30 ميجا).'],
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
    'child-progress': { en: 'Child Progress', ar: 'تقدم الأبناء' },
    reports: { en: 'Reports', ar: 'التقارير' },
    classes: { en: 'My Classes', ar: 'فصولي' },
    students: { en: 'Students', ar: 'الطلاب' },
    'question-bank': { en: 'Question Bank', ar: 'بنك الأسئلة' },
    leaderboard: { en: 'Leaderboard', ar: 'المتصدرون' },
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
    schedule: { en: 'Schedule', ar: 'الجدول' },
    'password-requests': { en: 'Password Requests', ar: 'طلبات كلمة المرور' },
  },

  sections: {
    MAIN: { en: 'MAIN', ar: 'الرئيسية' },
    COMMUNICATION: { en: 'COMMUNICATION', ar: 'التواصل' },
    ACCOUNT: { en: 'ACCOUNT', ar: 'الحساب' },
    OVERVIEW: { en: 'OVERVIEW', ar: 'نظرة عامة' },
    CONTENT: { en: 'CONTENT', ar: 'المحتوى' },
    MANAGEMENT: { en: 'MANAGEMENT', ar: 'الإدارة' },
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
    this._lang = this.get();
    this._bindClicks();
    this.apply();
    this.mountSwitcher();
    // If sidebar already rendered before i18n finished, rebuild chrome in current lang
    if (window.BLS && BLS._lastPageOpts) this._refreshUi();
    window.addEventListener('storage', (e) => {
      if (e.key === this.KEY && e.newValue) {
        this._lang = e.newValue === 'ar' ? 'ar' : 'en';
        this.apply();
        this._refreshUi();
      }
    });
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
    try {
      const v = localStorage.getItem(this.KEY);
      if (v === 'ar' || v === 'en') return v;
    } catch (_) { /* ignore */ }
    const d = document.documentElement.dataset.lang;
    if (d === 'ar' || d === 'en') return d;
    return 'en';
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

  phrase(text) {
    if (!text) return text;
    const s = String(text).trim();
    if (!this.isAr()) {
      // English: only collapse known bilingual UI labels, never live content.
      if (this._isKnownBilingual(s)) return this.bilingual(s);
      return s;
    }
    if (this._isKnownBilingual(s)) return this.bilingual(s);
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
    this._lang = next;
    try { localStorage.setItem(this.KEY, next); } catch (_) { /* ignore */ }
    this.apply();
    this._refreshUi();
    this._syncSwitcher();
  },

  toggle() {
    this.set(this.get() === 'ar' ? 'en' : 'ar');
  },

  _translateAttr(el, attr) {
    const cur = el.getAttribute(attr);
    if (!cur) return;
    if (!this._attrSrc) this._attrSrc = new WeakMap();
    let bag = this._attrSrc.get(el);
    if (!bag) { bag = {}; this._attrSrc.set(el, bag); }
    if (bag[attr] == null) bag[attr] = cur;
    const src = bag[attr];
    el.setAttribute(attr, this.isAr() ? this.phrase(src) : (
      /\s[—–]\s/.test(src) ? this.bilingual(src) : src
    ));
  },

  _translateTextNode(node) {
    const raw = node.nodeValue;
    if (raw == null) return;
    const trimmed = raw.trim();
    if (!trimmed) return;
    // Skip pure numbers / codes / emails
    if (/^[\d.%+\-\s:/]+$/.test(trimmed)) return;
    if (/@/.test(trimmed) && !/\s/.test(trimmed)) return;
    if (!this._textSrc) this._textSrc = new WeakMap();
    if (!this._textSrc.has(node)) this._textSrc.set(node, trimmed);
    const src = this._textSrc.get(node);
    const out = this.phrase(src);
    if (out !== trimmed) {
      node.nodeValue = raw.replace(trimmed, out);
    } else if (!this.isAr() && trimmed !== src) {
      node.nodeValue = raw.replace(trimmed, src);
    }
  },

  _walkTranslate(root) {
    if (!root) return;
    const skipTags = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'SVG', 'NOSCRIPT']);
    // Skip live/API regions — only chrome labels should be auto-walked.
    const skipClosest = '.bls-lang-switch, .sb-lang, .i18n-en, .i18n-ar, [data-no-i18n], [contenteditable="true"], .content, .sec-card, .data-table, .msg-layout, .toast-container, [data-live]';

    root.querySelectorAll('input[placeholder], textarea[placeholder]').forEach((el) => {
      if (el.closest(skipClosest)) return;
      this._translateAttr(el, 'placeholder');
    });
    root.querySelectorAll('[title]').forEach((el) => {
      if (el.closest(skipClosest)) return;
      this._translateAttr(el, 'title');
    });
    root.querySelectorAll('[aria-label]').forEach((el) => {
      if (el.closest(skipClosest)) return;
      this._translateAttr(el, 'aria-label');
    });

    if (!document.createTreeWalker) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const p = node.parentElement;
        if (!p || skipTags.has(p.tagName)) return NodeFilter.FILTER_REJECT;
        if (p.closest(skipClosest)) return NodeFilter.FILTER_REJECT;
        if (p.closest('option') && p.tagName === 'OPTION') return NodeFilter.FILTER_ACCEPT;
        // Don't translate user-typed values inside inputs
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
      const key = el.getAttribute('data-i18n');
      if (!key) return;
      el.textContent = this.t(key);
    });

    document.querySelectorAll('[data-en][data-ar]').forEach((el) => {
      el.textContent = this.isAr() ? el.getAttribute('data-ar') : el.getAttribute('data-en');
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.placeholder = this.t(key);
    });

    // Preferred explicit bilingual sources
    document.querySelectorAll('[data-bls-bi], .sec-header h4, .sec-header .link, .topbar h2, .topbar p, .form-header h3, .form-header p, .fg > label, .login-hint > div, .login-center > p').forEach((el) => {
      if (el.closest('[data-i18n], [data-en], .i18n-en, .i18n-ar, .bls-lang-switch, .sb-lang')) return;
      const raw = el.getAttribute('data-bls-bi-src') || el.textContent;
      if (!raw || !/\s[—–]\s/.test(raw)) return;
      if (!el.getAttribute('data-bls-bi-src')) el.setAttribute('data-bls-bi-src', raw.trim());
      if (el.children.length) {
        const src = el.getAttribute('data-bls-bi-src');
        el.textContent = this.bilingual(src.replace(/<[^>]+>/g, ''));
      } else {
        el.textContent = this.bilingual(el.getAttribute('data-bls-bi-src'));
      }
    });

    // Walk chrome only — never hydrate/API content trees (names, bodies, grades).
    const scopes = [
      document.getElementById('sidebar'),
      document.getElementById('topbar'),
      document.querySelector('.topbar'),
      document.querySelector('.bls-mobile-bar'),
      document.querySelector('.login-card'),
      document.querySelector('.login-wrap'),
      document.querySelector('.portal-page'),
      ...document.querySelectorAll('.modal .modal-header, .modal-overlay .modal-header'),
    ].filter(Boolean);

    if (scopes.length) {
      scopes.forEach((el) => this._walkTranslate(el));
    } else {
      this._walkTranslate(document.body);
    }

    // Remember-me label: keep checkbox, translate trailing text
    document.querySelectorAll('label.remember').forEach((el) => {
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
    if (window.BLS && BLS._lastPageOpts && window.BLS_NAV) {
      const opts = BLS._lastPageOpts;
      const config = BLS_NAV[opts.role];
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
    window.dispatchEvent(new CustomEvent('bls:lang', { detail: { lang: this.get() } }));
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
