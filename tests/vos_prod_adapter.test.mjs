// W5.6: twin produkcyjnego adaptera www na synterycznym Web Audio w node.
// Scenariusz 1:1 z tests/arkszept-vos-prod-adapter.test.mjs po stronie
// Dargotha (8 testow) — produkcyjny createWebVosAdapter z
// src/arkadia_arkszept/arkszept_audio.js, BEZ wstrzykniętego fake adaptera:
// - getUserMedia (mono/echo/noise/AGC) + AudioContext 8k + AudioWorklet
// - stop(): sklejanie chunkow, konwersja float->int16 z clippingiem,
//   resampling gdy przegladarka zignoruje sampleRate 8000, webm z
//   MediaRecorder, sprzatanie (tracks/ctx/processor)
// - decodeAudioFile: decodeAudioData -> downmix -> resample 8k (realne
//   helpery z vos.js), tor plikowy z kandydatem Opus z prawdziwego WASM
// - playWebm: natywny decodeAudioData ORAZ fallback Safari (demuxOpusWebM
//   + dekoder WASM -> playPcm 48k)
// Roznica legow: Dargoth injectuje syntetyke przez sandbox vm (extraSandbox);
// www to zwykly ESM wiec podkladamy globalThis (AudioContext, MediaRecorder,
// navigator.mediaDevices) i przełączamy aktywny kit po stronach (operacje
// sa scisle sekwencyjne: A nagrywa/wysyla, B dopiero dekoduje/gra).
// Kodeki (codec2/opus) sa PRAWDZIWE (WASM z bundle'a base64).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { createWebVosAdapter } from "../src/arkadia_arkszept/arkszept_audio.js";
import createArkszeptCodec2 from "../src/arkadia_arkszept/arkszept_codec2.js";
import { muxOpusWebM } from "../src/arkadia_arkszept/webm.js";
import { CODEC2_WASM_B64 } from "../src/arkadia_arkszept/vos_wasm.js";
import { compileWorklet } from "./audio_worklet_testkit.mjs";

const tick = () => new Promise((r) => setTimeout(r, 20));
const payloadOf = (cmd) => cmd.slice(cmd.lastIndexOf(" ") + 1);

async function waitFor(fn, what, timeoutMs = 15000) {
  const t0 = Date.now();
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() - t0 > timeoutMs) throw new Error(`waitFor timeout: ${what}`);
    await new Promise((r) => setTimeout(r, 25));
  }
}

// ---------------- referencyjny round-trip codec2 (swiezy modul) ----------------
function wasmFromB64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function refC2() {
  return createArkszeptCodec2({ wasmBinary: wasmFromB64(CODEC2_WASM_B64) });
}
async function refRoundTrip(pcm, codecId) {
  const M = await refC2();
  const enc = M._c2_create(codecId);
  const spf = M._c2_samples_per_frame(enc);
  const bpf = M._c2_bytes_per_frame(enc);
  const frames = Math.floor(pcm.length / spf);
  const pcmPtr = M._malloc(spf * 2);
  const bitsPtr = M._malloc(bpf);
  const bits = new Uint8Array(frames * bpf);
  for (let f = 0; f < frames; f++) {
    M.HEAPU8.set(new Uint8Array(pcm.buffer, pcm.byteOffset + f * spf * 2, spf * 2), pcmPtr);
    M._c2_encode(enc, pcmPtr, bitsPtr);
    bits.set(M.HEAPU8.slice(bitsPtr, bitsPtr + bpf), f * bpf);
  }
  M._c2_destroy(enc);
  const dec = M._c2_create(codecId);
  const out = new Int16Array(frames * spf);
  for (let f = 0; f < frames; f++) {
    M.HEAPU8.set(bits.subarray(f * bpf, (f + 1) * bpf), bitsPtr);
    M._c2_decode(dec, bitsPtr, pcmPtr);
    out.set(new Int16Array(M.HEAPU8.buffer, pcmPtr, spf), f * spf);
  }
  M._c2_destroy(dec);
  M._free(pcmPtr);
  M._free(bitsPtr);
  return out;
}
// float -1..1 -> int16 dokladnie jak produkcyjny stop()
function floatToInt16(frames) {
  const total = frames.reduce((n, c) => n + c.length, 0);
  const pcm = new Int16Array(total);
  let off = 0;
  for (const f of frames) {
    for (let i = 0; i < f.length; i++) {
      pcm[off + i] = Math.round(Math.max(-1, Math.min(1, f[i])) * 32767);
    }
    off += f.length;
  }
  return pcm;
}

