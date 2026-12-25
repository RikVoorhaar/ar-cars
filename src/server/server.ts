import type { ServerWebSocket } from 'bun';
import { MOST_WAGONS, type AppConfig, type CarRecord, type LiveMessage } from '../shared/api.ts';
import { TEXTURE } from '../shared/page.ts';
import { VEHICLE_TYPES, type VehicleType } from '../shared/vehicles/types.ts';
import { changeClimate, SEASONS, type ClimateChange } from '../shared/climate.ts';
import { LATEST_REPORT, LONGEST_PERIOD, MOST_SPANS, type Span } from '../shared/play.ts';
import { DebugScans } from './debug-scans.ts';
import { inspectImage } from './images.ts';
import { serveStatic } from './static.ts';
import { CarStore } from './store.ts';

const MB = 1024 * 1024;
const MAX_DRAWING_BYTES = 4 * MB;
const MAX_PHOTO_BYTES = 15 * MB;
const MAX_META_CHARS = 64 * 1024;
const MAX_JSON_BYTES = 1024;
const MAX_PLAY_BYTES = 16 * 1024;
/** Room for multipart boundaries, headers and the small text fields. */
const MULTIPART_OVERHEAD = 256 * 1024;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const LIVE_TOPIC = 'live';
const SHUTDOWN_GRACE_MS = 3000;

export interface ServerOptions {
  /** 0 picks a free port. */
  port: number;
  hostname?: string;
  dataDir: string;
  distDir: string;
  debugScans?: boolean;
  /** Prints a line for each request that changes something, to find out what a device did. */
  log?: boolean;
  /** Live connections that do not answer pings for this long are dropped. */
  liveIdleSeconds?: number;
}

export interface RunningServer {
  port: number;
  stop(): Promise<void>;
}

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly headers: Record<string, string> = {},
  ) {
    super(message);
  }
}

