import type { Point } from '../../shared/page.ts';
import type { VehicleDef } from '../../shared/vehicles/index.ts';

export interface PageDetection {
  vehicle: VehicleDef;
  /** Image positions of the 16 marker corners: marker TL, TR, BR, BL, each clockwise from its own TL. */
  corners: Point[];
}
export interface ScanResult {
  vehicle: VehicleDef;
  /** Flattened, white-balanced drawing, TEXTURE size. */
  drawing: ImageData;
}
/** What the viewfinder shows while searching. */
export interface ScanProgress {
  /** Which corner markers are currently seen: TL, TR, BR, BL. */
  seen: [boolean, boolean, boolean, boolean];
  /** 0..1, how close to automatic capture. */
  steadiness: number;
  /** Marker outlines in video pixel coordinates, for the overlay. */
  outlines: Point[][];
}
/**
 * ./detect.ts   detectPage(image: ImageData): PageDetection | null   (pure)
 * ./rectify.ts  rectify(image: ImageData, detection: PageDetection): ImageData   (pure)
 * ./scanner.ts  startScanner(video, callbacks): Scanner   (camera + worker + capture logic)
 */
export interface ScannerCallbacks {
  onProgress(p: ScanProgress): void;
  onResult(r: ScanResult): void;
  onError(e: Error): void;
}
export interface Scanner {
  stop(): void;
  /** Current full frame for debug uploads, or null if the camera is not running. */
  snapshot(): Promise<Blob | null>;
}
