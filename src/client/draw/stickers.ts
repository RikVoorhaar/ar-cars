/** Stickers, drawn in a box of 100 by 100. */
export interface StickerShape {
  d: string;
  fill?: string;
  stroke?: string;
  width?: number;
}
export interface Sticker {
  id: string;
  name: string;
  shapes: StickerShape[];
}

const INK = '#3a2b33';
const round = (n: number) => Math.round(n * 100) / 100;
const oval = (x: number, y: number, rx: number, ry = rx) =>
  `M${x - rx} ${y}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`;
const on = (fill: string, ...d: string[]): StickerShape => ({ fill, d: d.join('') });
const line = (stroke: string, width: number, d: string): StickerShape => ({ stroke, width, d });
const eyes = (x: number, y: number, apart: number, r = 5): StickerShape[] => [
  on(INK, oval(x - apart, y, r), oval(x + apart, y, r)),
  on('#ffffff', oval(x - apart + r * 0.3, y - r * 0.35, r * 0.35)),
  on('#ffffff', oval(x + apart + r * 0.3, y - r * 0.35, r * 0.35)),
];
const smile = (x: number, y: number, w: number, width = 3.5): StickerShape =>
  line(INK, width, `M${x - w} ${y}Q${x} ${y + w * 1.3} ${x + w} ${y}`);

function star(points: number, outer: number, inner: number, x = 50, y = 50, turn = -90): string {
  const corners: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = ((turn + (i * 180) / points) * Math.PI) / 180;
    const r = i % 2 ? inner : outer;
    corners.push(`${round(x + Math.cos(a) * r)} ${round(y + Math.sin(a) * r)}`);
  }
  return `M${corners.join('L')}Z`;
}
const petals = (n: number, reach: number, r: number, x = 50, y = 50) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return oval(round(x + Math.sin(a) * reach), round(y - Math.cos(a) * reach), r);
  }).join('');
const arc = (r: number) => `M${50 - r} 74A${r} ${r} 0 0 1 ${50 + r} 74`;

