import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';

const base = 'http://127.0.0.1:54321';
const key = process.env.SOCAL_LOCAL_SUPABASE_KEY;
const adminKey = process.env.SOCAL_LOCAL_SUPABASE_ADMIN_KEY;
assert.ok(key, 'Set SOCAL_LOCAL_SUPABASE_KEY to the local publishable key.');

async function request(path, { token, method = 'POST', body, apiKey = key } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      apikey: apiKey,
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

test('Places functions require authentication and validate their request parameters', async () => {
  const session = await signUp();
  for (const name of ['places-autocomplete', 'places-details']) {
    const path = `/functions/v1/${name}`;
    checkStatus(await request(path, { body: {} }), 401);
    checkStatus(await request(path, { token: session.access_token, body: {} }), 400);
    checkStatus(await request(path, { token: session.access_token, method: 'GET' }), 405);
  }
});

test('live Google Places autocomplete and details', { skip: process.env.SOCAL_TEST_LIVE_PLACES !== '1' }, async () => {
  const session = await signUp();
  const predictions = checkStatus(await request('/functions/v1/places-autocomplete', {
    token: session.access_token, body: { input: 'UCLA Royce Hall Los Angeles' },
  }), 200);
  assert.ok(Array.isArray(predictions) && predictions.length > 0);
  assert.equal(typeof predictions[0].place_id, 'string');
  const details = checkStatus(await request('/functions/v1/places-details', {
    token: session.access_token, body: { placeId: predictions[0].place_id },
  }), 200);
  assert.equal(typeof details.name, 'string');
  assert.equal(typeof details.formatted_address, 'string');
});

test('account deletion is self-only and cascades to app data and all sessions', async () => {
  assert.ok(adminKey, 'Set SOCAL_LOCAL_SUPABASE_ADMIN_KEY to the local secret key.');
  const target = await signUp();
  const other = await signUp();
  const secondSession = await signIn(target.email);
  const path = '/functions/v1/delete-account';
  checkStatus(await request(path, { method: 'DELETE' }), 401);
  checkStatus(await request(path, { method: 'DELETE', token: other.access_token, body: { userId: target.user.id } }), 400);
  checkStatus(await request(path, { method: 'POST', token: target.access_token }), 405);

  checkStatus(await request('/rest/v1/user_calendar_preferences', {
    token: target.access_token,
    body: { id: target.user.id, google_id: target.user.user_metadata.provider_id, groups: [] },
  }), 201);
  checkStatus(await request('/functions/v1/update-google-token', {
    token: target.access_token, body: { refreshToken: 'synthetic-deletion-test' },
  }), 200);

  const tables = [['user_info', 'id'], ['user_calendar_preferences', 'id'], ['google_credentials', 'user_id']];
  async function countRows(table, column) {
    const rows = checkStatus(await request(`/rest/v1/${table}?select=${column}&${column}=eq.${target.user.id}`, {
      method: 'GET', apiKey: adminKey,
    }), 200);
    return rows.length;
  }
  for (const [table, column] of tables) assert.equal(await countRows(table, column), 1, table);

  checkStatus(await request(path, { method: 'DELETE', token: target.access_token }), 200);

  for (const [table, column] of tables) assert.equal(await countRows(table, column), 0, table);
  for (const session of [target, secondSession]) {
    const rejected = await request('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: session.refresh_token } });
    assert.ok(rejected.status >= 400 && rejected.status < 500);
  }
  const survivor = await refresh(other);
  assert.equal(survivor.user.id, other.user.id);
});
