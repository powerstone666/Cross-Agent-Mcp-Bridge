// MCP tools for the light shared room: create, join, tasks and messages.
import { type CallToolResult, type McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { isStale } from "../../bridge/file-guard.js";
import type { AgentRoomManager } from "../../bridge/agent-room-manager.js";

export function registerRoomTools(server: McpServer, roomManager: AgentRoomManager, onParticipantJoin?: (input: { roomId: string; participantId: string; sessionId?: string }) => void, onParticipantLeave?: (input: { roomId: string; participantId: string; sessionId?: string }) => void): void {
  server.registerTool("create_room", { title: "Create agent room", description: "Create a shared room inside the repository path supplied by the agent. Pass participantId to join the creator in this MCP session and record them as coordinator.", inputSchema: z.object({ name: z.string().min(1), targetRepositoryPath: z.string().min(1), participantId: z.string().min(1).optional() }) }, async ({ name, targetRepositoryPath, participantId }, context) => roomResult(async () => {
    const summary = await roomManager.createRoom(name, targetRepositoryPath, participantId);
    if (!participantId) return { ...summary, joined: false };
    await roomManager.joinRoom(summary.roomId, participantId, context.sessionId);
    onParticipantJoin?.({ roomId: summary.roomId, participantId, ...(context.sessionId ? { sessionId: context.sessionId } : {}) });
    return { ...summary, joined: true };
  }));
  server.registerTool("join_room", { title: "Join agent room", description: "Join an existing shared room and bind this participant to the current MCP session.", inputSchema: z.object({ roomId: z.string().min(1), participantId: z.string().min(1).optional() }) }, async ({ roomId, participantId }, context) => roomResult(async () => {
    const memberId = participantId ?? roomManager.defaultParticipantId;
    const summary = await roomManager.joinRoom(roomId, memberId, context.sessionId);
    onParticipantJoin?.({ roomId, participantId: memberId, ...(context.sessionId ? { sessionId: context.sessionId } : {}) });
    return summary;
  }));
  server.registerTool("get_room_context", { title: "Get room context", description: "Read room metadata, task index, and recent messages.", inputSchema: z.object({ roomId: z.string().min(1) }) }, async ({ roomId }) => roomResult(() => roomManager.getRoomContext(roomId)));
  server.registerTool("list_room_tasks", { title: "List room tasks", description: "List task files in a shared room. `stale: true` marks an in-progress task with no update for 30+ minutes.", inputSchema: z.object({ roomId: z.string().min(1) }) }, async ({ roomId }) => roomResult(async () => (await roomManager.listRoomTasks(roomId)).map((task) => ({ ...task, stale: isStale(task, Date.now()) }))));
  server.registerTool("create_task", { title: "Create room task", description: "Create a task with optional agent assignment and the repository-relative files it will edit. Fails if an unfinished task already holds any of those files (or a folder containing them), so list every file you will touch; a task releases its files when set to done.", inputSchema: z.object({ roomId: z.string().min(1), task: z.string().min(1), assignedTo: z.string().min(1).optional(), files: z.array(z.string().min(1)).optional() }) }, async ({ roomId, task, assignedTo, files }) => roomResult(() => roomManager.createTask(roomId, task, { ...(assignedTo ? { assignedTo } : {}), ...(files ? { files } : {}) })));
  server.registerTool("update_task", { title: "Update room task", description: "Append an update to a room task.", inputSchema: z.object({ roomId: z.string().min(1), taskId: z.string().min(1), update: z.string().min(1) }) }, async ({ roomId, taskId, update }) => roomResult(() => roomManager.updateTask(roomId, taskId, update)));
  server.registerTool("set_task_status", { title: "Set task status", description: "Move a room task through open, in progress, review, and done.", inputSchema: z.object({ roomId: z.string().min(1), taskId: z.string().min(1), status: z.enum(["open", "in_progress", "review", "done"]) }) }, async ({ roomId, taskId, status }) => roomResult(() => roomManager.setTaskStatus(roomId, taskId, status)));
  server.registerTool("send_room_message", { title: "Send room message", description: "Append a Slack-like message to a shared room.", inputSchema: z.object({ roomId: z.string().min(1), message: z.string().min(1) }) }, async ({ roomId, message }) => roomResult(async () => {
    await roomManager.sendRoomMessage(roomId, message);
    return { roomId, sent: true };
  }));
}

// Return room manager errors as MCP tool errors so callers can report them.
async function roomResult(operation: () => Promise<unknown>): Promise<CallToolResult> {
  try {
    const value = await operation();
    return { content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }] };
  } catch (error) {
    return { content: [{ type: "text", text: error instanceof Error ? error.message : String(error) }], isError: true };
  }
}
