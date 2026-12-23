const { registerAndLoginUser } = require('./helpers');

describe('Budgets, Savings Goals, Bills & Notifications', () => {
  test('calculates budget utilization, triggers deduplicated alerts, and validates 50/30/20 guide', async () => {
    const { client } = await registerAndLoginUser();
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth() + 1;
    const todayStr = now.toISOString().slice(0, 10);

    const bank = (await client.post('/api/accounts', { name: 'Bank', type: 'bank', openingBalance: '20000' })).body.data.account;
    const cats = (await client.get('/api/categories?type=expense')).body.data.categories;
    const food = cats.find((c) => c.name === 'Food');

    const budgetRes = await client.post('/api/budgets', {
      categoryId: food._id,
      year,
      month,
      limit: '1000',
      alertThresholdPercent: 80
    });
    expect(budgetRes.status).toBe(201);

    // Spend 850 (85% -> triggers warning)
    await client.post('/api/transactions', {
      title: 'Groceries',
      amount: '850',
      type: 'expense',
      categoryId: food._id,
      accountId: bank._id,
      transactionDate: todayStr
    });

    let bData = (await client.get(`/api/budgets?year=${year}&month=${month}`)).body.data;
    expect(bData.items[0].utilizationPercent).toBe(85);
    expect(bData.items[0].status).toBe('warning');

    // Spend 300 more (115% -> triggers exceeded)
    await client.post('/api/transactions', {
      title: 'Dinner',
      amount: '300',
      type: 'expense',
      categoryId: food._id,
      accountId: bank._id,
      transactionDate: todayStr
    });

    bData = (await client.get(`/api/budgets?year=${year}&month=${month}`)).body.data;
    expect(bData.items[0].utilizationPercent).toBe(115);
    expect(bData.items[0].status).toBe('exceeded');
    expect(bData.items[0].remainingMinor).toBe(-15000);

    // Verify notifications were created cleanly
    const notifRes = await client.get('/api/notifications');
    const types = notifRes.body.data.notifications.map((n) => n.type);
    expect(types).toContain('budget_warning');
    expect(types).toContain('budget_exceeded');

    // 50/30/20 must sum to 100
    const badGuide = await client.patch('/api/budgets/guide', {
      enabled: true,
      needsPercent: 60,
      wantsPercent: 30,
      savingsPercent: 20
    });
    expect(badGuide.status).toBe(400);
  });

  test('records savings goal contributions as internal transfers without counting as expense', async () => {
    const { client } = await registerAndLoginUser();
    const checking = (await client.post('/api/accounts', { name: 'Checking', type: 'bank', openingBalance: '10000' })).body.data.account;
    const savings = (await client.post('/api/accounts', { name: 'Savings', type: 'savings', openingBalance: '0' })).body.data.account;

    const goal = (await client.post('/api/goals', {
      name: 'Laptop Fund',
      targetAmount: '5000',
      targetDate: '2027-06-01',
      linkedAccountId: savings._id
    })).body.data.goal;

    const contrib = await client.post(`/api/goals/${goal._id}/contributions`, {
      amount: '5000',
      sourceAccountId: checking._id,
      note: 'Initial deposit'
    });
    expect(contrib.status).toBe(201);
    expect(contrib.body.data.contribution.mode).toBe('transfer');
    expect(contrib.body.data.goal.status).toBe('completed');
    expect(contrib.body.data.goal.completionPercent).toBe(100);

    const checkingAfter = (await client.get(`/api/accounts/${checking._id}`)).body.data.account;
    const savingsAfter = (await client.get(`/api/accounts/${savings._id}`)).body.data.account;
    expect(checkingAfter.currentBalanceMinor).toBe(500000);
    expect(savingsAfter.currentBalanceMinor).toBe(500000);

    // Total net worth unchanged & zero expenses logged
    const dash = (await client.get('/api/dashboard?range=this_month')).body.data;
    expect(dash.summary.totalBalanceMinor).toBe(1000000);
    expect(dash.summary.expenseMinor).toBe(0);
  });

  test('pays recurring bills atomically and prevents duplicate payments for the same cycle', async () => {
    const { client } = await registerAndLoginUser();
    const bank = (await client.post('/api/accounts', { name: 'Bank', type: 'bank', openingBalance: '5000' })).body.data.account;
    const cats = (await client.get('/api/categories?type=expense')).body.data.categories;
    const utilCat = cats.find((c) => c.name === 'Utilities');

    const bill = (await client.post('/api/bills', {
      name: 'Broadband',
      kind: 'bill',
      amount: '799',
      frequency: 'monthly',
      dueDate: '2026-12-15',
      accountId: bank._id,
      categoryId: utilCat._id
    })).body.data.bill;

    const pay1 = await client.post(`/api/bills/${bill._id}/pay`, {
      dueDateKey: '2026-12-15',
      idempotencyKey: 'bill-pay-unique-1'
    });
    expect(pay1.status).toBe(201);
    expect(pay1.body.data.bill.dueDateKey).toBe('2027-01-15');

    // Attempt duplicate payment for the SAME cycle
    const payDup = await client.post(`/api/bills/${bill._id}/pay`, {
      dueDateKey: '2026-12-15',
      idempotencyKey: 'bill-pay-unique-2'
    });
    expect(payDup.status).toBe(409);

    const bankAfter = (await client.get(`/api/accounts/${bank._id}`)).body.data.account;
    expect(bankAfter.currentBalanceMinor).toBe(420100); // Deducted only ONCE!
  });
});
