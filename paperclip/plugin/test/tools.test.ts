// Runs every tool through Paperclip's own test harness with a fake Opazu API.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createTestHarness } from "@paperclipai/plugin-sdk";
import manifest from "../src/manifest.js";
import { registerTools } from "../src/handlers.js";
import { TOOLS } from "../src/tools.js";

type Call = { url: string; method: string; headers: Record<string, string>; body: any };

const DONE = {
  report_id: "q7k2m9x4ab",
  status: "done",
  business: { name: "Acme Invoices", website: "acmeinvoices.com" },
  charged_cents: 196,
  report_url: "https://www.opazu.com/r/q7k2m9x4ab?k=x",
  recheck_of: null,
  named: 4,
  answers: 18,
  by_ai: [
    { ai: "chatgpt", label: "ChatGPT", named: 2, answers: 6, top_rival: { name: "FreshBooks" } },
    { ai: "gemini", label: "Gemini", named: 0, answers: 6, top_rival: { name: "Wave" } },
  ],
  competitors: [
    { name: "FreshBooks", answers: 13, is_you: false },
    { name: "Acme Invoices", answers: 4, is_you: true },
  ],
};

function setup(config: Record<string, unknown> = {}, reply?: (c: Call) => [number, unknown]) {
  const calls: Call[] = [];
  const fetchFn = async (url: string, init: any = {}) => {
    const c: Call = { url, method: init.method ?? "GET", headers: init.headers ?? {}, body: init.body ? JSON.parse(init.body) : undefined };
    calls.push(c);
    const [status, body] = reply ? reply(c) : [200, {}];
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  };
  const h = createTestHarness({ manifest, config });
  registerTools(h.ctx, fetchFn as any);
  return { h, calls };
}

const RUN = { companyId: "c1", agentId: "a1", runId: "r1", projectId: "" };

test("every declared tool has a handler and the manifest is valid", () => {
  assert.equal(manifest.tools?.length, TOOLS.length);
  assert.ok(manifest.capabilities.includes("agent.tools.register"));
  assert.ok(manifest.capabilities.includes("http.outbound"));
  const { h } = setup();
  assert.ok(h);
});

test("readiness lists failed checks", async () => {
  const { h, calls } = setup({}, () => [
    200,
    {
      final_url: "https://acme.com/",
      score: { passed: 9, warnings: 0, failed: 1, total: 10 },
      checks: [
        { id: "a", title: "AI search crawlers allowed", status: "fail", finding: "robots.txt blocks PerplexityBot.", fix_file: "robots.txt", fix: "User-agent: PerplexityBot\nAllow: /" },
        { id: "b", title: "Title", status: "pass", finding: "ok" },
      ],
    },
  ]);
  const r: any = await h.executeTool("check_ai_readiness", { url: "acme.com" }, RUN);
  assert.match(r.content, /9 of 10 AI readiness checks pass/);
  assert.match(r.content, /FAIL AI search crawlers allowed/);
  assert.doesNotMatch(r.content, /PASS Title/);
  assert.equal(calls[0].url, "https://www.opazu.com/api/v1/readiness?url=acme.com");
  assert.match(calls[0].headers["User-Agent"], /paperclip/);
  assert.equal(calls[0].headers.Authorization, undefined);
});

test("free check without a key sends no key and no cost cap", async () => {
  const { h, calls } = setup({}, () => [202, { report_id: "abc", status: "running", anon_key: "k", claim_url: "https://www.opazu.com/claim/x", progress: { done: 0, total: 21 } }]);
  const r: any = await h.executeTool(
    "check_ai_visibility",
    { business_name: "Acme", website: "Acme.com", business_type: "invoicing app" },
    RUN,
  );
  assert.equal(r.error, undefined);
  assert.match(r.content, /Check abc started/);
  assert.match(r.content, /free check/);
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].body.online, true);
  assert.equal(calls[0].body.max_cost_cents, undefined);
  assert.equal(calls[0].headers["Idempotency-Key"], "paperclip:r1:acme.com");
});

