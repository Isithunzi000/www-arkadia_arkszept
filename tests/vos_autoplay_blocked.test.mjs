import { test } from "node:test";
import assert from "node:assert/strict";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { createWebVosAdapter } from "../src/arkadia_arkszept/arkszept_audio.js";
import { packOpusDiet } from "../src/arkadia_arkszept/webm.js";

const AUTOPLAY_TEXT = "Dźwięk automatyczny wstrzymany — kliknij „Odtwórz ponownie” przy wiadomości głosowej";
const BLOCK_CODE = "ASK_AUDIO_AUTOPLAY_BLOCKED";

function makeFakeTimers() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  return {
    get size() { return timers.size; },
    setTimeoutFn(cb, ms) {
      const id = nextId++;
      timers.set(id, { at: now + (Number(ms) || 0), cb });
      return id;
    },
    clearTimeoutFn(id) { timers.delete(id); },
    advanceBy(ms) {
      now += ms;
      while (true) {
        let bestId = null;
        let bestAt = Infinity;
        for (const [id, t] of timers) {
          if (t.at <= now && t.at < bestAt) { bestId = id; bestAt = t.at; }
        }
        if (bestId === null) break;
        const t = timers.get(bestId);
        timers.delete(bestId);
        t.cb();
      }
    },
  };
}

function makeEntry(codecId = 6) {
  const v = {
    codecId,
    durationMs: 2000,
    bitstream: packOpusDiet([new Uint8Array([0xf8, 0xff, 0xfe])]),
  };
  return { ts: Date.now(), dir: "in", voice: v };
}

async function makeLogicWithAudio(audio) {
  const storage = new Map();
  const events = [];
  const logic = createArkszeptLogic({
    audio,
    sendCommand: async () => {},
    printLine: () => {},
    storageGet: (k) => (storage.has(k) ? storage.get(k) : null),
    storageSet: (k, v) => { storage.set(k, String(v)); return true; },
    storageRemove: (k) => { storage.delete(k); },
    currentChar: () => "Ada",
    setTimeoutFn: (cb, ms) => setTimeout(cb, Math.min(Number(ms) || 0, 5)),
    clearTimeoutFn: (t) => clearTimeout(t),
    randomBytes: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
    cryptoSubtle: globalThis.crypto.subtle,
    onEvent: (name, payload) => { events.push({ name, payload }); },
  });
  logic.init();
  await logic.addContact("Boria", "borii", "borii");
  const statuses = () => events.filter((e) => e.name === "status").map((e) => e.payload);
  return { logic, events, statuses };
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
async function turns(n = 20) { for (let i = 0; i < n; i++) await Promise.resolve(); }

async function waitFor(pred, label, timeoutMs = 2000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (pred()) return;
    await sleep(15);
  }
  assert.ok(pred(), "timeout oczekiwania na: " + label);
}

function makeBlockingFakeAudioContext() {
  const state = { instances: [] };
  class FakeAudioContext {
    constructor() {
      this.state = "suspended";
      this.resumeCalls = 0;
      this.sourcesCreated = 0;
      this.startedNodes = [];
      this.destination = {};
      state.instances.push(this);
    }
    resume() {
      this.resumeCalls += 1;
      return new Promise(() => {}); // wiszace resume poza gestem
    }
    decodeAudioData() {
      const samples = new Float32Array(24000);
      for (let i = 0; i < samples.length; i++) samples[i] = 0.5 * Math.sin((2 * Math.PI * 300 * i) / 48000);
      return Promise.resolve({ length: samples.length, sampleRate: 48000, duration: 0.5, getChannelData: () => samples });
    }
    createBuffer(channels, length, sampleRate) {
      const samples = new Float32Array(length);
      return { length, sampleRate, duration: length / sampleRate, getChannelData: () => samples };
    }
    createBufferSource() {
      this.sourcesCreated += 1;
      const ctx = this;
      const node = {
        buffer: null,
        onended: null,
        connect() {},
        addEventListener() {},
        start() {
          ctx.startedNodes.push(this);
          queueMicrotask(() => { if (typeof this.onended === "function") this.onended(); });
        },
      };
      return node;
    }
  }
  return { state, Ctor: FakeAudioContext };
}

