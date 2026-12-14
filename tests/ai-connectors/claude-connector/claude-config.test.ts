// Proves Claude CLI discovery order and adapter creation.
import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { claudeAgentModule } from "../../../src/ai-connectors/claude-connector/claude-agent-module.js";
import { findClaudeBinary } from "../../../src/ai-connectors/claude-connector/claude-config.js";
import { ClaudeCliAdapter } from "../../../src/ai-connectors/claude-connector/cli/claude-cli-adapter.js";

async function withTempDirectory(run: (directory: string) => Promise<void>) {
  const directory = await mkdtemp(join(tmpdir(), "cross-agent-mcp-bridge-claude-"));
  try {
    await run(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function createExecutable(path: string) {
  await mkdir(join(path, ".."), { recursive: true });
  await writeFile(path, "");
  await chmod(path, 0o755);
  return path;
}

test("RELAY_CLAUDE_BINARY wins over PATH", async () => {
  await withTempDirectory(async (home) => {
    await createExecutable(join(home, "bin", "claude"));
    assert.equal(findClaudeBinary({ environment: { RELAY_CLAUDE_BINARY: "/pinned/claude", PATH: join(home, "bin") }, homeDirectory: home }), "/pinned/claude");
  });
});

test("finds claude on PATH, then in ~/.local/bin, then null", async () => {
  await withTempDirectory(async (home) => {
    const environment = { PATH: join(home, "bin") };
    assert.equal(findClaudeBinary({ environment, homeDirectory: home, systemDirectories: [] }), null);
    const local = await createExecutable(join(home, ".local", "bin", "claude"));
    assert.equal(findClaudeBinary({ environment, homeDirectory: home, systemDirectories: [] }), local);
    const onPath = await createExecutable(join(home, "bin", "claude"));
    assert.equal(findClaudeBinary({ environment, homeDirectory: home, systemDirectories: [] }), onPath);
  });
});

test("creates the CLI adapter for the detected binary", () => {
  const adapter = claudeAgentModule.createAdapter({ targetRepositoryPath: "/tmp", environment: {}, humanApprovalChannel: "terminal", binaryPath: "/fake/claude" });
  assert.ok(adapter instanceof ClaudeCliAdapter);
  assert.equal(claudeAgentModule.agentName, "claude");
});
