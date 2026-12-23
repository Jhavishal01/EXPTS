(function () {
  const {
    apiFetch,
    escapeHtml,
    formatMoney,
    minorToMajorInput,
    toDateInputValue,
    showToast,
    openModal,
    closeModal,
    confirmDialog
  } = window.ETS;

  const TYPE_LABELS = {
    bank: 'Bank Account',
    cash: 'Cash Wallet',
    savings: 'Savings Account',
    digital_wallet: 'Digital Wallet',
    credit_card: 'Credit Card (Liability)'
  };

  let accounts = [];

  async function loadAccounts() {
    const includeArchived = document.getElementById('showArchivedToggle').checked;
    try {
      const res = await apiFetch(`/api/accounts?includeArchived=${includeArchived}`);
      accounts = res.data.accounts || [];
      const byCur = res.data.balancesByCurrency || {};
      const currencies = Object.keys(byCur);

      const summaryEl = document.getElementById('currencySummaryRow');
      if (currencies.length === 0) {
        summaryEl.innerHTML = '';
      } else {
        summaryEl.innerHTML = currencies.map((cur) => {
          const b = byCur[cur];
          return `
            <div class="card kpi-card">
              <div class="kpi-top"><span class="kpi-label">Net Worth (${escapeHtml(cur)})</span><span class="kpi-icon"><i data-lucide="wallet"></i></span></div>
              <div class="kpi-value ${b.netWorthMinor >= 0 ? 'text-income' : 'text-expense'}">${formatMoney(b.netWorthMinor, cur)}</div>
              <div class="kpi-meta">Assets ${formatMoney(b.assetsMinor, cur)} &bull; Liabilities ${formatMoney(b.liabilitiesMinor, cur)}</div>
            </div>
          `;
        }).join('');
      }

      const grid = document.getElementById('accountsGrid');
      if (accounts.length === 0) {
        grid.innerHTML = `
          <div class="card" style="grid-column:1 / -1;">
            <div class="empty-state">
              <i data-lucide="landmark"></i>
              <h3>No accounts yet</h3>
              <p>Create your first bank account, cash wallet, savings account, digital wallet, or credit card to start tracking your ledger.</p>
              <button type="button" class="btn btn-primary btn-sm mt-1" id="emptyAddAccountBtn"><i data-lucide="plus"></i> Create Account</button>
            </div>
          </div>
        `;
        document.getElementById('emptyAddAccountBtn')?.addEventListener('click', openNewAccountModal);
        window.ETS.refreshIcons();
        return;
      }

      grid.innerHTML = accounts.map((acc) => {
        const isLiability = acc.type === 'credit_card';
        return `
          <article class="card" style="opacity:${acc.isArchived ? '0.68' : '1'};display:flex;flex-direction:column;gap:14px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
              <div class="list-item-left">
                <div class="account-chip-icon" style="background:${escapeHtml(acc.color || '#6366f1')}"><i data-lucide="${escapeHtml(acc.icon || 'wallet')}"></i></div>
                <div>
                  <div class="fw-600">${escapeHtml(acc.name)} ${acc.isArchived ? '<span class="badge badge-neutral">Archived</span>' : ''}</div>
                  <div class="text-muted" style="font-size:12px;">${escapeHtml(TYPE_LABELS[acc.type] || acc.type)} &bull; ${escapeHtml(acc.currency)}</div>
                </div>
              </div>
              <div class="table-actions">
                <button type="button" class="row-icon-btn" data-acc-action="edit" data-id="${acc._id}" title="Edit account"><i data-lucide="pencil"></i></button>
                <button type="button" class="row-icon-btn" data-acc-action="archive" data-id="${acc._id}" title="${acc.isArchived ? 'Restore' : 'Archive'}"><i data-lucide="${acc.isArchived ? 'archive-restore' : 'archive'}"></i></button>
                <button type="button" class="row-icon-btn danger" data-acc-action="delete" data-id="${acc._id}" title="Delete account"><i data-lucide="trash-2"></i></button>
              </div>
            </div>

            <div>
              <div class="text-muted" style="font-size:11.5px;text-transform:uppercase;letter-spacing:0.04em;">${isLiability ? 'Current Liability Owed' : 'Current Balance'}</div>
              <div class="kpi-value ${isLiability && acc.currentBalanceMinor > 0 ? 'text-expense' : ''}" style="font-size:22px;">${formatMoney(acc.currentBalanceMinor, acc.currency)}</div>
              <div class="text-muted" style="font-size:12px;margin-top:4px;">Opening: ${formatMoney(acc.openingBalanceMinor, acc.currency)} &bull; ${acc.transactionCount} transaction(s)</div>
            </div>

            ${acc.description ? `<p class="text-secondary mb-0" style="font-size:12.5px;">${escapeHtml(acc.description)}</p>` : ''}

            <div style="display:flex;gap:8px;margin-top:auto;padding-top:6px;border-top:1px solid var(--border-color);">
              <a href="/transactions.html?accountId=${acc._id}" class="btn btn-secondary btn-sm" style="flex:1;">View Ledger</a>
              <button type="button" class="btn btn-ghost btn-sm" data-acc-action="recalc" data-id="${acc._id}" title="Recalculate from ledger"><i data-lucide="refresh-cw"></i></button>
            </div>
          </article>
        `;
      }).join('');

      grid.querySelectorAll('[data-acc-action]').forEach((btn) => {
        btn.addEventListener('click', () => handleAccountAction(btn.dataset.accAction, btn.dataset.id));
      });

      window.ETS.refreshIcons();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function updateOpeningLabel() {
    const isCard = document.getElementById('accType').value === 'credit_card';
    document.getElementById('accOpeningLabel').textContent = isCard ? 'Opening Balance Owed' : 'Opening Balance';
    document.getElementById('accOpeningHint').textContent = isCard
      ? 'Enter current unpaid card balance (e.g., 0 if paid off).'
      : 'Initial available balance for this account.';
  }

  function openNewAccountModal() {
    document.getElementById('accountModalTitle').textContent = 'Add Account';
    document.getElementById('accountForm').reset();
    document.getElementById('accountId').value = '';
    document.getElementById('accCurrency').disabled = false;
    document.getElementById('accCurrency').value = window.ETS.currentUser?.currency || 'INR';
    document.getElementById('accColor').value = '#6366f1';
    updateOpeningLabel();
    openModal('accountModal');
  }

  async function handleAccountAction(action, id) {
    const acc = accounts.find((a) => a._id === id);
    if (!acc) return;

    if (action === 'edit') {
      document.getElementById('accountModalTitle').textContent = 'Edit Account';
      document.getElementById('accountId').value = acc._id;
      document.getElementById('accName').value = acc.name;
      document.getElementById('accType').value = acc.type;
      document.getElementById('accCurrency').value = acc.currency;
      document.getElementById('accCurrency').disabled = true;
      document.getElementById('accOpeningBalance').value = minorToMajorInput(acc.openingBalanceMinor, acc.currency);
      document.getElementById('accColor').value = acc.color || '#6366f1';
      document.getElementById('accDescription').value = acc.description || '';
      updateOpeningLabel();
      openModal('accountModal');
      return;
    }

    if (action === 'archive') {
      try {
        await apiFetch(`/api/accounts/${id}`, {
          method: 'PATCH',
          body: { isArchived: !acc.isArchived }
        });
        showToast(acc.isArchived ? 'Account restored' : 'Account archived', 'success');
        loadAccounts();
      } catch (err) {
        showToast(err.message, 'error');
      }
      return;
    }

    if (action === 'recalc') {
      try {
        await apiFetch(`/api/accounts/${id}/recalculate`, { method: 'POST' });
        showToast('Balance recalculated from transaction ledger', 'success');
        loadAccounts();
      } catch (err) {
        showToast(err.message, 'error');
      }
      return;
    }

    if (action === 'delete') {
      const ok = await confirmDialog({
        title: 'Delete Account',
        message: `Delete "${acc.name}"? Accounts with existing transactions, bills, or goals cannot be deleted and should be archived instead.`,
        confirmText: 'Delete',
        danger: true
      });
      if (!ok) return;
      try {
        await apiFetch(`/api/accounts/${id}`, { method: 'DELETE' });
        showToast('Account deleted', 'success');
        loadAccounts();
      } catch (err) {
        showToast(err.message, 'error', 5000);
      }
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const user = await window.ETS.initAppShell({
      activeNav: 'accounts',
      title: 'Accounts',
      subtitle: 'Manage wallets, bank accounts, and credit card liabilities'
    });
    if (!user) return;

    document.getElementById('accType').addEventListener('change', updateOpeningLabel);
    document.getElementById('openAddAccountBtn').addEventListener('click', openNewAccountModal);
    document.getElementById('showArchivedToggle').addEventListener('change', loadAccounts);

    document.getElementById('accountForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('accountId').value;
      const payload = {
        name: document.getElementById('accName').value.trim(),
        type: document.getElementById('accType').value,
        openingBalance: document.getElementById('accOpeningBalance').value,
        color: document.getElementById('accColor').value,
        description: document.getElementById('accDescription').value.trim()
      };
      if (!id) payload.currency = document.getElementById('accCurrency').value;

      const btn = document.getElementById('saveAccountBtn');
      btn.disabled = true;
      try {
        if (id) {
          await apiFetch(`/api/accounts/${id}`, { method: 'PATCH', body: payload });
          showToast('Account updated', 'success');
        } else {
          await apiFetch('/api/accounts', { method: 'POST', body: payload });
          showToast('Account created', 'success');
        }
        closeModal('accountModal');
        loadAccounts();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById('openTransferBtn').addEventListener('click', () => {
      const active = accounts.filter((a) => !a.isArchived);
      if (active.length < 2) {
        showToast('Create at least two active accounts to transfer funds.', 'warning');
        return;
      }
      const opts = active.map((a) => `<option value="${a._id}">${escapeHtml(a.name)} (${a.currency} · ${formatMoney(a.currentBalanceMinor, a.currency)})</option>`).join('');
      document.getElementById('trFromAccount').innerHTML = opts;
      document.getElementById('trToAccount').innerHTML = opts;
      document.getElementById('trToAccount').selectedIndex = 1;
      document.getElementById('trDate').value = toDateInputValue();
      document.getElementById('trAmount').value = '';
      document.getElementById('trTitle').value = '';
      openModal('transferModal');
    });

    document.getElementById('transferForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/api/accounts/transfer', {
          method: 'POST',
          body: {
            fromAccountId: document.getElementById('trFromAccount').value,
            toAccountId: document.getElementById('trToAccount').value,
            amount: document.getElementById('trAmount').value,
            transactionDate: document.getElementById('trDate').value,
            title: document.getElementById('trTitle').value.trim()
          }
        });
        showToast('Transfer completed', 'success');
        closeModal('transferModal');
        loadAccounts();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    loadAccounts();
  });
})();
