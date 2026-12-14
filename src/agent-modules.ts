// The list of agents the relay can drive. The only generic file that may import an agent module.
// Never put agent logic here. This file only lists modules.
// At startup the registry detects which of these CLIs are installed and drives only those.

import type { AgentModule } from "./bridge/types/agent-module.js";
import { claudeAgentModule } from "./ai-connectors/claude-connector/claude-agent-module.js";
import { codexAgentModule } from "./ai-connectors/codex-connector/codex-agent-module.js";
import { geminiAgentModule } from "./ai-connectors/gemini-connector/gemini-agent-module.js";

// To add an agent, create its <agent>-connector/ folder and add its module here.
export const AGENT_MODULES: readonly AgentModule[] = [
  codexAgentModule,
  claudeAgentModule,
  geminiAgentModule,
];
