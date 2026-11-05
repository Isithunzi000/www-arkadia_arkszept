// Strażnik fala D (port tests/test_ctrl_send_error.py rp 4.0.2): atrybucja
// błędów gry per akcja kontrolna. Gra zwraca błąd ("Szepnij komu co?")
// asynchronicznie linią bez adresata — heurystyka okna SEND_ERROR_WINDOW_MS
// przypisywałaby go ostatniej wysyłce tekstu. Każda akcja kontrolna ustawia
// lastSentRef.ctrl; handleSendError rozstrzyga status dedykowany, bez
// dotknięcia wpisów. DELETE 1:1 potwierdzane echem: wpis znika dopiero
// w onDelivered kind "del".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = readFileSync(join(ROOT, 'src/arkadia_arkszept/arkszept_logic.js'), 'utf8');

function fnBody(name) {
  const m = SRC.match(new RegExp('function ' + name + '\\([^)]*\\)[^{]*\\{'));
  if (!m) return '';
  const start = m.index;
  let depth = 0;
  for (let i = m.index + m[0].length - 1; i < SRC.length; i++) {
    if (SRC[i] === '{') depth++;
    else if (SRC[i] === '}') {
      depth--;
      if (depth === 0) return SRC.slice(start, i + 1);
    }
  }
  return '';
}

test('fala D: wszystkie akcje kontrolne ustawiają ctrl w lastSentRef', () => {
  for (const ctrl of ['"del"', '"del-leg"', '"wipe"', '"unpair"', '"pair-offer"', '"pair-accept"', '"pair-reject"', '"reset"', '"react"']) {
    assert.ok(SRC.includes('ctrl: ' + ctrl),
      `akcja kontrolna bez ctrl ${ctrl} w lastSentRef`);
  }
});

test('fala D: CTRL_ERROR_MSGS kompletne + gałąź ctrl w handleSendError', () => {
  const i = SRC.indexOf('const CTRL_ERROR_MSGS');
  assert.ok(i >= 0, 'brak CTRL_ERROR_MSGS');
  const decl = SRC.slice(i, i + 500);
  for (const frag of ['Niedoręczono usunięcie do ', 'Niedoręczono wyczyszczenie do ',
    'Niedoręczono usunięcie parowania do ',
    'Niedoręczono żądanie naprawy do ', 'Niedoręczono reakcję do ']) {
    assert.ok(decl.includes(frag), `CTRL_ERROR_MSGS bez „${frag}”`);
  }
  assert.ok(SRC.includes('if (ctrl && CTRL_ERROR_MSGS[ctrl])'),
    'handleSendError bez gałęzi ctrl');
});

test('bramki form akcji kontrolnych zgodne z transportem (nośnik kontaktu)', () => {
  // Akcje kontrolne docierają do rozmówcy nośnikiem kontaktu — bramka
  // form musi wymagać form tego samego nośnika co transport ramki.
  // Parowanie pozostaje wymuszone szeptem (osoba na lokacji).
  for (const [name, arg, what] of [
    ['unpair', 'c', 'usunięcie parowania'],
    ['repair', 'c', 'naprawa szyfrowania'],
    ['wipe', 'c', 'wyczyszczenie rozmowy'],
    ['deleteRemote', 'c', 'usunięcie wiadomości'],
    ['mcDeleteLeg', 'rc', 'usunięcie wiadomości'],
  ]) {
    const body = fnBody(name);
    assert.notEqual(body, '', `brak ${name}`);
    assert.ok(body.includes(`gateForms(${arg}, bearerOf(${arg}), "${what}")`),
      `${name}: bramka form nie zgodna z transportem (oczekiwano bearerOf(${arg}) dla „${what}”)`);
    assert.ok(!body.includes(`gateForms(${arg}, "szept"`),
      `${name}: bramka sztywno na szept, a transport nośnikiem kontaktu`);
  }
  for (const [name, what] of [
    ['pair', 'parowanie'],
    ['accept', 'parowanie'],
    ['reject', 'odrzucenie oferty'],
  ]) {
    const body = fnBody(name);
    assert.notEqual(body, '', `brak ${name}`);
    assert.ok(body.includes(`gateForms(c, "szept", "${what}")`),
      `${name}: parowanie ma być wymuszone szeptem`);
  }
});

test('fala D: deleteRemote nie kasuje optymistycznie (potwierdzenie echem)', () => {
  const body = fnBody('deleteRemote');
  assert.notEqual(body, '', 'brak deleteRemote');
  assert.ok(body.includes('kind: "del"', ), 'deleteRemote nie rejestruje echa kind del');
  assert.ok(body.includes('deletingEntries'), 'deleteRemote bez guardu jednego kasowania w locie');
  assert.ok(body.includes('ctrl: "del"'), 'deleteRemote bez ctrl w lastSentRef');
  assert.ok(!body.includes('removeEntry('),
    'deleteRemote kasuje optymistycznie przed echem');
});

test('fala D: onDelivered kind del kasuje wpis; onTimeout zwalnia oczekiwanie', () => {
  const i = SRC.indexOf('meta.kind === "del"');
  assert.ok(i >= 0, 'brak gałęzi del w controlEcho');
  assert.ok(SRC.slice(i, i + 400).includes('removeEntry('),
    'onDelivered kind del nie kasuje wpisu');
  // kotwica na gałęzi del (nie na ogólnej gałęzi !meta — ta nie zawiera resolve)
  const i2 = SRC.indexOf('(meta.contactName || "?") + " (brak potwierdzenia z serwera)"');
  assert.ok(i2 >= 0, 'brak timeoutu kontrolki del');
  assert.ok(SRC.slice(i2, i2 + 300).includes('resolve(false)'),
    'onTimeout kind del nie zwalnia oczekiwania');
});
