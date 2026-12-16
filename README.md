# Crowd Management System

Full-stack implementation of the problem statement: **React + TypeScript (Vite)** frontend and a **Node/Express + Socket.IO** backend.

| Screen | What it does |
|---|---|
| Login | Email + password (show/hide toggle), inline error on failure, redirect to dashboard |
| Mall selector | Switch between 4 malls; every number, chart, alert and table follows the selected mall (choice is remembered) |
| Light / dark mode | Toggle in the sidebar and on the login page; remembered, defaults to system setting |
| Overview | Live occupancy (via socket), today's footfall, avg dwell time with "vs yesterday" deltas; occupancy timeline; male-vs-female timeline; gender pie; live alert feed |
| Crowd Entries | Paginated entry/exit table (name, gender, entry, exit, dwell), search, date range, "still inside" filter |

## Run it

```bash
npm run install:all
npm run dev          # API on :4000, web on :5173  -> open http://localhost:5173
```
Demo login: `admin@demo.com` / `password123` (override via `server/.env.example` variables).

Single-process production mode (server also serves the built UI): `npm start` -> http://localhost:4000

Tests: `npm test --prefix server`

## Backend (`server/`)
Implements the endpoints from the document, all `POST`, JSON, Bearer-token protected except login:

- `GET /api/sites` lists malls; every analytics call takes an optional `siteId` (default: first mall)
- `/api/auth/login` · `/api/analytics/dwell` · `/footfall` · `/occupancy` · `/demographics` · `/entry-exit`
- Socket.IO events `alert` (entry/exit, zone, site, severity) and `live_occupancy` (zone count), token-authenticated.
- Seeded 72h of visitor history plus a live simulator that emits a movement every 2-5 s.

## Using the real Kloudspot backend
The Swagger/Figma links were not reachable when this was built, so **request/response field names are assumptions**. They are isolated in
`client/src/api/endpoints.ts` and `client/src/api/types.ts` (adjust to match Swagger; the Figma comments hold the cURLs).
Then set `client/.env`:
```
VITE_API_BASE_URL=https://hiring-dev.internal.kloudspot.com
VITE_SOCKET_URL=<socket server url>
```
If the real API doesn't send CORS headers for your origin, keep using the Vite proxy (`VITE_DEV_API`).

## Deploy on Vercel (one project, two services)

The root `vercel.json` defines two services behind one domain: `client` (Vite UI, served at `/`) and `cms-api` (Express, served at `/api/*`). Because the client calls `/api/...` on its own origin, no URLs, CORS or bindings are needed.

1. Push the repo, then Vercel > Add New > Project > import it (framework preset: **Services**).
2. Set environment variables on the project: `JWT_SECRET` (long random string, **required**, the API refuses to start without it) and `DEMO_PASSWORD`. Optionally `DEMO_EMAIL`, `VENUE_TZ_OFFSET_MIN`.
3. Deploy. Local equivalent: `vercel dev`.

**Live updates on Vercel:** serverless functions cannot hold WebSocket connections, so the UI automatically falls back to polling `GET /api/live` every 4 s (the "Live" pill stays green). The simulator state lives in each function instance's memory, so after a cold start the live counts can differ slightly between instances. That is a limitation of the demo data source, not the UI; a real backend would be the source of truth.

**Want true Socket.IO?** Host the API on a long-running server instead (`render.yaml` included), then set `VITE_API_BASE_URL`, `VITE_SOCKET_URL` on the frontend and `CORS_ORIGIN` on the API.

## Notes
- Tokens live in `sessionStorage`, only sent in the `Authorization` header, never logged; a 401 logs the user out.
- Stale requests are aborted; aggregates refresh every 60 s, live occupancy and alerts come from the socket (no polling).
- Deploy the `client/dist` folder to Netlify/Vercel/etc. (set the env vars above and add an SPA rewrite to `index.html`).
# Crowd-Management-System
