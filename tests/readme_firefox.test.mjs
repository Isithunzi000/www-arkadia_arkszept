// Sekcje README: Chrome i Firefox wyraznie oznaczone; link do najnowszego
// XPI wskazuje GitHub Pages (jak zip Chrome); aktualizacja FF automatyczna.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
const PKG = 'arkszept';

// 2026-12-15: nowy szablon (wspolny z wersja Dargotha) zbiera instalacje
// pod jednym naglowkiem, a aktualizacje w jednej sekcji z podzialem
// Firefox/Chrome — straznicy dopasowane do nowej struktury.
test('README: sekcje Chrome wyraznie oznaczone', () => {
  assert.match(readme, /## Instalacja/, 'naglowek Instalacja');
  assert.match(readme, /### Chrome/, 'podsekcja Chrome');
});

test('README: sekcja Firefox z instalacja', () => {
  assert.match(readme, /### Firefox/, 'podsekcja Firefox');
  assert.match(readme, /## Aktualizacja/, 'naglowek Aktualizacja');
  assert.match(readme, /about:addons/, 'instrukcja about:addons');
  assert.match(readme, /128/, 'wymaganie FF 128+');
  assert.match(readme, /podpis/i, 'informacja o podpisie');
});

test('README: aktualizacja Firefox automatyczna przez updates.json', () => {
  assert.match(readme, /updates\.json/, 'wspomnienie updates.json');
  assert.match(readme, /automatyczn/i, 'aktualizacja opisana jako automatyczna');
});

test('README: link do XPI wskazuje GitHub Pages (jak zip Chrome)', () => {
  assert.ok(
    readme.includes(`https://isithunzi000.github.io/www-arkadia_${PKG}/arkadia_${PKG}.xpi`),
    'plywajacy link XPI na Pages z nazwa pakietu');
});
