import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';

const tempDbPath = path.join(os.tmpdir(), `gridlock-test-${Date.now()}.sqlite`);
process.env.SQLITE_PATH = tempDbPath;

import { getDb, initDatabase } from './db';
import { createApp } from './index';
import { predictionService } from './services/predictionService';

let server: http.Server;
let baseUrl = '';

before(async () => {
  await initDatabase();
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  predictionService.shutdown();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await getDb().close();
  fs.rmSync(tempDbPath, { force: true });
});

test('GET /api/health returns database and ML metadata', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.database.ok, true);
  assert.equal(body.mlModel.name, 'gridlock_delhi_ncr_xgb');
});

test('GET /api/traffic and /api/traffic/nearby return Delhi NCR segments', async () => {
  const res = await fetch(`${baseUrl}/api/traffic?q=Connaught`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(body.data.items.length >= 1);
  assert.equal(body.data.meta.isSimulated, true);

  const nearbyRes = await fetch(`${baseUrl}/api/traffic/nearby?lat=28.6315&lng=77.2167&radiusKm=12`);
  assert.equal(nearbyRes.status, 200);
  const nearbyBody = await nearbyRes.json();
  assert.ok(nearbyBody.data.items.length >= 3);
  assert.ok(typeof nearbyBody.data.items[0].distanceKm === 'number');
});

test('POST /api/predictions executes XGBoost inference and persists prediction', async () => {
  const res = await fetch(`${baseUrl}/api/predictions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      originName: 'Connaught Place',
      originLat: 28.6315,
      originLng: 77.2167,
      destinationName: 'Cyber City Gurugram',
      destinationLat: 28.4950,
      destinationLng: 77.0895,
      departureTime: '2026-11-26T09:30:00+05:30',
    }),
  });
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.ok(body.data.id);
  assert.ok(body.data.horizons.length === 4);
  assert.ok(['low', 'moderate', 'heavy', 'severe'].includes(body.data.predictedCategory));

  const getRes = await fetch(`${baseUrl}/api/predictions/${body.data.id}`);
  assert.equal(getRes.status, 200);
  const getBody = await getRes.json();
  assert.equal(getBody.data.id, body.data.id);
});

test('POST /api/routes/compare returns evaluated route alternatives', async () => {
  const res = await fetch(`${baseUrl}/api/routes/compare`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      originName: 'ITO Crossing',
      originLat: 28.6289,
      originLng: 77.2414,
      destinationName: 'Noida Sector 18',
      destinationLat: 28.5708,
      destinationLng: 77.3261,
      departureTime: '2026-11-26T18:30:00+05:30',
      preference: 'fastest',
    }),
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(body.data.routes.length >= 1);
  assert.ok(body.data.routes[0].geometry.length >= 2);
});

test('POST /api/incidents validates input and persists new report', async () => {
  const badRes = await fetch(`${baseUrl}/api/incidents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: 'accident',
      title: 'ab',
      description: 'no',
      locationName: 'CP',
      latitude: 28.63,
      longitude: 77.21,
    }),
  });
  assert.equal(badRes.status, 400);

  const goodRes = await fetch(`${baseUrl}/api/incidents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: 'waterlogging',
      title: 'Test waterlogging near AIIMS loop',
      description: 'Verified integration test incident near AIIMS underpass.',
      locationName: 'AIIMS Flyover',
      latitude: 28.5672,
      longitude: 77.21,
      severity: 'high',
    }),
  });
  assert.equal(goodRes.status, 201);
  const body = await goodRes.json();
  assert.equal(body.data.isSample, false);
});

test('GET /api/analytics endpoints return overview, trends, and hotspots', async () => {
  const [ov, tr, hs] = await Promise.all([
    fetch(`${baseUrl}/api/analytics/overview`),
    fetch(`${baseUrl}/api/analytics/congestion`),
    fetch(`${baseUrl}/api/analytics/hotspots`),
  ]);
  assert.equal(ov.status, 200);
  assert.equal(tr.status, 200);
  assert.equal(hs.status, 200);
  const ovBody = await ov.json();
  const trBody = await tr.json();
  const hsBody = await hs.json();
  assert.ok(ovBody.data.overview.totalSegments === 20);
  assert.ok(trBody.data.byHour.length === 24);
  assert.ok(hsBody.data.hotspots.length >= 5);
});