export function createServer(options: ServerOptions): RunningServer {
  const store = new CarStore(options.dataDir);
  const debugScans = options.debugScans ? new DebugScans(options.dataDir) : undefined;
  const config: AppConfig = { debugScans: debugScans !== undefined };
  const sockets = new Set<ServerWebSocket<undefined>>();

  /** Cars that are being added at this moment. */
  const adding = new Map<string, ReturnType<CarStore['add']>>();

  const broadcast = (message: LiveMessage) => server.publish(LIVE_TOPIC, JSON.stringify(message));

  async function addCar(request: Request): Promise<Response> {
    const form = await readForm(request, MAX_DRAWING_BYTES);
    const vehicleType = form.get('vehicleType');
    if (!isVehicleType(vehicleType)) throw new HttpError(400, 'Unknown vehicleType');
    // Devices choose the id, so that sending a drawing again does not add a second car.
    const id = form.get('id') ?? crypto.randomUUID();
    if (typeof id !== 'string' || !UUID.test(id)) throw new HttpError(400, 'Invalid id');
    const { bytes, info } = await readDrawing(form);
    const known = (await adding.get(id))?.car ?? store.get(id);
    if (known) return Response.json(known);
    const job = store.add(vehicleType, info.kind, bytes, form.get('drawn') === '1', id);
    adding.set(id, job);
    const { car, others } = await job.finally(() => adding.delete(id));
    broadcast({ type: 'car-added', car });
    for (const other of others) broadcast({ type: 'car-updated', car: other });
    return Response.json(car, { status: 201 });
  }

  async function updateCar(request: Request, id: string): Promise<Response> {
    checkLength(request, MAX_JSON_BYTES);
    const body: unknown = await request.json().catch(() => undefined);
    const parked =
      typeof body === 'object' && body !== null && 'parked' in body ? body.parked : undefined;
    if (typeof parked !== 'boolean') throw new HttpError(400, 'Expected {"parked": boolean}');
    const result = store.setParked(id, parked);
    if (!result) throw new HttpError(404, 'No such car');
    if (result.changed) broadcast({ type: 'car-updated', car: result.car });
    for (const other of result.others) broadcast({ type: 'car-updated', car: other });
    return Response.json(result.car);
  }

  async function removeCar(id: string): Promise<Response> {
    const wagons = await store.remove(id);
    if (!wagons) throw new HttpError(404, 'No such car');
    broadcast({ type: 'car-removed', id });
    if (wagons.length > 0) broadcast({ type: 'cars-updated', cars: wagons });
    return new Response(null, { status: 204 });
  }

  async function setWagons(request: Request, id: string): Promise<Response> {
    checkLength(request, MAX_JSON_BYTES);
    const body: unknown = await request.json().catch(() => undefined);
    const wagons = typeof body === 'object' && body !== null && 'wagons' in body && body.wagons;
    if (
      !Array.isArray(wagons) ||
      wagons.length > MOST_WAGONS ||
      new Set(wagons).size < wagons.length ||
      !wagons.every((w): w is string => typeof w === 'string' && UUID.test(w))
    )
      throw new HttpError(400, `Expected {"wagons": string[]} with at most ${MOST_WAGONS} ids`);
    const result = store.setWagons(id, wagons);
    if (!result) throw new HttpError(404, 'No such train or wagon');
    const cars = [...result.parked, ...result.changed];
    if (cars.length > 0) broadcast({ type: 'cars-updated', cars });
    return Response.json(cars);
  }

  async function redraw(request: Request, id: string): Promise<Response> {
    const { bytes, info } = await readDrawing(await readForm(request, MAX_DRAWING_BYTES));
    return changed(await store.redraw(id, info.kind, bytes));
  }

  function changed(car: CarRecord | undefined): Response {
    if (!car) throw new HttpError(404, 'No such car');
    broadcast({ type: 'car-updated', car });
    return Response.json(car);
  }

  async function setClimate(request: Request): Promise<Response> {
    checkLength(request, MAX_JSON_BYTES);
    const change: unknown = await request.json().catch(() => undefined);
    if (!isClimateChange(change)) throw new HttpError(400, 'Invalid climate');
    const now = Date.now();
    const climate = changeClimate(store.climate, change, now);
    store.climate = climate;
    broadcast({ type: 'climate', climate, now });
    return Response.json(climate);
  }

  async function addPlay(request: Request): Promise<Response> {
    checkLength(request, MAX_PLAY_BYTES);
    const body: unknown = await request.json().catch(() => undefined);
    const spans = typeof body === 'object' && body !== null && 'spans' in body && body.spans;
    const now = Date.now();
    if (!Array.isArray(spans) || spans.length > MOST_SPANS || !spans.every(isSpan))
      throw new HttpError(400, 'Expected {"spans": [from, to][]}');
    // A device whose clock is wrong may not fill up the future, or years ago.
    store.addPlay(
      spans
        .map(([from, to]): Span => [Math.round(from), Math.round(Math.min(to, now))])
        .filter(([from, to]) => from < to && from > now - LATEST_REPORT),
    );
    return new Response(null, { status: 204 });
  }

  function getPlay(search: URLSearchParams): Response {
    const span: unknown = [Number(search.get('from') ?? NaN), Number(search.get('to') ?? NaN)];
    if (!isSpan(span) || span[1] - span[0] > LONGEST_PERIOD)
      throw new HttpError(400, 'Expected from and to');
    return Response.json(store.playBetween(...span));
  }

  function getDrawing(id: string, version: string | null): Response {
    const drawing = store.drawing(id, version === null ? undefined : Number(version));
    if (!drawing) throw new HttpError(404, 'No such car');
    return new Response(Bun.file(drawing.path), {
      headers: {
        'Content-Type': drawing.contentType,
        'Cache-Control': 'private, max-age=31536000, immutable',
      },
    });
  }

  async function addDebugScan(request: Request): Promise<Response> {
    if (!debugScans) throw new HttpError(404, 'Not found');
    const form = await readForm(request, MAX_PHOTO_BYTES);
    const { bytes, info } = await readImage(form.get('photo'), 'photo', MAX_PHOTO_BYTES);
    const metaText = form.get('meta');
    if (typeof metaText !== 'string' || metaText.length > MAX_META_CHARS)
      throw new HttpError(400, 'Invalid meta');
    let meta: unknown;
    try {
      meta = JSON.parse(metaText);
    } catch {
      throw new HttpError(400, 'meta must be JSON');
    }
    await debugScans.save(info.kind, bytes, meta);
    return new Response(null, { status: 204 });
  }

  /** Undefined means the request became a WebSocket. */
  async function handleApi(request: Request, pathname: string): Promise<Response | undefined> {
    const { method } = request;
    if (pathname === '/api/live') {
      allow(method, 'GET');
      checkOrigin(request);
      if (server.upgrade(request)) return;
      throw new HttpError(426, 'Expected a WebSocket', { Upgrade: 'websocket' });
    }
    if (method !== 'GET' && method !== 'HEAD') checkOrigin(request);

    if (pathname === '/api/cars') {
      allow(method, 'GET', 'HEAD', 'POST');
      return method === 'POST' ? addCar(request) : Response.json(store.list());
    }
    const car = /^\/api\/cars\/([0-9a-f-]{36})(\/drawing|\/restore|\/wagons)?$/.exec(pathname);
    if (car) {
      const id = car[1]!;
      if (car[2] === '/restore') {
        allow(method, 'POST');
        return changed(store.restore(id));
      }
      if (car[2] === '/wagons') {
        allow(method, 'PUT');
        return setWagons(request, id);
      }
      if (car[2]) {
        allow(method, 'GET', 'HEAD', 'PUT');
        return method === 'PUT'
          ? redraw(request, id)
          : getDrawing(id, new URL(request.url).searchParams.get('v'));
      }
      allow(method, 'PATCH', 'DELETE');
      return method === 'PATCH' ? updateCar(request, id) : removeCar(id);
    }
    if (pathname === '/api/climate') {
      allow(method, 'PATCH');
      return setClimate(request);
    }
    if (pathname === '/api/play') {
      allow(method, 'GET', 'HEAD', 'POST');
      return method === 'POST' ? addPlay(request) : getPlay(new URL(request.url).searchParams);
    }
    if (pathname === '/api/debug/scans') {
      allow(method, 'POST');
      return addDebugScan(request);
    }
    if (pathname === '/api/config') {
      allow(method, 'GET', 'HEAD');
      return Response.json(config);
    }
    if (pathname === '/api/health') {
      allow(method, 'GET', 'HEAD');
      return Response.json({ ok: true });
    }
    throw new HttpError(404, 'Not found');
  }

  const server = Bun.serve<undefined>({
    port: options.port,
    hostname: options.hostname ?? '127.0.0.1',
    maxRequestBodySize: MAX_PHOTO_BYTES + MULTIPART_OVERHEAD,
    async fetch(request) {
      let response: Response | undefined;
      const start = Date.now();
      const line = `${request.method} ${new URL(request.url).pathname}`;
      // Playtime comes in all the time.
      const log = options.log && !/^(GET|HEAD) |\/api\/play$/.test(line);
      // Also when it starts: an upload may never finish.
      if (log) console.log(new Date(start).toISOString(), line);
      try {
        const { pathname } = new URL(request.url);
        response =
          pathname === '/api' || pathname.startsWith('/api/')
            ? await handleApi(request, pathname)
            : await serveStatic(request, pathname, options.distDir);
      } catch (error) {
        if (error instanceof HttpError) {
          response = Response.json(
            { error: error.message },
            { status: error.status, headers: error.headers },
          );
        } else {
          console.error(error);
          response = Response.json({ error: 'Internal error' }, { status: 500 });
        }
      }
      if (log)
        console.log(new Date().toISOString(), line, response?.status, `${Date.now() - start} ms`);
      if (response) {
        response.headers.set('X-Content-Type-Options', 'nosniff');
        if (!response.headers.has('Cache-Control'))
          response.headers.set('Cache-Control', 'no-store');
      }
      return response;
    },
    websocket: {
      // Bun pings on its own and closes the connection when no pong comes back in time, so
      // devices that fell asleep do not linger.
      sendPings: true,
      idleTimeout: options.liveIdleSeconds ?? 60,
      maxPayloadLength: 1024,
      open(ws) {
        // Both happen in the same tick as each other, so no change can fall in between.
        ws.subscribe(LIVE_TOPIC);
        sockets.add(ws);
        const hello: LiveMessage = {
          type: 'hello',
          cars: store.list(),
          climate: store.climate,
          now: Date.now(),
        };
        ws.send(JSON.stringify(hello));
      },
      message() {
        // The contract has no client messages.
      },
      close(ws) {
        sockets.delete(ws);
      },
    },
  });

  return {
    port: server.port!,
    async stop() {
      for (const ws of sockets) ws.close(1001, 'Server is stopping');
      // Let running uploads finish, but do not wait forever for idle connections.
      void server.stop();
      const deadline = Date.now() + SHUTDOWN_GRACE_MS;
      while (server.pendingRequests > 0 && Date.now() < deadline) await Bun.sleep(20);
      await server.stop(true);
      store.close();
    },
  };
}

