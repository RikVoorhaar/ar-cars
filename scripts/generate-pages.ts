/** Writes public/print/<id>.pdf, a vector A4 landscape coloring page, and an <id>.svg preview for every vehicle. */
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { LineCapStyle, LineJoinStyle, PDFDocument, StandardFonts, rgb, setLineJoin } from 'pdf-lib';
import { PAGE } from '../src/shared/page.ts';
import { PAGE_TITLE, pageShapes, pageSvg } from '../src/shared/pageSvg.ts';
import { VEHICLES, type VehicleDef } from '../src/shared/vehicles/index.ts';

const MM = 72 / 25.4;
const COLORS = { black: rgb(0, 0, 0), white: rgb(1, 1, 1) };

async function pagePdf(def: VehicleDef): Promise<Uint8Array> {
  const pdf = await PDFDocument.create({ updateMetadata: false });
  // Fixed dates keep the output identical between runs.
  const date = new Date('2026-01-01T00:00:00Z');
  pdf.setCreationDate(date);
  pdf.setModificationDate(date);
  pdf.setTitle(`AR Cars: ${def.name}`);
  const page = pdf.addPage([PAGE.width * MM, PAGE.height * MM]);
  page.pushOperators(setLineJoin(LineJoinStyle.Round));
  for (const { d, fill, stroke } of pageShapes(def)) {
    page.drawSvgPath(d, {
      x: 0,
      y: PAGE.height * MM,
      scale: MM,
      ...(fill && { color: COLORS[fill] }),
      ...(stroke && {
        borderColor: COLORS.black,
        borderWidth: stroke,
        borderLineCap: LineCapStyle.Round,
      }),
    });
  }
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const size = PAGE_TITLE.size * MM;
  page.drawText(def.name, {
    x: PAGE_TITLE.x * MM - font.widthOfTextAtSize(def.name, size) / 2,
    y: (PAGE.height - PAGE_TITLE.y) * MM,
    size,
    font,
  });
  return pdf.save();
}

const folder = fileURLToPath(new URL('../public/print/', import.meta.url));
await mkdir(folder, { recursive: true });
for (const def of VEHICLES) {
  await Bun.write(`${folder}${def.id}.pdf`, await pagePdf(def));
  await Bun.write(`${folder}${def.id}.svg`, pageSvg(def));
  console.log(`public/print/${def.id}.pdf`);
}
