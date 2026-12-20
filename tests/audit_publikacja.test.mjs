// Straznicy publikacji W8.1 — port test_publication.py rp (8 pinow)
// na realia www (brak plugin.json/index.ts Dargotha; www ma manifest MV3,
// zip release'owy w releases/ i dystrybucje przez GitHub Pages):
//   P1 opis manifestu niepusty (>20 znakow) — odpowiednik wymogu katalogu,
//   P2 README bez notek prywatnych (te same slowa co rp),
//   P3 wersja release'owa spojna trojsto: EXT_VERSION (arkszept.js) ==
//     manifest.version == wersja w nazwie zipa,
//   P4 THIRD-PARTY-NOTICES.md w src z kompletem komponentow i zrodel,
//   P5 notices w src bajtowo identyczne z korzeniem repo (jedno zrodlo),
//   P6 notices wewnatrz zacommitowanego zipa release'owego,
//   P7 LICENSE AGPL-3.0 w korzeniu,
//   P8 smoke: prawdziwe `node scripts/build.js` daje exit 0 i index.json
//     z wersja (guard Pages; fixture w build.test.mjs nie widzial bledu
//     ESM/CJS, bo kopiuje skrypt do tmp bez package.json — P8 odpala
//     build w realnym repo, gdzie "type":"module" obowiazuje; fix =
//     zakresowy scripts/package.json commonjs).
// RED przed W8.1: P4, P5, P6, P8 (4/8).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { execSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src', 'arkadia_arkszept');
// W23: release 1.1.0 — port 1:1 z dg rp 4.0.9 (fale W19-W22: audyt
// tekstowy + wyparcie wynalazkow www)
const RELEASE_VER = '1.12.0.1';
// Wersje deweloperskie (4-komponentowa liczbowa, np. 1.12.0.1 — AMO nie
// przyjmuje liter w numerach wersji) nie maja zipa release'owego w
// releases/ — zip dev powstaje wylacznie w CI (workflow dev-release) i nie
// jest commitowany. Asercje wiażace zrodlo z zacommitowanym zipem (P3-czesc,
// P6, P8) pomijamy, jak w dg (bundle_smoke dla -dev.N).
const IS_DEV_RELEASE = /^\d+\.\d+\.\d+\.\d+$/.test(RELEASE_VER);
const ZIP_NAME = 'arkadia_arkszept_1_11_0.zip';
const ZIP_PATH = join(ROOT, 'releases', ZIP_NAME);

const manifest = JSON.parse(readFileSync(join(SRC, 'manifest.json'), 'utf8'));
const arkJs = readFileSync(join(SRC, 'arkszept.js'), 'utf8');

test('P1: opis manifestu niepusty (>20 znakow)', () => {
  assert.ok(manifest.description && manifest.description.length > 20,
    'manifest.json: opis krotki/pusty: ' + JSON.stringify(manifest.description));
});

test('P2: README bez notek prywatnych', () => {
  const readme = readFileSync(join(ROOT, 'README.md'), 'utf8').toLowerCase();
  for (const bad of ['prywatne', 'private', 'collaborator', 'zalogowania']) {
    assert.ok(!readme.includes(bad), `README zawiera notke o prywatnosci: ${bad}`);
  }
});

test('P3: wersja release spojna: EXT_VERSION == manifest == nazwa zipa', () => {
  const m = arkJs.match(/var EXT_VERSION\s*=\s*'([^']+)'/);
  assert.ok(m, 'brak deklaracji var EXT_VERSION w arkszept.js');
  assert.equal(m[1], RELEASE_VER, 'EXT_VERSION != ' + RELEASE_VER);
  assert.equal(manifest.version, RELEASE_VER, 'manifest.version != ' + RELEASE_VER);
  if (IS_DEV_RELEASE) return; // zip dev nie jest commitowany do releases/
  const zm = ZIP_NAME.match(/_(\d+_\d+_\d+)\.zip$/);
  assert.ok(zm, 'nieparsowalna nazwa zipa: ' + ZIP_NAME);
  assert.equal(zm[1].replace(/_/g, '.'), RELEASE_VER, 'wersja w nazwie zipa != ' + RELEASE_VER);
});

test('P4: THIRD-PARTY-NOTICES.md w src — komplet komponentow i zrodel', () => {
  const p = join(SRC, 'THIRD-PARTY-NOTICES.md');
  assert.ok(existsSync(p), 'brak THIRD-PARTY-NOTICES.md w src/arkadia_arkszept/');
  const t = readFileSync(p, 'utf8');
  for (const frag of ['Codec2', 'LGPL-2.1', 'libopus', 'BSD-3-Clause',
                      'Emscripten', 'MIT']) {
    assert.ok(t.includes(frag), `notices: brak '${frag}'`);
  }
  for (const url of ['github.com/drowe67/codec2', 'opus-codec.org']) {
    assert.ok(t.includes(url), `notices: brak zrodla '${url}'`);
  }
});

