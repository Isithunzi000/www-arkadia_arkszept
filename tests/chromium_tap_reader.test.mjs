import test from "node:test";
import assert from "node:assert/strict";
import {
  appendFileSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  appendCommand,
  commandMarker,
  commands,
} from "../e2e/chromium/lib/tap.mjs";

function tapFixture(t) {
  const root = mkdtempSync(path.join(tmpdir(), "arkszept-tap-reader-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return path.join(root, "commands.jsonl");
}

test("odczyt TAP pomija wylacznie niezakonczony ostatni rekord", (t) => {
  const tap = tapFixture(t);
  appendCommand(tap, "A", "szepnij b test-1");
  const pending = JSON.stringify({ seq: 2, who: "A", command: "szepnij b test-2" });
  const splitAt = Math.floor(pending.length / 2);
  appendFileSync(tap, pending.slice(0, splitAt), "utf8");

  assert.deepEqual(commands(tap).map((entry) => entry.seq), [1]);
  assert.equal(commandMarker(tap), 1);

  appendFileSync(tap, pending.slice(splitAt) + "\n", "utf8");
  assert.deepEqual(commands(tap).map((entry) => entry.seq), [1, 2]);
  assert.equal(commandMarker(tap), 2);
});

test("odczyt TAP odrzuca uszkodzony rekord zakonczony nowa linia", (t) => {
  const tap = tapFixture(t);
  writeFileSync(tap, `${JSON.stringify({ seq: 1, who: "A", command: "szepnij b test-1" })}\n{"seq":2,\n`, "utf8");

  assert.throws(() => commands(tap), SyntaxError);
  assert.throws(() => commandMarker(tap), SyntaxError);
});
