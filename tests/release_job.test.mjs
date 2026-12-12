// GitHub Release per wersja: tag vX.Y.Z + assety (wersjonowane + plynace),
// idempotentny (istniejacy release z zgodnymi digestami = no-op, niezgodnosc
// = glosny blad). XPI z Pages, zawsze ze weryfikacja sha256 wzgledem
// updates.json — zadnego assetu z niezweryfikowana trescia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const yml = readFileSync(join(ROOT, '.github', 'workflows', 'build.yml'), 'utf8');

// Blok joba: od "  <nazwa>:" do nastepnego joba (2 spacje wciecia) lub EOF.
function jobBlock(name) {
  const start = yml.indexOf(`\n  ${name}:\n`);
  if (start === -1) return '';
  const rest = yml.slice(start + 1);
  const next = rest.slice(rest.indexOf('\n') + 1).search(/^  \S|^[^\s#]/m);
  return next === -1 ? rest : rest.slice(0, rest.indexOf('\n') + 1 + next);
}

const release = jobBlock('release');
const PKG = 'arkadia_arkszept';

test('job release istnieje w build.yml', () => {
  assert.ok(release, 'brak joba release');
});

test('release: needs zawiera meta i deploy (po udanym publikowaniu)', () => {
  assert.match(release, /needs:\s*\[[^\]]*meta[^\]]*deploy[^\]]*\]|needs:\s*meta[\s\S]*?needs:\s*deploy/,
    'release musi czekac na meta (wersja) i deploy (Pages swiezy)');
  assert.match(release, /needs:\s*\[?[^\]]*\bmeta\b/, 'needs: meta');
  assert.match(release, /needs:\s*\[[^\]]*\bdeploy\b|needs:\s*\[?[^\]]*\bdeploy\b/, 'needs: deploy');
});

test('release: uprawnienia contents: write (gh release create)', () => {
  assert.match(release, /contents:\s*write/, 'job potrzebuje contents: write');
});

test('release: tag vX.Y.Z z wersji z releases/', () => {
  assert.match(release, /TAG[:=]\s*v/, 'tag z prefiksem v');
  assert.match(release, /gh release create "\$TAG"|gh release create \$TAG/, 'gh release create z TAG');
});

test('release: 4 assety — zip i xpi, wersjonowane i plynace', () => {
  const verZip = new RegExp(`${PKG}[_:]\\$\\{US\\}\\.zip|${PKG}_\\$\\{\\{ steps\\.v\\.outputs\\.us \\}\\}\\.zip`);
  const verXpi = new RegExp(`${PKG}[_:]\\$\\{US\\}\\.xpi|${PKG}_\\$\\{\\{ steps\\.v\\.outputs\\.us \\}\\}\\.xpi`);
  assert.match(release, verZip, 'wersjonowany zip');
  assert.match(release, verXpi, 'wersjonowany xpi');
  assert.ok(release.includes(`${PKG}.zip`), 'plynacy zip');
  assert.ok(release.includes(`${PKG}.xpi`), 'plynacy xpi');
});

test('release: XPI ze Pages ze weryfikacja sha256 wzgledem updates.json', () => {
  assert.match(release, /updates\.json/, 'porownanie z updates.json');
  assert.match(release, /sha256sum/, 'weryfikacja sha256');
  assert.match(release, /cb=\$\{GITHUB_RUN_ID\}/, 'cache-buster przy pobieraniu z Pages');
  assert.match(release, /HASH.*=.*EXPECTED|test "\$HASH" = "\$EXPECTED"/s, 'twarde odrzucenie niezgodnego sha256');
});

test('release: idempotentnosc — istniejacy release zgodny = no-op', () => {
  assert.match(release, /gh release view "\$TAG"|gh release view \$TAG/, 'sprawdzenie istnienia release przed create');
  assert.match(release, /gh release view[\s\S]*gh release create/, 'view PRZED create');
  assert.match(release, /nic do roboty|bez zmian/, 'sciezka no-op');
});

test('release: niezgodnosc digestow istniejacego release = glosny blad', () => {
  assert.match(release, /inny sha256|niezgodny sha256|BLAD: asset/, 'niezgodnosc digestow = BLAD');
  assert.match(release, /exit 1/, 'twarde zakonczenie bledem');
});
