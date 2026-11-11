import { existsSync, readFileSync } from "node:fs";

export function processMatches(pid, expectedScript) {
  if (!pid || !existsSync(`/proc/${pid}/cmdline`)) return false;
  const command = readFileSync(`/proc/${pid}/cmdline`, "utf8").split("\0");
  return command.some((part) => part === expectedScript);
}

export async function stopOwnedProcess(pid, expectedScript) {
  if (!processMatches(pid, expectedScript)) return false;
  process.kill(pid, "SIGTERM");
  for (let index = 0; index < 50; index += 1) {
    if (!processMatches(pid, expectedScript)) return true;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (processMatches(pid, expectedScript)) {
    process.kill(pid, "SIGKILL");
    return true;
  }
  return false;
}
