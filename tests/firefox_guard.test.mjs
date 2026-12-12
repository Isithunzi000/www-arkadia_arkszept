// Straznik zachowania na Firefoksie: checker aktualizacji (fetch index.json +
// modal) ma byc wylaczony na FF, bo Firefox aktualizuje natywnie z updates.json.
// Guard ma byc jedna funkcja isFirefox() uzyta dokladnie raz, na poczatku
// bloku update-check. Logika Chrome (modal) ma pozostac nietknieta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SRC = fs.readFileSync(path.join(REPO, 'src', 'arkadia_arkszept', 'arkszept.js'), 'utf8');

test('FF guard: funkcja isFirefox() zdefiniowana dokladnie raz', () => {
  const defs = SRC.match(/function isFirefox\s*\(/g) || [];
  assert.equal(defs.length, 1, 'definicji isFirefox: ' + defs.length);
});

test('FF guard: update-check zaczyna sie od return dla Firefoksa', () => {
  const m = SRC.match(/setTimeout\(function \(\) \{[\s\S]{0,300}?fetch\(UPDATE_URL/);
  assert.ok(m, 'nie znaleziono bloku update-check (setTimeout + fetch UPDATE_URL)');
  const block = m[0];
  assert.ok(/if \(isFirefox\(\)\) return;/.test(block),
    'blok update-check nie ma guardu isFirefox() przed fetch');
});

test('FF guard: modal i pobieranie zipa pozostaja dla Chrome', () => {
  assert.ok(SRC.includes('showUpdateNotification'), 'brakuje modala aktualizacji (Chrome)');
  assert.ok(SRC.includes('UPDATE_URL'), 'brakuje UPDATE_URL');
});
