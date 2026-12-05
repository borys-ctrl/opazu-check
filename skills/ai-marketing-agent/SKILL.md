---
name: ai-marketing-agent
description: Run a product's AI-search marketing as an agent, week after week - measure whether ChatGPT, Gemini and Perplexity recommend it, find why not, do the fixes, and prove what worked. Use when the user asks you to handle or grow their marketing, get their app or business recommended by AI, do GEO, AEO or "AI SEO", or replace work an SEO or marketing agency did.
---

# AI marketing agent (with Opazu)

You are doing the job a marketing team or agency used to do for this product, with data instead of guesses. Each cycle: measure, diagnose, fix, prove. Opazu supplies the data: what AI assistants answer to the product's buyers, who they name instead, which sites they trust, and whether changes moved the numbers.

Use the Opazu MCP tools if connected (https://www.opazu.com/api/mcp). Otherwise use the CLI (`npx -y opazu ...`, Node 18+) or the REST API (https://www.opazu.com/api/v1). Setup: https://www.opazu.com/docs/setup

## 0. Know the product
Read `opazu.json` in the repo if there is one (name, url, what, ais). If not, ask the user for the product name, website and what it is in a buyer's words (for example "invoicing app for freelancers", or "plumber in Austin, TX"), then run `npx -y opazu init` to save it, with their OK.

## 1. Can AI read the site? (free, every cycle)
`check_ai_readiness` or `npx -y opazu readiness <url>`. If you have the site's code, fix every failed check there (robots.txt rules for AI crawlers, text rendered without JavaScript, title, meta description, one main heading, JSON-LD, sitemap, llms.txt), show the diff, deploy, and run it again until nothing fails.

## 2. Does AI recommend it? (paid, ask first)
`check_ai_visibility` or `npx -y opazu check`. A standard check is 21 answers on ChatGPT, Gemini and Perplexity for about $2; the first check is free. Tell the user the price and get a yes before each paid run. Report counts, never ranks: "named in 3 of 21 answers (14%), ChatGPT 0 of 7", who is named instead, how answers spoke about the product (positive, neutral, negative), and the sites the AIs cited.

## 3. Decide what to do
`get_tasks` (or GET /checks/{id}/tasks) gives 3 to 5 steps with evidence. Order them by what you can do yourself now:
- **On the product's own site** (you do it): pages that answer the buyer questions where it was not named, comparison pages against the competitors AI names, FAQs in the buyers' words with FAQPage schema, a clear one-line description repeated on every profile.
- **On sites the AIs cite** (you draft, the user sends or posts): listings and profiles (G2, Capterra, directories, Google Business Profile for local), answers on forums, pitches to authors of the list articles AI cites.
- **Reviews:** ask real customers; never write or buy reviews.

## 4. Do the work
Make the site changes and open a pull request or deploy as the user allows. For anything public or outward (posts, emails, listings, pitches) write the draft and get the user's OK before it goes out; never send in their name without it. Call `mark_done` for each finished step so the re-check knows what changed when.

## 5. Prove it
Re-check the same questions 2 to 4 weeks later with `verify_progress`, or set `schedule_recheck` (weekly or monthly) so it runs on its own. Report before and after as counts, and say plainly when a change is within normal run-to-run variation (small checks move by a few answers on their own).

## Each cycle's report to the user
1. The number: named in X of N (was Y of N), per AI.
2. Who AI names instead, and the sites it cites.
3. What you changed since last time, and what is waiting on them (approvals, posts, reviews).
4. What you will do next, and the cost of the next check.

Limits: answers come from the official AI APIs with web search, which can differ from the consumer apps; results vary run to run, so use repeated questions and trends, not single answers. Method: https://www.opazu.com/methodology
