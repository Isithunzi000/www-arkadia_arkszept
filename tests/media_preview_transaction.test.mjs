import { test } from "node:test";
import assert from "node:assert/strict";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

async function waitFor(predicate, message) {
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  assert.fail(message);
}

function pcm(durationMs = 1200, sampleRate = 8000) {
  const out = new Int16Array(Math.round(durationMs * sampleRate / 1000));
  for (let i = 0; i < out.length; i++) {
    out[i] = Math.round(8000 * Math.sin(2 * Math.PI * 440 * i / sampleRate));
  }
  return out;
}

function makeAudio(opts = {}) {
  return {
    started: 0,
    stopped: 0,
    aborted: 0,
    decodeStarted: 0,
    async start() {
      this.started += 1;
      if (opts.startGate) await opts.startGate.promise;
      if (opts.startThrows) throw new Error("syntetyczny brak mikrofonu");
    },
    async stop() {
      this.stopped += 1;
      return { pcm: pcm(), sampleRate: 8000, webm: null };
    },
    async abort() { this.aborted += 1; },
    async decodeAudioFile() {
      this.decodeStarted += 1;
      if (opts.decodeGate) await opts.decodeGate.promise;
      if (opts.decodeThrows) throw new Error("syntetyczny blad dekodowania");
      return { pcm: pcm(), sampleRate: 8000 };
    },
    async encodeOpusWebm() { throw new Error("brak Opus w tym teście"); },
    async encodeCodec2() { return new Uint8Array(0); },
    async decodeCodec2() { return new Int16Array(0); },
    async playPcm() {},
    async playWebm() {},
  };
}

function makeIos(opts = {}) {
  return {
    decodeStarted: 0,
    async decodeImage() {
      this.decodeStarted += 1;
      if (opts.decodeGate) await opts.decodeGate.promise;
      if (opts.decodeThrows) throw new Error("syntetyczny blad obrazu");
      return { rgba: new Uint8Array(4 * 32 * 24), width: 32, height: 24 };
    },
    async encodeImage(decoded, maxDim, quality, format) {
      if (opts.avifThrows && format === 3) throw new Error("syntetyczny blad AVIF");
      return new Uint8Array(400).fill(format === 3 ? 3 : 0);
    },
    createImageUrl() { return "blob:test"; },
  };
}

async function makeContext(opts = {}) {
  const storage = new Map();
  const audio = opts.audio || makeAudio();
  const ios = opts.ios || makeIos();
  const logic = createArkszeptLogic({
    sendCommand: async () => {},
    printLine: () => {},
    storageGet: (key) => storage.has(key) ? storage.get(key) : null,
    storageSet: (key, value) => { storage.set(key, String(value)); return true; },
    storageRemove: (key) => { storage.delete(key); },
    currentChar: () => "adal",
    setTimeoutFn: (cb, ms) => ({ cb, ms, dead: false }),
    clearTimeoutFn: (timer) => { if (timer) timer.dead = true; },
    randomBytes: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
    cryptoSubtle: globalThis.crypto.subtle,
    onEvent: () => {},
    audio,
    ios,
  });
  logic.init();
  await logic.addContact("Boria", "borii", "borii");
  return { logic, audio, ios };
}

async function makeOldImage(logic) {
  const result = await logic.imageProcessFile("Boria", new Uint8Array([1]), "stary.png");
  assert.equal(result.ok, true);
  const preview = logic.imagePreview();
  assert.ok(preview);
  return preview;
}

async function makeOldVoice(logic) {
  assert.equal((await logic.startVoice("Boria", ["Boria"])).ok, true);
  assert.equal((await logic.finishVoice()).ok, true);
  const preview = logic.voicePreview();
  assert.ok(preview);
  return preview;
}

test("Parytet: błąd startu mikrofonu zachowuje ostatni final obrazu", async () => {
  const audio = makeAudio({ startThrows: true });
  const { logic } = await makeContext({ audio });
  const old = await makeOldImage(logic);
  const result = await logic.startVoice("Boria", ["Boria"]);
  assert.equal(result.ok, false);
  assert.ok(logic.imagePreview() === old, "ostatni final obrazu musi pozostać niezmieniony");
});

