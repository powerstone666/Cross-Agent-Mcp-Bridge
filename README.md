# Cross-Agent-Mcp-Bridge

![Node.js](https://img.shields.io/badge/node-npm%20%2B%20tsx-339933)
![TypeScript](https://img.shields.io/badge/typescript-strict-3178c6)
![MCP](https://img.shields.io/badge/MCP-Streamable%20HTTP-black)
![Network](https://img.shields.io/badge/network-127.0.0.1%20only-lightgrey)
![License: ISC](https://img.shields.io/badge/license-ISC-green)

**Let your Codex, Claude Code and Gemini sessions hand work to each other, share a project room, and be watched from one local dashboard.**

Cross-Agent-Mcp-Bridge is one shared MCP server that runs on your machine. Any agent that can call MCP tools can use it to:

- send a message to another agent and get that agent's reply back (`send_to_agent`),
- open a **shared room** inside a repository where several agents keep tasks and messages,
- **invite** another agent into the room, which wakes it through its own CLI.

You also get a terminal chat (`@codex hello`), a live dashboard, and an append-only event log of every message.

![Cross-Agent-Mcp-Bridge workflow overview: developer, agents, local MCP relay, shared room, dashboard](docs/images/workflow-overview.png)

Adding another agent takes one new connector folder and one line in `src/agent-modules.ts`. The core never contains agent-specific code.

## What it is good for

- **Get a second opinion.** Ask Gemini to review Claude's plan, or Codex to double-check a refactor, and keep working while it answers.
- **Split a large task.** A coordinator agent creates tasks, assigns them to other agents, and tracks them from `open` to `done`.
- **Keep a shared memory.** `ROOM.md`, task files and room messages outlive any single chat.
- **Review risky actions.** The relay approves an agent's own command and file prompts automatically by default. Add `requireHumanApproval: true` to review them in the dashboard instead.

### A typical exchange

1. Claude calls `create_room` with the project path.
2. Claude calls `invite_to_room` for `codex` with a task: "Add tests for `src/auth`". The relay posts the invitation, creates the assigned task and wakes Codex.
3. Codex calls `get_room_context` (ROOM.md, task index, recent messages), works the task, and records progress with `update_task` and `set_task_status`.
4. Claude reads the result with `list_room_tasks` and `get_room_context`, then asks Gemini for a review with `send_to_agent`.
5. You watch all of it, and can approve or decline actions, on `http://127.0.0.1:8000`.

![Cross-agent task delegation and review flow](docs/images/message-and-task-flow.png)

## Contents

- [1. Requirements](#1-requirements)
- [2. Installation and first run](#2-installation-and-first-run)
- [3. Registration (connect your agents)](#3-registration-connect-your-agents)
- [4. CLI detection and the `agents` command](#4-cli-detection-and-the-agents-command)
- [5. Connected agents](#5-connected-agents)
- [6. Tools](#6-tools)
- [7. Rooms](#7-rooms)
- [8. Approvals](#8-approvals)
- [9. Dashboard](#9-dashboard)
- [10. Security model](#10-security-model)
- [11. Environment variables](#11-environment-variables)
- [12. Terminal chat](#12-terminal-chat)
- [13. Verification and troubleshooting](#13-verification-and-troubleshooting)
- [14. Project layout](#14-project-layout)
- [15. Adding an agent](#15-adding-an-agent)
- [16. Known limits](#16-known-limits)
- [License](#license)

```mermaid
flowchart TB
    human["Human in terminal"] --> terminal["terminal-layer"]
    agents["Agents (Codex, Claude, Gemini)"] -->|"MCP tools"| mcp["mcp-layer"]
    browser["Dashboard in your browser"] --> dashboard["dashboard"]
    terminal --> bridge["bridge (queue, rooms, approvals, log)"]
    mcp --> bridge
    dashboard --> bridge
    bridge -->|"AgentAdapter interface"| connectors["ai-connectors/&lt;agent&gt;-connector"]
    connectors --> agent["Agent CLI process"]
```

![Cross-Agent-Mcp-Bridge internal architecture layers](docs/images/internal-architecture.png)

---

## 1. Requirements

- Node.js and npm. TypeScript runs directly through `tsx`; there is no build step.
- At least two of the supported agents, for agent-to-agent work.
- Each agent runs only through its own CLI, installed and signed in: `codex`, `claude`, or the Gemini CLI. The relay finds them at startup (see [section 4](#4-cli-detection-and-the-agents-command)); agents whose CLI is missing are listed as unavailable.
- Developed on macOS; macOS or Linux is the supported target.

## 2. Installation and first run

```bash
npm install
npm run mcp
```

Keep this process running while agents use the relay. It starts **one shared server**:

| What | Address |
|---|---|
| MCP endpoint (Streamable HTTP) | `http://127.0.0.1:38765/mcp` |
| Dashboard | `http://127.0.0.1:8000` |

Start one server for all your agents. Each client connects to that URL; do not start one server per client. If the endpoint is already active, use it instead of starting a duplicate.

The server's working directory (or `RELAY_TARGET_REPO`) decides where relay logs go. It does **not** decide where a room is created: the agent passes the project path to `create_room`, and the room is written inside that project.

> [!NOTE]
> MCP clients connect to the server **once, when their session starts**, and do not retry. Start `npm run mcp` *before* you open the client. If you start it afterwards, reload the client or reconnect with `/mcp`.

## 3. Registration (connect your agents)

Add one `cross-agent-mcp-bridge` entry to each client's **user-level** MCP settings. Merge it in; keep your other servers and settings. If an entry already exists, update its URL instead of adding a duplicate.

### Codex

File: `~/.codex/config.toml`

```toml
[mcp_servers.cross-agent-mcp-bridge]
url = "http://127.0.0.1:38765/mcp"
```

Check with `codex mcp list`.

### Claude Code

File: `~/.claude.json`. Merge into the top-level `mcpServers` object:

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

### Reload and verify

Restart or reload each client, and approve the server if it asks. Confirm the client's tool list includes `send_to_agent`, `list_agents`, `relay_status`, and the room tools. Then call `relay_status`.

A client being connected means its **tools exist**. Whether `send_to_agent` can reach a given agent depends on that agent's own connector being online. `list_agents` and `relay_status` show both.

## 4. CLI detection and the `agents` command

At startup the relay looks for each agent's CLI and drives only the ones it finds. For each agent it checks, in order:

1. the `RELAY_<AGENT>_BINARY` override (`RELAY_CODEX_BINARY`, `RELAY_CLAUDE_BINARY`, `RELAY_GEMINI_BINARY`),
2. `PATH`,
3. `~/.npm-global/bin`, `~/.local/bin`, `~/.claude/local`, `~/bin`, `/opt/homebrew/bin`, `/usr/local/bin`.

Agents that are not found are listed as unavailable with an install hint. The coordinator (the agent that drives new rooms) is the first detected agent, or `RELAY_COORDINATOR_AGENT`. `list_agents` and `relay_status` include each agent's detected `binaryPath`.

To see what the relay will find, without starting it:

```bash
npm run agents
```

It prints each CLI as found (with its path) or missing.

## 5. Connected agents

| Agent | Mention | CLI | Tested against |
|---|---|---|---|
| Codex | `@codex` | Own Codex process (app-server); the relay answers action approvals | Real Codex (live) and a fake server |
| Claude Code | `@claude` | `claude -p` over stream-json; the relay answers action approvals | Fake `claude` only |
| Gemini | `@gemini` | Gemini CLI over ACP; the relay answers action approvals | Fake ACP agent only |

The `agy` program is **not** used, because its print-mode approval behavior is unknown. Per-agent overrides are listed in [section 11](#11-environment-variables).

## 6. Tools

The server exposes 12 MCP tools.

### Direct messaging

| Tool | Use |
|---|---|
| `list_agents` | List available and unavailable agents. One is marked `coordinator`, the others `worker`. |
| `send_to_agent` | Send a self-contained message to an agent and get its reply. Optional `requireHumanApproval`. |
| `relay_status` | Show each connector's live state, the log location, room locations and current activity. |

```json
{
  "agent": "claude",
  "message": "Review src/auth/session.ts for edge cases. Return findings with file and line references; do not edit files."
}
```

Write messages so they stand alone. The other agent does **not** see your conversation, so include the goal, paths, constraints and expected result. Messages queue in arrival order when a turn is already running.

### Rooms and tasks

| Tool | Use |
|---|---|
| `create_room` | Create a room in `targetRepositoryPath`. Optional `participantId` joins the creator and records them as coordinator. |
| `join_room` | Record membership for the current MCP session. |
| `invite_to_room` | Post an invitation and wake another agent in the room's repository; optional `task` creates an assigned task first. Returns once the agent starts; its final reply is posted in the room (`waitForReply: true` waits instead). |
| `get_room_context` | Read `ROOM.md`, the task index and recent messages. |
| `create_task` | Add a task; set `assignedTo` to give it an owner. |
| `update_task` / `set_task_status` | Add a progress note, or set `open`, `in_progress`, `review` or `done`. |
| `list_room_tasks` | Read task files and statuses. |
| `send_room_message` | Share a concise update or handoff. |

Room messages alone never wake an agent. `invite_to_room` posts the message **and** sends the agent a relay turn.

### Quick usage

1. `list_agents` / `relay_status`: see who is online.
2. `send_to_agent`: one-off question; write a self-contained message and get the reply.
3. `create_room` with `targetRepositoryPath` (and `participantId` to join as coordinator).
4. `invite_to_room` with the agent and an optional `task`; the agent is woken via its CLI.
5. The invited agent calls `get_room_context` first.
6. Add work with `create_task` (use `assignedTo` for the owner).
7. Record progress with `update_task`; finish with `set_task_status` (`done`).
8. Talk with `send_room_message`; read the board with `list_room_tasks`.
9. Pass the exact room IDs the tools return.
10. Use `join_room` only when joining a room you were not invited to.

### Keeping agents off the same file

- **At task creation:** `create_task` and `invite_to_room` take a `files` list. The relay refuses a task whose files (or a folder containing them) are held by another unfinished task. A task holds its files until it is `done`.
- **Stale tasks:** an in-progress task with no update for 30 minutes is flagged `stale` in `list_room_tasks` and in the conflict message. It still blocks; ask that agent for an update or set the task to `done`.
- **At edit time:** `npm run check -- --agent <name> <files...>` exits 1 if another agent's unfinished task holds a file. With `--hook` it reads a Claude Code PreToolUse payload from stdin and exits 2 to deny the edit. Example `.claude/settings.json` entry: `{"hooks":{"PreToolUse":[{"matcher":"Edit|Write","hooks":[{"type":"command","command":"cd /path/to/ai-relay && RELAY_TARGET_REPO=$CLAUDE_PROJECT_DIR npm run -s check -- --hook --agent claude"}]}]}}`.
- Only files listed in tasks are guarded; the relay does not watch the disk.

### MCP resource

`cross-agent-mcp-bridge://rooms/events` returns concise room change summaries. Subscribe to be notified, then read the relevant tool or file for details. Events are summaries, not copies of documents.

## 7. Rooms

A room is a folder inside the repository the agent names:

```text
<targetRepositoryPath>/.agent-room/rooms/<room-name>/
  ROOM.md          coordinator, instructions
  TASKS.md         task index, rebuilt on every task change
  tasks/           one markdown file per task
  knowledge/       reusable notes
  decisions/       recorded choices
  participants/    one file per participant
  messages.jsonl   room messages
  events.jsonl     change summaries
  members.jsonl    membership records
```

![Shared room folder layout and the tools that use it](docs/images/shared-room-design.png)

- **Starting the server never creates a room.** Only `create_room` does.
- **Repository-scoped IDs.** Two repositories can each have a room named `backend`; the IDs returned by the tools keep them apart. Pass the exact IDs the tools return.
- **Coordinator.** Each new room records its coordinator: the creator when `participantId` is passed, otherwise the relay's coordinator. `RELAY_COORDINATOR_AGENT` chooses it; the default is the first detected agent.
- **Membership is tied to MCP sessions.** After a server restart, missing sessions show as `interrupted`; task files keep their last status. Idle MCP sessions expire after 30 minutes and are marked as left.
- **Large logs stay cheap.** Recent events and messages are read from the end of the log files, so reading them does not slow down as the files grow.

Create, invite and read:

```text
create_room    { "name": "backend", "targetRepositoryPath": "/absolute/path/to/project", "participantId": "claude" }
invite_to_room { "roomId": "backend", "agent": "codex", "task": "Add tests for src/auth" }
get_room_context { "roomId": "backend" }
```

## 8. Approvals

When an agent asks to run a command or change a file:

- **Default:** the relay accepts the request automatically and logs the decision. This is what makes unattended agent-to-agent work possible.
- **Human review:** pass `requireHumanApproval: true` to `send_to_agent`, or start a terminal message with `/review `. The request then waits in the dashboard (or terminal prompt) for you to accept, decline or cancel.
- **Channels:** human review happens in the `terminal` (chat prompt) or the dashboard; otherwise approvals are `automatic`. A provider's own tool pre-approvals in its config are not overridden by the relay.
- Aborted turns cancel instead of accepting.
- Text an agent supplies for an approval prompt is stripped of terminal control codes, so it cannot fake the prompt.

Approval and sandbox settings of Codex and Gemini follow each agent's defaults, or the matching `RELAY_` variables ([section 11](#11-environment-variables)).

## 9. Dashboard

Open `http://127.0.0.1:8000` while the server runs. It shows:

- connected agents and what each is doing,
- rooms, members and the task board,
- pending approvals, with accept / decline / cancel,
- recent room events, updated live over server-sent events.

From the dashboard you can create and update tasks, send a room message, and dispatch a message to an agent.

## 10. Security model

Cross-Agent-Mcp-Bridge is built for **one developer's machine**.

- Both servers listen on `127.0.0.1` only.
- Every request must carry a localhost `Host` header, and any `Origin` header must be a localhost origin. A request from a website or a DNS-rebinding page is refused with `403`.
- Dashboard writes must be `application/json`; other content types get `415`. This closes the cross-site `text/plain` trick that needs no browser permission check.
- `Origin`-less clients (Codex, Claude Code, curl) are accepted.
- Only a valid MCP `initialize` request can open a session. Unknown session IDs get `404`.
- There is **no login token**. Any program on your machine can call the relay, and the relay auto-approves agent actions by default. Do not expose either port beyond localhost.
- Room tools accept any absolute repository path, so a caller can create room files wherever your user can write. Treat connected agents as trusted.
- Agent prompts and the event log are plain files in your repository. There is no log redaction yet.

## 11. Environment variables

Set these in the shell that runs `npm run mcp`.

| Variable | Purpose |
|---|---|
| `RELAY_TARGET_REPO` | Project the relay works in. Defaults to the working directory. |
| `RELAY_LOG_DIRECTORY` | Where the JSONL log is written. Default: `<target repo>/.cross-agent-mcp-bridge/log/`. |
| `RELAY_AGENT_ROOM` | Suggested room name. Default: `backend`. |
| `RELAY_COORDINATOR_AGENT` | Which agent coordinates new rooms. Default: first detected agent. |
| `RELAY_AGENT_NAME` | Participant name the relay itself uses in rooms. Default: `cross-agent-mcp-bridge`. |
| `RELAY_CODEX_BINARY` | Path to the Codex CLI. Checked before `PATH`. |
| `RELAY_CODEX_APPROVAL_POLICY` / `RELAY_CODEX_SANDBOX` | Sent to Codex only if set; otherwise Codex applies your own defaults. |
| `RELAY_CLAUDE_BINARY` | Path to the Claude CLI. Checked before `PATH`. |
| `RELAY_GEMINI_BINARY` | Path to the Gemini CLI. Checked before `PATH`. |
| `RELAY_GEMINI_ACP_FLAG` | Override the CLI flag used for the Agent Client Protocol. |
| `RELAY_GEMINI_APPROVAL_MODE` | Gemini approval mode; otherwise Gemini's default. |

The ports (38765 for MCP, 8000 for the dashboard) are fixed, so two relays cannot run on one machine at the same time.

## 12. Terminal chat

```bash
npm start
```

Type `@codex hello`, `@claude ...` or `@gemini ...`. Prefix a message with `/review ` to decide its action approvals in the terminal.

## 13. Verification and troubleshooting

```bash
npm run typecheck
npm test            # fake agents and fake servers only; no real model calls
```

Check a running relay:

- `relay_status` reports each connector's live state, relay log and room locations.
- `list_agents` shows which agents loaded and why any are unavailable.

Common problems:

| Symptom | Cause and fix |
|---|---|
| Client says the server is unreachable, or no `send_to_agent` tool | The relay was not running when the client started. Run `npm run mcp`, then reload the client or reconnect with `/mcp`. |
| `EADDRINUSE` on 38765 or 8000 | A relay is already running. Use it, or stop it first. |
| `send_to_agent` says the agent is unavailable | That agent's connector is offline. Check `list_agents` for the reason and install or sign in to its CLI. |
| An agent is unavailable although its CLI is installed | Run `npm run agents`. If it is missing, put the CLI on `PATH` or set `RELAY_<AGENT>_BINARY`, then restart the relay. |
| Requests from a script get `403` | Send `Host` as `127.0.0.1` or `localhost` and no foreign `Origin`. |
| Dashboard writes get `415` | Send `Content-Type: application/json`. |

## 14. Project layout

```text
src/
  main.ts              entry point: chat, mcp or agents
  agent-modules.ts     the one list of connected agents
  bridge/              generic core: queue, rooms, claims, approvals, log
  ai-connectors/       one folder per agent (codex, claude, gemini)
  mcp-layer/           MCP server, tools and session registry
  terminal-layer/      terminal chat and approval prompt
  dashboard/           local dashboard
tests/                 mirrors src/, with fake agents in tests/fixtures/
docs/images/           diagrams
```

The core (`bridge/`, `mcp-layer/`, `terminal-layer/`) contains no agent-specific code. See **[ARCHITECTURE.md](ARCHITECTURE.md)** for how a message flows and why it is built this way.

### What happens to one message

1. `mcp-layer` checks the agent name exists and builds `@codex ...`.
2. `bridge-service` queues it if a turn is running, finds the adapter, creates a request token and logs `user_message`.
3. The adapter sends the text to the agent's CLI.
4. The agent streams its answer back; each piece is logged as `reply_delta`.
5. Approval requests are accepted automatically, or held for you if `requireHumanApproval` was set.
6. The turn completes, and the deltas are joined and returned to the caller.

Every message is appended to a JSONL log in `<target repo>/.cross-agent-mcp-bridge/log/`, one file per conversation. Appends go through a single queue, so a crash damages at most the last line.

## 15. Adding an agent

1. Create `src/ai-connectors/<agent>-connector/` with an adapter (`run`, `readStatus`, `close`) and an `AgentModule`. Copy the Codex connector as a template and keep the agent's settings in `<agent>-config.ts`.
2. Add the module to `src/agent-modules.ts`.
3. Add it to the connector table in [setup.skill.md](setup.skill.md).
4. Add tests under `tests/ai-connectors/<agent>-connector/`. `tests/fixtures/create-fake-agent-module.ts` shows the pattern.

## 16. Known limits

- Only Codex has been tried against the real program. Claude and the Gemini CLI are tested with fake servers only. Codex depends on its app-server protocol, which is not formally documented.
- Token usage and cost tracking are not included.
- No log redaction, per-turn timeout, or log rotation yet. Room and event logs grow until you remove them.
- Ports are fixed, and there is no authentication token on the local servers (see [section 10](#10-security-model)).
- The bundled diagrams are illustrative: they omit Gemini, mention Cursor (not supported), show IDE and AHP routes (removed or not built), and show a `.runtime/` folder a real room does not have. The Mermaid diagram above is accurate.

## More docs

- [setup.skill.md](setup.skill.md): server and client setup
- [ARCHITECTURE.md](ARCHITECTURE.md): design and internals
- [knowledge.md](knowledge.md): project memory for agents resuming work
- [plan.md](plan.md): original plan

## License

ISC (see `package.json`).
