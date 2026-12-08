// Bundles the plugin source into dist/. The Paperclip SDK stays a dependency
// (installed by npm), so dist/ is small enough to commit for git installs.
import { build } from "esbuild";

const common = { bundle: true, platform: "node", format: "esm", target: "node22", logLevel: "info", external: ["@paperclipai/plugin-sdk"] };
await build({ ...common, entryPoints: ["src/manifest.ts"], outfile: "dist/manifest.js" });
await build({
  ...common,
  entryPoints: ["src/worker.ts"],
  outfile: "dist/worker.js",
});
