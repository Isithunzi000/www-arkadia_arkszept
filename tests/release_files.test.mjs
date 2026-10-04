// Fala W5-krok 4 (dopelnienie): FILES w make_release_zip.py musi pokrywac
// KAZDY plik wchodzacy w sklad rozszerzenia — inaczej release zipuje
// niepelny katalog (wykryte przy dodaniu arkszept_audio.js: zip by go
// pominql, a manifest wskazuje na caly katalog). Wyjatki: releases/ nie
// zyje w src/; katalogi nie sa plikami.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, "..", "src", "arkadia_arkszept");
const SCRIPT = join(HERE, "..", "scripts", "make_release_zip.py");

test("FILES make_release_zip.py == pliki w src/arkadia_arkszept", () => {
  const scriptSrc = readFileSync(SCRIPT, "utf8");
  const m = scriptSrc.match(/FILES = \[([\s\S]*?)\]/);
  assert.ok(m, "lista FILES w make_release_zip.py");
  const files = new Set([...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]));
  const onDisk = readdirSync(SRC).filter((f) => f !== "releases");
  const missing = onDisk.filter((f) => !files.has(f));
  // THIRD-PARTY-NOTICES.md zyje w korzeniu repo, nie w src/arkadia_arkszept
  const stale = [...files].filter(
    (f) => !onDisk.includes(f) && !existsSync(join(HERE, "..", f)),
  );
  assert.deepEqual(missing, [], "pliki spoza FILES (release by je pominql)");
  assert.deepEqual(stale, [], "FILES wskazuje na nieistniejace pliki");
});
