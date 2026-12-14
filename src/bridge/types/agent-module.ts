// The plug-in description of one agent: its name, how to find its CLI, how to build its adapter.
// Never implement an AgentModule in generic code. Only an agent's own folder does that.

import type { AgentAdapter } from "./agent-adapter.js";

// Approval route: a terminal prompt, or relay-handled automatic decisions.
export type HumanApprovalChannel = "terminal" | "automatic";

export interface CreateAgentAdapterInput {
  environment: NodeJS.ProcessEnv;
  targetRepositoryPath: string;
  humanApprovalChannel: HumanApprovalChannel;
  // The CLI program found by `detectBinary`.
  binaryPath: string;
}

// `detectBinary` only reads the disk and returns null when the CLI is not installed. The registry
// calls it at startup, so only installed agents get an adapter. `createAdapter` may still throw.
export interface AgentModule {
  // The name users type after "@", lowercase.
  agentName: string;
  displayName: string;
  // Shown when the CLI is not found, for example "npm install -g @google/gemini-cli".
  installHint: string;
  detectBinary(environment: NodeJS.ProcessEnv): string | null;
  createAdapter(input: CreateAgentAdapterInput): AgentAdapter;
}