// ---------------- syntetyczny Web Audio (globalThis) ----------------
// Jeden mutowalny env; test przełącza aktywny kit per strona (useKit).
const env = { kit: null };
const origNavDesc = Object.getOwnPropertyDescriptor(globalThis, "navigator");
const hadAudioContext = "AudioContext" in globalThis;
const hadMediaRecorder = "MediaRecorder" in globalThis;
const origAC = globalThis.AudioContext;
const origMR = globalThis.MediaRecorder;
const origAudioWorkletNode = globalThis.AudioWorkletNode;
const origCreateObjectURL = Object.getOwnPropertyDescriptor(URL, "createObjectURL");
const origRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, "revokeObjectURL");

class RoutedAudioContext {
  constructor(o = {}) { return new env.kit.FakeAudioContext(o); }
}
class RoutedAudioWorkletNode {
  constructor(ctx, name) { return new env.kit.FakeAudioWorkletNode(ctx, name); }
}
class RoutedMediaRecorder {
  static isTypeSupported(m) { return env.kit.FakeMediaRecorder.isTypeSupported(m); }
  constructor(stream, o) { return new env.kit.FakeMediaRecorder(stream, o); }
}
function installGlobals() {
  globalThis.AudioContext = RoutedAudioContext;
  globalThis.MediaRecorder = RoutedMediaRecorder;
  globalThis.AudioWorkletNode = RoutedAudioWorkletNode;
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: (blob) => env.kit.createObjectURL(blob) });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: (url) => env.kit.revokeObjectURL(url) });
  Object.defineProperty(globalThis, "navigator", {
    value: new Proxy({}, {
      get: (t, k) => (k === "mediaDevices" ? env.kit.navigator.mediaDevices : undefined),
    }),
    configurable: true,
    writable: true,
  });
}
function restoreGlobals() {
  if (origNavDesc) Object.defineProperty(globalThis, "navigator", origNavDesc);
  else delete globalThis.navigator;
  if (hadAudioContext) globalThis.AudioContext = origAC;
  else delete globalThis.AudioContext;
  if (hadMediaRecorder) globalThis.MediaRecorder = origMR;
  else delete globalThis.MediaRecorder;
  if (origAudioWorkletNode) globalThis.AudioWorkletNode = origAudioWorkletNode;
  else delete globalThis.AudioWorkletNode;
  if (origCreateObjectURL) Object.defineProperty(URL, "createObjectURL", origCreateObjectURL);
  else delete URL.createObjectURL;
  if (origRevokeObjectURL) Object.defineProperty(URL, "revokeObjectURL", origRevokeObjectURL);
  else delete URL.revokeObjectURL;
}
installGlobals();
after(() => restoreGlobals());
function useKit(kit) { env.kit = kit; }

