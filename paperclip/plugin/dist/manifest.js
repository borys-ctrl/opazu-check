// src/tools.ts
var TOOLS = [
  {
    name: "check_ai_readiness",
    displayName: "Opazu: AI readiness of a website (free)",
    description: "Free, no key. Fetches a site the way AI crawlers do (no JavaScript) and checks robots.txt rules for AI crawlers, visible text, title, description, main heading, schema.org data, sitemap and llms.txt. Returns each failed check with a fix. Run it before a paid visibility check and after every site change.",
    parametersSchema: {
      type: "object",
      properties: { url: { type: "string", description: "Domain or URL, e.g. example.com" } },
      required: ["url"]
    }
  },
  {
    name: "who_ai_recommends",
    displayName: "Opazu: who AI recommends in a category (free)",
    description: "Free, no key. Published data from real buyer questions asked on ChatGPT, Gemini, Perplexity, Claude and Grok: which companies they named for a category and how often. Pass a category in buyer words (e.g. 'habit tracker app', 'roofing company houston'). Without q, lists the categories. Use it for competitor research.",
    parametersSchema: {
      type: "object",
      properties: { q: { type: "string", description: "Category in buyer words. Omit to list categories." } }
    }
  },
  {
    name: "check_ai_visibility",
    displayName: "Opazu: does AI recommend this product? (paid)",
    description: "Asks ChatGPT, Gemini and Perplexity (optionally Claude and Grok) the questions buyers ask, without the product's name, and counts how often the product is named, who is named instead, and which sites the AIs cite. Costs money (about $2 for the default 21 answers; the first check without a key is free). The plugin refuses checks above the company's configured cost limit. Use dry_run: true to get the price first. Returns a report_id; checks take 1-5 minutes, then call get_check.",
    parametersSchema: {
      type: "object",
      properties: {
        business_name: { type: "string", description: "The name buyers know it by." },
        website: { type: "string", description: "Domain or URL." },
        business_type: { type: "string", description: "What it is in buyer words, e.g. 'invoicing app for freelancers'." },
        online: { type: "boolean", description: "true for an app/SaaS/online store; false for a local business (then give location)." },
        location: { type: "string", description: "'City, ST' for a local business." },
        engines: {
          type: "array",
          items: { type: "string", enum: ["chatgpt", "gemini", "perplexity", "claude", "grok"] },
          description: "Default chatgpt, gemini, perplexity."
        },
        questions: { type: "array", items: { type: "string" }, description: "Optional: your own buyer questions (replace the default set)." },
        dry_run: { type: "boolean", description: "Return the price and balance only; nothing is charged." }
      },
      required: ["business_name", "website", "business_type"]
    }
  },
  {
    name: "get_check",
    displayName: "Opazu: get a check result",
    description: "Free. Returns a check's status and, when done, the counts: named in X of N answers, per AI, who is named instead, sentiment and cited sites, plus the report link. Poll every 20-30 seconds while status is running.",
    parametersSchema: {
      type: "object",
      properties: { report_id: { type: "string" } },
      required: ["report_id"]
    }
  },
  {
    name: "get_next_steps",
    displayName: "Opazu: next steps to get recommended",
    description: "Free. 3 to 5 concrete steps for a finished check, each with the evidence from the answers (questions where the product was not named, sites the AIs cite, competitors named). Each step has a task_id for mark_step_done.",
    parametersSchema: {
      type: "object",
      properties: { report_id: { type: "string" } },
      required: ["report_id"]
    }
  },
  {
    name: "mark_step_done",
    displayName: "Opazu: mark a step done",
    description: "Free. Dates a finished step so the next re-check shows what changed before the numbers moved. Pass proof (URL of the page, post or profile) and Opazu verifies it.",
    parametersSchema: {
      type: "object",
      properties: {
        report_id: { type: "string" },
        task: { type: "string", description: "task_id from get_next_steps (or the step number)." },
        proof: { type: "string", description: "URL that shows the step is done." },
        undo: { type: "boolean" }
      },
      required: ["report_id", "task"]
    }
  },
  {
    name: "recheck",
    displayName: "Opazu: re-check and compare (paid)",
    description: "Asks the same questions again with fresh answers and compares with the first check: change.verdict is better, worse or inconclusive. Same price as the original check, limited by the company's configured cost limit. Use dry_run: true for the price. Re-check 2-4 weeks after changes, not daily.",
    parametersSchema: {
      type: "object",
      properties: {
        report_id: { type: "string" },
        dry_run: { type: "boolean" }
      },
      required: ["report_id"]
    }
  },
  {
    name: "account",
    displayName: "Opazu: balance and prices",
    description: "Free. The Opazu account's balance, per-answer prices and top-up link. Needs an API key.",
    parametersSchema: { type: "object", properties: {} }
  }
];

// src/manifest.ts
var PLUGIN_ID = "opazu.ai-visibility";
var PLUGIN_VERSION = "0.1.0";
var manifest = {
  id: PLUGIN_ID,
  apiVersion: 1,
  version: PLUGIN_VERSION,
  displayName: "Opazu AI Visibility",
  description: "Gives your marketing and SEO agents real data on AI search: whether ChatGPT, Gemini, Perplexity, Claude and Grok recommend your product, who they name instead, which sites they cite, next steps with evidence, and re-checks that prove what worked.",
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
        description: "From https://www.opazu.com/account. Optional: without a key agents can run the free tools and one free check a day."
      },
      maxCostCents: {
        type: "integer",
        title: "Most a single check may cost (cents)",
        description: "Checks and re-checks priced above this are refused before anything is charged. 0 blocks paid checks.",
        default: 300,
        minimum: 0
      }
    }
  },
  tools: TOOLS
};
var manifest_default = manifest;
export {
  PLUGIN_ID,
  PLUGIN_VERSION,
  manifest_default as default
};
