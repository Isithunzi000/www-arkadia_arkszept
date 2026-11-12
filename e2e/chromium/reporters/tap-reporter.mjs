import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { commandMarker, commands } from "../lib/tap.mjs";

function environment(work) {
  return JSON.parse(readFileSync(path.join(work, "environment.json"), "utf8"));
}

function scenarioId(test) {
  return /^([A-Z]\d{2}):/.exec(test.title)?.[1] || test.title;
}

export default class TapReporter {
  constructor() {
    this.starts = new Map();
    this.scenarios = [];
    this.globalErrors = [];
    this.environment = null;
    this.work = null;
  }

  onTestBegin(test) {
    this.work = path.resolve(process.env.ARKSZEPT_E2E_WORKDIR);
    this.environment = environment(this.work);
    this.starts.set(test.id, commandMarker(this.environment.tap));
  }

  onTestEnd(test, result) {
    const after = this.starts.get(test.id);
    if (after === undefined) throw new Error("Brak znacznika TAP dla " + test.title);
    const entries = commands(this.environment.tap, { after, pluginOnly: false });
    const transportEntries = entries.filter((entry) => /^(?:szepnij|szept|pomysl)\s/i.test(entry.command));
    const byWho = {};
    for (const entry of transportEntries) byWho[entry.who] = (byWho[entry.who] || 0) + 1;
    const control = entries.filter((entry) => /^hubctl\s/i.test(entry.command)).length;
    this.scenarios.push({
      id: scenarioId(test),
      title: test.title,
      status: result.status,
      durationMs: result.duration,
      commands: {
        transport: transportEntries.length,
        byWho,
        control,
        other: entries.length - transportEntries.length - control,
      },
      errors: (result.errors || []).map((error) => error.message || String(error)),
    });
    this.starts.delete(test.id);
  }

  onError(error) {
    this.globalErrors.push(error.message || String(error));
  }

  onEnd(result) {
    if (!this.work || !this.environment) return;
    const report = {
      generatedAt: new Date().toISOString(),
      status: result.status,
      head: this.environment.head,
      zipSha256: this.environment.package.zipSha256,
      scenarios: this.scenarios,
      globalErrors: this.globalErrors,
    };
    writeFileSync(
      path.join(this.work, "scenario-results.json"),
      JSON.stringify(report, null, 2),
      { mode: 0o600 },
    );
  }
}
