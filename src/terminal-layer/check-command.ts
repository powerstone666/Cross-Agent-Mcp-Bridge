// `check`: tells an agent's hook or a script whether files are held by another agent's unfinished task.
//   npm run check -- --agent codex src/a.ts src/b.ts     exit 0 = free, exit 1 = held by someone else
//   npm run check -- --hook --agent claude               reads a Claude Code PreToolUse JSON from stdin,
//                                                         exit 2 (deny, message on stderr) when held
import { isAbsolute, relative, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { AgentRoomManager, type RoomTask } from "../bridge/agent-room-manager.js";
import { loadBridgeConfig } from "../bridge/bridge-config.js";
import { describeConflict, findFileHolder } from "../bridge/file-guard.js";

export interface CheckResult {
  exitCode: 0 | 1 | 2;
  message: string;
}

// Pure core, so tests need no process or stdin. Files outside the repository are never guarded.
export function checkFiles({ files, tasks, repositoryPath, agent, hookMode, now }: {
  files: string[];
  tasks: RoomTask[];
  repositoryPath: string;
  agent?: string | undefined;
  hookMode: boolean;
  now?: number;
}): CheckResult {
  const relativeFiles = files.flatMap((file) => {
    const path = relative(repositoryPath, isAbsolute(file) ? file : resolve(repositoryPath, file)).replaceAll("\\", "/");
    return path === "" || path.startsWith("..") ? [] : [path];
  });
  const holder = findFileHolder(relativeFiles, tasks, { ...(agent ? { agent } : {}), ...(now !== undefined ? { now } : {}) });
  if (!holder) return { exitCode: 0, message: "ok" };
  return { exitCode: hookMode ? 2 : 1, message: describeConflict(holder) };
}

// Claude Code sends {"tool_input":{"file_path":...}}; other tools use "path" or "notebook_path".
export function filesFromHookInput(text: string): string[] {
  try {
    const input = JSON.parse(text) as { tool_input?: Record<string, unknown> };
    return ["file_path", "path", "notebook_path"].flatMap((key) => {
      const value = input.tool_input?.[key];
      return typeof value === "string" ? [value] : [];
    });
  } catch {
    return [];
  }
}

export async function runCheckCommand(): Promise<void> {
  const args = process.argv.slice(3);
  const hookMode = args.includes("--hook");
  const agentIndex = args.indexOf("--agent");
  const agent = (agentIndex >= 0 ? args[agentIndex + 1] : undefined) ?? process.env.RELAY_AGENT_NAME?.trim();
  const positional = args.filter((arg, index) => !arg.startsWith("--") && index !== agentIndex + 1);

  const config = loadBridgeConfig({
    environment: { ...process.env, RELAY_TARGET_REPO: process.env.RELAY_TARGET_REPO ?? process.env.CLAUDE_PROJECT_DIR },
    workingDirectory: process.cwd(),
  });
  const files = hookMode ? filesFromHookInput(await readStdin()) : positional;
  if (files.length === 0) return;

  const manager = new AgentRoomManager({ targetRepositoryPath: config.targetRepositoryPath, sessionId: randomUUID() });
  const rooms = await manager.listRooms(config.targetRepositoryPath);
  const tasks = (await Promise.all(rooms.map((room) => manager.listRoomTasks(room.roomId)))).flat();
  const result = checkFiles({ files, tasks, repositoryPath: config.targetRepositoryPath, agent, hookMode });
  if (result.exitCode === 0) return;
  console.error(result.message);
  process.exitCode = result.exitCode;
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}
