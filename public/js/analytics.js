(function () {
  const { apiFetch, formatMoney, getChartColors, showToast } = window.ETS;
  const charts = {};
  let currentRange = 'this_month';
  let customStart = '';
  let customEnd = '';
  let granularity = 'month';
  let lastData = null;

  function destroyChart(key) {
    if (charts[key]) {
      charts[key].destroy();
      delete charts[key];
    }
  }

  function deltaLabel(pct) {
    if (pct === null || pct === undefined) return 'No prior period baseline';
    return `${pct > 0 ? '+' : ''}${pct}% vs prior period`;
  }

  function toggleEmpty(emptyId, isEmpty) {
    document.getElementById(emptyId).classList.toggle('hidden', !isEmpty);
  }

  function renderCharts(d) {
    const theme = getChartColors();
    const cur = d.currency;
    const ts = d.series.timeSeries || [];
    const monthly = d.series.monthlyComparison || [];
    const cats = d.series.expenseByCategory || [];
    const accs = d.series.accountSpending || [];
    const budgets = d.series.budgetVsActual || [];

    // 1. Income vs Expense
    destroyChart('ts');
    toggleEmpty('anTimeSeriesEmpty', ts.length === 0);
    if (ts.length > 0) {
      charts.ts = new Chart(document.getElementById('anTimeSeriesChart'), {
        type: 'bar',
        data: {
          labels: ts.map((p) => p.period),
          datasets: [
            { label: 'Income', data: ts.map((p) => p.incomeMinor / 100), backgroundColor: 'rgba(16,185,129,0.8)', borderRadius: 5 },
            { label: 'Expense', data: ts.map((p) => p.expenseMinor / 100), backgroundColor: 'rgba(239,68,68,0.8)', borderRadius: 5 }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { labels: { color: theme.text } },
            tooltip: { backgroundColor: theme.tooltipBg, callbacks: { label: (c) => `${c.dataset.label}: ${formatMoney(Math.round(c.raw * 100), cur)}` } }
          },
          scales: {
            x: { ticks: { color: theme.text }, grid: { display: false } },
            y: { ticks: { color: theme.text }, grid: { color: theme.grid }, beginAtZero: true }
          }
        }
      });
    }

    // 2. Savings Trend
    destroyChart('sav');
    toggleEmpty('anSavingsEmpty', ts.length === 0);
    if (ts.length > 0) {
      charts.sav = new Chart(document.getElementById('anSavingsChart'), {
        type: 'line',
        data: {
          labels: ts.map((p) => p.period),
          datasets: [{
            label: 'Net Savings',
            data: ts.map((p) => p.netSavingsMinor / 100),
            borderColor: '#6366f1',
            backgroundColor: 'rgba(99,102,241,0.16)',
            fill: true,
            tension: 0.3
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: { backgroundColor: theme.tooltipBg, callbacks: { label: (c) => formatMoney(Math.round(c.raw * 100), cur) } }
          },
          scales: {
            x: { ticks: { color: theme.text }, grid: { display: false } },
            y: { ticks: { color: theme.text }, grid: { color: theme.grid } }
          }
        }
      });
    }

    // 3. Category-wise Spending
    destroyChart('cat');
    toggleEmpty('anCategoryEmpty', cats.length === 0);
    if (cats.length > 0) {
      charts.cat = new Chart(document.getElementById('anCategoryChart'), {
        type: 'doughnut',
        data: {
          labels: cats.map((c) => c.name),
          datasets: [{ data: cats.map((c) => c.totalMinor / 100), backgroundColor: cats.map((c) => c.color), borderWidth: 2, borderColor: 'transparent' }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '60%',
          plugins: {
            legend: { position: 'bottom', labels: { color: theme.text, boxWidth: 12 } },
            tooltip: { backgroundColor: theme.tooltipBg, callbacks: { label: (c) => `${c.label}: ${formatMoney(Math.round(c.raw * 100), cur)} (${cats[c.dataIndex].percentage}%)` } }
          }
        }
      });
    }

    // 4. Account-wise Spending
    destroyChart('acc');
    toggleEmpty('anAccountEmpty', accs.length === 0);
    if (accs.length > 0) {
      charts.acc = new Chart(document.getElementById('anAccountChart'), {
        type: 'bar',
        data: {
          labels: accs.map((a) => a.name),
          datasets: [{ label: 'Spent', data: accs.map((a) => a.totalMinor / 100), backgroundColor: accs.map((a) => a.color || '#6366f1'), borderRadius: 5 }]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: { backgroundColor: theme.tooltipBg, callbacks: { label: (c) => formatMoney(Math.round(c.raw * 100), cur) } }
          },
          scales: {
            x: { ticks: { color: theme.text }, grid: { color: theme.grid }, beginAtZero: true },
            y: { ticks: { color: theme.text }, grid: { display: false } }
          }
        }
      });
    }

    // 5. 12-Month Expense Comparison
    destroyChart('monthly');
    toggleEmpty('anMonthlyEmpty', monthly.length === 0);
    if (monthly.length > 0) {
      charts.monthly = new Chart(document.getElementById('anMonthlyCompareChart'), {
        type: 'bar',
        data: {
          labels: monthly.map((m) => m.period),
          datasets: [{ label: 'Monthly Expense', data: monthly.map((m) => m.expenseMinor / 100), backgroundColor: 'rgba(239,68,68,0.75)', borderRadius: 5 }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: { backgroundColor: theme.tooltipBg, callbacks: { label: (c) => formatMoney(Math.round(c.raw * 100), cur) } }
          },
          scales: {
            x: { ticks: { color: theme.text }, grid: { display: false } },
            y: { ticks: { color: theme.text }, grid: { color: theme.grid }, beginAtZero: true }
          }
        }
      });
    }

    // 6. Budget vs Actual
    destroyChart('budget');
    toggleEmpty('anBudgetEmpty', budgets.length === 0);
    if (budgets.length > 0) {
      charts.budget = new Chart(document.getElementById('anBudgetActualChart'), {
        type: 'bar',
        data: {
          labels: budgets.map((b) => b.categoryName),
          datasets: [
            { label: 'Budget Limit', data: budgets.map((b) => b.limitMinor / 100), backgroundColor: 'rgba(99,102,241,0.72)', borderRadius: 5 },
            { label: 'Actual Spent', data: budgets.map((b) => b.spentMinor / 100), backgroundColor: 'rgba(239,68,68,0.78)', borderRadius: 5 }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { labels: { color: theme.text } },
            tooltip: { backgroundColor: theme.tooltipBg, callbacks: { label: (c) => `${c.dataset.label}: ${formatMoney(Math.round(c.raw * 100), cur)}` } }
          },
          scales: {
            x: { ticks: { color: theme.text }, grid: { display: false } },
            y: { ticks: { color: theme.text }, grid: { color: theme.grid }, beginAtZero: true }
          }
        }
      });
    }
  }

  async function loadAnalytics() {
    try {
      const currency = document.getElementById('analyticsCurrencySelect').value;
      const qs = new URLSearchParams({ range: currentRange, granularity, currency });
      if (currentRange === 'custom') {
        if (!customStart || !customEnd) return;
        qs.set('startDate', customStart);
        qs.set('endDate', customEnd);
      }

      const res = await apiFetch(`/api/analytics?${qs.toString()}`);
      const d = res.data;
      lastData = d;
      const m = d.metrics;
      const cur = d.currency;

      document.getElementById('analyticsPeriodLabel').textContent = d.range.label;
      document.getElementById('anSeriesSub').textContent = `Grouped by ${granularity}`;
      document.getElementById('anAvgDaily').textContent = formatMoney(m.averageDailySpendingMinor, cur);
      document.getElementById('anDaySpanMeta').textContent = `Across ${d.range.daySpan} day(s)`;
      document.getElementById('anIncome').textContent = formatMoney(m.incomeMinor, cur);
      document.getElementById('anIncomeDelta').textContent = deltaLabel(m.changePercent.income);
      document.getElementById('anExpense').textContent = formatMoney(m.expenseMinor, cur);
      document.getElementById('anExpenseDelta').textContent = deltaLabel(m.changePercent.expense);

      const savEl = document.getElementById('anNetSavings');
      savEl.textContent = formatMoney(m.netSavingsMinor, cur);
      savEl.className = `kpi-value ${m.netSavingsMinor >= 0 ? 'text-income' : 'text-expense'}`;
      document.getElementById('anSavingsRate').textContent = m.incomeMinor > 0 ? `${m.savingsRatePercent}% savings rate` : 'No income in period';

      document.getElementById('anHighestCat').textContent = m.highestCategory ? m.highestCategory.name : '—';
      document.getElementById('anHighestCatAmt').textContent = m.highestCategory
        ? `${formatMoney(m.highestCategory.totalMinor, cur)} (${m.highestCategory.percentage}%)`
        : 'No expenses';
      document.getElementById('anLowestCat').textContent = m.lowestCategory ? m.lowestCategory.name : '—';
      document.getElementById('anLowestCatAmt').textContent = m.lowestCategory
        ? `${formatMoney(m.lowestCategory.totalMinor, cur)} (${m.lowestCategory.percentage}%)`
        : 'No expenses';

      renderCharts(d);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const user = await window.ETS.initAppShell({
      activeNav: 'analytics',
      title: 'Analytics',
      subtitle: 'MongoDB aggregation insights computed from real records',
      showDateRange: true,
      onRangeChange: (val) => {
        currentRange = val;
        document.getElementById('analyticsCustomBar').classList.toggle('hidden', val !== 'custom');
        if (val !== 'custom') loadAnalytics();
      }
    });
    if (!user) return;

    document.getElementById('analyticsCurrencySelect').value = user.currency || 'INR';
    document.getElementById('analyticsCurrencySelect').addEventListener('change', loadAnalytics);

    document.querySelectorAll('#granularityTabs .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#granularityTabs .tab-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        granularity = btn.dataset.gran;
        loadAnalytics();
      });
    });

    document.getElementById('applyAnCustomBtn').addEventListener('click', () => {
      customStart = document.getElementById('anStartDate').value;
      customEnd = document.getElementById('anEndDate').value;
      if (!customStart || !customEnd) {
        showToast('Select both start and end dates', 'warning');
        return;
      }
      loadAnalytics();
    });

    window.addEventListener('ets:theme-changed', () => {
      if (lastData) renderCharts(lastData);
    });

    loadAnalytics();
  });
})();
