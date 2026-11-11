import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const E2E = path.join(ROOT, "e2e", "chromium");
const NODE = process.execPath;
const EXPECTED_IDS = [
  "P01", "P02", "P03", "P04",
  "T01", "T02", "T03", "T04",
  "H01", "H02", "H03", "U01", "U02",
  "V01", "V02", "V03", "I01", "I02", "I03",
  "R01", "R02", "R03", "R04", "R05",
  "K01", "K02", "L01", "L02",
];

function read(relative) {
  return readFileSync(path.join(ROOT, relative), "utf8");
}

async function importE2e(relative) {
  return import(pathToFileURL(path.join(E2E, relative)).href);
}

test("srodowisko Chromium ma osobna komende i przypiete zaleznosci", () => {
  const pkg = JSON.parse(read("package.json"));
  const lock = JSON.parse(read("package-lock.json"));
  assert.equal(pkg.scripts.test, "node --test tests/*.test.mjs");
  assert.equal(pkg.scripts["test:chromium"], "playwright test --config=e2e/chromium/playwright.config.mjs");
  assert.equal(pkg.devDependencies["@playwright/test"], "1.65.0");
  assert.equal(pkg.devDependencies.ws, "8.22.2");
  assert.equal(lock.packages[""].devDependencies["@playwright/test"], "1.65.0");
  assert.equal(lock.packages[""].devDependencies.ws, "8.22.2");
  assert.equal(lock.packages["node_modules/@playwright/test"].version, "1.65.0");
  assert.equal(lock.packages["node_modules/ws"].version, "8.22.2");
});

test("Playwright ma dokladnie jeden projekt Chromium i jednego workera", async () => {
  const { default: config } = await importE2e("playwright.config.mjs");
  assert.equal(config.workers, 1);
  assert.equal(config.retries, 0);
  assert.equal(config.fullyParallel, false);
  assert.equal(config.projects.length, 1);
  assert.equal(config.projects[0].name, "chromium");
  assert.equal(config.projects[0].use.browserName, "chromium");
  assert.equal(config.projects[0].use.browserName.includes("firefox"), false);
  assert.equal(config.projects[0].use.browserName.includes("webkit"), false);
  assert.ok(config.globalSetup.endsWith("global-setup.mjs"));
  assert.ok(config.globalTeardown.endsWith("global-teardown.mjs"));
});

test("katalog scenariuszy zawiera komplet 28 unikalnych identyfikatorow", async () => {
  const { SCENARIOS } = await importE2e("scenarios.mjs");
  assert.deepEqual(SCENARIOS.map((entry) => entry.id), EXPECTED_IDS);
  assert.equal(new Set(SCENARIOS.map((entry) => entry.id)).size, 28);
  for (const entry of SCENARIOS) {
    assert.ok(entry.title.length > 0, entry.id);
    assert.equal(/delivered|dostarczono|przeczytano/i.test(entry.title), false, entry.id);
  }
});

