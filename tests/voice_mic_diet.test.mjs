// FALA 3 (glos, pkt 2): dieta mikrofonu z deterministycznego enkodera.
// Dotychczas: micDiet = dietFromWebm(res.webm) — webm z MediaRecorder,
// nondeterministyczny i niedostepny w WebKit (isTypeSupported opus = false
// -> webm null -> brak diety mimo planu). Po zmianie: micDiet =
// dietFromWebm(await audio.encodeOpusWebm(capped.pcm, res.sampleRate,
// bitrate z planu diety zapisanego przy starcie nagrania). MediaRecorder
// wykreslony z adaptera (www i dg 1:1). Kontrakt:
//   * stop() bez webm w wyniku (WebKit-safe) — dieta NIE zalezy od
//     MediaRecorder
//   * enkoder dostaje bitrate best-fit rungu drabinki (solo 12k / duo 8k
//     dla 5 s), nie domyslne 6000
//   * awaria enkodera = diet null i spadek drabinki na Codec2, NIGDY
//     blad "za krotkie lub niekompletne"
//   * webm z MediaRecorder (gdyby byl) jest ignorowany — zrodlem diety
//     jest wylacznie deterministyczny enkoder z capped.pcm
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { demuxOpusWebM, muxOpusWebM, packOpusDiet, unpackOpusDiet } from "../src/arkadia_arkszept/webm.js";

const tick = () => new Promise((r) => setTimeout(r, 20));

