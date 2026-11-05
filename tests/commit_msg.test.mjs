// Straznik komunikatow commitow (2026-11-05) — ta sama konwencja co repo
// arkadia-dargoth-arkszept (tests/test_commit_msg.py). Jedna lista reguł
// dla wszystkich repozytoriów projektu:
// - wylacznie ASCII (bez diakrytykow),
// - krotka pierwsza linia (max 100 znakow),
// - zero zargonu wewnetrznego: fala, RED/GREEN, HUNT, lustro, interop,
//   mirror, e2e, dg, www, harness, spec, numery runow, kody fal
//   (W37, M10, B4-3c, 7K-B1, 7J/A3), identyfikatory commitow, camelCase.
// Dowod RED: komunikaty historyczne odrzucane. GREEN: wzorce poprawne.
// Test COMMIT_MSG odpala sie tylko w CI (env z github.event.head_commit.message).
import test from 'node:test';
import assert from 'node:assert/strict';

const MAX_FIRST_LINE = 100;
const WORDS = ['fala', 'red', 'green', 'hunt', 'lustro', 'interop', 'mirror',
  'e2e', 'dg', 'www', 'harness', 'spec'];
const PATTERNS = WORDS.map((w) => [new RegExp('\\b' + w + '\\b', 'i'), "slowo '" + w + "'"]).concat([
  [/\brun\s+\d{4,}\b/i, 'numer runu'],
  [/\bW\d{1,3}\b/, 'kod fali W..'],
  [/\bM\d{1,3}\b/, 'kod fali M..'],
  [/\bB\d{1,3}\b/, 'kod fali B..'],
  [/\b\d[A-Z]-[A-Z]\d\b/, 'kod typu 7K-B1'],
  [/\b\d[A-Z]\/[A-Z]\d\b/, 'kod typu 7J/A3'],
  [/@\s*[0-9a-f]{7,}\b/, 'identyfikator commita'],
  [/\b[a-z]{2,}[A-Z]\w*\b/, 'nazwa techniczna camelCase'],
]);

export function validateCommitMsg(msg) {
  const errors = [];
  if (!msg || !msg.trim()) return ['pusty komunikat'];
  const first = msg.split('\n')[0];
  if (first.length > MAX_FIRST_LINE) {
    errors.push(`pierwsza linia za dluga: ${first.length} > ${MAX_FIRST_LINE}`);
  }
  const nonAscii = [...new Set([...msg].filter((ch) => ch.charCodeAt(0) > 127))].sort();
  if (nonAscii.length) errors.push('znaki spoza ASCII: ' + nonAscii.slice(0, 10).join(''));
  for (const [rx, label] of PATTERNS) {
    if (rx.test(msg)) errors.push('zargon: ' + label);
  }
  return errors;
}

const BAD = [
  // komunikaty historyczne z tego repo (dane, nie wzorzec)
  'fala B6: fix podpisu na prowizorce (1.5.16)',
  'B5: maszyna stanow ios_state pamieta cel przeliczania szarosci',
  'Release 1.5.13 - fala B4: maszyna stanow podgladu obrazu',
  'B4-4: maszyna stanow podgladu obrazu (ios_state.js) - GREEN, lustro 1:1 dg',
  'B4-1 RED: testy maszyny stanow podgladu obrazu (ios_state)',
  '7K-B1: www 1.5.12 - prowizorka WebP rung-0, ravif w Web Workerze, adaptacyjna drabinka',
  '1.5.10: odzysk portu diety (dg 4.0.19) + stany posrednie enkodu (port dg 4.0.21)',
  '1.5.11: watchdog startu capture (www=webkit interop) + release 1.5.11',
  'fala 1.5.9 / FAZA F: release 1.5.9 (zgodnosc dg 4.0.19)',
  'Release WWW 1.5.8',
  'Complete WWW visual parity',
  'c8f68204 5e971795 e2e: deterministyczna obserwacja stanow posrednich (mutacja, nie poll)',
  'W36: voice-file 01c - czekamy na NOWY wpis historii zamiast vacuous .first()',
];

const GOOD = [
  'test: straznik komunikatow commitow',
  'fix: status sukcesu po udanym usunieciu u odbiorcy',
  'release: ArkSzept v1.5.17',
  'docs: korekta komentarzy o identyfikatorach ramek kasowania',
];

test('historyczne komunikaty sa odrzucane (RED)', () => {
  for (const msg of BAD) {
    assert.ok(validateCommitMsg(msg).length > 0, 'przepuszczono zly komunikat: ' + msg);
  }
});

test('poprawne wzorce przechodza (GREEN)', () => {
  for (const msg of GOOD) {
    assert.deepEqual(validateCommitMsg(msg), [], 'odrzucono dobry komunikat: ' + msg);
  }
});

test('COMMIT_MSG z CI', { skip: process.env.COMMIT_MSG ? false : 'COMMIT_MSG nieustawione (poza CI)' }, () => {
  const errors = validateCommitMsg(process.env.COMMIT_MSG);
  assert.deepEqual(errors, [], 'komunikat commita niezgodny z konwencja: ' + errors.join('; '));
});
