# Opazu AI Visibility plugin for Paperclip

Give the agents in your [Paperclip](https://github.com/paperclipai/paperclip) company real data on AI search: whether ChatGPT, Gemini, Perplexity, Claude and Grok recommend your product when buyers ask, who they name instead, which sites they cite, what to change, and whether the changes worked.

## Tools agents get

| Tool | What it does | Cost |
|---|---|---|
| `opazu.ai-visibility:check_ai_readiness` | Can AI crawlers read the site? robots.txt rules for AI bots, text without JavaScript, title, schema.org, sitemap, llms.txt, each failure with a fix | Free |
| `opazu.ai-visibility:who_ai_recommends` | Which companies five AIs named for a category's buyer questions, with counts | Free |
| `opazu.ai-visibility:check_ai_visibility` | Ask the buyer questions (without your name) on ChatGPT, Gemini and Perplexity and count who gets named. `dry_run: true` returns the price | About $2 (first check without a key is free) |
| `opazu.ai-visibility:get_check` | Status and results: named in X of N answers, per AI, who is named instead, report link | Free |
| `opazu.ai-visibility:get_next_steps` | 3 to 5 next steps with the evidence for each | Free |
| `opazu.ai-visibility:mark_step_done` | Date a finished step, with a proof URL that Opazu verifies | Free |
| `opazu.ai-visibility:recheck` | Same questions again, compared with the first check: better, worse or inconclusive | Same as the check |
| `opazu.ai-visibility:account` | Balance, prices, top-up link | Free |

## Install

From a git checkout (works today):

```bash
git clone https://github.com/borys-ctrl/opazu-check
cd opazu-check/paperclip/plugin
npm install --omit=dev
paperclipai plugin install "$(pwd)"
```

From npm, once published: `paperclipai plugin install paperclip-plugin-opazu` (or Settings > Plugins > Install Plugin).

## Settings (per company)

- **Opazu API key**: pick a Paperclip secret holding a key from https://www.opazu.com/account. Optional: without a key, agents can use the free tools and run one free check a day.
- **Most a single check may cost (cents)**: default 300. The plugin sends it as `max_cost_cents`, so Opazu refuses a pricier check before charging anything. Set 0 to block paid checks.

Every paid call carries an idempotency key built from the agent run, so a retried tool call never charges twice.

## Pairs well with

The [AI Search Marketing Team](../company) company template: a Head of Growth, an AI Visibility Analyst, a Web Engineer, a Content Writer and an Outreach Specialist that run the measure, fix, prove cycle with these tools.

## Development

```bash
npm install
npm run typecheck
npm test        # runs every tool through Paperclip's test harness with a fake API
npm run build   # writes dist/ (committed, so git installs need no build)
```

Tested on Paperclip 2026.1207.0: the manifest passes Paperclip's validator, `paperclipai plugin install` reports `ready`, and all 8 tools show in `GET /api/plugins/tools`.

MIT licensed. Made by [Opazu](https://www.opazu.com). API docs: https://www.opazu.com/docs/api
