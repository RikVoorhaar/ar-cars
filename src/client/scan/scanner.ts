import { vehicleById } from '../../shared/vehicles/index.ts';
import type { FromWorker, Pixels, ToWorker } from './scan.worker.ts';
import type { Scanner, ScannerCallbacks } from './types.ts';

export type ScanErrorCode =
  /** The person or the system refused camera access. */
  | 'denied'
  | 'no-camera'
  /** Another app has the camera, or it was lost and did not come back. */
  | 'busy'
  /** No camera API: an old browser, or a page that is not served over HTTPS. */
  | 'unsupported'
  | 'failed';

export class ScanError extends Error {
  override name = 'ScanError';
  readonly code: ScanErrorCode;
  constructor(code: ScanErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.code = code;
  }
}

function toScanError(e: unknown): ScanError {
  if (e instanceof ScanError) return e;
  const name = e instanceof Error ? e.name : '';
  const message = e instanceof Error ? e.message : String(e);
  const code: ScanErrorCode =
    name === 'NotAllowedError' || name === 'SecurityError'
      ? 'denied'
      : name === 'NotFoundError' || name === 'OverconstrainedError'
        ? 'no-camera'
        : name === 'NotReadableError' || name === 'AbortError'
          ? 'busy'
          : 'failed';
  return new ScanError(code, message || name, { cause: e });
}

/** 4:3 shows more of the sheet than 16:9 at the same distance. All values are only wishes. */
const CAMERA: MediaTrackConstraints = {
  facingMode: { ideal: 'environment' },
  width: { ideal: 1920 },
  height: { ideal: 1440 },
  frameRate: { ideal: 30 },
};

/**
 * Opens the rear camera into `video` and reports one scanned drawing through onResult. After that
 * the camera keeps running, but nothing more is captured. Call it from a tap or click handler, or
 * directly after one. Errors passed to onError are ScanErrors.
 */
