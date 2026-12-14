// Proves the file guard: overlap rules, own-agent exemption, stale flag, and the `check` core.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { RoomTask } from "../../src/bridge/agent-room-manager.js";
import { filesOverlap, findFileHolder, isStale } from "../../src/bridge/file-guard.js";
import { checkFiles, filesFromHookInput } from "../../src/terminal-layer/check-command.js";

const NOW = Date.parse("2026-12-14T12:00:00Z");
const minutesAgo = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

function task(overrides: Partial<RoomTask>): RoomTask {
  return { taskId: "task-1", path: "/x", content: "", status: "in_progress", assignedTo: "codex", files: ["src/auth"], workingSessionId: null, updatedAt: minutesAgo(1), ...overrides };
}

test("a folder overlaps the files inside it, siblings do not", () => {
  assert.ok(filesOverlap("src/auth", "src/auth/login.ts"));
  assert.ok(filesOverlap("src/auth/login.ts", "src/auth/"));
  assert.ok(!filesOverlap("src/auth", "src/authz/x.ts"));
});

test("done tasks and the agent's own tasks never block", () => {
  assert.equal(findFileHolder(["src/auth/a.ts"], [task({ status: "done" })], { now: NOW }), null);
  assert.equal(findFileHolder(["src/auth/a.ts"], [task({})], { agent: "codex", now: NOW }), null);
  assert.equal(findFileHolder(["src/auth/a.ts"], [task({})], { agent: "claude", now: NOW })?.task.taskId, "task-1");
});

test("only an in-progress task with no update for 30 minutes is stale", () => {
  assert.equal(isStale(task({ updatedAt: minutesAgo(31) }), NOW), true);
  assert.equal(isStale(task({ updatedAt: minutesAgo(5) }), NOW), false);
  assert.equal(isStale(task({ status: "open", updatedAt: minutesAgo(99) }), NOW), false);
});

test("check exits 1 for a held file, 2 in hook mode, and 0 for free or outside files", () => {
  const tasks = [task({ updatedAt: minutesAgo(45) })];
  const input = { tasks, repositoryPath: "/repo", agent: "claude", now: NOW };
  const cli = checkFiles({ ...input, files: ["src/auth/login.ts"], hookMode: false });
  assert.equal(cli.exitCode, 1);
  assert.match(cli.message, /held by task-1 \(codex, in progress\).*looks stale/);
  assert.equal(checkFiles({ ...input, files: ["/repo/src/auth/login.ts"], hookMode: true }).exitCode, 2);
  assert.equal(checkFiles({ ...input, files: ["src/billing/pay.ts"], hookMode: true }).exitCode, 0);
  assert.equal(checkFiles({ ...input, files: ["/elsewhere/src/auth/x.ts"], hookMode: true }).exitCode, 0);
  assert.equal(checkFiles({ ...input, agent: "codex", files: ["src/auth/login.ts"], hookMode: true }).exitCode, 0);
});

test("reads the file path from a Claude Code hook payload", () => {
  assert.deepEqual(filesFromHookInput(JSON.stringify({ tool_name: "Edit", tool_input: { file_path: "/repo/a.ts", old_string: "x" } })), ["/repo/a.ts"]);
  assert.deepEqual(filesFromHookInput("not json"), []);
});