test('P5: notices w src bajtowo identyczne z korzeniem repo', () => {
  const h = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
  const rootP = join(ROOT, 'THIRD-PARTY-NOTICES.md');
  assert.ok(existsSync(rootP), 'brak THIRD-PARTY-NOTICES.md w korzeniu repo');
  assert.equal(h(join(SRC, 'THIRD-PARTY-NOTICES.md')), h(rootP),
    'notices w src rozjezdzaja sie z korzeniem — jedno zrodlo prawdy!');
});

test('P6: notices wewnatrz zacommitowanego zipa release' + 'owego', () => {
  if (IS_DEV_RELEASE) return; // zip dev nie jest commitowany do releases/
  assert.ok(existsSync(ZIP_PATH), 'brak zipa: ' + ZIP_NAME);
  const out = execSync(
    `unzip -l "${ZIP_PATH}" | grep "THIRD-PARTY-NOTICES.md" || true`,
    { encoding: 'utf8' });
  assert.ok(out.includes('arkadia_arkszept/THIRD-PARTY-NOTICES.md'),
    'ZIP bez arkadia_arkszept/THIRD-PARTY-NOTICES.md:\n' + out);
});

test('P7: LICENSE AGPL-3.0 w korzeniu repo', () => {
  assert.ok(existsSync(join(ROOT, 'LICENSE')), 'brak LICENSE w korzeniu repo');
  const head = readFileSync(join(ROOT, 'LICENSE'), 'utf8').slice(0, 200);
  assert.ok(/GNU AFFERO GENERAL PUBLIC LICENSE/i.test(head) ||
            /GNU GENERAL PUBLIC LICENSE/i.test(head),
    'LICENSE nie wyglada na AGPL/GPL');
});

test('P8: smoke build Pages — node scripts/build.js z XPI daje exit 0 i index.json z wersja', () => {
  if (IS_DEV_RELEASE) return; // build.js buduje z zipa w releases/, ktorego dev nie ma
  // Build wymaga podpisanego XPI (kanal FF) — P8 podaje fixture o znanych
  // bajtach; tresc XPI nie jest interpretowana (kopia + hash do updates.json).
  const fakeXpi = join(tmpdir(), 'p8-fake-signed.xpi');
  writeFileSync(fakeXpi, 'p8-fake-xpi');
  const r = spawnSync('node', [join(ROOT, 'scripts', 'build.js'), fakeXpi],
    { encoding: 'utf8' });
  assert.equal(r.status, 0,
    'build.js padl (ESM/CJS? brak XPI?):\n' + (r.stderr || '').slice(0, 600));
  const idx = JSON.parse(readFileSync(join(ROOT, 'dist', 'index.json'), 'utf8'));
  assert.equal(idx.version, RELEASE_VER, 'index.json: zla wersja');
  assert.equal(idx.zip, ZIP_NAME, 'index.json: zly zip');
});

// Fala FF (2026-12-12): kanal Firefoksa — gecko w manifestzie i podpisany
// XPI w releases/. Bez tego Firefox nie zaktualizuje rozszerzenia, a
// niepodpisany plik .xpi jest odrzucany jako "uszkodzony dodatek".
test('P9: manifest ma browser_specific_settings.gecko (id/update_url/min_version)', () => {
  const g = manifest.browser_specific_settings && manifest.browser_specific_settings.gecko;
  assert.ok(g, 'brak browser_specific_settings.gecko w manifest.json');
  assert.equal(g.id, 'arkadia_arkszept@isithunzi000', 'gecko.id');
  assert.match(g.update_url || '',
    /^https:\/\/isithunzi000\.github\.io\/www-arkadia_arkszept\/updates\.json$/,
    'gecko.update_url ma wskazywac updates.json na Pages: ' + g.update_url);
  assert.equal(g.strict_min_version, '128.0', 'strict_min_version (root cert FF)');
});

test('P10: releases/*.xpi jest podpisanym artefaktem (META-INF, manifest w korzeniu)', () => {
  const dir = join(ROOT, 'releases');
  const xpis = readdirSync(dir).filter(f => f.endsWith('.xpi'));
  assert.ok(xpis.length, 'brak podpisanego XPI w releases/');
  const xpi = join(dir, xpis[0]);
  const out = execSync(`unzip -Z1 "${xpi}"`, { encoding: 'utf8' });
  assert.ok(out.split('\n').includes('manifest.json'),
    'XPI bez manifest.json w KORZENIU archiwum');
  for (const e of ['META-INF/mozilla.rsa', 'META-INF/mozilla.sf', 'META-INF/manifest.mf']) {
    assert.ok(out.split('\n').includes(e), 'XPI bez ' + e + ' — niepodpisany');
  }
});
