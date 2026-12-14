# Cross-Agent-Mcp-Bridge: How It Works

Cross-Agent-Mcp-Bridge lets one AI agent hand a message to another agent. Connected today: Codex, Claude Code and Gemini, each through its own CLI (see the table in section 2). The code is built so more agents can be added without touching the core.

## Words used in this project

Code comments use these words without explaining them again. Look them up here.

| Word | Meaning |
|---|---|
| **agent** | An AI assistant the relay can talk to, such as Codex. |
| **adapter** | The code that talks to one specific agent. Every adapter has the same three methods: `run`, `readStatus`, `close`. |
| **connector** | The folder that holds everything for one agent (`ai-connectors/<agent>-connector/`). |
| **bridge** | The generic core that reads `@agent message`, picks the adapter, runs one turn and logs it. |
| **MCP** | The protocol agents use to call tools. The relay uses the official v2 split SDK (`@modelcontextprotocol/server` and `@modelcontextprotocol/client`) for agent messaging/status and shared agent-room tools. |
| **JSON-RPC** | A message format with one request or reply per line. Codex's server speaks it. |
| **app-server** | The background process `codex app-server` that does the real work for Codex. |
| **thread** | One conversation with an agent. |
| **turn** | One question and its full answer. |
| **approval** | A request before an agent runs a command or changes a file. The relay accepts it automatically unless human review was requested. |
| **detection** | At startup the registry looks for each agent's CLI (override variable, `PATH`, common install folders). Only detected agents are driven. |
| **JSONL** | A log file with one JSON object per line. |

## 1. The big picture

```mermaid
flowchart TB
    human[Human in terminal] --> terminal[terminal-layer]
    agents[Other agents] -->|MCP tools| mcp[mcp-layer]
    terminal --> bridge[bridge]
    mcp --> bridge
    bridge -->|AgentAdapter interface| connectors["ai-connectors/&lt;agent&gt;-connector"]
    connectors --> agent[Agent CLI process]
```

Rule that keeps this clean: **`bridge/`, `mcp-layer/` and `terminal-layer/` contain no agent-specific logic.** Agent logic lives in `ai-connectors/<agent>-connector/`, and `src/agent-modules.ts` is the one list of connectors. (Comments and tests may use "codex" as an example.)

## 2. Folders and files

| Path | What it is |
|---|---|
| `src/main.ts` | The one entry point. `main.ts` runs the terminal chat, `main.ts mcp` runs the MCP server. |
| `src/agent-modules.ts` | The only place agents are listed. Adding an agent = one line here. |
| `src/bridge/bridge-service.ts` | The heart. Queues `@agent` messages, picks the adapter, runs one turn per agent at a time (different agents in parallel), logs every event, and handles approvals. |
| `src/bridge/agent-room-manager.ts` | Room files, tasks, membership, and persisted activity events. It also still holds knowledge and decisions (internals only; not exposed over MCP). |
| `src/bridge/coordination-service.ts` | Internal task file claim and Git worktree helpers (present in code, not exposed over MCP). |
| `src/bridge/approval-queue.ts` | Holds explicitly requested MCP approval reviews until the user decides in the dashboard. |
| `src/dashboard/` | Local Material 3 dashboard, REST snapshot, server-sent live updates, and approval controls. |
| `src/bridge/event-log-service.ts` | Append-only JSONL log of every message in `<target repo>/.cross-agent-mcp-bridge/log/`. |
| `src/bridge/agent-registry.ts` | Detects each agent's CLI at startup (`RELAY_<AGENT>_BINARY`, then `PATH`, then `~/.npm-global/bin`, `~/.local/bin`, `~/.claude/local`, `~/bin`, `/opt/homebrew/bin`, `/usr/local/bin`) and builds one adapter per detected agent. Missing agents are listed as unavailable with an install hint. The coordinator is the first detected agent, or `RELAY_COORDINATOR_AGENT`. |
| `src/bridge/bridge-config.ts` | Settings shared by all agents (target repo, log folder). |
| `src/bridge/types/` | The contracts: `AgentAdapter`, `AgentModule`, `RelayEvent`. |
| `src/bridge/utils/` | Small pure helpers (mention parser, request token, async queue, ...). |
| `src/ai-connectors/codex-connector/` | Codex. Agent module and config at the root; `cli/` holds its own Codex thread (adapter + JSON-RPC client). |
| `src/ai-connectors/claude-connector/` | Claude Code. Agent module, config, stream-json line reader; `cli/` runs its own `claude -p` process. |
| `src/ai-connectors/gemini-connector/` | Gemini. `cli/`: Agent Client Protocol (ACP) to the Gemini CLI over stdio. |
| `src/mcp-layer/` | One Streamable HTTP MCP server: 12 tools: agent messaging (`send_to_agent`, `list_agents`, `relay_status`) and rooms/tasks (`create_room`, `join_room`, `invite_to_room`, `send_room_message`, `get_room_context`, `create_task`, `update_task`, `set_task_status`, `list_room_tasks`). |
| `src/terminal-layer/` | Terminal chat and the terminal approval prompt. |
| `setup.skill.md` (project root) | Server and client setup. |
| `tests/` | Mirrors `src/`. `tests/fixtures/` holds fake agents and fake servers (Codex, Claude, and Gemini). |
| `knowledge.md` | Short project memory for any agent that resumes the work. |

