// Domyslna geometria startowa okna panelu www (ustalenia z testow live
// 2026-12-13): 480x680 zamiast 360x560 — wiekszy panel daje historyjkę
// i kompozycję bez przewijania. Dotyczy wylacznie pierwszego otwarcia
// (brak zapisanej geometrii); zapisana geometria per postac zostaje.

import { test } from "node:test";
import assert from "node:assert/strict";
import { makeOverlayPanel, $ } from "./overlay_testkit.mjs";

// panel czyta globalny localStorage (jak w w29_resize), nie window JSDOM
const storeMap = new Map();
globalThis.localStorage = {
  getItem: (k) => (storeMap.has(k) ? storeMap.get(k) : null),
  setItem: (k, v) => { storeMap.set(k, String(v)); },
  removeItem: (k) => { storeMap.delete(k); },
  clear: () => { storeMap.clear(); },
};

test("domyslny rozmiar okna 480x680 inline przy braku zapisu", () => {
  storeMap.clear();
  const ui = makeOverlayPanel();
  const wrap = $(ui.root, ".wrap");
  assert.ok(wrap, "wrap istnieje");
  assert.equal(wrap.style.width, "480px", "szerokosc domyslna 480");
  assert.equal(wrap.style.height, "680px", "wysokosc domyslna 680");
});

test("zapisana geometria per postac wygrywa z domyslem 480x680", () => {
  storeMap.clear();
  storeMap.set("arkszept.win_geom", JSON.stringify({ w: 560, h: 660, left: 20, top: 30 }));
  const ui = makeOverlayPanel();
  const wrap = $(ui.root, ".wrap");
  assert.equal(wrap.style.width, "560px", "przywrocona szerokosc");
  assert.equal(wrap.style.height, "660px", "przywrocona wysokosc");
});
