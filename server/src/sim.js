// Live-movement simulator. Works in two hosting modes:
//  - long-running server: a timer calls advance() and pushes events over Socket.IO
//  - serverless (Vercel): there is no timer, so advance() "catches up" lazily on each /api/live request
export class Simulator {
  constructor(stores) {
    this.stores = stores;
    this.seq = 0;
    this.alerts = []; // ring buffer, oldest first
    const now = Date.now();
    this.next = new Map(stores.map((s, i) => [s.site.id, now + 1000 + i * 700]));
  }

  livePayload(store, ts = Date.now()) {
    return {
      siteId: store.site.id, site: store.site.name, zone: store.site.zone,
      count: store.liveCount(), capacity: store.capacity, timestamp: ts,
    };
  }

  allLive() { return this.stores.map((s) => this.livePayload(s)); }

  step(store, t) {
    const bias = store.rate(t) / (3 * store.site.scale);
    const isEntry = Math.random() < Math.min(0.8, Math.max(0.3, 0.35 + bias * 0.3));
    const v = isEntry ? store.enter(t) : store.leave(t);
    if (!v) return null;
    const live = this.livePayload(store, t);
    const r = live.count / store.capacity;
    const alert = {
      id: `${store.site.id}-${v.id}-${isEntry ? 'in' : 'out'}`,
      seq: ++this.seq,
      siteId: store.site.id,
      action: isEntry ? 'entry' : 'exit',
      visitor: v.name,
      zone: store.site.zone,
      site: store.site.name,
      severity: r >= 0.9 ? 'critical' : r >= 0.7 ? 'warning' : 'info',
      timestamp: t,
    };
    this.alerts.push(alert);
    if (this.alerts.length > 300) this.alerts.shift();
    return { alert, live };
  }

  advance(now = Date.now()) {
    const events = [];
    for (const store of this.stores) {
      let t = this.next.get(store.site.id);
      if (now - t > 60_000) t = now - 20_000; // idle for a while: only replay the last 20s
      while (t <= now) {
        const ev = this.step(store, t);
        if (ev) events.push(ev);
        t += 2000 + Math.random() * 3000;
      }
      this.next.set(store.site.id, t);
    }
    return events;
  }

  alertsSince(seq, limit = 100) {
    return this.alerts.filter((a) => a.seq > seq).slice(-limit);
  }
}
