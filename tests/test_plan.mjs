// Strażnik planu portu — pinezkuje fakty potwierdzone dowodem kodowym
// 2026-10-03 (grupowanie ramek GMCP). Guardy tekstowe na PLAN.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const plan = readFileSync(join(ROOT, 'PLAN.md'), 'utf8');

test('ryzyko grupowania GMCP zamknięte, nie otwarte', () => {
  assert.ok(
    !plan.includes('wymaga weryfikacji na żywej grze w W1'),
    'ryzyko 3 nie może być nadal otwarte na grze — domknięte kodem'
  );
  assert.ok(
    plan.includes('ZAMKNIĘTE'),
    'plan musi stanowczo zamykać ryzyko grupowania ramek'
  );
});

test('wymóg akumulacji per type do nowej linii w shimie', () => {
  assert.ok(
    plan.includes('akumulacja per `type`'),
    'shim www musi sam sklebiać ramki per type (Dargoth robił to za pluginem)'
  );
  assert.ok(
    plan.includes('flushMessageBuffer'),
    'plan musi odwoływać się do semantyki flushMessageBuffer Dargotha'
  );
  assert.ok(
    plan.includes('mid-line split'),
    'mid-line split (marker rozcięty między ramkami) musi być wprost w planie'
  );
});

test('typ comm = szept/telepatia wg spec serwerowej forum t=740', () => {
  assert.ok(
    plan.includes('szept i telepatia = `comm`'),
    'typ gmcp_msgs dla szeptu/telepatii udokumentowany serwerowo'
  );
  assert.ok(
    plan.includes('t=740'),
    'plan musi cytować źródło (oficjalny wątek forum o GMCP)'
  );
});

test('publiczne źródło klienta Dargoth pinezkowane w planie', () => {
  assert.ok(
    plan.includes('Delwing/arkadia-web-client-extension'),
    'źródło klienta Dargoth zweryfikowane 2026-10-03'
  );
});

test('ANSI: strip przed matchem, kolor whisper po dekrypcji', () => {
  assert.ok(
    /strip ANSI/i.test(plan),
    'hook musi stripować ANSI przed szukaniem markera'
  );
  assert.ok(
    plan.includes('whisper'),
    'kolor whisper z Char.Colors musi wracać na odszyfrowany tekst'
  );
});
