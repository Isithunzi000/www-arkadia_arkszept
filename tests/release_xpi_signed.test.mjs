// Straznik artefaktu releases/*.xpi: plik w repo MUSI byc podpisanym XPI z AMO.
// Tlo: incydent 2026-12-12 — w releases/ lezal niepodpisany lokalny build
// (te bajty co zip, bez META-INF, manifest w podkatalogu), a Firefox
// odrzucal go jako "uszkodzony dodatek". Niepodpisany plik o nazwie .xpi
// to pulapka — ten test ja wykrywa. Podpisany XPI do repo wstawia workflow
// (job sync-xpi: pobiera z Pages, weryfikuje sha256 wzgledem updates.json).
//
// Sprawdzane: manifest.json w KORZENIu archiwum (nie pkg/manifest.json),
// META-INF/{mozilla.rsa,mozilla.sf,manifest.mf}, zgodnosc wersji w roocie
// manifest.json z wersja w nazwie pliku, oraz spojnosc digestow z
// manifest.mf ze wszystkimi plikami archiwum (SHA-256).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
// Katalog z XPI do sprawdzenia — domyslnie releases/ repo; test RED uruchamia
// ze wskazaniem na stary, niepodpisany plik.
const DIR = process.env.RELEASES_XPI_DIR || path.join(REPO, 'releases');
const PKG = 'arkadia_arkszept';

function parseVersion(filename) {
  const m = filename.match(/_(\d+_\d+_\d+)\.xpi$/);
  return m ? m[1].replace(/_/g, '.') : null;
}

function latestXpi() {
  const files = fs.readdirSync(DIR).filter(f => parseVersion(f));
  assert.ok(files.length, 'brak releases/*.xpi z parsowalna wersja w ' + DIR);
  files.sort((a, b) => {
    const pa = parseVersion(a).split('.').map(Number);
    const pb = parseVersion(b).split('.').map(Number);
    for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pb[i] - pa[i];
    return 0;
  });
  return { file: files[0], version: parseVersion(files[0]) };
}

function unzipList(xpi) {
  return execFileSync('unzip', ['-Z1', xpi], { encoding: 'utf8' })
    .split('\n').filter(Boolean);
}

function unzipText(xpi, entry) {
  return execFileSync('unzip', ['-p', xpi, entry], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
}

let meta;
test('przygotowanie: znajdz najnowszy XPI', () => {
  meta = latestXpi();
  meta.path = path.join(DIR, meta.file);
  assert.ok(fs.statSync(meta.path).size > 0, meta.file + ' jest pusty');
});

test('XPI: manifest.json w KORZENIu archiwum (nie ' + PKG + '/manifest.json)', () => {
  const names = unzipList(meta.path);
  assert.ok(names.includes('manifest.json'),
    meta.file + ': brak manifest.json w korzeniu; listing: ' + names.join(','));
  assert.ok(!names.includes(PKG + '/manifest.json'),
    meta.file + ': manifest w podkatalogu ' + PKG + '/ — to layout zipa, nie XPI');
});

test('XPI: podpis AMO (META-INF/mozilla.rsa + mozilla.sf + manifest.mf)', () => {
  const names = unzipList(meta.path);
  for (const entry of ['META-INF/mozilla.rsa', 'META-INF/mozilla.sf', 'META-INF/manifest.mf']) {
    assert.ok(names.includes(entry), meta.file + ': brak ' + entry + ' — XPI nie jest podpisany');
  }
});

test('XPI: wersja w korzeniu manifest.json zgadza sie z nazwa pliku', () => {
  const man = JSON.parse(unzipText(meta.path, 'manifest.json'));
  assert.equal(man.version, meta.version,
    meta.file + ': manifest.json ma version=' + man.version);
  assert.match(man.browser_specific_settings?.gecko?.id || '',
    /^arkadia_arkszept@/, 'brak gecko.id');
});

test('XPI: digesty w manifest.mf zgadzaja sie z plikami archiwum (SHA-256)', () => {
  const mf = unzipText(meta.path, 'META-INF/manifest.mf');
  const sections = mf.split(/\n\s*\n/).filter(s => s.includes('Name: '));
  assert.ok(sections.length >= 2, 'manifest.mf ma za malo sekcji');
  for (const sec of sections) {
    const name = sec.match(/^Name: (.+)$/m)?.[1]?.trim();
    const digest = sec.match(/^SHA256-Digest: (.+)$/m)?.[1]?.trim();
    assert.ok(name && digest, 'sekcja manifest.mf bez Name/SHA256-Digest: ' + sec);
    if (name.startsWith('META-INF/')) continue;
    const body = unzipText(meta.path, name);
    const actual = crypto.createHash('sha256').update(Buffer.from(body, 'utf8')).digest('base64');
    assert.equal(actual, digest, meta.file + ': digest niezgody dla ' + name);
  }
});
