// Fala W5-krok 2: odtwarzanie odebranych wiadomości głosowych — logika 1:1
// z rp 4.0.2 (dispatchInner voice L1335 / vosPlayEntry L6490 / vosPump L6505 /
// vosEnqueue L6520 / vosPurgeContact L6544 + wipe L1414/L5380). Kolejka
// sekwencyjna, cap 4 (anty-spam), autoplay globalny + mute per kontakt,
// replay ręczny omija cap. Panel (dymek ▶, ikona mute) = W5-krok 3.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { muxOpusWebM } from "../src/arkadia_arkszept/webm.js";

const tick = () => new Promise((r) => setTimeout(r, 20));
const payloadOf = (cmd) => cmd.slice(cmd.lastIndexOf(" ") + 1);

async function waitFor(fn, what, timeoutMs = 15000) {
  const t0 = Date.now();
  for (;;) {
    const value = fn();
    if (value) return value;
    if (Date.now() - t0 > timeoutMs) throw new Error(`waitFor timeout: ${what}`);
    await new Promise((r) => setTimeout(r, 25));
  }
}

// fake deps.audio z logiem odtwarzania i holdem (deterministyczna kolejka)
function makeFakeAudio(opts = {}) {
  const bpf = { 0: 8, 1: 6, 2: 7, 3: 4 };
  return {
    started: 0,
    played: [], // {kind:'pcm'|'webm', ...}
    holdPlay: false,
    playWaiters: [],
    releasePlay() { for (const r of this.playWaiters.splice(0)) r(); },
    failDecode: false,
    durationMs: opts.durationMs ?? 1200,
    // fala 3: dieta mic z deterministycznego enkodera (zob. voice_send)
    withOpus: opts.withOpus ?? false,
    async start() { this.started += 1; },
    async stop() {
      const sr = 8000;
      const n = Math.round((this.durationMs * sr) / 1000);
      const pcm = new Int16Array(n);
      for (let i = 0; i < n; i++) pcm[i] = Math.round(8000 * Math.sin((2 * Math.PI * 440 * i) / sr));
      return { pcm, sampleRate: sr };
    },
    async encodeCodec2(pcm, codecId) {
      const frame = codecId === 2 ? 320 : 160;
      const frames = Math.floor(pcm.length / frame);
      const out = new Uint8Array(frames * bpf[codecId]);
      for (let i = 0; i < out.length; i++) out[i] = (i * 7 + codecId) & 0xff;
      return out;
    },
    async decodeCodec2(bits, codecId) {
      if (this.failDecode) throw new Error("awaria dekodera");
      const frame = codecId === 2 ? 320 : 160;
      return new Int16Array(frame * Math.floor(bits.length / bpf[codecId]));
    },
    async playPcm(pcm, sampleRate) {
      this.played.push({ kind: "pcm", samples: pcm.length, sampleRate });
      if (this.holdPlay) await new Promise((r) => this.playWaiters.push(r));
    },
    async playWebm(bytes) {
      this.played.push({ kind: "webm", bytes: bytes.length });
      if (this.holdPlay) await new Promise((r) => this.playWaiters.push(r));
    },
    async encodeOpusWebm(pcm, fromRate, bitrateBps) {
      if (!this.withOpus) throw new Error("brak opus w fake");
      const payload = new Uint8Array(Math.round(this.durationMs * 0.81)).fill(0x4f);
      return new Uint8Array(muxOpusWebM([payload]));
    },
    async decodeAudioFile() { throw new Error("fake decode: nieznany format"); },
  };
}

