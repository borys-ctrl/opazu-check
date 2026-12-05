---
name: ai-visibility
description: Check whether AI assistants (ChatGPT, Gemini, Perplexity, Claude, Grok) recommend an app, website or local business, and fix what keeps it out of their answers. Use when the user asks if AI recommends them, about GEO, AEO, LLM SEO or "AI search", why competitors show up in ChatGPT and they don't, before or after a launch, or whether AI crawlers can read their site.
---

# AI visibility with Opazu

The Opazu MCP server (`opazu`, added by this plugin) asks the real AI assistants the questions buyers ask, through their official APIs, and reports how often the product is named, who is named instead, and which sites the AIs read.

## Pick the right tool

- **Can AI crawlers read the site?** `check_ai_readiness` with the URL. Free and instant. It checks robots.txt for AI crawlers, text visible without JavaScript, title, description, H1, schema.org, sitemap, llms.txt and canonical, and returns a fix for each problem. Run it first for any web project, and again after changes.
- **Do AI assistants recommend it?** `check_ai_visibility` with the name, website, and what it is in a buyer's words (for an app or online product set `online: true`; for a local business give city and state). It costs a little from the account balance (`account` shows prices and balance; new accounts get free credit). It takes 1 to 5 minutes: poll `get_report` with the `report_id` about every 30 seconds.
- **What to do next?** `get_tasks` with the `report_id` returns 3 to 5 steps, each with its evidence and whether you (the agent) can do it.
- **Record and prove progress:** `mark_done` after finishing a step, `verify_progress` 1 to 3 weeks later to compare fresh answers with the first check, `schedule_recheck` for weekly or monthly re-checks.
- `list_my_checks` finds earlier reports across sessions.

## How to work

1. In a code repository, run `check_ai_readiness` on the production URL and fix what fails in the code itself: robots.txt, server-rendered text, meta tags, JSON-LD, sitemap, llms.txt. Show the user the diff.
2. Ask before `check_ai_visibility`, `verify_progress` or `schedule_recheck`, since they spend the user's balance. State the price from `account`.
3. When the report is ready, lead with the number ("named in 3 of 21 answers"), then who was named instead and the sites the AIs cited. Do not overstate: answers vary between runs, and API answers can differ from the consumer chat apps.
4. Do the steps from `get_tasks` that are code or content you can write (comparison pages, FAQs, schema, docs). Leave account-only steps (directory listings, review requests) to the user, with exact instructions.

The first time a tool runs, the user signs in to Opazu in the browser with their email (OAuth, no password or key).
