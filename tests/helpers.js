const request = require('supertest');
const app = require('../backend/src/app');

function extractCookieValue(res, cookieName) {
  const setCookie = res.headers['set-cookie'] || [];
  for (const header of setCookie) {
    const match = new RegExp(`^${cookieName}=([^;]+)`).exec(header);
    if (match) return decodeURIComponent(match[1]);
  }
  return '';
}

async function createCsrfAgent() {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/auth/csrf');
  const csrfToken = csrfRes.body?.data?.csrfToken || extractCookieValue(csrfRes, 'ets_csrf');

  return {
    agent,
    csrfToken,
    get: (url) => agent.get(url),
    post: (url, body) => agent.post(url).set('X-CSRF-Token', csrfToken).send(body),
    patch: (url, body) => agent.patch(url).set('X-CSRF-Token', csrfToken).send(body),
    del: (url, body) => {
      const req = agent.delete(url).set('X-CSRF-Token', csrfToken);
      return body ? req.send(body) : req;
    }
  };
}

async function registerAndLoginUser({
  name = 'Test User',
  email = 'student@iitp.ac.in',
  password = 'Password123!'
} = {}) {
  const client = await createCsrfAgent();
  const res = await client.post('/api/auth/register', {
    name,
    email,
    password,
    confirmPassword: password
  });
  return { client, res, user: res.body?.data?.user };
}

module.exports = {
  app,
  createCsrfAgent,
  registerAndLoginUser,
  extractCookieValue
};