test("weryfikator lustra sprawdza kazdy rozmiar, skrot i dodatkowe pliki", async () => {
  const { verifyMirror } = await importE2e("lib/mirror.mjs");
  const dir = mkdtempSync(path.join(tmpdir(), "arkszept-mirror-contract-"));
  try {
    mkdirSync(path.join(dir, "dir"));
    writeFileSync(path.join(dir, "a.txt"), "alfa");
    writeFileSync(path.join(dir, "dir", "b.bin"), Buffer.from([0, 1, 2, 255]));
    const { createHash } = await import("node:crypto");
    const sha = (data) => createHash("sha256").update(data).digest("hex");
    const manifest = { files: {
      "/a.txt": { bytes: 4, sha256: sha("alfa") },
      "/dir/b.bin": { bytes: 4, sha256: sha(Buffer.from([0, 1, 2, 255])) },
    } };
    assert.deepEqual(verifyMirror(dir, manifest), { assets: 2, bytes: 8 });
    writeFileSync(path.join(dir, "a.txt"), "alfa!");
    assert.throws(() => verifyMirror(dir, manifest), /rozmiar/i);
    writeFileSync(path.join(dir, "a.txt"), "beta");
    assert.throws(() => verifyMirror(dir, manifest), /SHA-256/i);
    writeFileSync(path.join(dir, "a.txt"), "alfa");
    writeFileSync(path.join(dir, "README.md"), "metadane");
    writeFileSync(path.join(dir, "mirror-manifest.json"), "{}");
    assert.deepEqual(verifyMirror(dir, manifest), { assets: 2, bytes: 8 });
    writeFileSync(path.join(dir, "unexpected.txt"), "odrzucone");
    assert.throws(() => verifyMirror(dir, manifest), /dodatkowe pliki/i);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("identyfikatory klienta sa przypiete do zatwierdzonego zrodla", async () => {
  const { PINNED_CLIENT } = await importE2e("lib/pins.mjs");
  assert.deepEqual(PINNED_CLIENT, {
    commit: "4c0b7f19466ad5c0767179c4dbd3dee0ae69b911",
    files: 105,
    bytes: 13645300,
    assets: 103,
    manifestSha256: "7637b6c0667d989373a99aede98aa73eadd4c630f4b6ca6e3f0409291fad76b6",
    clientSha256: "b224be65f7efc4bb33591ca5fd33fa3c09fcfbdc83618cec5c8096644e2667ad",
    indexSha256: "66feae940b86a424c9252ae6812302c0125de4371a1a7b2703c948be122794be",
  });
});

test("paczka MV3 powstaje przez istniejacy build i jest powtarzalna", () => {
  const work = mkdtempSync(path.join(tmpdir(), "arkszept-extension-contract-"));
  try {
    const script = path.join(E2E, "scripts", "prepare_extension.py");
    const execute = () => spawnSync("python3", [script, "--source", ROOT, "--work-dir", work], {
      encoding: "utf8", timeout: 120000,
    });
    const first = execute();
    assert.equal(first.status, 0, first.stderr || first.stdout);
    const a = JSON.parse(first.stdout);
    const second = execute();
    assert.equal(second.status, 0, second.stderr || second.stdout);
    const b = JSON.parse(second.stdout);
    assert.equal(a.version, "1.5.18");
    assert.equal(a.manifestVersion, 3);
    assert.equal(a.zipSha256, b.zipSha256);
    assert.ok(a.zipBytes > 1000000);
    assert.equal(a.sourceArchive.includes(ROOT), false);
    assert.ok(a.extensionDir.startsWith(work + path.sep));
    const manifest = JSON.parse(readFileSync(path.join(a.extensionDir, "manifest.json"), "utf8"));
    assert.equal(manifest.version, "1.5.18");
    assert.equal(manifest.manifest_version, 3);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test("brak lustra jest bledem konfiguracji, nie pominieta kontrola", () => {
  const env = { ...process.env };
  delete env.ARKSZEPT_HOST_MIRROR;
  const result = spawnSync(NODE, [path.join(E2E, "scripts", "preflight.mjs")], {
    cwd: ROOT, env, encoding: "utf8", timeout: 120000,
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /ARKSZEPT_HOST_MIRROR/);
  assert.match(result.stderr, /blad konfiguracji/i);
});

test("adapter laduje rozpakowane MV3 i izoluje produkcje", async () => {
  const player = read("e2e/chromium/lib/player.mjs");
  assert.match(player, /launchPersistentContext/);
  assert.match(player, /--load-extension=/);
  assert.match(player, /--disable-extensions-except=/);
  assert.match(player, /--host-resolver-rules=/);
  assert.match(player, /MAP arkadia\.rpg\.pl 127\.0\.0\.1/);
  assert.match(player, /MAP isithunzi000\.github\.io 127\.0\.0\.1/);
  assert.match(player, /ignoreHTTPSErrors:\s*true/);
  assert.match(player, /finally/);
  assert.doesNotMatch(player, /Arkadia Github API|github_pat_|haslo-produkcyjne/i);
  const { HUB_HOST, HUB_PORT, ORIGIN } = await importE2e("lib/pins.mjs");
  assert.equal(HUB_HOST, "127.0.0.1");
  assert.equal(HUB_PORT, 443);
  assert.equal(ORIGIN, "https://arkadia.rpg.pl");
});

test("repo nie zawiera kopii klienta, a manifest pozostaje przed wydaniem", () => {
  const manifest = JSON.parse(read("src/arkadia_arkszept/manifest.json"));
  assert.equal(manifest.version, "1.5.18");
  assert.equal(existsSync(path.join(ROOT, "engines", "www-arkadia-client")), false);
  assert.equal(existsSync(path.join(E2E, "www-arkadia-client")), false);
});
