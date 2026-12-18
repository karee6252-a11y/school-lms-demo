(function () {
  document.addEventListener('DOMContentLoaded', async () => {
    BLS.initPage({ role: 'teacher', page: 'gallery', title: 'Gallery — معرض الصور والفيديوهات', subtitle: 'Upload photos and videos for your classes', notifLink: 'teacher-notifications.html', profileLink: 'teacher-profile.html' });
    const $ = (id) => document.getElementById(id);
    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const grid = $('gallery-grid');
    const more = $('gallery-more');
    const message = $('gallery-upload-message');
    const progress = $('gallery-progress-bar');
    const fileInput = $('gallery-file-input');
    const selectionStatus = $('gallery-selection-status');
    const selectionPreview = $('gallery-selection-preview');
    let selectedFiles = [];
    let selectionUrls = [];
    let offset = 0;
    let total = 0;
    let busy = false;
    let currentItems = [];
    let pendingReset = false;
    let previewObserver = null;

    function renderSelection() {
      selectionUrls.forEach((url) => URL.revokeObjectURL(url));
      selectionUrls = [];
      selectionStatus.textContent = selectedFiles.length
        ? `${selectedFiles.length} of 10 files selected — ${selectedFiles.length} ملفات من 10`
        : 'No files selected — لم يتم اختيار ملفات';
      selectionPreview.innerHTML = selectedFiles.map((file, index) => {
        const url = URL.createObjectURL(file);
        selectionUrls.push(url);
        const media = file.type.startsWith('video/')
          ? `<video src="${url}" muted playsinline preload="metadata"></video>`
          : `<img src="${url}" alt="${esc(file.name)}" loading="lazy"/>`;
        return `<div class="gallery-selection-item">${media}<button type="button" class="gallery-selection-remove" data-selection-remove="${index}" aria-label="Remove ${esc(file.name)}">×</button><div class="gallery-selection-name">${esc(file.name)}</div></div>`;
      }).join('');
      selectionPreview.querySelectorAll('[data-selection-remove]').forEach((button) => button.addEventListener('click', () => {
        selectedFiles.splice(Number(button.dataset.selectionRemove), 1);
        renderSelection();
      }));
    }

    fileInput.addEventListener('change', () => {
      const incoming = Array.from(fileInput.files || []);
      const seen = new Set(selectedFiles.map((file) => `${file.name}:${file.size}:${file.lastModified}`));
      const additions = incoming.filter((file) => {
        const key = `${file.name}:${file.size}:${file.lastModified}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      const remaining = Math.max(0, 10 - selectedFiles.length);
      selectedFiles.push(...additions.slice(0, remaining));
      if (additions.length > remaining) note('You can select up to 10 files. Extra files were not added.', true);
      else if (selectedFiles.length) note('Files are ready. You can select more or upload now.');
      fileInput.value = '';
      renderSelection();
    });

    function note(text, error = false) {
      message.textContent = text;
      message.style.color = error ? '#b3261e' : '#216e48';
    }

    async function loadClasses() {
      try {
        const { classes } = await API.school.myClasses();
        BLSGradePick.fill($('gallery-classes'), classes || []);
      } catch (err) {
        $('gallery-classes').textContent = err.message || 'Could not load classes.';
      }
    }

    async function preview(item, container) {
      try {
        const src = await API.gallery.mediaUrl(item.id, true);
        if (item.mediaType === 'video') {
          const video = document.createElement('video');
          video.src = src;
          video.muted = true;
          video.playsInline = true;
          video.preload = 'metadata';
          container.replaceChildren(video);
        } else {
          const img = document.createElement('img');
          img.src = src;
          img.alt = item.title || 'Gallery image preview';
          img.loading = 'lazy';
          container.replaceChildren(img);
        }
      } catch (_) { container.textContent = 'Preview unavailable'; }
    }

    function paint(items) {
      grid.innerHTML = items.length ? items.map((item, index) => `
        <article class="gallery-card" data-card="${index}">
          <div class="gallery-card-preview" data-preview="${index}"><span class="gallery-empty">Loading preview…</span></div>
          <div class="gallery-card-info"><div class="gallery-card-title">${esc(item.title)}</div><div class="gallery-help">${esc(item.mediaType)} · ${esc((item.grades || []).join(', '))}</div></div>
          <div class="gallery-card-actions"><button class="btn btn-outline btn-sm" type="button" data-remove="${esc(item.id)}"><i class="ti ti-trash"></i> Delete</button></div>
        </article>`).join('') : '<div class="gallery-empty">No gallery uploads yet — مفيش صور مرفوعة لسه.</div>';
      previewObserver?.disconnect();
      previewObserver = 'IntersectionObserver' in window
        ? new IntersectionObserver((entries) => {
          entries.filter((entry) => entry.isIntersecting).forEach((entry) => {
            previewObserver.unobserve(entry.target);
            preview(items[Number(entry.target.dataset.preview)], entry.target);
          });
        }, { rootMargin: '160px' })
        : null;
      grid.querySelectorAll('[data-preview]').forEach((el) => {
        if (previewObserver) previewObserver.observe(el);
        else preview(items[Number(el.dataset.preview)], el);
      });
      grid.querySelectorAll('[data-remove]').forEach((button) => button.addEventListener('click', async () => {
        const id = button.dataset.remove;
        button.disabled = true;
        try { await API.gallery.remove(id); note('Gallery item deleted.'); await loadPage(true); }
        catch (err) { note(err.message || 'Could not delete this item.', true); button.disabled = false; }
      }));
    }

    async function loadPage(reset = false) {
      if (busy) { if (reset) pendingReset = true; return; }
      busy = true;
      if (reset) { offset = 0; total = 0; currentItems = []; grid.innerHTML = '<div class="gallery-empty">Loading…</div>'; }
      more.textContent = 'Loading…';
      try {
        const page = await API.gallery.list({ limit: 50, offset });
        const rows = page.items || [];
        offset = Number(page.offset || 0) + rows.length;
        total = Number(page.total || 0);
        currentItems = currentItems.concat(rows);
        paint(currentItems);
        more.innerHTML = offset < total ? '<button class="btn btn-outline btn-sm" id="gallery-load-more">Show more</button>' : (total ? `${total} total` : '');
        $('gallery-load-more')?.addEventListener('click', () => loadPage());
      } catch (err) { grid.innerHTML = `<div class="gallery-empty">${esc(err.message)}</div>`; more.textContent = ''; }
      finally {
        busy = false;
        if (pendingReset) { pendingReset = false; loadPage(true); }
      }
    }

    $('gallery-upload-button').addEventListener('click', async () => {
      const pickedFiles = selectedFiles.slice();
      const title = $('gallery-title-input').value.trim();
      const grades = BLSGradePick.selected($('gallery-classes'));
      if (!pickedFiles.length) return note('Choose one or more photos or videos first.', true);
      if (pickedFiles.length > 10) return note('Choose up to 10 files at a time.', true);
      if (!grades.length) return note('Select at least one assigned class.', true);
      const oversized = pickedFiles.find((file) => file.size > 200 * 1024 * 1024);
      if (oversized) return note(`${oversized.name} is too large (max 200 MB per file).`, true);
      const button = $('gallery-upload-button');
      button.disabled = true;
      progress.style.width = '0%';
      let uploadedCount = 0;
      try {
        for (let index = 0; index < pickedFiles.length; index += 1) {
          const picked = pickedFiles[index];
          const itemTitle = title
            ? (pickedFiles.length > 1 ? `${title} (${index + 1}/${pickedFiles.length})` : title)
            : picked.name;
          note(`Preparing ${index + 1}/${pickedFiles.length}: ${picked.name} — جاري تجهيز الملف`);
          const file = window.BLSAuth?.ensureReadableFile
            ? await BLSAuth.ensureReadableFile(picked, { onStatus: (status) => note(`${index + 1}/${pickedFiles.length}: ${status}`) })
            : picked;
          await API.gallery.upload(file, { title: itemTitle, grades }, (state) => {
            const pct = Number(state?.percent || 0);
            const overall = ((uploadedCount + Math.max(0, Math.min(100, pct)) / 100) / pickedFiles.length) * 100;
            progress.style.width = `${overall}%`;
            note(state?.phase === 'processing' || pct >= 100
              ? `Saving ${index + 1}/${pickedFiles.length}… جاري الحفظ`
              : `Uploading ${index + 1}/${pickedFiles.length} · ${pct}% — جاري الرفع`);
          });
          uploadedCount += 1;
        }
        selectedFiles = [];
        renderSelection();
        $('gallery-title-input').value = '';
        progress.style.width = '100%';
        note(`Uploaded ${uploadedCount} ${uploadedCount === 1 ? 'item' : 'items'} to Gallery. No study material or student points were changed.`);
        await loadPage(true);
      } catch (err) {
        selectedFiles = selectedFiles.slice(uploadedCount);
        renderSelection();
        if (uploadedCount) await loadPage(true);
        const reason = (window.BLSAuth?.friendlyUploadError && BLSAuth.friendlyUploadError(err)) || err.message || 'Upload failed.';
        note(uploadedCount
          ? `Uploaded ${uploadedCount} of ${pickedFiles.length}. Select the remaining files and try again. ${reason}`
          : reason, true);
      }
      finally { button.disabled = false; }
    });

    await Promise.all([loadClasses(), loadPage(true)]);
  });
})();