export const STICKERS: readonly Sticker[] = [
  {
    id: 'heart',
    name: 'Heart',
    shapes: [
      on(
        '#ff4d6d',
        'M50 88C12 60 8 42 10 32C14 12 40 10 50 30C60 10 86 12 90 32C92 42 88 60 50 88Z',
      ),
      line('#ffb3c1', 6, 'M21 36Q23 25 33 24'),
    ],
  },
  {
    id: 'star',
    name: 'Star',
    shapes: [
      { d: star(5, 42, 21, 50, 53), fill: '#ffd23f', stroke: '#ffd23f', width: 8 },
      ...eyes(50, 51, 10, 4.5),
      smile(50, 60, 8),
    ],
  },
  {
    id: 'smiley',
    name: 'Smiley',
    shapes: [
      on('#ffd23f', oval(50, 50, 42)),
      on('#ff9f6b', oval(24, 58, 7, 5), oval(76, 58, 7, 5)),
      ...eyes(50, 42, 15, 6.5),
      on('#b3374a', 'M28 58Q50 66 72 58Q68 80 50 80Q32 80 28 58Z'),
      on('#ff8fa3', 'M38 74Q50 64 62 74Q57 80 50 80Q43 80 38 74Z'),
    ],
  },
  {
    id: 'rainbow',
    name: 'Rainbow',
    shapes: [
      ...['#f2545b', '#ff9248', '#ffd23f', '#3ccf74', '#3d8bfd', '#9b5de5'].map((c, i) =>
        line(c, 6.6, arc(41 - i * 6)),
      ),
      on('#ffffff', oval(17, 75, 13, 9), oval(26, 69, 9), oval(33, 76, 9, 8)),
      on('#ffffff', oval(83, 75, 13, 9), oval(74, 69, 9), oval(67, 76, 9, 8)),
      on('#dcecf9', oval(24, 80, 13, 4), oval(76, 80, 13, 4)),
    ],
  },
  {
    id: 'flower',
    name: 'Flower',
    shapes: [
      on('#ff7fb0', petals(6, 25, 17)),
      on('#ffb3d1', petals(6, 25, 8)),
      on('#ffd23f', oval(50, 50, 17)),
      ...eyes(50, 48, 6, 3.2),
      smile(50, 53, 5, 2.5),
    ],
  },
  {
    id: 'sun',
    name: 'Sun',
    shapes: [
      { d: star(10, 44, 30), fill: '#ff9f1c', stroke: '#ff9f1c', width: 4 },
      on('#ffd23f', oval(50, 50, 28)),
      on('#ff9f6b', oval(34, 56, 5, 4), oval(66, 56, 5, 4)),
      ...eyes(50, 46, 10, 4.5),
      smile(50, 55, 9),
    ],
  },
  {
    id: 'lightning',
    name: 'Lightning',
    shapes: [
      {
        d: 'M58 8L22 56H46L36 92L78 40H54L66 8Z',
        fill: '#ffd23f',
        stroke: '#ff9f1c',
        width: 6,
      },
    ],
  },
  {
    id: 'cat',
    name: 'Cat',
    shapes: [
      on('#f49a3f', 'M16 50L16 12L42 26H58L84 12L84 50Z'),
      on('#f49a3f', oval(50, 55, 37, 32)),
      on('#ffb9c6', 'M23 34L22 23L33 29Z', 'M77 34L78 23L67 29Z'),
      line('#c96d1f', 4, 'M50 25V36M40 27L42 36M60 27L58 36'),
      on('#fff1dd', oval(50, 68, 17, 12)),
      ...eyes(50, 52, 15, 6),
      on('#e8677a', 'M44 61H56L50 67Z'),
      line(INK, 2.8, 'M50 67Q48 74 41 72M50 67Q52 74 59 72'),
      line(INK, 2, 'M12 58L28 62M11 68L28 67M88 58L72 62M89 68L72 67'),
    ],
  },
  {
    id: 'dog',
    name: 'Dog',
    shapes: [
      on('#c68a55', oval(50, 50, 33, 35)),
      on(
        '#7d4e2b',
        'M24 22C4 20 6 62 17 70C28 72 26 40 32 26Z',
        'M76 22C96 20 94 62 83 70C72 72 74 40 68 26Z',
      ),
      on('#fff1dd', oval(50, 66, 20, 18), oval(50, 34, 7, 18)),
      ...eyes(50, 46, 14, 5.5),
      on(INK, oval(50, 58, 8, 6)),
      on('#ff7b92', 'M43 73H57V80A7 7 0 0 1 43 80Z'),
      line(INK, 3, 'M50 63V70M50 70Q42 76 36 69M50 70Q58 76 64 69'),
    ],
  },
  {
    id: 'dinosaur',
    name: 'Dinosaur',
    shapes: [
      on('#ff9248', 'M44 32L36 26L38 38L27 37L32 48L21 50L28 58L16 63L26 69Z'),
      on(
        '#4fbf67',
        'M46 24C46 12 62 8 76 12C90 15 94 26 88 34C82 40 72 39 68 40C70 54 72 66 66 76V90H54V80H44V90H32V76C22 78 12 76 6 66C18 70 26 64 32 54C40 42 48 38 46 24Z',
      ),
      on('#c9f0a8', 'M60 44C62 56 62 66 56 74C50 78 44 76 42 72C50 64 54 54 54 44Z'),
      on('#4fbf67', oval(70, 54, 9, 4)),
      ...eyes(68, 22, 0, 5),
      line(INK, 3, 'M74 33Q82 34 87 28'),
    ],
  },
  {
    id: 'butterfly',
    name: 'Butterfly',
    shapes: [
      on(
        '#9b5de5',
        'M50 50C40 14 8 8 8 32C8 48 28 56 50 52Z',
        'M50 50C60 14 92 8 92 32C92 48 72 56 50 52Z',
      ),
      on(
        '#ff6fae',
        'M50 52C28 52 14 64 22 80C32 94 46 78 50 58Z',
        'M50 52C72 52 86 64 78 80C68 94 54 78 50 58Z',
      ),
      on('#ffd23f', oval(24, 32, 8), oval(76, 32, 8), oval(32, 73, 6), oval(68, 73, 6)),
      line(INK, 3, 'M50 30Q46 18 38 17M50 30Q54 18 62 17'),
      on(INK, oval(50, 54, 5, 25)),
    ],
  },
  {
    id: 'frog',
    name: 'Frog',
    shapes: [
      on('#55c04f', oval(50, 60, 40, 30), oval(28, 30, 15), oval(72, 30, 15)),
      on('#ffffff', oval(28, 29, 10), oval(72, 29, 10)),
      on(INK, oval(29, 31, 5.5), oval(71, 31, 5.5)),
      on('#ff9db0', oval(20, 60, 7, 5), oval(80, 60, 7, 5)),
      on('#2f8f3e', oval(45, 48, 2), oval(55, 48, 2)),
      line(INK, 3.6, 'M24 64Q50 88 76 64'),
    ],
  },
  {
    id: 'giraffe',
    name: 'Giraffe',
    shapes: [
      line('#f5b942', 6, 'M38 26L36 12M58 26L60 12'),
      on('#8a5a36', oval(36, 11, 5), oval(60, 11, 5)),
      on('#f5b942', 'M30 24H66C70 36 66 44 66 52L72 92H34L36 60C26 54 26 36 30 24Z'),
      on(
        '#f5b942',
        'M30 34C20 24 12 30 16 38C22 42 28 40 30 38Z',
        'M66 34C76 24 84 30 80 38C74 42 68 40 66 38Z',
      ),
      on(
        '#b9702f',
        oval(44, 72, 5, 6),
        oval(60, 66, 5),
        oval(56, 82, 6, 5),
        oval(42, 87, 4),
        oval(56, 30, 4),
      ),
      on('#ffe3a8', oval(47, 53, 19, 12)),
      ...eyes(48, 37, 11, 4.8),
      on('#8a5a36', oval(41, 50, 2.2), oval(53, 50, 2.2)),
      smile(47, 56, 7, 3),
    ],
  },
  {
    id: 'tractor',
    name: 'Tractor',
    shapes: [
      on('#f2545b', 'M24 26H54V48H86V70H20V44Z'),
      on('#bfe8ff', 'M31 32H48V48H31Z'),
      on('#7d8493', 'M68 28H75V48H68Z'),
      on(INK, oval(34, 68, 22), oval(77, 76, 14)),
      on('#ffd23f', oval(34, 68, 11), oval(77, 76, 6.5)),
      on(INK, oval(34, 68, 3.5)),
      on('#fff3b8', oval(82, 55, 4)),
    ],
  },
  {
    id: 'plane',
    name: 'Plane',
    shapes: [
      on('#ff9f1c', 'M8 24H22L34 48H16Z'),
      on('#3d8bfd', 'M12 46H66C84 46 94 54 94 60C94 68 82 72 66 72H34C20 72 12 60 12 46Z'),
      on('#bfe8ff', 'M70 50C80 50 86 54 88 58H70Z'),
      on('#ffffff', oval(32, 56, 4.5), oval(45, 56, 4.5), oval(58, 56, 4.5)),
      on('#ff9f1c', 'M40 64H64L44 90H30Z'),
    ],
  },
];

