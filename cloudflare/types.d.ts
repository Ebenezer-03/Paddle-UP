/** Just what we use. The full Workers types redefine Request and friends for the whole project. */
declare module "cloudflare:workers" {
  export class DurableObject<Env = unknown> {
    constructor(ctx: { storage: object }, env: Env);
    protected readonly ctx: { storage: object };
    protected readonly env: Env;
  }
}

/** Written by `opennextjs-cloudflare build`. */
declare module "*/.open-next/worker.js" {
  const site: { fetch(request: Request, env: unknown, context: unknown): Promise<Response> };
  export default site;
}
