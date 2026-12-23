(function () {
  const { apiFetch, escapeHtml, formatMoney, formatDate, getChartColors, showToast } = window.ETS;
  const charts = {};
  let currentRange = 'this_month';
  let customStart = '';
  let customEnd = '';
  let currentCurrency = '';
  let lastData = null;

  function destroyChart(key) {
    if (charts[key]) {
      charts[key].destroy();
      delete charts[key];
    }
  }

  function renderDeltaText(pct) {
    if (pct === null || pct === undefined) return 'No prior period baseline';
    const sign = pct > 0 ? '+' : '';
    return `${sign}${pct}% vs prior period`;
  }

  function renderCharts(data) {
    const theme = getChartColors();
    const cur = data.currency;
    const trend = data.charts.trendSeries || [];
    const monthly = data.charts.monthlyTrend || [];
    const cats = data.charts.categoryBreakdown || [];
    const accs = data.charts.accountDistribution || [];

    // 1. Income vs Expense Bar Chart
    destroyChart('incomeExpense');
    const ieEmpty = document.getElementById('incomeExpenseEmpty');
    if (trend.length === 0) {
      ieEmpty.classList.remove('hidden');
    } else {
      ieEmpty.classList.add('hidden');
      charts.incomeExpense = new Chart(document.getElementById('incomeExpenseChart'), {
        type: 'bar',
        data: {
          labels: trend.map((p) => p.period),
          datasets: [
            {
              label: 'Income',
              data: trend.map((p) => p.incomeMinor / 100),
              backgroundColor: 'rgba(16, 185, 129, 0.8)',
              borderRadius: 6
            },
            {
              label: 'Expense',
              data: trend.map((p) => p.expenseMinor / 100),
              backgroundColor: 'rgba(239, 68, 68, 0.8)',
              borderRadius: 6
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { labels: { color: theme.text } },
            tooltip: {
              backgroundColor: theme.tooltipBg,
              callbacks: {
                label: (ctx) => `${ctx.dataset.label}: ${formatMoney(Math.round(ctx.raw * 100), cur)}`
              }
            }
          },
          scales: {
            x: { ticks: { color: theme.text }, grid: { display: false } },
            y: {
              ticks: { color: theme.text, callback: (v) => formatMoney(Math.round(v * 100), cur) },
              grid: { color: theme.grid },
              beginAtZero: true
            }
          }
        }
      });
    }

    // 2. Category Doughnut Chart
    destroyChart('category');
    const catEmpty = document.getElementById('categoryEmpty');
    if (cats.length === 0) {
      catEmpty.classList.remove('hidden');
    } else {
      catEmpty.classList.add('hidden');
      charts.category = new Chart(document.getElementById('categoryDoughnutChart'), {
        type: 'doughnut',
        data: {
          labels: cats.map((c) => c.name),
          datasets: [{
            data: cats.map((c) => c.totalMinor / 100),
            backgroundColor: cats.map((c) => c.color),
            borderWidth: 2,
            borderColor: 'transparent'
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '62%',
          plugins: {
            legend: { position: 'bottom', labels: { color: theme.text, boxWidth: 12 } },
            tooltip: {
              backgroundColor: theme.tooltipBg,
              callbacks: {
                label: (ctx) => `${ctx.label}: ${formatMoney(Math.round(ctx.raw * 100), cur)} (${cats[ctx.dataIndex].percentage}%)`
              }
            }
          }
        }
      });
    }

    // 3. Savings Trend Line Chart
    destroyChart('savingsTrend');
    const stEmpty = document.getElementById('savingsTrendEmpty');
    if (monthly.length === 0) {
      stEmpty.classList.remove('hidden');
    } else {
      stEmpty.classList.add('hidden');
      charts.savingsTrend = new Chart(document.getElementById('savingsTrendChart'), {
        type: 'line',
        data: {
          labels: monthly.map((m) => m.period),
          datasets: [{
            label: 'Net Savings',
            data: monthly.map((m) => m.netSavingsMinor / 100),
            borderColor: '#6366f1',
            backgroundColor: 'rgba(99, 102, 241, 0.16)',
            fill: true,
            tension: 0.35
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: theme.tooltipBg,
              callbacks: { label: (ctx) => formatMoney(Math.round(ctx.raw * 100), cur) }
            }
          },
          scales: {
            x: { ticks: { color: theme.text }, grid: { display: false } },
            y: { ticks: { color: theme.text }, grid: { color: theme.grid } }
          }
        }
      });
    }

    // 4. Monthly Spending Trend
    destroyChart('spendingTrend');
    const spEmpty = document.getElementById('spendingTrendEmpty');
    if (monthly.length === 0) {
      spEmpty.classList.remove('hidden');
    } else {
      spEmpty.classList.add('hidden');
      charts.spendingTrend = new Chart(document.getElementById('spendingTrendChart'), {
        type: 'bar',
        data: {
          labels: monthly.map((m) => m.period),
          datasets: [{
            label: 'Expenses',
            data: monthly.map((m) => m.expenseMinor / 100),
            backgroundColor: 'rgba(239, 68, 68, 0.72)',
            borderRadius: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: theme.tooltipBg,
              callbacks: { label: (ctx) => formatMoney(Math.round(ctx.raw * 100), cur) }
            }
          },
          scales: {
            x: { ticks: { color: theme.text }, grid: { display: false } },
            y: { ticks: { color: theme.text }, grid: { color: theme.grid }, beginAtZero: true }
          }
        }
      });
    }

    // 5. Account Balance Distribution
    destroyChart('accountDist');
    const adEmpty = document.getElementById('accountDistEmpty');
    if (accs.length === 0) {
      adEmpty.classList.remove('hidden');
    } else {
      adEmpty.classList.add('hidden');
      charts.accountDist = new Chart(document.getElementById('accountDistChart'), {
        type: 'doughnut',
        data: {
          labels: accs.map((a) => a.isLiability ? `${a.name} (Liability)` : a.name),
          datasets: [{
            data: accs.map((a) => Math.abs(a.balanceMinor) / 100),
            backgroundColor: accs.map((a) => a.color || '#6366f1'),
            borderWidth: 2,
            borderColor: 'transparent'
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '58%',
          plugins: {
            legend: { position: 'bottom', labels: { color: theme.text, boxWidth: 12 } },
            tooltip: {
              backgroundColor: theme.tooltipBg,
              callbacks: {
                label: (ctx) => {
                  const a = accs[ctx.dataIndex];
                  const prefix = a.isLiability ? 'Owed: ' : '';
                  return `${a.name}: ${prefix}${formatMoney(a.balanceMinor, cur)}`;
                }
              }
            }
          }
        }
      });
    }
  }

  function renderLists(data) {
    const cur = data.currency;

    // Recent Transactions
    const txWrap = document.getElementById('recentTransactionsWrap');
    if (!data.recentTransactions || data.recentTransactions.length === 0) {
      txWrap.innerHTML = '<div class="empty-state"><i data-lucide="receipt"></i><h3>No transactions yet</h3><p>Add your first income, expense, or transfer to see ledger activity.</p></div>';
    } else {
      txWrap.innerHTML = `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Title</th><th>Category</th><th>Date</th><th class="text-right">Amount</th></tr>
            </thead>
            <tbody>
              ${data.recentTransactions.map((t) => {
                const catName = t.type === 'transfer' ? 'Transfer' : (t.categoryId?.name || 'Uncategorized');
                const cls = t.type === 'income' ? 'text-income' : t.type === 'expense' ? 'text-expense' : 'text-primary-accent';
                const prefix = t.type === 'income' ? '+' : t.type === 'expense' ? '-' : '';
                return `
                  <tr>
                    <td>
                      <div class="fw-600">${escapeHtml(t.title)}</div>
                      <div class="text-muted" style="font-size:11.5px;">${escapeHtml(t.accountId?.name || '')}${t.destinationAccountId ? ' &rarr; ' + escapeHtml(t.destinationAccountId.name) : ''}</div>
                    </td>
                    <td><span class="badge badge-${t.type}">${escapeHtml(catName)}</span></td>
                    <td class="text-muted">${formatDate(t.transactionDate)}</td>
                    <td class="text-right fw-600 font-mono ${cls}">${prefix}${formatMoney(t.amountMinor, t.currency)}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    // Budget Progress
    const bWrap = document.getElementById('budgetProgressWrap');
    const bItems = data.budgetPerformance?.items || [];
    if (bItems.length === 0) {
      bWrap.innerHTML = '<div class="empty-state"><i data-lucide="pie-chart"></i><h3>No budgets set</h3><p>Set monthly category limits to monitor your utilization here.</p></div>';
    } else {
      bWrap.innerHTML = `<div class="list-stack">${bItems.slice(0, 5).map((b) => {
        const cls = b.status === 'exceeded' ? 'expense' : b.status === 'warning' ? 'warning' : 'income';
        return `
          <div style="padding:10px 12px;border-radius:8px;background:var(--bg-subtle);">
            <div style="display:flex;justify-content:space-between;margin-bottom:6px;gap:8px;">
              <span class="fw-600">${escapeHtml(b.categoryName)}</span>
              <span class="font-mono text-muted" style="font-size:12px;">${formatMoney(b.spentMinor, cur)} / ${formatMoney(b.limitMinor, cur)}</span>
            </div>
            <div class="progress-track"><div class="progress-fill ${cls}" style="width:${Math.min(100, b.utilizationPercent)}%"></div></div>
            <div style="display:flex;justify-content:space-between;margin-top:4px;font-size:11.5px;">
              <span class="text-muted">${b.utilizationPercent}% used</span>
              <span class="${b.status === 'exceeded' ? 'text-expense fw-600' : 'text-muted'}">${b.status === 'exceeded' ? 'Exceeded by ' + formatMoney(Math.abs(b.remainingMinor), cur) : formatMoney(b.remainingMinor, cur) + ' left'}</span>
            </div>
          </div>
        `;
      }).join('')}</div>`;
    }

    // Upcoming Bills
    const billWrap = document.getElementById('upcomingBillsWrap');
    const bills = data.upcomingBills || [];
    if (bills.length === 0) {
      billWrap.innerHTML = '<div class="empty-state"><i data-lucide="calendar-clock"></i><h3>No upcoming bills</h3><p>Add recurring bills and subscriptions to get due-date reminders.</p></div>';
    } else {
      billWrap.innerHTML = `<div class="list-stack">${bills.map((b) => {
        const badgeCls = b.status === 'overdue' ? 'badge-expense' : b.status === 'due_today' || b.status === 'due_soon' ? 'badge-warning' : 'badge-info';
        const statusLabel = b.status === 'overdue' ? 'Overdue' : b.status === 'due_today' ? 'Due today' : b.status === 'due_soon' ? `In ${b.daysUntilDue}d` : formatDate(b.dueDate);
        return `
          <div class="list-item">
            <div class="list-item-left">
              <span class="color-dot" style="background:${escapeHtml(b.categoryId?.color || '#6366f1')}"></span>
              <div>
                <div class="fw-600">${escapeHtml(b.name)}</div>
                <div class="text-muted" style="font-size:12px;">${escapeHtml(b.accountId?.name || '')} &bull; ${escapeHtml(b.frequency)}</div>
              </div>
            </div>
            <div class="text-right">
              <div class="fw-600 font-mono">${formatMoney(b.amountMinor, b.currency)}</div>
              <span class="badge ${badgeCls}">${escapeHtml(statusLabel)}</span>
            </div>
          </div>
        `;
      }).join('')}</div>`;
    }

    // Savings Goals
    const gWrap = document.getElementById('savingsGoalsWrap');
    const goals = data.savingsGoals || [];
    if (goals.length === 0) {
      gWrap.innerHTML = '<div class="empty-state"><i data-lucide="target"></i><h3>No savings goals</h3><p>Define targets like an emergency fund or laptop purchase.</p></div>';
    } else {
      gWrap.innerHTML = `<div class="list-stack">${goals.map((g) => `
        <div style="padding:10px 12px;border-radius:8px;background:var(--bg-subtle);">
          <div style="display:flex;justify-content:space-between;margin-bottom:6px;gap:8px;">
            <span class="fw-600">${escapeHtml(g.name)}</span>
            <span class="font-mono text-muted" style="font-size:12px;">${formatMoney(g.currentAmountMinor, g.currency)} / ${formatMoney(g.targetAmountMinor, g.currency)}</span>
          </div>
          <div class="progress-track"><div class="progress-fill income" style="width:${g.completionPercent}%"></div></div>
          <div style="display:flex;justify-content:space-between;margin-top:4px;font-size:11.5px;">
            <span class="text-muted">${g.completionPercent}% complete</span>
            <span class="text-muted">${g.status === 'completed' ? 'Completed' : 'Target ' + formatDate(g.targetDate)}</span>
          </div>
        </div>
      `).join('')}</div>`;
    }

    window.ETS.refreshIcons();
  }

  async function loadDashboard() {
    try {
      const qs = new URLSearchParams({ range: currentRange });
      if (currentRange === 'custom') {
        if (!customStart || !customEnd) return;
        qs.set('startDate', customStart);
        qs.set('endDate', customEnd);
      }
      if (currentCurrency) qs.set('currency', currentCurrency);

      const res = await apiFetch(`/api/dashboard?${qs.toString()}`);
      const data = res.data;
      lastData = data;
      const cur = data.currency;
      const s = data.summary;

      document.getElementById('dashPeriodBadge').textContent = data.range.label;
      document.getElementById('mixedCurrencyBanner').classList.toggle('hidden', !data.mixedCurrencies);
      document.getElementById('noAccountsBanner').classList.toggle('hidden', data.accountsCount > 0);

      // Currency selector when multiple exist
      const curSel = document.getElementById('dashCurrencySelect');
      if (data.availableCurrencies && data.availableCurrencies.length > 1) {
        curSel.classList.remove('hidden');
        curSel.innerHTML = data.availableCurrencies.map((c) =>
          `<option value="${c}" ${c === cur ? 'selected' : ''}>${c}</option>`
        ).join('');
      } else {
        curSel.classList.add('hidden');
      }

      document.getElementById('kpiBalance').textContent = formatMoney(s.totalBalanceMinor, cur);
      document.getElementById('kpiBalanceMeta').textContent =
        s.totalLiabilitiesMinor > 0
          ? `Assets ${formatMoney(s.totalAssetsMinor, cur)} · Debt ${formatMoney(s.totalLiabilitiesMinor, cur)}`
          : `Across ${data.accountsCount} active account(s)`;

      document.getElementById('kpiIncome').textContent = formatMoney(s.incomeMinor, cur);
      document.getElementById('kpiIncomeMeta').textContent = renderDeltaText(s.incomeChangePercent);

      document.getElementById('kpiExpense').textContent = formatMoney(s.expenseMinor, cur);
      document.getElementById('kpiExpenseMeta').textContent = renderDeltaText(s.expenseChangePercent);

      const savEl = document.getElementById('kpiSavings');
      savEl.textContent = formatMoney(s.netSavingsMinor, cur);
      savEl.className = `kpi-value ${s.netSavingsMinor >= 0 ? 'text-income' : 'text-expense'}`;
      document.getElementById('kpiSavingsMeta').textContent = renderDeltaText(s.savingsChangePercent);

      document.getElementById('kpiSavingsRate').textContent = `${s.savingsRatePercent}%`;
      document.getElementById('kpiSavingsRateMeta').textContent = s.incomeMinor > 0 ? 'Net savings / income' : 'No income in period';

      document.getElementById('kpiBudgetUtil').textContent = `${s.budgetUtilizationPercent}%`;
      document.getElementById('kpiBudgetMeta').textContent =
        s.budgetTotalLimitMinor > 0
          ? `${formatMoney(s.budgetTotalSpentMinor, cur)} of ${formatMoney(s.budgetTotalLimitMinor, cur)}`
          : 'No monthly budgets configured';

      const hc = data.highestCategory;
      document.getElementById('highestCatLabel').textContent = hc
        ? `Highest category: ${hc.name} (${formatMoney(hc.totalMinor, cur)})`
        : 'Highest category: —';

      renderCharts(data);
      renderLists(data);
    } catch (err) {
      showToast(err.message || 'Failed to load dashboard', 'error');
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const user = await window.ETS.initAppShell({
      activeNav: 'dashboard',
      title: 'Overview',
      subtitle: 'Your live financial summary',
      showDateRange: true,
      onRangeChange: (val) => {
        currentRange = val;
        const bar = document.getElementById('customRangeBar');
        bar.classList.toggle('hidden', val !== 'custom');
        if (val !== 'custom') loadDashboard();
      }
    });
    if (!user) return;
    currentCurrency = user.currency || 'INR';

    document.getElementById('applyCustomRangeBtn')?.addEventListener('click', () => {
      customStart = document.getElementById('dashStartDate').value;
      customEnd = document.getElementById('dashEndDate').value;
      if (!customStart || !customEnd) {
        showToast('Please select both start and end dates', 'warning');
        return;
      }
      loadDashboard();
    });

    document.getElementById('dashCurrencySelect')?.addEventListener('change', (e) => {
      currentCurrency = e.target.value;
      loadDashboard();
    });

    window.addEventListener('ets:theme-changed', () => {
      if (lastData) renderCharts(lastData);
    });

    loadDashboard();
  });
})();