/** Width of the white edge around a sticker. */
const EDGE = 4;

/** A sticker as pixels, with a white edge as if it was cut out. */
export function renderSticker(sticker: Sticker, size: number): ImageData {
  const make = () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('No 2D canvas available');
    return { canvas, ctx };
  };
  const inner = make();
  const scale = size / (100 + EDGE * 2);
  inner.ctx.scale(scale, scale);
  inner.ctx.translate(EDGE, EDGE);
  inner.ctx.lineCap = inner.ctx.lineJoin = 'round';
  for (const { d, fill, stroke, width } of sticker.shapes) {
    const path = new Path2D(d);
    if (fill) {
      inner.ctx.fillStyle = fill;
      inner.ctx.fill(path);
    }
    if (stroke) {
      inner.ctx.strokeStyle = stroke;
      inner.ctx.lineWidth = width ?? 3;
      inner.ctx.stroke(path);
    }
  }
  const edge = make();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    edge.ctx.drawImage(inner.canvas, Math.cos(a) * EDGE * scale, Math.sin(a) * EDGE * scale);
  }
  edge.ctx.globalCompositeOperation = 'source-in';
  edge.ctx.fillStyle = '#ffffff';
  edge.ctx.fillRect(0, 0, size, size);
  edge.ctx.globalCompositeOperation = 'source-over';
  edge.ctx.drawImage(inner.canvas, 0, 0);
  return edge.ctx.getImageData(0, 0, size, size);
}
