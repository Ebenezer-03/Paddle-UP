import type { NextConfig } from "next";

const dev = process.env.NODE_ENV === "development";

/** Everything the site needs comes from the site itself. */
const policy = {
  "default-src": "'self'",
  // Next starts pages with inline scripts. A nonce would make every page dynamic, and nothing here
  // renders HTML that people typed.
  "script-src": `'self' 'unsafe-inline' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src": "'self' 'unsafe-inline'",
  "img-src": "'self' data: blob:",
  "media-src": "'self' data: blob:",
  "font-src": "'self' data:",
  // three.js reads textures it has just made through blob: and data: addresses. Hot reload uses a socket.
  "connect-src": `'self' data: blob:${dev ? " ws: wss:" : ""}`,
  "worker-src": "'self' blob:",
  "object-src": "'none'",
  "base-uri": "'self'",
  "form-action": "'self'",
  "frame-ancestors": "'none'",
};

const securityHeaders = {
  "Content-Security-Policy": Object.entries(policy)
    .map(([name, sources]) => `${name} ${sources}`)
    .join("; "),
  // Browsers ignore this one over plain http, so playing on a local network still works.
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=()",
};

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    // The dataset and the 3D scenes make a big dev graph. Hand memory back after every snapshot.
    turbopackMemoryEviction: "full",
    // Prerendering starts one worker per core. BUILD_WORKERS=2 fits a machine that is short of memory.
    cpus: Number(process.env.BUILD_WORKERS || 2),
  },
  headers: async () => [{ source: "/:path*", headers: Object.entries(securityHeaders).map(([key, value]) => ({ key, value })) }],
};

export default nextConfig;
