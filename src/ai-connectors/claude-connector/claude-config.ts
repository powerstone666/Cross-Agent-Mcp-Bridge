// Claude names, CLI arguments and binary discovery.
import { homedir } from "node:os";
import { findExecutable } from "../../bridge/utils/find-executable.js";

export const CLAUDE_AGENT_NAME = "claude";
export const CLAUDE_DISPLAY_NAME = "Claude";
export const CLAUDE_INSTALL_HINT = "Install Claude Code (npm install -g @anthropic-ai/claude-code) or set RELAY_CLAUDE_BINARY.";

export const CLAUDE_CLI_ARGUMENTS = [
  "-p",
  "--input-format",
  "stream-json",
  "--output-format",
  "stream-json",
  "--verbose",
  "--include-partial-messages",
  "--permission-prompt-tool",
  "stdio",
] as const;

// Order: RELAY_CLAUDE_BINARY, then `claude` on PATH or in an install folder.
export function findClaudeBinary({
  environment,
  homeDirectory = homedir(),
  systemDirectories,
}: {
  environment: NodeJS.ProcessEnv;
  homeDirectory?: string;
  systemDirectories?: readonly string[];
}): string | null {
  return environment.RELAY_CLAUDE_BINARY || findExecutable({ name: "claude", pathVariable: environment.PATH, homeDirectory, ...(systemDirectories && { systemDirectories }) });
}
