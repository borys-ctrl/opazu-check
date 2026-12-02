#!/usr/bin/env node
// Opazu CLI: asks ChatGPT, Gemini, Perplexity (and optionally Claude, Grok) the questions your buyers ask,
// and tells you how often your app is recommended, who is named instead, and which sites the AIs read.
// Docs: https://www.opazu.com/docs/api
'use strict';
const fs = require('fs');
const path = require('path');

const API = (process.env.OPAZU_API_URL || 'https://www.opazu.com/api/v1').replace(/\/$/, '');
const HELP = `Usage: npx opazu check [options]

Checks whether AI assistants recommend your app when buyers ask, without your name in the question.

Options:
  --name <name>        App or business name (default: package.json "name")
  --url <url>          Website (default: package.json "homepage")
  --what <words>       What it is, the way a buyer would search for it,
                       e.g. "invoicing app for freelancers" (default: package.json "description")
  --city <city> --state <ST>   For a local business (otherwise it is checked as an app/online product)
  --ais <list>         chatgpt,gemini,perplexity,claude,grok (default: chatgpt,gemini,perplexity)
  --fail-under <pct>   Exit with code 1 if you are named in fewer than <pct>% of answers
  --json               Print the raw result as JSON

Needs OPAZU_API_KEY (get one at https://www.opazu.com/account, free credit to start).
A standard check costs about $2. No subscription.`;

function args(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) { const k = a.slice(2); const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; o[k] = v; }
    else o._.push(a);
  }
  return o;
}

function pkg() {
  try { return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')); } catch { return {}; }
}

async function call(method, p, key, body) {
  const r = await fetch(API + p, { method, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'User-Agent': 'opazu-cli/1.0' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok && r.status !== 202) throw new Error((j.error && j.error.message) || `HTTP ${r.status}`);
  return j;
}

const pct = v => `${Math.round((v || 0) * 100)}%`;

function print(r) {
  const out = [];
  out.push(`\n${r.business.name}: named in ${r.named} of ${r.answers} AI answers (${pct(r.visibility)})\n`);
  for (const e of r.by_ai || []) out.push(`  ${e.label.padEnd(11)} ${pct(e.visibility).padStart(4)}${e.top_rival ? `   most named instead: ${e.top_rival.name}` : ''}`);
  const rivals = (r.competitors || []).filter(c => !c.is_you).slice(0, 5);
  if (rivals.length) out.push(`\nNamed instead: ${rivals.map(c => `${c.name} (${pct(c.share)})`).join(', ')}`);
  const sites = (r.cited_sites || []).slice(0, 5);
  if (sites.length) out.push(`Sites the AIs read: ${sites.map(s => s.domain).join(', ')}`);
  out.push(`\nFull report and next steps: ${r.report_url}\n`);
  return out.join('\n');
}

function summaryMd(r) {
  const rows = (r.by_ai || []).map(e => `| ${e.label} | ${pct(e.visibility)} | ${e.top_rival ? e.top_rival.name : ''} |`).join('\n');
  return `### Do AI assistants recommend ${r.business.name}?\n\nNamed in **${r.named} of ${r.answers}** answers (${pct(r.visibility)}).\n\n| AI | Named | Most named instead |\n|---|---|---|\n${rows}\n\n[Full report and next steps](${r.report_url}) · checked by [Opazu](https://www.opazu.com)\n`;
}

async function main() {
  const o = args(process.argv.slice(2));
  const cmd = o._[0];
  if (!cmd || cmd === 'help' || o.help) { console.log(HELP); return; }
  if (cmd !== 'check') { console.error(`Unknown command "${cmd}".\n\n${HELP}`); process.exit(2); }
  const key = process.env.OPAZU_API_KEY;
  if (!key) { console.error('Missing OPAZU_API_KEY. Get a key (free credit to start) at https://www.opazu.com/account, then:\n  export OPAZU_API_KEY=...'); process.exit(2); }
  const p = pkg();
  const name = o.name || p.displayName || p.name;
  const website = o.url || p.homepage;
  const what = o.what || p.description;
  if (!name || !website || !what) { console.error('Need --name, --url and --what (or a package.json with name, homepage and description).'); process.exit(2); }
  const local = !!(o.city && o.state);
  const body = { business_name: String(name), website: String(website), business_type: String(what), wait: true, ...(local ? { city: String(o.city), state: String(o.state) } : { online: true }), ...(o.ais ? { engines: String(o.ais).split(',').map(s => s.trim()) } : {}) };
  if (!o.json) console.error(`Asking AI assistants about ${name}… (usually 1-3 minutes)`);
  let r = await call('POST', '/checks', key, body);
  const until = Date.now() + 8 * 60e3;
  while ((r.status === 'queued' || r.status === 'running') && Date.now() < until) {
    await new Promise(s => setTimeout(s, 10000));
    r = await call('GET', `/checks/${r.report_id}`, key);
  }
  if (r.status !== 'done' && r.status !== 'ready' && r.visibility === undefined) {
    if (r.error) { console.error(`Check failed: ${r.error}${r.refunded ? ' (you were not charged)' : ''}`); process.exit(1); }
    console.error(`Still running. See ${r.report_url}`); process.exit(0);
  }
  if (o.json) console.log(JSON.stringify(r, null, 2)); else console.log(print(r));
  if (process.env.GITHUB_STEP_SUMMARY) { try { fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summaryMd(r)); } catch {} }
  if (process.env.GITHUB_OUTPUT) { try { fs.appendFileSync(process.env.GITHUB_OUTPUT, `visibility=${Math.round((r.visibility || 0) * 100)}\nreport_url=${r.report_url}\n`); } catch {} }
  const fu = o['fail-under'] !== undefined ? Number(o['fail-under']) : NaN;
  if (!isNaN(fu) && (r.visibility || 0) * 100 < fu) { console.error(`Named in ${pct(r.visibility)} of answers, below --fail-under ${fu}%.`); process.exit(1); }
}

main().catch(e => { console.error(`opazu: ${e.message}`); process.exit(1); });
