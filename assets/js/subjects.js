/* Bristol official subjects — keep in sync with backend/src/config/subjects.js */
(function () {
  const SUBJECTS = [
    { id: 'Arabic', label: 'Arabic', labelAr: 'العربية' },
    { id: 'Math', label: 'Math', labelAr: 'الرياضيات' },
    { id: 'English', label: 'English', labelAr: 'الإنجليزية' },
    { id: 'Science', label: 'Science', labelAr: 'العلوم' },
    { id: 'Social Studies', label: 'Social Studies', labelAr: 'الدراسات الاجتماعية' },
    { id: 'French', label: 'French', labelAr: 'الفرنسية' },
    { id: 'German', label: 'German', labelAr: 'الألمانية' },
    { id: 'ICT', label: 'ICT', labelAr: 'الحاسب' },
    { id: 'Islamic Studies', label: 'Islamic Studies', labelAr: 'التربية الإسلامية' },
  { id: 'Quran', label: 'Quran', labelAr: 'القرآن الكريم' },
    { id: 'PE', label: 'PE', labelAr: 'التربية الرياضية' },
    { id: 'Art', label: 'Art', labelAr: 'التربية الفنية' },
    { id: 'Music', label: 'Music', labelAr: 'الموسيقى' },
    { id: 'Culture', label: 'Culture', labelAr: 'الثقافة' },
    { id: 'Skills', label: 'Skills', labelAr: 'المهارات' },
  ];

  const ALIASES = {
    arabic: 'Arabic', math: 'Math', maths: 'Math', mathematics: 'Math',
    english: 'English', science: 'Science', social: 'Social Studies',
    'social studies': 'Social Studies', french: 'French', german: 'German',
    ict: 'ICT', it: 'ICT', computer: 'ICT', 'computer science': 'ICT',
    quran: 'Quran', "qur'an": 'Quran', 'قرآن': 'Quran', 'قران': 'Quran', 'القرآن': 'Quran', 'القرآن الكريم': 'Quran',
    islamic: 'Islamic Studies', islam: 'Islamic Studies', 'islamic studies': 'Islamic Studies',
    'تربية اسلامية': 'Islamic Studies', 'تربية إسلامية': 'Islamic Studies',
    'التربية الاسلامية': 'Islamic Studies', 'التربية الإسلامية': 'Islamic Studies',
    'العربية': 'Arabic', 'لغة عربية': 'Arabic', 'لغه عربيه': 'Arabic',
    'رياضيات': 'Math', 'الرياضيات': 'Math',
    'انجليزي': 'English', 'إنجليزي': 'English', 'الانجليزية': 'English', 'الإنجليزية': 'English',
    'علوم': 'Science', 'العلوم': 'Science',
    'دراسات': 'Social Studies', 'الدراسات الاجتماعية': 'Social Studies',
    'فرنساوي': 'French', 'الفرنسية': 'French',
    'الماني': 'German', 'الألمانية': 'German',
    'حاسب': 'ICT',
    pe: 'PE', 'p.e': 'PE', 'p.e.': 'PE', 'physical education': 'PE', sport: 'PE', sports: 'PE',
    'تربية رياضية': 'PE', 'التربية الرياضية': 'PE',
    art: 'Art', arts: 'Art', 'fine arts': 'Art', 'تربية فنية': 'Art', 'التربية الفنية': 'Art',
    music: 'Music', musical: 'Music', 'موسيقى': 'Music', 'الموسيقى': 'Music',
    'تربيه موسيقيه': 'Music', 'تربية موسيقية': 'Music', 'التربية الموسيقية': 'Music',
    culture: 'Culture', 'ثقافة': 'Culture', 'الثقافة': 'Culture',
    skills: 'Skills', skill: 'Skills', 'life skills': 'Skills', 'مهارات': 'Skills', 'المهارات': 'Skills',
    phonics: 'English', 'عقيدة': 'Islamic Studies', 'عقيده': 'Islamic Studies',
  };

  const CONTAINS_TOKENS = [
    ['social studies', 'Social Studies'],
    ['quran', 'Quran'], ['القرآن الكريم', 'Quran'], ['القرآن', 'Quran'], ['قرآن', 'Quran'], ['قران', 'Quran'],
    ['islamic studies', 'Islamic Studies'],
    ['computer science', 'ICT'],
    ['physical education', 'PE'],
    ['التربية الإسلامية', 'Islamic Studies'],
    ['التربية الاسلامية', 'Islamic Studies'],
    ['الدراسات الاجتماعية', 'Social Studies'],
    ['التربية الرياضية', 'PE'],
    ['التربية الفنية', 'Art'],
    ['التربية الموسيقية', 'Music'],
    ['تربية موسيقية', 'Music'],
    ['الموسيقى', 'Music'],
    ['music', 'Music'],
    ['life skills', 'Skills'],
    ['المهارات', 'Skills'],
    ['مهارات', 'Skills'],
    ['skills', 'Skills'],
    ['الإنجليزية', 'English'],
    ['الانجليزية', 'English'],
    ['الرياضيات', 'Math'],
    ['العربية', 'Arabic'],
    ['لغة عربية', 'Arabic'],
    ['english', 'English'],
    ['arabic', 'Arabic'],
    ['math', 'Math'],
    ['science', 'Science'],
    ['french', 'French'],
    ['german', 'German'],
    ['islamic', 'Islamic Studies'],
    ['phonics', 'English'],
    ['حاسب', 'ICT'],
    ['ict', 'ICT'],
    ['علوم', 'Science'],
    ['انجليزي', 'English'],
    ['إنجليزي', 'English'],
    ['رياضيات', 'Math'],
  ];

  const LEGACY_UNCATEGORIZED = 'Uncategorized';

  function normalize(raw) {
    if (raw == null) return null;
    const s = String(raw).trim();
    if (!s) return null;
    const exact = SUBJECTS.find((x) => x.id.toLowerCase() === s.toLowerCase() || x.label.toLowerCase() === s.toLowerCase());
    if (exact) return exact.id;
    const compact = s.toLowerCase().replace(/\s+/g, ' ').trim();
    if (ALIASES[compact]) return ALIASES[compact];
    return null;
  }

  /**
   * Stable Study Material folder id.
   * ONLY subjectId / subject_id may create a real folder.
   * Legacy free-text `subject` must NEVER invent folders (no alias, no short-label preserve).
   */
  function materialSubjectId(itemOrId, _legacySubject) {
    if (itemOrId && typeof itemOrId === 'object') {
      const id = itemOrId.subjectId || itemOrId.subject_id || null;
      if (id && String(id).trim()) return normalize(id) || String(id).trim();
      return LEGACY_UNCATEGORIZED;
    }
    if (itemOrId && String(itemOrId).trim()) {
      return normalize(itemOrId) || String(itemOrId).trim();
    }
    return LEGACY_UNCATEGORIZED;
  }

  /** @deprecated Prefer materialSubjectId for Study Materials. Exact/alias only. */
  function resolveFolder(raw, _teacherFallback) {
    return normalize(raw) || null;
  }

  function metaFor(id) {
    if (id === LEGACY_UNCATEGORIZED || id === '__other__') {
      return { id: LEGACY_UNCATEGORIZED, label: 'Uncategorized', labelAr: 'غير مصنف' };
    }
    const key = normalize(id) || id;
    return SUBJECTS.find((s) => s.id === key) || { id: key, label: key, labelAr: key };
  }

  /** Controlled subject display — never via i18n DOM walk. */
  function displayLabel(id) {
    const meta = metaFor(id);
    if (!meta) return id || '';
    if (window.BLSLang && typeof BLSLang.isAr === 'function' && BLSLang.isAr()) {
      return meta.labelAr || meta.label || meta.id;
    }
    return meta.label || meta.id;
  }

  function fillSelect(sel, { empty = '— Select subject —', value = '', options = null } = {}) {
    if (!sel) return;
    const list = Array.isArray(options) && options.length
      ? options.map((s) => (typeof s === 'string' ? { id: s, label: metaFor(s).label, labelAr: metaFor(s).labelAr } : s))
      : SUBJECTS;
    const opts = list.map((s) => `<option value="${s.id}">${s.label || s.id}${s.labelAr ? ' — ' + s.labelAr : ''}</option>`).join('');
    sel.innerHTML = (empty ? `<option value="">${empty}</option>` : '') + opts;
    if (value) sel.value = value;
  }

  function mountChecks(container) {
    if (!container) return;
    container.innerHTML = SUBJECTS.map((s) =>
      `<label><input type="checkbox" value="${s.id}"/> ${s.label} — ${s.labelAr}</label>`
    ).join('');
  }

  function selectedChecks(container) {
    if (!container) return [];
    return Array.from(container.querySelectorAll('input:checked')).map((i) => i.value);
  }

  function normalizeSecondLanguage(raw) {
    if (raw == null) return null;
    const s = String(raw).trim();
    if (!s) return null;
    const upper = s.toUpperCase();
    if (upper === 'F' || upper === 'FR') return 'French';
    if (upper === 'G' || upper === 'GE' || upper === 'DE' || upper === 'GER') return 'German';
    const canon = normalize(s);
    if (canon === 'French' || canon === 'German') return canon;
    return null;
  }

  function isSecondLanguageSubject(raw) {
    const id = normalize(raw) || resolveFolder(raw);
    return id === 'French' || id === 'German';
  }

  /** Client hint only — server remains authoritative. */
  function maySeeSecondLanguage(secondLanguage, subjectOrFolder) {
    if (!isSecondLanguageSubject(subjectOrFolder)) return true;
    const want = normalize(subjectOrFolder) || resolveFolder(subjectOrFolder);
    const have = normalizeSecondLanguage(secondLanguage);
    return !!(have && want && have === want);
  }

  function formatTeacherLabel(userOrName, subjectsOpt) {
    const name = typeof userOrName === 'string'
      ? userOrName
      : (userOrName?.fullName || userOrName?.full_name || userOrName?.name || userOrName?.teacherName || '');
    let subjects = subjectsOpt;
    if (subjects == null && userOrName && typeof userOrName === 'object') {
      if (Array.isArray(userOrName.subjects) && userOrName.subjects.length) subjects = userOrName.subjects;
      else if (Array.isArray(userOrName.teacherSubjects) && userOrName.teacherSubjects.length) subjects = userOrName.teacherSubjects;
      else if (userOrName.subject) subjects = [userOrName.subject];
      else if (userOrName.teacherSubject) subjects = [userOrName.teacherSubject];
      else if (userOrName.folderSubject) subjects = [userOrName.folderSubject];
      else if (userOrName.metadata?.subjects) subjects = userOrName.metadata.subjects;
      else if (userOrName.metadata?.subject) subjects = [userOrName.metadata.subject];
      else if (userOrName.metadata?.department) subjects = [userOrName.metadata.department];
    }
    const list = [...new Set((Array.isArray(subjects) ? subjects : [])
      .map((s) => normalize(s) || String(s || '').trim())
      .filter((s) => s && s !== 'undefined' && s !== 'null'))];
    if (!name) return '';
    if (!list.length) return name;
    const labels = list.map((id) => displayLabel(id) || id).filter(Boolean);
    if (!labels.length) return name;
    return `${name} (${labels.join(', ')})`;
  }

  /** Convenience for content cards: prefer row.subject, else teacher subjects. */
  function formatTeacherFromItem(item) {
    if (!item) return '';
    const name = item.teacherName || item.fullName || item.uploaderName || item.actorName || '';
    if (!name) return '';
    const contentSubject = item.subjectId || item.folderSubject || item.subject || item.courseSubject || null;
    if (contentSubject) return formatTeacherLabel(name, [contentSubject]);
    return formatTeacherLabel({
      fullName: name,
      subjects: item.subjects,
      teacherSubject: item.teacherSubject,
      metadata: item.metadata,
    });
  }

  window.BLSSubjects = {
    SUBJECTS, ALIASES, LEGACY_UNCATEGORIZED, normalize, resolveFolder, materialSubjectId,
    metaFor, displayLabel, fillSelect, mountChecks, selectedChecks,
    normalizeSecondLanguage, isSecondLanguageSubject, maySeeSecondLanguage, formatTeacherLabel,
    formatTeacherFromItem,
  };
})();
