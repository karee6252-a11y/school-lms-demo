/* Bristol — online exam builder & student take-exam UI */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** LMS chrome strings only — never used on authored exam content. */
  const ui = (en) => (window.BLSLang ? BLSLang.tx(en) : en);

  /** Display-only points label from question.points — does not affect scoring. */
  function formatQuestionPoints(points) {
    const n = Number(points);
    if (!Number.isFinite(n)) return `${points ?? 0} pts`;
    if (n === 1) return '1 pt';
    return `${n} pts`;
  }

  /** Display-only option letter; leaves answer value/index unchanged. */
  function formatOptionText(text, index) {
    const raw = String(text ?? '');
    if (/^\s*[a-dA-D][).]\s*/.test(raw)) return esc(raw);
    const letter = String.fromCharCode(97 + (index % 26)); // a, b, c…
    return `${letter}) ${esc(raw)}`;
  }

  function fmtSchoolLocal(iso) {
    if (!iso) return '';
    try {
      if (window.BLSApp?.formatDateTime) return BLSApp.formatDateTime(iso);
      return new Date(iso).toLocaleString('en-GB', {
        timeZone: 'Africa/Cairo',
        day: 'numeric', month: 'short', year: 'numeric',
        hour: 'numeric', minute: '2-digit', hour12: true,
      });
    } catch {
      return String(iso);
    }
  }

  function examPublicationState(exam) {
    if (exam?.published && exam.status !== 'scheduled') return 'published';
    if (!exam?.published && exam?.status === 'scheduled' && exam.scheduledPublishAt) return 'scheduled';
    if (!exam?.published && exam?.status === 'scheduled') return 'scheduled';
    return 'draft';
  }

  function examStatusLabel(exam) {
    const st = examPublicationState(exam);
    if (st === 'published') return { text: 'Published', cls: 'tag-done', state: st };
    if (st === 'scheduled') {
      return { text: `Scheduled · ${fmtSchoolLocal(exam.scheduledPublishAt)}`, cls: 'tag-warn', state: st };
    }
    return { text: 'Draft', cls: 'tag-muted', state: st };
  }

  /** Load exam question images via authenticated download (Nginx denies bare /uploads/). */
  function hydrateExamImages(root) {
    if (!root) return;
    root.querySelectorAll('[data-exam-img]').forEach((img) => {
      const url = img.getAttribute('data-exam-img');
      if (!url) return;
      if (/^(blob:|data:)/i.test(url)) {
        img.src = url;
        img.alt = '';
        return;
      }
      img.alt = 'Loading…';
      const load = async () => {
        try {
          if (window.BLSAuth?.avatarBlobUrl) img.src = await BLSAuth.avatarBlobUrl(url);
          else if (window.BLSAuth?.fileUrl) img.src = BLSAuth.fileUrl(url);
          else img.src = url;
          img.alt = '';
        } catch {
          img.alt = 'Image unavailable';
          img.removeAttribute('src');
        }
      };
      load();
    });
  }

  function examImageHtml(imageUrl, style) {
    if (!imageUrl) return '';
    const sty = style || 'max-width:100%;max-height:220px;border-radius:10px;margin:8px 0;display:block;';
    return `<img data-exam-img="${esc(imageUrl)}" alt="" style="${sty}"/>`;
  }

  async function openTeacherExamBuilder(examId, onSaved) {
    let data = await API.school.exams.get(examId);
    let { exam, questions } = data;
    let modal = document.getElementById('exam-builder-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.className = 'modal-overlay';
      modal.id = 'exam-builder-modal';
      document.body.appendChild(modal);
    }
    const qList = (questions || []).map((q) => ({
      questionType: q.questionType,
      prompt: q.prompt,
      options: q.options || ['', '', '', ''],
      correctIndex: q.correctIndex ?? 0,
      points: q.points ?? 1,
      imageUrl: q.imageUrl || null,
    }));

    function render() {
      const st = examStatusLabel(exam);
      const scheduleBlock = exam.published ? '' : `
        <div style="margin-top:12px;padding:12px;background:#F8F9FC;border-radius:10px;">
          <div style="font-size:12px;font-weight:700;margin-bottom:8px;">Availability — التوفر <span class="tag ${st.cls}">${esc(st.text)}</span></div>
          <div class="form-row">
            <div class="form-group" style="flex:1;"><label>Publish Date</label><input type="date" class="form-control" id="eq-pub-date"/></div>
            <div class="form-group" style="flex:1;"><label>Publish Time</label><input type="time" class="form-control" id="eq-pub-time"/></div>
          </div>
          <p style="font-size:11px;color:#667;margin:0 0 8px;">Timezone: School local time (Africa/Cairo)</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-gold btn-sm" type="button" data-publish-now>Publish Now</button>
            <button class="btn btn-primary btn-sm" type="button" data-schedule>Schedule</button>
            ${exam.status === 'scheduled' ? '<button class="btn btn-outline btn-sm" type="button" data-cancel-schedule>Cancel Schedule</button>' : ''}
          </div>
        </div>`;
      modal.innerHTML = `
        <div class="modal" style="max-width:640px;">
          <div class="modal-header"><h3 data-bls-ui>${ui('Exam Questions')} — <span data-exam-authored data-no-translate>${esc(exam.title)}</span></h3>
            <button class="modal-close" type="button" data-close data-bls-ui><i class="ti ti-x"></i></button></div>
          <div class="modal-body" style="max-height:60vh;overflow:auto;">
            <div id="eq-list" data-exam-authored data-no-translate>${qList.map((q, i) => questionRow(q, i)).join('')}</div>
            <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" type="button" data-add="mcq" data-bls-ui><i class="ti ti-list-check"></i> ${ui('Add MCQ')}</button>
              <button class="btn btn-outline btn-sm" type="button" data-add="essay" data-bls-ui><i class="ti ti-writing"></i> ${ui('Add Essay')}</button>
              <button class="btn btn-gold btn-sm" type="button" data-import-bank data-bls-ui><i class="ti ti-database"></i> ${ui('Import from Bank')}</button>
            </div>
            ${scheduleBlock}
            ${exam.published ? `<p style="margin-top:12px;"><span class="tag tag-done">Published</span>${exam.publishedAt ? ` · ${esc(fmtSchoolLocal(exam.publishedAt))}` : ''}</p>` : ''}
          </div>
          <div class="modal-footer" data-bls-ui>
            <button class="btn btn-outline" type="button" data-close>${ui('Close')}</button>
            <button class="btn btn-primary" type="button" data-save>${ui('Save Questions')}</button>
          </div>
        </div>`;
      modal.style.display = 'flex';
      if (exam.scheduledPublishAt && !exam.published) {
        try {
          const d = new Date(exam.scheduledPublishAt);
          const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit',
            hour: '2-digit', minute: '2-digit', hour12: false,
          }).formatToParts(d);
          const get = (t) => parts.find((p) => p.type === t)?.value;
          const dateEl = modal.querySelector('#eq-pub-date');
          const timeEl = modal.querySelector('#eq-pub-time');
          if (dateEl) dateEl.value = `${get('year')}-${get('month')}-${get('day')}`;
          if (timeEl) timeEl.value = `${get('hour')}:${get('minute')}`;
        } catch { /* ignore */ }
      } else if (window.__blsPendingExamSchedule && String(window.__blsPendingExamSchedule.examId) === String(examId)) {
        const pend = window.__blsPendingExamSchedule;
        const dateEl = modal.querySelector('#eq-pub-date');
        const timeEl = modal.querySelector('#eq-pub-time');
        if (dateEl && pend.publishDate) dateEl.value = pend.publishDate;
        if (timeEl && pend.publishTime) timeEl.value = pend.publishTime;
      }
      modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { modal.style.display = 'none'; }));
      modal.querySelector('[data-add="mcq"]').addEventListener('click', () => {
        qList.push({ questionType: 'mcq', prompt: '', options: ['', '', '', ''], correctIndex: 0, points: 1 });
        render();
      });
      modal.querySelector('[data-add="essay"]').addEventListener('click', () => {
        qList.push({ questionType: 'essay', prompt: '', points: 5 });
        render();
      });
      modal.querySelector('[data-import-bank]')?.addEventListener('click', () => openBankPicker(qList, render));
      modal.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
        qList.splice(parseInt(b.getAttribute('data-del'), 10), 1);
        render();
      }));
      modal.querySelectorAll('[data-q-img]').forEach((inp) => inp.addEventListener('change', async () => {
        const i = parseInt(inp.getAttribute('data-q-img'), 10);
        const file = inp.files?.[0];
        if (!file) return;
        try {
          const res = await API.school.exams.uploadAsset(file);
          if (qList[i]._localPreview) {
            try { URL.revokeObjectURL(qList[i]._localPreview); } catch { /* ignore */ }
          }
          qList[i].imageUrl = res.url;
          // Local blob preview until Save writes image_url into ACL-backed exam_questions
          qList[i]._localPreview = URL.createObjectURL(file);
          BLS.toast('Image attached');
          render();
        } catch (e) { BLS.toast(e.message || 'Upload failed', 'error'); }
      }));
      modal.querySelectorAll('[data-clear-img]').forEach((b) => b.addEventListener('click', () => {
        const i = parseInt(b.getAttribute('data-clear-img'), 10);
        if (qList[i]._localPreview) {
          try { URL.revokeObjectURL(qList[i]._localPreview); } catch { /* ignore */ }
        }
        qList[i].imageUrl = null;
        qList[i]._localPreview = null;
        render();
      }));
      modal.querySelector('[data-save]').addEventListener('click', async () => {
        try {
          collectQuestions(qList);
          await API.school.exams.setQuestions(examId, { questions: qList });
          BLS.toast('Questions saved');
          if (onSaved) onSaved();
        } catch (e) { BLS.toast(e.message, 'error'); }
      });
      hydrateExamImages(modal);
      modal.querySelector('[data-publish-now]')?.addEventListener('click', async () => {
        try {
          collectQuestions(qList);
          await API.school.exams.setQuestions(examId, { questions: qList });
          const res = await API.school.exams.publish(examId);
          exam = res.exam || exam;
          BLS.toast(res.alreadyPublished ? 'Already published' : 'Exam published to students');
          render();
          if (onSaved) onSaved();
        } catch (e) { BLS.toast(e.message, 'error'); }
      });
      modal.querySelector('[data-schedule]')?.addEventListener('click', async () => {
        try {
          collectQuestions(qList);
          await API.school.exams.setQuestions(examId, { questions: qList });
          const publishDate = modal.querySelector('#eq-pub-date')?.value;
          const publishTime = modal.querySelector('#eq-pub-time')?.value;
          if (!publishDate || !publishTime) throw new Error('Publish date and time are required');
          const res = await API.school.exams.schedule(examId, { publishDate, publishTime });
          exam = res.exam || exam;
          if (window.__blsPendingExamSchedule) delete window.__blsPendingExamSchedule;
          BLS.toast(`Scheduled for ${res.scheduledLocal || fmtSchoolLocal(exam.scheduledPublishAt)}`);
          render();
          if (onSaved) onSaved();
        } catch (e) { BLS.toast(e.message, 'error'); }
      });
      modal.querySelector('[data-cancel-schedule]')?.addEventListener('click', async () => {
        try {
          const res = await API.school.exams.cancelSchedule(examId);
          exam = res.exam || exam;
          BLS.toast('Schedule cancelled — exam is Draft');
          render();
          if (onSaved) onSaved();
        } catch (e) { BLS.toast(e.message, 'error'); }
      });
    }

    function collectQuestions(list) {
      list.forEach((q, i) => {
        const prompt = document.querySelector(`[data-q-prompt="${i}"]`)?.value?.trim();
        if (!prompt) throw new Error(`Question ${i + 1} needs a prompt`);
        q.prompt = prompt;
        q.points = parseFloat(document.querySelector(`[data-q-points="${i}"]`)?.value || '1');
        if (q.questionType === 'mcq') {
          q.options = [0, 1, 2, 3].map((j) => document.querySelector(`[data-q-opt="${i}-${j}"]`)?.value?.trim() || '');
          q.correctIndex = parseInt(document.querySelector(`[data-q-correct="${i}"]`)?.value || '0', 10);
          if (q.correctIndex < 0 || q.correctIndex > 3) {
            throw new Error(`Question ${i + 1}: select correct answer (Option 1–4)`);
          }
        }
      });
    }

    function imageBlock(q, i) {
      const preview = q._localPreview || q.imageUrl;
      return `<div style="margin-top:8px;">
        <label style="font-size:12px;font-weight:600;">Question image (optional)</label>
        ${preview ? `<div style="margin:6px 0;">${examImageHtml(preview, 'max-width:100%;max-height:160px;border-radius:8px;border:1px solid #eee;')}
          <button class="btn btn-outline btn-sm" type="button" data-clear-img="${i}" style="margin-top:6px;">Remove image</button></div>` : ''}
        <input type="file" class="form-control" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" data-q-img="${i}"/>
      </div>`;
    }

    function questionRow(q, i) {
      if (q.questionType === 'essay') {
        return `<div class="sec-card" style="padding:12px;margin-bottom:10px;">
          <div style="display:flex;justify-content:space-between;"><strong>Essay #${i + 1}</strong>
            <button class="action-btn" type="button" data-del="${i}"><i class="ti ti-trash"></i></button></div>
          <textarea class="form-control" rows="2" data-q-prompt="${i}" placeholder="Essay question">${esc(q.prompt)}</textarea>
          ${imageBlock(q, i)}
          <input class="form-control" style="margin-top:8px;width:80px;" type="number" min="1" data-q-points="${i}" value="${q.points || 5}" placeholder="Points"/>
        </div>`;
      }
      return `<div class="sec-card" style="padding:12px;margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;"><strong>MCQ #${i + 1}</strong>
          <button class="action-btn" type="button" data-del="${i}"><i class="ti ti-trash"></i></button></div>
        <textarea class="form-control" rows="2" data-q-prompt="${i}" placeholder="Question">${esc(q.prompt)}</textarea>
        ${imageBlock(q, i)}
        ${[0, 1, 2, 3].map((j) => `<input class="form-control" style="margin-top:6px;" data-q-opt="${i}-${j}" value="${esc(q.options?.[j] || '')}" placeholder="Option ${j + 1} — اختيار ${j + 1}"/>`).join('')}
        <div class="form-row" style="margin-top:8px;">
          <div class="form-group"><label>Correct answer — الإجابة الصحيحة (1–4)</label>
            <select class="form-control" data-q-correct="${i}">
              ${[0, 1, 2, 3].map((j) => `<option value="${j}"${(q.correctIndex ?? 0) === j ? ' selected' : ''}>Option ${j + 1}${q.options?.[j] ? ` — ${esc(String(q.options[j]).slice(0, 36))}` : ''}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Points — الدرجة</label><input class="form-control" type="number" min="1" data-q-points="${i}" value="${q.points || 1}"/></div>
        </div>
      </div>`;
    }

    render();
  }

  async function openBankPicker(qList, render) {
    let picker = document.getElementById('exam-bank-picker');
    if (!picker) {
      picker = document.createElement('div');
      picker.className = 'modal-overlay';
      picker.id = 'exam-bank-picker';
      document.body.appendChild(picker);
    }
    picker.innerHTML = `<div class="modal" style="max-width:560px;"><div class="modal-header"><h3>Import from Question Bank</h3>
      <button class="modal-close" type="button" data-close><i class="ti ti-x"></i></button></div>
      <div class="modal-body"><p class="bls-loading">Loading bank…</p></div>
      <div class="modal-footer">
        <button class="btn btn-outline" type="button" data-close>Cancel</button>
        <button class="btn btn-primary" type="button" data-confirm>Add selected</button>
      </div></div>`;
    picker.style.display = 'flex';
    const close = () => { picker.style.display = 'none'; };
    picker.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    try {
      const data = await API.school.questionBank.list();
      const items = data.items || [];
      const body = picker.querySelector('.modal-body');
      if (!items.length) {
        body.innerHTML = `<p style="color:var(--text-muted);font-size:13px;">Bank is empty. <a href="teacher-question-bank.html">Add questions</a> first.</p>`;
        return;
      }
      body.innerHTML = items.map((it) => `
        <label style="display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-bottom:1px solid var(--border-light);cursor:pointer;">
          <input type="checkbox" value="${esc(it.id)}" style="margin-top:4px;"/>
          <span><strong>${esc((it.questionType || 'mcq').toUpperCase())}</strong> — ${esc(it.prompt)}
            <br><span style="font-size:11px;color:var(--text-muted);">${esc(it.points)} pts${it.subject ? ` · ${esc(it.subject)}` : ''}</span>
          </span>
        </label>`).join('');
      picker.querySelector('[data-confirm]').addEventListener('click', async () => {
        const ids = [...body.querySelectorAll('input:checked')].map((c) => c.value);
        if (!ids.length) { BLS.toast('Select at least one question', 'error'); return; }
        try {
          const imported = await API.school.questionBank.import(ids);
          (imported.questions || []).forEach((q) => qList.push({
            questionType: q.questionType,
            prompt: q.prompt,
            options: q.options || ['', '', '', ''],
            correctIndex: q.correctIndex ?? 0,
            points: q.points ?? 1,
            imageUrl: q.imageUrl || null,
          }));
          close();
          render();
          BLS.toast(`Imported ${ids.length} question(s)`);
        } catch (e) { BLS.toast(e.message, 'error'); }
      });
    } catch (e) {
      picker.querySelector('.modal-body').innerHTML = `<p style="color:var(--danger);">${esc(e.message)}</p>`;
    }
  }

  async function openStudentExam(examId, onDone) {
    const data = await API.school.exams.get(examId);
    const { exam, questions, attempt, timing, serverNow, reviewAvailable } = data;
    if (attempt && attempt.status !== 'in_progress') {
      if (reviewAvailable || attempt.status === 'submitted' || attempt.status === 'graded') {
        openStudentExamReview(exam, questions, attempt);
        if (onDone) onDone();
        return;
      }
      BLS.toast(
        timing?.expired ? 'Exam time expired — your attempt was submitted.' : 'You already submitted this exam',
        'info'
      );
      if (onDone) onDone();
      return;
    }
    let modal = document.getElementById('exam-take-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.className = 'modal-overlay';
      modal.id = 'exam-take-modal';
      document.body.appendChild(modal);
    }

    /**
     * Soft deadline = endsAt (display). Hard deadline = endsAt + grace (auto-submit).
     * BUG FIX: previously auto-submitted when soft remainingMs hit 0 — including when
     * opening an attempt already in the grace window (remainingMs===0). That ejected
     * students ~1s after answering Q1 with empty/partial answers (proven in prod).
     */
    const graceSec = Number(timing?.graceSec) > 0 ? Number(timing.graceSec) : 60;
    const skewMs = (timing?.limited && timing.endsAt && serverNow)
      ? (Date.now() - new Date(serverNow).getTime())
      : 0;
    const nowAligned = () => Date.now() - (Number.isFinite(skewMs) ? skewMs : 0);
    const endsAtMs = timing?.limited && timing.endsAt
      ? new Date(timing.endsAt).getTime()
      : NaN;
    const softLeft = () => {
      if (!timing?.limited || !Number.isFinite(endsAtMs)) return null;
      return Math.max(0, endsAtMs - nowAligned());
    };
    const hardLeft = () => {
      if (!timing?.limited || !Number.isFinite(endsAtMs)) return null;
      return Math.max(0, endsAtMs + graceSec * 1000 - nowAligned());
    };

    let remainingMs = softLeft();
    let timerId = null;
    let submitting = false;
    const attemptId = attempt?.id || 'na';
    const draftKey = `bls_exam_draft_${examId}_${attemptId}`;

    const setExamLock = (on) => {
      window.__blsExamInProgress = !!on;
      if (!on && window.__blsSwReloadAfterExam) {
        window.__blsSwReloadAfterExam = false;
        if (!window.__blsSwReloading) {
          window.__blsSwReloading = true;
          location.reload();
        }
      }
    };
    setExamLock(true);

    const collectAnswers = () => (questions || []).map((q) => {
      if (q.questionType === 'essay') {
        const el = modal.querySelector(`textarea[data-ans="${q.id}"]`);
        return { questionId: q.id, essayText: el?.value || '' };
      }
      const picked = modal.querySelector(`input[name="q${q.id}"]:checked`);
      return { questionId: q.id, answerIndex: picked ? parseInt(picked.value, 10) : null };
    });

    const persistDraft = () => {
      try {
        sessionStorage.setItem(draftKey, JSON.stringify({
          examId, attemptId, at: Date.now(), answers: collectAnswers(),
        }));
      } catch { /* quota / private mode */ }
    };

    const clearDraft = () => {
      try { sessionStorage.removeItem(draftKey); } catch { /* ignore */ }
    };

    const restoreDraft = () => {
      let draft = null;
      try { draft = JSON.parse(sessionStorage.getItem(draftKey) || 'null'); } catch { draft = null; }
      const answers = Array.isArray(draft?.answers) ? draft.answers
        : (Array.isArray(attempt?.answers) ? attempt.answers : []);
      answers.forEach((a) => {
        if (!a?.questionId) return;
        if (a.essayText != null && a.essayText !== '') {
          const el = modal.querySelector(`textarea[data-ans="${a.questionId}"]`);
          if (el) el.value = a.essayText;
        } else if (a.answerIndex != null && Number.isFinite(Number(a.answerIndex))) {
          const el = modal.querySelector(`input[name="q${a.questionId}"][value="${Number(a.answerIndex)}"]`);
          if (el) el.checked = true;
        }
      });
    };

    const doSubmit = async (auto = false) => {
      if (submitting) return;
      submitting = true;
      if (timerId) { clearInterval(timerId); timerId = null; }
      const btn = modal.querySelector('[data-submit]');
      if (btn) { btn.disabled = true; btn.textContent = auto ? 'Time up — submitting…' : 'Submitting…'; }
      try {
        persistDraft();
        const res = await API.school.exams.submit(examId, { answers: collectAnswers() });
        clearDraft();
        const msg = res.attempt?.status === 'submitted'
          ? 'Submitted! Essay answers will be graded by your teacher.'
          : `Submitted! Score: ${res.attempt?.score ?? '—'}`;
        BLS.toast(auto ? `Time is up. ${msg}` : msg);
        modal.style.display = 'none';
        setExamLock(false);
        if (onDone) onDone();
      } catch (e) {
        BLS.toast(e.message, 'error');
        submitting = false;
        if (btn) { btn.disabled = false; btn.textContent = ui('Submit Exam'); }
        /* Keep exam lock + local draft — never exit on failed submit. */
      }
    };

    const formatRemain = (ms) => {
      const total = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
      const m = Math.floor(total / 60);
      const s = total % 60;
      return `${m}:${String(s).padStart(2, '0')}`;
    };

    const soft0 = remainingMs == null ? 0 : remainingMs;
    modal.innerHTML = `
      <div class="modal" style="max-width:640px;">
        <div class="modal-header" style="align-items:center;gap:12px;">
          <h3 style="flex:1;margin:0;" data-exam-authored data-no-translate translate="no">${esc(exam.title)}${attempt?.attemptNumber > 1 ? ` — Attempt ${esc(attempt.attemptNumber)}` : ''}</h3>
          ${timing?.limited ? `<span id="exam-timer" class="bls-ui-label" data-bls-ui style="font-weight:800;font-variant-numeric:tabular-nums;color:#1B2E6B;background:#E8F0FF;padding:6px 10px;border-radius:8px;font-size:14px;">${formatRemain(soft0)}</span>` : ''}
          <button class="modal-close" type="button" data-close data-bls-ui><i class="ti ti-x"></i></button>
        </div>
        <div class="modal-body" style="max-height:65vh;overflow:auto;" data-exam-authored data-no-translate translate="no">
          ${timing?.limited ? `<p class="bls-ui-label" data-bls-ui style="font-size:12px;color:#888;margin:0 0 12px;">${ui('Timed exam')} — ${esc(String(exam.durationMin))} min. ${ui('The exam submits automatically when time runs out.')}</p>` : ''}
          <p id="exam-grace-banner" class="bls-ui-label" data-bls-ui style="display:none;font-size:12px;color:#9A3412;background:#FFF7ED;padding:8px 10px;border-radius:8px;margin:0 0 12px;">${ui('Time is up — submit your answers now. Auto-submit follows shortly.')}</p>
          ${(questions || []).map((q, i) => {
            const img = examImageHtml(q.imageUrl);
            const ptsLabel = formatQuestionPoints(q.points);
            const header = `<div class="exam-question-header" data-exam-authored translate="no">
                <p class="exam-question-prompt" data-exam-authored translate="no"><strong>Q${i + 1}.</strong> ${esc(q.prompt)}</p>
                <span class="exam-question-points" data-exam-authored translate="no">(${esc(ptsLabel)})</span>
              </div>`;
            if (q.questionType === 'essay') {
              return `<div class="sec-card exam-authored exam-q-card" style="padding:12px;margin-bottom:10px;" data-exam-authored data-no-translate translate="no">
                ${header}
                ${img}
                <textarea class="form-control" rows="4" data-ans="${q.id}" placeholder="${esc(ui('Your answer…'))}"></textarea>
              </div>`;
            }
            const opts = q.options || [];
            return `<div class="sec-card exam-authored exam-q-card" style="padding:12px;margin-bottom:10px;" data-exam-authored data-no-translate translate="no">
              ${header}
              ${img}
              <div class="exam-choices" role="radiogroup" aria-label="Q${i + 1}" data-exam-authored translate="no">
                ${opts.map((o, j) => `<label class="exam-choice" data-exam-authored translate="no">
                  <input type="radio" name="q${q.id}" value="${j}" data-ans="${q.id}" data-option-index="${j}" data-question-id="${q.id}"/>
                  <span class="exam-choice-text" data-exam-authored translate="no">${formatOptionText(o, j)}</span>
                </label>`).join('')}
              </div>
            </div>`;
          }).join('')}
        </div>
        <div class="modal-footer" data-bls-ui>
          <button class="btn btn-outline" type="button" data-close>${ui('Cancel')}</button>
          <button class="btn btn-primary" type="button" data-submit>${ui('Submit Exam')}</button>
        </div>
      </div>`;
    modal.style.display = 'flex';
    hydrateExamImages(modal);
    restoreDraft();

    const stopTimer = () => { if (timerId) { clearInterval(timerId); timerId = null; } };
    const endTake = () => {
      stopTimer();
      persistDraft();
      modal.style.display = 'none';
      setExamLock(false);
    };
    modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => endTake()));
    modal.querySelector('[data-submit]')?.addEventListener('click', () => doSubmit(false));
    modal.querySelectorAll('input[type="radio"][data-ans], textarea[data-ans]').forEach((el) => {
      el.addEventListener('change', persistDraft);
      el.addEventListener('input', persistDraft);
    });

    if (timing?.limited && Number.isFinite(endsAtMs)) {
      const timerEl = modal.querySelector('#exam-timer');
      const graceBanner = modal.querySelector('#exam-grace-banner');
      const tick = () => {
        remainingMs = softLeft();
        const hard = hardLeft();
        if (timerEl) {
          timerEl.textContent = formatRemain(remainingMs || 0);
          if ((remainingMs || 0) <= 60_000) timerEl.style.color = '#E24B4A';
        }
        if (graceBanner) {
          const inGrace = (remainingMs || 0) <= 0 && (hard == null || hard > 0);
          graceBanner.style.display = inGrace ? 'block' : 'none';
        }
        /* Auto-submit ONLY after hard deadline (soft + grace). Never on soft 0 alone. */
        if (hard != null && hard <= 0) {
          stopTimer();
          doSubmit(true);
        }
      };
      tick();
      timerId = setInterval(tick, 1000);
    }
  }

  async function openTeacherExamGrader(examId, onDone) {
    const [{ exam, questions }, { attempts: allAttempts }] = await Promise.all([
      API.school.exams.get(examId),
      API.school.exams.attempts(examId),
    ]);
    const attempts = (allAttempts || []).filter((a) => a.status !== 'available');
    const essayQs = (questions || []).filter((q) => q.questionType === 'essay');
    const mcqQs = (questions || []).filter((q) => q.questionType === 'mcq');

    let modal = document.getElementById('exam-grader-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.className = 'modal-overlay';
      modal.id = 'exam-grader-modal';
      document.body.appendChild(modal);
    }

    if (!attempts.length) {
      modal.innerHTML = `
        <div class="modal" style="max-width:560px;" data-no-translate>
          <div class="modal-header"><h3 data-bls-ui>${ui('Grade Exam')} — <span data-exam-authored>${esc(exam.title)}</span></h3>
            <button class="modal-close" type="button" data-close data-bls-ui><i class="ti ti-x"></i></button></div>
          <div class="modal-body"><p style="text-align:center;color:#888;padding:24px;" data-bls-ui>${ui('No student submissions yet.')}</p></div>
          <div class="modal-footer" data-bls-ui><button class="btn btn-outline" type="button" data-close>${ui('Close')}</button></div>
        </div>`;
      modal.style.display = 'flex';
      modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { modal.style.display = 'none'; }));
      return;
    }

    modal.innerHTML = `
      <div class="modal" style="max-width:720px;" data-no-translate>
        <div class="modal-header"><h3 data-bls-ui>${ui('Grade Submissions')} — <span data-exam-authored>${esc(exam.title)}</span></h3>
          <button class="modal-close" type="button" data-close data-bls-ui><i class="ti ti-x"></i></button></div>
        <div class="modal-body" style="max-height:70vh;overflow:auto;" data-exam-authored>
          ${essayQs.length ? '' : '<p style="font-size:12px;color:#888;margin-bottom:12px;">This exam has no essay questions — MCQ is auto-graded.</p>'}
          ${attempts.map((att) => {
            const answers = Array.isArray(att.answers) ? att.answers : [];
            const needsEssay = att.status === 'submitted' || answers.some((a) => a.needsGrading);
            return `<div class="sec-card" style="padding:14px;margin-bottom:14px;" data-attempt="${att.id}">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
                <div><strong>${esc(att.studentName)}</strong>${att.attemptNumber > 1 || att.isLatest === false ? ` <span class="tag tag-muted">Attempt ${esc(att.attemptNumber)}</span>` : ''}
                  <span style="display:block;font-size:11px;color:#888;">${esc(att.studentCode || '')} • ${att.submittedAt ? new Date(att.submittedAt).toLocaleString() : '—'}</span></div>
                <span class="tag ${att.status === 'graded' ? 'tag-done' : 'tag-due'}">${esc(att.status)}${att.score != null ? ` • ${att.score} pts` : ''}</span>
              </div>
              ${mcqQs.map((q) => {
                const a = answers.find((x) => x.questionId === q.id);
                if (!a) return '';
                const picked = a.answerIndex != null ? (q.options?.[a.answerIndex] || `Option ${a.answerIndex + 1}`) : '—';
                return `<div style="margin-top:10px;padding:10px;background:#f9f9f9;border-radius:8px;font-size:12px;">
                  <strong>MCQ:</strong> ${esc(q.prompt.slice(0, 80))}${q.prompt.length > 80 ? '…' : ''}<br/>
                  <span style="color:#555;">Answer: ${esc(picked)}</span>
                  <span class="tag ${a.correct ? 'tag-done' : 'tag-late'}" style="margin-left:6px;">${a.pointsEarned ?? 0}/${q.points} pts</span>
                </div>`;
              }).join('')}
              ${essayQs.map((q) => {
                const a = answers.find((x) => x.questionId === q.id);
                const text = a?.essayText || a?.answer || '';
                const current = a?.pointsEarned ?? '';
                return `<div style="margin-top:12px;padding:12px;border:1px dashed #dde1ee;border-radius:8px;">
                  <p style="font-size:13px;font-weight:700;margin-bottom:6px;">Essay — ${esc(q.prompt)}</p>
                  <div style="font-size:13px;background:#fff;padding:10px;border-radius:6px;white-space:pre-wrap;margin-bottom:8px;min-height:48px;">${text ? esc(text) : '<span style="color:#aaa;">No answer</span>'}</div>
                  <div class="form-group" style="margin:0;">
                    <label>Score (0–${q.points}) — الدرجة</label>
                    <input class="form-control" type="number" min="0" max="${q.points}" step="0.5"
                      data-essay-score="${q.id}" value="${current !== '' ? current : ''}" placeholder="0–${q.points}"
                      ${!needsEssay && att.status === 'graded' ? 'readonly' : ''}/>
                  </div>
                </div>`;
              }).join('')}
              ${essayQs.length ? `<button class="btn btn-primary btn-sm" type="button" data-save-grade="${att.id}" style="margin-top:12px;">
                <i class="ti ti-check"></i> Save grade — حفظ التصحيح</button>` : ''}
            </div>`;
          }).join('')}
        </div>
        <div class="modal-footer"><button class="btn btn-outline" type="button" data-close>Close</button></div>
      </div>`;

    modal.style.display = 'flex';
    modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { modal.style.display = 'none'; }));

    modal.querySelectorAll('[data-save-grade]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const attemptId = btn.getAttribute('data-save-grade');
        const card = modal.querySelector(`[data-attempt="${attemptId}"]`);
        const essayScores = {};
        let missing = false;
        essayQs.forEach((q) => {
          const raw = card.querySelector(`[data-essay-score="${q.id}"]`)?.value;
          if (raw === '' || raw == null) { missing = true; return; }
          essayScores[q.id] = parseFloat(raw);
        });
        if (missing) {
          BLS.toast('Enter a score for each essay question', 'error');
          return;
        }
        btn.disabled = true;
        try {
          const res = await API.school.exams.gradeAttempt(attemptId, { essayScores });
          BLS.toast(`Graded — total score: ${res.score}`);
          openTeacherExamGrader(examId, onDone);
          if (onDone) onDone();
        } catch (e) {
          BLS.toast(e.message, 'error');
        } finally {
          btn.disabled = false;
        }
      });
    });
  }

  /** Student post-submit review — own answers + MCQ correct/incorrect (keys only after submit). */
  function openStudentExamReview(exam, questions, attempt) {
    const modal = ensureOverlay('exam-student-review-modal');
    const answers = Array.isArray(attempt?.answers) ? attempt.answers : [];
    const max = exam.maxScore != null ? exam.maxScore : null;
    const qs = questions || [];
    const cards = qs.map((q, idx) => {
      const a = answers.find((x) => x.questionId === q.id);
      if (q.questionType === 'essay') {
        const text = a?.essayText || a?.text || '';
        const pts = a?.pointsEarned;
        const graded = attempt.status === 'graded' && pts != null;
        return `<div class="sec-card" style="padding:14px;margin-bottom:12px;" data-exam-authored>
          <div style="font-weight:700;margin-bottom:8px;">Question ${idx + 1}</div>
          <div style="margin-bottom:8px;">${esc(q.prompt || '')}</div>
          <div style="font-size:13px;"><strong>Your answer:</strong>
            <div style="margin-top:6px;padding:10px;background:#f7f8fc;border-radius:8px;white-space:pre-wrap;">${text ? esc(text) : '<span style="color:#888;">Not answered</span>'}</div>
          </div>
          <div style="margin-top:8px;font-size:12px;color:#666;">${graded ? `Score: ${esc(pts)}/${esc(q.points)}` : 'Essay — awaiting teacher grade'}</div>
        </div>`;
      }
      const pickedIdx = a?.answerIndex;
      const yourAns = pickedIdx == null ? null : (q.options?.[pickedIdx] ?? `Option ${pickedIdx + 1}`);
      const correctIdx = q.correctIndex;
      const correctAns = correctIdx != null ? (q.options?.[correctIdx] ?? `Option ${correctIdx + 1}`) : null;
      // Trust server-graded `correct` when present — do not override false with a client Number() fallback
      // (that showed "✓ Correct" with 0 pts after strict === grading mismatches).
      const isCorrect = typeof a?.correct === 'boolean'
        ? a.correct === true
        : (pickedIdx != null && correctIdx != null && Number(pickedIdx) === Number(correctIdx));
      const unanswered = pickedIdx == null && !(a?.text);
      return `<div class="sec-card" style="padding:14px;margin-bottom:12px;" data-exam-authored>
        <div style="font-weight:700;margin-bottom:8px;">Question ${idx + 1}</div>
        <div style="margin-bottom:8px;">${esc(q.prompt || '')}</div>
        <div style="font-size:13px;margin-bottom:4px;"><strong>Your answer:</strong> ${unanswered ? '<span style="color:#888;">Not answered</span>' : esc(yourAns || '—')}</div>
        ${correctAns != null ? `<div style="font-size:13px;margin-bottom:6px;"><strong>Correct answer:</strong> ${esc(correctAns)}</div>` : ''}
        <div>${unanswered ? '<span class="tag tag-muted">Not answered</span>'
          : isCorrect ? '<span class="tag tag-done">✓ Correct</span>'
            : '<span class="tag tag-late">✗ Incorrect</span>'}
          ${a?.pointsEarned != null ? ` <span style="font-size:12px;color:#666;">${esc(a.pointsEarned)}/${esc(q.points)} pts</span>` : ''}
        </div>
      </div>`;
    }).join('');

    modal.innerHTML = `<div class="modal" style="max-width:720px;" data-no-translate>
      <div class="modal-header"><h3 data-bls-ui>Exam Review — <span data-exam-authored>${esc(exam?.title || '')}</span></h3>
        <button class="modal-close" type="button" data-close><i class="ti ti-x"></i></button></div>
      <div class="modal-body" style="max-height:70vh;overflow:auto;">
        <p style="font-size:13px;margin:0 0 12px;">Score: <strong>${attempt?.score != null ? esc(attempt.score) : '—'}${max != null ? ` / ${esc(max)}` : ''}</strong>
          · Attempt ${esc(attempt?.attemptNumber || 1)} · ${esc(attemptStatusText(attempt?.status))}</p>
        ${cards || '<p style="color:#888;">No questions.</p>'}
      </div>
      <div class="modal-footer"><button class="btn btn-outline" type="button" data-close>Close</button></div>
    </div>`;
    modal.style.display = 'flex';
    modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { modal.style.display = 'none'; }));
  }

  const ATTEMPT_STATUS = {
    available: 'Available — not started',
    in_progress: 'In progress',
    submitted: 'Submitted',
    graded: 'Graded',
  };
  const attemptStatusText = (s) => ATTEMPT_STATUS[s] || s || '—';
  const scoreText = (att, max) => (att.score != null ? `${Number(att.score)}${max != null ? `/${Number(max)}` : ''}` : '—');

  function ensureOverlay(id, zIndex) {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('div');
      el.className = 'modal-overlay';
      el.id = id;
      document.body.appendChild(el);
    }
    if (zIndex) el.style.zIndex = String(zIndex);
    return el;
  }

  /** Attempts table (Student / Attempt / Status / Score / Submitted) with "Allow New Attempt". Teacher owner or admin. */
  async function openExamResults(examId, onChange) {
    const modal = ensureOverlay('exam-results-modal');
    modal.innerHTML = `<div class="modal" style="max-width:860px;" data-no-translate><div class="modal-header"><h3 data-bls-ui>${ui('Results')}</h3>
      <button class="modal-close" type="button" data-close data-bls-ui><i class="ti ti-x"></i></button></div>
      <div class="modal-body"><p class="bls-loading">${ui('Loading attempts…') || 'Loading attempts…'}</p></div></div>`;
    modal.style.display = 'flex';
    const close = () => { modal.style.display = 'none'; };
    modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));

    let data;
    try {
      data = await API.school.exams.attempts(examId);
    } catch (e) {
      modal.querySelector('.modal-body').innerHTML = `<p style="color:var(--danger,#c33);">${esc(e.message || 'Failed to load attempts')}</p>`;
      return;
    }
    const exam = data.exam || {};
    const attempts = data.attempts || [];
    const max = exam.maxScore != null ? exam.maxScore : null;
    const rows = attempts.map((a) => {
      const canReopen = data.canReopen && a.isLatest && (a.status === 'submitted' || a.status === 'graded');
      const openFromReopen = a.isLatest && (a.status === 'available' || a.status === 'in_progress') && a.reopenedFromAttemptId;
      const submitted = a.submittedAt ? fmtSchoolLocal(a.submittedAt) : '—';
      const canReview = a.status === 'submitted' || a.status === 'graded';
      return `<tr data-att-row="${esc(a.id)}">
        <td class="att-student" data-label="Student"><strong>${esc(a.studentName || '')}</strong><small>${esc(a.studentCode || '')}</small></td>
        <td data-label="Attempt">Attempt ${esc(a.attemptNumber)}${a.isCurrentResult ? '<span class="exam-att-current" title="Counts as the current result">Current</span>' : ''}</td>
        <td data-label="Status">${esc(attemptStatusText(a.status))}</td>
        <td data-label="Score">${esc(scoreText(a, max))}</td>
        <td data-label="Submitted">${esc(submitted)}</td>
        <td class="att-actions-cell" data-label=""><div class="att-actions">
          ${canReview ? `<button class="btn btn-outline btn-sm" type="button" data-review="${esc(a.id)}"><i class="ti ti-eye"></i> Review answers</button>` : ''}
          ${canReopen ? `<button class="btn btn-primary btn-sm" type="button" data-reopen="${esc(a.id)}"><i class="ti ti-refresh"></i> Allow New Attempt</button>` : ''}
          ${openFromReopen ? `<span class="tag tag-warn">Reopened${a.reopenedByName ? ` by ${esc(a.reopenedByName)}` : ''}</span>` : ''}
        </div></td>
      </tr>`;
    }).join('');
    modal.innerHTML = `<div class="modal" style="max-width:900px;" data-no-translate>
      <div class="modal-header"><h3 data-bls-ui>${ui('Results')} — <span data-exam-authored>${esc(exam.title || '')}</span></h3>
        <button class="modal-close" type="button" data-close><i class="ti ti-x"></i></button></div>
      <div class="modal-body">
        <p class="exam-att-note">Every attempt is kept. <strong>Current</strong> marks the attempt whose score counts (the latest submitted attempt).
          ${data.canReopen ? '' : '<br/><strong>Reopen unavailable:</strong> the exam is not published to students yet.'}</p>
        ${attempts.length ? `<table class="exam-att-table"><thead><tr><th>Student</th><th>Attempt</th><th>Status</th><th>Score</th><th>Submitted</th><th></th></tr></thead><tbody>${rows}</tbody></table>`
          : '<p style="text-align:center;color:#888;padding:24px;">No attempts yet.</p>'}
      </div>
      <div class="modal-footer"><button class="btn btn-outline" type="button" data-close>Close</button></div>
    </div>`;
    modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    modal.querySelectorAll('[data-reopen]').forEach((b) => b.addEventListener('click', () => {
      const att = attempts.find((x) => x.id === b.getAttribute('data-reopen'));
      if (att) confirmReopen(exam, att, max, () => { openExamResults(examId, onChange); if (onChange) onChange(); });
    }));
    modal.querySelectorAll('[data-review]').forEach((b) => b.addEventListener('click', async () => {
      const att = attempts.find((x) => x.id === b.getAttribute('data-review'));
      if (!att) return;
      try {
        const { exam: ex, questions } = await API.school.exams.get(examId);
        openAttemptAnswerReview(ex || exam, questions || [], att);
      } catch (e) {
        BLS.toast(e.message || 'Could not load review', 'error');
      }
    }));
  }

  /** Teacher/Admin full answer review for one attempt (reuses attempt payload from list). */
  function openAttemptAnswerReview(exam, questions, att) {
    const answers = Array.isArray(att.answers) ? att.answers : [];
    const qs = questions || [];
    const modal = ensureOverlay('exam-attempt-review-modal', 4200);
    const cards = qs.map((q, idx) => {
      const a = answers.find((x) => x.questionId === q.id);
      if (q.questionType === 'essay') {
        const text = a?.essayText || a?.answer || a?.text || '';
        return `<div class="sec-card" style="padding:12px;margin-bottom:10px;" data-exam-authored>
          <strong>Q${idx + 1} (Essay)</strong>
          <div style="margin:6px 0;">${esc(q.prompt || '')}</div>
          <div style="padding:8px;background:#f7f8fc;border-radius:6px;white-space:pre-wrap;">${text ? esc(text) : '<span style="color:#888;">Not answered</span>'}</div>
          <div style="margin-top:6px;font-size:12px;">Score: ${a?.pointsEarned != null ? esc(a.pointsEarned) : '—'} / ${esc(q.points)}</div>
        </div>`;
      }
      const pickedIdx = a?.answerIndex;
      const yourAns = pickedIdx == null ? null : (q.options?.[pickedIdx] ?? `Option ${pickedIdx + 1}`);
      const correctAns = q.correctIndex != null ? (q.options?.[q.correctIndex] ?? `Option ${q.correctIndex + 1}`) : null;
      const ok = a?.correct === true;
      return `<div class="sec-card" style="padding:12px;margin-bottom:10px;" data-exam-authored>
        <strong>Q${idx + 1} (MCQ)</strong>
        <div style="margin:6px 0;">${esc(q.prompt || '')}</div>
        <div>Student answer: ${pickedIdx == null ? '<span style="color:#888;">Not answered</span>' : esc(yourAns)}</div>
        <div>Correct answer: ${correctAns != null ? esc(correctAns) : '—'}</div>
        <div style="margin-top:4px;">${pickedIdx == null ? '<span class="tag tag-muted">Not answered</span>' : ok ? '<span class="tag tag-done">✓ Correct</span>' : '<span class="tag tag-late">✗ Incorrect</span>'}
          · ${a?.pointsEarned ?? 0}/${q.points} pts</div>
      </div>`;
    }).join('');
    modal.innerHTML = `<div class="modal" style="max-width:720px;" data-no-translate>
      <div class="modal-header"><h3>Answer Review — ${esc(att.studentName || '')} · Attempt ${esc(att.attemptNumber)}</h3>
        <button class="modal-close" type="button" data-close><i class="ti ti-x"></i></button></div>
      <div class="modal-body" style="max-height:70vh;overflow:auto;">
        <p style="font-size:13px;">${esc(exam?.title || '')} · Score ${esc(scoreText(att, exam?.maxScore))} · ${esc(attemptStatusText(att.status))}</p>
        ${cards}
      </div>
      <div class="modal-footer"><button class="btn btn-outline" type="button" data-close>Close</button></div>
    </div>`;
    modal.style.display = 'flex';
    modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { modal.style.display = 'none'; }));
  }

  function confirmReopen(exam, att, max, onDone) {
    const modal = ensureOverlay('exam-reopen-modal', 4100);
    modal.innerHTML = `<div class="modal" style="max-width:480px;" role="dialog" aria-modal="true" aria-labelledby="exam-reopen-title">
      <div class="modal-header"><h3 id="exam-reopen-title">Allow New Attempt — السماح بمحاولة جديدة</h3>
        <button class="modal-close" type="button" data-close><i class="ti ti-x"></i></button></div>
      <div class="modal-body">
        <dl class="exam-reopen-summary">
          <dt>Student</dt><dd>${esc(att.studentName || '')}${att.studentCode ? ` · ${esc(att.studentCode)}` : ''}</dd>
          <dt>Exam</dt><dd>${esc(exam.title || '')}</dd>
          <dt>Previous attempt</dt><dd>Attempt ${esc(att.attemptNumber)} — ${esc(attemptStatusText(att.status))} — ${esc(scoreText(att, max))}</dd>
        </dl>
        <p class="exam-reopen-warn">The previous attempt will remain محفوظًا in the attempt history. A new attempt will be created for this student.<br/>
          المحاولة السابقة ستبقى محفوظة في سجل المحاولات. سيتم إنشاء محاولة جديدة لهذا الطالب.</p>
      </div>
      <div class="modal-footer">
        <button class="btn btn-outline" type="button" data-close>Cancel</button>
        <button class="btn btn-primary" type="button" data-confirm-reopen>Allow New Attempt</button>
      </div></div>`;
    modal.style.display = 'flex';
    const close = () => { modal.style.display = 'none'; };
    modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    const btn = modal.querySelector('[data-confirm-reopen]');
    btn.addEventListener('click', async () => {
      if (btn.disabled) return;
      btn.disabled = true;
      btn.textContent = 'Creating…';
      try {
        const res = await API.school.exams.reopenAttempt(exam.id, att.id, { studentId: att.studentId });
        BLS.toast(res.created
          ? `Attempt ${res.newAttempt?.attemptNumber} opened for ${res.student?.name || 'student'}`
          : `Attempt ${res.newAttempt?.attemptNumber} is already open for this student`);
        close();
        if (onDone) onDone();
      } catch (e) {
        BLS.toast(e.message || 'Could not reopen', 'error');
        btn.disabled = false;
        btn.textContent = 'Allow New Attempt';
      }
    });
  }

  /**
   * Target Students picker (All / Stage / Grade / Class / Specific students).
   * Options are limited to the teacher's own classes; counts come from the server.
   * Source of truth = assigned class labels from /school/my-classes (TCA → courses.grade).
   * Never drop an assigned label merely because CLASS_LEVELS catalog is incomplete.
   */
  function mountTargetPicker(root, classes) {
    if (!root) return null;
    const CL = window.BLSClassLevels;
    const LEVELS = CL?.CLASS_LEVELS || [];
    const STAGES = CL?.STAGES || [];

    function buildTree(classList) {
      const labels = [...new Set((classList || []).map((c) => c.grade || c.name).filter(Boolean))];
      const out = [];
      labels.forEach((label) => {
        const parts = String(label).split(/\s*[—–]\s*/);
        const levelLabel = (parts[0] || '').trim();
        const sectionLabel = (parts[1] || '').trim();
        const level = LEVELS.find((l) => l.label === levelLabel)
          || LEVELS.find((l) => l.label.toLowerCase() === levelLabel.toLowerCase());
        if (!level) return;
        const stage = STAGES.find((s) => s.levelIds.includes(level.id));
        if (!stage) return;
        let section = (level.sections || []).find((s) => s.label === sectionLabel || s.id === sectionLabel);
        if (!section && sectionLabel) {
          // Assigned section exists in production but is missing from static catalog — keep it.
          section = { id: sectionLabel, label: sectionLabel };
        }
        if (!section) return;
        out.push({ label, stage, level, section });
      });
      return out;
    }

    let tree = buildTree(classes);

    const q = (sel) => root.querySelector(sel);
    const els = {
      scope: q('#exam-t-scope'),
      stage: q('#exam-t-stage'),
      grade: q('#exam-t-grade'),
      cls: q('#exam-t-class'),
      studentsBox: q('#exam-t-students'),
      search: q('#exam-t-search'),
      results: q('#exam-t-results'),
      more: q('#exam-t-more'),
      chipbar: q('#exam-t-chipbar'),
      chips: q('#exam-t-chips'),
      clear: q('#exam-t-clear'),
      preview: q('#exam-t-preview'),
    };
    const state = { type: 'all', stage: '', grade: '', cls: '', selected: new Map(), page: 1, term: '' };
    let previewSeq = 0;
    let searchSeq = 0;
    let previewTimer = null;
    let searchTimer = null;

    const opt = (value, text) => `<option value="${esc(value)}">${esc(text)}</option>`;
    const uniqBy = (arr, key) => arr.filter((x, i) => arr.findIndex((y) => key(y) === key(x)) === i);

    function fillStage() {
      const stages = uniqBy(tree.map((t) => t.stage), (s) => s.id);
      els.stage.innerHTML = opt('', '— Select stage —') + stages.map((s) => opt(s.id, s.label)).join('');
      els.stage.value = state.stage;
    }
    function fillGrade() {
      const levels = uniqBy(tree.filter((t) => t.stage.id === state.stage).map((t) => t.level), (l) => l.id);
      els.grade.innerHTML = opt('', '— Select grade —') + levels.map((l) => opt(l.id, l.label)).join('');
      els.grade.disabled = !state.stage;
      els.grade.value = state.grade;
    }
    function fillClass() {
      const secs = tree.filter((t) => t.stage.id === state.stage && t.level.id === state.grade).map((t) => t.section);
      // Show "Grade — section" context via option text when helpful; value stays section id for API.
      els.cls.innerHTML = opt('', '— Select class —') + uniqBy(secs, (s) => s.id).map((s) => {
        const row = tree.find((t) => t.stage.id === state.stage && t.level.id === state.grade && t.section.id === s.id);
        const text = row?.label || s.label;
        return opt(s.id, text);
      }).join('');
      els.cls.disabled = !state.grade;
      els.cls.value = state.cls;
    }

    function showLevels() {
      const need = { stage: ['stage'], grade: ['stage', 'grade'], class: ['stage', 'grade', 'class'] }[state.type] || [];
      els.scope.hidden = !need.length;
      els.scope.querySelectorAll('[data-t-level]').forEach((g) => {
        g.hidden = !need.includes(g.getAttribute('data-t-level'));
      });
      els.studentsBox.hidden = state.type !== 'students';
    }

    function setPreview(text, cls = '') {
      els.preview.className = `exam-t-preview${cls ? ` ${cls}` : ''}`;
      els.preview.textContent = text || '';
    }

    function payload() {
      if (state.type === 'students') {
        return { targetType: 'students', studentIds: [...state.selected.keys()] };
      }
      const p = { targetType: state.type };
      if (['stage', 'grade', 'class'].includes(state.type)) p.stage = state.stage;
      if (['grade', 'class'].includes(state.type)) p.grade = state.grade;
      if (state.type === 'class') p.className = state.cls;
      return p;
    }

    function missing() {
      if (!tree.length && state.type !== 'students') return 'No classes are assigned to you yet.';
      if (state.type === 'students') return state.selected.size ? '' : 'Select at least one student';
      if (['stage', 'grade', 'class'].includes(state.type) && !state.stage) return 'Select a stage';
      if (['grade', 'class'].includes(state.type) && !state.grade) return 'Select a grade';
      if (state.type === 'class' && !state.cls) return 'Select a class';
      return '';
    }

    function schedulePreview() {
      clearTimeout(previewTimer);
      const need = missing();
      if (need) { setPreview(need, 'is-loading'); return; }
      setPreview('Checking target…', 'is-loading');
      previewTimer = setTimeout(async () => {
        const seq = ++previewSeq;
        try {
          const res = await API.school.exams.targetPreview(payload());
          if (seq !== previewSeq) return;
          const classes = res.classCount > 1 ? ` · ${res.classCount} classes` : '';
          setPreview(`${res.text}${classes}`);
        } catch (e) {
          if (seq !== previewSeq) return;
          setPreview(e.message || 'Could not check target', 'is-error');
        }
      }, 250);
    }

    function renderChips() {
      els.chipbar.hidden = state.selected.size === 0;
      els.chips.innerHTML = [...state.selected.entries()].map(([id, s]) =>
        `<span class="exam-t-chip"><span>${esc(s.fullName)}${s.studentCode ? ` · ${esc(s.studentCode)}` : ''}</span>
          <button type="button" data-chip-remove="${esc(id)}" aria-label="Remove ${esc(s.fullName)}"><i class="ti ti-x"></i></button></span>`
      ).join('');
    }

    function rowHtml(s) {
      const checked = state.selected.has(s.id) ? ' checked' : '';
      return `<label class="exam-t-row" role="option" aria-selected="${checked ? 'true' : 'false'}">
        <input type="checkbox" value="${esc(s.id)}"${checked}/>
        <span class="who"><strong>${esc(s.fullName)}</strong>
          <small>${esc(s.studentCode || '—')}${s.classPath ? ` / ${esc(s.classPath)}` : ''}</small></span>
      </label>`;
    }

    async function search({ append = false } = {}) {
      const seq = ++searchSeq;
      if (!append) state.page = 1;
      try {
        const res = await API.school.exams.targetStudents({ q: state.term, page: state.page, limit: 20 });
        if (seq !== searchSeq) return;
        const rows = res.students || [];
        rows.forEach((s) => { els.results.__cache = els.results.__cache || new Map(); els.results.__cache.set(s.id, s); });
        const html = rows.map(rowHtml).join('');
        if (append) els.results.insertAdjacentHTML('beforeend', html);
        else els.results.innerHTML = html || `<div class="exam-t-empty">${state.term ? 'No students match your search.' : 'No students in your classes.'}</div>`;
        els.more.hidden = !res.hasMore;
      } catch (e) {
        if (seq !== searchSeq) return;
        els.results.innerHTML = `<div class="exam-t-empty">${esc(e.message || 'Search failed')}</div>`;
        els.more.hidden = true;
      }
    }

    function syncRowChecks() {
      els.results.querySelectorAll('input[type=checkbox]').forEach((cb) => {
        cb.checked = state.selected.has(cb.value);
        cb.closest('[role=option]')?.setAttribute('aria-selected', cb.checked ? 'true' : 'false');
      });
    }

    function notifyChange() {
      try { root.__examTargetOnChange?.(state); } catch { /* ignore */ }
    }

    root.querySelectorAll('input[name="exam-target-type"]').forEach((r) => {
      r.addEventListener('change', () => {
        if (!r.checked) return;
        state.type = r.value;
        showLevels();
        if (state.type === 'students' && !els.results.innerHTML.trim()) search();
        schedulePreview();
        notifyChange();
      });
    });
    els.stage.addEventListener('change', () => {
      state.stage = els.stage.value;
      state.grade = '';
      state.cls = '';
      fillGrade();
      fillClass();
      schedulePreview();
      notifyChange();
    });
    els.grade.addEventListener('change', () => {
      state.grade = els.grade.value;
      state.cls = '';
      fillClass();
      schedulePreview();
      notifyChange();
    });
    els.cls.addEventListener('change', () => {
      state.cls = els.cls.value;
      schedulePreview();
      notifyChange();
    });
    els.search.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.term = els.search.value.trim();
        search();
      }, 300);
    });
    els.search.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
    els.more.addEventListener('click', () => { state.page += 1; search({ append: true }); });
    els.results.addEventListener('change', (e) => {
      const cb = e.target.closest('input[type=checkbox]');
      if (!cb) return;
      const s = els.results.__cache?.get(cb.value);
      if (cb.checked && s) state.selected.set(s.id, s);
      else state.selected.delete(cb.value);
      cb.closest('[role=option]')?.setAttribute('aria-selected', cb.checked ? 'true' : 'false');
      renderChips();
      schedulePreview();
      notifyChange();
    });
    els.chips.addEventListener('click', (e) => {
      const b = e.target.closest('[data-chip-remove]');
      if (!b) return;
      state.selected.delete(b.getAttribute('data-chip-remove'));
      renderChips();
      syncRowChecks();
      schedulePreview();
      notifyChange();
    });
    els.clear.addEventListener('click', () => {
      state.selected.clear();
      renderChips();
      syncRowChecks();
      schedulePreview();
      notifyChange();
    });

    function reset() {
      state.type = 'all';
      state.stage = '';
      state.grade = '';
      state.cls = '';
      state.selected.clear();
      state.term = '';
      els.search.value = '';
      els.results.innerHTML = '';
      els.more.hidden = true;
      const all = root.querySelector('input[name="exam-target-type"][value="all"]');
      if (all) all.checked = true;
      fillStage();
      fillGrade();
      fillClass();
      showLevels();
      renderChips();
      schedulePreview();
      notifyChange();
    }

    reset();
    return {
      reset,
      setClasses(nextClasses) {
        tree = buildTree(nextClasses);
        // Keep current selection if still valid; otherwise refresh dropdowns.
        if (state.stage && !tree.some((t) => t.stage.id === state.stage)) state.stage = '';
        if (state.grade && !tree.some((t) => t.level.id === state.grade)) state.grade = '';
        if (state.cls && !tree.some((t) => t.section.id === state.cls)) state.cls = '';
        fillStage();
        fillGrade();
        fillClass();
        schedulePreview();
        notifyChange();
      },
      getPayload() {
        const need = missing();
        if (need) throw new Error(need);
        return payload();
      },
      /** Assigned labels currently visible in the picker (after taxonomy + synthesize). */
      getVisibleLabels() {
        return tree.map((t) => t.label);
      },
      /** Grade labels in scope for the current target selection (for subject options). */
      getTargetGradeLabels() {
        if (state.type === 'all') return tree.map((t) => t.label);
        if (state.type === 'students') {
          const fromSelected = [...state.selected.values()]
            .map((s) => s.grade || s.classLabel || s.classPath)
            .filter(Boolean);
          if (fromSelected.length) return [...new Set(fromSelected)];
          return tree.map((t) => t.label);
        }
        return tree.filter((t) => {
          if (state.stage && t.stage.id !== state.stage) return false;
          if (['grade', 'class'].includes(state.type) && state.grade && t.level.id !== state.grade) return false;
          if (state.type === 'class' && state.cls && t.section.id !== state.cls) return false;
          return true;
        }).map((t) => t.label);
      },
      onChange(fn) {
        if (typeof fn === 'function') root.__examTargetOnChange = fn;
      },
      state,
    };
  }

  window.BLSExamUI = {
    openTeacherExamBuilder, openStudentExam, openTeacherExamGrader, openExamResults, openStudentExamReview, openAttemptAnswerReview, mountTargetPicker,
  };
})();
