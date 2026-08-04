/* Bristol — parent child switcher (persisted across pages) */
(function () {
  const KEY = 'bls_parent_child_id';
  const COLORS = ['#1B2E6B', '#6B3FA0', '#2E7D52', '#BA7517', '#E24B4A'];

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function initials(name) {
    return (name || 'U').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  }

  function childIdFromUrl() {
    try {
      return new URLSearchParams(location.search).get('child');
    } catch (_) {
      return null;
    }
  }

  function getSelected(children) {
    if (!children?.length) return null;
    const fromUrl = childIdFromUrl();
    if (fromUrl && children.some((c) => c.id === fromUrl)) {
      localStorage.setItem(KEY, fromUrl);
      return children.find((c) => c.id === fromUrl);
    }
    const saved = localStorage.getItem(KEY);
    if (saved && children.some((c) => c.id === saved)) {
      return children.find((c) => c.id === saved);
    }
    return children[0];
  }

  function setSelected(childId) {
    if (childId) localStorage.setItem(KEY, childId);
  }

  /** Render .child-switch bar and wire clicks. Returns currently selected child. */
  function mount(children, onSwitch) {
    const box = document.querySelector('.child-switch');
    const selected = getSelected(children);
    if (!box) return selected;
    if (!children?.length) {
      box.innerHTML = '<div style="padding:12px;color:#888;font-size:13px;">No linked children.</div>';
      return null;
    }
    if (children.length === 1) {
      box.innerHTML = `<div class="child-card active" data-child-id="${children[0].id}">
        <div class="child-av" style="background:${COLORS[0]};">${initials(children[0].fullName)}</div>
        <div class="child-info"><h5>${esc(children[0].fullName)}</h5><p>${esc(children[0].metadata?.grade || children[0].grade || '')}</p></div>
      </div>`;
      setSelected(children[0].id);
      return children[0];
    }
    box.innerHTML = children.map((c, i) => {
      const active = c.id === selected?.id;
      const grade = c.metadata?.grade || c.grade || '';
      return `<div class="child-card${active ? ' active' : ''}" data-child-id="${c.id}" role="button" tabindex="0" title="Switch child">
        <div class="child-av" style="background:${COLORS[i % COLORS.length]};">${initials(c.fullName)}</div>
        <div class="child-info"><h5>${esc(c.fullName)}</h5><p>${esc(grade)}</p></div>
      </div>`;
    }).join('');
    box.querySelectorAll('.child-card').forEach((card) => {
      const activate = () => {
        const id = card.getAttribute('data-child-id');
        setSelected(id);
        box.querySelectorAll('.child-card').forEach((c) => c.classList.remove('active'));
        card.classList.add('active');
        const name = card.querySelector('h5')?.textContent || 'child';
        if (window.BLS?.toast) BLS.toast(`Viewing: ${name}`);
        if (typeof onSwitch === 'function') onSwitch(id);
        else if (window.BLSPages && document.body.dataset.blsPage) {
          BLSPages.hydrate('parent', document.body.dataset.blsPage);
        }
      };
      card.addEventListener('click', activate);
      card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); } });
    });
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

  window.BLSParentChild = { getSelected, setSelected, mount, fetchChildren, getActiveChild, childIdFromUrl };
})();
