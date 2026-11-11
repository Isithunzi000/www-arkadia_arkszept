import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

// Oficjalny klient www publikuje aktywna postac jako Game.data.char.name.
// Nie ustawia pomocniczego klucza currentCharacter w localStorage.
test("main: zapis kontaktu uzywa nazwy postaci z danych klienta www", async () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "https://arkadia.local/",
  });
  const w = dom.window;
  w.setTimeout = (cb, ms, ...rest) => {
    const timer = setTimeout(cb, ms, ...rest);
    if (timer.unref) timer.unref();
    return timer;
  };
  w.setInterval = (cb, ms, ...rest) => {
    const timer = setInterval(cb, ms, ...rest);
    if (timer.unref) timer.unref();
    return timer;
  };
  w.clearTimeout = (id) => clearTimeout(id);
  w.clearInterval = (id) => clearInterval(id);
  w.Game = { data: { char: { name: "Adal" } } };
  w.Output = { buffer: [] };
  w.__arkszept_shim = {
    setLineHandler: () => {},
    sendQuiet: () => {},
  };
  assert.equal(w.localStorage.getItem("currentCharacter"), null);

  globalThis.window = w;
  globalThis.document = w.document;
  globalThis.localStorage = w.localStorage;
  let core;
  try {
    await import("../src/arkadia_arkszept/arkszept_main.js");
    core = w.__arkszept_core;
    const result = await core.logic.addContact("Boria", "borii", "borii");
    assert.equal(result.ok, true, "kontakt ma zostac zapisany bez recznego uzupelniania magazynu");
    assert.deepEqual(core.logic.listContacts(), ["Boria"]);
    assert.equal(w.localStorage.getItem("currentCharacter"), null);
    assert.deepEqual(
      JSON.parse(w.localStorage.getItem("Adal:arkszept.contacts")),
      [{ name: "Boria", genitive: "borii", dative: "borii" }],
    );
  } finally {
    if (core) await core.destroy();
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.localStorage;
    dom.window.close();
  }
});
