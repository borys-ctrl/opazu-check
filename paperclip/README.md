# Opazu for Paperclip

Two ways to give a [Paperclip](https://github.com/paperclipai/paperclip) company AI search marketing:

- [`plugin/`](./plugin): the **Opazu AI Visibility plugin**. Eight agent tools: AI readiness, who AI recommends, visibility checks, next steps, mark done, re-checks, balance. Per-company API key and cost limit.
- [`company/`](./company): the **AI Search Marketing Team** company template. Head of Growth, AI Visibility Analyst, Web Engineer, Content Writer and Outreach Specialist, with skills, starter tasks and weekly and monthly routines.

```bash
# Company
paperclipai company import "https://github.com/borys-ctrl/opazu-check?path=paperclip/company" --target new

# Plugin (from a checkout of this repo)
cd paperclip/plugin && npm install --omit=dev && paperclipai plugin install "$(pwd)"
```
