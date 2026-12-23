// Obserwacja bez konsumowania dla typu 'other' (blad live 2026-12-15,
// Firefox 1.7.7): ramki 'other' MUSZA leciec do oryginalnego parsera
// klienta bajtowo verbatim — klient drukuje kazda ramke atomicznie
// (osobny div), wiec prompt pagera bez '\n' stoi w osobnym wierszu,
// a zadna para ramek nie scala sie w jeden wpis. Shim konsumuje ramke
// WYLACZNIE gdy werdykt logiki dla ktorejkolwiek linii to mask/replace
// (linie bledow gry — gag jak w dg). Druk przez shima (z terminatorami)
// zostaje wylacznie jako fallback dla takiej ramki. Typ 'comm': bramkowany
// jak dotychczas, bez zmian.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = readFileSync(join(ROOT, 'src', 'arkadia_arkszept', 'arkszept.js'), 'utf8');

const IAC_SB = '\xff\xfa';
const IAC_SE = '\xff\xf0';
const GMCP = '\xc9';

function frame(pkg, payloadObj) {
  const body = GMCP + pkg + (payloadObj ? ' ' + JSON.stringify(payloadObj) : '');
  return IAC_SB + body + IAC_SE;
}
function msgFrame(type, text) {
  return frame('gmcp_msgs', { type, text: Buffer.from(text, 'utf8').toString('base64') });
}

function makeSandbox(opts = {}) {
  const calls = { input: [], gmcp: [], clientSend: [], output: [] };
  const sb = {
    console,
    setTimeout: () => 0,
    clearTimeout: () => {},
    fetch: () => Promise.resolve({ json: () => Promise.resolve({}) }),
    atob: (s) => Buffer.from(s, 'base64').toString('utf8'),
    btoa: (s) => Buffer.from(s, 'utf8').toString('base64'),
    document: {
      getElementById: () => null,
      addEventListener: () => {},
      createElement: () => ({ style: {}, setAttribute: () => {}, appendChild: () => {} }),
      body: { appendChild: () => {} },
    },
    Input: {
      send: (cmd) => { calls.input.push(cmd); return 'input-ok:' + cmd; },
    },
    Gmcp: {
      parse_option_subnegotiation: (match) => { calls.gmcp.push(match); return 'gmcp-ok'; },
    },
    Output: { buffer: [], send: (html, type) => { calls.output.push([html, type]); } },
    Client: { send: (s) => { calls.clientSend.push(s); return true; }, options: { echo: true } },
    window: {},
  };
  sb.window = sb;
  for (const k of Object.keys(opts)) {
    if (opts[k] === null) delete sb[k];
    else sb[k] = opts[k];
  }
  sb.__calls = calls;
  vm.createContext(sb);
  vm.runInContext(SRC, sb);
  return sb;
}

function withHandler(sb, fn) {
  sb.__arkszept_on_line__ = fn;
  sb.__arkszept_shim.setLineHandler(fn);
}

const PASS = () => ({ action: 'pass' });
const PAGER = '[linia 40 - ENTER by przejsc dalej, q by przerwac, ? by uzyskac pomoc]';

// O1: zwykla ramka other = przepustka do oryginalnego parsera; shim NIC
// nie pushuje do Output.buffer (drukuje klient, nie shim).
test('O1: other pass - ramka do oryginalu, zero druku od shim', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  const f = msgFrame('other', 'Zwykla linia gry.\n');
  sb.Gmcp.parse_option_subnegotiation(f);
  assert.deepEqual(sb.__calls.gmcp, [f], 'oryginalny parser dostaje ramke verbatim');
  assert.equal(sb.Output.buffer.length, 0, 'shim nie pushuje do bufora');
});

// O2: pager bez konca linii — dwie sasiednie ramki NIE scala sie; obie
// do oryginalu osobno (klient: osobne wpisy = osobne wiersze).
test('O2: pager bez \\n: ramki nie scalone, obie do oryginalu', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  const f1 = msgFrame('other', PAGER);
  const f2 = msgFrame('other', PAGER);
  sb.Gmcp.parse_option_subnegotiation(f1);
  sb.Gmcp.parse_option_subnegotiation(f2);
  assert.deepEqual(sb.__calls.gmcp, [f1, f2], 'kazda ramka osobno do oryginalu');
  assert.equal(sb.Output.buffer.length, 0, 'zero druku od shim');
});

