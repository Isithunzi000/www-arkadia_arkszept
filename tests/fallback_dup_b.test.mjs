import assert from "node:assert/strict";
import test from "node:test";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { base32Decode, matchHeader2, parseFrame2 } from "../src/arkadia_arkszept/wire.js";

const OPTS = { timeout: 20000 };
const tick = () => new Promise((resolve) => setTimeout(resolve, 20));

async function waitFor(predicate, message) {
  for (let i = 0; i < 100; i += 1) {
    if (predicate()) return;
    await tick();
  }
  assert.ok(predicate(), message);
}

function makeLogic(charName) {
  const storage = new Map();
  const sent = [];
  const printed = [];
  const timers = [];
  const logic = createArkszeptLogic({
    sendCommand: async (cmd) => { sent.push(cmd); },
    printLine: (text) => { printed.push(text); },
    storageGet: (key) => storage.has(key) ? storage.get(key) : null,
    storageSet: (key, value) => { storage.set(key, String(value)); return true; },
    storageRemove: (key) => storage.delete(key),
    currentChar: () => charName,
    setTimeoutFn: (cb, ms) => {
      const timer = { cb, ms, dead: false };
      timers.push(timer);
      return timer;
    },
    clearTimeoutFn: (timer) => { if (timer) timer.dead = true; },
    randomBytes: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
    cryptoSubtle: globalThis.crypto.subtle,
    onEvent: () => {},
  });
  logic.init();
  return { logic, storage, sent, printed, timers };
}

const payloadOf = (command) => command.slice(command.lastIndexOf(" ") + 1);

async function pairOne(A, peer, other, genitive) {
  await A.logic.pair(peer);
  const offer = payloadOf(A.sent[A.sent.length - 1]);
  assert.equal(
    A.logic.onLine("Szepczesz do " + A.logic.getContact(peer).dative + ": " + offer).action,
    "mask"
  );
  other.logic.onLine("Adal szepcze do ciebie: " + offer);
  await waitFor(
    () => other.logic.getContact("Adal").machine.incoming !== null,
    "oferta oczekuje u odbiorcy"
  );
  await other.logic.accept("Adal");
  const accept = payloadOf(other.sent[other.sent.length - 1]);
  assert.equal(
    other.logic.onLine("Szepczesz do " + other.logic.getContact("Adal").dative + ": " + accept).action,
    "mask"
  );
  A.logic.onLine(genitive + " szepcze do ciebie: " + accept);
  await waitFor(
    () => A.logic.getContact(peer).machine.state === "sparowany" &&
      other.logic.getContact("Adal").machine.state === "sparowany",
    "obie strony sparowane"
  );
}

async function setupThree() {
  const A = makeLogic("adal");
  const B = makeLogic("boria");
  const C = makeLogic("celia");
  await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  await B.logic.addContact("Adal", "adala", "adalowi");
  await A.logic.addContact("Celia", "celii", "celii");
  await C.logic.addContact("Adal", "adala", "adalowi");
  await pairOne(A, "Boria", B, "Boria");
  await pairOne(A, "Celia", C, "Celia");
  return { A, B, C };
}

async function frameFrom(C, text) {
  await C.logic.sendText("Adal", text);
  const payload = payloadOf(C.sent[C.sent.length - 1]);
  const header = matchHeader2(payload);
  assert.equal(header.kind, "ok");
  assert.equal(header.partCount, 1);
  const frame = parseFrame2(base32Decode(header.fragment));
  assert.ok(frame && frame.type === "msg");
  return { payload, counter: frame.counter };
}

function instrumentOpen(A) {
  const calls = [];
  for (const name of ["Boria", "Celia"]) {
    const session = A.logic.getContact(name).machine.session;
    const original = session.open.bind(session);
    session.open = (bytes) => {
      calls.push(name);
      return original(bytes);
    };
  }
  return calls;
}

function incoming(A, name, text) {
  return A.logic.getContact(name).history.filter((entry) => entry.dir === "in" && entry.text === text);
}

test("3.6: dup kontaktu glownego nie zatrzymuje poprawnego fallbacku", OPTS, async () => {
  const { A, C } = await setupThree();
  const text = "fallback po duplikacie glownym";
  const { payload, counter } = await frameFrom(C, text);
  A.logic.getContact("Boria").machine.session.lastRecv = counter;
  const calls = instrumentOpen(A);
  const sentBefore = A.sent.length;
  const printedBefore = A.printed.length;

  assert.equal(A.logic.onLine("Boria szepcze do ciebie: " + payload).action, "mask");
  await waitFor(() => incoming(A, "Celia", text).length === 1, "drugi kandydat odszyfrowal ramke");

  assert.deepEqual(calls, ["Boria", "Celia"]);
  assert.equal(incoming(A, "Boria", text).length, 0);
  assert.equal(incoming(A, "Celia", text).length, 1);
  assert.equal(A.printed.length, printedBefore + 1, "jeden komunikat o odebraniu");
  assert.equal(A.sent.length, sentBefore, "zero komend zwrotnych");
});

