/** Small Opazu REST client. Pure: takes a fetch function so it is testable outside Paperclip. */

export const API_BASE = "https://www.opazu.com/api/v1";
export const USER_AGENT = "opazu-paperclip-plugin/0.1.0 (paperclip)";

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export interface CallOptions {
  apiKey?: string;
  idempotencyKey?: string;
}

export class OpazuError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function call(
  fetchFn: FetchLike,
  method: "GET" | "POST",
  path: string,
  body?: unknown,
  opts: CallOptions = {},
): Promise<any> {
  const headers: Record<string, string> = { "User-Agent": USER_AGENT, Accept: "application/json" };
  if (opts.apiKey) headers.Authorization = `Bearer ${opts.apiKey}`;
  if (opts.idempotencyKey) headers["Idempotency-Key"] = opts.idempotencyKey;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetchFn(API_BASE + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text.slice(0, 500) };
  }
  if (!res.ok) {
    const err = data?.error ?? {};
    const code = typeof err === "string" ? err : (err.code ?? `http_${res.status}`);
    const msg = (typeof err === "object" && err.message) || `Opazu API returned ${res.status}`;
    throw new OpazuError(res.status, code, msg);
  }
  return data;
}

const dollars = (c: unknown) => `$${((typeof c === "number" ? c : 0) / 100).toFixed(2)}`;
const pct = (x: number) => Math.round(100 * x);

/** One-paragraph summary an agent can quote. Counts, never ranks. */
export function summarizeReport(r: any): string {
  if (!r || typeof r !== "object") return "No report.";
  if (r.dry_run) {
    return (
      `Price: ${dollars(r.estimated_cents)} for ${r.questions} questions on ${(r.engines ?? []).join(", ")}` +
      ` x ${r.repeats ?? 1}. Balance: ${dollars(r.balance_cents)}${r.enough_balance === false ? " (not enough)" : ""}. Nothing charged.`
    );
  }
  const name = r.business?.name ?? "The product";
  if (r.status === "failed") {
    return `Check ${r.report_id} failed: ${r.error ?? "unknown error"}.${r.refunded ? " It was refunded." : ""}`;
  }
  if (r.status !== "done") {
    const p = r.progress ? ` (${r.progress.done} of ${r.progress.total} answers)` : "";
    return `Check ${r.report_id} is ${r.status}${p}. Call get_check again in 20-30 seconds.`;
  }
  const lines: string[] = [];
  const total =
    typeof r.answers === "number"
      ? r.answers
      : Array.isArray(r.answers)
        ? r.answers.filter((a: any) => !a.by_name_question).length
        : undefined;
  if (typeof r.named === "number" && typeof total === "number") {
    lines.push(
      `${name} was named in ${r.named} of ${total} answers to buyer questions (${pct(r.named / Math.max(total, 1))}%).`,
    );
  }
  if (Array.isArray(r.by_ai) && r.by_ai.length) {
    lines.push(
      "Per AI: " +
        r.by_ai
          .map(
            (a: any) =>
              `${a.label ?? a.ai} ${a.named} of ${a.answers}${a.top_rival?.name ? ` (most named: ${a.top_rival.name})` : ""}`,
          )
          .join("; ") +
        ".",
    );
  }
  if (Array.isArray(r.competitors)) {
    const rivals = r.competitors.filter((c: any) => !c.is_you).slice(0, 6);
    if (rivals.length) lines.push(`Named instead: ${rivals.map((c: any) => `${c.name} (${c.answers})`).join(", ")}.`);
  }
  if (r.change?.verdict) lines.push(`Change since the first check: ${r.change.verdict}.`);
  if (r.report_url) lines.push(`Full report: ${r.report_url}`);
  lines.push("Next: get_next_steps for what to change.");
  return lines.join(" ");
}

/** Readiness result as a short list of what to fix. */
export function summarizeReadiness(r: any, url: string): string {
  const checks: any[] = Array.isArray(r?.checks) ? r.checks : [];
  const bad = checks.filter((c) => c?.status && c.status !== "pass");
  const sc = r?.score ?? {};
  let out =
    `${sc.passed ?? "?"} of ${sc.total ?? checks.length} AI readiness checks pass for ${r?.final_url ?? url}` +
    ` (${sc.failed ?? 0} failed, ${sc.warnings ?? 0} warnings).`;
  if (bad.length) {
    out +=
      "\n" +
      bad
        .map((c) => `- ${String(c.status).toUpperCase()} ${c.title}: ${c.finding}${c.fix_file ? ` (fix in ${c.fix_file})` : ""}`)
        .join("\n") +
      "\nExact fixes are in data.checks[].fix.";
  }
  return out;
}

/** Next steps as a numbered list with task ids. */
export function summarizeTasks(r: any): string {
  const tasks: any[] = Array.isArray(r?.tasks) ? r.tasks : [];
  if (!tasks.length) return "No steps yet.";
  return tasks
    .map(
      (t, i) =>
        `${t.step ?? i + 1}. ${t.title}${t.done_at ? " (done)" : ""} [task_id ${t.task_id}]` +
        `\n   Why: ${t.why ?? ""}\n   Do: ${t.what_to_do ?? ""}\n   Who: ${t.who ?? ""}`,
    )
    .join("\n");
}

export { dollars };
