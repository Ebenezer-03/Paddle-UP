// Renders every picture in public/art from the real scenes.
//   node scripts/art/render.mjs            all of them
//   node scripts/art/render.mjs hero og    only those
import sharp from "sharp";
import { mkdirSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { bundle, closeScenes, openChrome, openStudio } from "./shoot.mjs";

const out = resolve(dirname(fileURLToPath(import.meta.url)), "../../public/art");
const SS = 2; // drawn at twice the size, then scaled down

/** scene: name in shots.tsx or sheets.ts. then: a second state to switch to once the first has settled. */
const ART = {
  hero: { file: "hero.webp", scene: "hero", w: 1920, h: 1013, css: [1440, 760], at: 30, quality: 84 },
  "hero-tall": { file: "hero-tall.webp", scene: "hero", w: 1080, h: 1717, css: [390, 620], at: 30, quality: 82 },
  hall: { file: "hall.webp", scene: "hall~10~idle", then: "hall~10~poster", w: 1920, h: 1080, css: [960, 540], at: 900, quality: 84 },
  "card-franchise": { file: "card-franchise.webp", scene: "franchise", w: 900, h: 900, css: [900, 900], at: 20, quality: 88, alpha: true },
  "card-paddle": { file: "card-paddle.webp", scene: "paddle", w: 900, h: 900, css: [900, 900], at: 20, quality: 88, alpha: true },
  "card-season": { file: "card-season.webp", scene: "season", w: 900, h: 900, css: [900, 900], at: 20, quality: 88, alpha: true },
  og: { file: "og.png", scene: "hall~10~idle", then: "hall~10~og", w: 1200, h: 630, css: [900, 472], at: 900 },
};

const wanted = process.argv.slice(2);
const unknown = wanted.filter((n) => !ART[n]);
if (unknown.length) throw new Error(`Unknown picture: ${unknown.join(", ")}. Choose from ${Object.keys(ART).join(", ")}`);
mkdirSync(out, { recursive: true });

const code = await bundle();
const { browser, gpu } = await openChrome();
console.log(gpu);
try {
  for (const [name, a] of Object.entries(ART)) {
    if (wanted.length && !wanted.includes(name)) continue;
    const [width, height] = a.css;
    const { page, errors } = await openStudio(browser, code, { width, height, ratio: (a.w / width) * SS, quality: 2, background: "transparent" });
    await page.evaluate((s) => globalThis.mountSheet(s), a.scene);
    await page.evaluate(() => document.fonts.ready);
    if (a.then) {
      await page.evaluate((s) => {
        globalThis.__paddleStudio.probes.forEach((p) => p.advance(2000));
        globalThis.mountSheet(s);
      }, a.then);
    }
    const data = await page.evaluate((ms) => {
      globalThis.__paddleStudio.probes.forEach((p) => p.advance(ms));
      return document.querySelector("canvas").toDataURL("image/png");
    }, a.at);
    let img = sharp(Buffer.from(data.split(",")[1], "base64")).resize(a.w, a.h, { fit: "cover", kernel: "lanczos3" });
    if (!a.alpha) img = img.flatten({ background: "#0c0a1d" });
    const file = resolve(out, a.file);
    if (a.file.endsWith(".png")) await img.png({ palette: true, quality: 92, effort: 9 }).toFile(file);
    else await img.webp({ quality: a.quality, alphaQuality: 95, effort: 6 }).toFile(file);
    console.log(`${a.file}  ${a.w}x${a.h}  ${Math.round(statSync(file).size / 1024)} kB`);
    if (errors.length) console.log("ERRORS", errors.slice(0, 3).join("\n").slice(0, 1200));
    await closeScenes(page);
    await page.close();
  }
} finally {
  await browser.close();
}
