// Straznik updates.json: scripts/build.js z podpisanym XPI na wejsciu ma
// emitowac dist/updates.json zgodny z formatem Mozilli dla self-hosted:
// addons.<gecko.id>.updates[0] = { version, update_link (HTTPS),
// update_hash "sha256:..." }. Bez XPI na wejsciu build ma padac glosno
// (nie wolno publikowac dist/ bez kanalu aktualizacji FF).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PKG = 'arkadia_arkszept';
const GECKO_ID = PKG + '@isithunzi000';

function makeFixture(zipVersion) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ark-upd-'));
  fs.mkdirSync(path.join(root, 'scripts'), { recursive: true });
  for (const s of ['build.js', 'make_release_zip.py']) {
    fs.copyFileSync(path.join(REPO, 'scripts', s), path.join(root, 'scripts', s));
  }
  // make_release_zip.py wymaga KOMPLETU FILES — kopiujemy caly src pakietu.
  fs.cpSync(path.join(REPO, 'src', PKG), path.join(root, 'src', PKG), { recursive: true });
  // Guard wersji w build.js wymaga zgodnosci nazwy zipa z zawartoscia —
  // fixture stempluje swoja wersje do skopiowanych zrodel.
  const jsP = path.join(root, 'src', PKG, 'arkszept.js');
  fs.writeFileSync(jsP, fs.readFileSync(jsP, 'utf8')
    .replace(/var EXT_VERSION\s*=\s*'[^']+';/, `var EXT_VERSION = '${zipVersion}';`));
  const manP = path.join(root, 'src', PKG, 'manifest.json');
  const man = JSON.parse(fs.readFileSync(manP, 'utf8'));
  man.version = zipVersion;
  fs.writeFileSync(manP, JSON.stringify(man, null, 2) + '\n');
  const r = spawnSync('python3',
    [path.join(root, 'scripts', 'make_release_zip.py'), path.join(root, 'src'), zipVersion],
    { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return root;
}

function runBuild(root, args = []) {
  const r = spawnSync('node', [path.join(root, 'scripts', 'build.js')].concat(args),
    { encoding: 'utf8', cwd: root });
  return { status: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

function fakeSignedXpi(root) {
  const p = path.join(root, 'signed.xpi');
  fs.writeFileSync(p, crypto.randomBytes(4096));
  return p;
}

test('updates.json: build z podpisanym XPI emituje zgodny updates.json', () => {
  const root = makeFixture('1.2.3');
  const signed = fakeSignedXpi(root);
  const r = runBuild(root, [signed]);
  assert.equal(r.status, 0, r.stderr);

  const uj = JSON.parse(fs.readFileSync(path.join(root, 'dist', 'updates.json'), 'utf8'));
  const upd = uj.addons && uj.addons[GECKO_ID] &&
    uj.addons[GECKO_ID].updates && uj.addons[GECKO_ID].updates[0];
  assert.ok(upd, 'brak addons["' + GECKO_ID + '"].updates[0]');
  assert.equal(upd.version, '1.2.3', 'version');
  assert.match(upd.update_link, /^https:\/\//, 'update_link HTTPS');
  assert.ok(upd.update_link.includes('isithunzi000.github.io'), 'update_link Pages');
  assert.ok(upd.update_link.endsWith(PKG + '_1_2_3.xpi'), 'update_link wskazuje XPI wersji');
  assert.match(upd.update_hash, /^sha256:[0-9a-f]{64}$/, 'update_hash sha256:');

  const distXpi = path.join(root, 'dist', PKG + '_1_2_3.xpi');
  assert.ok(fs.existsSync(distXpi), 'podpisany XPI trafial do dist/ pod nazwa wersji');
  const h = crypto.createHash('sha256').update(fs.readFileSync(distXpi)).digest('hex');
  assert.equal(upd.update_hash, 'sha256:' + h, 'hash nie zgadza sie z plikiem w dist/');
});

test('updates.json: build BEZ XPI pada (nie wolno publikowac dist/ bez kanalu FF)', () => {
  const root = makeFixture('1.2.3');
  const r = runBuild(root, []);
  assert.notEqual(r.status, 0, 'build bez XPI ma dac exit != 0');
});
