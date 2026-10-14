// Strażnicy tekstów głosowych (W5.7) — przegląd pinezek VoS z pythona
// (rp test_ui.py: tooltips, U6a/U6b, powody odmowy, anti-żargon) i ich
// port na www. Dwie grupy:
//  A. pinezki tekstowe pinujące brzmienia UI www 1:1 z rp (audyt
//     tekstów rp 2026-09-20: żargon wyparty z user-facing, jedno
//     brzmienie per komunikat),
//  B. pinezki domknięcia fali W5 w PLAN.md + trackerze (red→green:
//     grupa B pada na planie sprzed zamknięcia fali).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src', 'arkadia_arkszept');
const panel = readFileSync(join(SRC, 'arkszept_panel.js'), 'utf8');
const logic = readFileSync(join(SRC, 'arkszept_logic.js'), 'utf8');
const vos = readFileSync(join(SRC, 'vos.js'), 'utf8');
const plan = readFileSync(join(ROOT, 'PLAN.md'), 'utf8');

// --- A. pinezki tekstowe VoS (port przeglądu z pythona) ---

test('A1: tooltip mikrofonu — sparuj najpierw / nagrywanie / peer bez głosu', () => {
  // rp test_mic_tooltips: trzy stany tooltipu mic w kompozerze
  for (const s of [
    'Wiadomości głosowe — sparuj najpierw',
    'Wiadomość głosowa — nagrywanie',
    'Rozmówca ma starszą wersję pluginu bez głosu — sparujcie się ponownie po aktualizacji',
  ]) {
    assert.ok(panel.includes(s), `brak tooltipu VoS w panelu: ${s}`);
  }
});

test('A2: wyciszenie per kontakt — ikona (U7b) i tooltip autoplay 1:1 z rp', () => {
  // rp test_muted_section: sekcja ustawień wyparta przez ikonę w wierszu;
  // W28: rozjazd wyparty — www używa swIcon(speaker/speaker-off) 1:1 z rp,
  // brzmienie tooltipu identyczne
  assert.ok(panel.includes('mute-toggle'), 'brak ikony wyciszenia w wierszu kontaktu');
  assert.ok(panel.includes('speaker-off') && panel.includes('speaker'), 'www: SVG speaker-off/speaker 1:1 z rp (W28)');
  assert.ok(!panel.includes('🔇') && !panel.includes('🔊'), 'zero emoji-głośnika po porcie W28');
  assert.ok(
    panel.includes('Automatyczne odtwarzanie wiadomości głosowych od '),
    'brak tooltipu autoplay per kontakt'
  );
  assert.ok(!panel.includes('arkszept-muted-list'), 'resztka sekcji U6a (rp też zakazuje)');
  assert.ok(!panel.includes('"Wycisz głos"'), 'resztka pozycji menu U4b (rp też zakazuje)');
});

test('A3: bind nagrywania (U6b) — komplet jak w rp, własny nasłuch', () => {
  // rp test_voice_bind: sekcja binda + key-capture + własny nasłuch
  // (NIE współdzielony slot klienta); www: onDocKeydown zamiast
  // onRootKeydown (dokument zamiast roota — rozjazd odnotowany)
  for (const s of [
    'Bind nagrywania',
    'Ustaw bind',
    'Wyczyść bind',
    'bindCapturing',
    'onDocKeydown',
  ]) {
    assert.ok(panel.includes(s), `brak elementu binda: ${s}`);
  }
  assert.ok(logic.includes('arkszept.voice_bind'), 'klucz LS binda globalny, jak w rp');
  assert.ok(!panel.includes('api.bind.set'), 'bind nie może zajmować współdzielonego slotu klienta');
});

