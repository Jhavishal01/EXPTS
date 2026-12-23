const request = require('supertest');
const { app, createCsrfAgent, registerAndLoginUser } = require('./helpers');

describe('Authentication & Authorization', () => {
  test('registers a new user with HTTP-only JWT cookie and seeds default categories', async () => {
    const { client, res, user } = await registerAndLoginUser();

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(user.email).toBe('student@iitp.ac.in');
    expect(user.passwordHash).toBeUndefined();

    const cookies = res.headers['set-cookie'] || [];
    const authCookie = cookies.find((c) => c.startsWith('ets_token='));
    expect(authCookie).toBeDefined();
    expect(authCookie.toLowerCase()).toContain('httponly');

    const catRes = await client.get('/api/categories');
    expect(catRes.status).toBe(200);
    expect(catRes.body.data.categories.length).toBeGreaterThanOrEqual(16);
  });

  test('rejects duplicate email registration', async () => {
    await registerAndLoginUser({ email: 'dup@example.com' });
    const client2 = await createCsrfAgent();
    const res = await client2.post('/api/auth/register', {
      name: 'Second User',
      email: 'dup@example.com',
      password: 'Password123!',
      confirmPassword: 'Password123!'
    });
    expect(res.status).toBe(409);
  });

  test('rejects confirm password mismatch and weak passwords', async () => {
    const client = await createCsrfAgent();
    const mismatch = await client.post('/api/auth/register', {
      name: 'User',
      email: 'm@example.com',
      password: 'Password123!',
      confirmPassword: 'DifferentPassword1!'
    });
    expect(mismatch.status).toBe(400);

    const weak = await client.post('/api/auth/register', {
      name: 'User',
      email: 'w@example.com',
      password: 'simple',
      confirmPassword: 'simple'
    });
    expect(weak.status).toBe(400);
  });

  test('logs in with valid credentials and rejects invalid credentials', async () => {
    await registerAndLoginUser({ email: 'login@example.com', password: 'Password123!' });

    const client = await createCsrfAgent();
    const bad = await client.post('/api/auth/login', {
      email: 'login@example.com',
      password: 'WrongPassword1!'
    });
    expect(bad.status).toBe(401);

    const ok = await client.post('/api/auth/login', {
      email: 'login@example.com',
      password: 'Password123!'
    });
    expect(ok.status).toBe(200);
    expect(ok.body.data.user.email).toBe('login@example.com');
  });

  test('blocks unauthorized access to protected endpoints and logs out cleanly', async () => {
    const unauth = await request(app).get('/api/dashboard');
    expect(unauth.status).toBe(401);

    const { client } = await registerAndLoginUser();
    const meBefore = await client.get('/api/auth/me');
    expect(meBefore.status).toBe(200);

    const logoutRes = await client.post('/api/auth/logout', {});
    expect(logoutRes.status).toBe(200);

    const meAfter = await client.get('/api/auth/me');
    expect(meAfter.status).toBe(401);
  });

  test('enforces CSRF protection on state-changing requests', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'a@b.com', password: 'Password123!' });
    expect(res.status).toBe(403);
    expect(res.body.message.toLowerCase()).toContain('csrf');
  });

  test('changes password and rejects old password afterward', async () => {
    const { client } = await registerAndLoginUser({ email: 'chg@example.com', password: 'Password123!' });

    const changeRes = await client.post('/api/auth/change-password', {
      currentPassword: 'Password123!',
      newPassword: 'NewPassword456!',
      confirmPassword: 'NewPassword456!'
    });
    expect(changeRes.status).toBe(200);

    const loginClient = await createCsrfAgent();
    const oldLogin = await loginClient.post('/api/auth/login', {
      email: 'chg@example.com',
      password: 'Password123!'
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await loginClient.post('/api/auth/login', {
      email: 'chg@example.com',
      password: 'NewPassword456!'
    });
    expect(newLogin.status).toBe(200);
  });
});