function makeKit(opts = {}) {
  const kit = {
    honorRate: opts.honorRate !== false, // false = przegladarka ignoruje 8k
    mediaRecorder: opts.mediaRecorder === true,
    recorderBytes: opts.recorderBytes || null,
    decodeBehaviors: opts.decodeBehaviors || null, // kolejka (ab, ctx) => buffer | throw
    ffConnectThrows: opts.ffConnectThrows === true,
    deviceRate: 44100,
    gUMConstraints: [],
    tracks: [],
    contexts: [],
    played: [], // {sampleRate, length, ch0: Float32Array}
    decodeCalls: 0,
    blobs: new Map(),
    nextBlobUrl: 0,
    createdUrls: 0,
    revokedUrls: 0,
  };
  kit.createObjectURL = (blob) => {
    const url = "blob:prod-adapter-test-" + (++kit.nextBlobUrl);
    kit.blobs.set(url, blob);
    kit.createdUrls += 1;
    return url;
  };
  kit.revokeObjectURL = (url) => {
    kit.blobs.delete(url);
    kit.revokedUrls += 1;
  };
  kit.sine = (n, amp = 0.5, freq = 440, rate = 8000) => {
    const f = new Float32Array(n);
    for (let i = 0; i < n; i++) f[i] = amp * Math.sin((2 * Math.PI * freq * i) / rate);
    return f;
  };
  kit.rms = (arr) => {
    let s = 0;
    for (const v of arr) s += v * v;
    return Math.sqrt(s / Math.max(1, arr.length));
  };
  kit.pump = (frame) => {
    const ctx = kit.contexts.find((c) => c.processorNode && !c.closed);
    if (!ctx || !ctx.processorNode.processor) {
      throw new Error("brak aktywnego procesora - start() nie podpial toru audio");
    }
    const output = new Float32Array(frame.length).fill(9);
    ctx.processorNode.processor.process([[frame]], [[output]]);
    if (!output.every((v) => v === 0)) throw new Error("worklet przepuscil mikrofon na output");
  };

  kit.FakeAudioContext = class {
    constructor(o = {}) {
      this.sampleRate = kit.honorRate ? (o.sampleRate || kit.deviceRate) : 48000;
      this.requestedRate = o.sampleRate || null;
      this.state = "running";
      this.destination = {};
      this.closed = false;
      this.audioWorklet = {
        addModule: async (url) => {
          const blob = kit.blobs.get(url);
          if (!blob) throw new Error("Blob URL workleta zostal zwolniony przed addModule");
          const source = await blob.text();
          this.compiledWorklet = compileWorklet(source, this.sampleRate);
        },
      };
      kit.contexts.push(this);
    }
    createMediaStreamSource() {
      const ctx = this;
      return {
        connect() {
          if (kit.ffConnectThrows && ctx.requestedRate && ctx.requestedRate !== kit.deviceRate) {
            const e = new Error("fake firefox: connect miedzy roznymi sample-rate");
            e.name = "NotSupportedError";
            throw e;
          }
        },
        disconnect() {},
      };
    }
    createBuffer(ch, len, rate) {
      const data = Array.from({ length: ch }, () => new Float32Array(len));
      return { numberOfChannels: ch, length: len, sampleRate: rate, getChannelData: (c) => data[c] };
    }
    createBufferSource() {
      const self = this;
      return {
        buffer: null, onended: null,
        connect() {},
        start() {
          const b = this.buffer;
          kit.played.push({
            sampleRate: b.sampleRate, length: b.length,
            ch0: new Float32Array(b.getChannelData(0)),
          });
          setTimeout(() => { if (this.onended) this.onended(); }, 0);
          void self;
        },
      };
    }
    async decodeAudioData(ab) {
      kit.decodeCalls += 1;
      if (!kit.decodeBehaviors) throw new Error("fake: decodeAudioData bez impl");
      const b = kit.decodeBehaviors.shift();
      if (!b) throw new Error("fake: nieoczekiwany dodatkowy decodeAudioData");
      return b(ab, this);
    }
    async resume() { this.state = "running"; }
    async close() { this.closed = true; }
  };

  kit.FakeAudioWorkletNode = class {
    constructor(ctx, name) {
      if (name !== "arkszept-pcm") throw new Error("zla nazwa procesora");
      if (!ctx.compiledWorklet) throw new Error("brak zaladowanego workleta");
      const node = this;
      node.disconnected = false;
      const workletPort = {
        onmessage: null,
        postMessage(data) {
          queueMicrotask(() => { if (node.port.onmessage) node.port.onmessage({ data }); });
        },
      };
      node.port = {
        onmessage: null,
        postMessage(data) {
          queueMicrotask(() => { if (workletPort.onmessage) workletPort.onmessage({ data }); });
        },
      };
      node.processor = ctx.compiledWorklet.create(workletPort);
      ctx.processorNode = node;
    }
    connect() {}
    disconnect() { this.disconnected = true; }
  };

  kit.FakeMediaRecorder = class {
    static isTypeSupported(m) { return kit.mediaRecorder && m.includes("opus"); }
    constructor(stream, o) { this.state = "inactive"; kit.recorderOpts = o; }
    start() { this.state = "recording"; }
    stop() {
      this.state = "inactive";
      const bytes = kit.recorderBytes || new TextEncoder().encode("FAKEWEBM-CHUNK");
      const half = Math.floor(bytes.length / 2);
      const c1 = bytes.subarray(0, half), c2 = bytes.subarray(half);
      if (this.ondataavailable) {
        this.ondataavailable({ data: new Blob([c1]) });
        this.ondataavailable({ data: new Blob([c2]) });
      }
      setTimeout(() => { if (this.onstop) this.onstop(); }, 0);
    }
  };

  kit.navigator = {
    mediaDevices: {
      getUserMedia: async (constraints) => {
        kit.gUMConstraints.push(constraints);
        const track = { stopped: false, stop() { this.stopped = true; } };
        kit.tracks.push(track);
        return { getTracks: () => [track] };
      },
    },
  };
  return kit;
}

// ---------------- instancje z PRODUKCYJNYM adapterem ----------------

function makeLogic(charName, opts = {}) {
  const storage = new Map();
  const sent = [];
  const events = [];
  const logic = createArkszeptLogic({
    sendCommand: async (cmd) => { sent.push(cmd); },
    printLine: () => {},
    storageGet: (k) => (storage.has(k) ? storage.get(k) : null),
    storageSet: (k, v) => { storage.set(k, String(v)); return true; },
    storageRemove: (k) => { storage.delete(k); },
    currentChar: () => charName,
    setTimeoutFn: (cb, ms) => ({ cb, ms, dead: false }),
    clearTimeoutFn: (t) => { if (t) t.dead = true; },
    randomBytes: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
    cryptoSubtle: globalThis.crypto.subtle,
    onEvent: (name, payload) => { events.push({ name, payload }); },
    audio: createWebVosAdapter(), // KLUCZ W5.6: produkcja, nie fake
    ...opts,
  });
  logic.init();
  return { logic, storage, sent, events };
}

