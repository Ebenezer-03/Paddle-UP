import { InstancedMesh, Light, Mesh, NeutralToneMapping, PCFShadowMap, Points, SkinnedMesh, SRGBColorSpace, Texture, WebGLRenderer, type Camera, type Material, type Object3D } from "three";

/** One 3D scene: what to draw and how it moves. Knows nothing about the page. */
export interface View {
  scene: Object3D;
  camera: Camera;
  /** Size in CSS px. */
  resize(width: number, height: number): void;
  /** t: seconds since the scene started. dt: seconds since the last frame, 0 for a still. */
  tick(t: number, dt: number): void;
  dispose(): void;
}

export interface ViewContext {
  renderer: WebGLRenderer;
  /** The visitor asked for less motion: no drift, no confetti, settle at once. */
  still: boolean;
  /** Shadow map scale, 1 on screen and more for the pre-rendered art. */
  quality: number;
}

export interface StageOptions {
  /** Called again when a lost graphics context comes back. */
  build(ctx: ViewContext): View;
  alpha?: boolean;
  exposure?: number;
  maxRatio?: number;
  onReady?(): void;
  /** WebGL is missing, or its context was lost: show the picture instead. */
  onGone?(): void;
}

export interface Stage {
  /** Draw for this many more seconds even with reduced motion. Call after changing the scene. */
  wake(seconds?: number): void;
  close(): void;
}

/** What scripts/art and the preview page use to step scenes by hand. */
export interface StageProbe {
  name: string;
  advance(ms: number, frames?: number): void;
  /** Unmounts and returns what is still on the GPU. Anything but zero is a leak. */
  close(): { geometries: number; textures: number };
  info(): { calls: number; triangles: number; geometries: number; textures: number; programs: number };
}
interface Studio {
  manual: boolean;
  ratio: number;
  quality: number;
  probes: StageProbe[];
}
declare global {
  var __paddleStudio: Studio | undefined;
}

/**
 * Gives back everything a scene put on the GPU: geometry, materials and their textures, bones,
 * instance buffers and shadow maps. Safe to call twice.
 */
export function freeScene(root: Object3D): void {
  root.traverse((o) => {
    if (o instanceof Mesh || o instanceof Points) {
      o.geometry.dispose();
      for (const m of (Array.isArray(o.material) ? o.material : [o.material]) as Material[]) {
        for (const v of Object.values(m)) if (v instanceof Texture) v.dispose();
        m.dispose();
      }
    }
    if (o instanceof SkinnedMesh) o.skeleton.dispose();
    if (o instanceof InstancedMesh) o.dispose();
    if (o instanceof Light) o.dispose();
  });
  root.clear();
}

/**
 * Owns the canvas and the frame loop: sizing, pixel ratio, pausing when nobody can see it,
 * context loss, reduced motion and cleaning up.
 */
export function openStage(host: HTMLElement, options: StageOptions): Stage {
  const studio = globalThis.__paddleStudio;
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity .45s ease-out";
  canvas.setAttribute("aria-hidden", "true");

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: options.alpha ?? false, powerPreference: "high-performance", preserveDrawingBuffer: Boolean(studio) });
  } catch {
    options.onGone?.();
    return { wake() {}, close() {} };
  }
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = options.exposure ?? 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  if (options.alpha) renderer.setClearColor(0x000000, 0);
  host.appendChild(canvas);

  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let view: View | null = null;
  let frame = 0;
  let last = 0;
  let time = 0;
  let onScreen = true;
  let shown = false;
  let awakeUntil = 0;
  let ratio = Math.min(window.devicePixelRatio || 1, options.maxRatio ?? 2);
  let slow = 0;
  let width = 0;
  let height = 0;
  let calls = 0;
  let triangles = 0;

  const build = (): void => {
    view = options.build({ renderer, still: motion.matches, quality: studio?.quality ?? 1 });
    if (width > 0) view.resize(width, height);
  };

  const draw = (dt: number): void => {
    if (!view || width === 0) return;
    time += dt;
    view.tick(time, dt);
    renderer.info.reset();
    renderer.render(view.scene, view.camera);
    calls = renderer.info.render.calls;
    triangles = renderer.info.render.triangles;
    if (!shown) {
      shown = true;
      canvas.style.opacity = "1";
      options.onReady?.();
    }
  };

  const loop = (now: number): void => {
    frame = requestAnimationFrame(loop);
    const gap = now - last;
    if (gap < 10.5) return; // 120 Hz and faster screens get every second frame
    last = now;
    if (motion.matches && now > awakeUntil) return;
    // Drop resolution on machines that cannot keep up; never bounce back and forth.
    if (gap > 24 && gap < 200) slow++;
    else slow = Math.max(0, slow - 0.5);
    if (slow > 50 && ratio > 1) {
      ratio = Math.max(1, ratio * 0.78);
      slow = 0;
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
    }
    draw(Math.min(gap / 1000, 0.05));
  };

  const run = (): void => {
    const live = onScreen && !document.hidden && view !== null && !studio?.manual;
    if (live && !frame) {
      last = performance.now() - 16;
      frame = requestAnimationFrame(loop);
    } else if (!live && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };

  const wake = (seconds = 1.2): void => {
    awakeUntil = Math.max(awakeUntil, performance.now() + seconds * 1000);
  };

  const measure = (): void => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (w === 0 || h === 0 || (w === width && h === height)) return;
    width = w;
    height = h;
    renderer.setPixelRatio(studio?.ratio ?? ratio);
    renderer.setSize(w, h, false);
    view?.resize(w, h);
    wake(0.4);
    if (shown && !studio?.manual) draw(0);
  };

  const sizes = new ResizeObserver(measure);
  sizes.observe(host);
  const sight = new IntersectionObserver(
    ([entry]) => {
      onScreen = entry.isIntersecting;
      run();
    },
    { rootMargin: "80px" },
  );
  sight.observe(host);

  const drop = (): void => {
    if (!view) return;
    view.dispose();
    freeScene(view.scene);
    view = null;
  };
  const onLost = (e: Event): void => {
    e.preventDefault();
    cancelAnimationFrame(frame);
    frame = 0;
    shown = false;
    canvas.style.opacity = "0";
    drop();
    options.onGone?.();
  };
  const onRestored = (): void => {
    build();
    wake();
    run();
  };
  const onMotion = (): void => {
    drop();
    build();
    wake();
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  document.addEventListener("visibilitychange", run);
  motion.addEventListener("change", onMotion);

  build();
  measure();
  wake(2);
  run();

  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(frame);
    sizes.disconnect();
    sight.disconnect();
    canvas.removeEventListener("webglcontextlost", onLost);
    canvas.removeEventListener("webglcontextrestored", onRestored);
    document.removeEventListener("visibilitychange", run);
    motion.removeEventListener("change", onMotion);
    drop();
    renderer.renderLists.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
    if (studio) studio.probes = studio.probes.filter((p) => p !== probe);
  };

  const probe: StageProbe = {
    name: host.dataset.scene ?? "scene",
    advance(ms, frames = Math.max(1, Math.round(ms / 16.667))) {
      for (let i = 0; i < frames; i++) {
        if (i < frames - 1 && view) {
          time += ms / frames / 1000;
          view.tick(time, ms / frames / 1000);
        } else draw(ms / frames / 1000);
      }
    },
    close() {
      close();
      return { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures };
    },
    info: () => ({ calls, triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs?.length ?? 0 }),
  };
  studio?.probes.push(probe);

  return { wake, close };
}
