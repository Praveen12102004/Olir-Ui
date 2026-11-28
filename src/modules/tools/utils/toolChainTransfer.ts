/**
 * Ephemeral in-memory handoff holding the latest generated PDF File when chaining
 * outputs directly from one tool's download screen to another without disk/storage writes.
 */
let stagedFiles: File[] = [];
let clearTimer: ReturnType<typeof setTimeout> | null = null;

export function stageFilesForNextTool(files: File[]): void {
  if (clearTimer !== null) {
    clearTimeout(clearTimer);
    clearTimer = null;
  }
  stagedFiles = [...files];
}

export function consumeStagedToolFiles(): File[] {
  if (stagedFiles.length === 0) {
    return [];
  }
  const taken = stagedFiles;
  // Delay clearing briefly so React StrictMode double-mounts still receive the handoff cleanly
  if (clearTimer === null) {
    clearTimer = setTimeout(() => {
      stagedFiles = [];
      clearTimer = null;
    }, 400);
  }
  return taken;
}
