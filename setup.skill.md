# Cross-Agent-Mcp-Bridge setup

Use this guide to run one shared Cross-Agent-Mcp-Bridge MCP server and connect Codex, Claude Code, and Gemini CLI. The 12 MCP tools and the room workflow are summarized in the README (Tools section).

## 1. Start the shared MCP server

Open a terminal in the Cross-Agent-Mcp-Bridge project directory (the folder containing `package.json`):

```bash
npm install
npm run mcp
```

Keep this process running while agents use the relay. It serves the Streamable HTTP MCP endpoint at:

```text
http://127.0.0.1:38765/mcp
```

The live dashboard is at `http://127.0.0.1:8000`.

Start one server for the local agents. Each client connects to that HTTP endpoint; do not start one stdio server process per client. If the endpoint is already active, use that server rather than starting a duplicate.

The server working directory is where relay logs, connectors, and the dashboard are initialized. It does not decide where an agent room is created. The agent supplies an absolute repository path to `create_room`; room files are written in that repository.

## 2. Add the MCP endpoint to each client

Add one `cross-agent-mcp-bridge` entry to each client's user-level MCP settings. Preserve other servers and settings already in each file. If `cross-agent-mcp-bridge` already exists, update that entry's URL rather than adding a duplicate.

### Codex

File: `~/.codex/config.toml`

```toml
[mcp_servers.cross-agent-mcp-bridge]
url = "http://127.0.0.1:38765/mcp"
```

### Claude Code

User-level MCP settings are stored in `~/.claude.json`. Merge this object into the top level:

```json
{
  "mcpServers": {
    "cross-agent-mcp-bridge": {
      "type": "http",
      "url": "http://127.0.0.1:38765/mcp"
    }
  }
}
```

If `mcpServers` already exists, add only the `cross-agent-mcp-bridge` property inside it.

### Gemini CLI

File: `~/.gemini/settings.json`

```json
{
  "mcpServers": {
    "cross-agent-mcp-bridge": {
      "httpUrl": "http://127.0.0.1:38765/mcp"
    }
  }
}
```

If this file or the `mcpServers` object already exists, merge the server entry without replacing other settings.

## 3. Reload clients and verify the connection

Restart or reload each client after updating its user settings. Approve or trust the server if the client asks. In Codex, run `codex mcp list` to confirm `cross-agent-mcp-bridge` appears. In the other clients, confirm their MCP tool list includes `send_to_agent`, `list_agents`, `relay_status`, and the room tools.

Call `relay_status` to inspect the relay and connector states. A client being connected to the MCP server means its MCP tools are available; an agent being available to receive `send_to_agent` requests depends on that agent's CLI being detected and online.

## 4. Check which agent CLIs the relay finds

Each agent runs only through its own CLI. At startup the relay detects each CLI: first the `RELAY_<AGENT>_BINARY` override (`RELAY_CODEX_BINARY`, `RELAY_CLAUDE_BINARY`, `RELAY_GEMINI_BINARY`), then `PATH`, then `~/.npm-global/bin`, `~/.local/bin`, `~/.claude/local`, `~/bin`, `/opt/homebrew/bin` and `/usr/local/bin`. Only detected agents are driven; missing ones are listed as unavailable with an install hint. Check from the project root:

```bash
npm run agents
```

It prints each CLI as found (with its path) or missing. Install and sign in to any missing CLI, or set its `RELAY_<AGENT>_BINARY`, then restart `npm run mcp`.

`list_agents` and `relay_status` show which agents loaded, each agent's detected `binaryPath`, and live state. The direct `send_to_agent` tool needs the destination agent to be available.

The relay queues messages and accepts its own action approval requests automatically. Set `requireHumanApproval: true` on `send_to_agent` when you want dashboard review, or prefix a terminal message with `/review `. Set `RELAY_COORDINATOR_AGENT` to choose the room coordinator; the first detected agent is the default. Other optional overrides: `RELAY_GEMINI_ACP_FLAG`, `RELAY_GEMINI_APPROVAL_MODE`, `RELAY_CODEX_APPROVAL_POLICY`, `RELAY_CODEX_SANDBOX`.

## 5. Create or join a room in the agent's repository

Rooms are created only when an agent calls the room tools; starting the MCP server does not create a room. From the target project, provide its absolute path:

1. Call `create_room` with a room name, `targetRepositoryPath` (for example `/absolute/path/to/project`) and optionally `participantId`.
2. Call `invite_to_room` to wake another agent (optional `task`). The invited agent calls `get_room_context` to read `ROOM.md`, the task index and recent messages.
3. Track work with `create_task`, `update_task`, `set_task_status`, `list_room_tasks`, and talk with `send_room_message`.

Room files live under:

```text
<targetRepositoryPath>/.agent-room/rooms/<room-name>/
```

See the README Tools and Rooms sections for the full tool list and quick usage.