function makeLogic(charName, sharedStorage, opts = {}) {
  const storage = sharedStorage || new Map();
  const sent = [];
  const timers = [];
  const statuses = [];
  const logic = createArkszeptLogic({
    sendCommand: async (cmd) => { sent.push(cmd); },
    printLine: () => {},
    storageGet: (k) => (storage.has(k) ? storage.get(k) : null),
    storageSet: (k, v) => { storage.set(k, String(v)); return true; },
    storageRemove: (k) => { storage.delete(k); },
    currentChar: () => charName,
    setTimeoutFn: (cb, ms) => { const t = { cb, ms, dead: false }; timers.push(t); return t; },
    clearTimeoutFn: (t) => { if (t) t.dead = true; },
    randomBytes: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
    cryptoSubtle: globalThis.crypto.subtle,
    onEvent: (name, payload) => { if (name === "status") statuses.push(payload); },
    ...opts,
  });
  logic.init();
  return { logic, storage, sent, timers, statuses };
}

// A nadaje głosówkę do B (1 odbiorca), zwraca wire payload
async function sendVoiceToB(A, B, caption) {
  await A.logic.startVoice("Boria", ["Boria"]);
  await A.logic.finishVoice();
  if (caption) A.logic.setVoiceCaption(caption);
  const sentBefore = A.sent.length;
  const p = A.logic.sendVoice("Boria", ["Boria"]);
  await waitFor(() => A.sent.length > sentBefore, "ramka glosowa na drucie");
  const wire = payloadOf(A.sent[A.sent.length - 1]);
  A.logic.onLine("Szepczesz do Boria: " + wire);
  await p;
  B.logic.onLine("Adal szepcze do ciebie: " + wire);
  await waitFor(
    () => B.logic.getContact("Adal")?.history.at(-1)?.voice,
    "wpis glosowy u odbiorcy"
  );
  return wire;
}

async function setupPair(optsA = {}, optsB = {}) {
  const audioA = optsA.audio || makeFakeAudio();
  const audioB = optsB.audio || makeFakeAudio();
  const A = makeLogic("adal", null, { audio: audioA });
  const B = makeLogic("boria", null, { audio: audioB });
  await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  await B.logic.addContact("Adal", "adala", "adalowi");
  await A.logic.pair("Boria");
  const offer = payloadOf(A.sent[A.sent.length - 1]);
  A.logic.onLine("Szepczesz do Boria: " + offer);
  B.logic.onLine("Adal szepcze do ciebie: " + offer);
  await waitFor(
    () => B.logic.getContact("Adal").history.some((e) => e.text === "Oferta parowania od Adal"),
    "oferta parowania zostala przetworzona przez B");
  await B.logic.accept("Adal");
  const acc = payloadOf(B.sent[B.sent.length - 1]);
  B.logic.onLine("Szepczesz do Adal: " + acc);
  A.logic.onLine("Boria szepcze do ciebie: " + acc);
  await waitFor(
    () => A.logic.getContact("Boria").machine.state === "sparowany" &&
      B.logic.getContact("Adal").machine.state === "sparowany",
    "obie strony maja aktywna sesje");
  // drabinka 1.1.0: bez caps 0x20 plan bierze Codec2 analitycznie —
  // domyslnie tor Codec2 (fake Opusa rzuca); test z withOpus przekazuje
  // peerCaps: 0x37 jawnie
  A.logic.getContact("Boria").machine.peerCaps = optsA.peerCaps ?? 0x17;
  B.logic.getContact("Adal").machine.peerCaps = optsB.peerCaps ?? 0x17;
  return { A, B, audioA, audioB };
}

test("W5.2: odbior — wpis z pelnym voice (nie voicePending) + autoplay decode+playPcm", async () => {
  const { A, B, audioB } = await setupPair();
  await sendVoiceToB(A, B, "powiadomienie");
  const entry = B.logic.getContact("Adal").history.at(-1);
  assert.equal(entry.voicePending, undefined, "placeholder zastąpiony prawdziwym voice");
  assert.ok(entry.voice, JSON.stringify(entry));
  assert.equal(entry.voice.codecId, 0);
  assert.equal(entry.voice.durationMs, 1200);
  assert.equal(entry.voice.caption, "powiadomienie");
  assert.ok(entry.voice.bitstream.length > 0);
  await tick();
  assert.equal(audioB.played.length, 1, "autoplay: jedno odtworzenie");
  assert.equal(audioB.played[0].kind, "pcm");
  assert.equal(audioB.played[0].sampleRate, 8000);
});

