/* Bristol — online exam builder & student take-exam UI */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  async function openTeacherExamBuilder(examId, onSaved) {
    const data = await API.school.exams.get(examId);
    const { exam, questions } = data;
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
      modal.innerHTML = `
        <div class="modal" style="max-width:640px;">
          <div class="modal-header"><h3>Exam Questions — ${esc(exam.title)}</h3>
            <button class="modal-close" type="button" data-close><i class="ti ti-x"></i></button></div>
          <div class="modal-body" style="max-height:60vh;overflow:auto;">
            <div id="eq-list">${qList.map((q, i) => questionRow(q, i)).join('')}</div>
            <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" type="button" data-add="mcq"><i class="ti ti-list-check"></i> Add MCQ</button>
              <button class="btn btn-outline btn-sm" type="button" data-add="essay"><i class="ti ti-writing"></i> Add Essay</button>
              <button class="btn btn-gold btn-sm" type="button" data-import-bank><i class="ti ti-database"></i> Import from Bank</button>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-outline" type="button" data-close>Cancel</button>
            <button class="btn btn-primary" type="button" data-save>Save Questions</button>
            ${!exam.published ? '<button class="btn btn-gold" type="button" data-publish>Publish to Students</button>' : '<span class="tag tag-done">Published</span>'}
          </div>
        </div>`;
      modal.style.display = 'flex';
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
          qList[i].imageUrl = res.url;
          BLS.toast('Image attached');
          render();
        } catch (e) { BLS.toast(e.message || 'Upload failed', 'error'); }
      }));
      modal.querySelectorAll('[data-clear-img]').forEach((b) => b.addEventListener('click', () => {
        qList[parseInt(b.getAttribute('data-clear-img'), 10)].imageUrl = null;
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
      if (modal.querySelector('[data-publish]')) {
        modal.querySelector('[data-publish]').addEventListener('click', async () => {
          try {
            collectQuestions(qList);
            await API.school.exams.setQuestions(examId, { questions: qList });
            await API.school.exams.publish(examId);
            BLS.toast('Exam published to students');
            modal.style.display = 'none';
            if (onSaved) onSaved();
          } catch (e) { BLS.toast(e.message, 'error'); }
        });
      }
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
      return `<div style="margin-top:8px;">
        <label style="font-size:12px;font-weight:600;">Question image (optional)</label>
        ${q.imageUrl ? `<div style="margin:6px 0;"><img src="${esc(q.imageUrl)}" alt="" style="max-width:100%;max-height:160px;border-radius:8px;border:1px solid #eee;"/>
          <button class="btn btn-outline btn-sm" type="button" data-clear-img="${i}" style="margin-top:6px;">Remove image</button></div>` : ''}
        <input type="file" class="form-control" accept="image/*" data-q-img="${i}"/>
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
    const { exam, questions, attempt, timing, serverNow } = data;
    if (attempt && attempt.status !== 'in_progress') {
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

    let remainingMs = timing?.limited
      ? Math.max(0, (timing.remainingMs != null
        ? timing.remainingMs
        : (new Date(timing.endsAt).getTime() - Date.now())))
      : null;
    // Align loosely with server clock if provided
    if (timing?.limited && timing.endsAt && serverNow) {
      const skew = Date.now() - new Date(serverNow).getTime();
      remainingMs = Math.max(0, new Date(timing.endsAt).getTime() - (Date.now() - skew));
    }

    let timerId = null;
    let submitting = false;

    const collectAnswers = () => (questions || []).map((q) => {
      if (q.questionType === 'essay') {
        const el = modal.querySelector(`textarea[data-ans="${q.id}"]`);
        return { questionId: q.id, essayText: el?.value || '' };
      }
      const picked = modal.querySelector(`input[name="q${q.id}"]:checked`);
      return { questionId: q.id, answerIndex: picked ? parseInt(picked.value, 10) : null };
    });

    const doSubmit = async (auto = false) => {
      if (submitting) return;
      submitting = true;
      if (timerId) { clearInterval(timerId); timerId = null; }
      const btn = modal.querySelector('[data-submit]');
      if (btn) { btn.disabled = true; btn.textContent = auto ? 'Time up — submitting…' : 'Submitting…'; }
      try {
        const res = await API.school.exams.submit(examId, { answers: collectAnswers() });
        const msg = res.attempt?.status === 'submitted'
          ? 'Submitted! Essay answers will be graded by your teacher.'
          : `Submitted! Score: ${res.attempt?.score ?? '—'}`;
        BLS.toast(auto ? `Time is up. ${msg}` : msg);
        modal.style.display = 'none';
        if (onDone) onDone();
      } catch (e) {
        BLS.toast(e.message, 'error');
        submitting = false;
        if (btn) { btn.disabled = false; btn.textContent = 'Submit Exam'; }
      }
    };

    const formatRemain = (ms) => {
      const total = Math.max(0, Math.ceil(ms / 1000));
      const m = Math.floor(total / 60);
      const s = total % 60;
      return `${m}:${String(s).padStart(2, '0')}`;
    };

    modal.innerHTML = `
      <div class="modal" style="max-width:640px;">
        <div class="modal-header" style="align-items:center;gap:12px;">
          <h3 style="flex:1;margin:0;">${esc(exam.title)}</h3>
          ${timing?.limited ? `<span id="exam-timer" style="font-weight:800;font-variant-numeric:tabular-nums;color:#1B2E6B;background:#E8F0FF;padding:6px 10px;border-radius:8px;font-size:14px;">${formatRemain(remainingMs || 0)}</span>` : ''}
          <button class="modal-close" type="button" data-close><i class="ti ti-x"></i></button>
        </div>
        <div class="modal-body" style="max-height:65vh;overflow:auto;">
          ${timing?.limited ? `<p style="font-size:12px;color:#888;margin:0 0 12px;">Timed exam — ${esc(String(exam.durationMin))} minutes. The exam submits automatically when time runs out.</p>` : ''}
          ${(questions || []).map((q, i) => {
            const img = q.imageUrl
              ? `<img src="${esc(q.imageUrl)}" alt="" style="max-width:100%;max-height:220px;border-radius:10px;margin:8px 0;display:block;"/>`
              : '';
            if (q.questionType === 'essay') {
              return `<div class="sec-card" style="padding:12px;margin-bottom:10px;">
                <p><strong>Q${i + 1}.</strong> ${esc(q.prompt)} <span style="color:#888;">(${q.points} pts)</span></p>
                ${img}
                <textarea class="form-control" rows="4" data-ans="${q.id}" placeholder="Your answer…"></textarea>
              </div>`;
            }
            const opts = q.options || [];
            return `<div class="sec-card" style="padding:12px;margin-bottom:10px;">
              <p><strong>Q${i + 1}.</strong> ${esc(q.prompt)} <span style="color:#888;">(${q.points} pts)</span></p>
              ${img}
              ${opts.map((o, j) => `<label style="display:block;margin:6px 0;"><input type="radio" name="q${q.id}" value="${j}" data-ans="${q.id}"/> ${esc(o)}</label>`).join('')}
            </div>`;
          }).join('')}
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" type="button" data-close>Cancel</button>
          <button class="btn btn-primary" type="button" data-submit>Submit Exam</button>
        </div>
      </div>`;
    modal.style.display = 'flex';

    const stopTimer = () => { if (timerId) { clearInterval(timerId); timerId = null; } };
    modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => {
      stopTimer();
      modal.style.display = 'none';
    }));
    modal.querySelector('[data-submit]').addEventListener('click', () => doSubmit(false));

    if (timing?.limited) {
      const timerEl = modal.querySelector('#exam-timer');
      timerId = setInterval(() => {
        remainingMs = Math.max(0, (remainingMs || 0) - 1000);
        if (timerEl) {
          timerEl.textContent = formatRemain(remainingMs);
          if (remainingMs <= 60_000) timerEl.style.color = '#E24B4A';
        }
        if (remainingMs <= 0) {
          stopTimer();
          doSubmit(true);
        }
      }, 1000);
    }
  }

  async function openTeacherExamGrader(examId, onDone) {
    const [{ exam, questions }, { attempts }] = await Promise.all([
      API.school.exams.get(examId),
      API.school.exams.attempts(examId),
    ]);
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
        <div class="modal" style="max-width:560px;">
          <div class="modal-header"><h3>Grade Exam — ${esc(exam.title)}</h3>
            <button class="modal-close" type="button" data-close><i class="ti ti-x"></i></button></div>
          <div class="modal-body"><p style="text-align:center;color:#888;padding:24px;">No student submissions yet.</p></div>
          <div class="modal-footer"><button class="btn btn-outline" type="button" data-close>Close</button></div>
        </div>`;
      modal.style.display = 'flex';
      modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { modal.style.display = 'none'; }));
      return;
    }

    modal.innerHTML = `
      <div class="modal" style="max-width:720px;">
        <div class="modal-header"><h3>Grade Submissions — ${esc(exam.title)}</h3>
          <button class="modal-close" type="button" data-close><i class="ti ti-x"></i></button></div>
        <div class="modal-body" style="max-height:70vh;overflow:auto;">
          ${essayQs.length ? '' : '<p style="font-size:12px;color:#888;margin-bottom:12px;">This exam has no essay questions — MCQ is auto-graded.</p>'}
          ${attempts.map((att) => {
            const answers = Array.isArray(att.answers) ? att.answers : [];
            const needsEssay = att.status === 'submitted' || answers.some((a) => a.needsGrading);
            return `<div class="sec-card" style="padding:14px;margin-bottom:14px;" data-attempt="${att.id}">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
                <div><strong>${esc(att.studentName)}</strong>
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

  window.BLSExamUI = { openTeacherExamBuilder, openStudentExam, openTeacherExamGrader };
})();
