import type { PaperclipPluginManifestV1 } from "@paperclipai/plugin-sdk";
import { TOOLS } from "./tools.js";

export const PLUGIN_ID = "opazu.ai-visibility";
export const PLUGIN_VERSION = "0.1.0";

const manifest: PaperclipPluginManifestV1 = {
  id: PLUGIN_ID,
  apiVersion: 1,
  version: PLUGIN_VERSION,
  displayName: "Opazu AI Visibility",
  description:
    "Gives your marketing and SEO agents real data on AI search: whether ChatGPT, Gemini, Perplexity, Claude and Grok recommend your product, who they name instead, which sites they cite, next steps with evidence, and re-checks that prove what worked.",
  author: "Opazu",
  categories: ["connector", "automation"],
  capabilities: ["agent.tools.register", "http.outbound", "secrets.read-ref", "instance.settings.register"],
  entrypoints: { worker: "./dist/worker.js" },
  instanceConfigSchema: {
    type: "object",
    properties: {
      apiKey: {
        type: "string",
        format: "secret-ref",
        title: "Opazu API key",
        description:
          "From https://www.opazu.com/account. Optional: without a key agents can run the free tools and one free check a day.",
      },
      maxCostCents: {
        type: "integer",
        title: "Most a single check may cost (cents)",
        description: "Checks and re-checks priced above this are refused before anything is charged. 0 blocks paid checks.",
        default: 300,
        minimum: 0,
      },
    },
  },
  tools: TOOLS,
};

export default manifest;