test("Parytet: obraz znika dopiero po skutecznym starcie mikrofonu", async () => {
  const startGate = deferred();
  const audio = makeAudio({ startGate });
  const { logic } = await makeContext({ audio });
  const old = await makeOldImage(logic);
  const starting = logic.startVoice("Boria", ["Boria"]);
  let result;
  try {
    await waitFor(() => audio.started === 1, "start mikrofonu nie został wywołany");
    assert.ok(logic.imagePreview() === old, "oczekujący start nie może usuwać starego obrazu");
  } finally {
    startGate.resolve();
    result = await starting;
  }
  assert.equal(result.ok, true);
  assert.equal(logic.imagePreview(), null);
  assert.equal(logic.voiceState().recording, true);
  logic.voiceAbort();
});

test("Parytet: plik audio zastępuje obraz dopiero po publikacji podglądu", async () => {
  const decodeGate = deferred();
  const audio = makeAudio({ decodeGate });
  const { logic } = await makeContext({ audio });
  const old = await makeOldImage(logic);
  const processing = logic.voiceProcessFile("Boria", ["Boria"], new Uint8Array([2]), "głos.wav");
  let result;
  try {
    await waitFor(() => audio.decodeStarted === 1, "dekoder audio nie został wywołany");
    assert.ok(logic.imagePreview() === old, "dekodowanie nie może usuwać starego obrazu");
  } finally {
    decodeGate.resolve();
    result = await processing;
  }
  assert.equal(result.ok, true);
  assert.ok(logic.voicePreview());
  assert.equal(logic.imagePreview(), null);
});

test("Parytet: błąd pliku audio zachowuje ostatni final obrazu", async () => {
  const audio = makeAudio({ decodeThrows: true });
  const { logic } = await makeContext({ audio });
  const old = await makeOldImage(logic);
  const result = await logic.voiceProcessFile("Boria", ["Boria"], new Uint8Array([2]), "zły.wav");
  assert.equal(result.ok, false);
  assert.ok(logic.imagePreview() === old, "ostatni final obrazu musi pozostać niezmieniony");
  assert.equal(logic.voicePreview(), null);
});

test("Parytet: błąd dekodowania nowego obrazu zachowuje stary VoS", async () => {
  const ios = makeIos({ decodeThrows: true });
  const { logic } = await makeContext({ ios });
  const old = await makeOldVoice(logic);
  const result = await logic.imageProcessFile("Boria", new Uint8Array([3]), "zły.png");
  assert.equal(result.ok, false);
  assert.ok(logic.voicePreview() === old, "ostatni podgląd VoS musi pozostać niezmieniony");
  assert.equal(logic.imagePreview(), null);
});

test("Parytet: błąd drabinki po prowizorce AVIF zachowuje stary VoS", async () => {
  const ios = makeIos({ avifThrows: true });
  const { logic } = await makeContext({ ios });
  const old = await makeOldVoice(logic);
  logic.getContact("Boria").machine.peerCaps = 4;
  const result = await logic.imageProcessFile("Boria", new Uint8Array([3]), "nowy.png");
  assert.equal(result.ok, false);
  assert.ok(logic.voicePreview() === old, "ostatni podgląd VoS musi pozostać niezmieniony");
  assert.equal(logic.imagePreview(), null);
});

test("Parytet: skuteczne zakończenie nagrania unieważnia przetwarzany obraz", async () => {
  const decodeGate = deferred();
  const ios = makeIos({ decodeGate });
  const { logic } = await makeContext({ ios });
  assert.equal((await logic.startVoice("Boria", ["Boria"])).ok, true);
  const processing = logic.imageProcessFile("Boria", new Uint8Array([3]), "nowy.png");
  let finishResult;
  let imageResult;
  try {
    await waitFor(() => ios.decodeStarted === 1, "dekoder obrazu nie został wywołany");
    finishResult = await logic.finishVoice();
    assert.equal(finishResult.ok, true);
    assert.ok(logic.voicePreview());
    assert.equal(logic.imagePreview(), null);
  } finally {
    decodeGate.resolve();
    imageResult = await processing;
  }
  assert.equal(imageResult.ok, false);
  assert.ok(logic.voicePreview(), "późny obraz nie może usunąć opublikowanego VoS");
});
