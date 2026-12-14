// Proves binary discovery, approval mode pass-through, and adapter creation.
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { GeminiCliAdapter } from "../../../src/ai-connectors/gemini-connector/cli/gemini-cli-adapter.js";
import { geminiAgentModule } from "../../../src/ai-connectors/gemini-connector/gemini-agent-module.js";
import {
  findGeminiBinary,
  loadGeminiConfig,
} from "../../../src/ai-connectors/gemini-connector/gemini-config.js";

const baseInput = { targetRepositoryPath: "/tmp", humanApprovalChannel: "terminal", binaryPath: "/fake/gemini" } as const;

function makeTempDirectory() {
  return mkdtempSync(join(tmpdir(), "gemini-test-"));
}

function writeExecutable(directory: string) {
  mkdirSync(directory, { recursive: true });
  const path = join(directory, "gemini");
  writeFileSync(path, "#!/bin/sh\n");
  chmodSync(path, 0o755);
  return path;
}

test("RELAY_GEMINI_BINARY wins over PATH", () => {
  const onPath = makeTempDirectory();
  writeExecutable(onPath);
  assert.equal(findGeminiBinary({ environment: { RELAY_GEMINI_BINARY: "/pinned/gemini", PATH: onPath } }), "/pinned/gemini");
});

test("finds gemini on PATH before the install folders", () => {
  const pathDirectory = makeTempDirectory();
  const homeDirectory = makeTempDirectory();
  const expected = writeExecutable(pathDirectory);
  writeExecutable(join(homeDirectory, ".npm-global", "bin"));
  assert.equal(findGeminiBinary({ environment: { PATH: pathDirectory }, homeDirectory }), expected);
});

test("falls back to ~/.npm-global/bin", () => {
  const homeDirectory = makeTempDirectory();
  const homeBinary = writeExecutable(join(homeDirectory, ".npm-global", "bin"));
  assert.equal(findGeminiBinary({ environment: { PATH: "" }, homeDirectory }), homeBinary);
});

test("returns null when no Gemini CLI exists", () => {
  // Skip when the machine really has Gemini in a system folder.
  if (findGeminiBinary({ environment: { PATH: "" }, homeDirectory: makeTempDirectory() })) return;
  assert.equal(findGeminiBinary({ environment: { PATH: makeTempDirectory() }, homeDirectory: makeTempDirectory() }), null);
});

test("creates the CLI adapter when a binary is configured", () => {
  const adapter = geminiAgentModule.createAdapter({ ...baseInput, environment: {} });
  assert.ok(adapter instanceof GeminiCliAdapter);
});

test("uses the Gemini CLI in the terminal by default", () => {
  const adapter = geminiAgentModule.createAdapter({ ...baseInput, environment: {} });
  assert.ok(adapter instanceof GeminiCliAdapter);
});

test("uses Gemini's approval default unless a mode is chosen", () => {
  assert.equal(loadGeminiConfig({ environment: {} }).approvalMode, null);
  assert.equal(loadGeminiConfig({ environment: { RELAY_GEMINI_APPROVAL_MODE: "yolo" } }).approvalMode, "yolo");
});

test("rejects an ACP flag that could carry a bypass option", () => {
  assert.throws(() => loadGeminiConfig({ environment: { RELAY_GEMINI_ACP_FLAG: "--yolo" } }), /RELAY_GEMINI_ACP_FLAG/);
  assert.equal(loadGeminiConfig({ environment: { RELAY_GEMINI_ACP_FLAG: "--acp" } }).acpFlag, "--acp");
});

test("allows only the two real ACP flags", () => {
  for (const flag of ["--approval-mode", "--sandbox", "--yolo", "-y"]) {
    assert.throws(() => loadGeminiConfig({ environment: { RELAY_GEMINI_ACP_FLAG: flag } }), /RELAY_GEMINI_ACP_FLAG must be one of/);
  }
  assert.equal(loadGeminiConfig({ environment: { RELAY_GEMINI_ACP_FLAG: "--experimental-acp" } }).acpFlag, "--experimental-acp");
});

