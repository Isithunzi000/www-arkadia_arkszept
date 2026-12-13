// Fala W3 (2026-10-04): main (arkszept_main.js) — integracja strony:
// zaladowanie modulu montuje panel w DOM, /arkszept otwiera/zamyka panel,
// shim dostaje werdyktownik linii, zdarzenia logiki plyna do panelu.
// Strona = jsdom z atrapami window.Output / __arkszept_shim / localStorage.
// UWAGA: modul ESM wykonuje sie raz na proces — jedno boot dla calego pliku.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const { win, captured } = await (async () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "https://arkadia.local/",
  });
  const w = dom.window;
  // timery strony delegujemy do timrow node z auto-unref (wzór harnessa
  // Dargotha): jsdomowe setInterval zwraca liczbe i trzyma petle node
  // przy zyciu — proces testu by nigdy nie wyszedl
  w.setTimeout = (cb, ms, ...rest) => { const t = setTimeout(cb, ms, ...rest); if (t.unref) t.unref(); return t; };
  w.setInterval = (cb, ms, ...rest) => { const t = setInterval(cb, ms, ...rest); if (t.unref) t.unref(); return t; };
  w.clearTimeout = (id) => clearTimeout(id);
  w.clearInterval = (id) => clearInterval(id);
  w.localStorage.setItem("currentCharacter", "adal");
  w.Output = { buffer: [] };
  const captured = {};
  w.__arkszept_shim = {
    setLineHandler: (fn) => { captured.lineHandler = fn; },
    sendQuiet: (cmd) => { captured.sent = captured.sent || []; captured.sent.push(cmd); },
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
  return { win: w, captured };
})();

const host = () => win.document.getElementById("arkadia-arkszept-panel");
const core = win.__arkszept_core;
const onCmd = win.__arkszept_on_command__;

test("main: modul montuje panel, shim dostaje werdyktownik, core widoczne", () => {
  assert.ok(host(), "panel w DOM strony");
  assert.ok(host().shadowRoot, "shadow DOM");
  assert.equal(typeof captured.lineHandler, "function", "setLineHandler od shim");
  assert.equal(captured.lineHandler("Szepnij komu co?").action, "mask", "werdyktownik zywy (mask bezwarunkowy L2-5)");
  assert.ok(core && core.logic && core.panel, "core: logic + panel");
});

test("main: /arkszept otwiera i zamyka panel (toggle przez bramke komend)", () => {
  assert.equal(host().style.display, "none", "panel zamkniety po starcie");
  assert.equal(onCmd("/arkszept"), true, "alias zjedzony");
  assert.equal(host().style.display, "", "panel otwarty");
  assert.equal(onCmd("/arkszept"), true, "toggle znowu zjedzony");
  assert.equal(host().style.display, "none", "panel zamkniety po drugim razie");
  assert.equal(onCmd("szepnij ktos cos"), false, "zwykla komenda przechodzi");
});

test("main: zdarzenie logiki przerysowuje otwarty panel", async () => {
  onCmd("/arkszept"); // otwarcie: lista render
  await core.logic.addContact("Boria", "borii", "borii");
  core.panel.handleEvent("contacts", { names: core.logic.listContacts() });
  const list = core.panel._root.querySelector(".clist");
  assert.ok(list.textContent.includes("Boria"), "kontakt na liscie po evencie");
  onCmd("/arkszept"); // sprzatanie: zamkniecie
});
