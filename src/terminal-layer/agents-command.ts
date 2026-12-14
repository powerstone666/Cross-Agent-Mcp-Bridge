// Prints which agent CLIs the relay detects on this machine, without starting any of them.
import { AGENT_MODULES } from "../agent-modules.js";

export async function runAgentsCommand(): Promise<void> {
  for (const module of AGENT_MODULES) {
    const binaryPath = module.detectBinary(process.env);
    console.log(binaryPath
      ? `@${module.agentName}  found  ${binaryPath}`
      : `@${module.agentName}  missing  ${module.installHint}`);
  }
}