test("vosPlayEntry: blad blokady autoplay dla codecId 6 pokazuje komunikat info i zwalnia kolejke", async () => {
  let calls = 0;
  const audio = {
    playWebm: async () => {
      calls += 1;
      await sleep(5);
      throw Object.assign(new Error("autoplay blocked"), { code: BLOCK_CODE });
    },
  };
  const { logic, statuses } = await makeLogicWithAudio(audio);
  logic.replayVoice("Boria", makeEntry(6));
  logic.replayVoice("Boria", makeEntry(6));
  await waitFor(() => calls === 2, "oba wpisy z kolejki przetworzone");
  await waitFor(() => statuses().some((s) => s && s.text === AUTOPLAY_TEXT), "status wstrzymania autoplay");
  const matching = statuses().filter((s) => s.text === AUTOPLAY_TEXT);
  assert.ok(matching.length >= 1);
  assert.equal(matching[matching.length - 1].kind, "info");
});

test("vosPlayEntry: inny blad audio nadal daje standardowy komunikat bledu", async () => {
  const audio = {
    playWebm: async () => { throw new Error("uszkodzone ramki"); },
  };
  const { logic, statuses } = await makeLogicWithAudio(audio);
  logic.replayVoice("Boria", makeEntry(6));
  await waitFor(() => statuses().some((s) => s && s.text === "Błąd odtwarzania wiadomości głosowej"), "standardowy blad odtwarzania");
  const last = statuses().at(-1);
  assert.equal(last.text, "Błąd odtwarzania wiadomości głosowej");
  assert.equal(last.kind, "error");
});

test("vosPlayEntry: blad blokady autoplay z playPcm dla Codec2 tez daje komunikat o Odtworz", async () => {
  let pcmCalls = 0;
  const audio = {
    decodeCodec2: async () => new Int16Array(1600),
    playPcm: async () => {
      pcmCalls += 1;
      throw Object.assign(new Error("autoplay blocked pcm"), { code: BLOCK_CODE });
    },
  };
  const { logic, statuses } = await makeLogicWithAudio(audio);
  logic.replayVoice("Boria", makeEntry(0));
  await waitFor(() => pcmCalls === 1, "wywolanie playPcm");
  await waitFor(() => statuses().some((s) => s && s.text === AUTOPLAY_TEXT), "status wstrzymania dla playPcm");
  const st = statuses().filter((s) => s.text === AUTOPLAY_TEXT).at(-1);
  assert.equal(st.kind, "info");
});

test("integracja z prawdziwym adapterem: wiszace resume szybko informuje o blokadzie i nie gra w tle, a po odblokowaniu gra", async () => {
  const unhandled = [];
  const onUnh = (e) => unhandled.push(e);
  process.on("unhandledRejection", onUnh);
  const prevAC = Object.getOwnPropertyDescriptor(globalThis, "AudioContext");
  const fake = makeBlockingFakeAudioContext();
  Object.defineProperty(globalThis, "AudioContext", { value: fake.Ctor, writable: true, configurable: true });
  try {
    const timers = makeFakeTimers();
    const adapter = createWebVosAdapter({
      setTimeoutFn: timers.setTimeoutFn,
      clearTimeoutFn: timers.clearTimeoutFn,
    });
    const { logic, statuses } = await makeLogicWithAudio(adapter);
    const entry = makeEntry(6);

    logic.replayVoice("Boria", entry);
    await turns(10);
    timers.advanceBy(1500);
    await turns(30);
    await sleep(40);

    assert.ok(
      statuses().some((s) => s && s.text === AUTOPLAY_TEXT && s.kind === "info"),
      "oczekiwany status wstrzymania autoplay, ostatnie statusy: " + JSON.stringify(statuses().slice(-3)),
    );
    const ctx = fake.state.instances[0];
    assert.equal(ctx.sourcesCreated, 0, "przy wstrzymanym kontekscie nie powstaje zrodlo dzwieku w tle");
    assert.equal(timers.size, 0, "timer limitu adaptera zostal wyczyszczony");

    // Po geście użytkownika kontekst wstaje do running; ręczne odtworzenie gra do konca.
    const nStatus = statuses().length;
    ctx.state = "running";
    logic.replayVoice("Boria", entry);
    await waitFor(() => ctx.startedNodes.length === 1, "ręczne odtworzenie wystartowało źródło audio");
    await turns(20);
    const node = ctx.startedNodes[0];
    const data = node.buffer.getChannelData(0);
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
    const rms = Math.sqrt(sum / data.length);
    assert.ok(rms > 0.05, "odtworzony bufor ma realna energie, rms=" + rms);
    assert.equal(statuses().length, nStatus, "poprawne odtworzenie nie dokleja nowych statusow bledu");
    assert.deepEqual(unhandled, []);
  } finally {
    process.removeListener("unhandledRejection", onUnh);
    if (prevAC) Object.defineProperty(globalThis, "AudioContext", prevAC);
    else delete globalThis.AudioContext;
  }
});
