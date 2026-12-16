import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';

const MAX_RANGE_MS = 31 * 24 * 3600_000;

export function createApp({ stores, config, sim }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '50kb' }));
  const origins = config.corsOrigin ? config.corsOrigin.split(',').map((s) => s.trim()) : true;
  app.use(cors({ origin: origins }));

  // --- tiny in-memory login throttle (5 failures / minute / IP) ---
  const fails = new Map();
  const throttled = (ip) => {
    const now = Date.now();
    const list = (fails.get(ip) || []).filter((t) => now - t < 60_000);
    fails.set(ip, list);
    return list.length >= 5;
  };

  app.post('/api/auth/login', (req, res) => {
    const ip = req.ip;
    if (throttled(ip)) return res.status(429).json({ message: 'Too many attempts. Try again in a minute.' });
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }
    if (email.trim().toLowerCase() !== config.demoEmail.toLowerCase() || password !== config.demoPassword) {
      fails.get(ip).push(Date.now());
      return res.status(401).json({ message: 'Invalid email or password.' });
    }
    const user = { email: config.demoEmail, name: 'Operations Admin', tenant: 'City Centre Mall' };
    const token = jwt.sign(user, config.jwtSecret, { expiresIn: '8h' });
    res.json({ token, user });
  });

  const auth = (req, res, next) => {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : null;
    try {
      req.user = jwt.verify(token, config.jwtSecret);
      next();
    } catch {
      res.status(401).json({ message: 'Authentication required.' });
    }
  };

  // Parse + validate { fromUtc, toUtc } (epoch ms)
  const range = (req, res, next) => {
    const from = Number(req.body?.fromUtc);
    const to = Number(req.body?.toUtc);
    if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to || to - from > MAX_RANGE_MS) {
      return res.status(400).json({ message: 'fromUtc and toUtc must be epoch milliseconds with fromUtc < toUtc (max 31 days).' });
    }
    // Comparison window: caller-supplied (e.g. same period yesterday), else the immediately preceding window.
    const cf = Number(req.body?.compareFromUtc), ct = Number(req.body?.compareToUtc);
    const hasCmp = Number.isFinite(cf) && Number.isFinite(ct) && cf < ct;
    req.range = { from, to, prevFrom: hasCmp ? cf : from - (to - from), prevTo: hasCmp ? ct : from };
    next();
  };

  const change = (cur, prev) => (prev === 0 ? null : Math.round(((cur - prev) / prev) * 1000) / 10);

  const api = express.Router();
  api.use(auth);

  // Resolve the mall (site) for analytics calls; body.siteId, default = first site.
  const site = (req, res, next) => {
    const id = req.body?.siteId || stores[0].site.id;
    const store = stores.find((s) => s.site.id === id);
    if (!store) return res.status(404).json({ message: `Unknown siteId "${id}".` });
    req.store = store;
    next();
  };

  // Polling transport for live data (used where WebSockets are unavailable, e.g. Vercel functions)
  api.get('/live', (req, res) => {
    sim.advance();
    const since = Number(req.query.since);
    const alerts = Number.isFinite(since) ? sim.alertsSince(since) : sim.alerts.slice(-15);
    res.json({ live: sim.allLive(), alerts, seq: sim.seq });
  });

  api.get('/sites', (_req, res) => {
    res.json({
      sites: stores.map((s) => ({
        id: s.site.id, name: s.site.name, city: s.site.city, zone: s.site.zone,
        capacity: s.capacity, live: s.liveCount(),
      })),
    });
  });

  api.post('/analytics/footfall', site, range, (req, res) => {
    const { from, to, prevFrom, prevTo } = req.range;
    const footfall = req.store.footfall(from, to);
    const previous = req.store.footfall(prevFrom, prevTo);
    res.json({ footfall, previousFootfall: previous, changePercent: change(footfall, previous) });
  });

  api.post('/analytics/dwell', site, range, (req, res) => {
    const { from, to, prevFrom, prevTo } = req.range;
    const avg = req.store.avgDwell(from, to);
    const prev = req.store.avgDwell(prevFrom, prevTo);
    res.json({ avgDwellMinutes: avg, previousAvgDwellMinutes: prev, changePercent: change(avg, prev) });
  });

  api.post('/analytics/occupancy', site, range, (req, res) => {
    const { from, to, prevTo } = req.range;
    const bucketMinutes = Math.min(Math.max(Number(req.body.bucketMinutes) || 30, 5), 1440);
    const points = req.store.buckets(from, to, bucketMinutes).map((t) => ({ time: t, count: req.store.occupancyAt(t) }));
    const live = req.store.liveCount();
    const prevAtSame = req.store.occupancyAt(prevTo);
    res.json({
      live,
      capacity: req.store.capacity,
      previousLive: prevAtSame,
      changePercent: change(live, prevAtSame),
      points,
    });
  });

  api.post('/analytics/demographics', site, range, (req, res) => {
    const { from, to } = req.range;
    const bucketMinutes = Math.min(Math.max(Number(req.body.bucketMinutes) || 30, 5), 1440);
    const totals = req.store.genderTotals(from, to);
    const points = req.store.buckets(from, to, bucketMinutes).map((t) => ({
      time: t,
      male: req.store.occupancyAt(t, 'Male'),
      female: req.store.occupancyAt(t, 'Female'),
    }));
    res.json({ ...totals, points });
  });

  api.post('/analytics/entry-exit', site, range, (req, res) => {
    const page = Math.max(1, parseInt(req.body.page, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(req.body.pageSize, 10) || 10));
    const { from, to } = req.range;
    const { total, records } = req.store.entries({
      from, to, page, pageSize,
      insideOnly: req.body.insideOnly === true,
      search: typeof req.body.search === 'string' ? req.body.search.slice(0, 60) : '',
    });
    res.json({ page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)), records });
  });

  app.use('/api', api);
  app.get('/healthz', (_req, res) => res.json({ ok: true }));
  return app;
}
