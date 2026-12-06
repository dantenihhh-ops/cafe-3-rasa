import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

test('protected routes reject existing sessions of disabled and deleted accounts', async () => {
  const call = async (path, method = 'GET', body, token) => {
    const response = await fetch('http://127.0.0.1:5010/api' + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body),
    });
    return { status: response.status, ...(await response.json()) };
  };
  const login = (username, password) => call('/auth/login', 'POST', { username, password });
  const adminLogin = await login('admin', 'admin123');
  assert.equal(adminLogin.status, 200);
  const admin = adminLogin.data.token;
  const password = randomUUID();
  const username = `lab-${randomUUID().slice(0, 12)}`;
  const created = await call('/users', 'POST', { username, password, fullName: 'Lab Session', role: 'KASIR' }, admin);
  assert.equal(created.status, 201);
  const path = `/users/${created.data.id}`;
  const tables = (token) => call('/tables', 'GET', undefined, token);
  let deleted = false;
  try {
    const session = await login(username, password);
    assert.equal(session.status, 200);
    assert.equal((await tables(session.data.token)).status, 200);
    assert.equal((await call(path, 'PATCH', { isActive: false }, admin)).status, 200);
    assert.equal((await tables(session.data.token)).status, 401, 'disabled account must lose API access');
    assert.equal((await call(path, 'PATCH', { isActive: true }, admin)).status, 200);
    const freshSession = await login(username, password);
    assert.equal(freshSession.status, 200);
    assert.equal((await tables(freshSession.data.token)).status, 200);
    assert.equal((await call(path, 'DELETE', undefined, admin)).status, 200);
    deleted = true;
    assert.equal((await tables(freshSession.data.token)).status, 401, 'deleted account must lose API access');
    assert.equal((await tables(admin)).status, 200);
  } finally {
    if (!deleted) assert.equal((await call(path, 'DELETE', undefined, admin)).status, 200);
  }
});
