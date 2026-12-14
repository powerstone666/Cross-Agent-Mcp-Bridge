// Rules that keep two agents off the same file. A task holds its files until it is done.
// Pure functions only: the room manager and the `check` command both use them.
import type { RoomTask } from "./agent-room-manager.js";

// A task with no update for this long is flagged as stale (its agent may have crashed).
export const DEFAULT_STALE_MINUTES = 30;

// Same file, or one path is a folder that contains the other ("src/auth" covers "src/auth/login.ts").
export function filesOverlap(first: string, second: string): boolean {
  const a = first.replace(/\/+$/, "");
  const b = second.replace(/\/+$/, "");
  return a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
}

export function minutesSinceUpdate(task: RoomTask, now: number): number | null {
  const updated = task.updatedAt ? Date.parse(task.updatedAt) : Number.NaN;
  return Number.isNaN(updated) ? null : Math.max(0, Math.round((now - updated) / 60_000));
}

// Only an in-progress task can be stale: an open or review task is not expected to keep updating.
export function isStale(task: RoomTask, now: number, staleMinutes = DEFAULT_STALE_MINUTES): boolean {
  const idle = minutesSinceUpdate(task, now);
  return task.status === "in_progress" && idle !== null && idle >= staleMinutes;
}

export interface FileHolder {
  file: string;
  task: RoomTask;
  stale: boolean;
  idleMinutes: number | null;
}

// Returns the first unfinished task, other than `ownTaskId` or one assigned to `agent`, that holds any of `files`.
export function findFileHolder(files: string[], tasks: RoomTask[], options: { ownTaskId?: string; agent?: string; now?: number; staleMinutes?: number } = {}): FileHolder | null {
  const now = options.now ?? Date.now();
  for (const task of tasks) {
    if (task.status === "done" || task.taskId === options.ownTaskId) continue;
    if (options.agent && task.assignedTo === options.agent) continue;
    const file = files.find((candidate) => task.files.some((held) => filesOverlap(candidate, held)));
    if (file) return { file, task, stale: isStale(task, now, options.staleMinutes), idleMinutes: minutesSinceUpdate(task, now) };
  }
  return null;
}

export function describeConflict({ file, task, stale, idleMinutes }: FileHolder): string {
  const who = `${task.taskId} (${task.assignedTo ?? "unassigned"}, ${task.status.replace("_", " ")})`;
  const hint = stale
    ? ` It has had no update for ${idleMinutes} min and looks stale: ask that agent for an update, or set the task to done if it is abandoned.`
    : " Wait until that task is done, or pick other files.";
  return `File conflict: "${file}" is already held by ${who}.${hint}`;
}
