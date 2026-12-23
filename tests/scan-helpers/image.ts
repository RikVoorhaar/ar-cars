/** Node has no ImageData; give it the minimum the scan code uses. */
class NodeImageData {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
  readonly colorSpace = 'srgb';
  constructor(data: Uint8ClampedArray | number, width: number, height?: number) {
    if (typeof data === 'number') {
      this.width = data;
      this.height = width;
      this.data = new Uint8ClampedArray(data * width * 4);
    } else {
      this.data = data;
      this.width = width;
      this.height = height ?? data.length / 4 / width;
    }
  }
}
globalThis.ImageData ??= NodeImageData as unknown as typeof ImageData;

export type Random = () => number;

/** Mulberry32: small seeded generator, so every scene can be reproduced. */
export function random(seed: number): Random {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const between = (r: Random, min: number, max: number) => min + r() * (max - min);
export const pick = <T>(r: Random, list: readonly T[]): T => list[Math.floor(r() * list.length)]!;

export const toLinear = Float32Array.from({ length: 256 }, (_, i) => {
  const v = i / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
});
const ENCODE = Float32Array.from({ length: 4097 }, (_, i) => {
  const v = i / 4096;
  return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
});
export function encode(v: number): number {
  return ENCODE[Math.min(4096, Math.max(0, Math.round(v * 4096)))]!;
}

/** CIE76 color difference; about 2 is just noticeable, 10 is clearly another shade. */
export function deltaE(a: readonly number[], b: readonly number[]): number {
  const [p, q] = [a, b].map((rgb) => {
    const [r, g, l] = rgb.map((v) => toLinear[Math.min(255, Math.max(0, Math.round(v)))]!) as [
      number,
      number,
      number,
    ];
    const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    const x = f((0.4124 * r + 0.3576 * g + 0.1805 * l) / 0.9505);
    const y = f(0.2126 * r + 0.7152 * g + 0.0722 * l);
    const z = f((0.0193 * r + 0.1192 * g + 0.9505 * l) / 1.089);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }) as [number[], number[]];
  return Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!);
}
