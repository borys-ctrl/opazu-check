---
name: ai-visibility-cli
description: Check whether AI crawlers can read a website and whether ChatGPT, Gemini and Perplexity recommend an app or business, using the Opazu CLI (no MCP server needed). Use when the user asks about AI visibility, GEO, AEO, LLM SEO, "AI search", why AI assistants name competitors instead of them, or before a launch or release of a website.
---

# AI visibility with the Opazu CLI

Works in any agent that can run shell commands. Needs Node.js 18+.

## 1. Can AI crawlers read the site? (free, no key)

```bash
npx -y opazu readiness https://example.com
```

Checks robots.txt for AI search and training crawlers, text visible without JavaScript, title, description, main heading, schema.org data, sitemap, llms.txt and canonical address, and prints a fix for each problem. Add `--json` for machine-readable output, and `--fail-on-blocked` (exit 1 if AI search crawlers are blocked) or `--fail-under <n>` (exit 1 if fewer than n checks pass) in CI.

In a code repository, fix what fails in the code itself (robots.txt, server-rendered text, meta tags, JSON-LD, sitemap, llms.txt), show the user the diff, deploy, and run it again.

## 2. Do AI assistants recommend it?

```bash
npx -y opazu check --name "Acme Invoices" --url acmeinvoices.com --what "invoicing app for freelancers"
```

`--what` is what the product is, in the words a buyer would search with. The first check needs no account or key; it prints a claim link to keep the report. Later checks use an API key (`OPAZU_API_KEY`, from https://www.opazu.com/account) and cost about $2 each, so ask the user before running one.

Report the result as a count ("named in 3 of 21 answers"), then who was named instead and which sites the AIs cited. Answers vary between runs, and they come from the official AI APIs with web search, which can differ from the consumer chat apps; say so rather than overstate.

## 3. Keep it running

- If the repo has an `opazu.json`, `npx -y opazu check` and `readiness` read the name, site, description and limits from it, so no flags are needed.
- `npx -y opazu init` creates `opazu.json` and adds these instructions to the repo's AGENTS.md (and CLAUDE.md, .cursor/rules if present), so future sessions check before a release. Ask the user before changing those files.
- README badge: `[![AI readiness](https://www.opazu.com/api/badge?url=SITE)](https://www.opazu.com/ai-readiness?url=SITE)`

## More

- MCP server for richer workflows (next steps, proof checks, re-checks): https://www.opazu.com/api/mcp, setup at https://www.opazu.com/docs/setup
- REST API: https://www.opazu.com/docs/api
- Method and limits: https://www.opazu.com/methodology
