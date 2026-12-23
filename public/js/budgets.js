(function () {
  const {
    apiFetch,
    escapeHtml,
    formatMoney,
    minorToMajorInput,
    showToast,
    openModal,
    closeModal,
    confirmDialog
  } = window.ETS;

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  let categories = [];
  let currentItems = [];
  let currentGuide = null;

  function initPeriodSelectors() {
    const now = new Date();
    const mSel = document.getElementById('budgetMonthSelect');
    const ySel = document.getElementById('budgetYearSelect');

    mSel.innerHTML = MONTHS.map((name, i) => `<option value="${i + 1}" ${i === now.getUTCMonth() ? 'selected' : ''}>${name}</option>`).join('');
    const curY = now.getUTCFullYear();
    ySel.innerHTML = [curY - 1, curY, curY + 1].map((y) => `<option value="${y}" ${y === curY ? 'selected' : ''}>${y}</option>`).join('');
  }

  async function loadBudgets() {
    const month = document.getElementById('budgetMonthSelect').value;
    const year = document.getElementById('budgetYearSelect').value;
    const currency = document.getElementById('budgetCurrencySelect').value;

    try {
      const res = await apiFetch(`/api/budgets?year=${year}&month=${month}&currency=${currency}`);
      const d = res.data;
      currentItems = d.items || [];
      currentGuide = d.guide503020;

      document.getElementById('budgetTotalLimit').textContent = formatMoney(d.totalLimitMinor, currency);
      document.getElementById('budgetCountMeta').textContent = `${currentItems.length} category budget(s)`;
      document.getElementById('budgetTotalSpent').textContent = formatMoney(d.totalSpentMinor, currency);
      document.getElementById('budgetUtilMeta').textContent = `${d.utilizationPercent}% utilized`;

      const remEl = document.getElementById('budgetTotalRemaining');
      remEl.textContent = formatMoney(d.totalRemainingMinor, currency);
      remEl.className = `kpi-value ${d.totalRemainingMinor < 0 ? 'text-expense' : 'text-income'}`;
      document.getElementById('budgetRemainMeta').textContent = d.totalRemainingMinor < 0 ? 'Over total monthly budget' : 'Available to spend';

      const wrap = document.getElementById('budgetItemsWrap');
      if (currentItems.length === 0) {
        wrap.innerHTML = `
          <div class="empty-state">
            <i data-lucide="pie-chart"></i>
            <h3>No budgets for ${MONTHS[Number(month) - 1]} ${year}</h3>
            <p>Create category-wise monthly budgets to track limits, remaining balances, and automatic alert thresholds.</p>
          </div>
        `;
      } else {
        wrap.innerHTML = `<div class="grid-2 mb-0">${currentItems.map((b) => {
          const barCls = b.status === 'exceeded' ? 'expense' : b.status === 'warning' ? 'warning' : 'income';
          const badge = b.status === 'exceeded'
            ? '<span class="badge badge-expense">Exceeded</span>'
            : b.status === 'warning'
              ? '<span class="badge badge-warning">Near Limit</span>'
              : '<span class="badge badge-income">On Track</span>';
          return `
            <div style="padding:16px;border-radius:10px;border:1px solid var(--border-color);background:var(--bg-subtle);">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
                <div class="list-item-left">
                  <span class="color-dot" style="background:${escapeHtml(b.categoryColor)}"></span>
                  <div>
                    <div class="fw-600">${escapeHtml(b.categoryName)}</div>
                    <div class="text-muted" style="font-size:11.5px;">Alert at ${b.alertThresholdPercent}%</div>
                  </div>
                </div>
                <div style="display:flex;align-items:center;gap:6px;">
                  ${badge}
                  <button type="button" class="row-icon-btn" data-b-action="edit" data-id="${b._id}" title="Edit budget"><i data-lucide="pencil"></i></button>
                  <button type="button" class="row-icon-btn danger" data-b-action="delete" data-id="${b._id}" title="Delete budget"><i data-lucide="trash-2"></i></button>
                </div>
              </div>
              <div style="display:flex;justify-content:space-between;margin-bottom:6px;font-size:13px;">
                <span class="font-mono fw-600">${formatMoney(b.spentMinor, currency)} spent</span>
                <span class="font-mono text-muted">of ${formatMoney(b.limitMinor, currency)}</span>
              </div>
              <div class="progress-track"><div class="progress-fill ${barCls}" style="width:${Math.min(100, b.utilizationPercent)}%"></div></div>
              <div style="display:flex;justify-content:space-between;margin-top:6px;font-size:12px;">
                <span class="text-muted">${b.utilizationPercent}% used</span>
                <span class="${b.remainingMinor < 0 ? 'text-expense fw-600' : 'text-income'}">${b.remainingMinor < 0 ? 'Over by ' + formatMoney(Math.abs(b.remainingMinor), currency) : formatMoney(b.remainingMinor, currency) + ' remaining'}</span>
              </div>
            </div>
          `;
        }).join('')}</div>`;

        wrap.querySelectorAll('[data-b-action]').forEach((btn) => {
          btn.addEventListener('click', () => handleAction(btn.dataset.bAction, btn.dataset.id));
        });
      }

      // 50/30/20 Guide
      const guideCard = document.getElementById('guide503020Card');
      if (!currentGuide?.guide?.enabled) {
        guideCard.classList.add('hidden');
      } else {
        guideCard.classList.remove('hidden');
        const g = currentGuide.guide;
        const a = currentGuide.actual;
        const t = currentGuide.targets;
        document.getElementById('guideSubtitle').textContent =
          `Target split: ${g.needsPercent}% Needs / ${g.wantsPercent}% Wants / ${g.savingsPercent}% Savings` +
          (currentGuide.incomeMinor > 0 ? ` based on ${formatMoney(currentGuide.incomeMinor, currency)} monthly income.` : ' (Add income transactions for this month to calculate rupee targets.)');

        const buckets = [
          { label: 'Needs', targetPct: g.needsPercent, actualPct: a.needsPercent, targetMinor: t.needsMinor, actualMinor: a.needsMinor, cls: 'info' },
          { label: 'Wants', targetPct: g.wantsPercent, actualPct: a.wantsPercent, targetMinor: t.wantsMinor, actualMinor: a.wantsMinor, cls: 'warning' },
          { label: 'Savings', targetPct: g.savingsPercent, actualPct: a.savingsPercent, targetMinor: t.savingsMinor, actualMinor: a.savingsMinor, cls: 'income' }
        ];

        document.getElementById('guideBreakdownWrap').innerHTML = buckets.map((bk) => `
          <div style="padding:14px;border-radius:10px;background:var(--bg-subtle);">
            <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
              <span class="fw-600">${bk.label}</span>
              <span class="text-muted" style="font-size:12px;">Target ${bk.targetPct}%</span>
            </div>
            <div class="kpi-value" style="font-size:20px;">${formatMoney(bk.actualMinor, currency)}</div>
            <div class="text-muted" style="font-size:12px;margin:4px 0 8px;">Actual ${bk.actualPct}% &bull; Target ${formatMoney(bk.targetMinor, currency)}</div>
            <div class="progress-track"><div class="progress-fill ${bk.cls === 'info' ? '' : bk.cls}" style="width:${Math.min(100, bk.targetPct > 0 ? (bk.actualPct / bk.targetPct) * 100 : 0)}%"></div></div>
          </div>
        `).join('');
      }

      window.ETS.refreshIcons();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function handleAction(action, id) {
    const b = currentItems.find((item) => item._id === id);
    if (!b) return;
    if (action === 'edit') {
      document.getElementById('budgetModalTitle').textContent = 'Edit Budget';
      document.getElementById('budgetId').value = b._id;
      document.getElementById('budgetCategory').value = b.categoryId;
      document.getElementById('budgetCategory').disabled = true;
      document.getElementById('budgetLimit').value = minorToMajorInput(b.limitMinor, b.currency);
      document.getElementById('budgetThreshold').value = b.alertThresholdPercent;
      document.getElementById('budgetNotes').value = b.notes || '';
      openModal('budgetModal');
    } else if (action === 'delete') {
      confirmDialog({
        title: 'Delete Budget',
        message: `Delete monthly budget for "${b.categoryName}"?`,
        confirmText: 'Delete',
        danger: true
      }).then(async (ok) => {
        if (!ok) return;
        try {
          await apiFetch(`/api/budgets/${id}`, { method: 'DELETE' });
          showToast('Budget deleted', 'success');
          loadBudgets();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const user = await window.ETS.initAppShell({
      activeNav: 'budgets',
      title: 'Budgets',
      subtitle: 'Plan monthly category spending limits'
    });
    if (!user) return;

    initPeriodSelectors();
    document.getElementById('budgetCurrencySelect').value = user.currency || 'INR';

    const catRes = await apiFetch('/api/categories?type=expense');
    categories = catRes.data.categories || [];
    document.getElementById('budgetCategory').innerHTML = categories.map((c) =>
      `<option value="${c._id}">${escapeHtml(c.name)}</option>`
    ).join('');

    ['budgetMonthSelect', 'budgetYearSelect', 'budgetCurrencySelect'].forEach((id) => {
      document.getElementById(id).addEventListener('change', loadBudgets);
    });

    document.getElementById('openAddBudgetBtn').addEventListener('click', () => {
      document.getElementById('budgetModalTitle').textContent = 'Create Budget';
      document.getElementById('budgetForm').reset();
      document.getElementById('budgetId').value = '';
      document.getElementById('budgetCategory').disabled = false;
      document.getElementById('budgetThreshold').value = user.notificationPreferences?.budgetThresholdPercent || 80;
      openModal('budgetModal');
    });

    document.getElementById('budgetForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('budgetId').value;
      const month = Number(document.getElementById('budgetMonthSelect').value);
      const year = Number(document.getElementById('budgetYearSelect').value);
      const currency = document.getElementById('budgetCurrencySelect').value;

      try {
        if (id) {
          await apiFetch(`/api/budgets/${id}`, {
            method: 'PATCH',
            body: {
              limit: document.getElementById('budgetLimit').value,
              alertThresholdPercent: Number(document.getElementById('budgetThreshold').value),
              notes: document.getElementById('budgetNotes').value.trim()
            }
          });
          showToast('Budget updated', 'success');
        } else {
          await apiFetch('/api/budgets', {
            method: 'POST',
            body: {
              categoryId: document.getElementById('budgetCategory').value,
              month,
              year,
              currency,
              limit: document.getElementById('budgetLimit').value,
              alertThresholdPercent: Number(document.getElementById('budgetThreshold').value),
              notes: document.getElementById('budgetNotes').value.trim()
            }
          });
          showToast('Budget created', 'success');
        }
        closeModal('budgetModal');
        loadBudgets();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('openGuideModalBtn').addEventListener('click', () => {
      const g = currentGuide?.guide || { enabled: true, needsPercent: 50, wantsPercent: 30, savingsPercent: 20 };
      document.getElementById('guideEnabled').checked = g.enabled !== false;
      document.getElementById('guideNeeds').value = g.needsPercent;
      document.getElementById('guideWants').value = g.wantsPercent;
      document.getElementById('guideSavings').value = g.savingsPercent;
      openModal('guideModal');
    });

    document.getElementById('guideForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/api/budgets/guide', {
          method: 'PATCH',
          body: {
            enabled: document.getElementById('guideEnabled').checked,
            needsPercent: Number(document.getElementById('guideNeeds').value),
            wantsPercent: Number(document.getElementById('guideWants').value),
            savingsPercent: Number(document.getElementById('guideSavings').value)
          }
        });
        showToast('50/30/20 guide updated', 'success');
        closeModal('guideModal');
        loadBudgets();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    loadBudgets();
  });
})();