function allow(method: string, ...methods: string[]): void {
  if (!methods.includes(method))
    throw new HttpError(405, 'Method not allowed', { Allow: methods.join(', ') });
}

/** Browsers always send Origin here; other clients may leave it out. */
function checkOrigin(request: Request): void {
  const origin = request.headers.get('origin');
  if (origin === null) return;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    throw new HttpError(403, 'Cross-origin request'); // includes the literal "null"
  }
  const hosts = [request.headers.get('host'), request.headers.get('x-forwarded-host')];
  const matches = hosts.some((host) => {
    if (!host) return false;
    // Parsing with the origin's scheme drops a default port, as it is dropped in url.host.
    return (
      URL.canParse(`${url.protocol}//${host}`) &&
      new URL(`${url.protocol}//${host}`).host === url.host
    );
  });
  if (!url.host || !matches) throw new HttpError(403, 'Cross-origin request');
}

function checkLength(request: Request, limit: number): void {
  if (Number(request.headers.get('content-length') ?? 0) > limit)
    throw new HttpError(413, 'Too large');
}

async function readForm(request: Request, maxFileBytes: number) {
  checkLength(request, maxFileBytes + MULTIPART_OVERHEAD);
  try {
    return await request.formData();
  } catch {
    throw new HttpError(400, 'Expected multipart form data');
  }
}

