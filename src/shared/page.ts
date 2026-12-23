/**
 * Geometry of a printed coloring page. All units are millimetres, origin at the
 * top-left of an A4 landscape sheet, x right, y down.
 */
export interface Point {
  x: number;
  y: number;
}
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const PAGE = { width: 297, height: 210 } as const;

/** js-aruco2 dictionary name. 250 IDs, so 62 vehicle types of 4 markers each. */
export const MARKER_DICTIONARY = 'ARUCO_MIP_36h12';
/** Outer size of a marker, including its black border. */
export const MARKER_SIZE = 28;
export const MARKER_MARGIN = 10;

/** Top-left of each marker, in the order: top-left, top-right, bottom-right, bottom-left. */
export const MARKER_ORIGINS: readonly [Point, Point, Point, Point] = [
  { x: MARKER_MARGIN, y: MARKER_MARGIN },
  { x: PAGE.width - MARKER_MARGIN - MARKER_SIZE, y: MARKER_MARGIN },
  { x: PAGE.width - MARKER_MARGIN - MARKER_SIZE, y: PAGE.height - MARKER_MARGIN - MARKER_SIZE },
  { x: MARKER_MARGIN, y: PAGE.height - MARKER_MARGIN - MARKER_SIZE },
];

/** The part of the page that becomes the vehicle texture. */
export const DRAWING: Rect = { x: 33.5, y: 47.5, width: 230, height: 115 };
/** Pixel size of the flattened drawing (same 2:1 aspect as DRAWING). */
export const TEXTURE = { width: 1024, height: 512 } as const;

/** Marker `corner` (0 TL, 1 TR, 2 BR, 3 BL) of the vehicle type with this page index. */
export function markerId(pageIndex: number, corner: number): number {
  return pageIndex * 4 + corner;
}

export function decodeMarkerId(id: number): { pageIndex: number; corner: number } {
  return { pageIndex: Math.floor(id / 4), corner: id % 4 };
}

/** The four corners of a marker on the page, clockwise from its top-left. */
export function markerCorners(corner: number): [Point, Point, Point, Point] {
  const o = MARKER_ORIGINS[corner];
  if (!o) throw new RangeError(`corner ${corner}`);
  const s = MARKER_SIZE;
  return [o, { x: o.x + s, y: o.y }, { x: o.x + s, y: o.y + s }, { x: o.x, y: o.y + s }];
}
