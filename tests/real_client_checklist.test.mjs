import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const PLAN = "docs/PLAN-PARYTETU-www-dargoth-2026-11-08.md";
const AUTOMATION = "docs/PLAN-CHROMIUM-www-1-6-0.md";
const CHECKLIST = "docs/SESJA-PARYTETU-www-1-6-0.md";
const LIVE = "docs/SESJA-LIVE-www-1-6-0.md";
const plan = readFileSync(new URL(`../${PLAN}`, import.meta.url), "utf8");

function linkedDocument(path) {
  assert.ok(plan.includes(path), `plan nie wskazuje dokumentu ${path}`);
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

const required = [
  "P01", "P02", "P03", "P04", "T01", "T02", "T03", "T04",
  "H01", "H02", "H03", "U01", "U02", "V01", "V02", "V03",
  "I01", "I02", "I03", "R01", "R02", "R03", "R04", "R05",
  "K01", "K02", "L01", "L02",
];

test("syntetyczna checklista obejmuje wszystkie 28 scenariuszy", () => {
  const doc = linkedDocument(CHECKLIST);
  assert.deepEqual(required.filter((id) => !doc.includes(`### ${id}`)), []);
  assert.match(doc, /Playwright/);
  assert.match(doc, /Chromium/);
  assert.match(doc, /timed text/i);
  assert.match(doc, /multipart/i);
  assert.match(doc, /multicast/i);
  assert.match(doc, /IME/);
  assert.match(doc, /zero komend zwrotnych/i);
  assert.match(doc, /Testowany HEAD:/);
  assert.match(doc, /SHA-256 paczki:/);
  assert.match(doc, /Nie zast[ęe]puj nieudanego scenariusza wynikiem testu Node/i);
});

test("plan automatyzacji jest przypiety i izolowany od produkcji", () => {
  const doc = linkedDocument(AUTOMATION);
  assert.match(doc, /4c0b7f19466ad5c0767179c4dbd3dee0ae69b911/);
  assert.match(doc, /7637b6c0667d989373a99aede98aa73eadd4c630f4b6ca6e3f0409291fad76b6/);
  assert.match(doc, /105 plik/);
  assert.match(doc, /127\.0\.0\.1/);
  assert.match(doc, /1\.65\.0/);
  assert.match(doc, /jeden projekt Chromium/);
  assert.match(doc, /R03/);
  assert.match(doc, /R04/);
  assert.match(doc, /T04/);
});

test("krotka kontrola na zywo pozostaje osobnym warunkiem wydania", () => {
  const doc = linkedDocument(LIVE);
  for (const id of ["P01", "T01", "V01", "I01", "R05", "K01", "L02"]) {
    assert.ok(doc.includes(`### ${id}`), `brak scenariusza na zywo ${id}`);
  }
  assert.match(doc, /Status: OCZEKUJE|Status: ZALICZONA/);
  assert.match(doc, /Dargoth 4\.1\.1/);
  assert.match(doc, /Nie wpisuj prawdziwych imion postaci/);
  assert.match(doc, /nie wolno wyda[ćc] wersji 1\.6\.0/i);
  assert.match(doc, /Syntetyczny wynik 28\/28 nie zast[ęe]puje kontroli na zywo/i);
});
