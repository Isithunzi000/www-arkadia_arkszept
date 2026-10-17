// Strażnicy tekstów W7 (W7.4) — przegląd pinezek z pythona (rp test_ui.py:
// F9 placeholder/countdown/statusy/CSS, F10 akcja kasowania/nagrobek,
// U6c/U7c reakcje, U7a interlock TTL) i ich port na www. Dwie grupy:
//  A. pinezki tekstowe UI www (rozjazdy odnotowane jak w W5.7/W6.7),
//  B. domknięcie fali W7 w PLAN.md + trackerze.
// Jedna korekta kodu w tym kroku (precedens W6.7): bramka interlock
// kontrolki TTL — rp (U7a, L2790-2795) wyłącza ją przy encryptOut OFF
// z powodem „Znikające wiadomości wymagają szyfrowania"; www otwierało
// menu TTL bez bramki. RED: A7 pada na panelu sprzed korekty.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src', 'arkadia_arkszept');
const panel = readFileSync(join(SRC, 'arkszept_panel.js'), 'utf8');
const logic = readFileSync(join(SRC, 'arkszept_logic.js'), 'utf8');
const wire = readFileSync(join(SRC, 'wire.js'), 'utf8');
const plan = readFileSync(join(ROOT, 'PLAN.md'), 'utf8');

// --- A. pinezki tekstowe W7 (port przeglądu z pythona) ---

test('A1: F9 placeholder — brzmienie 1:1 z rp, tytuł klikalny', () => {
  // rp test_placeholder_click_to_reveal + test_no_ttl_jargon_in_ui_strings
  assert.ok(panel.includes('Znikająca wiadomość — kliknij, aby odczytać'),
    'placeholder zamiast treści przed odsłonięciem');
  assert.ok(panel.includes('Kliknij, aby odczytać'),
    'title dymku placeholdera');
  // W28: rozjazd wyparty — www dostało swIcon 1:1 z dg (index.ts ma
  // rezerwę ikon); zegar placeholdera = swIcon("clock") + tekst po ikonie
  assert.ok(panel.includes('swIcon("clock")'), 'zegar placeholdera = swIcon(clock) 1:1 dg L3468');
  assert.ok(!panel.includes('🕐'), 'zero emoji-zegara po porcie W28');
});

test('A2: F9 countdown — „zniknie za M:SS" z zerem wiodącym (rp L3440)', () => {
  // rp test_countdown_format: padStart(2,"0") + Math.floor(s / 60) w
  // ciele formatCountdown — www portuje funkcję 1:1 (panel L41+)
  assert.ok(panel.includes('zniknie za '), 'meta odliczania');
  const i = panel.indexOf('function formatCountdown');
  assert.ok(i >= 0, 'formatCountdown w panelu');
  const body = panel.slice(i, i + 300);
  assert.ok(body.includes('padStart(2, "0")'), 'sekundy z zerem wiodącym');
  assert.ok(body.includes('Math.floor(s / 60)'), 'format M:SS');
});

test('A3: F9 statusy presetów + zakaz żargonu TTL w UI', () => {
  // rp test_status_feedback_texts + test_no_ttl_jargon_in_ui_strings
  for (const s of ['"Znikające wiadomości: "', '"Znikające wiadomości wyłączone"']) {
    assert.ok(panel.includes(s), `brak statusu TTL w panelu: ${s}`);
    assert.ok(!s.includes('TTL'), 'sam pin bez żargonu');
  }
  // „TTL" nie wolno w user-facing strings (identyfikatory TTL_PRESETS
  // itd. dozwolone — pin dotyczy komunikatów)
  const uiStrings = [...panel.matchAll(/(?:textContent|title|setStatus)\s*=\s*"([^"]*)"/g)]
    .map((m) => m[1]);
  for (const s of uiStrings) {
    assert.ok(!s.includes('TTL'), `żargon TTL w UI: ${s}`);
  }
});

test('A4: F9 CSS — placeholder dashed i klikalny (rp test_css_placeholder)', () => {
  // W31 (D5-B): ramka timed 1:1 dg na CELEJ karcie (.row.msg-timed, dg
  // L2866); .msg-timed .bubble = placeholder italic dim (dg timed-body)
  const i = panel.indexOf('.row.msg-timed');
  assert.ok(i >= 0, 'reguła msg-timed na karcie w stylach panelu (dg L2866)');
  const rule = panel.slice(i, i + 160);
  assert.ok(/dashed/.test(rule), 'przerywana ramka (odróżnienie od zwykłego)');
  assert.ok(/cursor\s*:\s*pointer/.test(rule), 'placeholder klikalny');
});

