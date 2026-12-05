#!/usr/bin/env node
// Opazu CLI: asks ChatGPT, Gemini, Perplexity (and optionally Claude, Grok) the questions your buyers ask,
// and tells you how often your app is recommended, who is named instead, and which sites the AIs read.
// Docs: https://www.opazu.com/docs/api
'use strict';
const fs = require('fs');
const path = require('path');

const API = (process.env.OPAZU_API_URL || 'https://www.opazu.com/api/v1').replace(/\/$/, '');
const HELP = `Usage: npx opazu check [options]
       npx opazu readiness <url> [--json] [--fail-under <passed>]
       npx opazu init [--url <site>] [--name <name>] [--what <words>]

check: whether AI assistants recommend your app when buyers ask, without your name in the question.
readiness: whether AI crawlers can read your site (robots.txt for AI bots, text without JavaScript,
           title, schema, sitemap, llms.txt), with fixes to paste. Free, no key.
init:      create opazu.json (name, url, what, limits) and add Opazu rules to AGENTS.md (and CLAUDE.md, .cursor/rules if present) so your
           coding agent checks AI readiness before a release without being asked.

Options:
  --name <name>        App or business name (default: package.json "name")
  --url <url>          Website (default: package.json "homepage")
  --what <words>       What it is, the way a buyer would search for it,
                       e.g. "invoicing app for freelancers" (default: package.json "description")
  --city <city> --state <ST>   For a local business (otherwise it is checked as an app/online product)
  --ais <list>         chatgpt,gemini,perplexity,claude,grok (default: chatgpt,gemini,perplexity)
  --fail-under <pct>   Exit with code 1 if you are named in fewer than <pct>% of answers
  --json               Print the raw result as JSON

With no OPAZU_API_KEY, your first check is free (no account). For more, get a key at
https://www.opazu.com/account. A standard check costs about $2. No subscription.`;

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

// opazu.json in the project root: who you are and your limits, so any agent or CI run uses the same settings.
// Flags win over opazu.json, which wins over package.json. Schema: https://www.opazu.com/schema/opazu.json
function conf() {
  try { return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'opazu.json'), 'utf8')); } catch { return {}; }
}

