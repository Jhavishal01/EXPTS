(function () {
  const { apiFetch, escapeHtml, formatMoney, formatDate, toDateInputValue, showToast, triggerBlobDownload } = window.ETS;

  function buildParams() {
    const range = document.getElementById('reportRange').value;
    const currency = document.getElementById('reportCurrency').value;
    const qs = new URLSearchParams({ range, currency });
    if (range === 'custom') {
      qs.set('startDate', document.getElementById('reportStartDate').value);
      qs.set('endDate', document.getElementById('reportEndDate').value);
    }
    return qs;
  }

  async function loadPreview() {
    const container = document.getElementById('reportPreviewContainer');
    const range = document.getElementById('reportRange').value;
    if (range === 'custom' && (!document.getElementById('reportStartDate').value || !document.getElementById('reportEndDate').value)) {
      showToast('Please select both start and end dates', 'warning');
      return;
    }

    container.innerHTML = '<div class="card"><div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line"></div></div>';

    try {
      const res = await apiFetch(`/api/reports/summary?${buildParams().toString()}`);
      const d = res.data;
      const cur = d.currency;

      container.innerHTML = `
        <div class="grid-3">
          <div class="card kpi-card">
            <div class="kpi-label">Total Income</div>
            <div class="kpi-value text-income">${formatMoney(d.summary.incomeMinor, cur)}</div>
            <div class="kpi-meta">${d.summary.incomeCount} income transaction(s)</div>
          </div>
          <div class="card kpi-card">
            <div class="kpi-label">Total Expenses</div>
            <div class="kpi-value text-expense">${formatMoney(d.summary.expenseMinor, cur)}</div>
            <div class="kpi-meta">${d.summary.expenseCount} expense transaction(s)</div>
          </div>
          <div class="card kpi-card">
            <div class="kpi-label">Net Savings</div>
            <div class="kpi-value ${d.summary.netSavingsMinor >= 0 ? 'text-income' : 'text-expense'}">${formatMoney(d.summary.netSavingsMinor, cur)}</div>
            <div class="kpi-meta">Savings rate: ${d.summary.savingsRatePercent}%</div>
          </div>
        </div>

        <div class="grid-2">
          <div class="card">
            <div class="card-header"><h2 class="card-title">Account Balances</h2></div>
            ${d.accounts.length === 0 ? '<p class="text-muted mb-0">No active accounts.</p>' : `
              <div class="list-stack">
                ${d.accounts.map((a) => `
                  <div class="list-item">
                    <span>${escapeHtml(a.name)} <span class="text-muted" style="font-size:12px;">(${escapeHtml(a.type.replace('_', ' '))})</span></span>
                    <span class="fw-600 font-mono">${formatMoney(a.currentBalanceMinor, a.currency)}</span>
                  </div>
                `).join('')}
              </div>
            `}
          </div>

          <div class="card">
            <div class="card-header"><h2 class="card-title">Category-wise Expenses</h2></div>
            ${d.categoryBreakdown.length === 0 ? '<p class="text-muted mb-0">No expenses in this period.</p>' : `
              <div class="list-stack">
                ${d.categoryBreakdown.map((c) => `
                  <div class="list-item">
                    <span class="list-item-left"><span class="color-dot" style="background:${escapeHtml(c.color)}"></span>${escapeHtml(c.name)} (${c.percentage}%)</span>
                    <span class="fw-600 font-mono text-expense">${formatMoney(c.totalMinor, cur)}</span>
                  </div>
                `).join('')}
              </div>
            `}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Report Summary (${d.transactionsCount} transactions)</h2>
            <span class="text-muted" style="font-size:12px;">Generated for ${escapeHtml(d.user.name)} &bull; ${formatDate(d.range.start)} to ${formatDate(d.range.end)}</span>
          </div>
          ${d.transactions.length === 0 ? '<p class="text-muted mb-0">No transactions recorded in this reporting period.</p>' : `
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>Date</th><th>Title</th><th>Category / Type</th><th class="text-right">Amount</th></tr></thead>
                <tbody>
                  ${d.transactions.map((t) => `
                    <tr>
                      <td class="text-muted">${formatDate(t.transactionDate)}</td>
                      <td class="fw-600">${escapeHtml(t.title)}</td>
                      <td>${escapeHtml(t.type === 'transfer' ? 'Transfer' : (t.categoryId?.name || t.type))}</td>
                      <td class="text-right font-mono fw-600 ${t.type === 'income' ? 'text-income' : t.type === 'expense' ? 'text-expense' : ''}">${t.type === 'income' ? '+' : t.type === 'expense' ? '-' : ''}${formatMoney(t.amountMinor, t.currency)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
            ${d.transactionsCount > d.transactions.length ? `<p class="text-muted mt-2 mb-0" style="font-size:12px;">Previewing first ${d.transactions.length} of ${d.transactionsCount} records. Download PDF or CSV for the complete ledger.</p>` : ''}
          `}
        </div>
      `;
    } catch (err) {
      showToast(err.message, 'error');
      container.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const user = await window.ETS.initAppShell({
      activeNav: 'reports',
      title: 'Reports',
      subtitle: 'Generate downloadable PDFKit financial statements and CSV exports'
    });
    if (!user) return;

    document.getElementById('reportCurrency').value = user.currency || 'INR';

    document.getElementById('reportRange').addEventListener('change', (e) => {
      const isCustom = e.target.value === 'custom';
      document.getElementById('repStartWrap').classList.toggle('hidden', !isCustom);
      document.getElementById('repEndWrap').classList.toggle('hidden', !isCustom);
    });

    document.getElementById('previewReportBtn').addEventListener('click', loadPreview);

    document.getElementById('downloadPdfBtn').addEventListener('click', async () => {
      try {
        const btn = document.getElementById('downloadPdfBtn');
        btn.disabled = true;
        const res = await apiFetch(`/api/reports/pdf?${buildParams().toString()}`, { rawResponse: true });
        const blob = await res.blob();
        triggerBlobDownload(blob, `expense-report-${document.getElementById('reportRange').value}-${toDateInputValue()}.pdf`);
        showToast('PDF report downloaded', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        document.getElementById('downloadPdfBtn').disabled = false;
      }
    });

    document.getElementById('downloadCsvBtn').addEventListener('click', async () => {
      try {
        const res = await apiFetch(`/api/transactions/export?${buildParams().toString()}`, { rawResponse: true });
        const blob = await res.blob();
        triggerBlobDownload(blob, `transactions-${toDateInputValue()}.csv`);
        showToast('CSV exported', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    loadPreview();
  });
})();
