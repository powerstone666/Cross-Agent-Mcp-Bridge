// Proves Codex CLI discovery and that policy and sandbox stay unset unless the user sets them.
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { findCodexBinary, loadCodexConfig } from "../../../src/ai-connectors/codex-connector/codex-config.js";

test("finds codex on PATH, and RELAY_CODEX_BINARY wins", () => {
  const home = mkdtempSync(join(tmpdir(), "cross-agent-mcp-bridge-home-"));
  const bin = join(home, "bin");
  mkdirSync(bin);
  writeFileSync(join(bin, "codex"), "");
  chmodSync(join(bin, "codex"), 0o755);
  assert.equal(findCodexBinary({ environment: { PATH: bin }, homeDirectory: home }), join(bin, "codex"));
  assert.equal(findCodexBinary({ environment: { PATH: bin, RELAY_CODEX_BINARY: "/pinned/codex" }, homeDirectory: home }), "/pinned/codex");
});

test("leaves policy and sandbox unset unless the user sets them", () => {
  const config = loadCodexConfig({ environment: {} });
  assert.equal(config.approvalPolicy, null);
  assert.equal(config.sandboxMode, null);
  assert.equal(loadCodexConfig({ environment: { RELAY_CODEX_APPROVAL_POLICY: "untrusted" } }).approvalPolicy, "untrusted");
  assert.equal(loadCodexConfig({ environment: { RELAY_CODEX_SANDBOX: "danger-full-access" } }).sandboxMode, "danger-full-access");
});