async function call(method, p, key, body) {
  const headers = { 'Content-Type': 'application/json', 'User-Agent': 'opazu-cli/1.3.0' };
  if (key) headers.Authorization = `Bearer ${key}`;
  const r = await fetch(API + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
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

function readinessMd(r) {
  const mark = { pass: '✅', warn: '⚠️', fail: '❌' };
  const rows = r.checks.map(c => `| ${mark[c.status] || ''} | ${c.title} | ${String(c.finding).replace(/\|/g, '/').replace(/\n/g, ' ')} |`).join('\n');
  const fixes = r.checks.filter(c => c.status !== 'pass' && c.fix).map(c => `<details><summary>Fix: ${c.title}${c.fix_file ? ` (${c.fix_file})` : ''}</summary>\n\n\`\`\`\n${c.fix}\n\`\`\`\n</details>`).join('\n');
  return `### Can AI assistants read ${r.final_url}?\n\n**${r.score.passed} of ${r.score.total}** checks passed, ${r.score.failed} to fix, ${r.score.warnings} to improve.\n\n| | Check | Finding |\n|---|---|---|\n${rows}\n\n${fixes}\n\nFree check by [Opazu](https://www.opazu.com/ai-readiness). To see whether ChatGPT, Gemini and Perplexity actually recommend you, use \`mode: check\`.\n`;
}

async function readiness(o) {
  const c = conf(); const cr = c.readiness || {};
  const url = o._[1] || o.url || c.url || pkg().homepage;
  if (o['fail-under'] === undefined && cr.fail_under !== undefined) o['fail-under'] = cr.fail_under;
  if (!o['fail-on-blocked'] && cr.fail_on_blocked) o['fail-on-blocked'] = true;
  if (!url) { console.error('Usage: npx opazu readiness <url>'); process.exit(2); }
  const r = await call('GET', `/readiness?url=${encodeURIComponent(String(url))}`);
  if (o.json) console.log(JSON.stringify(r, null, 2));
  else {
    const mark = { pass: '✓', warn: '!', fail: '✗' };
    console.log(`\nAI readiness of ${r.final_url}: ${r.score.passed} of ${r.score.total} passed, ${r.score.failed} to fix, ${r.score.warnings} to improve\n`);
    for (const c of r.checks) {
      console.log(`${mark[c.status]} ${c.title}: ${c.finding}`);
      if (c.status !== 'pass' && c.fix) console.log(`  Fix${c.fix_file ? ` (${c.fix_file})` : ''}:\n${c.fix.split('\n').map(l => '    ' + l).join('\n')}`);
    }
    console.log(`\n${r.note}\n`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) { try { fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, readinessMd(r)); } catch {} }
  if (process.env.GITHUB_OUTPUT) { try { fs.appendFileSync(process.env.GITHUB_OUTPUT, `passed=${r.score.passed}\ntotal=${r.score.total}\n`); } catch {} }
  const fu = o['fail-under'] !== undefined ? Number(o['fail-under']) : NaN;
  if (!isNaN(fu) && r.score.passed < fu) { console.error(`${r.score.passed} checks passed, below --fail-under ${fu}.`); process.exit(1); }
  if (r.checks.some(c => c.id === 'ai_search_bots' && c.status === 'fail') && o['fail-on-blocked']) process.exit(1);
}

const MARK = '## AI visibility (Opazu)';
function rules(site, name, what) {
  return `${MARK}
- Before a release, check that AI crawlers can read the site:
  npx -y opazu readiness ${site} --fail-on-blocked
  (free, no key). Fix what fails in the code: robots.txt, server-rendered text,
  meta tags, JSON-LD, sitemap, llms.txt.
- To see whether ChatGPT, Gemini and Perplexity recommend this product and who
  they name instead:
  npx -y opazu check   (reads name, url and what from opazu.json)
  The first check is free; later checks cost about $2, so ask the user first.
`;
}

function init(o) {
  const p = pkg();
  const c = conf();
  const site = String(o.url || c.url || p.homepage || 'https://YOUR-SITE');
  const name = String(o.name || c.name || p.displayName || p.name || 'YOUR NAME');
  const what = String(o.what || c.what || p.description || "what it is, in a buyer's words");
  const block = rules(site, name, what);
  const cwd = process.cwd();
  const done = [];
  const add = (file, text, create) => {
    const f = path.join(cwd, file);
    const exists = fs.existsSync(f);
    if (!exists && !create) return;
    const cur = exists ? fs.readFileSync(f, 'utf8') : '';
    if (cur.includes(MARK)) { done.push(`${file}: already has Opazu rules`); return; }
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, cur ? `${cur.replace(/\s*$/, '')}\n\n${text}` : text);
    done.push(`${file}: ${exists ? 'added Opazu rules' : 'created'}`);
  };
  const cfg = path.join(cwd, 'opazu.json');
  if (fs.existsSync(cfg)) done.push('opazu.json: already there');
  else {
    fs.writeFileSync(cfg, JSON.stringify({ $schema: 'https://www.opazu.com/schema/opazu.json', name, url: site, what, ais: ['chatgpt', 'gemini', 'perplexity'], readiness: { fail_on_blocked: true } }, null, 2) + '\n');
    done.push('opazu.json: created (edit name, url and what; the CLI and the GitHub Action read it)');
  }
  add('AGENTS.md', block, true);
  add('CLAUDE.md', block, false);
  if (fs.existsSync(path.join(cwd, '.cursor'))) add('.cursor/rules/opazu.mdc', `---\ndescription: Check AI crawler access and AI assistant recommendations with Opazu\nalwaysApply: false\n---\n${block}`, true);
  console.log(done.join('\n'));
  if (site.includes('YOUR-SITE')) console.log('\nNo homepage found in package.json: replace YOUR-SITE, or run again with --url.');
  console.log('\nTry it now: npx -y opazu readiness ' + site);
}

async function main() {
  const o = args(process.argv.slice(2));
  const cmd = o._[0];
  if (!cmd || cmd === 'help' || o.help) { console.log(HELP); return; }
  if (cmd === 'readiness') return readiness(o);
  if (cmd === 'init') return init(o);
  if (cmd !== 'check') { console.error(`Unknown command "${cmd}".\n\n${HELP}`); process.exit(2); }
  let key = process.env.OPAZU_API_KEY || '';
  const p = pkg(); const c = conf();
  const name = o.name || c.name || p.displayName || p.name;
  const website = o.url || c.url || p.homepage;
  const what = o.what || c.what || p.description;
  if (!o.city && c.city) o.city = c.city;
  if (!o.state && c.state) o.state = c.state;
  if (!o.ais && Array.isArray(c.ais)) o.ais = c.ais.join(',');
  if (o['fail-under'] === undefined && c.fail_under !== undefined) o['fail-under'] = c.fail_under;
  if (!name || !website || !what) { console.error('Need --name, --url and --what (or an opazu.json, or a package.json with name, homepage and description). Run npx opazu init to create opazu.json.'); process.exit(2); }
  const local = !!(o.city && o.state);
  const body = { business_name: String(name), website: String(website), business_type: String(what), wait: true, ...(local ? { city: String(o.city), state: String(o.state) } : { online: true }), ...(o.ais ? { engines: String(o.ais).split(',').map(s => s.trim()) } : {}) };
  if (!o.json) console.error(`Asking AI assistants about ${name}… (usually 1-3 minutes)`);
  let r = await call('POST', '/checks', key, body);
  if (!key && r.anon_key) { key = r.anon_key; if (!o.json) console.error(`Free first check (no account). To keep it and run more, open: ${r.claim_url}`); }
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
