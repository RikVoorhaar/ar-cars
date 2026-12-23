import type { AppConfig, CarRecord } from '../shared/api.ts';
import type { ClimateChange, ClimateState } from '../shared/climate.ts';
import type { ScanResult } from './scan/types.ts';

async function ok(response: Response): Promise<Response> {
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
  return response;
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
export async function uploadCar(scan: ScanResult, drawn = false): Promise<CarRecord> {
  const body = new FormData();
  body.set('vehicleType', scan.vehicle.id);
  body.set('drawing', await toPng(scan.drawing), 'drawing.png');
  if (drawn) body.set('drawn', '1');
  return (
    await ok(await fetch('/api/cars', { method: 'POST', body }))
  ).json() as Promise<CarRecord>;
}

/** Gives a car another drawing, on all devices. */
export async function redrawCar(id: string, drawing: ImageData): Promise<CarRecord> {
  const body = new FormData();
  body.set('drawing', await toPng(drawing), 'drawing.png');
  return (
    await ok(await fetch(`/api/cars/${id}/drawing`, { method: 'PUT', body }))
  ).json() as Promise<CarRecord>;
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

export async function getConfig(): Promise<AppConfig> {
  return (await ok(await fetch('/api/config'))).json() as Promise<AppConfig>;
}

export async function uploadDebugScan(photo: Blob, meta: object): Promise<void> {
  const body = new FormData();
  body.set('photo', photo, 'scan.jpg');
  body.set('meta', JSON.stringify(meta));
  await ok(await fetch('/api/debug/scans', { method: 'POST', body }));
}
