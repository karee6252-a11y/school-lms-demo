/* Bristol — assignment submit (PDF re-upload) & teacher grading UI */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function ensureModal(id) {
    let modal = document.getElementById(id);
    if (!modal) {
      modal = document.createElement('div');
      modal.className = 'modal-overlay';
      modal.id = id;
      document.body.appendChild(modal);
    }
    return modal;
  }

  function closeModal(modal) {
    modal.style.display = 'none';
  }

  /**
   * Student submission flow:
   * - PDF worksheet: download → complete offline → re-upload
   * - Written: text answer (+ optional file)
   */
  function openStudentSubmit(assignment, onDone) {
    const isPdfWorksheet = Boolean(assignment.attachmentUrl);
    const modal = ensureModal('assign-submit-modal');

    modal.innerHTML = `
      <div class="modal" style="max-width:560px;">
        <div class="modal-header">
          <h3>${esc(assignment.title)}</h3>
          <button class="modal-close" type="button" data-close><i class="ti ti-x"></i></button>
        </div>
        <div class="modal-body">
          ${assignment.description ? `<p style="font-size:13px;color:#555;margin-bottom:14px;">${esc(assignment.description)}</p>` : ''}
          ${isPdfWorksheet ? `
            <div class="sec-card" style="padding:14px;margin-bottom:12px;background:#F8FAFF;">
              <h5 style="font-size:13px;margin-bottom:8px;"><i class="ti ti-file-type-pdf"></i> PDF Worksheet — ورقة عمل</h5>
              <ol style="font-size:12px;color:#555;padding-left:18px;margin:0 0 12px;line-height:1.7;">
                <li>Download the worksheet below</li>
                <li>Print it or open on your device and complete the answers</li>
                <li>Scan or save as PDF/photo, then upload your completed work</li>
              </ol>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button class="btn btn-outline btn-sm" type="button" data-download><i class="ti ti-download"></i> Download ${esc(assignment.attachmentName || 'Worksheet')}</button>
                <button class="btn btn-outline btn-sm" type="button" data-print><i class="ti ti-printer"></i> Print</button>
              </div>
            </div>
            <div class="form-group">
              <label>Upload completed work — ارفع العمل المكتمل *</label>
              <input type="file" class="form-control" id="assign-submit-file" accept="application/pdf,.pdf,image/png,image/jpeg,image/webp"/>
              <p style="font-size:11px;color:#888;margin-top:6px;">PDF or clear photo of your completed worksheet</p>
            </div>
            <div class="form-group">
              <label>Notes (optional)</label>
              <textarea class="form-control" id="assign-submit-notes" rows="2" placeholder="Any comment for your teacher…"></textarea>
            </div>
          ` : `
            <div class="form-group">
              <label>Your answer — إجابتك *</label>
              <textarea class="form-control" id="assign-submit-answer" rows="6" placeholder="Type your answer here…"></textarea>
            </div>
            <div class="form-group">
              <label>Attach file (optional)</label>
              <input type="file" class="form-control" id="assign-submit-file" accept="application/pdf,.pdf,image/png,image/jpeg,image/webp,.doc,.docx"/>
            </div>
          `}
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" type="button" data-close>Cancel</button>
          <button class="btn btn-primary" type="button" data-submit><i class="ti ti-send"></i> Submit Assignment</button>
        </div>
      </div>`;

    modal.style.display = 'flex';
    modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeModal(modal)));

    if (isPdfWorksheet) {
      modal.querySelector('[data-download]')?.addEventListener('click', () => {
        BLSAuth.openFile(assignment.attachmentUrl, assignment.attachmentName || 'worksheet.pdf')
          .catch((e) => BLS.toast(e.message, 'error'));
      });
      modal.querySelector('[data-print]')?.addEventListener('click', async () => {
        try {
          await BLSAuth.openFile(assignment.attachmentUrl, assignment.attachmentName || 'worksheet.pdf');
        } catch (e) { BLS.toast(e.message, 'error'); }
      });
    }

    modal.querySelector('[data-submit]').addEventListener('click', async () => {
      const file = modal.querySelector('#assign-submit-file')?.files?.[0];
      const notes = modal.querySelector('#assign-submit-notes')?.value?.trim() || '';
      const answer = modal.querySelector('#assign-submit-answer')?.value?.trim() || '';
      const content = isPdfWorksheet ? notes : answer;
      const submitBtn = modal.querySelector('[data-submit]');

      if (isPdfWorksheet && !file) {
        BLS.toast('Please upload your completed worksheet (PDF or photo)', 'error');
        return;
      }
      if (!isPdfWorksheet && !file && !answer) {
        BLS.toast('Please enter your answer or attach a file', 'error');
        return;
      }

      const prevLabel = submitBtn.innerHTML;
      submitBtn.disabled = true;
      submitBtn.innerHTML = file
        ? '<i class="ti ti-loader"></i> Uploading…'
        : '<i class="ti ti-loader"></i> Submitting…';

      try {
        if (file && API.school.assignments.submitWithFile) {
          await API.school.assignments.submitWithFile(assignment.id, file, { content });
        } else {
          await API.school.assignments.submit(assignment.id, { content });
        }
        BLS.toast('Assignment submitted successfully');
        closeModal(modal);
        if (onDone) onDone();
      } catch (e) {
        BLS.toast(e.message, 'error');
      } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = prevLabel;
      }
    });
  }

  /** Teacher: view submissions and grade */
  async function openTeacherGrader(assignmentId, title, onDone) {
    const { submissions } = await API.school.assignments.submissions(assignmentId);
    const modal = ensureModal('assign-grader-modal');

    modal.innerHTML = `
      <div class="modal" style="max-width:680px;">
        <div class="modal-header">
          <h3>Submissions — ${esc(title)}</h3>
          <button class="modal-close" type="button" data-close><i class="ti ti-x"></i></button>
        </div>
        <div class="modal-body" style="max-height:65vh;overflow:auto;">
          ${!submissions.length ? '<p style="color:#888;text-align:center;padding:20px;">No submissions yet.</p>' : submissions.map((s) => `
            <div class="sec-card" style="padding:14px;margin-bottom:12px;" data-sub-id="${s.id}">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                <div>
                  <strong>${esc(s.studentName)}</strong>
                  <span style="font-size:11px;color:#888;display:block;">${esc(s.studentCode || '')} • ${s.submittedAt ? new Date(s.submittedAt).toLocaleString() : '—'}</span>
                </div>
                <span class="tag ${s.status === 'graded' ? 'tag-done' : 'tag-info'}">${esc(s.status)}</span>
              </div>
              ${s.content ? `<p style="font-size:13px;margin:10px 0;padding:10px;background:#f9f9f9;border-radius:6px;">${esc(s.content)}</p>` : ''}
              ${s.attachmentUrl ? `<button class="btn btn-outline btn-sm" type="button" data-view-file="${esc(s.attachmentUrl)}"><i class="ti ti-file"></i> View submitted file${s.attachmentName ? `: ${esc(s.attachmentName)}` : ''}</button>` : ''}
              <div class="form-row" style="margin-top:12px;">
                <div class="form-group"><label>Grade</label>
                  <select class="form-control" data-grade-letter>
                    ${['A+', 'A', 'B+', 'B', 'C', 'D', 'F'].map((g) => `<option value="${g}"${s.gradeLetter === g ? ' selected' : ''}>${g}</option>`).join('')}
                  </select>
                </div>
                <div class="form-group"><label>Score %</label>
                  <input class="form-control" type="number" min="0" max="100" data-score value="${s.score ?? ''}" placeholder="85"/>
                </div>
              </div>
              <div class="form-group"><label>Feedback</label>
                <textarea class="form-control" rows="2" data-feedback placeholder="Comment for student…">${esc(s.feedback || '')}</textarea>
              </div>
              <button class="btn btn-primary btn-sm" type="button" data-save-grade>Save Grade</button>
            </div>
          `).join('')}
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" type="button" data-close>Close</button>
        </div>
      </div>`;

    modal.style.display = 'flex';
    modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeModal(modal)));
    modal.querySelectorAll('[data-view-file]').forEach((b) => b.addEventListener('click', () => {
      BLSAuth.openFile(b.getAttribute('data-view-file')).catch((e) => BLS.toast(e.message, 'error'));
    }));
    modal.querySelectorAll('[data-save-grade]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const card = btn.closest('[data-sub-id]');
        const id = card.getAttribute('data-sub-id');
        try {
          await API.school.assignments.grade(id, {
            gradeLetter: card.querySelector('[data-grade-letter]')?.value,
            score: parseFloat(card.querySelector('[data-score]')?.value) || null,
            feedback: card.querySelector('[data-feedback]')?.value?.trim() || null,
          });
          BLS.toast('Grade saved');
          if (onDone) onDone();
          openTeacherGrader(assignmentId, title, onDone);
        } catch (e) { BLS.toast(e.message, 'error'); }
      });
    });
  }

  window.BLSAssignUI = { openStudentSubmit, openTeacherGrader };
})();