// fala 3: symulacja klienta bez Opusa (enkoder rzuca) — dieta mic
// niedostepna, drabinka schodzi na Codec2 jak przedtem
function noOpusAudio() {
  const a = createWebVosAdapter();
  a.encodeOpusWebm = async () => { throw new Error("brak Opusa (symulacja)"); };
  return a;
}

async function setupProd(optsA = {}, optsB = {}) {
  const kitA = makeKit(optsA.kit || {});
  const kitB = makeKit(optsB.kit || {});
  const A = makeLogic("adal", optsA.deps || {});
  const B = makeLogic("boria", optsB.deps || {});
  A.kit = kitA; B.kit = kitB;
  // refillSpareKeyPair() jest asynchroniczny — bez tykniecia pair()
  // pada "Nie udało się wygenerować kluczy" (panel_voice ma ten sam
  // warmup przez await tick() po budowie panelu)
  await tick(); await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  await B.logic.addContact("Adal", "adala", "adalowa");
  useKit(kitA);
  await A.logic.pair("Boria");
  const offer = payloadOf(A.sent[A.sent.length - 1]);
  A.logic.onLine("Szepczesz do Boria: " + offer);
  B.logic.onLine("Adal szepcze do ciebie: " + offer);
  await waitFor(
    () => B.logic.getContact("Adal").history.some((e) => e.text === "Oferta parowania od Adal"),
    "oferta parowania zostala przetworzona przez B");
  useKit(kitB);
  await B.logic.accept("Adal");
  const acc = payloadOf(B.sent[B.sent.length - 1]);
  B.logic.onLine("Szepczesz do Adal: " + acc);
  A.logic.onLine("Boria szepcze do ciebie: " + acc);
  await waitFor(
    () => A.logic.getContact("Boria").machine.state === "sparowany" &&
      B.logic.getContact("Adal").machine.state === "sparowany",
    "obie strony maja aktywna sesje");
  return { A, B };
}

// v1.8 V6: cooldown 120 s globalny — sekwencje wielu glosowek czyscza LS
function clearVosCooldown(inst) {
  inst.storage.delete("arkszept.v3.vos.cooldown");
  inst.storage.delete("arkszept.v3.vos.cooldown.src");
}

// nagranie -> podglad; klatki pompujemy MIEDZY start a stop
async function recordFrames(A, frames) {
  clearVosCooldown(A);
  useKit(A.kit);
  const r = await A.logic.startVoice("Boria", ["Boria"]);
  assert.equal(r.ok, true, "startVoice ok");
  await waitFor(
    () => A.kit.contexts.some((c) => c.processorNode && c.processorNode.processor),
    "start() podpial procesor");
  for (const f of frames) A.kit.pump(f);
  const fin = await A.logic.finishVoice();
  assert.equal(fin.ok, true, "finishVoice ok");
  assert.ok(A.logic.voicePreview(), "podglad glosowki po stop");
}

// wysylka podgladu + dostarczenie szeptu do B (B dekoduje/gra na swoim
// kicie). sendVoice rozwiazuje sie po ECHU serwera u nadawcy (noga
// delivered) — jak w voice_send.test.mjs: najpierw czekamy na ramke,
// potem pchamy dostawe do B, CZEKAMY az B zagra (asynchroniczny
// decodeAndDispatch + vosPump gra na AKTYWNYM kicie — nie wolno
// przelaczac na kit A przed koncem odtwarzania), na koniec echo do A
// i await wysylki.
async function sendAndDeliver(A, B, bearer) {
  const tel = bearer === "telepatia";
  const wireRe = tel ? /^pomysl do borii /i : /^szepnij borii /i;
  const bDelivery = tel
    ? "W twoim umysle rozbrzmiewa glos Adala: "
    : "Adal szepcze do ciebie: ";
  const aEcho = tel ? "Myslisz do Borii: " : "Szepczesz do Boria: ";
  useKit(A.kit);
  const sentBefore = A.sent.length;
  const playedBefore = B.kit.played.length;
  const pSend = A.logic.sendVoice("Boria", ["Boria"]);
  await waitFor(() => A.sent.length > sentBefore, "ramka glosowa na drucie");
  // telepatia ma budzet 2 linii — ramka glosowa moze isc na KILKU
  // liniach; czekamy az drut ucichnie i dostarczamy wszystkie
  await tick();
  const wires = A.sent.slice(sentBefore);
  for (const w of wires) assert.match(w, wireRe, "drut niesie glosowke (" + bearer + ")");
  useKit(B.kit);
  for (const w of wires) B.logic.onLine(bDelivery + payloadOf(w));
  await waitFor(() => B.kit.played.length > playedBefore, "B odtworzylo glosowke");
  useKit(A.kit);
  for (const w of wires) A.logic.onLine(aEcho + payloadOf(w));
  const r = await pSend;
  assert.equal(r.ok, true, "sendVoice ok: " + JSON.stringify(r.failed || r.skipped));
  return B.kit.played[B.kit.played.length - 1];
}

