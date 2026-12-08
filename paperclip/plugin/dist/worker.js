// src/worker.ts
import { definePlugin, runWorker } from "@paperclipai/plugin-sdk";

// src/opazu.ts
var API_BASE = "https://www.opazu.com/api/v1";
var USER_AGENT = "opazu-paperclip-plugin/0.1.0 (paperclip)";
var OpazuError = class extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
};
async function call(fetchFn, method, path, body, opts = {}) {
  const headers = { "User-Agent": USER_AGENT, Accept: "application/json" };
  if (opts.apiKey) headers.Authorization = `Bearer ${opts.apiKey}`;
  if (opts.idempotencyKey) headers["Idempotency-Key"] = opts.idempotencyKey;
  if (body !== void 0) headers["Content-Type"] = "application/json";
  const res = await fetchFn(API_BASE + path, {
    method,
    headers,
    body: body === void 0 ? void 0 : JSON.stringify(body)
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text.slice(0, 500) };
  }
  if (!res.ok) {
    const err = data?.error ?? {};
    const code = typeof err === "string" ? err : err.code ?? `http_${res.status}`;
    const msg = typeof err === "object" && err.message || `Opazu API returned ${res.status}`;
    throw new OpazuError(res.status, code, msg);
  }
  return data;
}
var dollars = (c) => `$${((typeof c === "number" ? c : 0) / 100).toFixed(2)}`;
var pct = (x) => Math.round(100 * x);
function summarizeReport(r) {
  if (!r || typeof r !== "object") return "No report.";
  if (r.dry_run) {
    return `Price: ${dollars(r.estimated_cents)} for ${r.questions} questions on ${(r.engines ?? []).join(", ")} x ${r.repeats ?? 1}. Balance: ${dollars(r.balance_cents)}${r.enough_balance === false ? " (not enough)" : ""}. Nothing charged.`;
  }
  const name = r.business?.name ?? "The product";
  if (r.status === "failed") {
    return `Check ${r.report_id} failed: ${r.error ?? "unknown error"}.${r.refunded ? " It was refunded." : ""}`;
  }
  if (r.status !== "done") {
    const p = r.progress ? ` (${r.progress.done} of ${r.progress.total} answers)` : "";
    return `Check ${r.report_id} is ${r.status}${p}. Call get_check again in 20-30 seconds.`;
  }
  const lines = [];
  const total = typeof r.answers === "number" ? r.answers : Array.isArray(r.answers) ? r.answers.filter((a) => !a.by_name_question).length : void 0;
  if (typeof r.named === "number" && typeof total === "number") {
    lines.push(
      `${name} was named in ${r.named} of ${total} answers to buyer questions (${pct(r.named / Math.max(total, 1))}%).`
    );
  }
  if (Array.isArray(r.by_ai) && r.by_ai.length) {
    lines.push(
      "Per AI: " + r.by_ai.map(
        (a) => `${a.label ?? a.ai} ${a.named} of ${a.answers}${a.top_rival?.name ? ` (most named: ${a.top_rival.name})` : ""}`
      ).join("; ") + "."
    );
  }
  if (Array.isArray(r.competitors)) {
    const rivals = r.competitors.filter((c) => !c.is_you).slice(0, 6);
    if (rivals.length) lines.push(`Named instead: ${rivals.map((c) => `${c.name} (${c.answers})`).join(", ")}.`);
  }
  if (r.change?.verdict) lines.push(`Change since the first check: ${r.change.verdict}.`);
  if (r.report_url) lines.push(`Full report: ${r.report_url}`);
  lines.push("Next: get_next_steps for what to change.");
  return lines.join(" ");
}
function summarizeReadiness(r, url) {
  const checks = Array.isArray(r?.checks) ? r.checks : [];
  const bad = checks.filter((c) => c?.status && c.status !== "pass");
  const sc = r?.score ?? {};
  let out = `${sc.passed ?? "?"} of ${sc.total ?? checks.length} AI readiness checks pass for ${r?.final_url ?? url} (${sc.failed ?? 0} failed, ${sc.warnings ?? 0} warnings).`;
  if (bad.length) {
    out += "\n" + bad.map((c) => `- ${String(c.status).toUpperCase()} ${c.title}: ${c.finding}${c.fix_file ? ` (fix in ${c.fix_file})` : ""}`).join("\n") + "\nExact fixes are in data.checks[].fix.";
  }
  return out;
}
function summarizeTasks(r) {
  const tasks = Array.isArray(r?.tasks) ? r.tasks : [];
  if (!tasks.length) return "No steps yet.";
  return tasks.map(
    (t, i) => `${t.step ?? i + 1}. ${t.title}${t.done_at ? " (done)" : ""} [task_id ${t.task_id}]
   Why: ${t.why ?? ""}
   Do: ${t.what_to_do ?? ""}
   Who: ${t.who ?? ""}`
  ).join("\n");
}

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

