import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';

const base = 'http://127.0.0.1:54321';
const key = process.env.SOCAL_LOCAL_SUPABASE_KEY;
assert.ok(key, 'Set SOCAL_LOCAL_SUPABASE_KEY to the local publishable key.');

async function request(path, { token, method = 'POST', body } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      apikey: key,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'Content-Type': 'application/json',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const raw = await response.text();
  const data = raw && response.headers.get('content-type')?.includes('application/json') ? JSON.parse(raw) : raw || null;
  return { status: response.status, data };
}

function checkStatus(response, status) {
  assert.equal(response.status, status);
  return response.data;
}

const password = `Test-${randomUUID()}`;

async function signUp() {
  const id = randomUUID();
  const email = `${id}@example.test`;
  const data = checkStatus(await request('/auth/v1/signup', {
    body: { email, password, data: { provider_id: id, full_name: 'Test User', avatar_url: '' } },
  }), 200);
  return { email, ...data };
}

async function signIn(email) {
  return checkStatus(await request('/auth/v1/token?grant_type=password', {
    body: { email, password },
  }), 200);
}

async function refresh(session) {
  return checkStatus(await request('/auth/v1/token?grant_type=refresh_token', {
    body: { refresh_token: session.refresh_token },
  }), 200);
}

test('independent sessions survive a second login and local logout', async () => {
  let first = await signUp();
  let second = await signIn(first.email);
  assert.equal(first.user.id, second.user.id);
  assert.notEqual(first.refresh_token, second.refresh_token);
  first = await refresh(first);
  second = await refresh(second);
  checkStatus(await request('/auth/v1/logout?scope=local', { token: first.access_token }), 204);
  second = await refresh(second);
  const user = checkStatus(await request('/auth/v1/user', { method: 'GET', token: second.access_token }), 200);
  assert.equal(user.id, second.user.id);
  const rejected = await request('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: first.refresh_token } });
  assert.ok(rejected.status >= 400 && rejected.status < 500);
});

test('profiles are scoped to their owner and Google credentials are protected', async () => {
  const first = await signUp();
  const second = await signUp();
  const profiles = checkStatus(await request('/rest/v1/user_info?select=id', {
    method: 'GET', token: first.access_token,
  }), 200);
  assert.deepEqual(profiles, [{ id: first.user.id }]);
  const forbidden = await request('/rest/v1/google_credentials', {
    method: 'POST', token: first.access_token,
    body: { user_id: second.user.id, refresh_token: 'synthetic' },
  });
  assert.ok(forbidden.status >= 400 && forbidden.status < 500);
  const token = `synthetic-${randomUUID()}`;
  checkStatus(await request('/functions/v1/update-google-token', {
    token: first.access_token,
    body: { refreshToken: token, user_id: second.user.id },
  }), 200);
  for (const session of [first, second]) {
    const credentials = checkStatus(await request('/rest/v1/google_credentials?select=user_id', {
      method: 'GET', token: session.access_token,
    }), 200);
    assert.deepEqual(credentials, []);
  }
  checkStatus(await request('/functions/v1/google-access-token', {
    token: second.access_token,
    body: {},
  }), 404);
});

test('Edge Functions reject anonymous calls and invalid input before Google requests', async () => {
  const session = await signUp();
  for (const name of ['google-access-token', 'update-google-token', 'share-calendar', 'unshare-calendar', 'unsubscribe-calendar']) {
    const path = `/functions/v1/${name}`;
    const denied = await request(path, { body: {} });
    assert.equal(denied.status, 401, name);
    const invalid = await request(path, { token: session.access_token, body: {} });
    assert.equal(invalid.status, name === 'google-access-token' ? 404 : 400, name);
  }
});
