import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const CHECKLIST = "docs/SESJA-PARYTETU-www-1-6-0.md";
const plan = readFileSync(new URL("../docs/PLAN-PARYTETU-www-dargoth-2026-11-08.md", import.meta.url), "utf8");

function linkedChecklist() {
  assert.ok(plan.includes(CHECKLIST), "sekcja 10 nie wskazuje checklisty realnego klienta");
  return readFileSync(new URL(`../${CHECKLIST}`, import.meta.url), "utf8");
}

test("checklista realnego klienta obejmuje wszystkie wymagane scenariusze", () => {
  const doc = linkedChecklist();
  const required = [
    "P01", "P02", "P03", "P04", "T01", "T02", "T03", "T04",
    "H01", "H02", "H03", "U01", "U02", "V01", "V02", "V03",
    "I01", "I02", "I03", "R01", "R02", "R03", "R04", "R05",
    "K01", "K02", "L01", "L02",
  ];
  assert.deepEqual(required.filter((id) => !doc.includes(`### ${id}`)), []);
  assert.match(doc, /timed text/i);
  assert.match(doc, /multipart/i);
  assert.match(doc, /multicast/i);
  assert.match(doc, /IME/);
  assert.match(doc, /zero komend zwrotnych/i);
});

test("checklista ma zasady dowodow i blokuje wydanie przed wynikiem", () => {
  const doc = linkedChecklist();
  assert.match(doc, /Status: OCZEKUJE|Status: ZALICZONA/);
  assert.match(doc, /commit `fcdecb83509a3d1d1d44379ea36dc5c0e91400b7`/);
  assert.match(doc, /145cb56b521591cbca9a5969ced9d91fc31696c85ace9187dbf93517f3942f2f/);
  assert.match(doc, /Nie wpisuj prawdziwych imion postaci/);
  assert.match(doc, /nie wolno wyda[ćc] wersji 1\.6\.0/i);
  assert.match(doc, /Nie zast[ęe]puj nieudanego scenariusza wynikiem testu Node/i);
});
