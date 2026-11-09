// Strażnik A1+A2 (port tests/test_pending_sends.py rp @ 4.0.2/6f9d75e):
// kluczowanie pendingSends per kontakt i namespace kontrolek.
// A1: pendingSends kluczowany "nazwa:msgId" (helper pendingKey), rozwiązywanie
//     kontaktu po dopełniaczu/miejscowniku + fallback skanem z wymogiem
//     jednoznaczności (wieloznaczność = brak rozstrzygniecia, timeout).
// A2: ramki kontrolne (register/discard/matchEcho) pod przedrostkiem "ctl:".
// Uwaga: asercja "set × 2 (sendText + sendMulticastLeg)" z rp przeniesiona
// do fali multicastu (sendMulticastLeg nie istnieje przed W4-krok 4).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = readFileSync(join(ROOT, 'src/arkadia_arkszept/arkszept_logic.js'), 'utf8');

function fnBody(name, last = false) {
  const matches = [...SRC.matchAll(new RegExp('function ' + name + '\\([^)]*\\)[^{]*\\{', 'g'))];
  if (!matches.length) return '';
  const m = last ? matches.at(-1) : matches[0];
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

test('A1: pendingKey łączy "nazwa:msgId"', () => {
  const body = fnBody('pendingKey');
  assert.notEqual(body, '', 'brak pendingKey');
  assert.ok(body.includes('":"'), 'pendingKey musi łączyć przez ":"');
});

test('A1: rejestracja tylko przez registerPendingSend z kluczem per kontakt', () => {
  const setsAll = SRC.match(/pendingSends\.set\(/g) || [];
  assert.equal(setsAll.length, 1, 'jedyny set: registerPendingSend');
  const bare = SRC.match(/pendingSends\.set\(\s*msgId/g) || [];
  assert.deepEqual(bare, [], 'pendingSends.set(msgId, ...) - klucz bez kontaktu');
  assert.ok((SRC.match(/pendingKey\(/g) || []).length >= 4,
    'pendingKey: definicja + resolvePendingKey + rejestracje');
  assert.ok(/registerPendingSend\(/.test(fnBody('sendText')),
    'sendText bez registerPendingSend');
  assert.ok(/registerPendingSend\(/.test(fnBody('sendMulticastLeg')),
    'sendMulticastLeg bez registerPendingSend');
});

test('A1: get/delete nigdy bare msgId', () => {
  assert.deepEqual(SRC.match(/pendingSends\.get\(\s*msgId/g) || [], [],
    'bare pendingSends.get(msgId)');
  assert.deepEqual(SRC.match(/pendingSends\.delete\(\s*msgId/g) || [], [],
    'bare pendingSends.delete(msgId)');
  assert.ok(/pendingKey\(/.test(fnBody('sendText')),
    'sendText bez pendingKey');
});

test('A1: findByDative po miejscowniku', () => {
  const body = fnBody('findByDative');
  assert.notEqual(body, '', 'brak findByDative');
  assert.ok(body.includes('.dative'), 'findByDative bez .dative');
});

test('A1: resolvePendingKey po przypadkach + jednoznaczny fallback', () => {
  const body = fnBody('resolvePendingKey');
  assert.notEqual(body, '', 'brak resolvePendingKey');
  assert.ok(body.includes('findByGenitive('), 'resolvePendingKey bez findByGenitive');
  assert.ok(body.includes('findByDative('), 'resolvePendingKey bez findByDative');
  assert.ok(body.includes('":" + msgId'), 'fallback skanem po sufiksie :msgId');
  assert.ok(body.includes('=== 1'), 'fallback wymaga jednoznaczności');
});

test('A1: handleEcho korzysta z resolvera', () => {
  const body = fnBody('handleEcho');
  assert.notEqual(body, '', 'brak handleEcho');
  assert.ok(body.includes('resolvePendingKey('), 'handleEcho bez resolvePendingKey');
});

test('A2: register/discard wyłącznie przez ctlKey', () => {
  const bad = SRC.match(/controlEcho\.(?:register|discard)\((?!ctlKey\()/g) || [];
  assert.deepEqual(bad, [], `wywołania bez ctlKey: ${bad}`);
});

test('A2: matchEcho wyłącznie przez ctlKey', () => {
  const bad = SRC.match(/controlEcho\.matchEcho\((?!ctlKey\()/g) || [];
  assert.deepEqual(bad, [], `matchEcho bez ctlKey: ${bad}`);
});

test('A2: kontrolka sprawdzana PRZED pendingSends', () => {
  const body = fnBody('handleEcho');
  const iCtl = body.indexOf('controlEcho.matchEcho(');
  const iPen = body.indexOf('pendingSends.get(');
  assert.ok(iCtl >= 0, 'brak matchEcho w handleEcho');
  assert.ok(iPen >= 0, 'brak pendingSends.get w handleEcho');
  assert.ok(iCtl < iPen, 'kontrolka musi być sprawdzana PRZED pendingSends');
});

test('A2: ctlKey z przedrostkiem "ctl:"', () => {
  const body = fnBody('ctlKey');
  assert.notEqual(body, '', 'brak ctlKey');
  assert.ok(body.includes('"ctl:"'), 'ctlKey bez "ctl:"');
});


test('4.5: findContactCi nie wybiera kontaktu przy niejednoznacznym mianowniku', () => {
  const body = fnBody('findContactCi', true);
  assert.notEqual(body, '', 'brak findContactCi');
  const contacts = new Map([
    ['Boria', { name: 'Boria' }],
    ['boria', { name: 'boria' }],
  ]);
  const trimEdges = (value) => value.replace(/^\s+|\s+$/g, '');
  const findContactCi = new Function('contacts', 'trimEdges', body + '\nreturn findContactCi;')(
    contacts,
    trimEdges,
  );
  assert.equal(findContactCi('BORIA'), null, 'dwa trafienia nie moga zalezec od kolejnosci Map');
});
