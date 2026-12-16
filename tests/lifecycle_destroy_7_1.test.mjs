import { test } from "node:test";
import assert from "node:assert/strict";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

async function waitFor(predicate, label) {
  for (let i = 0; i < 100; i += 1) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  assert.fail("timeout: " + label);
}

function fixture(options = {}) {
  const storage = new Map();
  let current = "adal";
  storage.set("currentCharacter", current);
  storage.set("adal:arkszept.contacts", JSON.stringify([
    { name: "Boria", genitive: "borii", dative: "borii" },
  ]));
  const sent = [];
  const events = [];
  const timers = new Set();
  const audio = options.audio || null;
  const ios = options.ios || null;
  const logic = createArkszeptLogic({
    audio,
    ios,
    sendCommand: async (cmd) => { sent.push(cmd); },
    printLine: () => {},
    storageGet: (key) => storage.has(key) ? storage.get(key) : null,
    storageSet: (key, value) => { storage.set(key, String(value)); return true; },
    storageRemove: (key) => { storage.delete(key); return true; },
    currentChar: () => current,
    setTimeoutFn: (cb, ms) => {
      const timer = { cb, ms, dead: false };
      timers.add(timer);
      return timer;
    },
    clearTimeoutFn: (timer) => {
      if (!timer) return;
      timer.dead = true;
      timers.delete(timer);
    },
    randomBytes: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
    cryptoSubtle: globalThis.crypto.subtle,
    onEvent: (name, payload) => { events.push({ name, payload }); },
  });
  logic.init();
  const contact = logic.getContact("Boria");
  contact.machine.session.kSend = new Uint8Array(32).fill(1);
  contact.machine.session.kRecv = new Uint8Array(32).fill(2);
  // drabinka VoS: tor Opus wymaga bitu 0x20 w peerCaps (1:1 z dg 4.4.0)
  contact.machine.peerCaps = 0x21;
  return {
    logic, contact, sent, events, timers, storage,
    setCurrent(name) {
      current = name;
      storage.set("currentCharacter", name);
    },
  };
}

const decodedAudio = () => ({
  pcm: new Int16Array(8000).fill(1000),
  sampleRate: 8000,
});

const decodedImage = () => ({
  rgba: new Uint8Array([1, 2, 3, 255]),
  width: 1,
  height: 1,
});

test("7.1: po destroy wejscia sa bierne, a reinit tworzy nowa generacje", () => {
  const ui = fixture();
  ui.logic.destroy();
  ui.logic.destroy();
  ui.setCurrent("boria");
  const eventCount = ui.events.length;
  assert.equal(ui.logic.syncCharacterContext(), false);
  assert.equal(ui.logic.onCommand("/arkszept"), false);
  assert.deepEqual(ui.logic.onLine("Szepnij komu co?"), { action: "pass" });
  assert.deepEqual(ui.logic.listContacts(), []);
  assert.equal(ui.events.length, eventCount);
  assert.deepEqual(ui.sent, []);

  ui.setCurrent("adal");
  ui.logic.init();
  assert.deepEqual(ui.logic.listContacts(), ["Boria"]);
  assert.equal(ui.logic.onCommand("/arkszept"), true);
});

test("7.1: pozny dekod audio po destroy nie publikuje podgladu ani zdarzen", async () => {
  const decode = deferred();
  let decodeCalls = 0;
  const audio = {
    decodeAudioFile() { decodeCalls += 1; return decode.promise; },
    async abort() {},
  };
  const ui = fixture({ audio });
  const pending = ui.logic.voiceProcessFile("Boria", ["Boria"], new Uint8Array([1]), "probka.webm");
  await waitFor(() => decodeCalls === 1, "dekod audio");
  ui.logic.destroy();
  const eventCount = ui.events.length;
  decode.resolve(decodedAudio());
  const result = await pending;
  assert.deepEqual(result, { ok: false, reason: "przerwane" });
  assert.equal(ui.logic.voicePreview(), null);
  assert.equal(ui.logic.vosProcessingFile(), false);
  assert.equal(ui.events.length, eventCount);
  assert.deepEqual(ui.sent, []);
});

