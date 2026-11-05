// Strażnik kasowania echa kontrolnego przy błędzie gry + atrybucja
// resetu i reakcji (port tests/test_ctrl_discard.py ze zgodnością 1:1
// między klientami). Ramki DELETE/WIPE/UNPAIR/REACTION szyfrowane są
// w FRAME_MSG, więc msgIdOfMsgFrame daje im unikalny msgId z licznika
// sesji. Stałe "AAA" mają tylko ramki pozasesyjne (PAROWANIE, RESET_NOTIFY).
// Gdy gra odrzuca wysyłkę (handleSendError), wpis w controlEcho musi
// zostać wyrejestrowany — inaczej wisi do timeoutu 5 s. Wzorzec discard
// istniał w gałęziach pair-offer/pair-accept; ta zmiana domyka resztę
// gałęzi (symetria) i atrybucję dla resetu oraz reakcji.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = readFileSync(join(ROOT, 'src/arkadia_arkszept/arkszept_logic.js'), 'utf8');
const WIRE = readFileSync(join(ROOT, 'src/arkadia_arkszept/wire.js'), 'utf8');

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

function after(marker, length = 1400) {
  const i = SRC.indexOf(marker);
  assert.ok(i >= 0, `brak kotwicy ${marker}`);
  return SRC.slice(i, i + length);
}

// D1: reset dostaje atrybucję błędu gry
test('reset: repair() ustawia lastSentRef z ctrl reset i lastSentAt', () => {
  const body = fnBody('repair');
  assert.notEqual(body, '', 'brak repair');
  assert.ok(body.includes('lastSentRef = { contactName: c.name, ctrl: "reset" }'),
    'repair bez lastSentRef z ctrl reset');
  assert.ok(body.includes('lastSentAt = now()'), 'repair bez lastSentAt');
  assert.ok(body.includes('controlEcho.register(ctlKey("AAA"), { kind: "reset"'),
    'repair bez rejestracji echa kontrolnego');
});

// D2: discard we wszystkich gałęziach handleSendError
test('handleSendError: gałąź del-leg kasuje oczekiwanie na echo', () => {
  const body = after('if (ctrl === "del-leg")', 450);
  assert.ok(body.includes('controlEcho.discard('),
    'gałąź del-leg bez kasowania echa');
});

test('handleSendError: gałąź catch-all kasuje oczekiwanie na echo', () => {
  const body = after('if (ctrl && CTRL_ERROR_MSGS[ctrl])');
  assert.ok(body.includes('controlEcho.discard('),
    'gałąź catch-all (pair-reject/wipe/unpair/react) bez kasowania echa');
});

test('lastSentRef i akcje ustawiają msgId (ramki szyfrowane FRAME_MSG)', () => {
  for (const [name, frag] of [
    ['deleteRemote', 'msgId'],
    ['mcDeleteLeg', 'msgId'],
    ['wipe', 'msgId'],
    ['unpair', 'msgId'],
  ]) {
    const body = fnBody(name);
    assert.notEqual(body, '', `brak ${name}`);
    assert.ok(body.includes('lastSentRef'), `${name} bez lastSentRef`);
    assert.ok(body.includes('msgId'), `${name} bez msgId w lastSentRef`);
  }
  const body = fnBody('sendReaction');
  assert.notEqual(body, '', 'brak sendReaction');
  assert.ok(body.includes('ctrl: "react"'), 'sendReaction bez ctrl react');
  assert.ok(body.includes('msgId'), 'sendReaction bez msgId w lastSentRef');
  assert.ok(body.includes('lastSentAt = now()'), 'sendReaction bez lastSentAt');
});

// D6: react w tabeli komunikatów
test('CTRL_ERROR_MSGS zawiera statusy dla resetu i reakcji', () => {
  const i = SRC.indexOf('const CTRL_ERROR_MSGS');
  assert.ok(i >= 0, 'brak CTRL_ERROR_MSGS');
  const decl = SRC.slice(i, i + 800);
  assert.ok(decl.includes('"reset"'), 'CTRL_ERROR_MSGS bez statusu dla resetu');
  assert.ok(decl.includes('"react"'), 'CTRL_ERROR_MSGS bez statusu dla reakcji');
});

// D4: po udanym kasowaniu nogi multicastu ma być status sukcesu,
// nie wiszący wcześniejszy błąd. Fala B: sukces warunkowy — dopiero
// przy domkniętym wpisie grupowym albo świadomym kasowaniu pojedynczej
// nogi (announce); sukces jednej nogi nie zasłania błędu innej.
test('onDelivered mc-del-leg nadpisuje wcześniejszy błąd sukcesem', () => {
  const i = SRC.indexOf('meta.kind === "mc-del-leg"');
  assert.ok(i >= 0, 'brak gałęzi mc-del-leg w controlEcho');
  const body = SRC.slice(i, i + 800);
  assert.ok(body.includes('setStatus('), 'onDelivered mc-del-leg bez statusu sukcesu');
  assert.ok(body.includes('"success"'), 'onDelivered mc-del-leg bez statusu success');
  assert.ok(body.includes('completed || meta.announce'),
    'onDelivered mc-del-leg bez warunku pierwszeństwa błędu');
});

// D3: komentarze nieprawdziwe o stałym msgId AAA dla DELETE
test('komentarze bez nieprawdziwego stałego AAA dla ramek kasowania', () => {
  assert.ok(!SRC.includes('ramki DELETE mają msgId "AAA"'),
    'komentarz w deleteRemote nadal twierdzi o stałym AAA');
  assert.ok(!SRC.includes('ramki DELETE maja msgId "AAA"'),
    'komentarz w mcDeleteLeg nadal twierdzi o stałym AAA');
  assert.ok(!WIRE.includes('rejestruje pod msgId "AAA"'),
    'komentarz EchoTracker.discard w wire.js nadal twierdzi o stałym AAA');
});
