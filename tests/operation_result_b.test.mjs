import assert from "node:assert/strict";
import test from "node:test";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";

const OPTS = { timeout: 20000 };
const tick = () => new Promise((resolve) => setTimeout(resolve, 20));
const payloadOf = (command) => command.slice(command.lastIndexOf(" ") + 1);

function makeLogic(charName) {
  const storage = new Map();
  const sent = [];
  const printed = [];
  const events = [];
  const timers = [];
  const fixture = {
    storage, sent, printed, events, timers,
    onSend: null,
    logic: null,
  };
  fixture.logic = createArkszeptLogic({
    sendCommand: async (command) => {
      sent.push(command);
      if (fixture.onSend) await fixture.onSend(command);
    },
    printLine: (text) => { printed.push(text); },
    storageGet: (key) => storage.has(key) ? storage.get(key) : null,
    storageSet: (key, value) => { storage.set(key, String(value)); return true; },
    storageRemove: (key) => { storage.delete(key); },
    currentChar: () => charName,
    setTimeoutFn: (cb, ms) => {
      const timer = { cb, ms, dead: false };
      timers.push(timer);
      return timer;
    },
    clearTimeoutFn: (timer) => { if (timer) timer.dead = true; },
    randomBytes: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
    cryptoSubtle: globalThis.crypto.subtle,
    onEvent: (name, payload) => { events.push({ name, payload }); },
  });
  fixture.logic.init();
  return fixture;
}

async function pairOne(A, peer, other, genitive) {
  await A.logic.pair(peer);
  const offer = payloadOf(A.sent[A.sent.length - 1]);
  assert.equal(A.logic.onLine("Szepczesz do " + A.logic.getContact(peer).dative + ": " + offer).action, "mask");
  other.logic.onLine("Adal szepcze do ciebie: " + offer);
  await tick();
  await other.logic.accept("Adal");
  const accept = payloadOf(other.sent[other.sent.length - 1]);
  assert.equal(other.logic.onLine("Szepczesz do " + other.logic.getContact("Adal").dative + ": " + accept).action, "mask");
  A.logic.onLine(genitive + " szepcze do ciebie: " + accept);
  await tick();
}

async function setupTwo() {
  const A = makeLogic("adal");
  const B = makeLogic("boria");
  await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  await B.logic.addContact("Adal", "adala", "adali");
  await pairOne(A, "Boria", B, "Boria");
  return { A, B };
}

async function setupThree() {
  const { A, B } = await setupTwo();
  const C = makeLogic("celia");
  await A.logic.addContact("Celia", "celii", "celii");
  await C.logic.addContact("Adal", "adala", "adali");
  await pairOne(A, "Celia", C, "Celia");
  return { A, B, C };
}

function outEntry(fixture, contact, text) {
  return fixture.logic.getContact(contact).history.find((entry) => entry.dir === "out" && entry.text === text);
}

function echoCorrelationClosed(fixture, timerStart) {
  const timers = fixture.timers.slice(timerStart).filter((timer) => timer.ms === 5000);
  assert.equal(timers.length, 1, "dokladnie jedna korelacja echa zostala zarejestrowana");
  return timers.every((timer) => timer.dead);
}

test("4.1: wpis pending i korelacja echa istnieja przed pierwszym transportem", OPTS, async () => {
  const { A } = await setupTwo();
  await A.logic.setDisappearing("Boria", 30);
  const observed = {};
  const timerStart = A.timers.length;
  A.onSend = (command) => {
    const entry = outEntry(A, "Boria", "natychmiastowe echo");
    observed.entryExists = !!entry;
    observed.status = entry?.status;
    observed.counter = entry?.counter;
    observed.sessionFp = entry?.sessionFp;
    observed.expiresAt = entry?.expiresAt;
    observed.echo = A.logic.onLine("Szepczesz do borii: " + payloadOf(command)).action;
  };
  const result = await A.logic.sendText("Boria", "natychmiastowe echo");
  assert.equal(result.ok, true);
  assert.equal(observed.entryExists, true);
  assert.equal(observed.status, "pending");
  assert.equal(typeof observed.counter, "number");
  assert.equal(typeof observed.sessionFp, "string");
  assert.equal(observed.expiresAt, undefined, "TTL nadawcy startuje dopiero po wyslaniu");
  assert.equal(observed.echo, "mask", "echo z wnetrza transportu musi trafic do tej operacji");
  const entry = outEntry(A, "Boria", "natychmiastowe echo");
  assert.equal(entry.status, "wyslano");
  assert.ok(entry.expiresAt > Date.now());
  assert.equal(A.logic.onLine("Szepczesz do borii: " + payloadOf(A.sent[A.sent.length - 1])).action, "mask");
  assert.ok(echoCorrelationClosed(A, timerStart), "korelacja zostala zamknieta przez echo");
});

test("4.1: natychmiastowe echo telepatii nie staje sie obca ramka", OPTS, async () => {
  const { A } = await setupTwo();
  A.logic.setBearer("Boria", "telepatia");
  const observed = {};
  A.onSend = (command) => {
    observed.status = outEntry(A, "Boria", "telepatia przed echem")?.status;
    observed.echo = A.logic.onLine("Myslisz do borii: " + payloadOf(command)).action;
  };
  const result = await A.logic.sendText("Boria", "telepatia przed echem");
  assert.equal(result.ok, true);
  assert.equal(observed.status, "pending");
  assert.equal(observed.echo, "mask");
  assert.equal(outEntry(A, "Boria", "telepatia przed echem").status, "wyslano");
});

