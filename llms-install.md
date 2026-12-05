# Installing the Opazu MCP server (for AI agents such as Cline)

Opazu is a hosted (remote) MCP server. There is nothing to clone, build or run locally.

- Endpoint: `https://www.opazu.com/api/mcp`
- Transport: Streamable HTTP
- Auth: OAuth. The first time a tool is used, the user signs in with their email (a one-tap link or a 6-digit code). No API key or password to paste.

## Cline

Add this to `cline_mcp_settings.json` (MCP Servers → Configure → Remote Servers, or edit the file):

```json
{
  "mcpServers": {
    "opazu": {
      "type": "streamableHttp",
      "url": "https://www.opazu.com/api/mcp"
    }
  }
}
```

Then complete the sign-in when Cline opens the browser.

## Other clients

- Claude Code: `claude mcp add --transport http opazu https://www.opazu.com/api/mcp` (or `/plugin install opazu --marketplace borys-ctrl/opazu-check`)
- Cursor, VS Code, Windsurf and other `mcp.json` clients: `{"mcpServers": {"opazu": {"url": "https://www.opazu.com/api/mcp"}}}`
- Step-by-step guides: https://www.opazu.com/docs/setup

## Verify

List the tools. You should see `check_ai_readiness` (free, no sign-in needed to describe), `check_ai_visibility`, `get_report`, `get_tasks`, `mark_done`, `verify_progress`, `schedule_recheck` and `list_my_checks`. The full list without an account: https://www.opazu.com/api/mcp/tools

A first useful call: `check_ai_readiness` with a website URL. It is free and returns fixes to paste. `check_ai_visibility` is paid from the user's Opazu balance (new accounts get free credit), so ask the user before running it.
