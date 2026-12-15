// Strażnik W8 fala C (port częściowy z rp @ 4.0.2/6f9d75e, tests/test_w8_fala_c.py).
// W4 obejmuje: F-3 (writeVint eksportowany + guard rozmiaru) oraz wymóg CI
// node --test na wszystkich *.test.mjs. Asercje głosowe F-6/F-10
// (sendVosPreview/planMulticastVariants) dotyczą modułów VoS portowanych
// w fali W5 — ich port przypisany do W5 razem z kodem.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WEBM = readFileSync(join(ROOT, 'src/arkadia_arkszept/webm.js'), 'utf8');
const YML = readFileSync(join(ROOT, '.github/workflows/tests.yml'), 'utf8');

test('F-3: writeVint eksportowany i odrzuca n <= 0 (ebml: rozmiar >= 1)', () => {
  const i = WEBM.indexOf('export function writeVint');
  assert.ok(i >= 0, 'writeVint nieeksportowany z webm.js');
  assert.ok(WEBM.includes('ASK_WEBM_VINT_SIZE'), 'writeVint bez komunikatu błędu');
  assert.ok(WEBM.slice(i, i + 300).includes('throw'),
    'writeVint bez throw na niepoprawnym rozmiarze');
});

test('CI: node --test obejmuje wszystkie pliki *.test.mjs', () => {
  assert.ok(YML.includes('node --test tests/*.test.mjs'),
    'CI node:test ograniczony do podzbioru plików');
});
