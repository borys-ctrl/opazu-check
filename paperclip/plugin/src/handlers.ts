import type { PluginContext, ToolResult, ToolRunContext } from "@paperclipai/plugin-sdk";
import {
  call,
  dollars,
  OpazuError,
  summarizeReadiness,
  summarizeReport,
  summarizeTasks,
  type FetchLike,
} from "./opazu.js";
import { TOOLS } from "./tools.js";

interface Config {
  apiKey?: unknown;
  maxCostCents?: number;
}

export const DEFAULT_MAX_COST_CENTS = 300;

function isSecretRef(v: unknown): v is { type: "secret_ref"; secretId: string } {
  return !!v && typeof v === "object" && (v as any).type === "secret_ref" && typeof (v as any).secretId === "string";
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const enc = encodeURIComponent;

function fail(e: unknown): ToolResult {
  if (e instanceof OpazuError) {
    const hint =
      e.code === "over_max_cost"
        ? " The check costs more than this company's limit (plugin setting maxCostCents). Ask the board to raise it, or use fewer questions or engines."
        : e.status === 401
          ? " Set a valid Opazu API key in the plugin settings (https://www.opazu.com/account)."
          : e.code === "insufficient_balance"
            ? " Ask the board to top up the Opazu balance."
            : e.status === 409
              ? " Another check is running or this one is not finished; wait and try again."
              : "";
    return { error: `Opazu ${e.status} ${e.code}: ${e.message}${hint}` };
  }
  return { error: `Opazu request failed: ${(e as Error)?.message ?? String(e)}` };
}

type Handler = (p: any, rc: ToolRunContext) => Promise<ToolResult>;

export function registerTools(ctx: PluginContext, fetchFn: FetchLike) {
  async function settings(companyId: string) {
    const cfg = ((await ctx.config.get(companyId)) ?? {}) as Config;
    let apiKey: string | undefined;
    if (isSecretRef(cfg.apiKey)) {
      apiKey = (await ctx.secrets.resolve(cfg.apiKey, { companyId, configPath: "apiKey" })).trim() || undefined;
    }
    const maxCostCents =
      typeof cfg.maxCostCents === "number" && cfg.maxCostCents >= 0 ? cfg.maxCostCents : DEFAULT_MAX_COST_CENTS;
    return { apiKey, maxCostCents };
  }

  const handlers: Record<string, Handler> = {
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
        content: q
          ? `AI picks for "${q}": counts per company and per AI are in data.`
          : "The list of categories is in data. Call again with q set to one of them.",
        data: r,
      };
    },

    async check_ai_visibility(p, rc) {
      const { apiKey, maxCostCents } = await settings(rc.companyId);
      const body: Record<string, unknown> = {
        business_name: str(p.business_name),
        website: str(p.website),
        business_type: str(p.business_type),
        online: p.online !== false && !p.location,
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
        idempotencyKey: p.dry_run ? undefined : `paperclip:${rc.runId}:${String(body.website).toLowerCase()}`,
      });
      if (p.dry_run) return { content: summarizeReport(r), data: r };
      const free = r?.anon_key
        ? ` This was the free check without a key; the board can keep the report and get a key at ${r.claim_url ?? "the claim link"}.`
        : ` Charged ${dollars(r?.charged_cents)}.`;
      return { content: `Check ${r?.report_id} started.${free} ${summarizeReport(r)}`, data: r };
    },

    async get_check(p, rc) {
      const id = str(p.report_id);
      if (!id) return { error: "report_id is required" };
      const { apiKey } = await settings(rc.companyId);
      const r = await call(fetchFn, "GET", `/checks/${enc(id)}`, undefined, { apiKey });
      return { content: summarizeReport(r), data: r };
    },

    async get_next_steps(p, rc) {
      const id = str(p.report_id);
      if (!id) return { error: "report_id is required" };
      const { apiKey } = await settings(rc.companyId);
      const r = await call(fetchFn, "GET", `/checks/${enc(id)}/tasks`, undefined, { apiKey });
      return { content: summarizeTasks(r), data: r };
    },

    async mark_step_done(p, rc) {
      const id = str(p.report_id);
      const task = str(p.task);
      if (!id || !task) return { error: "report_id and task are required" };
      const { apiKey } = await settings(rc.companyId);
      const body: Record<string, unknown> = {};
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
      const body: Record<string, unknown> = { max_cost_cents: maxCostCents };
      if (p.dry_run) body.dry_run = true;
      const r = await call(fetchFn, "POST", `/checks/${enc(id)}/recheck`, body, {
        apiKey,
        idempotencyKey: p.dry_run ? undefined : `paperclip:${rc.runId}:recheck:${id}`,
      });
      if (p.dry_run) return { content: summarizeReport(r), data: r };
      return { content: `Re-check ${r?.report_id ?? ""} started. ${summarizeReport(r)}`, data: r };
    },

    async account(_p, rc) {
      const { apiKey } = await settings(rc.companyId);
      if (!apiKey) return { error: "No Opazu API key is set in the plugin settings." };
      const r = await call(fetchFn, "GET", "/account", undefined, { apiKey });
      return {
        content:
          `Balance: ${dollars(r?.balance_cents)}. Default check: ${dollars(r?.default_check_cents)}.` +
          (r?.add_money_url ? ` Add money: ${r.add_money_url}` : ""),
        data: r,
      };
    },
  };

  for (const decl of TOOLS) {
    const fn = handlers[decl.name];
    if (!fn) throw new Error(`No handler for tool ${decl.name}`);
    const { displayName, description, parametersSchema } = decl;
    ctx.tools.register(decl.name, { displayName, description, parametersSchema }, async (params, rc) => {
      try {
        return await fn((params ?? {}) as any, rc);
      } catch (e) {
        return fail(e);
      }
    });
  }
  return handlers;
}