// src/handlers.ts
var DEFAULT_MAX_COST_CENTS = 300;
function isSecretRef(v) {
  return !!v && typeof v === "object" && v.type === "secret_ref" && typeof v.secretId === "string";
}
var str = (v) => typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "";
var enc = encodeURIComponent;
function fail(e) {
  if (e instanceof OpazuError) {
    const hint = e.code === "over_max_cost" ? " The check costs more than this company's limit (plugin setting maxCostCents). Ask the board to raise it, or use fewer questions or engines." : e.status === 401 ? " Set a valid Opazu API key in the plugin settings (https://www.opazu.com/account)." : e.code === "insufficient_balance" ? " Ask the board to top up the Opazu balance." : e.status === 409 ? " Another check is running or this one is not finished; wait and try again." : "";
    return { error: `Opazu ${e.status} ${e.code}: ${e.message}${hint}` };
  }
  return { error: `Opazu request failed: ${e?.message ?? String(e)}` };
}
function registerTools(ctx, fetchFn) {
  async function settings(companyId) {
    const cfg = await ctx.config.get(companyId) ?? {};
    let apiKey;
    if (isSecretRef(cfg.apiKey)) {
      apiKey = (await ctx.secrets.resolve(cfg.apiKey, { companyId, configPath: "apiKey" })).trim() || void 0;
    }
    const maxCostCents = typeof cfg.maxCostCents === "number" && cfg.maxCostCents >= 0 ? cfg.maxCostCents : DEFAULT_MAX_COST_CENTS;
    return { apiKey, maxCostCents };
  }
  const handlers = {
    async check_ai_readiness(p) {
      const url = str(p.url);
      if (!url) return { error: "url is required" };
      const r = await call(fetchFn, "GET", `/readiness?url=${enc(url)}`);
      return { content: summarizeReadiness(r, url), data: r };
    },
    async who_ai_recommends(p) {
      const q = str(p.q);
      const r = await call(fetchFn, "GET", q ? `/ai-picks?q=${enc(q)}` : "/ai-picks");
      return {
        content: q ? `AI picks for "${q}": counts per company and per AI are in data.` : "The list of categories is in data. Call again with q set to one of them.",
        data: r
      };
    },
    async check_ai_visibility(p, rc) {
      const { apiKey, maxCostCents } = await settings(rc.companyId);
      const body = {
        business_name: str(p.business_name),
        website: str(p.website),
        business_type: str(p.business_type),
        online: p.online !== false && !p.location
      };
      if (!body.business_name || !body.website || !body.business_type) {
        return { error: "business_name, website and business_type are required" };
      }
      if (p.location) body.location = str(p.location);
      if (Array.isArray(p.engines) && p.engines.length) body.engines = p.engines;
      if (Array.isArray(p.questions) && p.questions.length) body.questions = p.questions.slice(0, 20);
      if (p.dry_run) body.dry_run = true;
      if (apiKey) {
        if (maxCostCents === 0 && !p.dry_run) {
          return { error: "Paid checks are turned off for this company (plugin setting maxCostCents is 0)." };
        }
        body.max_cost_cents = maxCostCents;
      }
      const r = await call(fetchFn, "POST", "/checks", body, {
        apiKey,
        // A retried tool call in the same run never starts a second paid check.
        idempotencyKey: p.dry_run ? void 0 : `paperclip:${rc.runId}:${String(body.website).toLowerCase()}`
      });
      if (p.dry_run) return { content: summarizeReport(r), data: r };
      const free = r?.anon_key ? ` This was the free check without a key; the board can keep the report and get a key at ${r.claim_url ?? "the claim link"}.` : ` Charged ${dollars(r?.charged_cents)}.`;
      return { content: `Check ${r?.report_id} started.${free} ${summarizeReport(r)}`, data: r };
    },
    async get_check(p, rc) {
      const id = str(p.report_id);
      if (!id) return { error: "report_id is required" };
      const { apiKey } = await settings(rc.companyId);
      const r = await call(fetchFn, "GET", `/checks/${enc(id)}`, void 0, { apiKey });
      return { content: summarizeReport(r), data: r };
    },
    async get_next_steps(p, rc) {
      const id = str(p.report_id);
      if (!id) return { error: "report_id is required" };
      const { apiKey } = await settings(rc.companyId);
      const r = await call(fetchFn, "GET", `/checks/${enc(id)}/tasks`, void 0, { apiKey });
      return { content: summarizeTasks(r), data: r };
    },
    async mark_step_done(p, rc) {
      const id = str(p.report_id);
      const task = str(p.task);
      if (!id || !task) return { error: "report_id and task are required" };
      const { apiKey } = await settings(rc.companyId);
      const body = {};
      if (p.proof) body.proof = str(p.proof);
      if (p.undo) body.undo = true;
      const r = await call(fetchFn, "POST", `/checks/${enc(id)}/tasks/${enc(task)}/done`, body, { apiKey });
      return { content: p.undo ? "Step marked not done." : "Step marked done.", data: r };
    },
    async recheck(p, rc) {
      const id = str(p.report_id);
      if (!id) return { error: "report_id is required" };
      const { apiKey, maxCostCents } = await settings(rc.companyId);
      if (!apiKey) return { error: "Re-checks need an Opazu API key in the plugin settings (https://www.opazu.com/account)." };
      if (maxCostCents === 0 && !p.dry_run) {
        return { error: "Paid checks are turned off for this company (plugin setting maxCostCents is 0)." };
      }
      const body = { max_cost_cents: maxCostCents };
      if (p.dry_run) body.dry_run = true;
      const r = await call(fetchFn, "POST", `/checks/${enc(id)}/recheck`, body, {
        apiKey,
        idempotencyKey: p.dry_run ? void 0 : `paperclip:${rc.runId}:recheck:${id}`
      });
      if (p.dry_run) return { content: summarizeReport(r), data: r };
      return { content: `Re-check ${r?.report_id ?? ""} started. ${summarizeReport(r)}`, data: r };
    },
    async account(_p, rc) {
      const { apiKey } = await settings(rc.companyId);
      if (!apiKey) return { error: "No Opazu API key is set in the plugin settings." };
      const r = await call(fetchFn, "GET", "/account", void 0, { apiKey });
      return {
        content: `Balance: ${dollars(r?.balance_cents)}. Default check: ${dollars(r?.default_check_cents)}.` + (r?.add_money_url ? ` Add money: ${r.add_money_url}` : ""),
        data: r
      };
    }
  };
  for (const decl of TOOLS) {
    const fn = handlers[decl.name];
    if (!fn) throw new Error(`No handler for tool ${decl.name}`);
    const { displayName, description, parametersSchema } = decl;
    ctx.tools.register(decl.name, { displayName, description, parametersSchema }, async (params, rc) => {
      try {
        return await fn(params ?? {}, rc);
      } catch (e) {
        return fail(e);
      }
    });
  }
  return handlers;
}

// src/worker.ts
var plugin = definePlugin({
  async setup(ctx) {
    const fetchFn = (url, init) => ctx.http.fetch(url, init);
    registerTools(ctx, fetchFn);
    ctx.logger.info("Opazu AI Visibility tools registered");
  },
  async onHealth() {
    return { status: "ok", message: "Opazu AI Visibility ready" };
  },
  async onIdleDrain() {
    return "none";
  }
});
var worker_default = plugin;
runWorker(plugin, import.meta.url);
export {
  worker_default as default
};
