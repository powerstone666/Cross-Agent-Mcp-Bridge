// Codex names, settings, the environment reader, and the Codex CLI finder.
import { homedir } from "node:os";
import { findExecutable } from "../../bridge/utils/find-executable.js";

// The name people type after "@".
export const CODEX_AGENT_NAME = "codex";
export const CODEX_DISPLAY_NAME = "Codex";
export const CODEX_INSTALL_HINT = "Install it (npm install -g @openai/codex) or set RELAY_CODEX_BINARY.";

// Variables the Codex child process may receive.
export const CODEX_CHILD_ENVIRONMENT_ALLOWLIST = [
  "PATH",
  "HOME",
  "USER",
  "SHELL",
  "LANG",
  "LC_ALL",
  "TMPDIR",
  "TERM",
  "CODEX_HOME",
] as const;

export interface CodexConfig {
  // null means "use the Codex default", which comes from the user's own Codex settings.
  approvalPolicy: string | null;
  sandboxMode: string | null;
}

export function loadCodexConfig({
  environment,
}: {
  environment: NodeJS.ProcessEnv;
}): CodexConfig {
  return {
    approvalPolicy: environment.RELAY_CODEX_APPROVAL_POLICY || null,
    sandboxMode: environment.RELAY_CODEX_SANDBOX || null,
  };
}

// RELAY_CODEX_BINARY wins, so users can pin a Codex version. Then `codex` on PATH or an install folder.
export function findCodexBinary({
  environment,
  homeDirectory = homedir(),
}: {
  environment: NodeJS.ProcessEnv;
  homeDirectory?: string;
}): string | null {
  return environment.RELAY_CODEX_BINARY || findExecutable({ name: "codex", pathVariable: environment.PATH, homeDirectory });
}
