import { definePlugin, runWorker } from "@paperclipai/plugin-sdk";
import type { FetchLike } from "./opazu.js";
import { registerTools } from "./handlers.js";

const plugin = definePlugin({
  async setup(ctx) {
    const fetchFn: FetchLike = (url, init) => ctx.http.fetch(url, init as any) as Promise<Response>;
    registerTools(ctx, fetchFn);
    ctx.logger.info("Opazu AI Visibility tools registered");
  },
  async onHealth() {
    return { status: "ok", message: "Opazu AI Visibility ready" };
  },
  async onIdleDrain() {
    // No timers or background work: every call is a single request inside a tool call.
    return "none";
  },
});

export default plugin;
runWorker(plugin, import.meta.url);
