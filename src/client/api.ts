import type { AppConfig, CarRecord } from '../shared/api.ts';
import type { ScanResult } from './scan/types.ts';

async function ok(response: Response): Promise<Response> {
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
  return response;
}

export async function uploadCar(scan: ScanResult): Promise<CarRecord> {
  const canvas = document.createElement('canvas');
  canvas.width = scan.drawing.width;
  canvas.height = scan.drawing.height;
  canvas.getContext('2d')!.putImageData(scan.drawing, 0, 0);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not encode the drawing'))),
      'image/png',
    ),
  );
  const body = new FormData();
  body.set('vehicleType', scan.vehicle.id);
  body.set('drawing', blob, 'drawing.png');
  return (
    await ok(await fetch('/api/cars', { method: 'POST', body }))
  ).json() as Promise<CarRecord>;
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
