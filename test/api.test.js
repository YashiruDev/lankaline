const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../server/app');

let server, base, tripId, detail;
const tomorrow = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(new Date(Date.now() + 36 * 3600e3));
const call = (path, opts = {}) => fetch(base + path, { ...opts, headers: { 'content-type': 'application/json', ...(opts.headers || {}) }, body: opts.body && JSON.stringify(opts.body) }).then(async (r) => ({ status: r.status, body: await r.json() }));
const book = (over = {}) => call('/api/bookings', { method: 'POST', body: { tripId, seats: ['4C'], name: 'Kasun Perera', phone: '0771234567', boarding: 'Kadawatha', drop: 'Peradeniya', ...over } });

before(async () => {
  const app = createApp({ dbFile: ':memory:', adminKey: 'secret' });
  server = app.listen(0); base = 'http://localhost:' + server.address().port;
  const r = await call(`/api/trips?from=Colombo&to=Kandy&date=${tomorrow}`);
  tripId = r.body[0].tripId; detail = r.body;
});
after(() => server.close());

test('search lists the 3 buses with fares', () => {
  assert.equal(detail.length, 3);
  assert.ok(detail.every((t) => t.fare > 0 && t.seatsLeft === t.seatsTotal));
  assert.deepEqual(detail.map((t) => t.seatsTotal), [51, 51, 53]);
});
test('popular routes list a from-price and bus tags are returned', async () => {
  const r = await call('/api/popular');
  assert.ok(r.body.length >= 5 && r.body.every((x) => x.fromFare > 0 && x.buses > 0));
  assert.ok(detail[0].tags.includes('AC'));
});
test('rejects bad searches', async () => {
  assert.equal((await call('/api/trips?from=Colombo&to=Colombo&date=' + tomorrow)).status, 400);
  assert.equal((await call('/api/trips?from=Colombo&to=Kandy&date=2020-01-01')).status, 400);
});
test('a booking takes the seat and the total is the server price', async () => {
  const r = await book();
  assert.equal(r.status, 201);
  assert.match(r.body.ref, /^LL-[0-9A-F]{6}$/);
  assert.equal(r.body.total, detail[0].fare);
  const t = await call('/api/trips/' + tripId);
  assert.equal(t.body.seats.find((s) => s.id === '4C').booked, true);
});
test('the same seat can never be booked twice', async () => {
  const r = await book({ name: 'Someone Else' });
  assert.equal(r.status, 409);
  assert.deepEqual(r.body.taken, ['4C']);
});
test('a failed multi-seat booking leaves nothing behind', async () => {
  const r = await book({ seats: ['5A', '4C'] });
  assert.equal(r.status, 409);
  const t = await call('/api/trips/' + tripId);
  assert.equal(t.body.seats.find((s) => s.id === '5A').booked, false);
});
test('input is validated', async () => {
  assert.equal((await book({ seats: ['1A', '1B', '1C', '1D', '2C', '3C'] })).status, 400);
  assert.equal((await book({ seats: ['99Z'] })).status, 400);
  assert.equal((await book({ phone: 'abc' })).status, 400);
  assert.equal((await book({ name: ' ' })).status, 400);
  assert.equal((await book({ boarding: 'Nowhere' })).status, 400);
});
test('ladies seats need confirmation', async () => {
  assert.equal((await book({ seats: ['2A'] })).status, 400);
  assert.equal((await book({ seats: ['2A'], ladiesConfirmed: true })).status, 201);
});
test('only the right phone number can look up or cancel', async () => {
  const b = (await book({ seats: ['6C'] })).body;
  assert.equal((await call(`/api/bookings/${b.ref}?phone=0700000000`)).status, 404);
  assert.equal((await call(`/api/bookings/${b.ref}/cancel`, { method: 'POST', body: { phone: '0700000000' } })).status, 404);
  const c = await call(`/api/bookings/${b.ref}/cancel`, { method: 'POST', body: { phone: '0771234567' } });
  assert.equal(c.body.status, 'cancelled');
  assert.equal((await book({ seats: ['6C'] })).status, 201, 'cancelled seat can be sold again');
});
test('admin needs the key', async () => {
  assert.equal((await call('/api/admin/bookings')).status, 401);
  const r = await call(`/api/admin/bookings?date=${tomorrow}`, { headers: { 'x-admin-key': 'secret' } });
  assert.equal(r.status, 200);
  assert.ok(r.body.length >= 3 && r.body[0].phone);
});
