// Proves the module builds the CLI adapter for the detected binary.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CodexCliAdapter } from "../../../src/ai-connectors/codex-connector/cli/codex-cli-adapter.js";
import { codexAgentModule } from "../../../src/ai-connectors/codex-connector/codex-agent-module.js";

const baseInput = { targetRepositoryPath: "/tmp", binaryPath: "/fake/codex" } as const;

test("creates the CLI adapter in terminal and automatic mode", () => {
  for (const humanApprovalChannel of ["terminal", "automatic"] as const) {
    assert.ok(codexAgentModule.createAdapter({ ...baseInput, environment: {}, humanApprovalChannel }) instanceof CodexCliAdapter);
  }
});

test("accepts Codex approval and sandbox settings", () => {
  const adapter = codexAgentModule.createAdapter({ ...baseInput, environment: { RELAY_CODEX_APPROVAL_POLICY: "never", RELAY_CODEX_SANDBOX: "danger-full-access" }, humanApprovalChannel: "terminal" });
  assert.ok(adapter instanceof CodexCliAdapter);
});

test("detects the binary pinned by RELAY_CODEX_BINARY", () => {
  assert.equal(codexAgentModule.detectBinary({ RELAY_CODEX_BINARY: "/pinned/codex" }), "/pinned/codex");
});