test("W5.2: autoplay OFF — brak auto-odtwarzania, replay reczny dziala", async () => {
  const { A, B, audioB } = await setupPair({}, { audio: makeFakeAudio() });
  B.storage.set("arkszept.voice_autoplay", "0");
  await sendVoiceToB(A, B, "cisza w eterze");
  await tick();
  assert.equal(audioB.played.length, 0, "autoplay OFF: nie gra sama");
  const entry = B.logic.getContact("Adal").history.at(-1);
  assert.ok(entry.voice, "wpis zostaje");
  B.logic.replayVoice("Adal", entry);
  await tick();
  assert.equal(audioB.played.length, 1, "replay ręczny omija prefere");
});

test("W5.2: wyciszony kontakt — brak autoplay, wpis z replay zostaje; odciszenie przywraca", async () => {
  const { A, B, audioB } = await setupPair();
  await B.logic.setVoiceMuted("Adal", true);
  await sendVoiceToB(A, B, "pierwsza");
  await tick();
  assert.equal(audioB.played.length, 0);
  const entry = B.logic.getContact("Adal").history.at(-1);
  B.logic.replayVoice("Adal", entry);
  await tick();
  assert.equal(audioB.played.length, 1, "replay działa mimo mute");
  audioB.played.length = 0;
  await B.logic.setVoiceMuted("Adal", false);
  await sendVoiceToB(A, B, "druga");
  await tick();
  assert.equal(audioB.played.length, 1, "odciszenie przywraca autoplay");
  // persist: mute zapisane w kontaktach (panel odtwarza stan po restarcie)
  const raw = JSON.parse(B.storage.get("boria:arkszept.contacts"));
  assert.equal(raw[0].voiceMuted, undefined, "false nie zaśmieca zapisu");
});

test("W5.2: persist mute=true w zapisie kontaktow", async () => {
  const { B } = await setupPair();
  await B.logic.setVoiceMuted("Adal", true);
  const raw = JSON.parse(B.storage.get("boria:arkszept.contacts"));
  assert.equal(raw[0].voiceMuted, true);
});

test("W5.2: kolejka sekwencyjna — druga glosowka czeka na koniec pierwszej", async () => {
  const audioB = makeFakeAudio();
  audioB.holdPlay = true;
  const { A, B, audioB: ab } = await setupPair({}, { audio: audioB });
  await sendVoiceToB(A, B, "jeden");
  await sendVoiceToB(A, B, "dwa");
  await tick();
  assert.equal(ab.played.length, 1, "pierwsza gra (hold), druga czeka w kolejce");
  ab.releasePlay();
  await tick();
  await tick();
  assert.equal(ab.played.length, 2, "druga rusza po zwolnieniu pierwszej");
});

test("W5.2: cap 4 kolejki — piata glosowka odrzucona z wpisem (anty-spam)", async () => {
  const audioB = makeFakeAudio();
  audioB.holdPlay = true;
  const { A, B, audioB: ab } = await setupPair({}, { audio: audioB });
  for (let i = 0; i < 4; i++) await sendVoiceToB(A, B, "g" + i);
  await tick();
  assert.equal(ab.played.length, 1);
  const histBefore = B.logic.getContact("Adal").history.length;
  await sendVoiceToB(A, B, "piata");
  await tick();
  assert.equal(ab.played.length, 1, "piąta nie wchodzi do kolejki");
  const entry = B.logic.getContact("Adal").history.at(-1);
  assert.equal(entry.kind, "info");
  assert.match(entry.text, /kolejka odtwarzania pełna/);
  // wpis głosowy piątej LĄDUJE w historii (jak rp) — odrzucenie tylko dodaje notkę
  const voiceEntry = B.logic.getContact("Adal").history.at(-2);
  assert.ok(voiceEntry.voice, "piąta ma wpis głosowy");
  assert.equal(B.logic.getContact("Adal").history.length, histBefore + 2);
  // ale grająca+3 czekające = 4 na miejscu; zdjęcie holda odpala kolejkę do końca
  ab.holdPlay = false;
  ab.releasePlay();
  await tick();
  await tick();
  await tick();
  await tick();
  assert.equal(ab.played.length, 4);
});