test("3.6: dup w petli fallback nie zatrzymuje kolejnego kandydata", OPTS, async () => {
  const { A, C } = await setupThree();
  const text = "fallback po duplikacie posrednim";
  const { payload, counter } = await frameFrom(C, text);
  A.logic.getContact("Boria").machine.session.lastRecv = counter;
  const calls = instrumentOpen(A);
  const sentBefore = A.sent.length;
  const printedBefore = A.printed.length;

  assert.equal(A.logic.onLine("Nieznany szepcze do ciebie: " + payload).action, "mask");
  await waitFor(() => incoming(A, "Celia", text).length === 1, "kolejny kandydat odszyfrowal ramke");

  assert.deepEqual(calls, ["Boria", "Celia"]);
  assert.equal(incoming(A, "Boria", text).length, 0);
  assert.equal(incoming(A, "Celia", text).length, 1);
  assert.equal(A.printed.length, printedBefore + 1);
  assert.equal(A.sent.length, sentBefore, "zero komend zwrotnych");
});

test("3.6: same duplikaty sprawdzaja ograniczona liste i koncza cicho", OPTS, async () => {
  const { A, C } = await setupThree();
  const text = "duplikat u wszystkich";
  const { payload, counter } = await frameFrom(C, text);
  A.logic.getContact("Boria").machine.session.lastRecv = counter;
  A.logic.getContact("Celia").machine.session.lastRecv = counter;
  const calls = instrumentOpen(A);
  const sentBefore = A.sent.length;
  const printedBefore = A.printed.length;

  assert.equal(A.logic.onLine("Boria szepcze do ciebie: " + payload).action, "mask");
  await waitFor(() => calls.length === 2, "wszystcy aktywni kandydaci zostali sprawdzeni");

  assert.deepEqual(calls, ["Boria", "Celia"]);
  assert.equal(incoming(A, "Boria", text).length, 0);
  assert.equal(incoming(A, "Celia", text).length, 0);
  assert.equal(A.printed.length, printedBefore, "duplikat nie jest ponownie pokazywany");
  assert.equal(A.sent.length, sentBefore, "zero komend zwrotnych");
});

test("3.6: inactive kontaktu glownego konczy odbior bez skutkow", OPTS, async () => {
  const { A, C } = await setupThree();
  const text = "nieaktywna sesja glowna";
  const { payload } = await frameFrom(C, text);
  const calls = instrumentOpen(A);
  A.logic.getContact("Boria").machine.session.open = async () => {
    calls.push("Boria");
    return { kind: "inactive" };
  };
  const sentBefore = A.sent.length;
  const printedBefore = A.printed.length;

  assert.equal(A.logic.onLine("Boria szepcze do ciebie: " + payload).action, "mask");
  await tick();
  await tick();

  assert.deepEqual(calls, ["Boria"], "fallback nie uruchamia sie po inactive");
  assert.equal(incoming(A, "Celia", text).length, 0);
  assert.equal(A.printed.length, printedBefore, "brak reprintu i desync");
  assert.equal(A.sent.length, sentBefore, "zero komend zwrotnych");
});

test("3.6: zly tag na wszystkich sesjach wraca do reprintu i jednego desync", OPTS, async () => {
  const { A, C } = await setupThree();
  const text = "zly tag wszedzie";
  const { payload } = await frameFrom(C, text);
  A.logic.getContact("Boria").machine.session.kRecv = new Uint8Array(32);
  A.logic.getContact("Celia").machine.session.kRecv = new Uint8Array(32);
  const calls = instrumentOpen(A);
  const sentBefore = A.sent.length;
  const printedBefore = A.printed.length;
  const line = "Boria szepcze do ciebie: " + payload;

  assert.equal(A.logic.onLine(line).action, "mask");
  await waitFor(() => A.printed.length >= printedBefore + 2, "reprint i komunikat desync");

  assert.deepEqual(calls, ["Boria", "Celia"]);
  assert.equal(incoming(A, "Boria", text).length, 0);
  assert.equal(incoming(A, "Celia", text).length, 0);
  assert.equal(A.printed[printedBefore], line);
  assert.equal(A.sent.length, sentBefore, "zero komend zwrotnych");
});

test("3.6: brak sesji wraca do reprintu bez desync i komend", OPTS, async () => {
  const { A, C } = await setupThree();
  const text = "brak aktywnej sesji";
  const { payload } = await frameFrom(C, text);
  const calls = instrumentOpen(A);
  A.logic.getContact("Boria").machine.teardown();
  A.logic.getContact("Celia").machine.teardown();
  A.logic.getContact("Boria").machine.session.grace = null;
  A.logic.getContact("Celia").machine.session.grace = null;
  const sentBefore = A.sent.length;
  const printedBefore = A.printed.length;
  const line = "Boria szepcze do ciebie: " + payload;

  assert.equal(A.logic.onLine(line).action, "mask");
  await waitFor(() => A.printed.length === printedBefore + 1, "jawny reprint linii");

  assert.deepEqual(calls, ["Boria"]);
  assert.equal(incoming(A, "Boria", text).length, 0);
  assert.equal(incoming(A, "Celia", text).length, 0);
  assert.equal(A.printed[printedBefore], line);
  assert.equal(A.sent.length, sentBefore, "zero komend zwrotnych");
});
