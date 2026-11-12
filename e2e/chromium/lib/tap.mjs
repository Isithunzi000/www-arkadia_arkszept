import { appendFileSync, existsSync, readFileSync } from "node:fs";

export function appendCommand(tapPath, who, command) {
  const entry = { seq: nextSequence(tapPath), who, command };
  appendFileSync(tapPath, JSON.stringify(entry) + "\n", { encoding: "utf8", mode: 0o600 });
  return entry.seq;
}

function entries(tapPath) {
  if (!existsSync(tapPath)) return [];
  const raw = readFileSync(tapPath, "utf8");
  const lastNewline = raw.lastIndexOf("\n");
  if (lastNewline === -1) return [];
  // Koncowy fragment bez nowej linii moze byc jeszcze zapisywany.
  return raw.slice(0, lastNewline).split("\n").filter(Boolean).map((line) => JSON.parse(line));
}

function nextSequence(tapPath) {
  const all = entries(tapPath);
  return all.length ? all[all.length - 1].seq + 1 : 1;
}

export function commands(tapPath, { who, after = 0, pluginOnly = true } = {}) {
  return entries(tapPath).filter((entry) =>
    entry.seq > after && (!who || entry.who === who) &&
    (!pluginOnly || /^(?:szepnij|szept|pomysl)\s/i.test(entry.command)));
}

export function commandMarker(tapPath) {
  const all = entries(tapPath);
  return all.length ? all[all.length - 1].seq : 0;
}
