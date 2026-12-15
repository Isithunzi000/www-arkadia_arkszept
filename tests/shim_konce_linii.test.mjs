// Konce linii w druku bramkowanym: bajtowa rownowaznosc z oryginalnym
// klientem www (client.min.js, handler gmcp_msgs: cala ramka verbatim do
// Output.buffer, klejenie do ostatniego wpisu tego samego typu; konce
// linii wypadaja wylacznie z '\n' w tresci wpisow — CSS pre-wrap).
// Shim rozbija ramki na linie po '\n', wiec MUSI dokladac terminator
// z powrotem przy dostarczaniu: inaczej sasiednie ramki tego samego typu
// sklejaja sie bez konca linii (blad live 2026-12-15: cala gra jako jeden
// wiersz od L10, gdy 'other' wszedl pod bramke). Bez tego pliku regresji
// blad jest niewidoczny: testy samego pipeline'u (shim_other_type_a)
// patrzyly na brak '\n' jako na zalozenie.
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

// T1: dwie sasiednie ramki 'other' — klasyka blada live. Oryginalny klient
// polaczylby je w jeden wpis 'linia1\nlinia2\n' (kazda ramka verbatim,
// klejenie per typ). Shim bez terminatorow daje 'linia1linia2'.
test('T1: dwie ramki other sklejone z terminatorami (bajtowo jak oryginal)', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'linia1\n'));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'linia2\n'));
  assert.equal(sb.Output.buffer.length, 1, 'jeden wpis po klejeniu per typ');
  assert.equal(sb.Output.buffer[0].type, 'other');
  assert.equal(sb.Output.buffer[0].text, 'linia1\nlinia2\n',
    'konie linii zachowane — identycznie z oryginalnym klientem');
});

// T2: ramka wieloliniowa w srodku.
test('T2: ramka wieloliniowa other zachowuje wszystkie konce', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'a\nb\nc\n'));
  assert.equal(sb.Output.buffer[0].text, 'a\nb\nc\n');
});

// T3: pusta linia w srodku ramki ('a\n\nb\n') — separator akapitu.
test('T3: pusta linia w srodku ramki other', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'a\n\nb\n'));
  assert.equal(sb.Output.buffer[0].text, 'a\n\nb\n');
});

// T4: mask miedzy passami — zjedzona linia zjada tez swoj koniec linii
// (semantyka gaga dg: mask = linia + separator), tekst po obu stronach
// zachowuje konce.
test('T4: mask miedzy passami nie skleja otoczenia', () => {
  const sb = makeSandbox();
  withHandler(sb, (l) => (l === 'sekret' ? { action: 'mask' } : { action: 'pass' }));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'a\n'));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'sekret\n'));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'b\n'));
  assert.equal(sb.Output.buffer[0].text, 'a\nb\n');
});

// T5: replace doklada terminator jak pass — podmiana nie skleja linii.
test('T5: replace na other zachowuje koniec linii', () => {
  const sb = makeSandbox();
  withHandler(sb, (l) => (l === 'szyfrogram'
    ? { action: 'replace', text: 'odszyfrowane' }
    : { action: 'pass' }));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'przed\n'));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'szyfrogram\n'));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'po\n'));
  assert.equal(sb.Output.buffer[0].text, 'przed\nodszyfrowane\npo\n');
});

// T6: tail bez terminatora (ramka urwana w polowie linii) zostaje raw —
// flush na granicy paczki NIE wolno dopisac konca linii (klient tez nie
// wie, czy linia sie skonczyla).
test('T6: tail urwanej linii flushowany bez terminatora', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', 'wiszace'));
  assert.equal(sb.Output.buffer.length, 0, 'tail bez \\n nie drukuje sie od razu');
  sb.Gmcp.parse_option_subnegotiation(msgFrame('prompt', '>'));
  assert.equal(sb.Output.buffer[0].text, 'wiszace',
    'flush tail = raw bez doklejonego \\n');
});

// T7: stary bug (L10, e9a302b): 'comm' tez kleil bez terminatorow.
test('T7: sasiednie ramki comm z terminatorami', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'Ktos szepcze: czesc\n'));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'Ktos szepcze: hej\n'));
  assert.equal(sb.Output.buffer[0].text, 'Ktos szepcze: czesc\nKtos szepcze: hej\n');
});

// T8: rownowaznosc bajtowa z drutem — suma druku bramkowanego ==
// bajty ramek (minus zjedzone maski + podmiany replace). Tu: same pass.
test('T8: join(drainOutput) == bajty ramki (pass, bajtowo)', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  const wire = 'pierwsza\ndruga\ntrze\n';
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', wire));
  const out = sb.__arkszept_shim.drainOutput();
  assert.equal(out.join(''), wire, 'druk 1:1 z bajtami ramki');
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

// T10: ANSI w pass — raw z kodami kolorow leci do bufora z terminatorem,
// strip tylko dla matche'a (niezmienne od poczatku bramki).
test('T10: pass z ANSI zachowuje kody i koniec linii', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  const raw = '\x1B[1;32mDroga na polnoc.\x1B[0m\n';
  sb.Gmcp.parse_option_subnegotiation(msgFrame('other', raw));
  assert.equal(sb.Output.buffer[0].text, raw);
});