function lastStatusText(inst, re) {
  const e = inst.events.filter((x) => x.name === "status" && re.test(x.payload.text));
  return e.length ? e[e.length - 1].payload.text : "";
}

// ---------------- testy (1:1 z twinem Dargotha) ----------------

test("mikrofon -> PCM int16 -> codec2 -> drut -> odtwarzanie u B; constraints i sprzatanie", async () => {
  const { A, B } = await setupProd({ deps: { audio: noOpusAudio() } });
  // bez caps 0x20 plan bierze Codec2 analitycznie (drabinka 1.1.0) —
  // awaria enkodera Opus nie jest warunkiem wyboru kodeka
  A.logic.getContact("Boria").machine.peerCaps = 0x17;
  // 1,024 s sinusa 440 Hz @ 8k (2 klatki po 4096 probek)
  const micFrames = [A.kit.sine(4096), A.kit.sine(4096)];
  await recordFrames(A, micFrames);
  // constraints mikrofonu: mono + echokancelaria + noise + AGC (spec 16.6)
  const c = A.kit.gUMConstraints[0];
  assert.equal(c.audio.channelCount, 1, "mono");
  assert.equal(c.audio.echoCancellation, true, "echokancelaria");
  assert.equal(c.audio.noiseSuppression, true, "noise suppression");
  assert.equal(c.audio.autoGainControl, true, "AGC");
  // AudioContext zadany z 8k; po stop: tor rozlaczony, ctx zamkniety, track stop
  const recCtx = A.kit.contexts.find((x) => x.processorNode);
  assert.equal(recCtx.requestedRate, 8000);
  assert.equal(recCtx.processorNode.disconnected, true, "processor rozlaczony");
  assert.equal(recCtx.closed, true, "ctx zamkniety");
  assert.equal(A.kit.tracks[0].stopped, true, "track zatrzymany");

  const p = await sendAndDeliver(A, B, "szept");
  // B odebralo i odtworzylo (codec2 3200): dlugosc ~1 s, 8k
  assert.equal(p.sampleRate, 8000, "B gra w 8k (tor codec2)");
  assert.ok(Math.abs(p.length - 8192) / 8192 < 0.08, `dlugosc ~8192, jest ${p.length}`);
  // PCM z drutu IDENTYCZNE z referencyjnym round-tripem codec2 3200
  // (deterministyczny): dowodzi, ze tor mikrofon->int16->encode->drut->
  // decode->glosniki niczego nie przekreca.
  const pcm = floatToInt16(micFrames);
  const ref = await refRoundTrip(pcm, 0); // codec2 3200
  assert.equal(p.length, ref.length, "dlugosc jak referencja");
  let maxDiff = 0;
  for (let i = 0; i < ref.length; i++) {
    maxDiff = Math.max(maxDiff, Math.abs(p.ch0[i] - ref[i] / 32768));
  }
  assert.ok(B.kit.rms(p.ch0) > 0.02, "nie cisza");
  assert.ok(maxDiff < 1e-6, `max roznica probki vs referencja: ${maxDiff}`);
});

test("przegladarka ignoruje sampleRate 8000 -> stop() resampluje do 8k", async () => {
  const { A, B } = await setupProd({ kit: { honorRate: false }, deps: { audio: noOpusAudio() } });
  A.logic.getContact("Boria").machine.peerCaps = 0x17; // tor Codec2 w tescie
  // 1 s sinusa @ 48k (12 klatek po 4096)
  const frames = Array.from({ length: 12 }, () => A.kit.sine(4096, 0.5, 440, 48000));
  await recordFrames(A, frames);
  const recCtx = A.kit.contexts.find((x) => x.processorNode);
  assert.equal(recCtx.sampleRate, 48000, "ctx raportuje 48000 mimo prosby o 8k");
  const p = await sendAndDeliver(A, B, "szept");
  assert.equal(p.sampleRate, 8000);
  // 49152 probek @48k -> ~8192 @8k; bez resamplingu drut dostalby 6x za dlugo
  assert.ok(Math.abs(p.length - 8192) / 8192 < 0.1, `dlugosc ~8192 po resamplingu, jest ${p.length}`);
});