export function startScanner(video: HTMLVideoElement, callbacks: ScannerCallbacks): Scanner {
  let stopped = false;
  let finished = false;
  let stream: MediaStream | null = null;
  let worker: Worker | null = null;
  /** A frame is on its way to the worker and back, or the loop waits for the next one. */
  let looping = false;
  let opening = false;
  let sendBitmaps =
    typeof createImageBitmap === 'function' && typeof OffscreenCanvas === 'function';
  let canvas: HTMLCanvasElement | null = null;
  let photo: Pixels | null = null;

  const send = (message: ToWorker, transfer: Transferable[] = []) =>
    worker?.postMessage(message, transfer);

  function fail(e: unknown): void {
    if (stopped) return;
    stop();
    callbacks.onError(toScanError(e));
  }

  async function openCamera(): Promise<void> {
    if (opening) return;
    opening = true;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new ScanError(
          'unsupported',
          'The camera needs a secure (HTTPS) page and a recent browser',
        );
      }
      releaseCamera();
      const opened = await navigator.mediaDevices.getUserMedia({ video: CAMERA, audio: false });
      if (stopped) {
        opened.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = opened;
      const track = opened.getVideoTracks()[0];
      track?.addEventListener('ended', onTrackEnded);
      focusContinuously(track);
      // iOS shows its own full-screen player unless these are set.
      video.playsInline = true;
      video.muted = true;
      video.setAttribute('playsinline', '');
      video.setAttribute('muted', '');
      video.srcObject = opened;
      await video.play().catch((e: unknown) => {
        // Hiding the page or a new source interrupts play(); onVisibility starts it again.
        if (!(e instanceof Error && e.name === 'AbortError')) throw e;
      });
      nextFrame();
    } finally {
      opening = false;
    }
  }

  function focusContinuously(track: MediaStreamTrack | undefined): void {
    const modes = (track?.getCapabilities?.() as { focusMode?: string[] } | undefined)?.focusMode;
    if (!modes?.includes('continuous')) return;
    track!
      .applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] })
      .catch(() => {});
  }

  function releaseCamera(): void {
    for (const t of stream?.getTracks() ?? []) {
      t.removeEventListener('ended', onTrackEnded);
      t.stop();
    }
    stream = null;
  }

  function onTrackEnded(): void {
    if (!stopped && document.visibilityState === 'visible') openCamera().catch(fail);
  }

  function onVisibility(): void {
    send({ type: 'reset' });
    if (document.visibilityState !== 'visible' || !stream) return;
    if (stream.getVideoTracks()[0]?.readyState !== 'live') {
      openCamera().catch(fail);
      return;
    }
    video.play().catch(() => {});
    nextFrame();
  }

  /** Waits for a new video frame and sends it. Each answer from the worker leads back here. */
  function nextFrame(): void {
    if (looping || finished || stopped) return;
    looping = true;
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      sendFrame().catch(fail);
    };
    // The timer keeps things moving if the browser skips the callback for camera streams.
    const timer = setTimeout(go, 'requestVideoFrameCallback' in video ? 250 : 33);
    if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(go);
  }

  async function sendFrame(): Promise<void> {
    const ready = video.readyState >= 2 && video.videoWidth > 0 && !video.paused;
    if (stopped || !ready || document.visibilityState !== 'visible') {
      looping = false;
      // While hidden, onVisibility resumes the loop.
      if (!stopped && document.visibilityState === 'visible') setTimeout(nextFrame, 100);
      return;
    }
    const time = performance.now();
    if (sendBitmaps) {
      try {
        const frame = await createImageBitmap(video);
        if (stopped) frame.close();
        else send({ type: 'frame', frame, time }, [frame]);
        return;
      } catch {
        sendBitmaps = false;
      }
    }
    if (stopped) return;
    const { data, width, height } = grab();
    const frame: Pixels = { data: data as Pixels['data'], width, height };
    send({ type: 'frame', frame, time }, [frame.data.buffer]);
  }

  function grab(): ImageData {
    canvas ??= document.createElement('canvas');
    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    }
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('No 2D canvas');
    context.drawImage(video, 0, 0);
    return context.getImageData(0, 0, canvas.width, canvas.height);
  }

  function onMessage({ data }: MessageEvent<FromWorker>): void {
    if (stopped) return;
    looping = false;
    switch (data.type) {
      case 'progress':
        callbacks.onProgress(data.progress);
        break;
      case 'result': {
        finished = true;
        photo = data.photo;
        const vehicle = vehicleById(data.vehicle)!;
        const drawing = new ImageData(data.drawing.data, data.drawing.width, data.drawing.height);
        callbacks.onProgress(data.progress);
        // onProgress may have closed the scanner.
        if (!stopped) callbacks.onResult({ vehicle, drawing });
        return;
      }
      case 'unreadable':
        if (!sendBitmaps) return fail(new Error(data.message));
        sendBitmaps = false;
        break;
      case 'failed':
        return fail(new Error(data.message));
    }
    nextFrame();
  }

  function stop(): void {
    if (stopped) return;
    stopped = true;
    document.removeEventListener('visibilitychange', onVisibility);
    worker?.terminate();
    worker = null;
    if (stream && video.srcObject === stream) {
      video.pause();
      video.srcObject = null;
    }
    releaseCamera();
    photo = null;
    canvas = null;
  }

  async function snapshot(): Promise<Blob | null> {
    let image: ImageData;
    if (photo) image = new ImageData(photo.data, photo.width, photo.height);
    else if (!stopped && stream && video.readyState >= 2 && video.videoWidth > 0) image = grab();
    else return null;
    const out = document.createElement('canvas');
    out.width = image.width;
    out.height = image.height;
    out.getContext('2d')?.putImageData(image, 0, 0);
    return new Promise((resolve) => out.toBlob(resolve, 'image/jpeg', 0.92));
  }

  document.addEventListener('visibilitychange', onVisibility);
  // Requested first and without waiting for anything, to stay within the tap that led here.
  openCamera().catch(fail);
  worker = new Worker(new URL('./scan.worker.ts', import.meta.url), { type: 'module' });
  worker.addEventListener('message', onMessage);
  worker.addEventListener('error', (e) =>
    fail(new Error(e.message || 'The scan worker did not start')),
  );
  return { stop, snapshot };
}
