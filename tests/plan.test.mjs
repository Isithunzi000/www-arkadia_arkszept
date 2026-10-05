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

// Fala W5 (2026-10-04, krok W5.0): zasieg fali glosowek zablokowany
// w planie przed jakimkolwiek kodem pluginu. Decyzje 2026-10-04:
// kontrakt deps.audio, PTT + voice bind portowane w W5.3 (pelna
// parzystosc, nie odroczone), prod-adapter jako osobny krok W5.6.
test('W5: krokowanie fali zapisane w planie', () => {
  assert.ok(
    plan.includes('W5.1') && plan.includes('W5.7'),
    'plan musi rozpisywac fale W5 na kroki W5.1..W5.7 (domkniecie w W5.0)'
  );
  assert.ok(
    plan.includes('deps.audio'),
    'kontrakt adaptera audio (getUserMedia/MediaRecorder/AudioContext przez deps z main.js) pinezkowany w planie'
  );
  assert.ok(
    /granica: logika|logika = .*autoplay|kolejka autoplay/i.test(plan),
    'granica logika/panel/adapter: logika = kolejka autoplay + tor szyfrowany, panel = render, adapter tylko w main.js'
  );
});

test('W5: decyzje zablokowane (PTT/bind w W5.3, prod-adapter w W5.6)', () => {
  assert.ok(
    /PTT.*voice bind|voice bind.*PTT/.test(plan),
    'PTT i voice bind portowane w W5.3 (pelna parzystosc z rp, decyzja 2026-10-04)'
  );
  assert.ok(
    plan.includes('W5.6'),
    'twin produkcyjnego adaptera audio jako osobny krok koncowy W5.6'
  );
  assert.ok(
    plan.includes('voicePending'),
    'placeholder voicePending (W2) zastepowany decode+odtwarzaniem w W5.2'
  );
});

test('W5: ryzyko 6 (Web Audio w content script MAIN world) w sekcji 7', () => {
  assert.ok(
    /Web Audio/.test(plan) && /world MAIN/.test(plan),
    'getUserMedia/autoplay policy w world MAIN musi byc wpisane jako ryzyko z mitigacja (smoke test w W5.4)'
  );
  assert.ok(
    /arkadia\.rpg\.pl/.test(plan),
    'ryzyko musi wskazywac origin strony jako kontekst uprawnien'
  );
});

// Fala W6 (2026-10-05, krok W6.0): zasieg fali obrazkow zablokowany
// w planie przed jakimkolwiek kodem pluginu. Decyzje 2026-10-05:
// kontrakt deps.ios (jak deps.audio w W5), gray toggle A3 i zoom
// z klonem URL (audyt W9) portowane razem, nie odraczane; twin
// produkcyjnego adaptera jako osobny krok koncowy W6.6.
test('W6: krokowanie fali zapisane w planie', () => {
  assert.ok(
    plan.includes('W6.1') && plan.includes('W6.7'),
    'plan musi rozpisywac fale W6 na kroki W6.1..W6.7 (domkniecie w W6.0)'
  );
  assert.ok(
    plan.includes('deps.ios'),
    'kontrakt adaptera obrazowego (decodeImage/encodeImage/createImageUrl przez deps z main.js) pinezkowany w planie'
  );
  assert.ok(
    /imagePending/.test(plan),
    'placeholder imagePending (W2) zastepowany pelnym wpisem obrazu w W6.2'
  );
});

test('W6: decyzje zablokowane (gray toggle A3 + zoom W9 w W6.3, prod-adapter w W6.6)', () => {
  assert.ok(
    /gray|skal[ai] szaro/.test(plan),
    'toggle grayscale (A3, LS per postac) portowany w W6.3, nie odroczony'
  );
  assert.ok(
    /klon(em)? (URL|blob)/.test(plan.replace(/\s+/g, ' ')),
    'zoom overlay z klonem blob URL (audyt W9) portowany w W6.3, nie odroczony'
  );
  assert.ok(
    plan.includes('W6.6'),
    'twin produkcyjnego adaptera obrazowego jako osobny krok koncowy W6.6'
  );
  assert.ok(
    /revoke/.test(plan),
    'revoke URL-e (teardown A5) w wipe/TTL/sweep pinezkowane w planie'
  );
});

test('W6: ryzyko (canvas/createImageBitmap w MAIN world) w sekcji 7', () => {
  assert.ok(
    /createImageBitmap|canvas 2d/.test(plan) && /world MAIN/.test(plan),
    'canvas/createImageBitmap w kontekscie origin strony musi byc wpisane jako ryzyko z mitigacja (smoke w W6.4)'
  );
  assert.ok(
    /warmup WASM|init\(\)/.test(plan),
    'asynchroniczny start WASM AVIF (warmup w init, jak spare keys) pinezkowany'
  );
});


// Fala W7 (2026-10-05, krok W7.0): zasieg fali TTL/wipe/timed/reakcje/delete
// zablokowany w planie przed jakimkolwiek kodem pluginu. Decyzje 2026-10-05:
// revealTimed + placeholder countdown (F9) portowane razem (logika W7.1,
// panel W7.2), nie odraczane; picker reakcji razem z wierszem reakcji
// (C3) w W7.2; tombstone + epoch guard fp8 z doDeleteRemote w W7.1.
test('W7: krokowanie fali zapisane w planie', () => {
  assert.ok(
    plan.includes('W7.1') && plan.includes('W7.4'),
    'plan musi rozpisywac fale W7 na kroki W7.1..W7.4 (domkniecie w W7.0)'
  );
  assert.ok(
    /revealTimed|odslonieci|odsłonięci/.test(plan),
    'revealTimed (F9, expiresAt dopiero przy odsłonięciu) pinezkowany w planie'
  );
  assert.ok(
    /tombstone/.test(plan) && /(epoch guard|fp8|epok)/.test(plan),
    'tombstone + epoch guard fp8 dla zdalnego kasowania (F10) pinezkowane'
  );
  assert.ok(
    /reakcj/.test(plan),
    'reakcje (ramka REACTION 0x07, picker + wiersz C3) pinezkowane w planie'
  );
  assert.ok(
    /TEXT_TIMED|timed text/.test(plan),
    'timed text (TEXT_TIMED 0x05) pinezkowany w planie'
  );
});

test('W7: decyzje zablokowane (reveal razem, picker z wierszem, delete z tombstone)', () => {
  assert.ok(
    plan.includes('W7.1') && plan.includes('W7.2'),
    'reveal (logika W7.1 + panel W7.2) portowany razem, nie odroczony'
  );
  assert.ok(
    /picker reakcj|picker reakcji/.test(plan.replace(/\s+/g, ' ')),
    'picker reakcji razem z wierszem reakcji (C3) w W7.2, nie odroczony'
  );
  assert.ok(
    plan.includes('W7.3'),
    'harness www-leg (twiny TTL/timed/wipe/reakcje) jako osobny krok W7.3'
  );
});

test('W7: ryzyko (zegar klienta jako miara TTL) w sekcji 7', () => {
  assert.ok(
    /Zegar klienta jako miara TTL/.test(plan),
    'clock-skew TTL musi byc wpisany jako ryzyko 10 z mitigacja (clamp sweep, non-retroactive)'
  );
  assert.ok(
    /non-retroactive|nie działa wstecz/.test(plan),
    'mitigacja ryzyka 10: TTL non-retroactive pinezkowany'
  );
});
