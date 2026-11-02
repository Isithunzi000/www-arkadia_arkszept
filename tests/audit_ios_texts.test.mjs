// Strażnicy tekstów IoS (W6.7) — przegląd pinezek obrazowych z pythona
// (rp test_ui.py: toolbar/gate IoS, U7a interlock, U7c tooltipy, W1 img-cd,
// plus brzmienia podglądu z rp index.ts L6925+) i ich port na www. Dwie
// grupy:
//  A. pinezki tekstowe pinujące brzmienia UI www (audyt tekstów rp:
//     żargon wyparty z user-facing, jedno brzmienie per komunikat;
//     rozjazdy nazewnicze odnotowane w komentarzach, jak w W5.7),
//  B. pinezki domknięcia fali W6 w PLAN.md + trackerze (red→green:
//     grupa B pada na planie sprzed zamknięcia fali).
// Jedna korekta kodu w tym kroku (precedens: checkbox W4 doklejony w
// W5.7): aria-label przycisku obrazu — www miał samo emoji 🖼 bez
// etykiety (luka dostępności). fala W15: "Dodaj obraz" zamiast rp-
// wzorcowego "Wyślij obraz" — dostępna nazwa nie może zawierać
// "Wyślij" (kolizja getByRole w e2e, kompozer 07). RED: A5 pada na
// panelu sprzed korekty.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src', 'arkadia_arkszept');
const panel = readFileSync(join(SRC, 'arkszept_panel.js'), 'utf8');
const logic = readFileSync(join(SRC, 'arkszept_logic.js'), 'utf8');
const plan = readFileSync(join(ROOT, 'PLAN.md'), 'utf8');

// --- A. pinezki tekstowe IoS (port przeglądu z pythona) ---

test('A1: bramka IoS — komplet powodów odmowy 1:1 z rp + cooldown M:SS', () => {
  // rp renderImgGate: te same cztery powody + odliczanie na ikonie.
  // www pinezkuje brzmienia z renderImgGate (panel L1041+)
  for (const s of [
    'Obrazy — sparuj najpierw',
    'Rozmówca ma starszą wersję pluginu bez obrazów — sparujcie się ponownie po aktualizacji',
    'Obrazy wymagają szyfrowania — włącz „Szyfruj szepty”',
    'Przez telepatię: max 2 linie',
    'Kolejny obraz za ',
  ]) {
    assert.ok(panel.includes(s), `brak powodu bramki IoS w panelu: ${s}`);
  }
  // rp L6772 format odliczania M:SS padStart — ten sam w www
  assert.ok(
    panel.includes('Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0")'),
    'format odliczania cooldownu M:SS jak w rp'
  );
});

test('A2: statusy błędów IoS w logice — po ludzku, 1:1 z rp', () => {
  // rp iosProcessBytes/sendIosPreview: identyczne brzmienia (rp L6808+
  // i L7032+); www je portowała w W6.1 — strażnik pinezkuje na stałe
  for (const s of [
    'Format nieobsługiwany — nie da się zdekodować obrazu',
    'Błąd kompresji obrazu',
    'Obraz jest za duży — nie mieści się w limicie nawet po kompresji',
    'Kolejny obraz możesz wysłać po zakończeniu odliczania',
    'Obraz z podpisem przekracza limit ',
    ' — zmniejsz obraz lub usuń podpis',
  ]) {
    assert.ok(logic.includes(s), `brak statusu IoS w logice: ${s}`);
  }
});

test('A3: limit wiadomości (I1) — jedno brzmienie błędu w obu ścieżkach', () => {
  // rp L1360 (dispatchInner, gałąź image przy przekroczeniu 6 linii)
  assert.ok(
    logic.includes('Obraz nie dotarł — przekroczono limit wiadomości'),
    'komunikat I1 1:1 z rp'
  );
});

