// Bundles the studio, opens it in real Chrome on the GPU and takes pictures.
//   node scripts/art/shoot.mjs --out C:/tmp people:1400x620 busts:1500x300 people:1400x620@0,200,400
// Each job is sheet:WIDTHxHEIGHT[@ms,ms...]. One Chrome, one page, one scene at a time: this
// runs next to a dev server on a machine without a page file.
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { freemem } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");

export async function bundle(entry = resolve(here, "studio.tsx")) {
  const r = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: "iife",
    platform: "browser",
    target: "es2022",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    alias: { "@": root },
    logLevel: "error",
  });
  return r.outputFiles[0].text;
}

/** Without a page file Windows runs out of commit long before it runs out of memory. */
function commitLeft() {
  if (process.platform !== "win32") return Infinity;
  const kb = execFileSync("powershell", ["-NoProfile", "-Command", "(Get-CimInstance Win32_OperatingSystem).FreeVirtualMemory"], { encoding: "utf8" });
  return Number(kb) / 2 ** 20;
}

export async function openChrome() {
  const free = freemem() / 2 ** 30;
  if (free < 2.5 || commitLeft() < 1.6) throw new Error(`Only ${free.toFixed(1)} GB of memory and ${commitLeft().toFixed(1)} GB of commit free: not starting Chrome`);
  const common = ["--ignore-gpu-blocklist", "--enable-gpu", "--force_high_performance_gpu", "--hide-scrollbars", "--force-color-profile=srgb", "--disable-extensions", "--disable-background-networking", "--disable-component-update", "--renderer-process-limit=1", "--js-flags=--max-old-space-size=768"];
  for (const args of [[...common, "--use-angle=d3d11"], [...common, "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]]) {
    try {
      const browser = await chromium.launch({ channel: "chrome", headless: true, args });
      const page = await browser.newPage();
      const gpu = await page.evaluate(() => {
        const gl = document.createElement("canvas").getContext("webgl2");
        const x = gl?.getExtension("WEBGL_debug_renderer_info");
        return gl ? String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : null;
      });
      await page.close();
      if (gpu) return { browser, gpu };
      await browser.close();
    } catch (e) {
      console.warn("chrome:", e instanceof Error ? e.message.split("\n")[0] : e);
    }
  }
  throw new Error("No WebGL2 in Chrome");
}

const face = (name, file, weight) => `@font-face{font-family:"${name}";font-weight:${weight};src:url(data:font/woff2;base64,${readFileSync(resolve(root, "app/fonts", file)).toString("base64")})}`;
const FONTS = `${face("S1", "stencil.woff2", 400)}${face("S2", "stencil-ext.woff2", 400)}${face("C1", "chakra-700.woff2", 700)}${face("C2", "chakra-ext-700.woff2", 700)}:root{--ff-stencil:S1;--ff-stencil-ext:S2;--ff-chakra:C1;--ff-chakra-ext:C2}`;

export async function openStudio(browser, code, { width, height, ratio = 2, quality = 1, css = "", background = "#ffffff" }) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const errors = [];
  page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e.stack ?? e)));
  await page.setContent(`<!doctype html><style>${FONTS}html,body{margin:0;background:${background}}#root{position:relative;width:${width}px;height:${height}px;overflow:hidden}${css}</style><div id="root"></div>`);
  await page.evaluate(([r, q]) => (globalThis.__paddleStudio = { manual: true, ratio: r, quality: q, probes: [] }), [ratio, quality]);
  await page.addScriptTag({ content: code });
  return { page, errors };
}

/** Unmount every scene and complain about anything left on the GPU. */
export async function closeScenes(page) {
  const left = await page.evaluate(() => [...globalThis.__paddleStudio.probes].map((p) => ({ name: p.name, ...p.close() })));
  for (const l of left) if (l.geometries || l.textures) console.log(`LEAK in ${l.name}: ${l.geometries} geometries, ${l.textures} textures`);
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const take = (name, fallback) => {
    const i = args.indexOf(`--${name}`);
    return i < 0 ? fallback : args.splice(i, 2)[1];
  };
  const out = resolve(take("out", "."));
  const ratio = Number(take("ratio", "2"));
  mkdirSync(out, { recursive: true });
  const code = await bundle();
  const { browser, gpu } = await openChrome();
  console.log(gpu.replace(/^ANGLE \(\w+, |\(0x.*$/g, ""));
  try {
    const { page, errors } = await openStudio(browser, code, { width: 800, height: 600, ratio });
    await page.addStyleTag({ content: "canvas{opacity:1!important;transition:none!important}" });
    for (const job of args) {
      const [, chain, w, h, at] = /^([\w~>-]+):(\d+)x(\d+)(?:@([\d,]+))?$/.exec(job) ?? [];
      const [name, ...then] = (chain ?? "").split(">");
      if (!name) throw new Error(`Cannot read job "${job}"`);
      await page.setViewportSize({ width: Number(w), height: Number(h) });
      await page.evaluate(([W, H]) => Object.assign(document.getElementById("root").style, { width: `${W}px`, height: `${H}px` }), [w, h]);
      const ms = await page.evaluate((s) => {
        const t = performance.now();
        globalThis.mountSheet(s);
        return Math.round(performance.now() - t);
      }, name);
      await page.evaluate(() => document.fonts.ready);
      // "hall~10~idle>hall~10~bid": settle in the first state for two seconds, then switch
      for (const next of then) {
        await page.evaluate((n) => {
          globalThis.__paddleStudio.probes.forEach((p) => p.advance(2000));
          globalThis.mountSheet(n);
        }, next);
      }
      const label = chain.replace(/[~>]/g, "_") + (w < 600 ? "_phone" : "");
      const times = (at ?? "400").split(",").map(Number);
      let last = 0;
      for (const [i, t] of times.entries()) {
        await page.evaluate((d) => globalThis.__paddleStudio.probes.forEach((p) => p.advance(d)), Math.max(1, t - last));
        last = t;
        await page.screenshot({ path: `${out}/${label}${times.length > 1 ? `-${i}` : ""}.png` });
      }
      const info = await page.evaluate(() => globalThis.__paddleStudio.probes.map((p) => p.info()));
      console.log(name, `built in ${ms} ms`, JSON.stringify(info));
      await closeScenes(page);
      await page.evaluate(() => globalThis.unmountSheet());
    }
    if (errors.length) console.log("ERRORS\n" + errors.slice(0, 8).join("\n").slice(0, 3000));
  } finally {
    await browser.close();
  }
}
