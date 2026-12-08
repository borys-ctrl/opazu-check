# Opazu: check if ChatGPT recommends your app

[![npm](https://img.shields.io/npm/v/opazu)](https://www.npmjs.com/package/opazu) [![AI readiness](https://www.opazu.com/api/badge?url=opazu.com)](https://www.opazu.com/ai-readiness?url=opazu.com)

Ask ChatGPT, Gemini, Perplexity, Claude and Grok the questions your buyers ask, without your name in them, and see:

- how often your app is **named** (for example "named in 4 of 18 answers"),
- **who is named instead**, per AI,
- which **sites the AIs read** before answering,
- a link to the full report with the next steps to get named.

Run it after every deploy (GitHub Action), from your terminal, or let your AI agent run it (MCP / REST API).
About $2 a check, pay per use. **Your first check needs no account or key.** No subscription.

## Try it now, no key

```bash
# Can AI crawlers read your site? Free, always, no key.
npx -y opazu readiness yoursite.com

# Do AI assistants recommend you? First check free, no key.
npx -y opazu check --name "Invoicely" --url invoicely.example --what "invoicing app for freelancers"
```

`readiness` checks robots.txt for AI search and training crawlers, text visible without JavaScript, title, description, main heading, schema.org data, sitemap, llms.txt and canonical address, and prints a fix to paste for each problem. `--fail-under <n>` exits 1 if fewer than n checks pass; `--fail-on-blocked` exits 1 if AI search crawlers are blocked (useful in CI).

The free `check` prints a claim link: open it to keep the report and get an API key for more checks.

## In your coding agent

**Claude Code** (plugin: the MCP server plus a skill that knows when to use it):

```
/plugin install opazu --marketplace borys-ctrl/opazu-check
```

**Gemini CLI** (extension):

```bash
gemini extensions install https://github.com/borys-ctrl/opazu-check
```

**Any agent that runs shell commands** (portable skill, no MCP): `skills/ai-visibility-cli/SKILL.md` in this repo.

**Repo instructions:** run `npx -y opazu init` (adds the block below to `AGENTS.md`, plus `CLAUDE.md` and `.cursor/rules` if you have them, with your site filled in from package.json), or paste it yourself so your agent checks before a release:

```markdown
## AI visibility (Opazu)
- Before a release, check that AI crawlers can read the site:
  npx -y opazu readiness https://YOUR-SITE --fail-on-blocked
  (free, no key). Fix what fails in the code.
- To see whether ChatGPT, Gemini and Perplexity recommend this product:
  npx -y opazu check --name "YOUR NAME" --url YOUR-SITE --what "what it is"
  First check free; later checks cost about $2, so ask the user first.
```

Any other MCP client: `https://www.opazu.com/api/mcp` (streamable HTTP, OAuth). Setup for Codex, Cursor, VS Code, Devin and more: [opazu.com/docs/setup](https://www.opazu.com/docs/setup).

**opazu.json** (created by `npx opazu init`) keeps your settings in the repo, so every agent session, terminal run and the GitHub Action check the same thing. Flags override it.

```json
{
  "$schema": "https://www.opazu.com/schema/opazu.json",
  "name": "Acme Invoices",
  "url": "https://acmeinvoices.com",
  "what": "invoicing app for freelancers",
  "ais": ["chatgpt", "gemini", "perplexity"],
  "fail_under": 10,
  "readiness": { "fail_on_blocked": true, "fail_under": 10 }
}
```

For a local business add `"city"` and `"state"`.

**Agent skills:** `skills/ai-visibility-cli` (one-off checks from any shell) and `skills/ai-marketing-agent` (an agent runs the product's AI-search marketing cycle: measure, fix, prove). Also listed at https://www.opazu.com/.well-known/agent-skills/index.json.

**README badge** for your own site (free, refreshes every few hours):

```md
[![AI readiness](https://www.opazu.com/api/badge?url=yoursite.com)](https://www.opazu.com/ai-readiness?url=yoursite.com)
```

## 1. After every deploy: GitHub Action

**Free, no key: can AI crawlers read your site?** Add this step after your deploy job. It fails the build if robots.txt blocks AI search crawlers, and writes the findings and fixes to the job summary.

```yaml
      - uses: borys-ctrl/opazu-check@v1
        with:
          mode: readiness
          url: https://invoicely.example
          fail-on-blocked: true
```

**Do AI assistants recommend you?** (about $2 a check)

1. Get an API key at [opazu.com/account](https://www.opazu.com/account) (free credit to start) and add it to your repo as the secret `OPAZU_API_KEY`.
2. Add this workflow as `.github/workflows/ai-visibility.yml`:

```yaml
name: AI visibility
on:
  workflow_dispatch:
  schedule:
    - cron: '0 9 * * 1'   # every Monday; or trigger it after your deploy job
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: borys-ctrl/opazu-check@v1
        with:
          api-key: ${{ secrets.OPAZU_API_KEY }}
          name: Invoicely
          url: https://invoicely.example
          what: invoicing app for freelancers   # how a buyer would search for it
          # ais: chatgpt,gemini,perplexity,claude,grok
          # fail-under: 10                      # fail the job if named in under 10% of answers
```

The result appears in the job summary:

| AI | Named | Most named instead |
|---|---|---|
| ChatGPT | 0% | FreshBooks |
| Gemini | 17% | Wave |
| Perplexity | 33% | FreshBooks |

Outputs: `visibility` (percent of answers that named you) and `report_url`.

Run it on a schedule (weekly) rather than on every push: AI answers change slowly, and each check costs about $2.

## 2. From your terminal

```bash
export OPAZU_API_KEY=your_key
npx -y opazu check --name "Invoicely" --url invoicely.example --what "invoicing app for freelancers"
```

Inside a project with a `package.json`, the name, `homepage` and `description` are used by default, so this is enough:

```bash
npx -y opazu check
```

Options: `--ais chatgpt,gemini,perplexity,claude,grok`, `--city Austin --state TX` (local business), `--fail-under 10`, `--json`.

## 3. From Claude, ChatGPT, Cursor or Claude Code (MCP)

Add the remote MCP server `https://www.opazu.com/api/mcp` as a connector, then ask:
"Use Opazu to check if AI assistants recommend my app, then help me with the next steps."
Setup per app: [opazu.com/agents](https://www.opazu.com/agents).

## 4. REST API

```bash
curl -X POST https://www.opazu.com/api/v1/checks \
  -H "Authorization: Bearer $OPAZU_API_KEY" -H "Content-Type: application/json" \
  -d '{"business_name":"Invoicely","website":"invoicely.example","business_type":"invoicing app for freelancers","online":true,"wait":true}'
```

Docs: [opazu.com/docs/api](https://www.opazu.com/docs/api) · OpenAPI: [opazu.com/openapi.json](https://www.opazu.com/openapi.json)

## 5. In a Paperclip agent company

For [Paperclip](https://github.com/paperclipai/paperclip) companies there is a plugin that gives agents the Opazu tools (with a per-company cost limit) and a ready-made **AI Search Marketing Team** company: Head of Growth, AI Visibility Analyst, Web Engineer, Content Writer and Outreach Specialist. See [`paperclip/`](./paperclip).

```bash
paperclipai company import "https://github.com/borys-ctrl/opazu-check?path=paperclip/company" --target new
```

## How the check works

Opazu writes the questions a buyer would ask for your category ("best invoicing app for freelancers"), asks each AI through its official API with web search on, in a fresh chat, several times, and counts the answers that name you. A single answer means little because AI answers change between runs; the share across many answers is the number that holds up.

## Pricing

Per answer: Perplexity 3¢, ChatGPT 12¢, Gemini 13¢, Claude 20¢, Grok 20¢. A standard check on ChatGPT, Gemini and Perplexity is under $2. New accounts start with free credit.

## License

MIT