test('A4: podgląd obrazu — nagłówek i anuluj 1:1 z rp; rozjazdy odnotowane', () => {
  // rp L7212/L7297 — nagłówek i tooltip anulowania identyczne
  assert.ok(panel.includes('Obraz — podgląd'), 'nagłówek podglądu IoS');
  assert.ok(panel.includes('Porzuć obraz'), 'tooltip anulowania podglądu IoS');
  assert.ok(panel.includes('/100 B'), 'licznik bajtów podpisu jak w rp');
  // W19: rozjazdy 1-4 wyrównane — podgląd IoS 1:1 z rp renderIosPreview
  // (L7205-7307): meta z estymatą iosEta, label podpisu, gray, alt,
  // odbiorcy, nota multicast, title wysyłki, status anulowania
  // fala B4: meta przez imagePreviewLabel (jedno źródło brzmień w obu
  // klientach); final po kontrakcie "N linii, ~X s · AVIF · W×H · jakość Q"
  assert.ok(
    panel.includes('imagePreviewLabel(preview, preview.lines, iosEta(preview.lines))'),
    'meta IoS przez imagePreviewLabel (kontrakt B4)'
  );
  assert.ok(
    panel.includes('function iosEta(lines)'),
    'iosEta portowane 1:1 rp L7157-7159 (~0.65 s/linia)'
  );
  assert.ok(
    panel.includes('capLabel.textContent = "Podpis (opcjonalny):"'),
    'label podpisu 1:1 rp L7248-7250 (nie placeholder)'
  );
  assert.ok(
    panel.includes('Wyślij w skali szarości (mniej linii)'),
    'toggle gray 1:1 rp L7245'
  );
  assert.ok(
    panel.includes('img.alt = "Podgląd obrazu po kompresji"'),
    'alt podglądu 1:1 rp L7221'
  );
  assert.ok(
    panel.includes('rec.textContent = "Do: " + c.name'),
    'odbiorcy 1:1 rp L7277'
  );
  assert.ok(
    panel.includes('Obrazy wysyłasz zawsze do jednej osoby — do bieżącego kontaktu'),
    'nota multicast 1:1 rp L7283 (tylko mcMode picked)'
  );
  assert.ok(
    panel.includes('"Wyślij obraz do rozmówcy"'),
    'title wysyłki 1:1 rp L7289'
  );
  assert.ok(
    panel.includes('setStatus("Obraz anulowany", "info")'),
    'anulowanie = status 1:1 rp L7300'
  );
});

test('A5: aria-label przycisku obrazu (U7c) — korekta zaległości z W6.3', () => {
  // rp L7297-7299: imgBtn ma aria-label (przycisk to ikona bez tekstu).
  // www po W6.3 miała samo emoji 🖼 — luka czytelna dla czytników ekranu.
  // W22: 1:1 z dg L7581 — "Wyślij obraz" (wynalazek "Dodaj obraz" z W15
  // wyparty; kolizję getByRole name-substring z panelClick('Wyślij')
  // rozwiązuje exact:true w adapterze e2e, nie zmiana tekstu).
  const m = panel.match(/imgBtn\.setAttribute\("aria-label",\s*"([^"]+)"\)/);
  assert.ok(m, 'imgBtn musi mieć aria-label (ikona bez tekstu)');
  assert.equal(m[1], 'Wyślij obraz', 'aria-label 1:1 z dg L7581 (W22)');
});

test('A6: brak starych tooltipów i żargonu IoS (rp U7c)', () => {
  // rp test_ui.py TestU7c: wyparte stare toolpitety; ta sama lista po
  // stronie www (gałąź obrazowa)
  for (const gone of ['"Obrazy (IoS)"', '"Załącz obraz"', '"Nagraj obraz"', 'IoS) — wyślij']) {
    assert.ok(!panel.includes(gone), `stary tooltip do usunięcia: ${gone}`);
  }
  assert.ok(!logic.includes('budżet tieru'), "żargon 'budżet tieru' w UI logiki");
});

test('A7: jedno brzmienie — "pluginu" jak w manifestie i reszcie tekstów', () => {
  // rp test_starsza_wersja (A6 w strażnikach W5.7) dotyczy też gate IoS
  assert.ok(!panel.includes('starszej wersji wtyczki'), "UI używa 'pluginu' jak manifest");
  assert.ok(
    panel.includes('Rozmówca ma starszą wersję pluginu bez obrazów'),
    'brzmienie gate caps IoS spójne z resztą UI'
  );
});

test('A8: odliczanie na ikonie img-cd (W1) — rozjazd CSS odnotowany', () => {
  // rp test_ui.py W1: .arkszept-img-cd position:absolute w tool-btn z
  // position:relative (kotwica do przycisku, nie do popupu). www:
  // .img-cd display:block w przepływie — inne zakotwiczenie, działa
  // (smoke W6.4 na żywej stronie OK); odnotowane, bez korekty w tym
  // kroku (zmiana CSS = ryzyko regresji wizualnej poza zakresem audytu)
  assert.ok(panel.includes('imgCd.className = "img-cd"'), 'licznik cooldownu na ikonie obrazu');
  assert.ok(panel.includes('.img-cd {'), 'reguła .img-cd istnieje');
});

// --- B. domknięcie fali W6 (red→green: pada na planie sprzed W6.7) ---

test('B1: tracker — W6 zielone światło odnotowane', () => {
  assert.ok(
    plan.includes('- [x] W6 IoS (zielone światło: 2026-10-05'),
    'tracker: fala W6 ma być odhaczona ze światłem 2026-10-05'
  );
});

test('B2: sekcja W6 w PLAN ma Done z domknięciem W6.7', () => {
  const i = plan.indexOf('### W6 — IoS');
  assert.ok(i >= 0, 'sekcja W6 istnieje');
  const j = plan.indexOf('### W7', i);
  const sec = plan.slice(i, j > 0 ? j : undefined);
  assert.ok(sec.includes('- Done:'), 'sekcja W6 ma linię Done');
  assert.ok(sec.includes('W6.7'), 'Done W6 odwołuje się do kroku zamykającego W6.7');
  assert.ok(sec.includes('450'), 'Done W6 pinezkuje pełny zielony zestaw (450 testów)');
});
