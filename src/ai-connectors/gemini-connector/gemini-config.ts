// Gemini names, child environment allowlist, and Gemini CLI finder.
import { homedir } from "node:os";
import { findExecutable } from "../../bridge/utils/find-executable.js";

export const GEMINI_AGENT_NAME = "gemini";
export const GEMINI_DISPLAY_NAME = "Gemini";
export const GEMINI_INSTALL_HINT = "Install it (npm install -g @google/gemini-cli) or set RELAY_GEMINI_BINARY.";

// Older releases use `--experimental-acp`, newer ones `--acp`.
const DEFAULT_ACP_FLAG = "--experimental-acp";

export const GEMINI_CHILD_ENVIRONMENT_ALLOWLIST = [
  "PATH",
  "HOME",
  "USER",
  "SHELL",
  "LANG",
  "LC_ALL",
  "TMPDIR",
  "TERM",
] as const;

export interface GeminiConfig {
  acpFlag: string;
  approvalMode: string | null;
}

export function loadGeminiConfig({
  environment,
}: {
  environment: NodeJS.ProcessEnv;
}): GeminiConfig {
  return {
    acpFlag: readAcpFlag(environment.RELAY_GEMINI_ACP_FLAG),
    approvalMode: environment.RELAY_GEMINI_APPROVAL_MODE || null,
  };
}

// Only the two real ACP flags are allowed, so this variable cannot smuggle in another option.
const ALLOWED_ACP_FLAGS = ["--experimental-acp", "--acp"] as const;

function readAcpFlag(value: string | undefined): string {
  if (value === undefined || value === "") return DEFAULT_ACP_FLAG;
  const match = ALLOWED_ACP_FLAGS.find((flag) => flag === value);
  if (match === undefined) {
    throw new Error(`RELAY_GEMINI_ACP_FLAG must be one of: ${ALLOWED_ACP_FLAGS.join(", ")}`);
  }
  return match;
}

// RELAY_GEMINI_BINARY wins, so users can pin a Gemini version. Then `gemini` on PATH or an install folder.
export function findGeminiBinary({
  environment,
  homeDirectory = environment.HOME ?? homedir(),
}: {
  environment: NodeJS.ProcessEnv;
  homeDirectory?: string;
}): string | null {
  return environment.RELAY_GEMINI_BINARY || findExecutable({ name: "gemini", pathVariable: environment.PATH, homeDirectory });
}
