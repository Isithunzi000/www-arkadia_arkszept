import { test } from "node:test";
import assert from "node:assert/strict";
import { EMOJI_ALL } from "../src/arkadia_arkszept/emoji.js";
import { makeOverlayPanel, $$, click, openEmoji } from "./overlay_testkit.mjs";

const KEY = "arkszept.emoji_recent";
const KNOWN = EMOJI_ALL.map((item) => item.ch);

function fixture(t, stored) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const values = new Map([[KEY, stored]]);
  globalThis.localStorage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
  };
  const ui = makeOverlayPanel();
  t.after(() => {
    ui.panel.destroy();
    ui.logic.destroy();
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  });
  return { ui, values };
}

function recentItems(root) {
  return $$(root, ".emoji-recent .emoji-item").map((button) => button.textContent);
}

test("7.2: odczyt ostatnich emoji deduplikuje, filtruje palete i przycina do 16", (t) => {
  const stored = JSON.stringify([
    KNOWN[0], KNOWN[0], "NIE_EMOJI", 17, null, ...KNOWN,
  ]);
  const { ui, values } = fixture(t, stored);

  assert.ok(openEmoji(ui));
  assert.deepEqual(recentItems(ui.root), KNOWN.slice(0, 16));
  assert.equal(values.get(KEY), stored, "sam odczyt nie nadpisuje storage");
});

test("7.2: ponowny zapis utrzymuje znormalizowana historie ostatnich emoji", async (t) => {
  const { ui, values } = fixture(t, JSON.stringify([
    "NIE_EMOJI", KNOWN[0], KNOWN[0], ...KNOWN,
  ]));
  assert.ok(openEmoji(ui));
  const target = KNOWN[5];
  const item = $$(ui.root, ".emoji-grid .emoji-item")
    .find((button) => button.textContent === target);
  assert.ok(item, "fixture: emoji z aktywnej palety");

  click(ui.win, item);
  await new Promise((resolve) => setImmediate(resolve));

  const expected = [target, ...KNOWN.filter((ch) => ch !== target)].slice(0, 16);
  assert.deepEqual(JSON.parse(values.get(KEY)), expected);
  assert.deepEqual(recentItems(ui.root), expected);
});

test("7.2 kontrola: uszkodzony JSON daje pusta historie bez zapisu", (t) => {
  const stored = "{nie-poprawny-json";
  const { ui, values } = fixture(t, stored);

  assert.ok(openEmoji(ui));
  assert.deepEqual(recentItems(ui.root), []);
  assert.equal(values.get(KEY), stored);
});

test("7.2 kontrola: wartosc niebedaca tablica daje pusta historie bez zapisu", (t) => {
  const stored = JSON.stringify({ recent: KNOWN });
  const { ui, values } = fixture(t, stored);

  assert.ok(openEmoji(ui));
  assert.deepEqual(recentItems(ui.root), []);
  assert.equal(values.get(KEY), stored);
});
