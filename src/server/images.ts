export interface ImageInfo {
  kind: 'png' | 'jpeg';
  width: number;
  height: number;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const IHDR = 0x49484452;

/** Reads the format and size from the bytes themselves. Undefined when it is not a PNG or JPEG. */
export function inspectImage(bytes: Uint8Array): ImageInfo | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return inspectPng(view) ?? inspectJpeg(view);
}

function inspectPng(view: DataView): ImageInfo | undefined {
  if (view.byteLength < 33 || PNG_SIGNATURE.some((b, i) => view.getUint8(i) !== b)) return;
  if (view.getUint32(8) !== 13 || view.getUint32(12) !== IHDR) return;
  return { kind: 'png', width: view.getUint32(16), height: view.getUint32(20) };
}

function inspectJpeg(view: DataView): ImageInfo | undefined {
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return;
  let at = 2;
  while (at + 9 <= view.byteLength) {
    if (view.getUint8(at) !== 0xff) return;
    const marker = view.getUint8(at + 1);
    if (marker === 0xff) {
      // padding before a marker
      at++;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) return; // image data or end before any frame header
    // C0..CF are frame headers, except C4 (Huffman tables), C8 (reserved) and CC (arithmetic coding).
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { kind: 'jpeg', height: view.getUint16(at + 5), width: view.getUint16(at + 7) };
    }
    const length = view.getUint16(at + 2);
    if (length < 2) return;
    at += 2 + length;
  }
}
