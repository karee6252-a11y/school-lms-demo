/* Bristol — parent child switcher (persisted across pages) */
(function () {
  const KEY = 'bls_parent_child_id';
  const COLORS = ['#1B2E6B', '#6B3FA0', '#2E7D52', '#BA7517', '#E24B4A'];
  let memoryId = null;
  let mountedOnSwitch = null;
  let switching = false;
  let pendingSwitchId = null;

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function displayName(c) {
    return (window.BLS && typeof BLS.displayName === 'function') ? BLS.displayName(c) : (c?.fullName || '');
  }

  function firstName(name) {
    return String(name || '').trim().split(/\s+/)[0] || 'Child';
  }

  function initials(name) {
    const first = firstName(name);
    return first.slice(0, 2).toUpperCase();
  }

  function childIdFromUrl() {
    try {
      return new URLSearchParams(location.search).get('child');
    } catch (_) {
      return null;
    }
  }

  function syncUrl(childId) {
    if (!childId) return;
    try {
      const u = new URL(location.href);
      if (u.searchParams.get('child') === childId) return;
      u.searchParams.set('child', childId);
      history.replaceState(null, '', u.pathname + u.search + u.hash);
    } catch (_) { /* ignore */ }
  }

  function persist(childId) {
    if (!childId) return;
    memoryId = childId;
    try { localStorage.setItem(KEY, childId); } catch (_) { /* private mode */ }
    syncUrl(childId);
  }

  function currentId() {
    if (memoryId) return memoryId;
    const fromUrl = childIdFromUrl();
    if (fromUrl) return fromUrl;
    try { return localStorage.getItem(KEY); } catch (_) { return null; }
  }

  function getSelected(children) {
    if (!children?.length) return null;
    const saved = (() => { try { return localStorage.getItem(KEY); } catch (_) { return null; } })();
    const picks = [memoryId, childIdFromUrl(), saved];
    for (const id of picks) {
      if (id && children.some((c) => c.id === id)) {
        persist(id);
        return children.find((c) => c.id === id);
      }
    }
    persist(children[0].id);
    return children[0];
  }

  function setSelected(childId) {
    persist(childId);
  }

  function cardHtml(c, i, active) {
    const grade = c.metadata?.grade || c.grade || '';
    const code = c.studentCode || '';
    const sub = [code, grade].filter(Boolean).join(' · ');
    const name = displayName(c);
    return `<button type="button" class="child-card${active ? ' active' : ''}" data-child-id="${esc(c.id)}" title="${esc(name)}">
      <div class="child-av" style="background:${COLORS[i % COLORS.length]};">${esc(initials(name))}</div>
      <div class="child-info">
        <h5>${esc(firstName(name))}</h5>
        <p>${esc(sub || name)}</p>
      </div>
    </button>`;
  }

  /**
   * Soft switch: persist latest child and force-hydrate so an in-flight job
   * cannot leave the UI on the previous child. Rapid taps queue the latest id.
   */
  function fireSwitch(id, children) {
    if (!id) return;
    if (id === currentId() && id === childIdFromUrl() && !switching) return;

    persist(id);
    const child = (children || []).find((c) => c.id === id) || null;
    try {
      window.dispatchEvent(new CustomEvent('bls:child-changed', {
        detail: { childId: id, child, children: children || [] },
      }));
    } catch (_) { /* ignore */ }
    try {
      if (typeof mountedOnSwitch === 'function') mountedOnSwitch(id, child);
    } catch (_) { /* ignore */ }

    if (switching) {
      pendingSwitchId = id;
      return;
    }

    switching = true;
    pendingSwitchId = null;
    try {
      const role = document.body?.dataset?.blsRole;
      const page = document.body?.dataset?.blsPage;
      if (role && page && window.BLSPages?.hydrate) {
        const main = document.querySelector('.main-content, .page-content, main');
        if (main) {
          let banner = document.getElementById('bls-child-switch-loading');
          if (!banner) {
            banner = document.createElement('div');
            banner.id = 'bls-child-switch-loading';
            banner.style.cssText = 'padding:8px 12px;margin:8px 0;border-radius:8px;background:#E8F0FF;color:#1B2E6B;font-size:13px;';
            main.prepend(banner);
          }
          banner.textContent = 'Updating…';
        }
        Promise.resolve(BLSPages.hydrate(role, page, { force: true }))
          .catch(() => {})
          .finally(() => {
            document.getElementById('bls-child-switch-loading')?.remove();
            switching = false;
            const next = pendingSwitchId || currentId();
            pendingSwitchId = null;
            if (next && next !== id) {
              fireSwitch(next, children);
            }
          });
        return;
      }
    } catch (_) { /* fall through */ }
    switching = false;
  }

  function bind(box, children) {
    box.querySelectorAll('.child-card').forEach((card) => {
      if (card.dataset.bound === '1') return;
      card.dataset.bound = '1';
      card.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const id = card.getAttribute('data-child-id');
        if (!id) return;
        box.querySelectorAll('.child-card').forEach((el) => {
          el.classList.toggle('active', el.getAttribute('data-child-id') === id);
        });
        const child = children.find((c) => c.id === id);
        if (child && window.BLS?.toast) BLS.toast(`Viewing: ${displayName(child)}`);
        fireSwitch(id, children);
      });
    });
  }

  function mount(children, onSwitch) {
    if (typeof onSwitch === 'function') mountedOnSwitch = onSwitch;
    const box = document.querySelector('.child-switch');
    const selected = getSelected(children);
    if (!box) return selected;
    if (!children?.length) {
      box.innerHTML = '<div style="padding:12px;color:#888;font-size:13px;">No linked children.</div>';
      return null;
    }
    const lang = (window.BLSLang && BLSLang.get && BLSLang.get()) || 'en';
    const ids = `${lang}:${children.map((c) => c.id).join(',')}`;
    if (box.dataset.childIds === ids && box.querySelector('.child-card')) {
      box.querySelectorAll('.child-card').forEach((el) => {
        el.classList.toggle('active', el.getAttribute('data-child-id') === selected?.id);
      });
      bind(box, children);
      return selected;
    }
    box.dataset.childIds = ids;
    box.innerHTML = children.map((c, i) => cardHtml(c, i, c.id === selected?.id)).join('');
    bind(box, children);
    return selected || children[0];
  }

  async function fetchChildren() {
    const d = await API.dashboard.get();
    return d.children || [];
  }

  async function getActiveChild(onSwitch) {
    const children = await fetchChildren();
    const child = mount(children, onSwitch);
    return { children, child };
  }

  // Browser back/forward with ?child=
  window.addEventListener('popstate', () => {
    const id = childIdFromUrl();
    if (!id || id === memoryId) return;
    memoryId = id;
    try { localStorage.setItem(KEY, id); } catch (_) { /* ignore */ }
    const role = document.body?.dataset?.blsRole;
    const page = document.body?.dataset?.blsPage;
    if (role && page && window.BLSPages?.hydrate) {
      BLSPages.hydrate(role, page, { force: true });
    }
  });

  window.BLSParentChild = {
    getSelected, setSelected, mount, fetchChildren, getActiveChild, childIdFromUrl, currentId, fireSwitch,
  };
})();
