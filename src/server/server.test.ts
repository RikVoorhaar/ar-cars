import { Database } from 'bun:sqlite';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { MAX_DRIVING, MOST_WAGONS, type CarRecord, type LiveMessage } from '../shared/api.ts';
import { timeOf } from '../shared/climate.ts';
import type { PlayHistory, Span } from '../shared/play.ts';
import { MAX_DEBUG_SCANS } from './debug-scans.ts';
import { inspectImage } from './images.ts';
import { createServer, type RunningServer, type ServerOptions } from './server.ts';

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const png = (width = 1024, height = 512) =>
  new Uint8Array(PNG.sync.write(new PNG({ width, height })));
const DRAWING = png();

/** Only the headers of a JPEG: an APP0 segment, a Huffman table and the frame header. */
function jpeg(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xe0,
    0,
    4,
    1,
    2,
    0xff,
    0xc4,
    0,
    3,
    9,
    0xff,
    0xff,
    0xc2,
    0,
    11,
    8,
    height >> 8,
    height & 255,
    width >> 8,
    width & 255,
    1,
    1,
    0x11,
    0,
    0xff,
    0xd9,
  ]);
}

let root: string;
let server: RunningServer;
let base: string;
const clients: WebSocket[] = [];

function start(options: Partial<ServerOptions> = {}) {
  server = createServer({
    port: 0,
    dataDir: join(root, 'data'),
    distDir: join(root, 'dist'),
    ...options,
  });
  base = `http://127.0.0.1:${server.port}`;
}
async function restart(options: Partial<ServerOptions> = {}) {
  await server.stop();
  start(options);
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'ar-cars-'));
  mkdirSync(join(root, 'dist/assets'), { recursive: true });
  mkdirSync(join(root, 'dist/print'));
  writeFileSync(join(root, 'dist/index.html'), '<title>town</title>');
  writeFileSync(join(root, 'dist/assets/app-abc123.js'), 'console.log(1)');
  writeFileSync(join(root, 'dist/print/car.pdf'), '%PDF-1.7');
  writeFileSync(join(root, 'secret.txt'), 'secret');
  start();
});
afterEach(async () => {
  for (const ws of clients.splice(0)) ws.close();
  await server.stop();
  rmSync(root, { recursive: true, force: true });
});

function upload(
  image: Uint8Array = DRAWING,
  vehicleType = 'car',
  headers: Record<string, string> = {},
) {
  const body = new FormData();
  body.set('vehicleType', vehicleType);
  body.set('drawing', new Blob([image as Uint8Array<ArrayBuffer>]), '../../evil.html');
  return fetch(`${base}/api/cars`, { method: 'POST', body, headers });
}
async function addCar(): Promise<CarRecord> {
  const response = await upload();
  expect(response.status).toBe(201);
  return (await response.json()) as CarRecord;
}
const listCars = async () => (await (await fetch(`${base}/api/cars`)).json()) as CarRecord[];
const setParked = (id: string, parked: unknown) =>
  fetch(`${base}/api/cars/${id}`, { method: 'PATCH', body: JSON.stringify({ parked }) });

/** Collects live messages; next() resolves with the following one. */
async function live() {
  const ws = new WebSocket(`${base.replace('http', 'ws')}/api/live`);
  clients.push(ws);
  const queue: LiveMessage[] = [];
  let wake = () => {};
  ws.onmessage = (event) => {
    queue.push(JSON.parse(String(event.data)));
    wake();
  };
  const next = async (): Promise<LiveMessage> => {
    while (queue.length === 0)
      await new Promise<void>((resolve) => {
        wake = resolve;
      });
    return queue.shift()!;
  };
  return { ws, next };
}

