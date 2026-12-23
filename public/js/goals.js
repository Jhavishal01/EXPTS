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
    confirmDialog
  } = window.ETS;

  let accounts = [];
  let goals = [];

  async function loadGoals() {
    try {
      const res = await apiFetch('/api/goals');
      goals = res.data.goals || [];
      const grid = document.getElementById('goalsGrid');

      if (goals.length === 0) {
        grid.innerHTML = `
          <div class="card" style="grid-column:1 / -1;">
            <div class="empty-state">
              <i data-lucide="target"></i>
              <h3>No savings goals yet</h3>
              <p>Create targets like an emergency fund, laptop purchase, education, or vacation to track steady progress.</p>
            </div>
          </div>
        `;
        window.ETS.refreshIcons();
        return;
      }

      grid.innerHTML = goals.map((g) => {
        const isDone = g.status === 'completed';
        return `
          <article class="card" style="display:flex;flex-direction:column;gap:14px;">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
              <div>
                <div style="display:flex;align-items:center;gap:8px;">
                  <span class="color-dot" style="background:${escapeHtml(g.color || '#10b981')}"></span>
                  <h3 class="card-title">${escapeHtml(g.name)}</h3>
                  <span class="badge ${isDone ? 'badge-income' : 'badge-info'}">${isDone ? 'Completed' : 'Active'}</span>
                </div>
                <div class="text-muted" style="font-size:12px;margin-top:4px;">Linked to: ${escapeHtml(g.linkedAccountId?.name || 'Account')} &bull; Target ${formatDate(g.targetDate)}</div>
              </div>
              <div class="table-actions">
                <button type="button" class="row-icon-btn" data-g-action="edit" data-id="${g._id}" title="Edit"><i data-lucide="pencil"></i></button>
                <button type="button" class="row-icon-btn danger" data-g-action="delete" data-id="${g._id}" title="Delete"><i data-lucide="trash-2"></i></button>
              </div>
            </div>

            ${g.description ? `<p class="text-secondary mb-0" style="font-size:12.5px;">${escapeHtml(g.description)}</p>` : ''}

            <div>
              <div style="display:flex;justify-content:space-between;margin-bottom:6px;font-size:13.5px;">
                <span class="fw-700 font-mono text-income">${formatMoney(g.currentAmountMinor, g.currency)}</span>
                <span class="text-muted font-mono">of ${formatMoney(g.targetAmountMinor, g.currency)}</span>
              </div>
              <div class="progress-track"><div class="progress-fill income" style="width:${g.completionPercent}%"></div></div>
              <div style="display:flex;justify-content:space-between;margin-top:6px;font-size:12px;color:var(--text-muted);">
                <span>${g.completionPercent}% complete</span>
                <span>${isDone ? 'Goal reached' : formatMoney(g.remainingMinor, g.currency) + ' left'}</span>
              </div>
            </div>

            ${isDone ? '' : `
              <div class="list-item" style="padding:9px 12px;">
                <span class="text-muted" style="font-size:12px;">Required monthly savings (${g.monthsRemaining} mo)</span>
                <span class="fw-600 font-mono">${formatMoney(g.requiredMonthlySavingsMinor, g.currency)}/mo</span>
              </div>
            `}

            <div style="display:flex;gap:8px;margin-top:auto;padding-top:6px;border-top:1px solid var(--border-color);flex-wrap:wrap;">
              <button type="button" class="btn btn-primary btn-sm" data-g-action="contribute" data-id="${g._id}"><i data-lucide="plus"></i> Contribute</button>
              <button type="button" class="btn btn-secondary btn-sm" data-g-action="history" data-id="${g._id}">History</button>
              ${isDone ? '' : `<button type="button" class="btn btn-ghost btn-sm" data-g-action="complete" data-id="${g._id}">Mark Complete</button>`}
            </div>
          </article>
        `;
      }).join('');

      grid.querySelectorAll('[data-g-action]').forEach((btn) => {
        btn.addEventListener('click', () => handleAction(btn.dataset.gAction, btn.dataset.id));
      });
      window.ETS.refreshIcons();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function handleAction(action, id) {
    const g = goals.find((item) => item._id === id);
    if (!g) return;

    if (action === 'edit') {
      document.getElementById('goalModalTitle').textContent = 'Edit Savings Goal';
      document.getElementById('goalId').value = g._id;
      document.getElementById('goalName').value = g.name;
      document.getElementById('goalTargetAmount').value = minorToMajorInput(g.targetAmountMinor, g.currency);
      document.getElementById('goalTargetDate').value = toDateInputValue(g.targetDate);
      document.getElementById('goalAccount').value = g.linkedAccountId?._id || g.linkedAccountId;
      document.getElementById('goalColor').value = g.color || '#10b981';
      document.getElementById('goalDescription').value = g.description || '';
      openModal('goalModal');
      return;
    }

    if (action === 'contribute') {
      const eligible = accounts.filter((a) => !a.isArchived && a.type !== 'credit_card' && a.currency === g.currency);
      document.getElementById('contribGoalId').value = g._id;
      document.getElementById('contribModalTitle').textContent = `Contribute to ${g.name}`;
      document.getElementById('contribHint').textContent =
        `Choosing a different account from "${g.linkedAccountId?.name || 'linked account'}" records a real internal transfer. Choosing the same account earmarks funds without creating duplicate money.`;
      document.getElementById('contribSourceAccount').innerHTML = eligible.map((a) =>
        `<option value="${a._id}">${escapeHtml(a.name)} (${formatMoney(a.currentBalanceMinor, a.currency)})</option>`
      ).join('');
      document.getElementById('contribDate').value = toDateInputValue();
      document.getElementById('contribAmount').value = '';
      document.getElementById('contribNote').value = '';
      openModal('contribModal');
      return;
    }

    if (action === 'history') {
      try {
        const res = await apiFetch(`/api/goals/${id}`);
        const contribs = res.data.contributions || [];
        document.getElementById('goalHistoryTitle').textContent = `History — ${g.name}`;
        document.getElementById('goalHistoryBody').innerHTML = contribs.length === 0
          ? '<div class="empty-state"><p>No contributions recorded yet.</p></div>'
          : `<div class="list-stack">${contribs.map((c) => `
              <div class="list-item">
                <div>
                  <div class="fw-600 font-mono text-income">+${formatMoney(c.amountMinor, c.currency)}</div>
                  <div class="text-muted" style="font-size:12px;">${formatDate(c.contributedAt)} &bull; ${c.mode === 'transfer' ? 'Transfer from ' + escapeHtml(c.sourceAccountId?.name || '') : 'Earmarked in ' + escapeHtml(c.sourceAccountId?.name || '')}</div>
                  ${c.note ? `<div class="text-secondary" style="font-size:12px;">${escapeHtml(c.note)}</div>` : ''}
                </div>
                <button type="button" class="row-icon-btn danger" data-rev-contrib="${c._id}" title="Reverse contribution"><i data-lucide="undo-2"></i></button>
              </div>
            `).join('')}</div>`;
        document.querySelectorAll('[data-rev-contrib]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const ok = await confirmDialog({
              title: 'Reverse Contribution',
              message: 'Reverse this contribution and restore any linked account transfer?',
              confirmText: 'Reverse',
              danger: true
            });
            if (!ok) return;
            try {
              await apiFetch(`/api/goals/${id}/contributions/${btn.dataset.revContrib}`, { method: 'DELETE' });
              showToast('Contribution reversed', 'success');
              closeModal('goalHistoryModal');
              loadGoals();
            } catch (err) {
              showToast(err.message, 'error');
            }
          });
        });
        openModal('goalHistoryModal');
        window.ETS.refreshIcons();
      } catch (err) {
        showToast(err.message, 'error');
      }
      return;
    }

    if (action === 'complete') {
      try {
        await apiFetch(`/api/goals/${id}`, { method: 'PATCH', body: { status: 'completed' } });
        showToast('Goal marked as completed', 'success');
        loadGoals();
      } catch (err) {
        showToast(err.message, 'error');
      }
      return;
    }

    if (action === 'delete') {
      const ok = await confirmDialog({
        title: 'Delete Savings Goal',
        message: `Delete "${g.name}"? Past transfer transactions remain intact in your account ledger.`,
        confirmText: 'Delete',
        danger: true
      });
      if (!ok) return;
      try {
        await apiFetch(`/api/goals/${id}`, { method: 'DELETE' });
        showToast('Savings goal deleted', 'success');
        loadGoals();
      } catch (err) {
        showToast(err.message, 'error');
      }
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const user = await window.ETS.initAppShell({
      activeNav: 'goals',
      title: 'Savings Goals',
      subtitle: 'Set targets and monitor consistent progress'
    });
    if (!user) return;

    const accRes = await apiFetch('/api/accounts');
    accounts = (accRes.data.accounts || []).filter((a) => !a.isArchived && a.type !== 'credit_card');
    document.getElementById('goalAccount').innerHTML = accounts.length
      ? accounts.map((a) => `<option value="${a._id}">${escapeHtml(a.name)} (${a.currency})</option>`).join('')
      : '<option value="">No eligible asset accounts</option>';

    document.getElementById('openAddGoalBtn').addEventListener('click', () => {
      if (accounts.length === 0) {
        showToast('Create a bank, cash, savings, or digital wallet account first.', 'warning');
        return;
      }
      document.getElementById('goalModalTitle').textContent = 'Create Savings Goal';
      document.getElementById('goalForm').reset();
      document.getElementById('goalId').value = '';
      document.getElementById('goalColor').value = '#10b981';
      openModal('goalModal');
    });

    document.getElementById('goalForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('goalId').value;
      const payload = {
        name: document.getElementById('goalName').value.trim(),
        targetAmount: document.getElementById('goalTargetAmount').value,
        targetDate: document.getElementById('goalTargetDate').value,
        linkedAccountId: document.getElementById('goalAccount').value,
        color: document.getElementById('goalColor').value,
        description: document.getElementById('goalDescription').value.trim()
      };
      try {
        if (id) {
          await apiFetch(`/api/goals/${id}`, { method: 'PATCH', body: payload });
          showToast('Savings goal updated', 'success');
        } else {
          await apiFetch('/api/goals', { method: 'POST', body: payload });
          showToast('Savings goal created', 'success');
        }
        closeModal('goalModal');
        loadGoals();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('contribForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const goalId = document.getElementById('contribGoalId').value;
      try {
        const res = await apiFetch(`/api/goals/${goalId}/contributions`, {
          method: 'POST',
          body: {
            amount: document.getElementById('contribAmount').value,
            sourceAccountId: document.getElementById('contribSourceAccount').value,
            contributedAt: document.getElementById('contribDate').value,
            note: document.getElementById('contribNote').value.trim()
          }
        });
        showToast(res.message, 'success');
        closeModal('contribModal');
        loadGoals();
        window.ETS.updateUnreadBadge?.();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    loadGoals();
  });
})();
