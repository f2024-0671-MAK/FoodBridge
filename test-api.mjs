// Run against an isolated stack. Successful tests intentionally create sample data.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { Script } from 'node:vm';

const base = 'http://127.0.0.1:' + Number(process.env.TEST_PORT || 3000);
const key = randomUUID();
const donor = { name: 'Demo donor', email: key + '@example.test', password: randomUUID() };
const agent = { name: 'Demo courier', email: 'agent-' + donor.email, password: randomUUID() };
let user, courier, id;

// Keep passwords, response bodies and tokens out of the CI log.
async function api(path, { body, token, method, status = 200, success = true } = {}) {
  const response = await fetch(base + '/api/' + path, {
    method: method || (body ? 'POST' : 'GET'), signal: AbortSignal.timeout(8000),
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: body && JSON.stringify(body)
  });
  assert.equal(response.status, status, path);
  const data = await response.json();
  assert.equal(data.success, success, path);
  return data;
}

test('home page, static assets, health, schema and metrics', async () => {
  for (const path of ['/', '/js/config.js', '/location/']) {
    const res = await fetch(base + path, { signal: AbortSignal.timeout(5000) });
    assert.equal(res.status, 200);
    assert.ok((await res.text()).length > 100);
  }
  assert.equal((await api('health')).status, 'ok');
  assert.equal((await api('ready')).database, 'ready');
  const metrics = await (await fetch(base + '/metrics')).text();
  assert.match(metrics, /foodbridge_http_requests_total [1-9]\d*/);
  const dashboard = await fetch(base + '/status.html', { signal: AbortSignal.timeout(5000) });
  assert.equal(dashboard.status, 200);
  const script = (await dashboard.text()).match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(script, 'Missing status page script');
  new Script(script[1], { filename: 'status.html' });
});

test('invalid registration is rejected', async () => {
  await api('signup', { body: { ...donor, email: 'invalid' }, success: false });
});
test('register a donor and reject a duplicate', async () => {
  await api('signup', { body: donor });
  await api('signup', { body: donor, success: false });
});
test('reject a wrong password and log in the donor', async () => {
  await api('login', { body: { ...donor, password: randomUUID() }, success: false });
  user = await api('login', { body: donor });
  assert.ok(user.token && user.userId && user.name === donor.name);
});
test('require authentication and enforce role boundaries', async () => {
  await api('donations/user/' + user.userId, { status: 401, success: false });
  await api('admin/users', { token: user.token, status: 403, success: false });
});
test('reject an incomplete donation', async () => {
  await api('donate', { body: { food_name: 'Rice' }, success: false });
});
test('save a donation and read it back as the donor', async () => {
  const donation = { user_id: user.userId, food_name: 'Rice', quantity: '2 boxes',
    pickup_address: 'Demo kitchen', donor_name: donor.name };
  id = (await api('donate', { body: donation, token: user.token })).donationId;
  assert.ok(Number.isInteger(id) && id > 0);
  const result = await api('donations/user/' + user.userId, { token: user.token });
  assert.ok(result.donations.some(d => d.id === id && d.status === 'Pending'));
});
test('a courier can find the pending donation', async () => {
  await api('delivery/signup', { body: agent });
  courier = await api('delivery/login', { body: agent });
  assert.ok(courier.token && courier.agentId);
  const board = await api('delivery/available', { token: courier.token });
  assert.ok(board.donations.some(d => d.id === id));
});
test('accept an order once and remove it from available work', async () => {
  const accept = { method: 'PUT', token: courier.token, body: { agentName: agent.name } };
  await api('delivery/accept/' + id, accept);
  await api('delivery/accept/' + id, { ...accept, success: false });
  const board = await api('delivery/available', { token: courier.token });
  assert.ok(!board.donations.some(d => d.id === id));
});
test('track pickup and delivery from the donor side', async () => {
  for (const status of ['Picked Up', 'Delivered']) {
    await api('delivery/donation/' + id, { method: 'PUT', token: courier.token, body: { status } });
    assert.equal((await api('donation/' + id)).donation.status, status);
  }
});
test('validate and save a contact message', async () => {
  const body = { name: donor.name, email: donor.email, message: 'Test pickup' };
  await api('contact', { body: { ...body, message: '' }, success: false });
  await api('contact', { body });
});
test('unknown API route returns a JSON 404', async () => {
  await api('no-such-endpoint', { status: 404, success: false });
});
