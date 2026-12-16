// In-memory visitor store with deterministic seeded history + live simulation.
const FEMALE = ['Ananya', 'Diya', 'Isha', 'Kavya', 'Meera', 'Naina', 'Priya', 'Riya', 'Saanvi', 'Sneha', 'Tara', 'Zoya', 'Anika', 'Pooja'];
const MALE = ['Aarav', 'Aditya', 'Arjun', 'Dev', 'Ishaan', 'Karan', 'Manav', 'Neil', 'Rohan', 'Rahul', 'Sahil', 'Vihaan', 'Yash', 'Kabir', 'Vikram', 'Nikhil'];
const LAST = ['Sharma', 'Verma', 'Patel', 'Iyer', 'Nair', 'Gupta', 'Mehta', 'Reddy', 'Khan', 'Singh', 'Joshi', 'Kulkarni', 'Deshmukh', 'Bose', 'Das'];

export const SITES = [
  { id: 'city-centre', name: 'City Centre Mall', city: 'Nagpur', zone: 'Main Atrium', capacity: 300, scale: 1.0, seed: 20260101 },
  { id: 'orion-plaza', name: 'Orion Plaza', city: 'Mumbai', zone: 'Central Court', capacity: 450, scale: 1.5, seed: 777 },
  { id: 'lakeview', name: 'Lakeview Galleria', city: 'Pune', zone: 'Ground Floor', capacity: 200, scale: 0.7, seed: 4242 },
  { id: 'riverside', name: 'Riverside Mall', city: 'Delhi', zone: 'Food Court', capacity: 350, scale: 1.2, seed: 91 },
];

const MIN = 60_000;
const HOUR = 60 * MIN;

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (arr, r) => arr[Math.floor(r() * arr.length)];

function poisson(lambda, r) {
  const L = Math.exp(-lambda);
  let k = 0, p = 1;
  do { k++; p *= r(); } while (p > L);
  return k - 1;
}

function dwellMs(r) {
  const minutes = Math.min(240, 8 + -Math.log(1 - r()) * 35);
  return Math.round(minutes * MIN);
}

function newPerson(r) {
  const gender = r() < 0.52 ? 'Male' : 'Female';
  const first = gender === 'Male' ? pick(MALE, r) : pick(FEMALE, r);
  return { name: `${first} ${pick(LAST, r)}`, gender };
}

export class Store {
  constructor(tzOffsetMin = 330, site = SITES[0], now = Date.now()) {
    this.site = site;
    this.capacity = site.capacity;
    this.rand = mulberry32(site.seed);
    this.tz = tzOffsetMin * MIN;
    this.visitors = []; // sorted by entry asc
    this.nextId = 1;
    this.seed(now);
  }

  localHour(ms) {
    return (((ms + this.tz) % (24 * HOUR)) + 24 * HOUR) % (24 * HOUR) / HOUR;
  }

  // Arrivals per minute at a given moment: low overnight, peaks at lunch and evening.
  rate(ms) {
    const h = this.localHour(ms);
    const bump = (c, w) => Math.exp(-((h - c) ** 2) / (2 * w * w));
    return this.site.scale * (0.15 + 2.6 * bump(13, 1.8) + 3.2 * bump(18.5, 1.8) + 1.2 * bump(10.5, 1.2));
  }

  seed(now) {
    // Day-aligned start => identical history on every instance/cold start (important when serverless)
    const start = Math.floor((now - 72 * HOUR) / (24 * HOUR)) * 24 * HOUR;
    for (let t = start; t <= now; t += MIN) {
      const n = poisson(this.rate(t), this.rand);
      for (let i = 0; i < n; i++) {
        const entry = t + Math.floor(this.rand() * MIN);
        if (entry > now) continue;
        const exit = entry + dwellMs(this.rand);
        this.visitors.push({ id: this.nextId++, ...newPerson(this.rand), entry, exit: exit > now ? null : exit });
      }
    }
    this.visitors.sort((a, b) => a.entry - b.entry);
  }

  inside() { return this.visitors.filter((v) => v.exit === null); }
  liveCount() { return this.inside().length; }

  enter(now = Date.now()) {
    const v = { id: this.nextId++, ...newPerson(this.rand), entry: now, exit: null };
    this.visitors.push(v);
    return v;
  }

  leave(now = Date.now()) {
    const inside = this.inside();
    if (!inside.length) return null;
    const v = pick(inside, this.rand);
    v.exit = now;
    return v;
  }

  occupancyAt(t, gender) {
    let c = 0;
    for (const v of this.visitors) {
      if (v.entry > t) break;
      if ((v.exit === null || v.exit > t) && (!gender || v.gender === gender)) c++;
    }
    return c;
  }

  buckets(from, to, bucketMin, now = Date.now()) {
    const step = bucketMin * MIN;
    const out = [];
    const end = Math.min(to, now);
    for (let t = Math.ceil(from / step) * step; t <= end; t += step) out.push(t);
    if (out.length === 0 || out[out.length - 1] < end - step / 2) out.push(end);
    return out;
  }

  footfall(from, to) {
    return this.visitors.filter((v) => v.entry >= from && v.entry <= to).length;
  }

  avgDwell(from, to, now = Date.now()) {
    const done = this.visitors.filter((v) => v.entry >= from && v.entry <= to && v.exit !== null);
    if (!done.length) return 0;
    const total = done.reduce((s, v) => s + (v.exit - v.entry), 0);
    return Math.round((total / done.length / MIN) * 10) / 10;
  }

  genderTotals(from, to) {
    let male = 0, female = 0;
    for (const v of this.visitors) {
      if (v.entry < from || v.entry > to) continue;
      v.gender === 'Male' ? male++ : female++;
    }
    return { male, female };
  }

  entries({ from, to, page, pageSize, insideOnly, search }, now = Date.now()) {
    const q = (search || '').trim().toLowerCase();
    const list = [];
    for (let i = this.visitors.length - 1; i >= 0; i--) {
      const v = this.visitors[i];
      if (v.entry > to) continue;
      if (v.entry < from) break;
      if (insideOnly && v.exit !== null) continue;
      if (q && !v.name.toLowerCase().includes(q)) continue;
      list.push(v);
    }
    const total = list.length;
    const slice = list.slice((page - 1) * pageSize, page * pageSize);
    return {
      total,
      records: slice.map((v) => ({
        id: v.id,
        name: v.name,
        gender: v.gender,
        entryTime: v.entry,
        exitTime: v.exit,
        dwellMinutes: Math.round((((v.exit ?? now) - v.entry) / MIN) * 10) / 10,
        status: v.exit === null ? 'inside' : 'exited',
      })),
    };
  }
}
