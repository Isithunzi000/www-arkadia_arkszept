// Testy shim-a drutu (W2 bramkowanie, node:test, zero deps). arkszept.js
// to IIFE dla przegladarki — uruchamiamy go w vm z mockami globali klienta
// www (Input/Gmcp/Output/Client) i napedzamy ramkami GMCP jak klient.
//
// Semantyka W2: ramki gmcp_msgs typu 'comm' NIE trafiaja do oryginalnego
// parsera — shim sklebia per type (port flushMessageBuffer Dargotha),
// pyta werdyktownika (window.__arkszept_on_line__, ustawiany przez
// arkszept_main) i drukuje werdykty do Output.buffer jako 'comm'
// (pass/mask/replace). Bez werdyktownika ramki comm sa buforowane i
// puszczane fail-open (cap 200). Inne typy i prompt zawsze do oryginalu.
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
// uruchamiany jest IIFE; brakujace globalie symuluja guardy.
// handler: fn(line)->{action} instalowany jako __arkszept_on_line__.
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

function withHandler(sb, fn) {
  sb.__arkszept_on_line__ = fn;
  sb.__arkszept_shim.setLineHandler(fn);
}

function decodeMsgFrames(frames) {
  return frames.map((f) => {
    const message = f.substring(2, f.length - 2);
    const payload = JSON.parse(message.slice(message.indexOf(' ') + 1));
    return { type: payload.type, text: Buffer.from(payload.text, 'base64').toString('utf8') };
  });
}

const PASS = () => ({ action: 'pass' });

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

test('chain GMCP: nie-comm przechodzi do oryginalu, wartosc zachowana', () => {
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

test('bramkowanie: comm bez werdyktownika = bufor, oryginal nietkniety', () => {
  const sb = makeSandbox();
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'Szept bez logiki\n'));
  assert.equal(sb.__calls.gmcp.length, 0, 'comm nie trafia do oryginalu');
  assert.equal(sb.__arkszept_shim.preModuleCount(), 1, 'ramka w buforze pre-module');
  assert.equal(sb.Output.buffer.length, 0, 'nic nie wydrukowane przed replay');
});

test('bramkowanie: replay po rejestracji puszcza zbuforowane w kolejnosci', () => {
  const sb = makeSandbox();
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'pierwsza\n'));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'druga\n'));
  withHandler(sb, PASS);
  assert.equal(sb.__arkszept_shim.preModuleCount(), 0, 'bufor oprozniony');
  const lines = [...sb.__arkszept_shim.drainLines()];
  assert.deepEqual(lines, ['pierwsza', 'druga']);
  assert.equal(sb.Output.buffer.length, 0, 'shim nie drukuje pass sam do Output.buffer');
  assert.equal(sb.__calls.gmcp.length, 2, 'obie linie pass przekazane dalej przez _origGmcp');
  assert.deepEqual(decodeMsgFrames(sb.__calls.gmcp), [
    { type: 'comm', text: 'pierwsza\n' },
    { type: 'comm', text: 'druga\n' },
  ]);
});

test('werdykt pass: linia comm przekazana przez _origGmcp, zero wlasnego druku shima', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'Ktos szepcze: czesc\n'));
  assert.equal(sb.__calls.gmcp.length, 1);
  assert.deepEqual(decodeMsgFrames(sb.__calls.gmcp), [{ type: 'comm', text: 'Ktos szepcze: czesc\n' }]);
  assert.equal(sb.Output.buffer.length, 0);
  assert.deepEqual([...sb.__arkszept_shim.drainOutput()], []);
});

test('werdykt mask: linia zjedzona, nic w Output.buffer', () => {
  const sb = makeSandbox();
  withHandler(sb, () => ({ action: 'mask' }));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'szyfrogram\n'));
  assert.equal(sb.__calls.gmcp.length, 0);
  assert.equal(sb.Output.buffer.length, 0, 'mask = brak druku');
  assert.deepEqual([...sb.__arkszept_shim.drainLines()], [], 'mask nie trafia do diagnostyki');
});

test('werdykt replace: do Output.buffer idzie podmieniony tekst', () => {
  const sb = makeSandbox();
  withHandler(sb, () => ({ action: 'replace', text: 'odszyfrowana wiadomosc' }));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'szyfrogram\n'));
  assert.equal(sb.Output.buffer.length, 1);
  assert.equal(sb.Output.buffer[0].text, 'odszyfrowana wiadomosc\n');
});

test('werdykt replace foreign: tekst kolorowany pomaranczowo (colorWhole)', () => {
  const sb = makeSandbox();
  withHandler(sb, () => ({ action: 'replace', text: 'obce echo', foreign: true }));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'szyfrogram\n'));
  assert.equal(sb.Output.buffer.length, 1);
  assert.equal(
    sb.Output.buffer[0].text,
    '\x1B[38;5;208mobce echo\x1B[0m\n',
    'foreign = pomarancz jak colorWhole w index.ts',
  );
});

test('werdykt replace bez flagi foreign: bez kolorowania', () => {
  const sb = makeSandbox();
  withHandler(sb, () => ({ action: 'replace', text: 'zwykla podmiana' }));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'szyfrogram\n'));
  assert.equal(sb.Output.buffer[0].text, 'zwykla podmiana\n');
});

test('akumulacja: mid-line split (ramki comm sklejone w jedna linie)', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'Szepczesz do '));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'Kolega "czesc"\n'));
  const lines = [...sb.__arkszept_shim.drainLines()];
  assert.deepEqual(lines, ['Szepczesz do Kolega "czesc"']);
  assert.equal(sb.__arkszept_shim.pendingCount(), 0);
});