/** A request exactly as written: fetch would clean up paths and refuse some headers. */
function raw(lines: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    let text = '';
    const socket = connect(server.port, '127.0.0.1', () =>
      socket.write([...lines, '', ''].join('\r\n')),
    );
    socket.on('data', (data) => {
      text += data.toString('latin1');
      // Bun may keep the connection open, so hang up shortly after an ordinary response.
      if (!text.startsWith('HTTP/1.1 101')) setTimeout(() => socket.destroy(), 50);
    });
    socket.on('close', () => resolve(text));
    socket.on('error', reject);
  });
}

describe('cars', () => {
  test('add, list, fetch the drawing, delete', async () => {
    const first = await addCar();
    const second = (await (await upload(jpeg(1024, 512), 'bus')).json()) as CarRecord;
    expect(first).toEqual({
      id: first.id,
      vehicleType: 'car',
      drawingUrl: `/api/cars/${first.id}/drawing?v=0`,
      drawn: false,
      versions: 1,
      createdAt: new Date(first.createdAt).toISOString(),
      parked: false,
      train: null,
      place: 0,
    });
    expect(await listCars()).toEqual([first, second]);

    const drawing = await fetch(base + first.drawingUrl);
    expect(drawing.headers.get('content-type')).toBe('image/png');
    expect(drawing.headers.get('cache-control')).toContain('immutable');
    expect(drawing.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await drawing.bytes()).toEqual(DRAWING);
    expect((await fetch(base + second.drawingUrl)).headers.get('content-type')).toBe('image/jpeg');

    expect((await fetch(`${base}/api/cars/${first.id}`, { method: 'DELETE' })).status).toBe(204);
    expect((await fetch(`${base}/api/cars/${first.id}`, { method: 'DELETE' })).status).toBe(404);
    expect((await fetch(base + first.drawingUrl)).status).toBe(404);
    expect(readdirSync(join(root, 'data/drawings'))).toEqual([`${second.id}.jpg`]);
  });

  test('cars survive a restart', async () => {
    const car = await addCar();
    await restart({});
    expect(await listCars()).toEqual([car]);
  });

  test('rejects bad uploads and stores nothing', async () => {
    expect((await upload(DRAWING, 'spaceship')).status).toBe(400);
    expect((await upload(DRAWING, '__proto__')).status).toBe(400);
    expect((await upload(png(512, 1024))).status).toBe(400);
    expect((await upload(jpeg(1024, 511))).status).toBe(400);
    expect(
      (await upload(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'))).status,
    ).toBe(400);
    expect((await upload(new Uint8Array())).status).toBe(400);
    const big = new Uint8Array(4 * 1024 * 1024 + 1);
    big.set(DRAWING);
    expect((await upload(big)).status).toBe(413);
    expect((await fetch(`${base}/api/cars`, { method: 'POST', body: '{}' })).status).toBe(400);
    const noFile = new FormData();
    noFile.set('vehicleType', 'car');
    noFile.set('drawing', 'text');
    expect((await fetch(`${base}/api/cars`, { method: 'POST', body: noFile })).status).toBe(400);
    expect(await listCars()).toEqual([]);
    expect(readdirSync(join(root, 'data/drawings'))).toEqual([]);
  });

  test('limits bodies without a content length', async () => {
    const chunk = new Uint8Array(1024 * 1024);
    let sent = 0;
    const body = new ReadableStream({
      pull(controller) {
        if (sent++ < 40) controller.enqueue(chunk);
        else controller.close();
      },
    });
    const status = await fetch(`${base}/api/cars`, {
      method: 'POST',
      body,
      headers: { 'content-type': 'multipart/form-data; boundary=x' },
    }).then(
      (r) => r.status,
      () => 'connection closed',
    );
    expect([400, 413, 'connection closed']).toContain(status);
    expect(await listCars()).toEqual([]);
  });

  test('validates PATCH', async () => {
    const car = await addCar();
    expect((await setParked(car.id, 'yes')).status).toBe(400);
    expect(
      (await fetch(`${base}/api/cars/${car.id}`, { method: 'PATCH', body: 'null' })).status,
    ).toBe(400);
    expect((await fetch(`${base}/api/cars/${car.id}`, { method: 'PATCH', body: '{' })).status).toBe(
      400,
    );
    expect((await setParked(UNKNOWN_ID, true)).status).toBe(404);
    expect(await (await setParked(car.id, true)).json()).toEqual({ ...car, parked: true });
  });

  test('unknown API paths and methods', async () => {
    expect((await fetch(`${base}/api/nope`)).status).toBe(404);
    const put = await fetch(`${base}/api/cars`, { method: 'PUT' });
    expect(put.status).toBe(405);
    expect(put.headers.get('allow')).toContain('POST');
    expect((await fetch(`${base}/api/live`)).status).toBe(426);
    expect(await (await fetch(`${base}/api/health`)).json()).toEqual({ ok: true });
  });
});

describe('sending a new car again', () => {
  const send = (id: string) => {
    const body = new FormData();
    body.set('id', id);
    body.set('vehicleType', 'steamengine');
    body.set('drawing', new Blob([DRAWING as Uint8Array<ArrayBuffer>]));
    return fetch(`${base}/api/cars`, { method: 'POST', body });
  };
  test('does not make a second one, also when both arrive at once', async () => {
    const id = crypto.randomUUID();
    const answers = await Promise.all([send(id), send(id)]);
    answers.push(await send(id));
    for (const answer of answers) expect(((await answer.json()) as CarRecord).id).toBe(id);
    expect((await listCars()).length).toBe(1);
    expect(readdirSync(join(root, 'data/drawings'))).toEqual([`${id}.png`]);
  });
  test('refuses strange ids', async () => {
    expect((await send('../../evil')).status).toBe(400);
  });
});

describe('new versions of a drawing', () => {
  const redraw = (id: string, image: Uint8Array) => {
    const body = new FormData();
    body.set('drawing', new Blob([image as Uint8Array<ArrayBuffer>]));
    return fetch(`${base}/api/cars/${id}/drawing`, { method: 'PUT', body });
  };
  const restore = async (id: string) =>
    (await (await fetch(`${base}/api/cars/${id}/restore`, { method: 'POST' })).json()) as CarRecord;
  const type = async (car: CarRecord) =>
    (await fetch(base + car.drawingUrl)).headers.get('content-type');

  test('changing it keeps the car and the old version', async () => {
    const car = await addCar();
    await setParked(car.id, true);
    const changed = (await (await redraw(car.id, jpeg(1024, 512))).json()) as CarRecord;
    expect(changed).toEqual({
      ...car,
      parked: true,
      drawn: true,
      versions: 2,
      drawingUrl: `/api/cars/${car.id}/drawing?v=1`,
    });
    expect(await type(changed)).toBe('image/jpeg');
    expect(await type(car)).toBe('image/png');

    // Back to the scan, which still needs its colors made brighter, and on to the newest again.
    expect(await restore(car.id)).toEqual({ ...car, parked: true, versions: 2 });
    expect(await restore(car.id)).toEqual(changed);

    await restart();
    expect(await listCars()).toEqual([changed]);
    await fetch(`${base}/api/cars/${car.id}`, { method: 'DELETE' });
    expect(readdirSync(join(root, 'data/drawings'))).toEqual([]);
  });

  test('sending the same one again changes nothing', async () => {
    const car = await addCar();
    const [a, b] = [await redraw(car.id, jpeg(1024, 512)), await redraw(car.id, jpeg(1024, 512))];
    const changed = (await a.json()) as CarRecord;
    expect(changed.versions).toBe(2);
    expect((await b.json()) as CarRecord).toEqual(changed);
  });

  test('refuses bad ones', async () => {
    const car = await addCar();
    expect((await redraw(car.id, jpeg(100, 100))).status).toBe(400);
    expect((await redraw(crypto.randomUUID(), DRAWING)).status).toBe(404);
    expect(readdirSync(join(root, 'data/drawings'))).toEqual([`${car.id}.png`]);
    expect((await fetch(`${base}/api/cars/${car.id}/drawing?v=7`)).status).toBe(404);
  });

  test('cars from before there were versions keep their scan', async () => {
    const id = crypto.randomUUID();
    await server.stop();
    rmSync(join(root, 'data'), { recursive: true, force: true });
    mkdirSync(join(root, 'data/drawings'), { recursive: true });
    writeFileSync(join(root, `data/drawings/${id}.png`), DRAWING);
    const db = new Database(join(root, 'data/ar-cars.sqlite'));
    db.exec(`CREATE TABLE cars (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE,
      vehicle_type TEXT NOT NULL, image_kind TEXT NOT NULL, created_at TEXT NOT NULL,
      parked INTEGER NOT NULL DEFAULT 0, drive_order INTEGER NOT NULL)`);
    db.query('INSERT INTO cars VALUES (1, ?, ?, ?, ?, 1, 1)').run(id, 'bus', 'png', '2026-01-01');
    db.close();
    start();
    const [car] = await listCars();
    expect(car).toMatchObject({ id, vehicleType: 'bus', parked: true, drawn: false, versions: 1 });
    expect(await (await fetch(base + car!.drawingUrl)).bytes()).toEqual(DRAWING);
  });
});

describe('trains', () => {
  const add = async (type: string) => (await (await upload(DRAWING, type)).json()) as CarRecord;
  const setWagons = (id: string, wagons: unknown) =>
    fetch(`${base}/api/cars/${id}/wagons`, { method: 'PUT', body: JSON.stringify({ wagons }) });
  const wagonsOf = async (id: string) =>
    (await listCars())
      .filter((c) => c.train === id && !c.parked)
      .sort((a, b) => a.place - b.place)
      .map((c) => c.id);

  test('a new wagon takes the newest engine with room', async () => {
    const waiting = await add('carriage');
    expect(waiting.train).toBeNull();
    const first = await add('steamengine');
    expect(await wagonsOf(first.id)).toEqual([waiting.id]);
    const second = await add('steamengine');
    expect(await wagonsOf(second.id)).toEqual([]);
    const wagons: string[] = [];
    for (let i = 0; i < MOST_WAGONS + 1; i++) wagons.push((await add('freightwagon')).id);
    const last = wagons.pop()!;
    expect(await wagonsOf(second.id)).toEqual(wagons);
    expect(await wagonsOf(first.id)).toEqual([waiting.id, last]);
  });

  test('can be put together in any way, and all devices hear it', async () => {
    const [a, b, c] = [await add('carriage'), await add('carriage'), await add('freightwagon')];
    const metro = await add('metrotrain');
    const client = await live();
    await client.next();
    const response = await setWagons(metro.id, [c.id, a.id]);
    expect(response.status).toBe(200);
    const cars = (await response.json()) as CarRecord[];
    expect(cars.map((x) => x.id).sort()).toEqual([a.id, c.id].sort());
    expect(await client.next()).toEqual({ type: 'cars-updated', cars });
    expect(await wagonsOf(metro.id)).toEqual([c.id, a.id]);
    expect(await (await setWagons(metro.id, [c.id, a.id])).json()).toEqual([]);

    // The one that is left out stays in the yard, also when a new engine picks up the others.
    await setWagons(metro.id, [a.id]);
    const engine = await add('steamengine');
    expect(await wagonsOf(engine.id)).toEqual([b.id]);
    await setWagons(engine.id, [a.id, b.id]);
    expect(await wagonsOf(metro.id)).toEqual([]);
    await restart();
    expect(await wagonsOf(engine.id)).toEqual([a.id, b.id]);

    await fetch(`${base}/api/cars/${engine.id}`, { method: 'DELETE' });
    expect((await listCars()).map((x) => x.train)).toEqual([null, null, null, null]);
  });

  test('parking keeps the train together for later', async () => {
    const engine = await add('steamengine');
    const wagon = await add('carriage');
    await setParked(engine.id, true);
    await add('steamengine');
    await setParked(engine.id, false);
    expect(await wagonsOf(engine.id)).toEqual([wagon.id]);
    await setParked(wagon.id, true);
    expect(await wagonsOf(engine.id)).toEqual([]);
    await setWagons(engine.id, [wagon.id]);
    expect(await wagonsOf(engine.id)).toEqual([wagon.id]);
    await setParked(engine.id, true);
    await setWagons(engine.id, [wagon.id]);
    expect((await listCars()).find((c) => c.id === engine.id)!.parked).toBe(false);
  });

  test('a train with a new wagon is not parked to make room', async () => {
    const engine = await add('steamengine');
    const cars: CarRecord[] = [];
    for (let i = 1; i < MAX_DRIVING; i++) cars.push(await addCar());
    const wagon = await add('carriage');
    expect(wagon.train).toBe(engine.id);
    const parked = (await listCars()).filter((c) => c.parked).map((c) => c.id);
    expect(parked).toEqual([cars[0]!.id]);
  });

  test('refuses nonsense', async () => {
    const [car, engine, wagon] = [await addCar(), await add('tram'), await add('carriage')];
    for (const wagons of ['x', ['x'], [wagon.id, wagon.id], undefined, Array(9).fill(wagon.id)])
      expect((await setWagons(engine.id, wagons)).status).toBe(400);
    expect((await setWagons(engine.id, [car.id])).status).toBe(404);
    expect((await setWagons(car.id, [wagon.id])).status).toBe(404);
    expect((await setWagons(wagon.id, [])).status).toBe(404);
    expect((await setWagons(UNKNOWN_ID, [])).status).toBe(404);
  });

  test('trains from before are put together once', async () => {
    const id = () => crypto.randomUUID();
    const [engine, a, b, parked] = [id(), id(), id(), id()];
    await server.stop();
    const db = new Database(join(root, 'data/ar-cars.sqlite'));
    db.exec('ALTER TABLE cars DROP COLUMN train');
    db.exec('ALTER TABLE cars DROP COLUMN place');
    const rows = [
      [a, 'carriage', 0],
      [parked, 'carriage', 1],
      [engine, 'steamengine', 0],
      [b, 'freightwagon', 0],
    ] as const;
    for (const [car, type, away] of rows)
      db.query(
        `INSERT INTO cars (id, vehicle_type, image_kind, created_at, parked, drive_order)
         VALUES (?, ?, 'png', '2026-01-01', ?, 1)`,
      ).run(car, type, away);
    db.close();
    start();
    expect(await wagonsOf(engine)).toEqual([a, b]);
    expect((await listCars()).find((c) => c.id === parked)!.train).toBeNull();
  });
});

describe('climate', () => {
  const change = (body: unknown) =>
    fetch(`${base}/api/climate`, { method: 'PATCH', body: JSON.stringify(body) });

  test('is shared, and survives a restart', async () => {
    const client = await live();
    expect(await client.next()).toMatchObject({ climate: { season: 'summer', autoDay: true } });
    expect((await change({ season: 'winter', time: 'night', autoSeason: false })).status).toBe(200);
    const message = await client.next();
    if (message.type !== 'climate') throw new Error(message.type);
    expect(message.climate).toMatchObject({ season: 'winter', autoSeason: false, autoDay: true });
    expect(timeOf(message.climate.phase)).toBe('night');
    await restart();
    expect(await (await live()).next()).toMatchObject({ climate: message.climate });
  });

  test('refuses nonsense', async () => {
    for (const body of [null, { season: 'monsoon' }, { time: 1 }, { at: 5 }, { autoDay: 'yes' }])
      expect((await change(body)).status).toBe(400);
  });
});

describe('playtime', () => {
  const MINUTE = 60_000;
  const report = (spans: unknown) =>
    fetch(`${base}/api/play`, { method: 'POST', body: JSON.stringify({ spans }) });
  const history = async (from: number, to: number) =>
    (await (await fetch(`${base}/api/play?from=${from}&to=${to}`)).json()) as PlayHistory;

  test('counts every moment once, and survives a restart', async () => {
    const t = Date.now() - 600 * MINUTE;
    const at = (from: number, to: number): Span => [t + from * MINUTE, t + to * MINUTE];
    expect(await history(t, t + 600 * MINUTE)).toEqual({ first: null, spans: [] });
    expect((await report([at(0, 5), at(20, 25)])).status).toBe(204);
    // The same again, one that goes on where the first stopped, and another device.
    await report([at(0, 5), at(5, 8)]);
    await report([at(6, 10), at(40, 41)]);
    const all = { first: t, spans: [at(0, 10), at(20, 25), at(40, 41)] };
    expect(await history(t, t + 600 * MINUTE)).toEqual(all);
    await report([at(9, 21)]);
    await restart();
    all.spans = [at(0, 25), at(40, 41)];
    expect(await history(t, t + 600 * MINUTE)).toEqual(all);
    expect(await history(t + 30 * MINUTE, t + 600 * MINUTE)).toEqual({
      first: t,
      spans: [at(40, 41)],
    });
  });

  test('refuses nonsense, and ignores times that cannot be', async () => {
    for (const spans of [null, 5, [[1]], [[5, 3]], [['a', 'b']], [[1, 2, 3]]])
      expect((await report(spans)).status).toBe(400);
    expect((await report(Array.from({ length: 201 }, () => [1, 2]))).status).toBe(400);
    const now = Date.now();
    expect(
      (
        await report([
          [1000, 2000],
          [now + 10 * MINUTE, now + 20 * MINUTE],
        ])
      ).status,
    ).toBe(204);
    expect(await history(0, 5000)).toEqual({ first: null, spans: [] });
    for (const query of ['', '?from=1', '?from=5&to=1', '?from=0&to=99999999999'])
      expect((await fetch(`${base}/api/play${query}`)).status).toBe(400);
  });
});

describe('live', () => {
  test('announces changes to every client', async () => {
    const existing = await addCar();
    const [a, b] = [await live(), await live()];
    for (const client of [a, b])
      expect(await client.next()).toMatchObject({ type: 'hello', cars: [existing] });

    const car = await addCar();
    await setParked(car.id, true);
    await setParked(car.id, true); // no change, so no message
    await fetch(`${base}/api/cars/${car.id}`, { method: 'DELETE' });
    for (const client of [a, b]) {
      expect(await client.next()).toEqual({ type: 'car-added', car });
      expect(await client.next()).toEqual({ type: 'car-updated', car: { ...car, parked: true } });
      expect(await client.next()).toEqual({ type: 'car-removed', id: car.id });
    }
  });

  test('parks the oldest driving cars', async () => {
    const cars: CarRecord[] = [];
    for (let i = 0; i < MAX_DRIVING; i++) cars.push(await addCar());
    expect((await listCars()).filter((c) => c.parked)).toEqual([]);

    const client = await live();
    await client.next();
    const extra = await addCar();
    expect(await client.next()).toEqual({ type: 'car-added', car: extra });
    expect(await client.next()).toEqual({
      type: 'car-updated',
      car: { ...cars[0]!, parked: true },
    });

    // cars[0] is the oldest of all, but it was just unparked, so cars[1] makes room.
    expect(await (await setParked(cars[0]!.id, false)).json()).toEqual(cars[0]!);
    expect(await client.next()).toEqual({ type: 'car-updated', car: cars[0]! });
    expect(await client.next()).toEqual({
      type: 'car-updated',
      car: { ...cars[1]!, parked: true },
    });
    expect((await listCars()).filter((c) => c.parked).map((c) => c.id)).toEqual([cars[1]!.id]);

    // The next arrival must not send the freshly unparked car straight back.
    await addCar();
    expect((await listCars()).filter((c) => c.parked).map((c) => c.id)).toEqual([
      cars[1]!.id,
      cars[2]!.id,
    ]);
  });

  test('drops clients that stop answering and keeps the others', async () => {
    await restart({ liveIdleSeconds: 8 });
    const awake = await live();
    let closed = false;
    awake.ws.onclose = () => {
      closed = true;
    };
    await awake.next();
    // raw() never answers a ping and resolves once the server hangs up.
    const response = await raw([
      'GET /api/live HTTP/1.1',
      'Host: x',
      'Connection: Upgrade',
      'Upgrade: websocket',
      'Sec-WebSocket-Version: 13',
      'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
    ]);
    expect(response).toStartWith('HTTP/1.1 101');
    await Bun.sleep(4000);
    expect(closed).toBe(false);
  }, 30_000);

  test('stopping the server closes live connections', async () => {
    const client = await live();
    await client.next();
    const closed = new Promise<void>((resolve) => {
      client.ws.onclose = () => resolve();
    });
    await server.stop();
    await closed;
    start();
  });
});

describe('origin', () => {
  const upgrade = (headers: string[]) =>
    raw([
      'GET /api/live HTTP/1.1',
      'Host: 127.0.0.1:3017',
      'Connection: Upgrade',
      'Upgrade: websocket',
      'Sec-WebSocket-Version: 13',
      'Sec-WebSocket-Key: bad',
      ...headers,
    ]);

  test('blocks other sites', async () => {
    const car = await addCar();
    for (const origin of [
      'https://evil.example',
      'null',
      'http://127.0.0.1:1',
      `${base}.evil.example`,
    ]) {
      const headers = { Origin: origin };
      expect((await upload(DRAWING, 'car', headers)).status).toBe(403);
      expect(
        (await fetch(`${base}/api/cars/${car.id}`, { method: 'DELETE', headers })).status,
      ).toBe(403);
      expect(
        (
          await fetch(`${base}/api/cars/${car.id}`, {
            method: 'PATCH',
            headers,
            body: '{"parked":true}',
          })
        ).status,
      ).toBe(403);
      expect(await upgrade([`Origin: ${origin}`])).toStartWith('HTTP/1.1 403');
    }
    expect(await listCars()).toEqual([car]);
  });

  test('allows the same site, also behind an HTTPS proxy', async () => {
    expect((await upload(DRAWING, 'car', { Origin: base })).status).toBe(201);
    const proxied = { Origin: 'https://cars.example.net', 'X-Forwarded-Host': 'cars.example.net' };
    expect((await upload(DRAWING, 'car', proxied)).status).toBe(201);
    expect(
      (await upload(DRAWING, 'car', { ...proxied, 'X-Forwarded-Host': 'cars.example.net:443' }))
        .status,
    ).toBe(201);
    expect(
      (await upload(DRAWING, 'car', { ...proxied, 'X-Forwarded-Host': 'other.example.net' }))
        .status,
    ).toBe(403);
  });
});

describe('static files', () => {
  test('caching, content types and the index.html fallback', async () => {
    const asset = await fetch(`${base}/assets/app-abc123.js`);
    expect(asset.headers.get('cache-control')).toContain('immutable');
    expect(asset.headers.get('content-type')).toContain('javascript');
    const pdf = await fetch(`${base}/print/car.pdf`);
    expect(pdf.headers.get('content-type')).toBe('application/pdf');
    expect(pdf.headers.get('content-disposition')).toBe('inline');
    for (const path of ['/', '/index.html', '/parents', '/a/b']) {
      const page = await fetch(base + path);
      expect(page.headers.get('cache-control')).toBe('no-cache');
      expect(page.headers.get('content-type')).toContain('text/html');
      expect(await page.text()).toBe('<title>town</title>');
    }
    expect((await fetch(`${base}/missing.js`)).status).toBe(404);
    expect((await fetch(`${base}/parents`, { method: 'POST' })).status).toBe(405);
    const etag = (await fetch(base)).headers.get('etag')!;
    expect((await fetch(base, { headers: { 'If-None-Match': etag } })).status).toBe(304);
    const head = await fetch(`${base}/print/car.pdf`, { method: 'HEAD' });
    expect(head.headers.get('content-length')).toBe('8');
  });

  test('never leaves the dist folder', async () => {
    await addCar();
    for (const path of [
      '/../secret.txt',
      '/%2e%2e/secret.txt',
      '/..%2fsecret.txt',
      '/%2e%2e%2fsecret.txt',
      '/assets/..%2f..%2fsecret.txt',
      '/..%5csecret.txt',
      '/%2fetc/passwd',
      '//etc/passwd',
      '/..%2fdata%2far-cars.sqlite',
      '/%00',
      '/%zz',
      '/api/cars/../../../secret.txt',
      '/api/cars/..%2f..%2fsecret.txt/drawing',
      '/api/cars/%2e%2e/drawing',
    ]) {
      const response = await raw([`GET ${path} HTTP/1.1`, 'Host: x', 'Connection: close']);
      expect(response).toMatch(/^HTTP\/1\.1 (400|404|200)/);
      expect(response).not.toMatch(/secret|root:|SQLite/);
    }
  });
});

describe('debug scans', () => {
  const scan = (photo: Uint8Array, meta?: string) => {
    const body = new FormData();
    body.set('photo', new Blob([photo as Uint8Array<ArrayBuffer>]), '../x.png');
    if (meta !== undefined) body.set('meta', meta);
    return fetch(`${base}/api/debug/scans`, { method: 'POST', body });
  };

  test('are off by default', async () => {
    expect(await (await fetch(`${base}/api/config`)).json()).toEqual({ debugScans: false });
    expect((await scan(DRAWING, '{}')).status).toBe(404);
    expect(readdirSync(join(root, 'data'))).not.toContain('debug-scans');
  });

  test('are validated and only the newest are kept', async () => {
    await restart({ debugScans: true });
    expect(await (await fetch(`${base}/api/config`)).json()).toEqual({ debugScans: true });
    expect((await scan(new TextEncoder().encode('no photo'), '{}')).status).toBe(400);
    expect((await scan(DRAWING, '{')).status).toBe(400);
    expect((await scan(DRAWING)).status).toBe(400);
    const big = new Uint8Array(15 * 1024 * 1024 + 1);
    big.set(DRAWING);
    expect((await scan(big, '{}')).status).toBe(413);

    const dir = join(root, 'data/debug-scans');
    for (let i = 0; i < MAX_DEBUG_SCANS; i++) {
      const name = `2020-01-01T00-00-00-${String(i).padStart(3, '0')}Z_x`;
      writeFileSync(join(dir, `${name}.jpg`), '');
      writeFileSync(join(dir, `${name}.json`), '');
    }
    expect((await scan(jpeg(4000, 3000), '{"ok":true}')).status).toBe(204);
    const files = readdirSync(dir).sort();
    expect(files.length).toBe(MAX_DEBUG_SCANS * 2);
    expect(files[0]).toContain('-001Z_x');
    expect(await Bun.file(join(dir, files.at(-1)!)).json()).toEqual({ ok: true });
  });
});

test('inspectImage survives truncated files', () => {
  expect(inspectImage(jpeg(1024, 512))).toEqual({ kind: 'jpeg', width: 1024, height: 512 });
  for (const image of [DRAWING.slice(0, 40), jpeg(1024, 512)]) {
    for (let length = 0; length < image.length; length++) {
      expect(() => inspectImage(image.slice(0, length))).not.toThrow();
    }
  }
});