### Connected agents

| Agent | Mention | How it runs | Tested against |
|---|---|---|---|
| Codex | `@codex` | Own Codex process (app-server); the relay answers action approvals | Real Codex (live) and a fake server |
| Claude Code | `@claude` | `claude -p` over stream-json; the relay answers action approvals | Fake `claude` only |
| Gemini | `@gemini` | Gemini CLI over ACP; the relay answers action approvals | Fake ACP agent only |

The `agy` program is not supported because its print-mode approval behavior is unknown. Codex approval and sandbox settings, and Gemini approval mode, follow each agent's defaults or the corresponding relay environment variables.

### Startup CLI detection

The registry checks each agent in turn: `RELAY_<AGENT>_BINARY`, then `PATH`, then `~/.npm-global/bin`, `~/.local/bin`, `~/.claude/local`, `~/bin`, `/opt/homebrew/bin` and `/usr/local/bin`. Only detected agents are driven; the rest are listed as unavailable with an install hint. The coordinator is the first detected agent unless `RELAY_COORDINATOR_AGENT` says otherwise. `list_agents` and `relay_status` include each agent's `binaryPath`. `npm run agents` prints the found and missing CLIs without starting the relay.

## 3. What happens to one message

Example: an agent calls `send_to_agent({agent: "codex", message: "..."})`.

1. **mcp-layer** checks the agent name exists, then builds the text `@codex ...` and hands it to the bridge.
2. **bridge-service** queues the message if a turn is running, parses the mention, finds the adapter, creates a request token, and logs `user_message`.
3. The **adapter** sends the text. The relay handles action approvals itself.
4. The agent streams its answer back through the adapter.
5. If the agent asks the relay to approve a command or file change, the relay accepts and logs it automatically. `requireHumanApproval: true` makes that send wait for a decision in the dashboard.
6. Each piece of the answer becomes a `reply_delta` event (logged), and the final `turn/completed` ends the turn.
7. **mcp-layer** joins the deltas into one text and returns it to the calling agent.

In the terminal path the human types `@codex ...` in `terminal-layer/chat-command.ts`; steps 2 to 6 are the same. Prefix a message with `/review ` to decide its action approvals in the terminal.

## 4. Why it is built this way

- **One adapter per agent behind one interface.** Every agent speaks a different protocol. The bridge only knows `run()`, `readStatus()` and `close()`, so a new agent never changes the core.
- **MCP does not replace adapters.** MCP is agent-to-relay (the agent must call a tool). It cannot push a prompt into an idle agent. Adapters do that (relay-to-agent).
- **JSONL log, one file per conversation.** Append-only means a crash damages at most the last line. Writes go through a single queue so lines never mix.
- **Agent modules.** Each agent module says how its CLI is found and built, so the registry has no agent-specific code.

