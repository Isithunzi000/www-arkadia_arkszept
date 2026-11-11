import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PINNED_CLIENT } from "./pins.mjs";

const METADATA = new Set(["mirror-manifest.json", "README.md"]);

function sha256(data) {
  return createHash("sha256").update(data).digest("hex");
}

function safeAssetPath(root, asset) {
  if (typeof asset !== "string" || !asset.startsWith("/") || asset.includes("\\") || asset.includes("\0")) {
    throw new Error("Niebezpieczna sciezka zasobu lustra: " + String(asset));
  }
  const parts = asset.slice(1).split("/");
  if (parts.some((part) => !part || part === "." || part === "..")) {
    throw new Error("Niebezpieczna sciezka zasobu lustra: " + asset);
  }
  const target = path.resolve(root, ...parts);
  if (target !== root && !target.startsWith(root + path.sep)) {
    throw new Error("Zasob wykracza poza lustro: " + asset);
  }
  return target;
}

function walk(root) {
  const files = [];
  const visit = (directory, prefix) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      const relative = prefix ? prefix + "/" + entry.name : entry.name;
      const stat = lstatSync(absolute);
      if (stat.isSymbolicLink()) throw new Error("Lustro nie moze zawierac dowiazan: " + relative);
      if (stat.isDirectory()) visit(absolute, relative);
      else if (stat.isFile()) files.push({ absolute, relative, bytes: stat.size });
      else throw new Error("Nieobslugiwany wpis lustra: " + relative);
    }
  };
  visit(root, "");
  return files;
}

export function verifyMirror(mirrorRoot, manifest) {
  const root = path.resolve(mirrorRoot);
  if (!lstatSync(root).isDirectory()) throw new Error("Lustro nie jest katalogiem");
  if (!manifest || typeof manifest !== "object" || !manifest.files || typeof manifest.files !== "object") {
    throw new Error("Manifest lustra nie zawiera listy plikow");
  }
  const entries = Object.entries(manifest.files);
  let assetBytes = 0;
  const expected = new Set();
  for (const [asset, metadata] of entries) {
    const target = safeAssetPath(root, asset);
    const stat = lstatSync(target);
    if (!stat.isFile()) throw new Error("Zasob lustra nie jest plikiem: " + asset);
    if (!metadata || stat.size !== metadata.bytes) {
      throw new Error("Niezgodny rozmiar zasobu lustra: " + asset);
    }
    const data = readFileSync(target);
    if (sha256(data) !== metadata.sha256) throw new Error("Niezgodny SHA-256 zasobu lustra: " + asset);
    expected.add(asset.slice(1));
    assetBytes += stat.size;
  }
  const actual = walk(root);
  const extras = actual.map((entry) => entry.relative).filter((relative) =>
    !expected.has(relative) && !METADATA.has(relative));
  if (extras.length) throw new Error("Lustro zawiera dodatkowe pliki: " + extras.join(", "));
  for (const relative of expected) {
    if (!actual.some((entry) => entry.relative === relative)) {
      throw new Error("Brak zasobu lustra: " + relative);
    }
  }
  return { assets: entries.length, bytes: assetBytes };
}

export function verifyPinnedMirror(mirrorRoot, hostCommit) {
  const root = path.resolve(mirrorRoot || "");
  if (hostCommit !== PINNED_CLIENT.commit) {
    throw new Error("Niezgodny commit klienta WWW: oczekiwano " + PINNED_CLIENT.commit);
  }
  const manifestPath = path.join(root, "mirror-manifest.json");
  const manifestBytes = readFileSync(manifestPath);
  if (sha256(manifestBytes) !== PINNED_CLIENT.manifestSha256) {
    throw new Error("Niezgodny SHA-256 manifestu klienta WWW");
  }
  const manifest = JSON.parse(manifestBytes.toString("utf8"));
  const stats = verifyMirror(root, manifest);
  if (stats.assets !== PINNED_CLIENT.assets) {
    throw new Error("Niezgodna liczba zasobow klienta WWW: " + stats.assets);
  }
  const files = walk(root);
  const bytes = files.reduce((sum, entry) => sum + entry.bytes, 0);
  if (files.length !== PINNED_CLIENT.files || bytes !== PINNED_CLIENT.bytes) {
    throw new Error("Niezgodny rozmiar kompletu klienta WWW: " + files.length + " plikow, " + bytes + " B");
  }
  for (const [relative, expected] of [
    ["js/client.min.js", PINNED_CLIENT.clientSha256],
    ["index.html", PINNED_CLIENT.indexSha256],
  ]) {
    if (sha256(readFileSync(path.join(root, relative))) !== expected) {
      throw new Error("Niezgodny SHA-256 pliku klienta WWW: " + relative);
    }
  }
  return { root, ...stats, files: files.length, totalBytes: bytes, commit: hostCommit };
}