// O3: linia bledu gry = werdykt mask — ramka zjedzona, zero druku,
// logika widzi linie (raportowanie bledow wysylki/parowania dziala).
test('O3: blad gry na other: ramka zjedzona (gag), logika widzi linie', () => {
  const sb = makeSandbox();
  const seen = [];
  withHandler(sb, (l) => { seen.push(l); return { action: 'mask' }; });
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'Szepnij komu co?\n'));
  assert.deepEqual(seen, ['Szepnij komu co?']);
  assert.equal(sb.__calls.gmcp.length, 0, 'zjedzona: oryginal nie dostaje ramki');
  assert.equal(sb.Output.buffer.length, 0, 'zero druku');
});

// O4: ramka mieszana (pass + blad) — oryginalna ramka zjedzona, pass idzie
// osobna ramka do oryginalu (wspolistnienie z lancuchem), mask bez druku.
test('O4: ramka mieszana: oryginalna zjedzona, pass do oryginalu z terminatorem, blad zjedzony', () => {
  const sb = makeSandbox();
  withHandler(sb, (l) => (l === 'Szepnij komu co?' ? { action: 'mask' } : { action: 'pass' }));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'Zwykly tekst.\nSzepnij komu co?\n'));
  assert.equal(sb.__calls.gmcp.length, 1, 'tylko pass przekazany do oryginalu');
  const m = sb.__calls.gmcp[0].substring(2, sb.__calls.gmcp[0].length - 2);
  const payload = JSON.parse(m.slice(m.indexOf(' ') + 1));
  assert.equal(payload.type, 'other');
  assert.equal(Buffer.from(payload.text, 'base64').toString('utf8'), 'Zwykly tekst.\n');
  assert.equal(sb.Output.buffer.length, 0, 'pass nie jest dublowany przez pushToOutput');
});

// O5: replace na other — ramka zjedzona, podmiana z terminatorem.
test('O5: replace na other: zjedzona, podmiana z terminatorem', () => {
  const sb = makeSandbox();
  withHandler(sb, () => ({ action: 'replace', text: 'podmienione' }));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'szyfrogram\n'));
  assert.equal(sb.__calls.gmcp.length, 0);
  assert.equal(sb.Output.buffer[0].text, 'podmienione\n');
});

// O6: comm bramkowany na wejsciu, ale czysty pass idzie dalej do oryginalu
// (przez _origGmcp), bez wlasnego druku shima.
test('O6: czysty comm pass idzie do oryginalu przez lancuch, bez druku shima', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'Ktos szepcze: czesc\n'));
  assert.equal(sb.__calls.gmcp.length, 1);
  const m = sb.__calls.gmcp[0].substring(2, sb.__calls.gmcp[0].length - 2);
  const payload = JSON.parse(m.slice(m.indexOf(' ') + 1));
  assert.equal(payload.type, 'comm');
  assert.equal(Buffer.from(payload.text, 'base64').toString('utf8'), 'Ktos szepcze: czesc\n');
  assert.equal(sb.Output.buffer.length, 0);
});

// O7: brak handlera logiki = fail-open: przepustka do oryginalu (natywny
// druk), zadnego buforowania.
test('O7: other bez handlera: przepustka do oryginalu', () => {
  const sb = makeSandbox();
  const f = msgFrame('other', 'Szepnij komu co?\n');
  sb.Gmcp.parse_option_subnegotiation(f);
  assert.deepEqual(sb.__calls.gmcp, [f], 'bez logiki ramka przechodzi');
  assert.equal(sb.Output.buffer.length, 0);
  assert.equal(sb.__arkszept_shim.preModuleCount(), 0, 'zero buforowania other');
});

// O8: blad rozciety na dwie ramki (mid-line split) — wykryty mimo splitu,
// ramki zjedzone. Werdykt skanuje linie sklejone z taila.
test('O8: blad rozciety na ramki: wykryty, zjedzony', () => {
  const sb = makeSandbox();
  const seen = [];
  withHandler(sb, (l) => { seen.push(l); return { action: 'mask' }; });
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'Szepnij '));
  assert.equal(sb.__calls.gmcp.length, 0, 'tail bez \\n: brak decyzji = brak druku shim');
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'komu co?\n'));
  assert.deepEqual(seen, ['Szepnij komu co?'], 'linia sklejona z taila trafia do logiki');
  assert.equal(sb.__calls.gmcp.length, 0, 'obie ramki zjedzone (zadna do oryginalu)');
  assert.equal(sb.Output.buffer.length, 0);
});

// O9: typy niegated (system, room.long) przechodza nietknięte — bez zmian.
test('O9: typy niegated przechodza do oryginalu', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  const f = msgFrame('system', 'komunikat\n');
  sb.Gmcp.parse_option_subnegotiation(f);
  assert.deepEqual(sb.__calls.gmcp, [f]);
});
