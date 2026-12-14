// Finds a program by name on PATH, then in the usual user and system install folders.
// Only reads the disk; never runs anything.
import { accessSync, constants, statSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";

// Folders where global CLI installs usually land but that a service's PATH may lack.
const HOME_FALLBACK_DIRECTORIES = [join(".npm-global", "bin"), join(".local", "bin"), join(".claude", "local"), "bin"];
const SYSTEM_FALLBACK_DIRECTORIES = ["/opt/homebrew/bin", "/usr/local/bin"];

interface FindExecutableInput {
  name: string;
  pathVariable?: string | undefined;
  homeDirectory?: string;
  systemDirectories?: readonly string[];
}

export function findExecutable({
  name,
  pathVariable = "",
  homeDirectory = homedir(),
  systemDirectories = SYSTEM_FALLBACK_DIRECTORIES,
}: FindExecutableInput): string | null {
  const directories = [
    ...pathVariable.split(delimiter).filter(Boolean),
    ...HOME_FALLBACK_DIRECTORIES.map((directory) => join(homeDirectory, directory)),
    ...systemDirectories,
  ];
  for (const directory of directories) {
    const candidatePath = join(directory, name);
    if (isExecutableFile(candidatePath)) return candidatePath;
  }
  return null;
}

function isExecutableFile(path: string): boolean {
  try {
    if (!statSync(path).isFile()) return false;
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}
