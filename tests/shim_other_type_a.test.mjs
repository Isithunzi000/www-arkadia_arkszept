// Rama bledow wysylki przychodzi z gry jako gmcp_msgs type 'other'
// (udowodnione logami live 2026-12-14: 'Szepnij komu co?', 'Slucham?',
// 'Pomysl sobie [co] ?' oraz klasa 'Nie widzisz zadnego wyjscia...' —
// wszystkie jako 'other'). Od 1.7.8 'other' jest OBSERWOWANY, nie
// bramkowany: ramka leci do oryginalnego parsera bajtowo verbatim
// (klient drukuje atomicznie, klejenie per typ jak bez pluginu), a shim
// konsumuje ja tylko gdy werdykt logiki dla ktorejkolwiek linii to
// mask/replace — wtedy gag jak w dg. Logika musi kazdy wzorzec bledu
// zobaczyc (inaczej SendErrorTracker z wire.js nigdy nie zadziala).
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
// 'other' (logi 2026-12-14). Handler logiki (jak prawdziwy z
// arkszept_logic) daje mask dla kazdego z nich: ramka zjedzona,
// zero druku, zero przepustki do oryginalu.
const ERR_LINES = [
  'Szepnij komu co?',
  'Nie widzisz takiej postaci.',
  'Slucham?',
  'Wydaje sie, ze nikt cie nie uslyszal.',
  'Pomysl sobie [co] ?',
];

for (const line of ERR_LINES) {
  test(`blad wysylki jako 'other': logika widzi, gag zjada: ${line}`, () => {
    const sb = makeSandbox();
    const seen = [];
    withHandler(sb, (l) => { seen.push(l); return { action: 'mask' }; });
    sb.Gmcp.parse_option_subnegotiation(msgFrame('other', line + '\n'));
    assert.deepEqual(seen, [line], 'logika musi zobaczyc linie bledu');
    assert.equal(sb.__calls.gmcp.length, 0, 'mask = ramka zjedzona');
    assert.equal(sb.Output.buffer.length, 0, 'mask = zero druku');
  });
}

test('zwykla linia other: verbatim do oryginalu, zero druku shim', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  const f = msgFrame('other', 'Nie widzisz zadnego wyjscia prowadzacego na polnoc.\n');
  sb.Gmcp.parse_option_subnegotiation(f);
  assert.deepEqual(sb.__calls.gmcp, [f], 'pass = ramka verbatim do oryginalu');
  assert.equal(sb.Output.buffer.length, 0, 'drukuje klient, nie shim');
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
  assert.equal(sb.__calls.gmcp.length, 0, 'replace = ramka zjedzona');
  assert.equal(sb.Output.buffer.length, 1);
  assert.equal(sb.Output.buffer[0].text, 'odszyfrowane\n');
  assert.equal(sb.Output.buffer[0].type, 'other');
});

test('granica: room.long spuszcza hold other i przechodzi do oryginalu', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  const f1 = msgFrame('other', 'wiszace_other');
  const f2 = msgFrame('room.long', 'Opis.\n');
  sb.Gmcp.parse_option_subnegotiation(f1);
  assert.equal(sb.__calls.gmcp.length, 0, 'urwany koniec czeka w holdzie');
  sb.Gmcp.parse_option_subnegotiation(f2);
  assert.deepEqual(sb.__calls.gmcp, [f1, f2],
    'hold puszczony przed room.long, obie ramki do oryginalu w kolejnosci');
  assert.equal(sb.Output.buffer.length, 0, 'zero druku od shim');
  assert.equal(sb.__arkszept_shim.otherHoldCount(), 0, 'hold opróżniony');
});

test('granica: prompt spuszcza hold other', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  const f1 = msgFrame('other', 'wiszace_o');
  const f2 = msgFrame('prompt', '>');
  sb.Gmcp.parse_option_subnegotiation(f1);
  sb.Gmcp.parse_option_subnegotiation(f2);
  assert.deepEqual(sb.__calls.gmcp, [f1, f2], 'hold + prompt do oryginalu');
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
  assert.equal(sb.__calls.gmcp.length, 3, 'zero gatingu poza comm');
  assert.equal(sb.Output.buffer.length, 0, 'zero druku za nie-gated');
});

test('other bez handlera: fail-open od razu, zero buforowania', () => {
  const sb = makeSandbox();
  const f = msgFrame('other', 'Szepnij komu co?\n');
  sb.Gmcp.parse_option_subnegotiation(f);
  assert.deepEqual(sb.__calls.gmcp, [f], 'bez logiki ramka przechodzi');
  assert.equal(sb.Output.buffer.length, 0);
  assert.equal(sb.__arkszept_shim.preModuleCount(), 0, 'other nigdy nie laduje bufora pre-module');
});

test('akumulacja: mid-line split ramki other sklejone przed werdyktem', () => {
  const sb = makeSandbox();
  const seen = [];
  withHandler(sb, (l) => { seen.push(l); return { action: 'mask' }; });
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'Szepnij '));
  assert.equal(sb.__calls.gmcp.length, 0, 'fragment bez \\n czeka w holdzie');
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'komu co?\n'));
  assert.deepEqual(seen, ['Szepnij komu co?'], 'werdykt po linii sklejonej z holdu');
  assert.equal(sb.__calls.gmcp.length, 0, 'obie ramki zjedzone');
});