test("5.6: mikrofon 48 kHz tlumi alias 2 kHz z tonu 6 kHz o co najmniej 65 procent", async () => {
  const kit = makeKit({ honorRate: false });
  useKit(kit);
  const adapter = createWebVosAdapter();
  await adapter.start();
  await waitFor(
    () => kit.contexts.some((c) => c.processorNode && c.processorNode.processor),
    "start() podpial procesor przed pomiarem aliasu");
  const tone = kit.sine(48000, 0.8, 6000, 48000);
  for (let offset = 0; offset < tone.length; offset += 4096) {
    kit.pump(tone.subarray(offset, Math.min(offset + 4096, tone.length)));
  }
  const result = await adapter.stop();
  assert.equal(result.sampleRate, 8000);
  assert.equal(result.pcm.length, 8000);

  const source = floatToInt16([tone]);
  const decimated = new Int16Array(8000);
  for (let i = 0; i < decimated.length; i++) decimated[i] = source[i * 6];
  const amplitude2k = (pcm) => {
    let re = 0;
    let im = 0;
    for (let i = 0; i < pcm.length; i++) {
      const phase = (2 * Math.PI * 2000 * i) / 8000;
      re += (pcm[i] / 32768) * Math.cos(phase);
      im -= (pcm[i] / 32768) * Math.sin(phase);
    }
    return (2 * Math.hypot(re, im)) / pcm.length;
  };
  const before = amplitude2k(decimated);
  const after = amplitude2k(result.pcm);
  const reduction = 1 - after / before;
  assert.ok(before > 0.79, `kontrola tonu przed filtrem: ${before}`);
  assert.ok(reduction >= 0.65, `redukcja aliasu ${(reduction * 100).toFixed(2)}% < 65%`);
});

test("firefox: ctx 8k honorowany, ale connect MediaStreamSource rzuca NotSupportedError -> fallback na natywny rate + resample w stop()", async () => {
  // Zmierzone e2e na firefox-1495 (PW 1.56, 2026-09-22): konstruktor
  // AudioContext({sampleRate:8000}) dziala, ale connect zrodla ze strumienia
  // 44.1k do grafu 8k rzuca NotSupportedError (FF nie resampluje miedzy
  // rate). Na starym kodzie start() rzucalo i UI pokazywalo "Brak dostepu
  // do mikrofonu" - glosowki byly zlamane na calym Firefoksie.
  const { A, B } = await setupProd({ kit: { ffConnectThrows: true }, deps: { audio: noOpusAudio() } });
  A.logic.getContact("Boria").machine.peerCaps = 0x17; // tor Codec2 w tescie
  // ~1,02 s sinusa 440 Hz w natywnym rate urzadzenia (11 klatek po 4096 @44.1k)
  const frames = Array.from({ length: 11 }, () => A.kit.sine(4096, 0.5, 440, 44100));
  await recordFrames(A, frames);
  const ctxs = A.kit.contexts;
  assert.equal(ctxs.length, 2, "dwie proby grafu: 8k (rzuca) + fallback");
  assert.equal(ctxs[0].requestedRate, 8000);
  assert.equal(ctxs[0].closed, true, "ctx 8k zamkniety po NotSupportedError");
  assert.equal(ctxs[1].requestedRate, null, "fallback bez jawnego sampleRate");
  assert.equal(ctxs[1].sampleRate, 44100, "fallback w natywnym rate 44.1k");
  const p = await sendAndDeliver(A, B, "szept");
  assert.equal(p.sampleRate, 8000, "B gra w 8k (tor codec2)");
  // 45056 probek @44.1k -> ~8176 @8k decymacja w stop(); energia sinusa zyje
  assert.ok(Math.abs(p.length - 8176) / 8176 < 0.1, `dlugosc ~8176 po fallback+resample, jest ${p.length}`);
  assert.ok(B.kit.rms(p.ch0) > 0.02, "nie cisza");
});

