// Describes Claude to the relay: its name, CLI detection and adapter factory.
import type { AgentModule } from "../../bridge/types/agent-module.js";
import { ClaudeCliAdapter } from "./cli/claude-cli-adapter.js";
import {
  CLAUDE_AGENT_NAME,
  CLAUDE_CLI_ARGUMENTS,
  CLAUDE_DISPLAY_NAME,
  CLAUDE_INSTALL_HINT,
  findClaudeBinary,
} from "./claude-config.js";

export const claudeAgentModule: AgentModule = {
  agentName: CLAUDE_AGENT_NAME,
  displayName: CLAUDE_DISPLAY_NAME,
  installHint: CLAUDE_INSTALL_HINT,
  detectBinary: (environment) => findClaudeBinary({ environment }),

  createAdapter({ environment, binaryPath }) {
    return new ClaudeCliAdapter({
      command: binaryPath,
      commandArguments: CLAUDE_CLI_ARGUMENTS,
      environment,
    });
  },
};
