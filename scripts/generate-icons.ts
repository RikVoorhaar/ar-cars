import { Resvg } from '@resvg/resvg-js';

const svg = await Bun.file('public/icon.svg').text();
for (const size of [180, 512]) {
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();
  await Bun.write(`public/icon-${size}.png`, png);
}
