(function () {
  const {
    apiFetch,
    escapeHtml,
    formatMoney,
    minorToMajorInput,
    formatDate,
    toDateInputValue,
    showToast,
    openModal,
    closeModal,
    confirmDialog,
    triggerBlobDownload
  } = window.ETS;

  let accounts = [];
  let categories = [];
  let currentTransactions = [];
  let page = 1;
  const limit = 20;
  let lastCsvFile = null;
  let lastCsvMapping = null;

  function populateSelectors() {
    const filterAcc = document.getElementById('filterAccount');
    const txnAcc = document.getElementById('txnAccount');
    const txnDest = document.getElementById('txnDestAccount');
    const csvDefAcc = document.getElementById('csvDefaultAccount');
    const activeAccounts = accounts.filter((a) => !a.isArchived);

    filterAcc.innerHTML = '<option value="">All accounts</option>' +
      accounts.map((a) => `<option value="${a._id}">${escapeHtml(a.name)}${a.isArchived ? ' (Archived)' : ''}</option>`).join('');

    const accOpts = activeAccounts.map((a) => `<option value="${a._id}">${escapeHtml(a.name)} (${a.currency})</option>`).join('');
    txnAcc.innerHTML = accOpts || '<option value="">No active accounts — create one first</option>';
    txnDest.innerHTML = accOpts;
    csvDefAcc.innerHTML = '<option value="">None</option>' + accOpts;

    const filterCat = document.getElementById('filterCategory');
    filterCat.innerHTML = '<option value="">All categories</option>' +
      categories.map((c) => `<option value="${c._id}">${escapeHtml(c.name)} (${c.type})</option>`).join('');

    updateTxnCategoryOptions();
  }

  function updateTxnCategoryOptions(selectedId = '') {
    const type = document.getElementById('txnType').value;
    const catGroup = document.getElementById('txnCategoryGroup');
    const destGroup = document.getElementById('txnDestAccountGroup');
    const accLabel = document.getElementById('txnAccountLabel');
    const catSel = document.getElementById('txnCategory');

    if (type === 'transfer') {
      catGroup.classList.add('hidden');
      destGroup.classList.remove('hidden');
      accLabel.textContent = 'Source Account';
    } else {
      catGroup.classList.remove('hidden');
      destGroup.classList.add('hidden');
      accLabel.textContent = 'Account';
      const filtered = categories.filter((c) => c.type === type);
      catSel.innerHTML = filtered.map((c) =>
        `<option value="${c._id}" ${String(c._id) === String(selectedId) ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
      ).join('');
    }
  }

  function getFilterParams() {
    const params = new URLSearchParams();
    const search = document.getElementById('filterSearch').value.trim();
    const type = document.getElementById('filterType').value;
    const categoryId = document.getElementById('filterCategory').value;
    const accountId = document.getElementById('filterAccount').value;
    const startDate = document.getElementById('filterStartDate').value;
    const endDate = document.getElementById('filterEndDate').value;
    const [sortBy, sortOrder] = document.getElementById('filterSort').value.split(':');

    if (search) params.set('search', search);
    if (type) params.set('type', type);
    if (categoryId) params.set('categoryId', categoryId);
    if (accountId) params.set('accountId', accountId);
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    params.set('sortBy', sortBy);
    params.set('sortOrder', sortOrder);
    return params;
  }

  async function loadTransactions() {
    const container = document.getElementById('txnTableContainer');
    container.innerHTML = '<div style="padding:20px;"><div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line"></div></div>';

    try {
      const params = getFilterParams();
      params.set('page', String(page));
      params.set('limit', String(limit));

      const res = await apiFetch(`/api/transactions?${params.toString()}`);
      currentTransactions = res.data.transactions || [];
      const meta = res.meta || { page: 1, total: 0, totalPages: 1 };

      if (currentTransactions.length === 0) {
        container.innerHTML = `
          <div class="empty-state">
            <i data-lucide="arrow-left-right"></i>
            <h3>No transactions found</h3>
            <p>Add your first transaction or adjust your search and filter criteria.</p>
          </div>
        `;
        document.getElementById('txnPagination').innerHTML = '';
        window.ETS.refreshIcons();
        return;
      }

      container.innerHTML = `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Title</th>
                <th>Type</th>
                <th>Category</th>
                <th>Account</th>
                <th class="text-right">Amount</th>
                <th class="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${currentTransactions.map((t) => {
                const catName = t.type === 'transfer' ? 'Transfer' : (t.categoryId?.name || 'Uncategorized');
                const cls = t.type === 'income' ? 'text-income' : t.type === 'expense' ? 'text-expense' : 'text-primary-accent';
                const prefix = t.type === 'income' ? '+' : t.type === 'expense' ? '-' : '';
                const accText = t.destinationAccountId
                  ? `${t.accountId?.name || ''} &rarr; ${t.destinationAccountId.name}`
                  : (t.accountId?.name || '');
                return `
                  <tr>
                    <td class="text-muted" style="white-space:nowrap;">${formatDate(t.transactionDate)}</td>
                    <td>
                      <div class="fw-600">${escapeHtml(t.title)}</div>
                      ${t.tags?.length ? `<div class="text-muted" style="font-size:11px;">${t.tags.map((tag) => '#' + escapeHtml(tag)).join(' ')}</div>` : ''}
                    </td>
                    <td><span class="badge badge-${t.type}">${escapeHtml(t.type)}</span></td>
                    <td>${escapeHtml(catName)}</td>
                    <td class="text-secondary">${accText}</td>
                    <td class="text-right fw-600 font-mono ${cls}">${prefix}${formatMoney(t.amountMinor, t.currency)}</td>
                    <td>
                      <div class="table-actions">
                        <button type="button" class="row-icon-btn" data-action="view" data-id="${t._id}" title="View details" aria-label="View details"><i data-lucide="eye"></i></button>
                        <button type="button" class="row-icon-btn" data-action="edit" data-id="${t._id}" title="Edit" aria-label="Edit transaction"><i data-lucide="pencil"></i></button>
                        <button type="button" class="row-icon-btn danger" data-action="delete" data-id="${t._id}" title="Delete" aria-label="Delete transaction"><i data-lucide="trash-2"></i></button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;

      document.getElementById('txnPagination').innerHTML = `
        <span class="pagination-info">Showing page ${meta.page} of ${meta.totalPages} (${meta.total} total)</span>
        <div class="pagination-btns">
          <button type="button" class="btn btn-secondary btn-sm" id="prevPageBtn" ${meta.page <= 1 ? 'disabled' : ''}>Previous</button>
          <button type="button" class="btn btn-secondary btn-sm" id="nextPageBtn" ${meta.page >= meta.totalPages ? 'disabled' : ''}>Next</button>
        </div>
      `;

      document.getElementById('prevPageBtn')?.addEventListener('click', () => { if (page > 1) { page--; loadTransactions(); } });
      document.getElementById('nextPageBtn')?.addEventListener('click', () => { if (page < meta.totalPages) { page++; loadTransactions(); } });

      container.querySelectorAll('[data-action]').forEach((btn) => {
        btn.addEventListener('click', () => handleRowAction(btn.dataset.action, btn.dataset.id));
      });

      window.ETS.refreshIcons();
    } catch (err) {
      showToast(err.message || 'Failed to load transactions', 'error');
    }
  }

  function handleRowAction(action, id) {
    const tx = currentTransactions.find((t) => t._id === id);
    if (!tx) return;

    if (action === 'view') {
      document.getElementById('txnDetailBody').innerHTML = `
        <div class="list-stack">
          <div class="list-item"><span class="text-muted">Title</span><span class="fw-600">${escapeHtml(tx.title)}</span></div>
          <div class="list-item"><span class="text-muted">Type</span><span class="badge badge-${tx.type}">${escapeHtml(tx.type)}</span></div>
          <div class="list-item"><span class="text-muted">Amount</span><span class="fw-700 font-mono">${formatMoney(tx.amountMinor, tx.currency)}</span></div>
          <div class="list-item"><span class="text-muted">Date</span><span>${formatDate(tx.transactionDate)}</span></div>
          <div class="list-item"><span class="text-muted">Account</span><span>${escapeHtml(tx.accountId?.name || '')}${tx.destinationAccountId ? ' &rarr; ' + escapeHtml(tx.destinationAccountId.name) : ''}</span></div>
          <div class="list-item"><span class="text-muted">Category</span><span>${escapeHtml(tx.categoryId?.name || (tx.type === 'transfer' ? 'Transfer' : 'Uncategorized'))}</span></div>
          <div class="list-item"><span class="text-muted">Payment Method</span><span>${escapeHtml(String(tx.paymentMethod || 'other').replace('_', ' '))}</span></div>
          ${tx.tags?.length ? `<div class="list-item"><span class="text-muted">Tags</span><span>${escapeHtml(tx.tags.join(', '))}</span></div>` : ''}
          ${tx.description ? `<div class="list-item" style="flex-direction:column;align-items:flex-start;"><span class="text-muted">Description</span><span>${escapeHtml(tx.description)}</span></div>` : ''}
        </div>
      `;
      openModal('txnDetailModal');
      return;
    }

    if (action === 'edit') {
      document.getElementById('txnModalTitle').textContent = 'Edit Transaction';
      document.getElementById('txnId').value = tx._id;
      document.getElementById('txnType').value = tx.type;
      document.getElementById('txnDate').value = toDateInputValue(tx.transactionDate);
      document.getElementById('txnTitle').value = tx.title;
      document.getElementById('txnAmount').value = minorToMajorInput(tx.amountMinor, tx.currency);
      document.getElementById('txnPaymentMethod').value = tx.paymentMethod || 'other';
      document.getElementById('txnAccount').value = tx.accountId?._id || '';
      updateTxnCategoryOptions(tx.categoryId?._id || '');
      if (tx.destinationAccountId) {
        document.getElementById('txnDestAccount').value = tx.destinationAccountId._id;
      }
      document.getElementById('txnTags').value = (tx.tags || []).join(', ');
      document.getElementById('txnDescription').value = tx.description || '';
      openModal('txnModal');
      return;
    }

    if (action === 'delete') {
      confirmDialog({
        title: 'Delete Transaction',
        message: `Are you sure you want to delete "${tx.title}"? Account balances will be updated accordingly.`,
        confirmText: 'Delete',
        danger: true
      }).then(async (ok) => {
        if (!ok) return;
        try {
          await apiFetch(`/api/transactions/${id}`, { method: 'DELETE' });
          showToast('Transaction deleted', 'success');
          loadTransactions();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }
  }

  function renderCategoriesList() {
    const el = document.getElementById('categoriesList');
    el.innerHTML = categories.map((c) => `
      <div class="list-item">
        <div class="list-item-left">
          <span class="color-dot" style="background:${escapeHtml(c.color)}"></span>
          <div>
            <div class="fw-600">${escapeHtml(c.name)}</div>
            <div class="text-muted" style="font-size:11.5px;">${escapeHtml(c.type)} &bull; ${escapeHtml(c.bucket || 'wants')}${c.isDefault ? ' &bull; Default' : ' &bull; Custom'}</div>
          </div>
        </div>
        ${c.isDefault ? '' : `<button type="button" class="row-icon-btn danger" data-del-cat="${c._id}" title="Delete category"><i data-lucide="trash-2"></i></button>`}
      </div>
    `).join('');

    el.querySelectorAll('[data-del-cat]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await apiFetch(`/api/categories/${btn.dataset.delCat}`, { method: 'DELETE' });
          categories = (await apiFetch('/api/categories')).data.categories;
          populateSelectors();
          renderCategoriesList();
          showToast('Category deleted', 'success');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
    window.ETS.refreshIcons();
  }

  async function runCsvPreview(useCustomMapping = false) {
    const fileInput = document.getElementById('csvFileInput');
    const file = fileInput.files[0];
    if (!file) {
      showToast('Please select a CSV file first', 'warning');
      return;
    }
    lastCsvFile = file;

    const fd = new FormData();
    fd.append('file', file);
    const defAcc = document.getElementById('csvDefaultAccount').value;
    if (defAcc) fd.append('defaultAccountId', defAcc);

    if (useCustomMapping) {
      const mapping = {};
      document.querySelectorAll('[data-map-field]').forEach((sel) => {
        mapping[sel.dataset.mapField] = sel.value;
      });
      lastCsvMapping = mapping;
      fd.append('mapping', JSON.stringify(mapping));
    }

    try {
      const res = await apiFetch('/api/import/preview', { method: 'POST', body: fd });
      const { headers, expectedFields, mapping, preview } = res.data;
      lastCsvMapping = mapping;

      // Render column mapping dropdowns
      document.getElementById('csvMappingSection').classList.remove('hidden');
      document.getElementById('csvMappingGrid').innerHTML = expectedFields.map((field) => `
        <div>
          <label class="form-label" style="font-size:11px;">${escapeHtml(field)}</label>
          <select class="select-control select-compact" style="width:100%;" data-map-field="${escapeHtml(field)}">
            <option value="">-- Skip --</option>
            ${headers.map((h) => `<option value="${escapeHtml(h)}" ${mapping[field] === h ? 'selected' : ''}>${escapeHtml(h)}</option>`).join('')}
          </select>
        </div>
      `).join('');

      const summary = document.getElementById('csvPreviewSummary');
      summary.classList.remove('hidden');
      summary.innerHTML = `
        <div class="alert ${preview.invalidCount > 0 ? 'alert-warning' : 'alert-success'} mb-0">
          <span><strong>${preview.totalRows}</strong> row(s) parsed: <strong>${preview.validCount}</strong> valid, <strong>${preview.invalidCount}</strong> invalid/skipped, <strong>${preview.duplicateCount}</strong> duplicate(s).</span>
        </div>
      `;

      document.getElementById('csvPreviewTable').innerHTML = `
        <table class="data-table">
          <thead><tr><th>Row</th><th>Status</th><th>Title</th><th>Type</th><th>Amount</th><th>Account</th><th>Issues</th></tr></thead>
          <tbody>
            ${preview.rows.slice(0, 100).map((r) => `
              <tr>
                <td>${r.rowNumber}</td>
                <td><span class="badge ${r.valid ? 'badge-income' : r.isDuplicate ? 'badge-warning' : 'badge-expense'}">${r.valid ? 'Valid' : r.isDuplicate ? 'Duplicate' : 'Error'}</span></td>
                <td>${escapeHtml(r.data.title)}</td>
                <td>${escapeHtml(r.data.type)}</td>
                <td class="font-mono">${escapeHtml(r.data.amountMajor)}</td>
                <td>${escapeHtml(r.data.accountName)}</td>
                <td class="text-expense" style="font-size:11.5px;">${escapeHtml(r.errors.join('; '))}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;

      document.getElementById('confirmCsvImportBtn').classList.toggle('hidden', preview.validCount === 0);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function initData() {
    const [accRes, catRes] = await Promise.all([
      apiFetch('/api/accounts?includeArchived=true'),
      apiFetch('/api/categories')
    ]);
    accounts = accRes.data.accounts || [];
    categories = catRes.data.categories || [];
    populateSelectors();
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const user = await window.ETS.initAppShell({
      activeNav: 'transactions',
      title: 'Transactions',
      subtitle: 'Complete income, expense, and transfer ledger'
    });
    if (!user) return;

    await initData();

    const params = new URLSearchParams(window.location.search);
    if (params.get('search')) {
      document.getElementById('filterSearch').value = params.get('search');
    }
    if (params.get('accountId')) {
      document.getElementById('filterAccount').value = params.get('accountId');
    }

    window.ETS.onGlobalSearch = (q) => {
      document.getElementById('filterSearch').value = q;
      page = 1;
      loadTransactions();
    };

    document.getElementById('txnType').addEventListener('change', () => updateTxnCategoryOptions());

    document.getElementById('openAddTxnBtn').addEventListener('click', () => {
      if (accounts.filter((a) => !a.isArchived).length === 0) {
        showToast('Create an account on the Accounts page before adding transactions.', 'warning');
        return;
      }
      document.getElementById('txnModalTitle').textContent = 'Add Transaction';
      document.getElementById('txnForm').reset();
      document.getElementById('txnId').value = '';
      document.getElementById('txnType').value = 'expense';
      document.getElementById('txnDate').value = toDateInputValue();
      updateTxnCategoryOptions();
      openModal('txnModal');
    });

    if (params.get('new') === '1') {
      document.getElementById('openAddTxnBtn').click();
    }

    document.getElementById('txnForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('txnId').value;
      const type = document.getElementById('txnType').value;
      const payload = {
        type,
        transactionDate: document.getElementById('txnDate').value,
        title: document.getElementById('txnTitle').value.trim(),
        amount: document.getElementById('txnAmount').value,
        paymentMethod: document.getElementById('txnPaymentMethod').value,
        accountId: document.getElementById('txnAccount').value,
        tags: document.getElementById('txnTags').value,
        description: document.getElementById('txnDescription').value.trim()
      };
      if (type === 'transfer') {
        payload.destinationAccountId = document.getElementById('txnDestAccount').value;
      } else {
        payload.categoryId = document.getElementById('txnCategory').value;
      }

      const btn = document.getElementById('saveTxnBtn');
      btn.disabled = true;
      try {
        if (id) {
          await apiFetch(`/api/transactions/${id}`, { method: 'PATCH', body: payload });
          showToast('Transaction updated', 'success');
        } else {
          await apiFetch('/api/transactions', { method: 'POST', body: payload });
          showToast('Transaction added', 'success');
        }
        closeModal('txnModal');
        loadTransactions();
        window.ETS.updateUnreadBadge?.();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById('applyFiltersBtn').addEventListener('click', () => { page = 1; loadTransactions(); });
    document.getElementById('resetFiltersBtn').addEventListener('click', () => {
      document.getElementById('filterSearch').value = '';
      document.getElementById('filterType').value = '';
      document.getElementById('filterCategory').value = '';
      document.getElementById('filterAccount').value = '';
      document.getElementById('filterStartDate').value = '';
      document.getElementById('filterEndDate').value = '';
      document.getElementById('filterSort').value = 'date:desc';
      page = 1;
      loadTransactions();
    });

    document.getElementById('exportCsvBtn').addEventListener('click', async () => {
      try {
        const res = await apiFetch(`/api/transactions/export?${getFilterParams().toString()}`, { rawResponse: true });
        const blob = await res.blob();
        triggerBlobDownload(blob, `transactions-${toDateInputValue()}.csv`);
        showToast('CSV export downloaded', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('openCategoriesBtn').addEventListener('click', () => {
      renderCategoriesList();
      openModal('categoriesModal');
    });

    document.getElementById('categoryForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/api/categories', {
          method: 'POST',
          body: {
            name: document.getElementById('catName').value.trim(),
            type: document.getElementById('catType').value,
            bucket: document.getElementById('catBucket').value,
            color: document.getElementById('catColor').value
          }
        });
        document.getElementById('catName').value = '';
        categories = (await apiFetch('/api/categories')).data.categories;
        populateSelectors();
        renderCategoriesList();
        showToast('Custom category created', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('openCsvImportBtn').addEventListener('click', () => {
      document.getElementById('csvPreviewSummary').classList.add('hidden');
      document.getElementById('csvPreviewTable').innerHTML = '';
      document.getElementById('csvMappingSection').classList.add('hidden');
      document.getElementById('confirmCsvImportBtn').classList.add('hidden');
      openModal('csvImportModal');
    });

    document.getElementById('previewCsvBtn').addEventListener('click', () => runCsvPreview(false));
    document.getElementById('revalidateCsvBtn').addEventListener('click', () => runCsvPreview(true));
    document.getElementById('confirmCsvImportBtn').addEventListener('click', async () => {
      if (!lastCsvFile) return;
      const fd = new FormData();
      fd.append('file', lastCsvFile);
      const defAcc = document.getElementById('csvDefaultAccount').value;
      if (defAcc) fd.append('defaultAccountId', defAcc);
      if (lastCsvMapping) fd.append('mapping', JSON.stringify(lastCsvMapping));

      const btn = document.getElementById('confirmCsvImportBtn');
      btn.disabled = true;
      try {
        const res = await apiFetch('/api/import/confirm', { method: 'POST', body: fd });
        showToast(res.message, 'success', 5000);
        closeModal('csvImportModal');
        loadTransactions();
        window.ETS.updateUnreadBadge?.();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });

    loadTransactions();
  });
})();
