/* Bristol — PDF report download helper */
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

  async function downloadPdf(type, params = {}) {
    if (!window.BLSAuth) throw new Error('Auth not loaded');
    const q = new URLSearchParams({ type });
    Object.entries(params).forEach(([k, v]) => {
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
    const q = new URLSearchParams({ type });
    Object.entries(params).forEach(([k, v]) => {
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
    const format = params.format || 'csv';
    const ext = format === 'excel' || format === 'xls' ? 'xls' : 'csv';
    await triggerDownload(blob, `lms-${type}-${Date.now()}.${ext}`);
  }

  window.BLSReports = { downloadPdf, downloadCsv };
})();
