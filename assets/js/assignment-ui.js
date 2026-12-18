/* Bristol — assignment submit (multi-image) & teacher grading UI */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const MAX_FILES = 10;
  /* Extensions + MIME (Android Chrome picks by MIME; empty MIME still allowed via extension). */
  const ACCEPT = '.pdf,application/pdf,image/png,image/jpeg,image/jpg,image/webp,.png,.jpg,.jpeg,.webp,.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const ACCEPT_WORKSHEET = '.pdf,application/pdf,image/png,image/jpeg,image/jpg,image/webp,.png,.jpg,.jpeg,.webp';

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

  function isImageFile(f) {
    return f && (/^image\//i.test(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name || ''));
  }

  function attachmentList(s) {
    if (Array.isArray(s?.attachments) && s.attachments.length) {
      return s.attachments.filter((a) => a && a.url);
    }
    if (s?.attachmentUrl) {
      return [{ url: s.attachmentUrl, name: s.attachmentName || 'attachment' }];
    }
    return [];
  }

  /**
   * Student submission flow:
   * - PDF worksheet: download → complete offline → re-upload (1–10 images/PDFs)
   * - Written: text answer (+ optional files)
   */
  function openStudentSubmit(assignment, onDone) {
    const isPdfWorksheet = Boolean(assignment.attachmentUrl);
    const modal = ensureModal('assign-submit-modal');
    /** @type {File[]} */
    let selected = [];

    const renderSelected = () => {
      const host = modal.querySelector('#assign-file-list');
      if (!host) return;
      if (!selected.length) {
        host.innerHTML = '<p style="font-size:12px;color:#888;margin:0;">No files selected</p>';
        return;
      }
      host.innerHTML = selected.map((f, i) => {
        const thumb = isImageFile(f)
          ? `<img src="${esc(URL.createObjectURL(f))}" alt="" style="width:48px;height:48px;object-fit:cover;border-radius:8px;"/>`
          : `<div style="width:48px;height:48px;border-radius:8px;background:#EEF2FF;display:flex;align-items:center;justify-content:center;"><i class="ti ti-file" style="font-size:22px;color:#1B2E6B;"></i></div>`;
        return `<div class="assign-file-row" data-idx="${i}" style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid #EEE;">
          ${thumb}
          <div style="min-width:0;flex:1;">
            <div style="font-size:12px;font-weight:600;word-break:break-word;">${esc(f.name || 'file')}</div>
            <div style="font-size:10px;color:#888;">${Math.max(1, Math.round((f.size || 0) / 1024))} KB</div>
          </div>
          <button type="button" class="btn btn-outline btn-sm" data-remove-file="${i}" title="Remove"><i class="ti ti-x"></i></button>
        </div>`;
      }).join('') + `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;gap:8px;flex-wrap:wrap;">
          <span style="font-size:11px;color:#666;">${selected.length} / ${MAX_FILES} files</span>
          <button type="button" class="btn btn-outline btn-sm" data-clear-files>Clear all</button>
        </div>`;
      host.querySelectorAll('[data-remove-file]').forEach((b) => {
        b.addEventListener('click', () => {
          const idx = Number(b.getAttribute('data-remove-file'));
          selected = selected.filter((_, i) => i !== idx);
          renderSelected();
        });
      });
      host.querySelector('[data-clear-files]')?.addEventListener('click', () => {
        selected = [];
        renderSelected();
        const input = modal.querySelector('#assign-submit-file');
        if (input) input.value = '';
      });
    };

    const addFiles = (fileList) => {
      /* Snapshot FileList immediately — Android may clear input.files after value=''. */
      const incoming = Array.from(fileList || []).filter(Boolean);
      if (!incoming.length) return;
      const maxBytes = (window.BLSAuth && BLSAuth.MAX_UPLOAD_BYTES) || (200 * 1024 * 1024);
      for (const f of incoming) {
        /* Do NOT reject size===0 here. Android Gallery/Drive often reports 0 until
           content is read; ensureReadableFile hydrates on submit. */
        if (f.size > maxBytes) {
          BLS.toast(`File too large (max 200 MB): ${f.name || 'file'}`, 'error');
          continue;
        }
        if (selected.length >= MAX_FILES) {
          BLS.toast(`Maximum ${MAX_FILES} files allowed`, 'error');
          break;
        }
        const dup = selected.some((x) => x.name === f.name && x.size === f.size && x.lastModified === f.lastModified);
        if (dup) continue;
        selected.push(f);
      }
      renderSelected();
    };

    modal.innerHTML = `
      <div class="modal" style="max-width:560px;">
        <div class="modal-header">
          <h3 data-assignment-authored data-no-translate>${esc(assignment.title)}</h3>
          <button class="modal-close" type="button" data-close><i class="ti ti-x"></i></button>
        </div>
        <div class="modal-body">
          ${assignment.description ? `<p class="assign-body" data-assignment-authored data-no-translate style="font-size:13px;color:#555;margin-bottom:14px;">${esc(assignment.description)}</p>` : ''}
          ${isPdfWorksheet ? `
            <div class="sec-card" style="padding:14px;margin-bottom:12px;background:#F8FAFF;">
              <h5 style="font-size:13px;margin-bottom:8px;"><i class="ti ti-file-type-pdf"></i> PDF Worksheet — ورقة عمل</h5>
              <ol style="font-size:12px;color:#555;padding-left:18px;margin:0 0 12px;line-height:1.7;">
                <li>Download the worksheet below</li>
                <li>Print it or open on your device and complete the answers</li>
                <li>Scan or photograph pages, then upload one or more images/PDF</li>
              </ol>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button class="btn btn-outline btn-sm" type="button" data-download><i class="ti ti-download"></i> Download ${esc(assignment.attachmentName || 'Worksheet')}</button>
                <button class="btn btn-outline btn-sm" type="button" data-print><i class="ti ti-printer"></i> Print</button>
              </div>
            </div>
            <div class="form-group">
              <label>Upload completed work — ارفع العمل المكتمل *</label>
              <!-- No capture= : on Android Chrome it forces camera and breaks Gallery/PDF/multi-select. -->
              <input type="file" class="form-control" id="assign-submit-file" accept="${ACCEPT_WORKSHEET}" multiple/>
              <p style="font-size:11px;color:#888;margin-top:6px;">PDF or photos (up to ${MAX_FILES}). Multiple images allowed. On phone: pick from Gallery or Files.</p>
            </div>
            <div id="assign-file-list" style="margin-bottom:12px;"></div>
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
              <label>Attach images / files (optional) — up to ${MAX_FILES}</label>
              <input type="file" class="form-control" id="assign-submit-file" accept="${ACCEPT}" multiple/>
            </div>
            <div id="assign-file-list" style="margin-bottom:12px;"></div>
          `}
        </div>
        <div class="modal-footer">
          <div class="bls-upload-bar"><div class="bls-upload-bar-track"><div class="bls-upload-bar-fill"></div></div><span class="bls-upload-bar-txt"></span></div>
          <button class="btn btn-outline" type="button" data-close>Cancel</button>
          <button class="btn btn-primary" type="button" data-submit><i class="ti ti-send"></i> Submit Assignment</button>
        </div>
      </div>`;

    modal.style.display = 'flex';
    modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeModal(modal)));
    renderSelected();

    modal.querySelector('#assign-submit-file')?.addEventListener('change', (e) => {
      const picked = e.target.files ? Array.from(e.target.files) : [];
      /* Reset after snapshot so the same file can be re-chosen; never reset before copy. */
      e.target.value = '';
      addFiles(picked);
    });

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
      const notes = modal.querySelector('#assign-submit-notes')?.value?.trim() || '';
      const answer = modal.querySelector('#assign-submit-answer')?.value?.trim() || '';
      const content = isPdfWorksheet ? notes : answer;
      const submitBtn = modal.querySelector('[data-submit]');

      if (isPdfWorksheet && !selected.length) {
        BLS.toast('Please upload your completed worksheet (PDF or photos)', 'error');
        return;
      }
      if (!isPdfWorksheet && !selected.length && !answer) {
        BLS.toast('Please enter your answer or attach a file', 'error');
        return;
      }

      const prevLabel = submitBtn.innerHTML;
      submitBtn.disabled = true;
      submitBtn.innerHTML = selected.length
        ? '<i class="ti ti-loader"></i> Uploading…'
        : '<i class="ti ti-loader"></i> Submitting…';
      const bar = modal.querySelector('.bls-upload-bar');
      const fill = modal.querySelector('.bls-upload-bar-fill');
      const txt = modal.querySelector('.bls-upload-bar-txt');

      try {
        let ready = selected;
        if (selected.length && window.BLSAuth && typeof BLSAuth.ensureReadableFile === 'function') {
          ready = [];
          for (const f of selected) {
            // eslint-disable-next-line no-await-in-loop
            ready.push(await BLSAuth.ensureReadableFile(f, {
              onStatus: (t) => { if (txt) { bar?.classList.add('show'); txt.textContent = t; } },
            }));
          }
        }
        if (ready.length && API.school.assignments.submitWithFile) {
          await API.school.assignments.submitWithFile(assignment.id, ready, { content }, (p) => {
            const pct = (p && p.percent) || 0;
            if (bar) bar.classList.add('show');
            if (fill) fill.style.width = `${pct}%`;
            if (txt) txt.textContent = `Uploading ${pct}%`;
            submitBtn.innerHTML = `<i class="ti ti-loader"></i> ${pct}%`;
          });
        } else {
          await API.school.assignments.submit(assignment.id, { content });
        }
        BLS.toast('Assignment submitted successfully');
        closeModal(modal);
        if (onDone) onDone();
      } catch (e) {
        const msg = (window.BLSAuth && BLSAuth.friendlyUploadError)
          ? BLSAuth.friendlyUploadError(e)
          : (e.message || 'Submit failed');
        BLS.toast(msg, 'error');
      } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = prevLabel;
        if (bar) bar.classList.remove('show');
      }
    });
  }

  function renderAttachmentGallery(files) {
    if (!files.length) return '';
    const cards = files.map((a) => {
      const name = a.name || 'file';
      const isImg = /\.(png|jpe?g|webp)$/i.test(name) || /\.(png|jpe?g|webp)$/i.test(a.url || '');
      return `<button class="btn btn-outline btn-sm" type="button" data-view-file="${esc(a.url)}" data-view-name="${esc(name)}" style="min-width:88px;min-height:72px;display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:8px;">
        <i class="ti ${isImg ? 'ti-photo' : 'ti-file'}" style="font-size:22px;"></i>
        <span style="font-size:10px;max-width:100px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(name)}</span>
      </button>`;
    }).join('');
    return `<div style="margin-top:10px;">
      <div style="font-size:11px;color:#666;margin-bottom:6px;">${files.length} attachment${files.length > 1 ? 's' : ''}</div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;">${cards}</div>
    </div>`;
  }

  /** Teacher: view submissions and grade */
  async function openTeacherGrader(assignmentId, title, onDone) {
    const { submissions } = await API.school.assignments.submissions(assignmentId);
    const modal = ensureModal('assign-grader-modal');

    modal.innerHTML = `
      <div class="modal" style="max-width:720px;">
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
              ${s.content ? `<p class="assign-body" data-assignment-authored data-no-translate style="font-size:13px;margin:10px 0;padding:10px;background:#f9f9f9;border-radius:6px;">${esc(s.content)}</p>` : ''}
              ${renderAttachmentGallery(attachmentList(s))}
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
      BLSAuth.openFile(b.getAttribute('data-view-file'), b.getAttribute('data-view-name'))
        .catch((e) => BLS.toast(e.message, 'error'));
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