test("plik: realny decodeAudioFile (downmix stereo->mono + resample 44.1k->8k) + Opus WASM + fallback Safari u B", async () => {
  // A: decodeAudioData zwraca stereo 44.1k: lewy sinus 0.6, prawy cisza
  const left = (() => { const f = new Float32Array(22050); for (let i = 0; i < f.length; i++) f[i] = 0.6 * Math.sin((2 * Math.PI * 440 * i) / 44100); return f; })();
  const right = new Float32Array(22050);
  const kitA = {
    decodeBehaviors: [
      (ab, ctx) => {
        assert.equal(ctx.closed, false, "tmp ctx jeszcze otwarty przy decode");
        return { numberOfChannels: 2, length: 22050, sampleRate: 44100, getChannelData: (ch) => (ch === 0 ? left : right) };
      },
    ],
  };
  // B: natywny decodeAudioData RZUCA -> fallback Safari (demux + WASM)
  const kitB = { decodeBehaviors: [() => { throw new Error("fake: brak natywnego webm/opus (Safari)"); }] };
  const { A, B } = await setupProd({ kit: kitA }, { kit: kitB });

  useKit(A.kit);
  const bytes = new TextEncoder().encode("REALNA-SCIEZKA-DECODE" + "y".repeat(64));
  const r = await A.logic.voiceProcessFile("Boria", ["Boria"], bytes, "nuta.mp3");
  assert.equal(r.ok, true, "voiceProcessFile ok");
  assert.ok(A.logic.voicePreview(), "podglad po realnym decodeAudioFile");
  // tmp ctx z decodeAudioFile zamkniety w finally
  assert.ok(
    A.kit.contexts.some((c) => c.closed),
    "tmp ctx zamkniety");

  const p = await sendAndDeliver(A, B, "szept");
  assert.equal(p.sampleRate, 48000, "fallback Safari gra przez playPcm 48k");
  // 0.5 s @ 48k = 24000 probek (kwantyzacja ramek opus +/-8%)
  assert.ok(Math.abs(p.length - 24000) / 24000 < 0.08, `dlugosc ~24000, jest ${p.length}`);
  // downmix stereo: (0.6 sine + cisza)/2 -> amplituda 0.3
  const expectRms = 0.3 / Math.sqrt(2);
  const outRms = B.kit.rms(p.ch0);
  assert.ok(
    outRms > expectRms * 0.5 && outRms < expectRms * 1.5,
    `RMS po downmixie+opus: oczekiwane ~${expectRms.toFixed(3)}, jest ${outRms.toFixed(3)}`);
});

test("plik: decodeAudioData rzuca -> status bledu, zero podgladu i wysylki", async () => {
  const { A } = await setupProd({ kit: { decodeBehaviors: [() => { throw new Error("fake: zly format"); }] } });
  useKit(A.kit);
  const bytes = new TextEncoder().encode("SMIECI" + "z".repeat(64));
  const sentBefore = A.sent.length;
  const r = await A.logic.voiceProcessFile("Boria", ["Boria"], bytes, "zly.bin");
  assert.equal(r.ok, false);
  assert.match(lastStatusText(A, /Format nieobsługiwany/), /Format nieobsługiwany/);
  assert.equal(A.logic.voicePreview(), null, "zero podgladu");
  assert.equal(A.sent.length, sentBefore, "zero wysylki");
});

test("fala 3: dieta z deterministycznego enkodera; drut = diet (codec 6); B dekoduje natywnie", async () => {
  // W7 + fala 3: MediaRecorder wykreslony — dieta mic powstaje z
  // encodeOpusWebm(capped.pcm) w finishVoice (WebKit-safe). Drut niesie
  // diet (codec 6); B odpakowuje diet, muxuje z powrotem do WebM i
  // dekoduje natywnie. Bitrate tieru pina voice_mic_diet.test.mjs.
  const pcm48 = new Float32Array(24000).fill(0.1);
  let decodeCalls = 0;
  const kitB = {
    decodeBehaviors: [
      (ab) => {
        decodeCalls += 1;
        return { numberOfChannels: 1, length: 24000, sampleRate: 48000, getChannelData: () => pcm48 };
      },
    ],
  };
  const { A, B } = await setupProd({}, { kit: kitB });
  await recordFrames(A, [A.kit.sine(4096), A.kit.sine(4096)]);
  assert.equal(A.kit.recorderOpts, undefined, "MediaRecorder nie istnieje (fala 3)");
  const plan = A.logic.voicePlan("Boria", ["Boria"]);
  assert.equal(plan.variants[0].codecId, 6, "drabinka bierze diet-Opus z nagrania");
  const p = await sendAndDeliver(A, B, "szept");
  assert.ok(decodeCalls > 0, "B zdekodowal webm z repackowanej diety");
  assert.equal(p.sampleRate, 48000, "B odtworzyl natywnie");
  assert.ok(B.kit.rms(p.ch0) > 0.02, "nie cisza");
});

