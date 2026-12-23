const { registerAndLoginUser } = require('./helpers');

describe('Accounts, Ledger Precision, Transfers & Transactions CRUD', () => {
  test('maintains exact minor-unit precision across income, expense, update, and delete', async () => {
    const { client } = await registerAndLoginUser();

    const bankRes = await client.post('/api/accounts', {
      name: 'SBI Bank',
      type: 'bank',
      openingBalance: '1000.00',
      currency: 'INR'
    });
    expect(bankRes.status).toBe(201);
    const bankId = bankRes.body.data.account._id;

    const cats = (await client.get('/api/categories')).body.data.categories;
    const salaryCat = cats.find((c) => c.type === 'income' && c.name === 'Salary');
    const foodCat = cats.find((c) => c.type === 'expense' && c.name === 'Food');

    // Add 0.10 and 0.20 expenses to prove zero floating-point error (1000.00 - 0.10 - 0.20 = 999.70)
    const tx1 = await client.post('/api/transactions', {
      title: 'Snack 1',
      amount: '0.10',
      type: 'expense',
      categoryId: foodCat._id,
      accountId: bankId,
      transactionDate: '2026-12-10'
    });
    const tx2 = await client.post('/api/transactions', {
      title: 'Snack 2',
      amount: '0.20',
      type: 'expense',
      categoryId: foodCat._id,
      accountId: bankId,
      transactionDate: '2026-12-10'
    });
    expect(tx1.status).toBe(201);
    expect(tx2.status).toBe(201);

    // Add income 500.50
    const inc = await client.post('/api/transactions', {
      title: 'Stipend',
      amount: '500.50',
      type: 'income',
      categoryId: salaryCat._id,
      accountId: bankId,
      transactionDate: '2026-12-11'
    });
    expect(inc.status).toBe(201);

    let acc = (await client.get(`/api/accounts/${bankId}`)).body.data.account;
    expect(acc.currentBalanceMinor).toBe(150020); // 1500.20 INR

    // Update income to 600.00
    await client.patch(`/api/transactions/${inc.body.data.transaction._id}`, {
      amount: '600.00'
    });
    acc = (await client.get(`/api/accounts/${bankId}`)).body.data.account;
    expect(acc.currentBalanceMinor).toBe(159970);

    // Delete tx2 (0.20)
    await client.del(`/api/transactions/${tx2.body.data.transaction._id}`);
    acc = (await client.get(`/api/accounts/${bankId}`)).body.data.account;
    expect(acc.currentBalanceMinor).toBe(159990);

    // Recalculate ledger check matches exact running balance
    const recalc = await client.post(`/api/accounts/${bankId}/recalculate`, {});
    expect(recalc.body.data.account.currentBalanceMinor).toBe(159990);

    // Prevent deletion of account with transaction history
    const delAttempt = await client.del(`/api/accounts/${bankId}`);
    expect(delAttempt.status).toBe(409);
  });

  test('handles transfers and credit card liability repayments without counting as income or expense', async () => {
    const { client } = await registerAndLoginUser();

    const bank = (await client.post('/api/accounts', {
      name: 'Main Bank',
      type: 'bank',
      openingBalance: '10000'
    })).body.data.account;

    const card = (await client.post('/api/accounts', {
      name: 'Credit Card',
      type: 'credit_card',
      openingBalance: '0'
    })).body.data.account;

    const cats = (await client.get('/api/categories?type=expense')).body.data.categories;
    const shoppingCat = cats.find((c) => c.name === 'Shopping');

    // Charge 2,500 on credit card -> card liability becomes 250000 paise
    await client.post('/api/transactions', {
      title: 'Headphones',
      amount: '2500',
      type: 'expense',
      categoryId: shoppingCat._id,
      accountId: card._id,
      transactionDate: new Date().toISOString().slice(0, 10)
    });

    let cardAcc = (await client.get(`/api/accounts/${card._id}`)).body.data.account;
    expect(cardAcc.currentBalanceMinor).toBe(250000);

    // Repay 2,500 from bank -> credit card
    const transferRes = await client.post('/api/accounts/transfer', {
      fromAccountId: bank._id,
      toAccountId: card._id,
      amount: '2500',
      transactionDate: new Date().toISOString().slice(0, 10),
      title: 'Card Repayment'
    });
    expect(transferRes.status).toBe(201);

    const bankAcc = (await client.get(`/api/accounts/${bank._id}`)).body.data.account;
    cardAcc = (await client.get(`/api/accounts/${card._id}`)).body.data.account;
    expect(bankAcc.currentBalanceMinor).toBe(750000); // 7,500 left
    expect(cardAcc.currentBalanceMinor).toBe(0); // liability cleared

    // Dashboard should count ONLY the 2,500 expense, NOT the repayment!
    const dash = (await client.get('/api/dashboard?range=this_month')).body.data;
    expect(dash.summary.incomeMinor).toBe(0);
    expect(dash.summary.expenseMinor).toBe(250000);
    expect(dash.summary.totalBalanceMinor).toBe(750000);
  });
});
