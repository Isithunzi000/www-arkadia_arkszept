// Strażnik planu fali W8 (W8.0, plan-lock). Pinezkuje, że sekcja W8 w
// PLAN.md jest zablokowanym planem fali: krokowanie W8.1-W8.3, decyzje
// D1-D5, rejestr ryzyk i data zielonego światła w trackerze. Plan-lock
// idzie w JEDNYM commicie z tym strażnikiem (RED udowodniony lokalnie
// na planie sprzed locku — sekcja W8 była 4-linijkowym szkicem).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const plan = readFileSync(join(ROOT, 'PLAN.md'), 'utf8');

// Sekcja W8 = od nagłówka do następnego nagłówka ## (dowolnego poziomu
// sekcji nadrzędnej) — wycinamy, żeby pinezki nie łapały tekstu spoza fali.
const m = plan.match(/### W8[^\n]*\n([\s\S]*?)(?=\n## )/);
assert.ok(m, 'PLAN.md: brak sekcji ### W8');
const w8 = m[1];

test('W8.0: krokowanie W8.1/W8.2/W8.3 zapisane w sekcji W8', () => {
  for (const k of ['W8.1', 'W8.2', 'W8.3']) {
    assert.ok(w8.includes(k), `sekcja W8 bez kroku ${k}`);
  }
});

test('W8.0: D1 — dystrybucja przez Pages, bez GitHub Release, per analogia', () => {
  assert.ok(w8.includes('bez GitHub Release'), 'brak decyzji D1 o rezygnacji z GitHub Release');
  assert.ok(w8.includes('per analogia'), 'brak uzasadnienia per analogia (cal/truwer/treningi)');
  assert.ok(w8.includes('Pages'), 'brak wzmianki o GitHub Pages jako kanale dystrybucji');
});

test('W8.0: dyrektywa README — styl Dargotha, różnice wyłącznie techniczne', () => {
  assert.ok(w8.includes('README'), 'sekcja W8 nie wspomina README');
  assert.ok(w8.includes('Dargoth'), 'sekcja W8 nie kotwiczy stylu README do README Dargotha');
  assert.ok(/różnice techniczne/i.test(w8), 'brak zasady: wyłącznie różnice techniczne');
});

test('W8.0: decyzje D2 (notices do src), D3 (prawdziwy zip), D5 (README) zapisane', () => {
  assert.ok(w8.includes('D2'), 'brak decyzji D2 (THIRD-PARTY-NOTICES.md do src/arkadia_arkszept/)');
  assert.ok(w8.includes('D3'), 'brak decyzji D3 (prawdziwy zip 1.0.0 zamiast 3-plikowego stuba)');
  assert.ok(w8.includes('D5'), 'brak decyzji D5 (kształt README)');
});

test('W8.0: rejestr ryzyk R1-R3+ w sekcji W8', () => {
  assert.ok(w8.includes('Ryzyka'), 'brak rejestru ryzyk');
  for (const r of ['R1', 'R2', 'R3']) {
    // format locku: pogrubione "**R1**:" albo gołe "R1:"
    assert.ok(
      w8.includes('**' + r + '**') || w8.includes(r + ':'),
      `brak ryzyka ${r}`,
    );
  }
});

test('W8.0: zip-stub na żywo w Pages odnotowany jako zagrożenie do naprawy w W8.1', () => {
  assert.ok(/stub/i.test(w8), 'brak wzmianki o 3-plikowym zip-stubie');
  assert.ok(/2026-10-03/.test(w8), 'brak daty wykrycia (index.json Pages z 2026-10-03)');
});

test('W8.3: tracker — W8 domknięte (checkbox [x] + Done w sekcji)', () => {
  assert.match(
    plan,
    /- \[x\] W8 release 1\.0\.0 \(zielone światło: 2026-10-06, domknięcie fali z W8\.3\)/,
    'tracker: W8 ma być domknięte [x] z datą i krokiem domknięcia',
  );
  assert.match(
    plan,
    /### W8[^\n]*\n[\s\S]*?Done: release 1\.0\.0 opublikowany[\s\S]*?(?=\n## )/,
    'sekcja W8: brak linii Done z podsumowaniem publikacji',
  );
  // krokowanie i decyzje locku zostają w sekcji jako historia fali
  assert.ok(w8.includes('W8.1') && w8.includes('W8.3'), 'sekcja W8: krokowanie zniknęło');
});
