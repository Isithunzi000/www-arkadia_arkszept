// Fala W6-krok 4: adapter produkcyjny IoS w arkszept_main.js.
// Szew twin jak w rp 4.0.2: globalThis.__arkszeptIosAdapter wstrzykuje
// fake przed importem modulu; bez niego produkcyjny createWebIosAdapter
// dostaje sie do deps.ios. Boot strony = jsdom (wzor tests/main_audio.test.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const fakeIos = {
  decodeCalls: 0,
  encodeCalls: 0,
  decoded: { rgba: new Uint8Array(4 * 640 * 480), width: 640, height: 480 },
  async decodeImage(bytes) {
    this.decodeCalls += 1;
    this.lastDecodeBytes = bytes.length;
    return this.decoded;
  },
  async encodeImage(d, maxDim, quality, format, gray) {
    this.encodeCalls += 1;
    this.lastEncode = { maxDim, quality, format, gray };
    return new Uint8Array(300).fill(0x5a);
  },
  createImageUrl(bytes, format) {
    return "blob:fakeios-" + format + "-" + bytes.length;
  },
};
globalThis.__arkszeptIosAdapter = fakeIos;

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

test("main: adapter IoS widoczny w core i to ten z szwa (twin)", async () => {
  assert.ok(core.iosAdapter, "core.iosAdapter istnieje");
  assert.equal(core.iosAdapter, fakeIos, "fake wstrzykniety przez __arkszeptIosAdapter");
});

test("main: deps.ios podpiety — imageProcessFile przechodzi przez fake adapter", async () => {
  await core.logic.addContact("Boria", "borii", "borii");
  const r = await core.logic.imageProcessFile("Boria", new Uint8Array([1, 2, 3]), "f.png");
  assert.equal(r.ok, true, "podglad obrazu bez pary (szyfrowanie domyslnie ON)");
  assert.equal(fakeIos.decodeCalls, 1, "decodeImage() fake wywolany przez deps.ios");
  assert.equal(fakeIos.lastDecodeBytes, 3, "bajty pliku doszly do adaptera");
  assert.ok(fakeIos.encodeCalls > 0, "encodeImage() fake wywolany (drabinka presetow)");
  const pv = core.logic.imagePreview();
  assert.ok(pv, "podglad istnieje");
  assert.equal(pv.width, 640);
  assert.equal(pv.height, 480);
  assert.equal(pv.encoded.length, 300, "bajty z enkodera fake'a w podgladzie");
  core.logic.imageAbort();
});

test("main: produkcyjny createWebIosAdapter eksportowany z modulu adaptera", async () => {
  // W6.6 dopina twin produkcyjnego adaptera na syntetycznym canvas;
  // tu tylko pin eksportu (modul istnieje i eksportuje fabryke)
  const mod = await import("../src/arkadia_arkszept/arkszept_ios.js");
  assert.equal(typeof mod.createWebIosAdapter, "function", "createWebIosAdapter eksportowane");
});
