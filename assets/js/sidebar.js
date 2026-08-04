/* Bristol Language School — Sidebar Controls */
const BLSSidebar = {
  toggle() {
    document.getElementById('sidebar')?.classList.toggle('open');
    document.getElementById('overlay')?.classList.toggle('show');
  },
  close() {
    document.getElementById('sidebar')?.classList.remove('open');
    document.getElementById('overlay')?.classList.remove('show');
  }
};

window.addEventListener('resize', () => {
  if (window.innerWidth > 767) BLSSidebar.close();
});
