// Describes Gemini to the relay: its name, CLI detection and adapter factory (Gemini CLI over ACP).
import type { AgentModule } from "../../bridge/types/agent-module.js";
import { pickEnvironment } from "../../bridge/utils/pick-environment.js";
import { GeminiCliAdapter } from "./cli/gemini-cli-adapter.js";
import {
  findGeminiBinary,
  GEMINI_AGENT_NAME,
  GEMINI_CHILD_ENVIRONMENT_ALLOWLIST,
  GEMINI_DISPLAY_NAME,
  GEMINI_INSTALL_HINT,
  loadGeminiConfig,
} from "./gemini-config.js";

export const geminiAgentModule: AgentModule = {
  agentName: GEMINI_AGENT_NAME,
  displayName: GEMINI_DISPLAY_NAME,
  installHint: GEMINI_INSTALL_HINT,
  detectBinary: (environment) => findGeminiBinary({ environment }),

  createAdapter({ environment, binaryPath }) {
    const config = loadGeminiConfig({ environment });
    return new GeminiCliAdapter({
      command: binaryPath,
      commandArguments: [config.acpFlag, ...(config.approvalMode ? ["--approval-mode", config.approvalMode] : [])],
      // Keep only variables Gemini needs, such as PATH and its configured binary.
      environment: pickEnvironment({ environment, allowedNames: GEMINI_CHILD_ENVIRONMENT_ALLOWLIST }),
    });
  },
};