async function readImage(value: unknown, field: string, maxBytes: number) {
  if (!(value instanceof Blob)) throw new HttpError(400, `Missing ${field}`);
  if (value.size > maxBytes) throw new HttpError(413, `The ${field} is too large`);
  const bytes = new Uint8Array(await value.arrayBuffer());
  const info = inspectImage(bytes);
  if (!info) throw new HttpError(400, `The ${field} must be a PNG or JPEG`);
  return { bytes, info };
}

async function readDrawing(form: Awaited<ReturnType<typeof readForm>>) {
  const image = await readImage(form.get('drawing'), 'drawing', MAX_DRAWING_BYTES);
  const { width, height } = image.info;
  if (width !== TEXTURE.width || height !== TEXTURE.height)
    throw new HttpError(400, `The drawing must be ${TEXTURE.width}x${TEXTURE.height}`);
  return image;
}

function isClimateChange(value: unknown): value is ClimateChange {
  if (typeof value !== 'object' || value === null) return false;
  const { time, season, autoDay, autoSeason, ...rest } = value as Record<string, unknown>;
  const optional = (v: unknown, options: readonly unknown[]) =>
    v === undefined || options.includes(v);
  return (
    Object.keys(rest).length === 0 &&
    optional(time, ['day', 'night']) &&
    optional(season, SEASONS) &&
    optional(autoDay, [true, false]) &&
    optional(autoSeason, [true, false])
  );
}

function isSpan(value: unknown): value is Span {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((v) => Number.isFinite(v) && v >= 0) &&
    value[0] < value[1]
  );
}

function isVehicleType(value: unknown): value is VehicleType {
  return (VEHICLE_TYPES as readonly unknown[]).includes(value);
}
