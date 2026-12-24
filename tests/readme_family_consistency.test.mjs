// Straznik spojnosci README z rodzina ArkSzept (node:test, bez zaleznosci).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
const manifest = JSON.parse(readFileSync(
  join(ROOT, 'src/arkadia_arkszept/manifest.json'), 'utf8'));

const EXPECTED_H2 = [
  '## Moduły', '## Możliwości IoS', '## Możliwości VoS',
  '## Użycie w skrócie', '## Instalacja', '## Komendy',
  '## Aktualizacja', '## Wymagania', '## Licencje',
];

test('README rodziny: dokladnie 9 naglowkow H2 w tej samej kolejnosci', () => {
  const heads = readme.split('\n').filter((l) => l.startsWith('## '));
  assert.deepEqual(heads, EXPECTED_H2);
});

test('README rodziny: blok cytatu z dokladnym opisem manifestu', () => {
  assert.ok(readme.includes(`\n> ${manifest.description}\n`));
});

test('README rodziny: aktualna zgodnosc klientow (bez W przyszlosci Mudlet)', () => {
  assert.ok(readme.includes(
    'Klient nie ma znaczenia — może być oficjalny WWW, Dargoth lub Mudlet.'));
  assert.ok(!readme.includes('W przyszłości również Mudlet'));
});

test('README rodziny: kompletny skrot licencji z AVIF na koncu pliku', () => {
  const lic = readme.split('## Licencje')[1];
  assert.ok(!lic.includes('\n## '));
  for (const n of ['AGPL-3.0', 'Codec2 (LGPL-2.1)', 'libopus (BSD-3-Clause)',
                   'libavif (BSD-2-Clause)', '@jsquash', 'Apache-2.0',
                   'Emscripten (MIT)', 'THIRD-PARTY-NOTICES.md']) {
    assert.ok(lic.includes(n), `brak w Licencjach: ${n}`);
  }
});

test('README rodziny: wspolne zwroty interfejsu i formatow', () => {
  assert.ok(readme.includes('Okno: alias `/arkszept`.'));
  assert.ok(readme.includes('przez wtyczkę'));
});
