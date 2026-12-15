// Straznicy README W8.2 — README release'owe musi byc zgodne z lockiem D5:
// styl README Dargotha (same fakty, bez lania wody), szkielet sekcji per
// analogia z cal/truwer/treningi, wyacznie roznice techniczne www vs
// Dargoth (instalacja unpacked, aktualizacja nadpisz+reloader, bootloader
// + moduly + WASM, zgodnosc drutu 1:1). Dyrektywy gracza wpinane twardo:
// zero notek prywatnych (port rp), zero wulgaryzmow (slowa skladane z
// kodow znakowych — same nie laduja w repo), zero tokenow.
// RED przed W8.2: stub README ma 2 linijki — pada wszystko procz testow
// negatywnych (notek prywatnych/tokenow/wulgaryzmow w stube nie ma).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
const lower = readme.toLowerCase();

// 2026-12-15: wlaściciel przepisal README na wspolny szablon z wersja
// Dargotha — sekcje „Znane ograniczenia" i „Dla maintenera" znikaja
// na jego wyrazne polecenie (zakres: oba repa).
test('R1: komplet sekcji (4 naglowki)', () => {
  for (const s of ['## Instalacja', '## Aktualizacja', '## Użycie w skrócie',
                   '## Licencje']) {
    assert.ok(readme.includes(s), `brak sekcji: ${s}`);
  }
});

test('R2: linki Pages wskazuja stale aliasy zipa i xpi (najnowsza wersja)', () => {
  const links = readme.match(/https:\/\/isithunzi000\.github\.io\/www-arkadia_arkszept\/[^\s)\]]+/g) || [];
  assert.ok(links.length >= 2, `za malo linkow Pages (${links.length})`);
  assert.ok(links.some(l => l.includes('arkadia_arkszept.zip')),
    'brak stalego aliasu zipa: arkadia_arkszept.zip');
  assert.ok(links.some(l => l.includes('arkadia_arkszept.xpi')),
    'brak stalego aliasu xpi: arkadia_arkszept.xpi');
  for (const l of links) {
    assert.ok(l.includes('arkadia_arkszept.zip') || l.includes('arkadia_arkszept.xpi'),
      `link nie wskazuje stalego aliasu (zip lub xpi): ${l}`);
  }
});

test('R3: instalacja i aktualizacja — sciezka Chrome unpacked (tryb deweloperski, wczytaj rozpakowany, reload ↺)', () => {
  assert.ok(readme.includes('chrome://extensions/'), 'brak chrome://extensions/');
  assert.ok(/tryb deweloperski/i.test(readme), 'brak Tryb deweloperski');
  assert.ok(/wczytaj rozpakowany/i.test(readme), 'brak Wczytaj rozpakowany');
  assert.ok(readme.includes('↺'), 'brak ↺ w instrukcji aktualizacji');
  assert.ok(/tego samego folderu/i.test(readme), 'aktualizacja: brak nadpisania tego samego folderu');
});

test('R4: powiadomienie o aktualizacji — rozszerzenie samo sprawdza wersje', () => {
  assert.ok(/samo sprawdza|sprawdza dostępność/i.test(readme),
    'brak wzmianki o auto-sprawdzaniu aktualizacji (mechanizm Pages index.json)');
});

// Szablon 2026-12-15 niesie komunikat gracza „klient nie ma znaczenia"
// zamiast technicznej notki o zgodnosci drutu (notki maintenera wylecialy).
test('R5: alias /arkszept, kodeki WASM i neutralnosc klienta', () => {
  assert.ok(/[Kk]lient nie ma znaczenia/.test(readme),
    'brak komunikatu o neutralnosci klienta');
  assert.ok(readme.includes('/arkszept'), 'brak aliasu /arkszept');
  assert.ok(/WASM|wasm/.test(readme), 'brak wzmianki o kodekach WASM');
});

// R6 (marker 123ABD w „Znanych ograniczeniach") wykasowane 2026-12-15
// razem z sekcja — na wyrazne polecenie wlaściciela.

// 2026-12-15: Licencje stoja na SAMYM KONCU readme (dyrektywa ownera) —
// lookahead musi dopuszczac rowniez koniec pliku, nie tylko kolejna sekcje.
test('R7: licencje — AGPL-3.0 + THIRD-PARTY-NOTICES.md w sekcji Licencje', () => {
  const m = readme.match(/## Licencje([\s\S]*?)(?=\n## |$(?![\s\S]))/);
  assert.ok(m, 'brak sekcji Licencje');
  assert.ok(m[1].includes('AGPL-3.0'), 'Licencje: brak AGPL-3.0');
  assert.ok(m[1].includes('THIRD-PARTY-NOTICES.md'), 'Licencje: brak THIRD-PARTY-NOTICES.md');
});

test('R8: zero notek prywatnych (port rp test_publication.py)', () => {
  for (const bad of ['prywatne', 'private', 'collaborator', 'zalogowania']) {
    assert.ok(!lower.includes(bad), `README zawiera notke prywatnosci: ${bad}`);
  }
});

test('R9: zero wulgaryzmow (slowa skladane z kodow — nie trafiaja do repo)', () => {
  // Kody znakowe = dyrektywa gracza „zero wulgaryzmow w repo" obejmuje
  // tez pliki testow; listy wulgaryzmow literalnie by ja lamaly.
  const WORDS = [
    [107, 117, 114, 119, 97],
    [99, 104, 117, 106],
    [112, 105, 101, 114, 100, 111, 108],
    [106, 101, 98, 97, 110, 121],
    [115, 107, 117, 114, 119, 121, 115, 121, 110],
  ].map((codes) => String.fromCharCode(...codes));
  for (const w of WORDS) {
    assert.ok(!lower.includes(w), `README zawiera wulgaryzm`);
  }
});

test('R10: zero tokenow / danych wrazliwych', () => {
  assert.ok(!readme.includes('github_pat_'), 'README zawiera wzorzec PAT!');
  assert.ok(!/[0-9a-f]{40}/.test(readme.replace(/[0-9a-f]{64}/g, '')),
    'README zawiera ciag wygladajacy na 40-znakowy token');
});
