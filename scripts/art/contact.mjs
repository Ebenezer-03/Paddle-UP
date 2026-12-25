// Pastes pictures under each other so one look covers a whole run.
//   node scripts/art/contact.mjs out.png a.png b.png ...   [--cols 2] [--width 1400]
import sharp from "sharp";

const args = process.argv.slice(2);
const take = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? fallback : args.splice(i, 2)[1];
};
const cols = Number(take("cols", "1"));
const width = Math.floor(Number(take("width", "1400")) / cols);
const [out, ...files] = args;
const cells = await Promise.all(files.map(async (f) => ({ data: await sharp(f).resize({ width }).png().toBuffer({ resolveWithObject: true }) })));
let y = 0;
const layers = [];
for (let i = 0; i < cells.length; i += cols) {
  const row = cells.slice(i, i + cols);
  row.forEach((c, j) => layers.push({ input: c.data.data, left: j * width, top: y }));
  y += Math.max(...row.map((c) => c.data.info.height)) + 4;
}
await sharp({ create: { width: width * cols, height: y, channels: 3, background: "#888" } }).composite(layers).png().toFile(out);