test("W5.2: wipe lokalny czysci historie + kolejke odtwarzania kontaktu", async () => {
  const audioB = makeFakeAudio();
  audioB.holdPlay = true;
  const { A, B, audioB: ab } = await setupPair({}, { audio: audioB });
  await sendVoiceToB(A, B, "do wyciecia");
  await tick();
  assert.equal(ab.played.length, 1);
  // B wyciąga swoją rozmowę z A: wipe lokalny
  B.logic.setBearer("Adal", "szept");
  const p = B.logic.wipe("Adal");
  await tick();
  B.logic.onLine("Szepczesz do Adal: " + payloadOf(B.sent[B.sent.length - 1]));
  await p;
  const c = B.logic.getContact("Adal");
  assert.equal(c.history.length, 0, "wipe lokalny czyści historię od razu (wpis info dodaje dopiero ramka zwrotna)");
  ab.releasePlay();
  await tick();
  await tick();
  assert.equal(ab.played.length, 1, "kolejka wyczyszczona — nic więcej nie gra");
});

test("W5.2: wipe zdalny (dispatchInner) tez czysci kolejke odtwarzania", async () => {
  const audioB = makeFakeAudio();
  audioB.holdPlay = true;
  const { A, B, audioB: ab } = await setupPair({}, { audio: audioB });
  await sendVoiceToB(A, B, "przed wipe");
  await tick();
  assert.equal(ab.played.length, 1);
  // A żąda wipe -> B dostaje ramkę WIPE
  const p = A.logic.wipe("Boria");
  await tick();
  A.logic.onLine("Szepczesz do Boria: " + payloadOf(A.sent[A.sent.length - 1]));
  await p;
  B.logic.onLine("Adal szepcze do ciebie: " + payloadOf(A.sent[A.sent.length - 1]));
  await tick();
  assert.match(B.logic.getContact("Adal").history.at(-1).text, /wyczyszczona/);
  ab.releasePlay();
  await tick();
  await tick();
  assert.equal(ab.played.length, 1, "zdalny wipe też czyści kolejkę");
});

test("W5.2: diet (codec 6) odtwarzany przez playWebm z repackowanego WebM", async () => {
  const { A, B, audioB } = await setupPair({ audio: makeFakeAudio({ withOpus: true }), peerCaps: 0x37 });
  await sendVoiceToB(A, B, "opusowa");
  const entry = B.logic.getContact("Adal").history.at(-1);
  assert.equal(entry.voice.codecId, 6);
  await tick();
  assert.equal(audioB.played.length, 1);
  assert.equal(audioB.played[0].kind, "webm", "diet -> mux z powrotem do WebM -> playWebm");
  assert.ok(audioB.played[0].bytes > 0);
});

test("W5.2: awaria dekodera — status bledu, kolejka jedzie dalej", async () => {
  const audioB = makeFakeAudio();
  audioB.failDecode = true;
  const { A, B, audioB: ab } = await setupPair({}, { audio: audioB });
  await sendVoiceToB(A, B, "niezrozumiala");
  await tick();
  assert.equal(ab.played.length, 0);
  assert.match(B.statuses.at(-1).text, /Błąd odtwarzania wiadomości głosowej/);
  // druga głosówka: nadal się kolejkuje i odtwarza (po ustawieniu failDecode=false)
  ab.failDecode = false;
  await sendVoiceToB(A, B, "zrozumiala");
  await tick();
  assert.equal(ab.played.length, 1);
});
