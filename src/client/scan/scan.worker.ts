import type { VehicleType } from '../../shared/vehicles/index.ts';
import { CaptureGate } from './capture.ts';
import { scanFrame } from './detect.ts';
import { rectify } from './rectify.ts';
import type { PageDetection, ScanProgress } from './types.ts';

/** Raw pixels, transferable where ImageData is not. */
export interface Pixels {
  data: Uint8ClampedArray<ArrayBuffer>;
  width: number;
  height: number;
}

export type ToWorker =
  { type: 'frame'; frame: ImageBitmap | Pixels; time: number } | { type: 'reset' };

export type FromWorker =
  | { type: 'progress'; progress: ScanProgress }
  | { type: 'result'; progress: ScanProgress; vehicle: VehicleType; drawing: Pixels; photo: Pixels }
  /** The frame could not be read; the next ones should be sent as pixels. */
  | { type: 'unreadable'; message: string }
  | { type: 'failed'; message: string };

/** Larger frames only cost time: the drawing is flattened to 1024 pixels. */
const MAX_SIDE = 2400;

const post = (message: FromWorker, transfer: Transferable[] = []) =>
  (postMessage as (m: FromWorker, t: Transferable[]) => void)(message, transfer);

const gate = new CaptureGate();
let kept: { image: ImageData; detection: PageDetection } | null = null;
let context: OffscreenCanvasRenderingContext2D | null = null;
let size = '';

function readPixels(frame: ImageBitmap | Pixels): { image: ImageData; scale: number } {
  if ('data' in frame)
    return { image: new ImageData(frame.data, frame.width, frame.height), scale: 1 };
  const scale = Math.min(1, MAX_SIDE / Math.max(frame.width, frame.height));
  const width = Math.round(frame.width * scale);
  const height = Math.round(frame.height * scale);
  if (context?.canvas.width !== width || context.canvas.height !== height) {
    context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
  }
  if (!context) throw new Error('No 2D canvas in this worker');
  context.drawImage(frame, 0, 0, width, height);
  frame.close();
  return { image: context.getImageData(0, 0, width, height), scale };
}

function reset(): void {
  gate.reset();
  kept = null;
}

function onFrame(frame: ImageBitmap | Pixels, time: number): void {
  let pixels;
  try {
    pixels = readPixels(frame);
  } catch (e) {
    post({ type: 'unreadable', message: String(e) });
    return;
  }
  const { image, scale } = pixels;
  // The picture changes shape when the device is turned.
  const newSize = `${image.width}x${image.height}`;
  if (newSize !== size) reset();
  size = newSize;

  const scan = scanFrame(image);
  const step = gate.update(scan, time);
  if (step.keep && scan.detection) kept = { image, detection: scan.detection };
  const progress: ScanProgress = {
    seen: scan.seen,
    steadiness: step.steadiness,
    outlines: scan.outlines.map((o) => o.map((p) => ({ x: p.x / scale, y: p.y / scale }))),
  };
  if (!step.capture || !kept) {
    post({ type: 'progress', progress });
    return;
  }
  const { image: photo, detection } = kept;
  const drawing = toPixels(rectify(photo, detection));
  reset();
  const full = toPixels(photo);
  post({ type: 'result', progress, vehicle: detection.vehicle.id, drawing, photo: full }, [
    drawing.data.buffer,
    full.data.buffer,
  ]);
}

function toPixels({ data, width, height }: ImageData): Pixels {
  return { data: data as Pixels['data'], width, height };
}

addEventListener('message', ({ data }: MessageEvent<ToWorker>) => {
  if (data.type === 'reset') return reset();
  try {
    onFrame(data.frame, data.time);
  } catch (e) {
    post({ type: 'failed', message: e instanceof Error ? e.message : String(e) });
  }
});
