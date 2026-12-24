import type { AppConfig, CarRecord } from '../shared/api.ts';
import type { ClimateChange, ClimateState } from '../shared/climate.ts';
import type { ScanResult } from './scan/types.ts';

async function ok(response: Response): Promise<Response> {
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
  return response;
}

/** After sleeping or a long time in one screen, iOS may use a connection that is dead. */
const PATIENCE = [8_000, 25_000];

/**
 * Sends something, and once more over a fresh connection when there is no answer. Always settles:
 * a request that hangs may not block the buttons. The server has to accept the same thing twice.
 */
export async function insist<T>(
  send: (signal: AbortSignal) => Promise<T>,
  cancel?: AbortSignal,
  patience: readonly number[] = PATIENCE,
): Promise<T> {
  for (let i = 0; ; i++) {
    const attempt = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stop: (() => void) | undefined;
    let late = false;
    try {
      cancel?.throwIfAborted();
      return await Promise.race([
        send(attempt.signal),
        // Not every browser ends a stuck request when it is told to, so this does not wait for that.
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            late = true;
            reject(new Error('No answer from the server'));
          }, patience[i]);
          stop = () => reject(new Error('Cancelled'));
          cancel?.addEventListener('abort', stop);
        }),
      ]);
    } catch (e) {
      if (!late || i + 1 >= patience.length) throw e;
    } finally {
      clearTimeout(timer);
      if (stop) cancel?.removeEventListener('abort', stop);
      attempt.abort();
    }
  }
}

async function toPng(drawing: ImageData): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = drawing.width;
  canvas.height = drawing.height;
  canvas.getContext('2d')!.putImageData(drawing, 0, 0);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not encode the drawing'))),
      'image/png',
    ),
  );
}

/** `drawn` is for drawings made in the app, which already have the right colors. */
export function uploadCar(
  scan: ScanResult,
  drawn = false,
  cancel?: AbortSignal,
): Promise<CarRecord> {
  let id = ids.get(scan.drawing);
  if (!id) ids.set(scan.drawing, (id = crypto.randomUUID()));
  return insist((signal) => sendCar(scan, drawn, id, signal), cancel);
}
/** The same drawing keeps its id, so sending it again does not make a second car. */
const ids = new WeakMap<ImageData, string>();

async function sendCar(
  scan: ScanResult,
  drawn: boolean,
  id: string,
  signal: AbortSignal,
): Promise<CarRecord> {
  const body = new FormData();
  body.set('id', id);
  body.set('vehicleType', scan.vehicle.id);
  body.set('drawing', await toPng(scan.drawing), 'drawing.png');
  if (drawn) body.set('drawn', '1');
  return (
    await ok(await fetch('/api/cars', { method: 'POST', body, signal }))
  ).json() as Promise<CarRecord>;
}

/** Gives a car another drawing, on all devices. */
export function redrawCar(
  id: string,
  drawing: ImageData,
  cancel?: AbortSignal,
): Promise<CarRecord> {
  return insist(async (signal) => {
    const body = new FormData();
    body.set('drawing', await toPng(drawing), 'drawing.png');
    return (
      await ok(await fetch(`/api/cars/${id}/drawing`, { method: 'PUT', body, signal }))
    ).json() as Promise<CarRecord>;
  }, cancel);
}

/** Puts the drawing from before the last change back. */
export async function restoreCar(id: string): Promise<void> {
  await ok(await fetch(`/api/cars/${id}/restore`, { method: 'POST' }));
}

export async function setClimate(change: ClimateChange): Promise<ClimateState> {
  return (
    await ok(
      await fetch('/api/climate', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(change),
      }),
    )
  ).json() as Promise<ClimateState>;
}

export async function deleteCar(id: string): Promise<void> {
  await ok(await fetch(`/api/cars/${id}`, { method: 'DELETE' }));
}

export async function setParked(id: string, parked: boolean): Promise<void> {
  await ok(
    await fetch(`/api/cars/${id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ parked }),
    }),
  );
}

/** Which wagons an engine pulls, from front to back. Returns all cars that changed. */
export function setWagons(id: string, wagons: readonly string[]): Promise<CarRecord[]> {
  return insist(async (signal) => {
    const response = await fetch(`/api/cars/${id}/wagons`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ wagons }),
      signal,
    });
    return (await ok(response)).json() as Promise<CarRecord[]>;
  });
}

export async function getConfig(): Promise<AppConfig> {
  return (await ok(await fetch('/api/config'))).json() as Promise<AppConfig>;
}

export async function uploadDebugScan(photo: Blob, meta: object): Promise<void> {
  const body = new FormData();
  body.set('photo', photo, 'scan.jpg');
  body.set('meta', JSON.stringify(meta));
  await ok(await fetch('/api/debug/scans', { method: 'POST', body }));
}