test("paid check uses the secret key and the company's cost cap", async () => {
  const { h, calls } = setup({ apiKey: { type: "secret_ref", secretId: "s1" }, maxCostCents: 250 }, () => [200, { ...DONE }]);
  const r: any = await h.executeTool(
    "check_ai_visibility",
    { business_name: "Acme Invoices", website: "acmeinvoices.com", business_type: "invoicing app", location: "Austin, TX" },
    RUN,
  );
  assert.equal(r.error, undefined, r.error);
  assert.match(calls[0].headers.Authorization, /^Bearer /);
  assert.equal(calls[0].body.max_cost_cents, 250);
  assert.equal(calls[0].body.online, false);
  assert.equal(calls[0].body.location, "Austin, TX");
  assert.match(r.content, /named in 4 of 18 answers/);
  assert.match(r.content, /ChatGPT 2 of 6/);
  assert.match(r.content, /FreshBooks \(13\)/);
  assert.doesNotMatch(r.content, /Acme Invoices \(4\)/);
});

test("maxCostCents 0 blocks paid checks but allows a price quote", async () => {
  const { h, calls } = setup({ apiKey: { type: "secret_ref", secretId: "s1" }, maxCostCents: 0 }, () => [
    200,
    { dry_run: true, estimated_cents: 196, questions: 7, engines: ["chatgpt", "gemini", "perplexity"], repeats: 1, balance_cents: 600, enough_balance: true, charged_cents: 0 },
  ]);
  const blocked: any = await h.executeTool("check_ai_visibility", { business_name: "A", website: "a.com", business_type: "x" }, RUN);
  assert.match(blocked.error, /turned off/);
  assert.equal(calls.length, 0);
  const quote: any = await h.executeTool("check_ai_visibility", { business_name: "A", website: "a.com", business_type: "x", dry_run: true }, RUN);
  assert.match(quote.content, /Price: \$1\.96/);
  assert.equal(calls[0].headers["Idempotency-Key"], undefined);
});

test("API errors come back as a readable tool error", async () => {
  const { h } = setup({ apiKey: { type: "secret_ref", secretId: "s1" } }, () => [
    402,
    { error: { code: "over_max_cost", message: "This check costs $4.20, over your max of $3.00." } },
  ]);
  const r: any = await h.executeTool("check_ai_visibility", { business_name: "A", website: "a.com", business_type: "x", engines: ["claude", "grok"] }, RUN);
  assert.match(r.error, /over_max_cost/);
  assert.match(r.error, /maxCostCents/);
});

test("running check, next steps, mark done, recheck and account", async () => {
  const { h, calls } = setup({ apiKey: { type: "secret_ref", secretId: "s1" } }, (c) => {
    if (c.url.endsWith("/checks/abc")) return [200, { report_id: "abc", status: "running", progress: { done: 9, total: 21 } }];
    if (c.url.endsWith("/tasks")) return [200, { report_id: "abc", tasks: [{ task_id: "t_1", step: 1, title: "Get listed on g2.com", why: "g2.com cited 7 times", what_to_do: "Create a profile", who: "owner", done_at: null }] }];
    if (c.url.includes("/tasks/t_1/done")) return [200, { tasks: [] }];
    if (c.url.endsWith("/recheck")) return [202, { report_id: "def", status: "queued", recheck_of: "abc" }];
    if (c.url.endsWith("/account")) return [200, { balance_cents: 600, default_check_cents: 196, add_money_url: "https://www.opazu.com/add" }];
    return [404, { error: { code: "not_found", message: "no" } }];
  });
  assert.match(((await h.executeTool("get_check", { report_id: "abc" }, RUN)) as any).content, /running \(9 of 21 answers\)/);
  const steps: any = await h.executeTool("get_next_steps", { report_id: "abc" }, RUN);
  assert.match(steps.content, /1\. Get listed on g2\.com \[task_id t_1\]/);
  assert.match(((await h.executeTool("mark_step_done", { report_id: "abc", task: "t_1", proof: "https://g2.com/x" }, RUN)) as any).content, /marked done/);
  assert.deepEqual(calls.at(-1)!.body, { proof: "https://g2.com/x" });
  const re: any = await h.executeTool("recheck", { report_id: "abc" }, RUN);
  assert.match(re.content, /Re-check def started/);
  assert.equal(calls.at(-1)!.body.max_cost_cents, 300);
  assert.match(((await h.executeTool("account", {}, RUN)) as any).content, /Balance: \$6\.00/);
});

test("recheck and account need a key", async () => {
  const { h, calls } = setup();
  assert.match(((await h.executeTool("recheck", { report_id: "abc" }, RUN)) as any).error, /API key/);
  assert.match(((await h.executeTool("account", {}, RUN)) as any).error, /API key/);
  assert.equal(calls.length, 0);
});