test("4.1: blad gry w trakcie transportu ustala wynik i nie jest nadpisywany sukcesem", OPTS, async () => {
  const { A } = await setupTwo();
  const observed = {};
  const timerStart = A.timers.length;
  A.onSend = () => {
    observed.status = outEntry(A, "Boria", "blad przed rozstrzygnieciem")?.status;
    observed.error = A.logic.onLine("Szepnij komu co?").action;
  };
  const result = await A.logic.sendText("Boria", "blad przed rozstrzygnieciem");
  assert.equal(result.ok, false);
  assert.equal(observed.error, "mask");
  assert.equal(observed.status, "pending");
  const entry = outEntry(A, "Boria", "blad przed rozstrzygnieciem");
  assert.ok(entry, "wpis musi istniec przed rozpoznanym bledem gry");
  assert.equal(entry.status, "nie-wyslano");
  assert.equal(entry.expiresAt, undefined);
  assert.ok(echoCorrelationClosed(A, timerStart), "blad zamyka korelacje echa");
});

test("4.1: odrzucenie pierwszej komendy zostawia wpis nie-wyslano i sprzata korelacje", OPTS, async () => {
  const { A } = await setupTwo();
  await A.logic.setDisappearing("Boria", 30);
  const timerStart = A.timers.length;
  A.onSend = () => { throw new Error("kontrolowane odrzucenie transportu"); };
  const result = await A.logic.sendText("Boria", "transport odrzucony");
  assert.equal(result.ok, false);
  const entry = outEntry(A, "Boria", "transport odrzucony");
  assert.ok(entry, "wynik nie-wyslano nie moze zniknac z historii");
  assert.equal(entry.status, "nie-wyslano");
  assert.equal(entry.expiresAt, undefined);
  assert.ok(echoCorrelationClosed(A, timerStart), "brak oczekiwania na echo odrzuconej komendy");
});

test("4.1: multicast ma wpis pending i korelacje przed transportem kazdej nogi", OPTS, async () => {
  const { A } = await setupThree();
  const observed = [];
  A.onSend = (command) => {
    const entry = outEntry(A, "Boria", "grupa natychmiastowa");
    const recipient = command.startsWith("szepnij borii ") ? "Boria" : "Celia";
    observed.push({
      recipient,
      status: entry?.status,
      legs: entry?.recipients?.map((leg) => ({ name: leg.name, status: leg.status })),
      echo: A.logic.onLine("Szepczesz do " + (recipient === "Boria" ? "borii" : "celii") + ": " + payloadOf(command)).action,
    });
  };
  const result = await A.logic.sendMulticast("Boria", "grupa natychmiastowa", ["Boria", "Celia"]);
  assert.equal(result.ok, true);
  assert.deepEqual(observed.map((item) => [item.recipient, item.status, item.echo]), [
    ["Boria", "pending", "mask"],
    ["Celia", "pending", "mask"],
  ]);
  assert.equal(observed[0].legs[0].status, "pending");
  assert.equal(observed[1].legs[1].status, "pending");
  const entry = outEntry(A, "Boria", "grupa natychmiastowa");
  assert.equal(entry.status, "wyslano");
  assert.deepEqual(entry.recipients.map((leg) => leg.status), ["wyslano", "wyslano"]);
});


test("4.3: odrzucenie drugiej linii daje wynik czesciowy i zatrzymuje multipart", OPTS, async () => {
  const { A } = await setupTwo();
  await A.logic.setDisappearing("Boria", 30);
  const text = "x".repeat(3000);
  const timerStart = A.timers.length;
  let lines = 0;
  A.onSend = () => {
    lines += 1;
    if (lines === 2) throw new Error("kontrolowane odrzucenie drugiej linii");
  };
  const result = await A.logic.sendText("Boria", text);
  assert.equal(result.ok, false);
  assert.match(result.reason, /linia 2\//);
  assert.equal(lines, 2, "po awarii nie wolno przekazac kolejnej linii");
  const entry = outEntry(A, "Boria", text);
  assert.equal(entry.status, "wyslano-czesciowo");
  assert.equal(entry.expiresAt, undefined);
  assert.ok(echoCorrelationClosed(A, timerStart));
  const status = A.events.filter((event) => event.name === "status").at(-1).payload.text;
  assert.match(status, /^Wysłano częściowo: 1 z \d+ linii\./);
});

test("4.3: blad gry na drugiej linii zachowuje czesciowy wynik i konczy transport", OPTS, async () => {
  const { A } = await setupTwo();
  await A.logic.setDisappearing("Boria", 30);
  const text = "y".repeat(3000);
  const timerStart = A.timers.length;
  const observed = {};
  let lines = 0;
  A.onSend = () => {
    lines += 1;
    if (lines === 2) {
      try {
        observed.error = A.logic.onLine("Szepnij komu co?").action;
      } catch (error) {
        observed.thrown = error;
      }
      observed.status = outEntry(A, "Boria", text)?.status;
    }
  };
  const result = await A.logic.sendText("Boria", text);
  assert.equal(result.ok, false);
  assert.equal(observed.thrown?.stack, undefined);
  assert.equal(observed.error, "mask");
  assert.equal(observed.status, "wyslano-czesciowo", "pierwsza linia zostala juz przekazana");
  assert.equal(lines, 2, "rozpoznany blad gry konczy multipart bez kolejnych komend");
  const entry = outEntry(A, "Boria", text);
  assert.equal(entry.status, "wyslano-czesciowo");
  assert.equal(entry.expiresAt, undefined);
  assert.ok(echoCorrelationClosed(A, timerStart));
  const status = A.events.filter((event) => event.name === "status").at(-1).payload.text;
  assert.match(status, /^Wysłano częściowo: 1 z \d+ linii\./);
});
