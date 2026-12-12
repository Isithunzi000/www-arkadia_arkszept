// Straznik manifestu Firefox (MV3) dla arkadia_arkszept (node:test, zero deps).
// Manifest zrodlowy musi zawierac browser_specific_settings.gecko z:
// - id w formacie emailowym (wymog AMO przy podpisywaniu MV3),
// - update_url (HTTPS) wskazujacym updates.json publikowany na Pages,
// - strict_min_version >= 128.0 (wygasniecie certyfikatu roota FF w marcu 2025),
// - data_collection_permissions.required zawierajacym "none" (wymog AMO od 2025-11).
// Chrome ignoruje nieznane klucze manifestu, wiec jeden manifest obsluguje oba swiaty.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const MANIFEST = path.join(REPO, 'src', 'arkadia_arkszept', 'manifest.json');
const PKG = 'arkadia_arkszept';

const man = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));

test('FF manifest: browser_specific_settings.gecko istnieje i ma komplet pol', () => {
  const g = man.browser_specific_settings && man.browser_specific_settings.gecko;
  assert.ok(g, 'brak browser_specific_settings.gecko w manifest.json');

  assert.ok(g.id, 'brak gecko.id');
  assert.match(g.id, /^[^@\s]+@[^@\s]+$/, 'gecko.id ma byc w formacie emailowym: ' + g.id);

  assert.ok(g.update_url, 'brak gecko.update_url');
  assert.match(g.update_url, /^https:\/\//, 'update_url musi byc HTTPS: ' + g.update_url);
  assert.ok(g.update_url.includes('isithunzi000.github.io'),
    'update_url ma wskazywac Pages: ' + g.update_url);
  assert.ok(g.update_url.endsWith('/updates.json'),
    'update_url ma konczyc sie na /updates.json: ' + g.update_url);

  assert.ok(g.strict_min_version, 'brak gecko.strict_min_version');
  const [maj, min] = g.strict_min_version.split('.').map(Number);
  assert.ok(maj > 128 || (maj === 128 && (min || 0) >= 0),
    'strict_min_version >= 128.0 (root cert), jest: ' + g.strict_min_version);

  assert.ok(g.data_collection_permissions, 'brak gecko.data_collection_permissions (AMO od 2025-11)');
  assert.ok(Array.isArray(g.data_collection_permissions.required),
    'data_collection_permissions.required ma byc tablica');
  assert.ok(g.data_collection_permissions.required.includes('none'),
    'required ma zawierac "none" (plugin nic nie zbiera)');
});

test('FF manifest: update_url spojny z pakietem i nazwa repo', () => {
  const g = man.browser_specific_settings.gecko;
  assert.ok(g.update_url.includes(PKG),
    'update_url powinien zawierac nazwe pakietu: ' + g.update_url);
  assert.ok(g.id.startsWith(PKG + '@'),
    'gecko.id powinien zaczynac sie od nazwy pakietu: ' + g.id);
});
