/* Bristol Language School — Sidebar Controls */
const BLSSidebar = {
  _syncBody() {
    const open = !!document.getElementById('sidebar')?.classList.contains('open');
    document.body.classList.toggle('bls-sidebar-open', open);
    if (!open) {
      // Ensure temporary scroll-lock never sticks after close / navigation.
      document.body.style.removeProperty('overflow');
      document.documentElement.style.removeProperty('overflow');
    }
  },
  toggle() {
    document.getElementById('sidebar')?.classList.toggle('open');
    document.getElementById('overlay')?.classList.toggle('show');
    this._syncBody();
  },
  close() {
    document.getElementById('sidebar')?.classList.remove('open');
    document.getElementById('overlay')?.classList.remove('show');
    this._syncBody();
  }
};

window.addEventListener('resize', () => {
  if (window.innerWidth > 767) BLSSidebar.close();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.getElementById('sidebar')?.classList.contains('open')) {
    BLSSidebar.close();
  }
});

// Clear lock if navigating away while drawer was open (bfcache / SPA-ish hops).
window.addEventListener('pageshow', () => BLSSidebar.close());
document.addEventListener('click', (e) => {
  const a = e.target && e.target.closest && e.target.closest('#sidebar a[href]');
  if (a && window.innerWidth <= 767) {
    // Close after nav click so body scroll restores immediately.
    setTimeout(() => BLSSidebar.close(), 0);
  }
});