test("nagranie solo-tele 20.5 s: cap 15 460 ms tnie nagranie, drabinka schodzi do codec2 2400; drut = referencja WASM", async () => {
  // drabinka 1.2.0: cap nagrania tele = cap najgorszego rungu budzetu 2
  // linii (4640 B) = 15 460 ms; 20.48 s przycinane przy finish; po
  // przycieciu: Opus nie miesci, 3200 (6184 B) nie miesci, 2400 =
  // 773 x 6 = 4638 B <= 4640 wchodzi — szczebel 1 ("radiowa").
  // 1300 (dawny spadek) wypadl z drabinki — odbior tylko.
  const { A, B } = await setupProd();
  await A.logic.setBearer("Boria", "telepatia");
  const micFrames = Array.from({ length: 40 }, () => A.kit.sine(4096));
  await recordFrames(A, micFrames); // 40 x 4096 @8k = 20.48 s (> 15 460 cap)
  const plan = A.logic.voicePlan("Boria", ["Boria"]);
  assert.equal(plan.variants[0].codecId, 1, "szczebel 2400 (radiowa) po przycieciu do capu");
  const p = await sendAndDeliver(A, B, "telepatia");
  assert.equal(p.sampleRate, 8000, "B gra w 8k (tor codec2)");
  // PCM z drutu IDENTYCZNE z referencyjnym round-tripem codec2 2400
  // (deterministyczny) na PRZYCITYM PCM: dowodzi, ze cap i tor niczego
  // nie przekrecaja.
  const pcmAll = floatToInt16(micFrames);
  const pcm = pcmAll.slice(0, 15460 * 8); // cap 15 460 ms @8k = 123 680 probek
  const ref = await refRoundTrip(pcm, 1); // codec2 2400
  assert.equal(p.length, ref.length, "dlugosc jak referencja");
  let maxDiff = 0;
  for (let i = 0; i < ref.length; i++) {
    maxDiff = Math.max(maxDiff, Math.abs(p.ch0[i] - ref[i] / 32768));
  }
  assert.ok(B.kit.rms(p.ch0) > 0.02, "nie cisza");
  assert.ok(maxDiff < 1e-6, `max roznica probki vs referencja: ${maxDiff}`);
});

test("sekwencja cross-mode w jednej instancji (3200 potem 2400): brudny modul dekoduje sie poprawnie", async () => {
  // Udokumentowana cecha tego builda codec2 WASM: modul z historia trybu
  // 3200 produkuje dla 2400 minimalnie inne (ale w pelni poprawne) bity.
  // Ten test pina, ze taka sekwencja w JEDNEJ instancji A konczy sie u B
  // audio zgodnym ze swieza referencja z tolerancja szumu (<= 1e-3).
  // drabinka 1.2.0: drugi schodek to 2400 (1300 wypadl z nadawczej
  // drabinki); tele 20.48 s przycinane do capu 15 460 ms.
  const { A, B } = await setupProd({ deps: { audio: noOpusAudio() } });
  A.logic.getContact("Boria").machine.peerCaps = 0x17; // tor Codec2 w tescie
  await recordFrames(A, [A.kit.sine(4096), A.kit.sine(4096)]); // 1.024 s -> 3200
  let plan = A.logic.voicePlan("Boria", ["Boria"]);
  assert.equal(plan.variants[0].codecId, 0, "szczebel 3200 (dobra radiowa)");
  await sendAndDeliver(A, B, "szept");
  // solo-szept ma budzet tier-6 — drugi schodek do 2400 wymaga nosnika
  // telepatia (budzet 2 linii); recordFrames czysci cooldown V6
  await A.logic.setBearer("Boria", "telepatia");
  const micFrames = Array.from({ length: 40 }, () => A.kit.sine(4096));
  await recordFrames(A, micFrames); // 20.48 s -> cap 15 460 ms -> 2400
  plan = A.logic.voicePlan("Boria", ["Boria"]);
  assert.equal(plan.variants[0].codecId, 1, "szczebel 2400 (radiowa) po przycieciu");
  const p = await sendAndDeliver(A, B, "telepatia");
  assert.equal(p.sampleRate, 8000);
  const pcmAll = floatToInt16(micFrames);
  const ref = await refRoundTrip(pcmAll.slice(0, 15460 * 8), 1);
  assert.equal(p.length, ref.length);
  let maxDiff = 0;
  for (let i = 0; i < ref.length; i++) {
    maxDiff = Math.max(maxDiff, Math.abs(p.ch0[i] - ref[i] / 32768));
  }
  assert.ok(B.kit.rms(p.ch0) > 0.02, "nie cisza");
  // zmierzony szum stanu globalnego: max 25 LSB = 7.6e-4; zapas x1.3
  assert.ok(maxDiff < 1e-3, `cross-mode max roznica vs referencja: ${maxDiff}`);
});
