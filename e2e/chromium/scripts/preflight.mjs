import { existsSync, mkdirSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { verifyPinnedMirror } from "../lib/mirror.mjs";
import { PINNED_CLIENT } from "../lib/pins.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, "../../..");

function inside(parent, candidate) {
  return candidate === parent || candidate.startsWith(parent + path.sep);
}

export function runPreflight(env = process.env) {
  if (process.versions.node.split(".")[0] !== "24") {
    throw new Error("Wymagany jest Node 24, uruchomiono " + process.versions.node);
  }
  if (!env.ARKSZEPT_HOST_MIRROR) throw new Error("Brak wymaganego ARKSZEPT_HOST_MIRROR");
  if (!env.ARKSZEPT_E2E_WORKDIR) throw new Error("Brak wymaganego ARKSZEPT_E2E_WORKDIR");
  if (!/^[0-9a-f]{40}$/.test(env.ARKSZEPT_TEST_HEAD || "")) {
    throw new Error("ARKSZEPT_TEST_HEAD musi zawierac pelny SHA-1 testowanego commita");
  }
  const mirror = realpathSync(env.ARKSZEPT_HOST_MIRROR);
  if (inside(REPO_ROOT, mirror)) throw new Error("Lustro klienta nie moze byc w repozytorium");
  const work = path.resolve(env.ARKSZEPT_E2E_WORKDIR);
  if (inside(REPO_ROOT, work)) throw new Error("Katalog roboczy musi byc poza repozytorium");
  mkdirSync(work, { recursive: true });
  const client = verifyPinnedMirror(mirror, env.ARKSZEPT_HOST_COMMIT);
  const chromium = env.ARKSZEPT_CHROMIUM || "/usr/bin/chromium";
  if (!existsSync(chromium)) throw new Error("Brak binarium Chromium: " + chromium);
  const versionResult = spawnSync(chromium, ["--version"], { encoding: "utf8", timeout: 15000 });
  if (versionResult.status !== 0) throw new Error("Nie mozna odczytac wersji Chromium");
  const pkg = JSON.parse(readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  const manifest = JSON.parse(readFileSync(path.join(REPO_ROOT, "src/arkadia_arkszept/manifest.json"), "utf8"));
  return {
    head: env.ARKSZEPT_TEST_HEAD,
    node: process.version,
    playwright: pkg.devDependencies["@playwright/test"],
    chromium: versionResult.stdout.trim(),
    chromiumPath: chromium,
    work,
    manifestVersion: manifest.version,
    client: { ...client, pinnedCommit: PINNED_CLIENT.commit },
  };
}

const invoked = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (invoked) {
  try {
    console.log(JSON.stringify(runPreflight(), null, 2));
  } catch (error) {
    console.error("blad konfiguracji: " + error.message);
    process.exitCode = 1;
  }
}
