// Konce linii po zmianie architektury 1.7.8: 'other' juz NIE jest
// bramkowany — ramki leca do oryginalnego parsera bajtowo verbatim,
// wiec to klient (nie shim) odpowiada za klejenie wpisow per typ
// (client.min.js: cala ramka verbatim, wpis klejony gdy ostatni wpis
// tego samego typu; konce linii wypadaja wylacznie z '\n' w tresci,
// CSS pre-wrap). Shim drukuje wylacznie ramki zjedzone werdyktem
// mask/replace (fallback z terminatorami). Plik pilnuje regresji obu
// sciezek: przepustki (verbatim, bez doklejania) i fallbacku
// (terminatory przy pass/replace, mask bez druku). Comm: bramkowane
// jak dotychczas — terminary obowiazkowe (T7/T8).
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

// T1: dwie sasiednie ramki 'other' z pass — obie verbatim do oryginalu
// (klient sam klei per typ; shim nie wtraca sie w druk).
test('T1: dwie ramki other: obie verbatim do oryginalu', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  const f1 = msgFrame('other', 'linia1\n');
  const f2 = msgFrame('other', 'linia2\n');
  sb.Gmcp.parse_option_subnegotiation(f1);
  sb.Gmcp.parse_option_subnegotiation(f2);
  assert.deepEqual(sb.__calls.gmcp, [f1, f2], 'ramki w oryginale, bez scalania przez shim');
  assert.equal(sb.Output.buffer.length, 0, 'drukuje klient, nie shim');
});

// T2: ramka wieloliniowa — verbatim w calosci.
test('T2: ramka wieloliniowa other verbatim', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  const f = msgFrame('other', 'a\nb\nc\n');
  sb.Gmcp.parse_option_subnegotiation(f);
  assert.deepEqual(sb.__calls.gmcp, [f]);
  assert.equal(sb.Output.buffer.length, 0);
});

// T3: pusta linia w srodku ramki ('a\n\nb\n') — verbatim.
test('T3: pusta linia w srodku ramki other', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  const f = msgFrame('other', 'a\n\nb\n');
  sb.Gmcp.parse_option_subnegotiation(f);
  assert.deepEqual(sb.__calls.gmcp, [f]);
  assert.equal(sb.Output.buffer.length, 0);
});

// T4: mask miedzy passami — ramka 'sekret\n' zjedzona, sasiednie
// ramki przechodza; shim nie skleja otoczenia (nic nie drukuje).
test('T4: mask miedzy passami: ramka zjedzona, otoczenie przechodzi', () => {
  const sb = makeSandbox();
  withHandler(sb, (l) => (l === 'sekret' ? { action: 'mask' } : { action: 'pass' }));
  const fa = msgFrame('other', 'a\n');
  const fs = msgFrame('other', 'sekret\n');
  const fb = msgFrame('other', 'b\n');
  sb.Gmcp.parse_option_subnegotiation(fa);
  sb.Gmcp.parse_option_subnegotiation(fs);
  sb.Gmcp.parse_option_subnegotiation(fb);
  assert.deepEqual(sb.__calls.gmcp, [fa, fb], 'zjedzona tylko ramka z maskiem');
  assert.equal(sb.Output.buffer.length, 0, 'mask bez druku');
});

// T5: replace doklada terminator — podmiana nie skleja linii.
test('T5: replace na other zachowuje koniec linii', () => {
  const sb = makeSandbox();
  withHandler(sb, (l) => (l === 'szyfrogram'
    ? { action: 'replace', text: 'odszyfrowane' }
    : { action: 'pass' }));
  const fp = msgFrame('other', 'przed\n');
  const fs = msgFrame('other', 'szyfrogram\n');
  const fo = msgFrame('other', 'po\n');
  sb.Gmcp.parse_option_subnegotiation(fp);
  sb.Gmcp.parse_option_subnegotiation(fs);
  sb.Gmcp.parse_option_subnegotiation(fo);
  assert.equal(sb.__calls.gmcp.length, 2, 'ramki pass do oryginalu');
  assert.equal(sb.Output.buffer.length, 1);
  assert.equal(sb.Output.buffer[0].text, 'odszyfrowane\n');
});

// T6: tail bez terminatora (ramka urwana w polowie linii) czeka w
// holdzie; prompt spuszcza hold verbatim do oryginalu (klient decyduje
// o druku — shim nie dopisuje konca linii).
test('T6: tail urwanej linii puszczany verbatim na granicy paczki', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  const f1 = msgFrame('other', 'wiszace');
  const f2 = msgFrame('prompt', '>');
  sb.Gmcp.parse_option_subnegotiation(f1);
  assert.equal(sb.__calls.gmcp.length, 0, 'tail bez \\n czeka w holdzie');
  sb.Gmcp.parse_option_subnegotiation(f2);
  assert.deepEqual(sb.__calls.gmcp, [f1, f2], 'hold verbatim przed promptem');
  assert.equal(sb.Output.buffer.length, 0, 'shim nie drukuje holdu sam');
});

// T7: sasiednie ramki comm — comm dalej bramkowane, terminator
// obowiazkowy (regresja po starym bugu L10, e9a302b).
test('T7: sasiednie ramki comm z terminatorami', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'Ktos szepcze: czesc\n'));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'Ktos szepcze: hej\n'));
  assert.equal(sb.__calls.gmcp.length, 2, 'comm pass przekazane do oryginalu w kolejnosci');
  assert.deepEqual(sb.__calls.gmcp.map((f) => {
    const m = f.substring(2, f.length - 2);
    return JSON.parse(m.slice(m.indexOf(' ') + 1)).text;
  }), [Buffer.from('Ktos szepcze: czesc\n').toString('base64'), Buffer.from('Ktos szepcze: hej\n').toString('base64')]);
  assert.equal(sb.Output.buffer.length, 0, 'klient drukuje z lancucha, shim nie drukuje sam');
});

// T8: rownowaznosc bajtowa przepustki — pass = ramka verbatim do
// oryginalu, zero druku shim (drut 1:1 z bajtami ramki).
test('T8: pass == ramka verbatim do oryginalu (bajtowo)', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  const f = msgFrame('other', 'pierwsza\ndruga\ntrze\n');
  sb.Gmcp.parse_option_subnegotiation(f);
  assert.deepEqual(sb.__calls.gmcp, [f], 'ramka 1:1 z drutem');
  assert.equal(sb.__arkszept_shim.drainOutput().length, 0, 'shim nic nie drukuje');
});

// T9: werdykt logiki dostaje czysta linie BEZ terminatora — matche
// wzorcov (SendErrorTracker itd.) musza dzialac jak dotychczas.
test('T9: handler widzi linie bez terminatora', () => {
  const sb = makeSandbox();
  const seen = [];
  withHandler(sb, (l) => { seen.push(l); return { action: 'pass' }; });
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'Szepnij komu co?\n'));
  assert.deepEqual(seen, ['Szepnij komu co?']);
});

// T10: ANSI w pass — ramka verbatim (kody kolorow w srodku), strip
// tylko dla matche'a (niezmienne od poczatku bramki).
test('T10: pass z ANSI: ramka verbatim, strip tylko dla matchea', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  const raw = '\x1B[1;32mDroga na polnoc.\x1B[0m\n';
  const f = msgFrame('other', raw);
  sb.Gmcp.parse_option_subnegotiation(f);
  assert.deepEqual(sb.__calls.gmcp, [f], 'ramka z ANSI niezmieniona');
  assert.equal(sb.Output.buffer.length, 0);
});