async function waitFor(condition, label) {
  const deadline = Date.now() + 5000;
  while (!condition()) {
    if (Date.now() >= deadline) assert.fail("przekroczono kontrolowane oczekiwanie: " + label);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

// fake audio: stop() jak WebKit (webm: null) albo z obcym payloadem
// MediaRecorder (mrByte); enkoder z prawdziwym webm z muxa (demux 1:1),
// nagrywa wywolania
function makeEncoderAudio(opts = {}) {
  const calls = [];
  const encoderPayload = new Uint8Array(64).fill(opts.encoderByte ?? 0xa5);
  return {
    calls,
    async start() { calls.push({ start: true }); },
    async stop() {
      const sr = 8000;
      const n = Math.round((opts.durationMs ?? 1500) * sr / 1000);
      const pcm = new Int16Array(n);
      for (let i = 0; i < n; i++) pcm[i] = 1000;
      let webm = null;
      if (opts.mrByte !== undefined) {
        const mrPayload = new Uint8Array(64).fill(opts.mrByte);
        webm = new Uint8Array(muxOpusWebM([mrPayload]));
      }
      return { pcm, sampleRate: sr, webm };
    },
    async encodeOpusWebm(pcm, fromRate, bitrateBps, app) {
      calls.push({ encode: { pcmLen: pcm.length, fromRate, bitrateBps, app } });
      if (opts.throwEncode) throw new Error("enkoder niedostepny");
      return new Uint8Array(muxOpusWebM([encoderPayload]));
    },
    async encodeCodec2(pcm, codecId) {
      const bpf = { 0: 8, 1: 6, 2: 7, 3: 4 };
      const frame = codecId === 2 ? 320 : 160;
      const frames = Math.floor(pcm.length / frame);
      const out = new Uint8Array(frames * bpf[codecId]);
      for (let i = 0; i < out.length; i++) out[i] = (i * 7 + codecId) & 0xff;
      return out;
    },
    async decodeCodec2(bits, codecId) {
      const frame = codecId === 2 ? 320 : 160;
      return new Int16Array(frame * Math.floor(bits.length / 8));
    },
    async playPcm() {},
    async playWebm() {},
    async decodeAudioFile() { throw new Error("nieuzywane w tym tescie"); },
  };
}

function makeLogic(charName, audio, sharedStorage) {
  const storage = sharedStorage || new Map();
  const statuses = [];
  const logic = createArkszeptLogic({
    sendCommand: async () => {},
    printLine: () => {},
    storageGet: (k) => (storage.has(k) ? storage.get(k) : null),
    storageSet: (k, v) => { storage.set(k, String(v)); return true; },
    storageRemove: (k) => { storage.delete(k); },
    currentChar: () => charName,
    setTimeoutFn: (cb, ms) => ({ cb, ms, dead: false }),
    clearTimeoutFn: (t) => { if (t) t.dead = true; },
    randomBytes: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
    cryptoSubtle: globalThis.crypto.subtle,
    onEvent: (name, payload) => { if (name === "status") statuses.push(payload); },
    audio,
  });
  logic.init();
  return { logic, storage, statuses };
}

const payloadOf = (cmd) => cmd.slice(cmd.lastIndexOf(" ") + 1);

// parowanie A<->B (pelny SAS po drucie) — jak setupThree z voice_send
async function setupPair(audioA) {
  const A = makeLogic("adal", audioA);
  const B = makeLogic("boria");
  await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  await B.logic.addContact("Adal", "adala", "adalowi");
  await A.logic.pair("Boria");
  const offer = payloadOf(A.sentOffer || "");
  // pair() wysyla oferte przez sendCommand — przechwytujemy z deps, tu
  // prosciej: czytamy ostatnia komende z wewnetrznej listy logic
  const offerCmd = A.logic.debugLastCommand ? A.logic.debugLastCommand() : null;
  return { A, B };
}

// prostsza i wierna wersja: dogrywamy recznie, jak w voice_send.test.mjs
async function setupPair2(audioA) {
  const A = makeLogic("adal", audioA);
  const B = makeLogic("boria");
  await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  await B.logic.addContact("Adal", "adala", "adalowi");
  const sentA = [];
  const origSend = A.logic.sendCommand;
  return { A, B, sentA };
}

function firstDietByte(diet) {
  assert.ok(diet, "dieta powinna istniec");
  const unpacked = unpackOpusDiet(diet);
  assert.ok(unpacked && unpacked.packets.length > 0, "dieta rozpakowuje sie w pakiety");
  return unpacked.packets[0][0];
}

// pelny harness parowania przez wire (jak setupThree z voice_send.test.mjs)
function makeHarness() {
  const storage = new Map();
  const sent = [];
  const statuses = [];
  const mk = (charName, audio) => {
    const logic = createArkszeptLogic({
      sendCommand: async (cmd) => { sent.push({ from: charName, cmd }); },
      printLine: () => {},
      storageGet: (k) => (storage.has(k + ":" + charName) ? storage.get(k + ":" + charName) : null),
      storageSet: (k, v) => { storage.set(k + ":" + charName, String(v)); return true; },
      storageRemove: (k) => { storage.delete(k); },
      currentChar: () => charName,
      setTimeoutFn: (cb, ms) => ({ cb, ms, dead: false }),
      clearTimeoutFn: (t) => { if (t) t.dead = true; },
      randomBytes: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
      cryptoSubtle: globalThis.crypto.subtle,
      onEvent: (name, payload) => { if (name === "status" && charName === "adal") statuses.push(payload); },
      audio,
    });
    logic.init();
    return logic;
  };
  return { mk, sent, statuses };
}

async function pairPeer(A, peerName, peer, genName, sent) {
  await A.addContact(peerName, peerName.toLowerCase() + "i", peerName.toLowerCase() + "i");
  await peer.addContact("Adal", "adala", "adalowi");
  await A.pair(peerName);
  const offer = payloadOf(sent.at(-1).cmd);
  A.onLine("Szepczesz do " + A.getContact(peerName).dative + ": " + offer);
  peer.onLine("Adal szepcze do ciebie: " + offer);
  await tick();
  await peer.accept("Adal");
  const acc = payloadOf(sent.at(-1).cmd);
  peer.onLine("Szepczesz do " + peer.getContact("Adal").dative + ": " + acc);
  A.onLine(genName + " szepcze do ciebie: " + acc);
  await waitFor(() => {
    const c = A.getContact(peerName);
    return c.machine.state === "sparowany" && c.machine.session.active;
  }, "aktywna sesja A-" + peerName);
}

async function setupPaired(audioA) {
  const { mk, sent, statuses } = makeHarness();
  const A = mk("adal", audioA);
  const B = mk("boria");
  await tick();
  await A.addContact("Boria", "borii", "borii");
  await B.addContact("Adal", "adala", "adalowi");
  await A.pair("Boria");
  const offer = payloadOf(sent.at(-1).cmd);
  A.onLine("Szepczesz do " + A.getContact("Boria").dative + ": " + offer);
  B.onLine("Adal szepcze do ciebie: " + offer);
  await tick();
  await B.accept("Adal");
  const acc = payloadOf(sent.at(-1).cmd);
  B.onLine("Szepczesz do " + B.getContact("Adal").dative + ": " + acc);
  A.onLine("Boria szepcze do ciebie: " + acc);
  await waitFor(() => {
    const c = A.getContact("Boria");
    return c.machine.state === "sparowany" && c.machine.session.active;
  }, "aktywna sesja A-Boria");
  return { A, B, sent, statuses };
}

test("RED fala 3: WebKit (webm=null) — dieta z deterministycznego enkodera, nie z MediaRecorder", async () => {
  const audio = makeEncoderAudio(); // stop() -> webm: null
  const { A } = await setupPaired(audio);
  await A.startVoice("Boria", ["Boria"]);
  const res = await A.finishVoice();
  assert.equal(res.ok, true, "nagrywanie ok mimo braku MediaRecorder");
  const preview = A.voicePreview();
  assert.ok(preview, "podglad powstaje");
  assert.equal(firstDietByte(preview.diet), 0xa5, "dieta pochodzi z enkodera, nie z webm (null)");
  const enc = audio.calls.filter((c) => c.encode);
  assert.equal(enc.length, 1, "enkoder wywolany dokladnie raz");
  assert.equal(enc[0].encode.fromRate, 8000, "enkoder dostaje probkowanie nagrania");
});

test("RED fala 3: bitrate enkodera = best-fit rung drabinki (solo 12000, duo 8000), nie domyslny 6000", async () => {
  // drabinka 1.1.0: rung Opus = najwyzszy mieszczacy nagranie w budzecie
  // linii — 5 s: solo (6 linii, 13 980 B) bierze 12k (8 002 B),
  // duo (3 linie, 6 975 B) schodzi do 8k (5 502 B)
  const audioSolo = makeEncoderAudio({ durationMs: 5000 });
  const { A: A1 } = await setupPaired(audioSolo);
  await A1.startVoice("Boria", ["Boria"]);
  await A1.finishVoice();
  const encSolo = audioSolo.calls.filter((c) => c.encode);
  assert.equal(encSolo.length, 1, "enkoder wywolany przy mic solo");
  assert.equal(encSolo[0].encode.bitrateBps, 12000, "solo 5 s: rung 12k drabinki");
  assert.equal(encSolo[0].encode.app, 0, "mikrofon = profil VOIP");

  const audioDuo = makeEncoderAudio({ durationMs: 5000 });
  // jeden harness, pelne parowanie A-Boria i A-Celia — bez aktywnej
  // sesji Celia odpada z ladderTargets i plan liczy N=1
  const { mk, sent } = makeHarness();
  const A = mk("adal", audioDuo);
  const B = mk("boria");
  const C = mk("celia");
  await pairPeer(A, "Boria", B, "Boria", sent);
  await pairPeer(A, "Celia", C, "Celia", sent);
  await A.startVoice("Boria", ["Boria", "Celia"]);
  await A.finishVoice();
  const encDuo = audioDuo.calls.filter((c) => c.encode);
  assert.equal(encDuo.length, 1, "enkoder wywolany przy mic duo");
  assert.equal(encDuo[0].encode.bitrateBps, 8000, "duo 5 s: rung 8k drabinki");
});

test("fala 3: awaria enkodera = diet null, podglad ok, bez bledu niekompletnosci (spadek na Codec2)", async () => {
  const audio = makeEncoderAudio({ throwEncode: true });
  const { A, statuses } = await setupPaired(audio);
  await A.startVoice("Boria", ["Boria"]);
  const res = await A.finishVoice();
  assert.equal(res.ok, true, "awaria enkodera nie blokuje nagrania");
  const preview = A.voicePreview();
  assert.ok(preview);
  assert.equal(preview.diet, null, "dieta null -> drabinka Codec2");
  const err = statuses.filter((s) => /niekompletne|za krótkie/.test(s.text));
  assert.equal(err.length, 0, "awaria enkodera nie jest bledem niekompletnosci");
});

test("RED fala 3: webm z MediaRecorder (gdyby byl) ignorowany — zrodlem diety wylacznie enkoder", async () => {
  const audio = makeEncoderAudio({ mrByte: 0x11 });
  const { A } = await setupPaired(audio);
  await A.startVoice("Boria", ["Boria"]);
  await A.finishVoice();
  const preview = A.voicePreview();
  assert.ok(preview);
  assert.equal(firstDietByte(preview.diet), 0xa5, "dieta z enkodera, nie z webm MediaRecorder (0x11)");
});

// ---------- straznicy zrodla ----------

test("straznik: finishVoice nie czyta res.webm; adapter bez MediaRecorder", () => {
  const logicSrc = readFileSync(new URL("../src/arkadia_arkszept/arkszept_logic.js", import.meta.url), "utf8");
  const finishStart = logicSrc.indexOf("async function finishVoice()");
  const finishEnd = logicSrc.indexOf("\n  function cancelVoice()", finishStart);
  assert.ok(finishStart >= 0 && finishEnd > finishStart, "znaleziono finishVoice");
  const finishSrc = logicSrc.slice(finishStart, finishEnd);
  assert.ok(!finishSrc.includes("res.webm"), "finishVoice nie uzywa res.webm");
  assert.ok(finishSrc.includes("encodeOpusWebm"), "dieta mic z deterministycznego enkodera");
  const audioSrc = readFileSync(new URL("../src/arkadia_arkszept/arkszept_audio.js", import.meta.url), "utf8");
  assert.ok(!/new\s+MediaRecorder|webmChunks|\.recorder\b|isTypeSupported/.test(audioSrc), "tor MediaRecorder wykreslony z adaptera");
});
