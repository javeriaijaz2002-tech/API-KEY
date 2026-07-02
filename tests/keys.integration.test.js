const request = require('supertest');
const app = require('../src/app');
const pool = require('../src/db/pool');
const { _windows } = require('../src/middleware/rateLimit');

async function registerAndLogin(email = 'test@safecartkids.test') {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ email, password: 'supersecret123' });
  return res.body.token;
}

beforeEach(async () => {
  await pool.query('TRUNCATE api_key_usage_daily, api_keys, accounts CASCADE');
  _windows.clear();
});

afterAll(async () => {
  await pool.end();
});

describe('account auth', () => {
  it('registers and logs in an account', async () => {
    const token = await registerAndLogin();
    expect(token).toEqual(expect.any(String));

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'test@safecartkids.test', password: 'supersecret123' });
    expect(login.status).toBe(200);
    expect(login.body.token).toEqual(expect.any(String));
  });

  it('rejects duplicate registration', async () => {
    await registerAndLogin();
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'test@safecartkids.test', password: 'supersecret123' });
    expect(res.status).toBe(409);
  });

  it('rejects bad login credentials', async () => {
    await registerAndLogin();
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'test@safecartkids.test', password: 'wrongpassword' });
    expect(res.status).toBe(401);
  });
});

describe('API key lifecycle', () => {
  it('requires a session to create a key', async () => {
    const res = await request(app).post('/api/keys').send({ name: 'x' });
    expect(res.status).toBe(401);
  });

  it('creates a key and returns the plaintext exactly once', async () => {
    const token = await registerAndLogin();
    const res = await request(app)
      .post('/api/keys')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'My key', tier: 'developer', environment: 'test' });

    expect(res.status).toBe(201);
    expect(res.body.key.key).toMatch(/^sck_test_/);
    expect(res.body.key.tier).toBe('developer');
    expect(res.body.key.status).toBe('active');
  });

  it('defaults to free tier and test environment when unspecified', async () => {
    const token = await registerAndLogin();
    const res = await request(app)
      .post('/api/keys')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(res.body.key.tier).toBe('free');
    expect(res.body.key.environment).toBe('test');
  });

  it('rejects an invalid tier', async () => {
    const token = await registerAndLogin();
    const res = await request(app)
      .post('/api/keys')
      .set('Authorization', `Bearer ${token}`)
      .send({ tier: 'enterprise-plus' });
    expect(res.status).toBe(400);
  });

  it('lists keys without ever exposing the plaintext or hash', async () => {
    const token = await registerAndLogin();
    await request(app).post('/api/keys').set('Authorization', `Bearer ${token}`).send({});

    const res = await request(app).get('/api/keys').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.keys).toHaveLength(1);
    expect(res.body.keys[0].key).toBeUndefined();
    expect(res.body.keys[0].keyHash).toBeUndefined();
    expect(res.body.keys[0].keyPrefix).toMatch(/^sck_test_/);
  });

  it('scopes keys to the owning account only', async () => {
    const tokenA = await registerAndLogin('a@safecartkids.test');
    const tokenB = await registerAndLogin('b@safecartkids.test');
    await request(app).post('/api/keys').set('Authorization', `Bearer ${tokenA}`).send({});

    const res = await request(app).get('/api/keys').set('Authorization', `Bearer ${tokenB}`);
    expect(res.body.keys).toHaveLength(0);
  });

  it('authenticates a consumer request with a freshly created key', async () => {
    const token = await registerAndLogin();
    const created = await request(app)
      .post('/api/keys')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    const plaintext = created.body.key.key;

    const res = await request(app)
      .get('/api/v1/products')
      .set('Authorization', `Bearer ${plaintext}`);
    expect(res.status).toBe(200);
  });

  it('rejects an unknown or malformed key', async () => {
    const res = await request(app)
      .get('/api/v1/products')
      .set('Authorization', 'Bearer sck_test_doesnotexist');
    expect(res.status).toBe(401);
  });

  it('tracks last_used_at and request_count on use', async () => {
    const token = await registerAndLogin();
    const created = await request(app)
      .post('/api/keys')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    const plaintext = created.body.key.key;

    await request(app).get('/api/v1/products').set('Authorization', `Bearer ${plaintext}`);
    // Usage recording is fire-and-forget; give it a tick to land.
    await new Promise((r) => setTimeout(r, 50));

    const list = await request(app).get('/api/keys').set('Authorization', `Bearer ${token}`);
    expect(list.body.keys[0].requestCount).toBe(1);
    expect(list.body.keys[0].lastUsedAt).not.toBeNull();
  });

  it('revokes a key and rejects further use of it', async () => {
    const token = await registerAndLogin();
    const created = await request(app)
      .post('/api/keys')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    const { id, key: plaintext } = created.body.key;

    const revoke = await request(app)
      .post(`/api/keys/${id}/revoke`)
      .set('Authorization', `Bearer ${token}`);
    expect(revoke.status).toBe(200);
    expect(revoke.body.key.status).toBe('revoked');

    const useAfterRevoke = await request(app)
      .get('/api/v1/products')
      .set('Authorization', `Bearer ${plaintext}`);
    expect(useAfterRevoke.status).toBe(401);
  });

  it('404s revoking an already-revoked or unknown key', async () => {
    const token = await registerAndLogin();
    const created = await request(app)
      .post('/api/keys')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    const { id } = created.body.key;

    await request(app).post(`/api/keys/${id}/revoke`).set('Authorization', `Bearer ${token}`);
    const second = await request(app)
      .post(`/api/keys/${id}/revoke`)
      .set('Authorization', `Bearer ${token}`);
    expect(second.status).toBe(404);
  });

  it('rotates a key: old key stops working, new key works, audit trail preserved', async () => {
    const token = await registerAndLogin();
    const created = await request(app)
      .post('/api/keys')
      .set('Authorization', `Bearer ${token}`)
      .send({ tier: 'production' });
    const { id: oldId, key: oldPlaintext } = created.body.key;

    const rotated = await request(app)
      .post(`/api/keys/${oldId}/rotate`)
      .set('Authorization', `Bearer ${token}`);
    expect(rotated.status).toBe(201);
    const newPlaintext = rotated.body.key.key;
    expect(rotated.body.key.rotatedFromId).toBe(oldId);
    expect(rotated.body.key.tier).toBe('production');

    const oldUse = await request(app)
      .get('/api/v1/products')
      .set('Authorization', `Bearer ${oldPlaintext}`);
    expect(oldUse.status).toBe(401);

    const newUse = await request(app)
      .get('/api/v1/products')
      .set('Authorization', `Bearer ${newPlaintext}`);
    expect(newUse.status).toBe(200);
  });

  it('cannot revoke or rotate another account\'s key', async () => {
    const tokenA = await registerAndLogin('a2@safecartkids.test');
    const tokenB = await registerAndLogin('b2@safecartkids.test');
    const created = await request(app)
      .post('/api/keys')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({});
    const { id } = created.body.key;

    const revokeAttempt = await request(app)
      .post(`/api/keys/${id}/revoke`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(revokeAttempt.status).toBe(404);

    const rotateAttempt = await request(app)
      .post(`/api/keys/${id}/rotate`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(rotateAttempt.status).toBe(404);
  });
});

describe('rate limiting', () => {
  it('enforces the free tier per-minute limit', async () => {
    const token = await registerAndLogin();
    const created = await request(app)
      .post('/api/keys')
      .set('Authorization', `Bearer ${token}`)
      .send({ tier: 'free' });
    const plaintext = created.body.key.key;

    // Free tier allows 60 requests/minute; fire 61 to trip the limiter.
    let lastStatus;
    for (let i = 0; i < 61; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      const res = await request(app)
        .get('/api/v1/products')
        .set('Authorization', `Bearer ${plaintext}`);
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
  });
});
