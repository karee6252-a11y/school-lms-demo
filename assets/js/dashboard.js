/* Bristol Language School — Dashboard Helpers */
const BLSDashboard = {
  renderBarChart(containerId, data, colorFn) {
    const el = document.getElementById(containerId);
    if (!el || !data?.length) return;
    const max = Math.max(1, ...data.map((d) => Number(d.value) || 0));
    el.innerHTML = data.map((d) => {
      const value = Number(d.value) || 0;
      const h = Math.round((value / max) * 100);
      const color = colorFn ? colorFn(d, h) : '#E8F0FF';
      return `<div class="bar-wrap"><div class="bar-val">${value}</div><div class="bar" style="height:${h}%;background:${color};"></div><div class="bar-label">${d.month}</div></div>`;
    }).join('');
  },

  renderAttendanceChart(containerId, records) {
    const el = document.getElementById(containerId);
    if (!el) return;
    const days = records.slice(0, 10);
    el.innerHTML = days.map(r => {
      const colors = { present: '#2E7D52', absent: '#E24B4A', late: '#BA7517' };
      const h = r.status === 'absent' ? 20 : r.status === 'late' ? 60 : 100;
      const day = new Date(r.date).toLocaleDateString('en', { weekday: 'short' });
      return `<div class="att-day"><div class="att-bar" style="height:${h}%;background:${colors[r.status]};"></div><span style="font-size:9px;color:#AAA;">${day}</span></div>`;
    }).join('');
  },

  initFilters(containerSelector, itemSelector, attr = 'data-status') {
    const container = document.querySelector(containerSelector);
    if (!container) return;
    container.querySelectorAll('.filter-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        container.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        const filter = chip.dataset.filter;
        document.querySelectorAll(itemSelector).forEach(item => {
          item.style.display = (filter === 'all' || item.getAttribute(attr) === filter) ? '' : 'none';
        });
      });
    });
  },

  initChildSwitch() {
    if (window.BLSParentChild) return;
    document.querySelectorAll('.child-card').forEach((card) => {
      card.addEventListener('click', () => {
        document.querySelectorAll('.child-card').forEach((c) => c.classList.remove('active'));
        card.classList.add('active');
        BLS.toast('Switched to ' + card.querySelector('h5')?.textContent);
      });
    });
  },

  initSearch(inputId, rowSelector) {
    const input = document.getElementById(inputId);
    if (!input || input.dataset.searchBound === rowSelector) return;
    input.dataset.searchBound = rowSelector;
    input.addEventListener('input', () => {
      const q = input.value.toLowerCase().trim();
      document.querySelectorAll(rowSelector).forEach((row) => {
        row.style.display = !q || row.textContent.toLowerCase().includes(q) ? '' : 'none';
      });
    });
  },

  calcAttendanceRate(records) {
    const present = records.filter(r => r.status === 'present' || r.status === 'late').length;
    return Math.round((present / records.length) * 100);
  }
};

document.addEventListener('DOMContentLoaded', () => {
  if (document.querySelector('.child-switch') && !window.BLSParentChild) {
    BLSDashboard.initChildSwitch();
  }
});

window.BLSDashboard = BLSDashboard; // demo fix