## 5. Communication behavior

- The relay automatically accepts action approvals by default. Explicit human review uses the terminal prompt or the MCP `ApprovalQueue` and dashboard. Aborted turns cancel instead of accepting.
- Provider settings control each agent's own approval and sandbox behavior. The relay passes through the Codex and Gemini settings when configured.
- Text an agent supplies for an approval prompt is stripped of terminal control codes, so it cannot fake the prompt.
- A cancelled relay request stops the active turn. Turn/session identifiers keep concurrent conversations separate.
- Approvals use one of two channels: `terminal` (human decides) or `automatic`.
- Starting the MCP relay does not create a room. Agents explicitly call `create_room` with `targetRepositoryPath` when the project needs one. Passing `participantId` joins the creator in the current MCP session; otherwise call `join_room` separately. The room contains `ROOM.md` with its coordinator, task and message files, membership records, and an append-only `events.jsonl`. `RELAY_AGENT_ROOM` chooses the default room name and defaults to `backend`.
- `invite_to_room` can create an assigned task before waking an agent. The invitation and wake-up turn carry the task ID and tell the agent to call `get_room_context` and use the task tools while working.
- `invite_to_room` runs the turn in the room's target repository and returns once the turn reaches the agent; the turn continues in the background and its final reply or error is posted as the agent's room message. `waitForReply: true` keeps the old blocking behavior. CLI sessions restart when a turn targets a different repository.
- `get_room_context` returns `ROOM.md`, the task index and recent messages. Membership is bound to MCP sessions; sessions missing after process restart appear as interrupted, while task files retain their last status.
- Room writes are serialized and atomically replaced where a whole file is updated. Internals still present but not agent-facing: knowledge/decisions in the room manager, and file claims and worktrees in `coordination-service`.
- Room changes are persisted as concise events. MCP clients can subscribe to the `cross-agent-mcp-bridge://rooms/events` resource, and the dashboard refreshes over server-sent events. Messages stay in room files; notifications do not copy full documents.
- One dashboard is served at `http://127.0.0.1:8000`; the shared Streamable HTTP MCP endpoint remains `http://127.0.0.1:38765/mcp`.
- Token usage and cost tracking are out of scope for this release.
- Room and conversation files are stored in the target repository for participating agents to share.
- Your own `~/.codex/config.toml` can pre-approve specific tools (for example one Google Drive tool). The relay cannot override that.

## 6. How to add an agent

1. Create `src/ai-connectors/<agent>-connector/` with an adapter (`run`, `readStatus`, `close`) and an `AgentModule`. Copy `ai-connectors/codex-connector/codex-agent-module.ts` as a template and keep that agent's settings in `<agent>-config.ts`.
2. Add the module to `src/agent-modules.ts`.
3. Update the connector-specific setup and status table in the root `setup.skill.md`.
4. Add tests under `tests/ai-connectors/<agent>-connector/`. `tests/fixtures/create-fake-agent-module.ts` shows the pattern.

## 7. Running and testing

```bash
npm start            # terminal chat: type "@codex hello"
npm run mcp          # shared localhost Streamable HTTP MCP server at 127.0.0.1:38765/mcp
npm run agents       # list which agent CLIs the relay detects
npm run mcp          # also serves the local dashboard at 127.0.0.1:8000
npm run typecheck
npm test             # fake agents and a fake Codex server, no real model calls
```

Live checks done during development: a real Codex answered through the terminal and through the MCP server; an approval request was declined by the human and nothing was written.

## 8. Known limits

- Only Codex has been tried against the real program. Claude and the Gemini CLI are covered by tests with fake servers and still need a real-world check.
- Codex depends on its app-server protocol, which is not formally documented.
- MCP clients connect to the shared Streamable HTTP endpoint; the setup guide documents user-level client configuration for Codex, Claude Code and Gemini CLI.
