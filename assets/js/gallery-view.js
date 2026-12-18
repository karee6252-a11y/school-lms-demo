(function () {
  document.addEventListener('DOMContentLoaded', () => {
    const role = window.BLS_GALLERY_ROLE === 'parent' ? 'parent' : 'student';
    const isParent = role === 'parent';
    const prefix = isParent ? '/parent' : '/student';
    BLS.initPage({
      role,
      page: 'gallery',
      title: 'Gallery — معرض الصور',
      subtitle: 'School photos and videos — صور وفيديوهات المدرسة',
      notifLink: `${prefix}/notifications`,
      profileLink: `${prefix}/profile`,
    });

    const grid = document.getElementById('gallery-grid');
    const more = document.getElementById('gallery-more');
    const overlay = document.getElementById('gallery-overlay');
    const stage = document.getElementById('gallery-stage');
    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
    let items = [];
    let offset = 0;
    let total = 0;
    let current = 0;
    let activeStudentId = null;
    let busy = false;
    let pendingReset = false;
    let mediaRequest = 0;

    async function mediaUrl(item) {
      return API.gallery.mediaUrl(item.id, true);
    }

    async function openItem(index) {
      if (!items.length) return;
      current = (index + items.length) % items.length;
      const requestId = ++mediaRequest;
      const item = items[current];
      document.getElementById('gallery-title').textContent = item.title || 'Gallery item';
      document.getElementById('gallery-count').textContent = `${current + 1} / ${items.length}`;
      stage.innerHTML = '<span class="gallery-loading">Loading… جاري التحميل</span>';
      try {
        const src = await mediaUrl(item);
        if (requestId !== mediaRequest || overlay.getAttribute('aria-hidden') === 'true') return;
        if (item.mediaType === 'video') {
          const video = document.createElement('video');
          video.src = src;
          video.controls = true;
          video.playsInline = true;
          video.preload = 'metadata';
          stage.replaceChildren(video);
        } else {
          const img = document.createElement('img');
          img.src = src;
          img.alt = item.title || 'School gallery photo';
          stage.replaceChildren(img);
        }
      } catch (err) {
        if (requestId !== mediaRequest || overlay.getAttribute('aria-hidden') === 'true') return;
        stage.innerHTML = `<span class="gallery-error">${esc(err.message || 'Media could not be loaded')}</span>`;
      }
    }

    function close() {
      mediaRequest += 1;
      overlay.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      stage.replaceChildren();
    }

    function paint() {
      grid.innerHTML = items.length ? items.map((item, index) => `
        <button class="gallery-card" type="button" data-index="${index}"
          aria-label="Open ${esc(item.title || item.mediaType)}">
          <span class="gallery-preview" data-preview="${index}">
            ${item.mediaType === 'image'
              ? `<img class="gallery-thumb" loading="lazy" alt="" data-image="${index}"/>`
              : '<span class="gallery-video-placeholder" aria-hidden="true"><i class="ti ti-player-play"></i></span>'}
            <span class="gallery-kind"><i class="ti ${item.mediaType === 'video' ? 'ti-video' : 'ti-photo'}"></i> ${item.mediaType === 'video' ? 'Video' : 'Photo'}</span>
          </span>
          <span class="gallery-title">${esc(item.title || 'Gallery item')}</span>
        </button>`).join('')
        : '<div class="gallery-empty">لا توجد صور أو فيديوهات في المعرض حتى الآن. — No photos or videos have been added yet.</div>';

      grid.querySelectorAll('[data-index]').forEach((button) => {
        button.addEventListener('click', () => {
          overlay.setAttribute('aria-hidden', 'false');
          document.body.style.overflow = 'hidden';
          openItem(Number(button.dataset.index));
        });
      });
      grid.querySelectorAll('img[data-image]').forEach((img) => {
        const loadPreview = async () => {
          const item = items[Number(img.dataset.image)];
          try { img.src = await mediaUrl(item); }
          catch (_) { img.alt = 'Preview unavailable'; }
        };
        if ('IntersectionObserver' in window) {
          const observer = new IntersectionObserver((entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
              observer.disconnect();
              loadPreview();
            }
          }, { rootMargin: '160px' });
          observer.observe(img);
        } else loadPreview();
      });

      more.innerHTML = offset < total
        ? '<button class="btn btn-outline btn-sm" id="gallery-load-more">Show more — عرض المزيد</button>'
        : (total ? `<span>${items.length} / ${total}</span>` : '');
      document.getElementById('gallery-load-more')?.addEventListener('click', () => loadPage());
    }

    async function loadPage(reset = false) {
      if (busy) { if (reset) pendingReset = true; return; }
      busy = true;
      if (reset) {
        items = [];
        offset = 0;
        total = 0;
        grid.innerHTML = '<div class="gallery-empty">Loading… جاري التحميل</div>';
      }
      more.textContent = 'Loading…';
      try {
        const params = { limit: 50, offset };
        if (isParent && activeStudentId) params.studentId = activeStudentId;
        const page = await API.gallery.list(params);
        items = reset ? (page.items || []) : items.concat(page.items || []);
        offset = Number(page.offset || 0) + (page.items || []).length;
        total = Number(page.total || 0);
        paint();
      } catch (err) {
        grid.innerHTML = `<div class="gallery-empty">Could not load the gallery: ${esc(err.message)}</div>`;
        more.textContent = '';
      } finally {
        busy = false;
        if (pendingReset) { pendingReset = false; loadPage(true); }
      }
    }

    document.getElementById('gallery-close').addEventListener('click', close);
    document.getElementById('gallery-prev').addEventListener('click', () => openItem(current - 1));
    document.getElementById('gallery-next').addEventListener('click', () => openItem(current + 1));
    overlay.addEventListener('click', (event) => { if (event.target === overlay) close(); });
    document.addEventListener('keydown', (event) => {
      if (overlay.getAttribute('aria-hidden') === 'true') return;
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowLeft') openItem(current - 1);
      if (event.key === 'ArrowRight') openItem(current + 1);
    });

    if (isParent) {
      (async () => {
        try {
          const context = await BLSParentChild.getActiveChild();
          activeStudentId = context.child?.id || null;
          await loadPage(true);
          document.addEventListener('bls:child-changed', (event) => {
            activeStudentId = event.detail?.child?.id || event.detail?.id || null;
            loadPage(true);
          });
        } catch (err) {
          grid.innerHTML = `<div class="gallery-empty">${esc(err.message)}</div>`;
        }
      })();
    } else loadPage(true);
  });
})();
