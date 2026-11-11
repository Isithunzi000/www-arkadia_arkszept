import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runPreflight, REPO_ROOT } from "./scripts/preflight.mjs";
import { HUB_HOST, HUB_PORT } from "./lib/pins.mjs";
import { stopOwnedProcess } from "./lib/process.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HUB_SCRIPT = path.join(HERE, "server", "hub.mjs");
const STATE_FILE = "run-state.json";

function execute(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: "utf8", timeout: 120000, ...options });
  if (result.status !== 0) throw new Error(`${command} zakonczyl sie kodem ${result.status}: ${result.stderr}`);
  return result.stdout;
}

function statePath(work) {
  return path.join(work, STATE_FILE);
}

async function waitForHub(child) {
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Hub nie wystartowal w limicie czasu")), 15000);
    const done = (callback, value) => { clearTimeout(timeout); callback(value); };
    child.stdout.on("data", (data) => {
      if (String(data).includes("hub OK")) done(resolve);
    });
    child.stderr.on("data", (data) => {
      if (String(data).trim()) done(reject, new Error(String(data).trim()));
    });
    child.once("exit", (code) => done(reject, new Error("Hub zakonczyl sie podczas startu: " + code)));
  });
}

export async function cleanupRun(work) {
  const file = statePath(work);
  let state;
  try { state = JSON.parse(readFileSync(file, "utf8")); }
  catch { return; }
  await stopOwnedProcess(state.hubPid, HUB_SCRIPT);
  rmSync(path.join(work, "cert"), { recursive: true, force: true });
  rmSync(path.join(work, "profiles"), { recursive: true, force: true });
  state.stoppedAt = new Date().toISOString();
  writeFileSync(file, JSON.stringify(state, null, 2), { mode: 0o600 });
}

export default async function globalSetup() {
  const preflight = runPreflight();
  const work = preflight.work;
  mkdirSync(path.join(work, "cert"), { recursive: true });
  mkdirSync(path.join(work, "profiles"), { recursive: true });
  const cert = path.join(work, "cert", "cert.pem");
  const key = path.join(work, "cert", "key.pem");
  const tap = path.join(work, "commands.jsonl");
  writeFileSync(tap, "", { mode: 0o600 });
  execute("openssl", [
    "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
    "-subj", "/CN=arkadia.rpg.pl",
    "-addext", "subjectAltName=DNS:arkadia.rpg.pl,DNS:isithunzi000.github.io",
    "-keyout", key, "-out", cert,
  ]);
  const prepared = JSON.parse(execute("python3", [
    path.join(HERE, "scripts", "prepare_extension.py"),
    "--source", REPO_ROOT, "--work-dir", work,
  ]));
  const log = path.join(work, "hub.log");
  writeFileSync(log, "", { mode: 0o600 });
  const child = spawn(process.execPath, [
    HUB_SCRIPT, "--host", HUB_HOST, "--port", String(HUB_PORT),
    "--mirror", preflight.client.root, "--cert", cert, "--key", key, "--tap", tap,
  ], { stdio: ["ignore", "pipe", "pipe"] });
  const state = {
    startedAt: new Date().toISOString(), hubPid: child.pid, hubScript: HUB_SCRIPT,
    head: preflight.head, zipSha256: prepared.zipSha256,
  };
  writeFileSync(statePath(work), JSON.stringify(state, null, 2), { mode: 0o600 });
  child.stdout.on("data", (data) => appendFileSync(log, data));
  child.stderr.on("data", (data) => appendFileSync(log, data));
  try {
    await waitForHub(child);
  } catch (error) {
    await cleanupRun(work);
    throw error;
  }
  const metadata = { ...preflight, package: prepared, tap, hubLog: log };
  writeFileSync(path.join(work, "environment.json"), JSON.stringify(metadata, null, 2), { mode: 0o600 });
  console.log(`Chromium: ${preflight.chromium}; paczka: ${prepared.zipSha256}`);
}
