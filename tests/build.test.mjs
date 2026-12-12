// Testy skryptow release'owych arkadia_arkszept (node:test, zero deps).
// Fixture: tymczasowe drzewo <tmp>/{scripts,releases} — build.js i
// make_release_zip.py dzialaja wzgledem __dirname/pliku, wiec kopiujemy
// je do fixture i odpalamy tam. Zero skutkow ubocznych w repo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PKG = 'arkadia_arkszept';

// Prawdziwy zip zgodny z guardem wersji w build.js: nazwa zipa ==
// EXT_VERSION (arkszept.js) == manifest.version. Zipy bez parsowalnej
// wersji w nazwie zostaja fake (build.js pomija je przed jakimkolwiek odczytem).
function makeGoodZip(root, name) {
  const ver = name.match(/_(\d+)_(\d+)_(\d+)\.zip$/);
  if (!ver) {
    fs.writeFileSync(path.join(root, 'releases', name), 'fake-zip');
    return;
  }
  const v = ver.slice(1).join('.');
  const arkJs = `// ${PKG} v${v} | 01-01-2020\nvar EXT_VERSION  = '${v}';\nvar EXT_DATE     = '01-01-2020';\n`;
  const man = JSON.stringify({
    version: v,
    browser_specific_settings: { gecko: { id: PKG + '@isithunzi000' } },
  });
  const r = spawnSync('python3', [
    '-c',
    'import sys, zipfile; zf = zipfile.ZipFile(sys.argv[1], "w"); ' +
      'zf.writestr(sys.argv[2] + "/arkszept.js", sys.argv[3]); ' +
      'zf.writestr(sys.argv[2] + "/manifest.json", sys.argv[4]); zf.close()',
    path.join(root, 'releases', name), PKG, arkJs, man,
  ]);
  assert.equal(r.status, 0, 'nie udalo sie zlozyc fixture-zipa');
}

function makeFixture(zipNames) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ark-build-'));
  fs.mkdirSync(path.join(root, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(root, 'releases'), { recursive: true });
  fs.copyFileSync(path.join(REPO, 'scripts', 'build.js'), path.join(root, 'scripts', 'build.js'));
  fs.copyFileSync(
    path.join(REPO, 'scripts', 'make_release_zip.py'),
    path.join(root, 'scripts', 'make_release_zip.py')
  );
  for (const z of zipNames) makeGoodZip(root, z);
  return root;
}

