// Rama bledow wysylki przychodzi z gry jako gmcp_msgs type 'other'
// (udowodnione logami live 2026-12-14: 'Szepnij komu co?', 'Slucham?',
// 'Pomysl sobie [co] ?' oraz klasa 'Nie widzisz zadnego wyjscia...' —
// wszystkie jako 'other'). Wariant A: 'other' wchodzi do pelnego
// pipeline'u shim jak 'comm' (parytet 1:1 z dg — triggery dg odpalaja na
// kazdej linii). Shim bramkuje 'other' tak samo jak 'comm': werdykt
// pass = druk do Output.buffer jako 'other', mask = zjedzona,
// replace = podmiana; oryginalny parser klienta ramki nie dostaje.
// Linie NIE-gated ('room.long', 'system' itd.) nadal przechodza
// nietkniete, a ich nadejscie spuszcza tail 'other' (granica paczki).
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

// Wszystkie piec wzorcow bledow wysylki — na zywym drucie klasa
// 'other' (logi 2026-12-14). Handler logiki musi kazda zobaczyc,
// inaczej SendErrorTracker z wire.js nigdy nie zadziala na www.
const ERR_LINES = [
  'Szepnij komu co?',
  'Nie widzisz takiej postaci.',
  'Slucham?',
  'Wydaje sie, ze nikt cie nie uslyszal.',
  'Pomysl sobie [co] ?',
];

for (const line of ERR_LINES) {
  test(`blad wysylki jako 'other' trafia do logiki: ${line}`, () => {
    const sb = makeSandbox();
    const seen = [];
    withHandler(sb, (l) => { seen.push(l); return { action: 'pass' }; });
    sb.Gmcp.parse_option_subnegotiation(msgFrame('other', line + '\n'));
    assert.deepEqual(seen, [line], 'logika musi zobaczyc linie bledu');
    assert.equal(sb.__calls.gmcp.length, 0, 'bramkowane: oryginal nie dostaje ramki');
    assert.equal(sb.Output.buffer.length, 1);
    assert.equal(sb.Output.buffer[0].type, 'other', 'druk zachowuje typ ramki');
    assert.equal(sb.Output.buffer[0].text, line + '\n');
  });
}

test('zwykla linia other: pass do outputu z typem other', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'Nie widzisz zadnego wyjscia prowadzacego na polnoc.\n'));
  assert.equal(sb.__calls.gmcp.length, 0);
  assert.equal(sb.Output.buffer.length, 1);
  assert.equal(sb.Output.buffer[0].type, 'other');
});

test('werdykt mask na other zjada linie (parytet z gag dg)', () => {
  const sb = makeSandbox();
  withHandler(sb, () => ({ action: 'mask' }));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'szyfrogram na obcej ramce\n'));
  assert.equal(sb.__calls.gmcp.length, 0);
  assert.equal(sb.Output.buffer.length, 0, 'mask = brak druku');
});

test('werdykt replace na other podmienia tresc', () => {
  const sb = makeSandbox();
  withHandler(sb, () => ({ action: 'replace', text: 'odszyfrowane' }));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'szyfrogram\n'));
  assert.equal(sb.Output.buffer.length, 1);
  assert.equal(sb.Output.buffer[0].text, 'odszyfrowane\n');
  assert.equal(sb.Output.buffer[0].type, 'other');
});

test('granica: room.long spuszcza tail other i przechodzi do oryginalu', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'wiszace_other'));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('room.long', 'Opis.\n'));
  const lines = [...sb.__arkszept_shim.drainLines()];
  assert.ok(lines.includes('wiszace_other'), 'tail other dostarczony po zmianie typu');
  assert.equal(sb.__calls.gmcp.length, 1, 'room.long do oryginalu');
});

test('granica: prompt spuszcza tail other', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'wiszace_o'));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('prompt', '>'));
  const lines = [...sb.__arkszept_shim.drainLines()];
  assert.ok(lines.includes('wiszace_o'), 'prompt spuszcza tail other');
  assert.equal(sb.__calls.gmcp.length, 1, 'prompt do oryginalu');
});

test('granica: other spuszcza tail comm (symetria typow)', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'wiszace_c'));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'linia bledu\n'));
  const lines = [...sb.__arkszept_shim.drainLines()];
  assert.ok(lines.includes('wiszace_c'), 'tail comm dostarczony przy ramce other');
  assert.ok(lines.includes('linia bledu'), 'other przetworzone');
});

test('inne typy (system, emotes) nadal przechodza nietkniete', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  for (const t of ['system', 'emotes', 'room.exits']) {
    sb.Gmcp.parse_option_subnegotiation(msgFrame(t, 'tekst\n'));
  }
  assert.equal(sb.__calls.gmcp.length, 3, 'zero gatingu poza comm/other');
  assert.equal(sb.Output.buffer.length, 0, 'zero druku za nie-gated');
});

test('other bez handlera: bufor pre-module, fail-open', () => {
  const sb = makeSandbox();
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'Szepnij komu co?\n'));
  assert.equal(sb.__calls.gmcp.length, 0, 'bramkowane nawet bez logiki');
  assert.equal(sb.__arkszept_shim.preModuleCount(), 1, 'ramka w buforze pre-module');
  withHandler(sb, PASS);
  const lines = [...sb.__arkszept_shim.drainLines()];
  assert.deepEqual(lines, ['Szepnij komu co?'], 'replay po wstaniu logiki');
});

test('akumulacja: mid-line split ramki other sklejone w jedna linie', () => {
  const sb = makeSandbox();
  const seen = [];
  withHandler(sb, (l) => { seen.push(l); return { action: 'pass' }; });
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'Szepnij '));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'komu co?\n'));
  assert.deepEqual(seen, ['Szepnij komu co?'], 'tail per type, sklejenie po \\n');
});
