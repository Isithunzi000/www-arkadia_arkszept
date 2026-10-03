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

// Domknięcia analizą 2026-10-03 (pełna weryfikacja w kodzie: plugin rp
// index.ts:4785-4797, TeamManager/ObjectManager Dargotha, client.min.js www):
// celowanie multicastu nie jest już "do weryfikacji w W4" — ma zapisany
// design; e2e bez prawdziwych kont jest decyzją wiążącą.
test('multicast: źródło danych domknięte designem, nie odłożone', () => {
  assert.ok(
    plan.includes('Objects.Nums') && plan.includes('Objects.Data'),
    'shim musi zbierać ramki Objects.Nums/Objects.Data (potwierdzone w client.min.js www)'
  );
  assert.ok(
    /własny stan/.test(plan),
    'shim utrzymuje własny stan team/lokacja (nie czyta Game.data klienta)'
  );
  assert.ok(
    !plan.includes('weryfikacji źródła danych w W4'),
    'multicast nie może być nadal "do weryfikacji w W4" — analiza wykonana 2026-10-03'
  );
});

test('e2e wyłącznie syntetyczne — zero prawdziwych kont', () => {
  assert.ok(
    /syntetyczn/.test(plan),
    'e2e ma być syntetyczne (mock-websocket/fake-serwer)'
  );
  assert.ok(
    /bez prawdziwych kont/.test(plan),
    'prawdziwe konta i automatyczne logowanie zabronione regulaminem gry'
  );
});

// Fala W1 (2026-10-03): shim drutu — plan musi pinezkować powierzchnię,
// która przeszła red→green w tests/shim.test.mjs (14 testów vm).
test('W1: shim drutu domknięty i pinezkowany w planie', () => {
  assert.ok(
    plan.includes('[x] W1 shim drutu'),
    'tracker: W1 musi być domknięte'
  );
  assert.ok(
    plan.includes('sendQuiet'),
    'cicha wysyłka (Client.send + CRLF, fallback Input.send) pinezkowana w planie'
  );
  assert.ok(
    plan.includes('__arkszept_shim'),
    'powierzchnia diagnostyczno-testowa shim-a pinezkowana w planie'
  );
});

// Fala W2, krok 1 (2026-10-03): moduly ESM w srodku MV3 — loader w
// skrypcie tresci + web_accessible_resources + arkszept_main.js.
test('W2 krok 1: mechanizm loadera ESM pinezkowany w planie', () => {
  assert.ok(
    plan.includes('web_accessible_resources'),
    'manifest musi udostepniac moduly stronie (WAR)'
  );
  assert.ok(
    plan.includes('arkszept_main.js'),
    'punkt wejsciowy ESM (arkszept_main.js) pinezkowany w planie'
  );
  assert.ok(
    /document\.currentScript/.test(plan),
    'fallback lokalizacji rozszerzenia (chrome.runtime niedostepny w MAIN world)'
  );
  assert.ok(
    plan.includes('CSP'),
    'brak naglowka CSP na arkadia.rpg.pl musi byc uzasadnieniem mechanizmu'
  );
});

// Fala W2, krok 3 (2026-10-03): logika pluginu + kontrakt logic<->shim.
test('W2 krok 3: kontrakt logic<->shim pinezkowany w planie', () => {
  assert.ok(
    plan.includes('arkszept_logic.js'),
    'modul logiki (transliteracja index.ts) pinezkowany w planie'
  );
  assert.ok(
    /pass.*mask.*replace|pass`\/`mask`\/`replace/.test(plan),
    'werdykty onLine: pass/mask/replace musza byc wprost w planie'
  );
  assert.ok(
    plan.includes('Output.buffer'),
    'druk werdyktow do Output.buffer (sciezka klienta www 1:1) pinezkowana'
  );
  assert.ok(
    plan.includes('fail-open'),
    'bufor pre-module bez handlera = fail-open (zero utraty tekstu gry)'
  );
});
