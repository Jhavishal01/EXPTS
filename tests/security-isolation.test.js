const request = require('supertest');
const { app, registerAndLoginUser } = require('./helpers');

describe('Security & Multi-User Data Isolation', () => {
  test('prevents User B from accessing or modifying User A resources', async () => {
    const userA = await registerAndLoginUser({ name: 'User A', email: 'usera@example.com' });
    const userB = await registerAndLoginUser({ name: 'User B', email: 'userb@example.com' });

    const accA = (await userA.client.post('/api/accounts', {
      name: 'Private Bank',
      type: 'bank',
      openingBalance: '50000'
    })).body.data.account;

    const catsA = (await userA.client.get('/api/categories?type=expense')).body.data.categories;
    const txA = (await userA.client.post('/api/transactions', {
      title: 'Private Expense',
      amount: '1200',
      type: 'expense',
      categoryId: catsA[0]._id,
      accountId: accA._id,
      transactionDate: '2026-12-10'
    })).body.data.transaction;

    // User B cannot read, update, or delete User A's account or transaction
    expect((await userB.client.get(`/api/accounts/${accA._id}`)).status).toBe(404);
    expect((await userB.client.patch(`/api/accounts/${accA._id}`, { name: 'Hacked' })).status).toBe(404);
    expect((await userB.client.del(`/api/accounts/${accA._id}`)).status).toBe(404);

    expect((await userB.client.get(`/api/transactions/${txA._id}`)).status).toBe(404);
    expect((await userB.client.patch(`/api/transactions/${txA._id}`, { amount: '1' })).status).toBe(404);
    expect((await userB.client.del(`/api/transactions/${txA._id}`)).status).toBe(404);

    // User B's list endpoints return zero records belonging to User A
    const listB = await userB.client.get('/api/transactions');
    expect(listB.body.data.transactions.length).toBe(0);
  });

  test('health check returns database connection status and integration flags', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.database).toBe('connected');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  test('strips NoSQL operator keys from request payloads', async () => {
    const { client } = await registerAndLoginUser({ email: 'nosql@example.com' });
    const res = await client.post('/api/auth/login', {
      email: { $ne: '' },
      password: { $gt: '' }
    });
    expect([400, 401]).toContain(res.status);
  });
});
