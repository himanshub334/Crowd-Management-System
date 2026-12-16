import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { Store, SITES } from './store.js';
import { Simulator } from './sim.js';
import { createApp } from './app.js';

const onVercel = Boolean(process.env.VERCEL);
const isProd = process.env.NODE_ENV === 'production' || onVercel;

if (isProd && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in production (and DEMO_PASSWORD should be changed).');
}

const config = {
  port: Number(process.env.PORT) || 4000,
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  demoEmail: process.env.DEMO_EMAIL || 'admin@demo.com',
  demoPassword: process.env.DEMO_PASSWORD || 'password123',
  corsOrigin: process.env.CORS_ORIGIN || '',
  tzOffsetMin: Number(process.env.VENUE_TZ_OFFSET_MIN ?? 330),
};

const stores = SITES.map((site) => new Store(config.tzOffsetMin, site));
const sim = new Simulator(stores);
const app = createApp({ stores, config, sim });

if (!onVercel) {
  // Serve the built frontend if present (single-process mode)
  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.get(/^(?!\/(api|socket\.io)).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  const server = http.createServer(app);
  const io = new Server(server, {
    cors: { origin: config.corsOrigin ? config.corsOrigin.split(',') : true },
    transports: ['websocket', 'polling'],
  });
  io.use((socket, next) => {
    try {
      socket.data.user = jwt.verify(socket.handshake.auth?.token, config.jwtSecret);
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });
  io.on('connection', (socket) => sim.allLive().forEach((l) => socket.emit('live_occupancy', l)));

  setInterval(() => {
    for (const { alert, live } of sim.advance()) {
      io.emit('alert', alert);
      io.emit('live_occupancy', live);
    }
  }, 1000);

  server.listen(config.port, () => {
    console.log(`Crowd Management API + Socket.IO listening on :${config.port}`);
    console.log(`Demo login -> ${config.demoEmail} / ${config.demoPassword}`);
  });
}

// Vercel's Express runtime uses the default export as the request handler.
export default app;
