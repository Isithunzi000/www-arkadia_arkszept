// Dystrybucja wylacznie przez GitHub Pages — bez GitHub Release/tag.
// (Historia repo: tylko Pages + katalog releases/; XPI podpisane leci
// przez AMO na Pages, a updates.json pilnuje automatycznej aktualizacji.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const yml = readFileSync(join(ROOT, '.github', 'workflows', 'build.yml'), 'utf8');

test('build.yml: zadnych GitHub Release (gh release create)', () => {
  assert.ok(!yml.includes('gh release create'),
    'repo publiczne nie uzywaja GitHub Release — dystrybucja przez Pages');
});

test('build.yml: brak joba release', () => {
  assert.ok(!/\n  release:\n/.test(yml), 'job release nie nalezy do tego repo');
});
