// Describes Codex to the relay: its name, CLI detection and adapter factory.
import type { AgentModule } from "../../bridge/types/agent-module.js";
import { pickEnvironment } from "../../bridge/utils/pick-environment.js";
import { CodexCliAdapter } from "./cli/codex-cli-adapter.js";
import {
  CODEX_AGENT_NAME,
  CODEX_CHILD_ENVIRONMENT_ALLOWLIST,
  CODEX_DISPLAY_NAME,
  CODEX_INSTALL_HINT,
  findCodexBinary,
  loadCodexConfig,
} from "./codex-config.js";

export const codexAgentModule: AgentModule = {
  agentName: CODEX_AGENT_NAME,
  displayName: CODEX_DISPLAY_NAME,
  installHint: CODEX_INSTALL_HINT,
  detectBinary: (environment) => findCodexBinary({ environment }),

  createAdapter({ environment, humanApprovalChannel, binaryPath }) {
    const config = loadCodexConfig({ environment });
    // In automatic mode, default to workspace-write so Codex can edit the target repo instead of hitting a read-only sandbox.
    const sandboxMode = config.sandboxMode ?? (humanApprovalChannel === "automatic" ? "workspace-write" : null);
    return new CodexCliAdapter({
      command: binaryPath,
      commandArguments: ["app-server"],
      // Keep only variables Codex needs, such as PATH and its configured binary.
      environment: pickEnvironment({ environment, allowedNames: CODEX_CHILD_ENVIRONMENT_ALLOWLIST }),
      approvalPolicy: config.approvalPolicy,
      sandboxMode,
    });
  },
};