test("7.1: stary dekod audio nie zasila nowej generacji po reinit", async () => {
  const decode = deferred();
  let decodeCalls = 0;
  const audio = {
    decodeAudioFile() { decodeCalls += 1; return decode.promise; },
    async abort() {},
  };
  const ui = fixture({ audio });
  const pending = ui.logic.voiceProcessFile("Boria", ["Boria"], new Uint8Array([1]), "probka.webm");
  await waitFor(() => decodeCalls === 1, "dekod audio przed reinit");
  ui.logic.destroy();
  ui.logic.init();
  const eventCount = ui.events.length;
  decode.resolve(decodedAudio());
  const result = await pending;
  assert.deepEqual(result, { ok: false, reason: "przerwane" });
  assert.equal(ui.logic.voicePreview(), null);
  assert.equal(ui.events.length, eventCount);
  assert.deepEqual(ui.sent, []);
});

test("7.1: pozny enkod audio po destroy jest bierny", async () => {
  const encode = deferred();
  let encodeCalls = 0;
  const audio = {
    async decodeAudioFile() { return decodedAudio(); },
    encodeOpusWebm() { encodeCalls += 1; return encode.promise; },
    async abort() {},
  };
  const ui = fixture({ audio });
  const pending = ui.logic.voiceProcessFile("Boria", ["Boria"], new Uint8Array([1]), "probka.webm");
  await waitFor(() => encodeCalls === 1, "enkod audio");
  ui.logic.destroy();
  const eventCount = ui.events.length;
  encode.resolve(new Uint8Array());
  const result = await pending;
  assert.deepEqual(result, { ok: false, reason: "przerwane" });
  assert.equal(ui.logic.voicePreview(), null);
  assert.equal(ui.events.length, eventCount);
  assert.deepEqual(ui.sent, []);
});

test("7.1: pozny dekod obrazu po destroy jest bierny", async () => {
  const decode = deferred();
  let decodeCalls = 0;
  const ios = {
    decodeImage() { decodeCalls += 1; return decode.promise; },
    async encodeImage() { return new Uint8Array([1, 2, 3]); },
  };
  const ui = fixture({ ios });
  const pending = ui.logic.imageProcessFile("Boria", new Uint8Array([1]), "obraz.webp");
  await waitFor(() => decodeCalls === 1, "dekod obrazu");
  ui.logic.destroy();
  const eventCount = ui.events.length;
  decode.resolve(decodedImage());
  const result = await pending;
  assert.deepEqual(result, { ok: false, reason: "przerwane" });
  assert.equal(ui.logic.imagePreview(), null);
  assert.equal(ui.logic.iosEncoding(), false);
  assert.equal(ui.events.length, eventCount);
  assert.deepEqual(ui.sent, []);
});

test("7.1: pozny enkod obrazu po destroy jest bierny", async () => {
  const encode = deferred();
  let encodeCalls = 0;
  const ios = {
    async decodeImage() { return decodedImage(); },
    encodeImage() { encodeCalls += 1; return encode.promise; },
  };
  const ui = fixture({ ios });
  const pending = ui.logic.imageProcessFile("Boria", new Uint8Array([1]), "obraz.webp");
  await waitFor(() => encodeCalls === 1, "enkod obrazu");
  ui.logic.destroy();
  const eventCount = ui.events.length;
  encode.resolve(new Uint8Array([1, 2, 3]));
  const result = await pending;
  assert.deepEqual(result, { ok: false, reason: "przerwane" });
  assert.equal(ui.logic.imagePreview(), null);
  assert.equal(ui.events.length, eventCount);
  assert.deepEqual(ui.sent, []);
});

test("7.1 kontrola: oczekujacy start nagrywania konczy sie po destroy bez drugiego abortu", async () => {
  const start = deferred();
  let aborts = 0;
  let startCalls = 0;
  const audio = {
    start() { startCalls += 1; return start.promise; },
    async abort() { aborts += 1; },
  };
  const ui = fixture({ audio });
  const pending = ui.logic.startVoice("Boria", ["Boria"]);
  await waitFor(() => startCalls === 1, "start nagrywania");
  ui.logic.destroy();
  ui.logic.destroy();
  start.resolve();
  const result = await pending;
  assert.deepEqual(result, { ok: false, reason: "przerwane" });
  assert.equal(aborts, 1);
  assert.deepEqual(ui.logic.voiceState(), { recording: false, preview: false });
  assert.deepEqual(ui.sent, []);
});