test('A5: F10 — akcja kasowania, potwierdzenie, nagrobek (rp test_delete_*)', () => {
  for (const s of [
    '"Usuń wiadomość"', // tooltip + aria (rp L3205-3206)
    '"Usuń u siebie"',
    '"Usuń u obu stron"',
    '"Usuń u wszystkich odbiorców"', // multicast (C2)
    '"Anuluj"',
    '"Zostaw wiadomość"',
  ]) {
    assert.ok(panel.includes(s), `brak etykiety F10 w panelu: ${s}`);
  }
  for (const cls of ['msg-del', 'msg-confirm', 'msg-countdown']) {
    assert.ok(panel.includes('.' + cls + ' '), `brak reguły CSS: ${cls}`);
  }
  assert.ok(logic.includes('Rozmówca usunął wiadomość'),
    'nagrobek po stronie odbiorcy (rp tombstone)');
});

test('A6: U6c/U7c reakcje — przycisk, picker, agregat, zestaw emoji', () => {
  for (const s of ['"Dodaj reakcję"', '☺', '"Reaguj: " + REACTION_EMOJIS[i]']) {
    assert.ok(panel.includes(s), `brak pinu reakcji w panelu: ${s}`);
  }
  for (const cls of ['.react-btn ', '.react-pick ', '.reactions ', '.reaction ']) {
    assert.ok(panel.includes(cls), `brak reguły CSS reakcji: ${cls.trim()}`);
  }
  assert.ok(
    wire.includes('REACTION_EMOJIS = ["👍", "👎", "❤️", "🙂", "🙁"]'),
    'zestaw 5 emoji 1:1 z rp wire.js'
  );
});

test('A7: U7a interlock — kontrolka TTL wyłączona bez szyfrowania (korekta W7.4)', () => {
  // rp test_gates (L2790-2795): TTL to metadane ramki szyfrowanej; przy
  // encryptOut OFF toggle byłby mylący (jawne wiadomości nie znikają).
  // Korekta W7.4: ttlBtn.disabled + tooltip w updateControls.
  assert.ok(
    panel.includes('Znikające wiadomości wymagają szyfrowania — włącz „Szyfruj szepty”'),
    'powód wyłączenia kontrolki TTL 1:1 z rp'
  );
  // bramka musi reagować na encryptOut (nie być stałym tekstem)
  const i = panel.indexOf('Znikające wiadomości wymagają szyfrowania');
  const ctx = panel.slice(Math.max(0, i - 400), i + 200);
  assert.ok(/encryptOut/.test(ctx), 'bramka powiązana z encryptOut (jak rp)');
});

test('A8: rozjazd countdown NAPRAWIONY (W31 D5-B) — span accent w meta 1:1 dg', () => {
  // konwencja W5.7/W6.7: rozjazd = odnotowany, nie wymuszana parzystość;
  // W31 (D5-B): rozjazd countdown (blok pod trescia) zamkniety — odliczanie
  // to span w meta jak dg L3418-3423
  assert.ok(panel.includes('rozjazd naprawiony'), 'rozjazd countdown naprawiony i odnotowany');
  assert.ok(panel.includes('meta.appendChild(cd)'), 'countdown doklejany do meta (dg)');
});

// --- B. domknięcie fali W7 w PLAN.md + trackerze ---

test('B1: tracker — W7 zamknięte datą zielonego światła', () => {
  assert.ok(
    plan.includes('- [x] W7 TTL/wipe/timed/reakcje/delete (zielone światło: 2026-10-06'),
    'tracker: [x] W7 z datą'
  );
  assert.ok(!plan.includes('- [ ] W7 '), 'brak otwartego checkboxa W7');
});

test('B2: PLAN — sekcja W7 z Done z wynikami obu repo', () => {
  const i = plan.indexOf('### W7');
  assert.ok(i >= 0, 'sekcja W7 w planie');
  const body = plan.slice(i, i + 2000);
  assert.ok(body.includes('Done:'), 'Done w sekcji W7 (konwencja W5/W6)');
  for (const s of ['W7.1', 'W7.2', 'W7.3', '476/476']) {
    assert.ok(body.includes(s), `brak w domknięciu W7: ${s}`);
  }
  assert.ok(/536\/536|harness/.test(body), 'wynik harnessu w domknięciu');
});