function runBuild(root) {
  // Build wymaga podpisanego XPI (kanal FF) — fixture o znanych bajtach;
  // build ma go tylko kopiowac i liczyc hash, nie interpretowac.
  const fake = path.join(root, 'signed.xpi');
  fs.writeFileSync(fake, 'fake-signed-xpi');
  const r = spawnSync('node', [path.join(root, 'scripts', 'build.js'), fake],
    { encoding: 'utf8' });
  return { status: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

function runMakeZip(root, version) {
  const src = path.join(root, 'src');
  fs.mkdirSync(path.join(src, PKG), { recursive: true });
  // Komplet plikow wg biezacej listy FILES skryptu (rozszerzanej w falach) —
  // inaczej zip padnie na "brak pliku" niezaleznie od poprawnosci wersji.
  const scriptSrc = fs.readFileSync(path.join(root, 'scripts', 'make_release_zip.py'), 'utf8');
  const filesMatch = scriptSrc.match(/FILES = \[([\s\S]*?)\]/);
  assert.ok(filesMatch, 'nie znaleziono listy FILES w make_release_zip.py');
  const files = [...filesMatch[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
  for (const f of files) {
    const content = f === 'arkszept.js'
      ? `// ${PKG} v${version} | 01-01-2020\nvar EXT_VERSION  = '${version}';\nvar EXT_DATE     = '01-01-2020';\n`
      : `dummy ${f}`;
    fs.writeFileSync(path.join(src, PKG, f), content);
  }
  const r = spawnSync(
    'python3',
    [path.join(root, 'scripts', 'make_release_zip.py'), src, version],
    { encoding: 'utf8' }
  );
  return { status: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

test('D7: pusty releases/ konczy sie bledem (deploy pustego dist/ niedopuszczalny)', () => {
  const root = makeFixture([]);
  const r = runBuild(root);
  assert.notEqual(r.status, 0, 'pusty releases/ musi dac exit != 0, jest: ' + r.status);
});

test('D5: zip bez wersji w nazwie jest glosno POMINIETY, nie po cichu [0,0,0]', () => {
  const root = makeFixture([PKG + '.zip', PKG + '_1_0_9.zip']);
  const r = runBuild(root);
  const log = r.stdout + r.stderr;
  assert.ok(log.includes('POMINIETY'), 'oczekiwano logu POMINIETY, jest: ' + log);
  const index = JSON.parse(fs.readFileSync(path.join(root, 'dist', 'index.json'), 'utf8'));
  assert.equal(index.version, '1.0.9');
});

test('R2: make_release_zip odrzuca wersje nie-X.Y.Z (1.2.3.4, 1..2)', () => {
  for (const bad of ['1.2.3.4', '1..2']) {
    const root = makeFixture([]);
    const r = runMakeZip(root, bad);
    assert.notEqual(r.status, 0, 'wersja ' + bad + ' musi byc odrzucona, exit: ' + r.status);
  }
});

test('R2 kontrolnie: wersja 1.2.3 przechodzi i tworzy poprawnie nazwany zip', () => {
  const root = makeFixture([]);
  const r = runMakeZip(root, '1.2.3');
  assert.equal(r.status, 0, r.stderr);
  assert.ok(fs.existsSync(path.join(root, 'releases', PKG + '_1_2_3.zip')));
});

test('happy path: najnowszy zip + kopia pod stala nazwa + index.json z wlasciwa wersja', () => {
  const root = makeFixture([PKG + '_1_0_0.zip', PKG + '_1_0_9.zip']);
  const r = runBuild(root);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(fs.existsSync(path.join(root, 'dist', PKG + '_1_0_9.zip')));
  assert.ok(fs.existsSync(path.join(root, 'dist', PKG + '.zip')));
  const index = JSON.parse(fs.readFileSync(path.join(root, 'dist', 'index.json'), 'utf8'));
  assert.equal(index.version, '1.0.9');
  assert.equal(index.zip, PKG + '_1_0_9.zip');
});

test('deploy Pages ma trzy proby po 10 minut na synchronizacje plikow', () => {
  const workflow = fs.readFileSync(path.join(REPO, '.github', 'workflows', 'build.yml'), 'utf8');
  const steps = workflow.split(/\n      - id: /).slice(1)
    .filter((block) => block.includes('uses: actions/deploy-pages@v4'));
  assert.equal(steps.length, 3, 'trzy proby daja lacznie 30 minut mimo limitu akcji 10 minut');
  for (const step of steps) {
    assert.match(step, /timeout:\s*["']?600000["']?/, 'akcja nie przyjmuje limitu wiekszego niz 600000 ms');
  }
  assert.match(steps[0], /continue-on-error:\s*true/);
  assert.match(steps[1], /if:\s*steps\.deploy\.outcome == 'failure'/);
  assert.match(steps[1], /continue-on-error:\s*true/);
  assert.match(steps[2], /if:\s*steps\.deploy\.outcome == 'failure' && steps\.deploy_retry_1\.outcome != 'success'/);
  assert.doesNotMatch(steps[2], /continue-on-error:\s*true/, 'ostatnia nieudana proba musi zaznaczyc blad zadania');
  assert.match(workflow, /steps\.deploy_retry_2\.outputs\.page_url \|\| steps\.deploy_retry_1\.outputs\.page_url \|\| steps\.deploy\.outputs\.page_url/);
});
