import test from 'node:test';
import assert from 'node:assert/strict';
import { Store, SITES } from '../src/store.js';
import { createApp } from '../src/app.js';
import { Simulator } from '../src/sim.js';

const config = { jwtSecret: 't', demoEmail: 'a@b.c', demoPassword: 'pw', corsOrigin: '' };
const stores = SITES.map((s) => new Store(330, s));
const store = stores[0];
const sim = new Simulator(stores);
const app = createApp({ stores, config, sim });
let base, srv, token;

test.before(async () => {
  srv = app.listen(0);
  base = `http://127.0.0.1:${srv.address().port}`;
});
test.after(() => srv.close());

const post = (p, body, tok) =>
  fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: JSON.stringify(body) });

const dayStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };

test('rejects bad login and accepts good one', async () => {
  assert.equal((await post('/api/auth/login', { email: 'a@b.c', password: 'no' })).status, 401);
  const r = await post('/api/auth/login', { email: 'a@b.c', password: 'pw' });
  assert.equal(r.status, 200);
  token = (await r.json()).token;
  assert.ok(token);
});

test('analytics require auth', async () => {
  assert.equal((await post('/api/analytics/footfall', { fromUtc: 1, toUtc: 2 })).status, 401);
});

test('summary + charts + entries', async () => {
  const body = { fromUtc: dayStart(), toUtc: Date.now() };
  const ff = await (await post('/api/analytics/footfall', body, token)).json();
  assert.ok(ff.footfall > 0);
  const dw = await (await post('/api/analytics/dwell', body, token)).json();
  assert.ok(dw.avgDwellMinutes > 0);
  const oc = await (await post('/api/analytics/occupancy', body, token)).json();
  assert.ok(oc.points.length > 0 && oc.live >= 0);
  const de = await (await post('/api/analytics/demographics', body, token)).json();
  assert.equal(de.male + de.female, ff.footfall);
  const en = await (await post('/api/analytics/entry-exit', { ...body, page: 2, pageSize: 5 }, token)).json();
  assert.equal(en.records.length, 5);
  assert.equal(en.total, ff.footfall);
  const inside = await (await post('/api/analytics/entry-exit', { ...body, insideOnly: true, pageSize: 100 }, token)).json();
  assert.ok(inside.records.every((r) => r.exitTime === null));
});

test('compares against caller-supplied window', async () => {
  const DAY = 86400000, now = Date.now(), from = dayStart();
  const r = await (await post('/api/analytics/footfall', { fromUtc: from, toUtc: now, compareFromUtc: from - DAY, compareToUtc: now - DAY }, token)).json();
  assert.equal(r.previousFootfall, store.footfall(from - DAY, now - DAY));
});

test('lists sites and scopes data per site', async () => {
  const get = await fetch(base + '/api/sites', { headers: { authorization: `Bearer ${token}` } });
  const { sites } = await get.json();
  assert.equal(sites.length, SITES.length);
  const body = { fromUtc: dayStart(), toUtc: Date.now() };
  const a = await (await post('/api/analytics/footfall', { ...body, siteId: 'city-centre' }, token)).json();
  const b = await (await post('/api/analytics/footfall', { ...body, siteId: 'orion-plaza' }, token)).json();
  assert.notEqual(a.footfall, b.footfall);
  assert.equal((await post('/api/analytics/footfall', { ...body, siteId: 'nope' }, token)).status, 404);
});

test('polling live endpoint returns occupancy and incremental alerts', async () => {
  const get = (q = '') => fetch(base + '/api/live' + q, { headers: { authorization: `Bearer ${token}` } }).then((r) => r.json());
  const first = await get();
  assert.equal(first.live.length, SITES.length);
  await new Promise((r) => setTimeout(r, 50));
  sim.next.forEach((_v, k) => sim.next.set(k, Date.now() - 15000)); // force catch-up
  const next = await get(`?since=${first.seq}`);
  assert.ok(next.alerts.length > 0 && next.seq > first.seq);
  assert.ok(next.alerts.every((a) => a.seq > first.seq));
});

test('validates range', async () => {
  assert.equal((await post('/api/analytics/dwell', { fromUtc: 5, toUtc: 1 }, token)).status, 400);
});
