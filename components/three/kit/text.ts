import { CanvasTexture, LinearFilter, SRGBColorSpace } from "three";

const FALLBACK = { stencil: "Impact, sans-serif", display: "'Trebuchet MS', sans-serif" };

/** The site's own fonts, read from the CSS variables app/fonts.ts sets on <html>. */
export function fontStack(kind: "stencil" | "display"): string {
  const css = getComputedStyle(document.documentElement);
  const key = kind === "stencil" ? "--ff-stencil" : "--ff-chakra";
  return [css.getPropertyValue(key), css.getPropertyValue(`${key}-ext`), FALLBACK[kind]].map((s) => s.trim()).filter(Boolean).join(", ");
}

/** A canvas that is also a texture. `draw` runs again once the web fonts have arrived. */
export class TextPanel {
  readonly texture: CanvasTexture;
  private readonly canvas = document.createElement("canvas");
  private readonly g: CanvasRenderingContext2D | null;
  private alive = true;

  constructor(width: number, height: number, private paint: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
    this.canvas.width = width;
    this.canvas.height = height;
    this.g = this.canvas.getContext("2d");
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.generateMipmaps = false;
    this.texture.minFilter = LinearFilter;
    this.texture.anisotropy = 4;
    const again = (): void => {
      if (this.alive) this.draw();
    };
    for (const font of [`400 40px ${fontStack("stencil")}`, `700 40px ${fontStack("display")}`]) document.fonts.load(font, "A1₹").then(again, () => undefined);
  }
  draw(paint?: (g: CanvasRenderingContext2D, w: number, h: number) => void): void {
    if (paint) this.paint = paint;
    if (!this.g) return;
    this.g.setTransform(1, 0, 0, 1, 0, 0);
    this.g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.paint(this.g, this.canvas.width, this.canvas.height);
    this.texture.needsUpdate = true;
  }
  get size(): readonly [number, number] {
    return [this.canvas.width, this.canvas.height];
  }
  /** A texture cannot change size once uploaded, so this drops the old one first. */
  resize(width: number, height: number): void {
    if (this.canvas.width === width && this.canvas.height === height) return;
    this.texture.dispose();
    this.canvas.width = width;
    this.canvas.height = height;
    this.draw();
  }
  dispose(): void {
    this.alive = false;
    this.texture.dispose();
    this.canvas.width = this.canvas.height = 0;
  }
}

/** Largest font size up to `size` at which the text fits. */
export function fit(g: CanvasRenderingContext2D, text: string, weight: number, family: string, size: number, width: number): number {
  g.font = `${weight} ${size}px ${family}`;
  const w = g.measureText(text).width;
  const px = w > width ? (size * width) / w : size;
  g.font = `${weight} ${px}px ${family}`;
  return px;
}
