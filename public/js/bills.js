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

  let bills = [];
  let accounts = [];
  let categories = [];

  async function loadBills() {
    const wrap = document.getElementById('billsTableWrap');
    try {
      const res = await apiFetch('/api/bills');
      bills = res.data.bills || [];

      if (bills.length === 0) {
        wrap.innerHTML = `
          <div class="empty-state">
            <i data-lucide="calendar-clock"></i>
            <h3>No recurring bills or subscriptions</h3>
            <p>Add monthly rent, utilities, internet, or subscriptions to receive overdue warnings and one-click payment logging.</p>
          </div>
        `;
        window.ETS.refreshIcons();
        return;
      }

      wrap.innerHTML = `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Frequency</th>
                <th>Account</th>
                <th>Next Due</th>
                <th>Status</th>
                <th class="text-right">Amount</th>
                <th class="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${bills.map((b) => {
                const badgeCls = b.status === 'overdue' ? 'badge-expense' : b.status === 'due_today' || b.status === 'due_soon' ? 'badge-warning' : 'badge-info';
                const statusText = b.status === 'overdue' ? `Overdue (${Math.abs(b.daysUntilDue)}d)` : b.status === 'due_today' ? 'Due today' : b.status === 'due_soon' ? `Due in ${b.daysUntilDue}d` : 'Upcoming';
                return `
                  <tr>
                    <td>
                      <div class="fw-600">${escapeHtml(b.name)}</div>
                      <div class="text-muted" style="font-size:11.5px;">${escapeHtml(b.kind)} &bull; ${escapeHtml(b.categoryId?.name || '')}</div>
                    </td>
                    <td style="text-transform:capitalize;">${escapeHtml(b.frequency)}</td>
                    <td class="text-secondary">${escapeHtml(b.accountId?.name || '')}</td>
                    <td class="text-muted">${formatDate(b.dueDate)}</td>
                    <td><span class="badge ${badgeCls}">${escapeHtml(statusText)}</span></td>
                    <td class="text-right fw-600 font-mono">${formatMoney(b.amountMinor, b.currency)}</td>
                    <td>
                      <div class="table-actions">
                        <button type="button" class="btn btn-primary btn-sm" data-bill-action="pay" data-id="${b._id}">Mark Paid</button>
                        <button type="button" class="row-icon-btn" data-bill-action="history" data-id="${b._id}" title="Payment history"><i data-lucide="history"></i></button>
                        <button type="button" class="row-icon-btn" data-bill-action="edit" data-id="${b._id}" title="Edit"><i data-lucide="pencil"></i></button>
                        <button type="button" class="row-icon-btn danger" data-bill-action="delete" data-id="${b._id}" title="Delete"><i data-lucide="trash-2"></i></button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;

      wrap.querySelectorAll('[data-bill-action]').forEach((btn) => {
        btn.addEventListener('click', () => handleAction(btn.dataset.billAction, btn.dataset.id, btn));
      });
      window.ETS.refreshIcons();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function handleAction(action, id, btnEl) {
    const b = bills.find((item) => item._id === id);
    if (!b) return;

    if (action === 'pay') {
      const ok = await confirmDialog({
        title: `Pay ${b.name}`,
        message: `Record an expense of ${formatMoney(b.amountMinor, b.currency)} from "${b.accountId?.name || 'account'}" for cycle ${b.dueDateKey}? Duplicate payments for the same cycle are automatically blocked.`,
        confirmText: 'Mark as Paid'
      });
      if (!ok) return;
      if (btnEl) btnEl.disabled = true;
      try {
        const idempotencyKey = `bill:${b._id}:${b.dueDateKey}`;
        await apiFetch(`/api/bills/${id}/pay`, {
          method: 'POST',
          headers: { 'Idempotency-Key': idempotencyKey },
          body: { dueDateKey: b.dueDateKey }
        });
        showToast('Bill paid and expense transaction recorded', 'success');
        loadBills();
        window.ETS.updateUnreadBadge?.();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        if (btnEl) btnEl.disabled = false;
      }
      return;
    }

    if (action === 'history') {
      try {
        const res = await apiFetch(`/api/bills/${id}/history`);
        const payments = res.data.payments || [];
        document.getElementById('billHistoryTitle').textContent = `Payment History — ${b.name}`;
        document.getElementById('billHistoryBody').innerHTML = payments.length === 0
          ? '<div class="empty-state"><p>No payments recorded for this bill yet.</p></div>'
          : `<div class="list-stack">${payments.map((p) => `
              <div class="list-item">
                <div>
                  <div class="fw-600 font-mono text-expense">${formatMoney(p.amountMinor, p.currency)}</div>
                  <div class="text-muted" style="font-size:12px;">Cycle: ${escapeHtml(p.dueDateKey)} &bull; Paid ${formatDate(p.paidAt)}</div>
                </div>
                <span class="badge badge-income">Paid</span>
              </div>
            `).join('')}</div>`;
        openModal('billHistoryModal');
      } catch (err) {
        showToast(err.message, 'error');
      }
      return;
    }

    if (action === 'edit') {
      document.getElementById('billModalTitle').textContent = 'Edit Bill / Subscription';
      document.getElementById('billId').value = b._id;
      document.getElementById('billName').value = b.name;
      document.getElementById('billKind').value = b.kind;
      document.getElementById('billAmount').value = minorToMajorInput(b.amountMinor, b.currency);
      document.getElementById('billFrequency').value = b.frequency;
      document.getElementById('billDueDate').value = toDateInputValue(b.dueDate);
      document.getElementById('billReminderDays').value = b.reminderDaysBefore ?? 3;
      document.getElementById('billAccount').value = b.accountId?._id || b.accountId;
      document.getElementById('billCategory').value = b.categoryId?._id || b.categoryId;
      document.getElementById('billNotes').value = b.notes || '';
      openModal('billModal');
      return;
    }

    if (action === 'delete') {
      const ok = await confirmDialog({
        title: 'Delete Bill',
        message: `Delete "${b.name}"? Already recorded expense transactions remain in your ledger.`,
        confirmText: 'Delete',
        danger: true
      });
      if (!ok) return;
      try {
        await apiFetch(`/api/bills/${id}`, { method: 'DELETE' });
        showToast('Bill deleted', 'success');
        loadBills();
      } catch (err) {
        showToast(err.message, 'error');
      }
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const user = await window.ETS.initAppShell({
      activeNav: 'bills',
      title: 'Bills & Subscriptions',
      subtitle: 'Manage recurring payments and due-date reminders'
    });
    if (!user) return;

    const [accRes, catRes] = await Promise.all([
      apiFetch('/api/accounts'),
      apiFetch('/api/categories?type=expense')
    ]);
    accounts = (accRes.data.accounts || []).filter((a) => !a.isArchived);
    categories = catRes.data.categories || [];

    document.getElementById('billAccount').innerHTML = accounts.length
      ? accounts.map((a) => `<option value="${a._id}">${escapeHtml(a.name)} (${a.currency})</option>`).join('')
      : '<option value="">No accounts available</option>';
    document.getElementById('billCategory').innerHTML = categories.map((c) =>
      `<option value="${c._id}">${escapeHtml(c.name)}</option>`
    ).join('');

    document.getElementById('openAddBillBtn').addEventListener('click', () => {
      if (accounts.length === 0) {
        showToast('Create an account before adding recurring bills.', 'warning');
        return;
      }
      document.getElementById('billModalTitle').textContent = 'Add Bill / Subscription';
      document.getElementById('billForm').reset();
      document.getElementById('billId').value = '';
      document.getElementById('billDueDate').value = toDateInputValue();
      document.getElementById('billReminderDays').value = user.notificationPreferences?.billReminderDaysBefore ?? 3;
      openModal('billModal');
    });

    document.getElementById('refreshBillAlertsBtn').addEventListener('click', async () => {
      try {
        const res = await apiFetch('/api/notifications/refresh-reminders', { method: 'POST' });
        showToast(`Checked ${res.data.billsChecked} bill(s) for reminders`, 'success');
        window.ETS.updateUnreadBadge?.();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('billForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('billId').value;
      const payload = {
        name: document.getElementById('billName').value.trim(),
        kind: document.getElementById('billKind').value,
        amount: document.getElementById('billAmount').value,
        frequency: document.getElementById('billFrequency').value,
        dueDate: document.getElementById('billDueDate').value,
        reminderDaysBefore: Number(document.getElementById('billReminderDays').value),
        accountId: document.getElementById('billAccount').value,
        categoryId: document.getElementById('billCategory').value,
        notes: document.getElementById('billNotes').value.trim()
      };
      try {
        if (id) {
          await apiFetch(`/api/bills/${id}`, { method: 'PATCH', body: payload });
          showToast('Bill updated', 'success');
        } else {
          await apiFetch('/api/bills', { method: 'POST', body: payload });
          showToast('Bill added', 'success');
        }
        closeModal('billModal');
        loadBills();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    loadBills();
  });
})();
