// Bundles the TypeScript tests (SDK left external) into test/.out and runs them with node:test.
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const out = here("./.out/tools.test.mjs");
await build({
  entryPoints: [here("./tools.test.ts")],
  outfile: out,
  bundle: true,
  platform: "node",
  format: "esm",
  external: ["@paperclipai/plugin-sdk"],
  logLevel: "error",
});
const r = spawnSync(process.execPath, ["--test", out], { stdio: "inherit" });
process.exit(r.status ?? 1);
