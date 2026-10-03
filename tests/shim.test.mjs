// Testy shim-a drutu W1 (node:test, zero deps). arkszept.js to IIFE dla
// przegladarki — uruchamiamy go w vm z mockami globali klienta www
// (Input/Gmcp/Output/Client) i napedzamy ramkami GMCP jak klient.
//
// Semantyka akumulacji: port flushMessageBuffer/pendingMsgTails Dargotha
// (src/web/MudClient.ts) — ciagle ramki tego samego typu sklejane per type,
// granica paczki = zmiana typu albo prompt, kompletne linie do handlera.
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

// Kazdy test buduje swiezy kontekst klienta (mock globali), w ktorym
// uruchamiany jest IIFE; brakujace globalie simuluja guardy.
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
    Output: { send: (html, type) => { calls.output.push([html, type]); } },
    Client: { send: (s) => { calls.clientSend.push(s); return true; }, options: { echo: true } },
    window: {},
  };
  sb.window = sb; // window === globalThis jak w przegladarce
  for (const k of Object.keys(opts)) {
    if (opts[k] === null) delete sb[k];
    else sb[k] = opts[k];
  }
  sb.__calls = calls;
  vm.createContext(sb);
  vm.runInContext(SRC, sb);
  return sb;
}

test('guard: brak Input = calkowity brak instalacji, bez wyjatku', () => {
  const sb = makeSandbox({ Input: null });
  assert.equal(sb.__arkszept_shim, undefined, 'bez Input nie ma handle');
});

test('guard: brak Gmcp = tylko hook Input, Gmcp nietkniety', () => {
  const sb = makeSandbox({ Gmcp: null });
  assert.ok(sb.__arkszept_shim, 'handle przy obecnym Input');
  sb.Input.send('/cos');
  assert.equal(sb.__calls.input.length, 1, 'Input.send przechodzi do oryginalu');
});

test('chain GMCP: oryginal dostaje te sama ramke, wartosc zachowana', () => {
  const sb = makeSandbox();
  const f = frame('Core.Hello', null);
  const r = sb.Gmcp.parse_option_subnegotiation(f);
  assert.equal(sb.__calls.gmcp.length, 1);
  assert.equal(sb.__calls.gmcp[0], f, 'ta sama ramka do oryginalu');
  assert.equal(r, 'gmcp-ok', 'wartosc zwrotna oryginalu');
});

test('chain Input: nieznana komenda przechodzi dalej z wartoscia zwrotna', () => {
  const sb = makeSandbox();
  const r = sb.Input.send('polnoc');
  assert.deepEqual(sb.__calls.input, ['polnoc']);
  assert.equal(r, 'input-ok:polnoc');
});

test('akumulacja: mid-line split (ramki comm sklejone w jedna linie)', () => {
  const sb = makeSandbox();
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'Szepczesz do '));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'Kolega "czesc"\n'));
  const lines = [...sb.__arkszept_shim.drainLines()];
  assert.deepEqual(lines, ['Szepczesz do Kolega "czesc"']);
  assert.equal(sb.__arkszept_shim.pendingCount(), 0);
});

test('akumulacja: kilka linii w ramce, resztka zostaje w buforze', () => {
  const sb = makeSandbox();
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'a\nb\nreszt'));
  const lines = [...sb.__arkszept_shim.drainLines()];
  assert.deepEqual(lines, ['a', 'b']);
  assert.equal(sb.__arkszept_shim.pendingCount(), 1, 'resztka per type wisi');
});

test('granica: zmiana typu zamyka tail poprzedniego typu jako linie', () => {
  const sb = makeSandbox();
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'bez_nowej_linii'));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('room.long', 'Opis lokacji.\n'));
  const lines = [...sb.__arkszept_shim.drainLines()];
  assert.ok(lines.includes('bez_nowej_linii'), 'tail comm dostarczony po zmianie typu');
});

test('granica: prompt zamyka wszystkie wiszace tail-e', () => {
  const sb = makeSandbox();
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'wiszace1'));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('emotes', 'wiszace2'));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('prompt', '>'));
  const lines = [...sb.__arkszept_shim.drainLines()];
  assert.ok(lines.includes('wiszace1') && lines.includes('wiszace2'),
    'prompt spuszcza wszystkie per-type tail-e');
});

test('ramka innego pakietu nie jest akumulowana', () => {
  const sb = makeSandbox();
  sb.Gmcp.parse_option_subnegotiation(frame('Char.Vitals', { hp: 'ok' }));
  assert.equal(sb.__arkszept_shim.pendingCount(), 0);
  assert.equal(sb.__calls.gmcp.length, 1, 'przechodzi do oryginalu');
});

test('ramka z uszkodzonym JSON przechodzi dalej bez wyjatku', () => {
  const sb = makeSandbox();
  const f = IAC_SB + GMCP + 'gmcp_msgs {zle-json' + IAC_SE;
  const r = sb.Gmcp.parse_option_subnegotiation(f);
  assert.equal(sb.__calls.gmcp.length, 1, 'uszkodzona ramka do oryginalu');
  assert.equal(r, 'gmcp-ok');
  assert.equal(sb.__arkszept_shim.pendingCount(), 0);
});

test('stripAnsi: kody kolorow zdejmowane przed linia do handlera', () => {
  const sb = makeSandbox();
  const colored = '\x1b[1;32mKvin szepce ci:\x1b[0m czesc';
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', colored + '\n'));
  const lines = [...sb.__arkszept_shim.drainLines()];
  assert.deepEqual(lines, ['Kvin szepce ci: czesc']);
});

test('sendQuiet: obecny Client = zapis surowy z CRLF, echo nietkniete', () => {
  const sb = makeSandbox();
  sb.__arkszept_shim.sendQuiet('WIADOMOSC_ARMOR');
  assert.deepEqual(sb.__calls.clientSend, ['WIADOMOSC_ARMOR\r\n']);
  assert.deepEqual(sb.__calls.input, [], 'Input.send nieuzyte');
  assert.equal(sb.Client.options.echo, true, 'echo nietkniete');
});

test('sendQuiet: brak Client = fallback do Input.send', () => {
  const sb = makeSandbox({ Client: null });
  sb.__arkszept_shim.sendQuiet('ramka');
  assert.deepEqual(sb.__calls.input, ['ramka']);
  assert.deepEqual(sb.__calls.clientSend, []);
});

test('wspolistnienie: cudzy hook (styl cal) przed shimem zostaje w lancuchu', () => {
  const calls = { cal: [], orig: [] };
  const sb = makeSandbox();
  // symulacja cal zainstalowanego PRZED arkszept: pamietamy oryginal shim-a,
  // doklejamy obserwator i oddajemy shim-owi jako "oryginal".
  const shimHook = sb.Gmcp.parse_option_subnegotiation;
  sb.Gmcp.parse_option_subnegotiation = function (m) { calls.cal.push(m); return shimHook(m); };
  const f = frame('Core.Hello', null);
  sb.Gmcp.parse_option_subnegotiation(f);
  assert.deepEqual(calls.cal, [f], 'cudzy hook wywolany');
  assert.equal(sb.__calls.gmcp.length, 1, 'oryginal klienta tez wywolany');
});
