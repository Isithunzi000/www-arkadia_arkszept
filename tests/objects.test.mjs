// Testy stanu team/objects (W4-krok 2): shim akumuluje ramki GMCP
// Objects.Nums (replace) i Objects.Data (merge per id), 1:1 z semantyką
// Fixture'y celowo MAŁYMI literami (objects.nums/objects.data) — tak leci
// na drucie produkcyjnym Arkadii; shim normalizuje case przy matchu.
// klienta www (Game.data.objects w client.min.js, zweryfikowane 2026-10-03)
// i TeamManager/ObjectManager Dargotha. Logika dostaje getTeamMembers /
// getLocationPlayers przez deps z degradacją do [] (wzór rp: apiRef &&
// apiRef.team ? … : []). Ramki Objects zawsze przechodzą do oryginalnego
// parsera klienta — shim tylko podgląda.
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

function makeSandbox(opts = {}) {
  const calls = { gmcp: [] };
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
    Input: { send: () => {} },
    Gmcp: {
      parse_option_subnegotiation: (match) => { calls.gmcp.push(match); return 'gmcp-ok'; },
    },
    Output: { buffer: [], send: () => {} },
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

test('Nums = replace: obiekt spoza listy znika ze stanu', () => {
  const sb = makeSandbox();
  sb.Gmcp.parse_option_subnegotiation(frame('objects.data', {
    1: { desc: 'Ala', avatar: true, team: true },
    2: { desc: 'bob', avatar: true },
  }));
  sb.Gmcp.parse_option_subnegotiation(frame('objects.nums', [2]));
  const loc = JSON.parse(JSON.stringify(sb.__arkszept_shim.getObjectsOnLocation()));
  assert.deepEqual(loc.map((o) => o.id).sort(), ['2'], 'obiekt 1 wycięty przez Nums');
});

test('Data = merge per id: zmiana hp nie niszczy desc', () => {
  const sb = makeSandbox();
  sb.Gmcp.parse_option_subnegotiation(frame('objects.data', { 7: { desc: 'Cel', hp: 3 } }));
  sb.Gmcp.parse_option_subnegotiation(frame('objects.data', { 7: { hp: 5 } }));
  const loc = JSON.parse(JSON.stringify(sb.__arkszept_shim.getObjectsOnLocation()));
  const o7 = loc.find((o) => o.id === '7');
  assert.equal(o7.desc, 'Cel', 'desc zachowany');
  assert.equal(o7.hp, 5, 'hp nadpisane');
});

test('team===true wchodzi z desc; team===false usuwa po mapowaniu id→nazwa', () => {
  const sb = makeSandbox();
  sb.Gmcp.parse_option_subnegotiation(frame('objects.data', {
    3: { desc: 'daga', avatar: true, team: true },
    4: { desc: 'ewa', avatar: true, team: true },
  }));
  assert.deepEqual(JSON.parse(JSON.stringify(sb.__arkszept_shim.getTeamMembers())).sort(),
    ['daga', 'ewa']);
  sb.Gmcp.parse_option_subnegotiation(frame('objects.data', { 3: { team: false } }));
  assert.deepEqual(JSON.parse(JSON.stringify(sb.__arkszept_shim.getTeamMembers())), ['ewa'],
    'team=false usuwa nazwę wcześniej widzianą po id 3');
});

test('__category: avatar→player, sam team→team', () => {
  const sb = makeSandbox();
  sb.Gmcp.parse_option_subnegotiation(frame('objects.data', {
    5: { desc: 'gnom', avatar: true },
    6: { desc: 'wilk', team: true },
    8: { desc: 'skalny golem' },
  }));
  const byId = Object.fromEntries(
    JSON.parse(JSON.stringify(sb.__arkszept_shim.getObjectsOnLocation())).map((o) => [o.id, o]));
  assert.equal(byId['5'].__category, 'player');
  assert.equal(byId['6'].__category, 'team');
  assert.equal(byId['8'].__category, '', 'neuter — kandydat pickera (filtr W13/B1 odrzuca tylko "player")');
});

test('ramki Objects przechodzą do oryginalnego parsera (shim tylko podgląda)', () => {
  const sb = makeSandbox();
  const f = frame('objects.nums', [1]);
  const r = sb.Gmcp.parse_option_subnegotiation(f);
  assert.equal(sb.__calls.gmcp.length, 1, 'ramka do oryginału');
  assert.equal(r, 'gmcp-ok', 'wartość zwrotna oryginału');
});

test('logika: getTeamMembers/getLocationPlayers z deps, degradacja do []', async () => {
  const { createArkszeptLogic } = await import('../src/arkadia_arkszept/arkszept_logic.js');
  const logic = createArkszeptLogic({
    sendCommand: () => {}, printLine: () => {},
    storageGet: () => null, storageSet: () => true, storageRemove: () => {},
    currentChar: () => 'Ala',
    setTimeoutFn: () => 0, clearTimeoutFn: () => {},
    randomBytes: (n) => new Uint8Array(n), cryptoSubtle: null,
    now: () => 0, onEvent: () => {},
    // brak getTeamMembers/getLocationPlayers: legalna degradacja jak w rp
  });
  assert.deepEqual(logic.teamMembers(), [], 'bez deps drużyna = []');
  assert.deepEqual(logic.locationPlayers(), [], 'bez deps lokacja = []');
  const logic2 = createArkszeptLogic({
    sendCommand: () => {}, printLine: () => {},
    storageGet: () => null, storageSet: () => true, storageRemove: () => {},
    currentChar: () => 'Ala',
    setTimeoutFn: () => 0, clearTimeoutFn: () => {},
    randomBytes: (n) => new Uint8Array(n), cryptoSubtle: null,
    now: () => 0, onEvent: () => {},
    getTeamMembers: () => ['bob'],
    getLocationPlayers: () => [{ id: '2', desc: 'bob', __category: 'player' }],
  });
  assert.deepEqual(logic2.teamMembers(), ['bob']);
  assert.equal(logic2.locationPlayers()[0].desc, 'bob');
});
