/* Bristol — PDF/CSV report download helper (passes active date/grade filters) */
(function () {
  async function triggerDownload(blob, filename) {
    const name = filename || 'report.pdf';
    if (window.BLSAuth && BLSAuth._saveBlob) {
      await BLSAuth._saveBlob(blob, name, { openInline: true });
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  /** Collect active report filters from the Admin Reports panel (if present). */
  function activeFilters(extra = {}) {
    const out = { ...extra };
    const from = document.getElementById('rpt-from')?.value;
    const to = document.getElementById('rpt-to')?.value;
    const stage = document.getElementById('rpt-stage')?.value;
    const grade = document.getElementById('rpt-grade')?.value;
    const klass = document.getElementById('rpt-class')?.value;
    const sheet = document.getElementById('te-sheet')?.value
      || document.querySelector('[data-te-sheet].active')?.getAttribute('data-te-sheet');
    const search = document.getElementById('te-search')?.value?.trim();
    const activityType = document.getElementById('te-activity')?.value;
    if (from) out.from = from;
    if (to) out.to = to;
    if (stage) out.stage = stage;
    if (grade) out.grade = grade;
    if (klass) out.class = klass;
    if (sheet) out.sheet = sheet;
    if (search) out.search = search;
    if (activityType) out.activityType = activityType;
    return out;
  }

  async function downloadPdf(type, params = {}) {
    if (!window.BLSAuth) throw new Error('Auth not loaded');
    const merged = activeFilters(params);
    const q = new URLSearchParams({ type });
    Object.entries(merged).forEach(([k, v]) => {
      if (v != null && v !== '') q.set(k, String(v));
    });
    const res = await BLSAuth.apiFetch(`/school/reports/pdf?${q}`);
    if (!res.ok) {
      let msg = 'PDF export failed';
      try {
        const data = await res.json();
        msg = data.error || msg;
      } catch (_) { /* binary body */ }
      throw new Error(msg);
    }
    const blob = await res.blob();
    if (!blob || blob.size < 50) throw new Error('PDF export returned an empty file');
    const magic = await blob.slice(0, 4).text();
    if (!magic.startsWith('%PDF')) throw new Error('Server did not return a valid PDF');
    await triggerDownload(blob, `lms-${type}-${Date.now()}.pdf`);
  }

  async function downloadCsv(type, params = {}) {
    const merged = activeFilters(params);
    const q = new URLSearchParams({ type });
    Object.entries(merged).forEach(([k, v]) => {
      if (v != null && v !== '') q.set(k, String(v));
    });
    const res = await BLSAuth.apiFetch(`/school/reports/export?${q}`);
    if (!res.ok) {
      let msg = 'Export failed';
      try {
        const data = await res.json();
        msg = data.error || msg;
      } catch (_) { /* ignore */ }
      throw new Error(msg);
    }
    const blob = await res.blob();
    const format = merged.format || params.format || 'csv';
    const ext = format === 'excel' || format === 'xls' ? 'xls' : 'csv';
    await triggerDownload(blob, `lms-${type}-${Date.now()}.${ext}`);
  }

  window.BLSReports = { downloadPdf, downloadCsv, activeFilters };
})();