test('A4: powody odmowy VoS po ludzku, bez żargonu tierów', () => {
  // rp test_powod_vos_bez_zargonu: 'budżet tieru' to żargon wewnętrzny;
  // komunikat wysyłki 1:1 z rp ("limicie linii"). "budżecie" w planie
  // wariantów (vos.js) to pole struktury planu — zgoda 1:1 z rp,
  // pina osobny test vos-tier.
  assert.ok(
    logic.includes('nagranie nie mieści się w limicie linii'),
    'powód niepowodzenia VoS po ludzku (jak w rp)'
  );
  assert.ok(!logic.includes('przekroczono budżet tieru'), "żargon 'budżet tieru' w UI logiki");
});

test('A5: tooltip odsłuchu bez żargonu bitstreamu', () => {
  // rp test_tooltip_odslechu_bez_zargonu
  assert.ok(
    panel.includes('Odsłuch zdekodowanej wiadomości — dokładnie to usłyszy odbiorca'),
    'tooltip odsłuchu VoS po ludzku'
  );
  assert.ok(!panel.includes('zdekodowanego bitstreamu'), "'bitstream' to żargon, nie tooltip");
});

test('A6: jedno brzmienie komunikatu o starszej wersji rozmówcy', () => {
  // rp test_starsza_wersja: 'pluginu' jak w manifestie i reszcie tekstów;
  // twarda cesura (ramki PAIR bez caps) = spójny komunikat 1:1
  assert.ok(!logic.includes('starszej wersji wtyczki'), "UI używa 'pluginu' jak manifest i reszta tekstów");
  assert.ok(
    logic.includes('starszej wersji pluginu ArkSzept — zaktualizujcie go oboje'),
    'spójny komunikat o wersji rozmówcy (twarda cesura v1 pkt. 0)'
  );
});

test('A7: VoS w kapsach (U5/W5/W6/W7) — bit3 legacy wycięty jak w rp', () => {
  // rp test_caps: OUR_CAPS = 0x37 (VoS+IoS+AVIF+reakcje+diet, bez bit3)
  assert.ok(logic.includes('OUR_CAPS = 0x37'), 'www ogłasza te same kapsy co rp 4.0.2');
  assert.ok(!logic.includes('OUR_CAPS = 0x3f'), 'bit3 (legacy WebM) ma być wycięty');
});

test('A8: pauza (caesura) — notka o ramkach PAIR bez caps', () => {
  // rp test_caesura_notice
  assert.ok(logic.includes('starszej wersji'), 'brak notki o ramkach PAIR bez caps (twarda cesura)');
});

// --- B. domknięcie fali W5 (red→green: pada na planie sprzed W5.7) ---

test('B1: tracker — W5 zielone światło odnotowane', () => {
  assert.ok(
    plan.includes('- [x] W5 głosówki (zielone światło: 2026-10-04'),
    'tracker: fala W5 ma być odhaczona ze światłem 2026-10-04'
  );
});

test('B2: tracker — W4 odhaczone (korekta zaległości z zamknięcia W4)', () => {
  // W4 krok 7 zamknął falę w kodzie i PLAN, ale checkbox trackera
  // nie został przestawiony — korekta w tym samym commicie co W5.7
  assert.ok(
    plan.includes('- [x] W4 echo resolution + kontrolki (zielone światło: 2026-10-04'),
    'tracker: W4 zamknięte 2026-10-04 (korekta zaległości)'
  );
});

test('B3: sekcja W5 w PLAN ma Done z domknięciem W5.7', () => {
  const i = plan.indexOf('### W5 — głosówki');
  assert.ok(i >= 0, 'sekcja W5 istnieje');
  const j = plan.indexOf('### W6', i);
  const sec = plan.slice(i, j > 0 ? j : undefined);
  assert.ok(sec.includes('- Done:'), 'sekcja W5 ma linię Done');
  assert.ok(sec.includes('W5.7'), 'Done W5 odwołuje się do kroku zamykającego W5.7');
  assert.ok(sec.includes('404'), 'Done W5 pinezkuje pełny zielony zestaw (404 testów)');
});