test('akumulacja: kilka linii w ramce, resztka zostaje w buforze', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'a\nb\nreszt'));
  const lines = [...sb.__arkszept_shim.drainLines()];
  assert.deepEqual(lines, ['a', 'b']);
  assert.equal(sb.__arkszept_shim.pendingCount(), 1, 'resztka wisi do promptu/zmiany');
});

test('granica: zmiana typu zamyka tail comm i przechodzi do oryginalu', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'bez_nowej_linii'));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('room.long', 'Opis lokacji.\n'));
  const lines = [...sb.__arkszept_shim.drainLines()];
  assert.ok(lines.includes('bez_nowej_linii'), 'tail comm dostarczony po zmianie typu');
  assert.equal(sb.__calls.gmcp.length, 2, 'spuszczony tail comm przed room.long do oryginalu');
  assert.deepEqual(decodeMsgFrames(sb.__calls.gmcp), [
    { type: 'comm', text: 'bez_nowej_linii' },
    { type: 'room.long', text: 'Opis lokacji.\n' },
  ]);
});

test('granica: prompt zamyka tail comm i sam przechodzi do oryginalu', () => {
  const sb = makeSandbox();
  withHandler(sb, PASS);
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'wiszace'));
  sb.Gmcp.parse_option_subnegotiation(msgFrame('prompt', '>'));
  const lines = [...sb.__arkszept_shim.drainLines()];
  assert.ok(lines.includes('wiszace'), 'prompt spuszcza tail comm');
  assert.equal(sb.__calls.gmcp.length, 2, 'spuszczony tail comm przed promptem do oryginalu');
  assert.deepEqual(decodeMsgFrames(sb.__calls.gmcp), [
    { type: 'comm', text: 'wiszace' },
    { type: 'prompt', text: '>' },
  ]);
  assert.equal(sb.__calls.gmcp[1], msgFrame('prompt', '>'), 'ta sama ramka promptu');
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

test('stripAnsi: kody kolorow zdejmowane przed werdyktem, raw idzie do druku', () => {
  const sb = makeSandbox();
  let seen = null;
  withHandler(sb, (line) => { seen = line; return { action: 'pass' }; });
  const colored = '\x1b[1;32mKvin szepce ci:\x1b[0m czesc';
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', colored + '\n'));
  assert.equal(seen, 'Kvin szepce ci: czesc', 'matcher widzi bez ANSI');
  assert.deepEqual(decodeMsgFrames(sb.__calls.gmcp), [{ type: 'comm', text: colored + '\n' }], 'lancuch dostaje raw z ANSI');
  assert.equal(sb.Output.buffer.length, 0, 'shim nie drukuje pass sam');
});

test('komenda: handler zjada /arkszept (zero echa, zero wysylki)', () => {
  const sb = makeSandbox();
  let got = null;
  sb.__arkszept_on_command__ = (cmd) => { got = cmd; return true; };
  const r = sb.Input.send('/arkszept');
  assert.equal(got, '/arkszept');
  assert.equal(sb.__calls.input.length, 0, 'oryginal Input.send nietkniety');
  assert.equal(r, undefined, 'zjedzona komenda nie zwraca wartosci oryginalu');
});

test('komenda: brak handlera = wszystko do oryginalu', () => {
  const sb = makeSandbox();
  sb.Input.send('/arkszept');
  assert.deepEqual(sb.__calls.input, ['/arkszept']);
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
  const shimHook = sb.Gmcp.parse_option_subnegotiation;
  sb.Gmcp.parse_option_subnegotiation = function (m) { calls.cal.push(m); return shimHook(m); };
  const f = frame('Core.Hello', null);
  sb.Gmcp.parse_option_subnegotiation(f);
  assert.deepEqual(calls.cal, [f], 'cudzy hook wywolany');
  assert.equal(sb.__calls.gmcp.length, 1, 'oryginal klienta tez wywolany');
  // comm pass: cudzy hook przed shimem widzi ramke, a pass przekazywany jest
  // z powrotem przez _origGmcp (bez dublowania w cal: emitPassRaw wola _origGmcp).
  withHandler(sb, PASS);
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'abc\n'));
  assert.equal(calls.cal.length, 2, 'cudzy hook widzi tez comm (jest przed shimem)');
  assert.equal(sb.__calls.gmcp.length, 2, 'czysty pass comm trafia tez do oryginalu');
  assert.deepEqual(decodeMsgFrames([sb.__calls.gmcp[1]]), [{ type: 'comm', text: 'abc\n' }]);
});

test('wspolistnienie: czysty comm pass dociera do wewnetrznego hooka GMCP pod shimem', () => {
  const innerSeen = [];
  const innerGmcp = {
    parse_option_subnegotiation(match) {
      innerSeen.push(match);
      return 'inner-ok';
    },
  };
  const sb = makeSandbox({ Gmcp: innerGmcp });
  withHandler(sb, PASS);
  sb.Gmcp.parse_option_subnegotiation(msgFrame('comm', 'Linia dla innego pluginu\n'));
  assert.equal(innerSeen.length, 1, 'wewnetrzny hook GMCP dostaje ramke pass');
  assert.deepEqual(decodeMsgFrames(innerSeen), [{ type: 'comm', text: 'Linia dla innego pluginu\n' }]);
  assert.equal(sb.Output.buffer.length, 0, 'shim nie drukuje pass z pominieniem lancucha');
  assert.deepEqual([...sb.__arkszept_shim.drainOutput()], []);
});
