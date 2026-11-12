import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { appendCommand } from "../e2e/chromium/lib/tap.mjs";

test("rejestrator Chromium przypisuje liczniki TAP do scenariuszy bez tresci ramek", async () => {
  const config = (await import("../e2e/chromium/playwright.config.mjs")).default;
  const registration = config.reporter.find((entry) =>
    Array.isArray(entry) && String(entry[0]).endsWith("tap-reporter.mjs"));
  assert.ok(registration, "konfiguracja nie rejestruje licznikow TAP");
  const { default: TapReporter } = await import(pathToFileURL(registration[0]).href);

  const work = mkdtempSync(path.join(tmpdir(), "arkszept-tap-reporter-"));
  const previousWork = process.env.ARKSZEPT_E2E_WORKDIR;
  const tap = path.join(work, "commands.jsonl");
  writeFileSync(tap, "", { mode: 0o600 });
  writeFileSync(path.join(work, "environment.json"), JSON.stringify({
    tap,
    head: "syntetyczny-head",
    package: { zipSha256: "syntetyczny-sha" },
  }), { mode: 0o600 });
  process.env.ARKSZEPT_E2E_WORKDIR = work;
  try {
    const reporter = new TapReporter();
    reporter.onTestBegin({ id: "case-t01", title: "T01: Jednoliniowa wiadomosc tekstowa" });
    appendCommand(tap, "A", "hubctl flag B noecho on");
    appendCommand(tap, "A", "szepnij b T01-TRESC-KTORA-NIE-MA-BYC-ZAPISANA");
    appendCommand(tap, "A", "pomysl do b T01-DRUGA-KOMENDA");
    appendCommand(tap, "B", "szepnij a T01-TRZECIA-KOMENDA");
    reporter.onTestEnd(
      { id: "case-t01", title: "T01: Jednoliniowa wiadomosc tekstowa" },
      { status: "passed", duration: 12, errors: [] },
    );
    reporter.onTestBegin({ id: "case-r01", title: "R01: Jedna publikacja poprawnej wiadomosci" });
    reporter.onTestEnd(
      { id: "case-r01", title: "R01: Jedna publikacja poprawnej wiadomosci" },
      { status: "passed", duration: 8, errors: [] },
    );
    reporter.onEnd({ status: "passed" });

    const raw = readFileSync(path.join(work, "scenario-results.json"), "utf8");
    const report = JSON.parse(raw);
    assert.equal(report.status, "passed");
    assert.equal(report.scenarios.length, 2);
    assert.deepEqual(report.scenarios.map((entry) => entry.id), ["T01", "R01"]);
    assert.deepEqual(report.scenarios[0].commands, {
      transport: 3,
      byWho: { A: 2, B: 1 },
      control: 1,
      other: 0,
    });
    assert.deepEqual(report.scenarios[1].commands, {
      transport: 0,
      byWho: {},
      control: 0,
      other: 0,
    });
    assert.equal(raw.includes("TRESC-KTORA-NIE-MA-BYC-ZAPISANA"), false);
  } finally {
    if (previousWork === undefined) delete process.env.ARKSZEPT_E2E_WORKDIR;
    else process.env.ARKSZEPT_E2E_WORKDIR = previousWork;
    rmSync(work, { recursive: true, force: true });
  }
});
