import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const planPath = new URL("../docs/PLAN-PARYTETU-www-dargoth-2026-11-08.md", import.meta.url);
const plan = readFileSync(planPath, "utf8");
const expectedIds = [
  ...Array.from({ length: 13 }, (_, index) => `3.${index + 1}`),
  ...Array.from({ length: 10 }, (_, index) => `4.${index + 1}`),
  ...Array.from({ length: 18 }, (_, index) => `5.${index + 1}`),
  ...Array.from({ length: 8 }, (_, index) => `6.${index + 1}`),
  ...Array.from({ length: 4 }, (_, index) => `7.${index + 1}`),
];
const rows = new Map();
for (const line of plan.split("\n")) {
  const match = line.match(/^\| ([3-7]\.\d+) \|.*\| (\[.\].*) \|$/);
  if (match) rows.set(match[1], { line, evidence: match[2] });
}

test("macierz zawiera dokladnie 53 unikalne, odhaczone pozycje", () => {
  assert.equal(rows.size, 53);
  assert.deepEqual([...rows.keys()].sort((a, b) => expectedIds.indexOf(a) - expectedIds.indexOf(b)), expectedIds);
  for (const id of expectedIds) {
    assert.match(rows.get(id).evidence, /^\[x\]/, `${id}: pozycja nie jest odhaczona`);
  }
});

test("kazda pozycja ma zapis RED, GREEN i build", () => {
  const missing = [];
  for (const id of expectedIds) {
    const evidence = rows.get(id)?.evidence ?? "";
    const absent = ["RED:", "GREEN:", "build OK"].filter((marker) => !evidence.includes(marker));
    if (absent.length) missing.push(`${id}: ${absent.join(", ")}`);
  }
  assert.deepEqual(missing, []);
});

test("adnotacja koncowa rozroznia 51 wykonan Dargoth i dwie pozycje dokumentacyjne", () => {
  assert.match(plan, /51 pozycj[^\n]*Wykonano/);
  assert.match(plan, /7\.3 i 7\.4[^\n]*bez adnotacji Wykonano/);
  assert.match(plan, /53\/53[^\n]*WWW/);
});
