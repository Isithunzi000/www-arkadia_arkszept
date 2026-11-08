// Fala W5-krok 4: adapter produkcyjny VoS w arkszept_main.js.
// Szew twin jak w rp 4.0.2: globalThis.__arkszeptVosAdapter wstrzykuje
// fake przed importem modulu; bez niego produkcyjny createWebVosAdapter
// dostaje sie do deps.audio. Boot strony = jsdom (wzor tests/main.test.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const fakeAdapter = {
  started: 0,
  async start() { this.started += 1; },
  async stop() {
    const pcm = new Int16Array(16000);
    for (let i = 0; i < pcm.length; i++) pcm[i] = 5000;
    return { pcm, sampleRate: 8000, webm: null };
  },
  async encodeCodec2() { return new Uint8Array(8); },
  async decodeCodec2() { return new Int16Array(160); },
  async playPcm() {},
  async playWebm() {},
  async decodeAudioFile() { return new Int16Array(8000); },
  async encodeOpusWebm() { return new Uint8Array(64); },
  async close() {},
};
globalThis.__arkszeptVosAdapter = fakeAdapter;

const { win } = await (async () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "https://arkadia.local/",
  });
  const w = dom.window;
  w.setTimeout = (cb, ms, ...rest) => { const t = setTimeout(cb, ms, ...rest); if (t.unref) t.unref(); return t; };
  w.setInterval = (cb, ms, ...rest) => { const t = setInterval(cb, ms, ...rest); if (t.unref) t.unref(); return t; };
  w.clearTimeout = (id) => clearTimeout(id);
  w.clearInterval = (id) => clearInterval(id);
  w.localStorage.setItem("currentCharacter", "adal");
  w.Output = { buffer: [] };
  w.__arkszept_shim = {
    setLineHandler: () => {},
    sendQuiet: () => {},
  };
  globalThis.window = w;
  globalThis.document = w.document;
  globalThis.localStorage = w.localStorage;
  try {
    await import("../src/arkadia_arkszept/arkszept_main.js");
  } finally {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.localStorage;
  }
  return { win: w };
})();

const core = win.__arkszept_core;

test("main: adapter audio widoczny w core i to ten z szwa (twin)", async () => {
  assert.ok(core.vosAdapter, "core.vosAdapter istnieje");
  assert.equal(core.vosAdapter, fakeAdapter, "fake wstrzykniety przez __arkszeptVosAdapter");
});

test("main: deps.audio podpiety — startVoice przechodzi gate adaptera", async () => {
  // brak kontaktu 'X' — gate audio przed kontaktem nie istnieje, wiec
  // bez adaptera dostalibysmy 'brak adaptera audio'; z adapterem
  // logika dochodzi do kontaktu i zwraca 'Brak kontaktu'
  const r = await core.logic.startVoice("X", ["X"]);
  assert.equal(r.ok, false);
  assert.equal(r.reason, "Brak kontaktu");
  assert.equal(fakeAdapter.started, 0, "bez kontaktu start() nie wywolany");
  // kontakt istniejacy: gate audio przechodzi, nagrywanie rusza
  // (walidacja odbiorcow jest dopiero w sendVoice — tak jak w rp)
  await core.logic.addContact("Boria", "borii", "borii");
  const r2 = await core.logic.startVoice("Boria", ["Boria"]);
  assert.equal(r2.ok, true, "nagrywanie rusza z adapterem");
  assert.equal(fakeAdapter.started, 1, "fake start() wywolany");
  core.logic.cancelVoice();
});

test("main: pagehide zamyka adapter (F-4b)", () => {
  let closed = 0;
  fakeAdapter.close = async () => { closed += 1; };
  win.dispatchEvent(new win.Event("pagehide"));
  return new Promise((r) => setTimeout(() => {
    assert.equal(closed, 1, "close() po pagehide");
    r();
  }, 30));
});
