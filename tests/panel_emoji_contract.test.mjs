import { test } from "node:test";
import assert from "node:assert/strict";
import { makeOverlayPanel, $, $$, click, openEmoji } from "./overlay_testkit.mjs";
import { EMOJI_ALL } from "../src/arkadia_arkszept/emoji.js";

const OVERCAP_TITLE = "Za długie na telepatię — skróć albo przełącz nośnik na szept";

test("emoji: wstawienie uruchamia auto-grow, licznik telepatii i gate wysylania", () => {
  const ui = makeOverlayPanel();
  ui.contact.bearer = "telepatia";
  ui.panel.selectContact("Boria");
  const panel = openEmoji(ui);
  assert.ok(panel);
  const textarea = $(ui.root, ".composer textarea");
  Object.defineProperty(textarea, "scrollHeight", { value: 73, configurable: true });
  textarea.value = "x".repeat(5000);
  const item = $(ui.root, ".emoji-grid .emoji-item");
  assert.ok(item);

  click(ui.win, item);

  assert.ok(textarea.value.endsWith(item.textContent));
  assert.equal(textarea.style.height, "73px", "wstawienie przechodzi przez auto-grow");
  const counter = $(ui.root, ".lines-counter");
  assert.ok(counter);
  assert.match(counter.textContent, /^linie: [3-9][0-9]*\/2$/);
  assert.equal(counter.className, "lines-counter danger");
  assert.equal(counter.title, OVERCAP_TITLE);
  assert.equal($(ui.root, ".send-btn").disabled, true);
  assert.equal($(ui.root, ".send-btn").title, OVERCAP_TITLE);
});

test("emoji: nieprawidlowa kotwica albo za malo miejsca zamyka picker", () => {
  for (const scenario of ["disconnected", "outside", "insufficient-space"]) {
    const ui = makeOverlayPanel();
    const host = $(ui.root, ".emoji-host");
    const button = $(ui.root, ".emoji-btn");
    const hostRect = { left: 0, top: 100, bottom: 600, width: 360 };
    const buttonRect = { left: 100, top: 500, bottom: 528 };
    host.getBoundingClientRect = () => hostRect;
    button.getBoundingClientRect = () => buttonRect;
    assert.ok(openEmoji(ui), scenario + ": poprawna kotwica otwiera picker");

    if (scenario === "disconnected") {
      Object.defineProperty(button, "isConnected", { value: false, configurable: true });
    } else if (scenario === "outside") {
      buttonRect.top = 700;
      buttonRect.bottom = 728;
    } else {
      buttonRect.top = 150;
      buttonRect.bottom = 178;
    }
    ui.win.dispatchEvent(new ui.win.Event("resize"));

    assert.equal($(ui.root, ".emoji-panel"), null, scenario + ": picker zostaje zamkniety");
    assert.equal(button.getAttribute("aria-expanded"), "false", scenario + ": ARIA spójne");
  }
});

test("emoji: przycisk wskazuje host pickera przez aria-controls", () => {
  const ui = makeOverlayPanel();
  const button = $(ui.root, ".emoji-btn");
  const host = $(ui.root, ".emoji-host");
  assert.equal(host.id, "arkszept-emoji-host");
  assert.equal(button.getAttribute("aria-controls"), host.id);
  assert.equal(ui.root.getElementById(button.getAttribute("aria-controls")), host);
});

test("emoji: tooltip siatki i wynikow filtrowania pokazuje polska nazwe zamiast znaku", () => {
  const ui = makeOverlayPanel();
  try {
    const panel = openEmoji(ui);
    assert.ok(panel);
    const byCh = new Map(EMOJI_ALL.map((item) => [item.ch, item.name]));
    const allButtons = $$(ui.root, ".emoji-grid .emoji-item");
    assert.equal(allButtons.length, EMOJI_ALL.length, "siatka pokazuje cala palete");
    for (const btn of allButtons) {
      const want = byCh.get(btn.textContent);
      assert.ok(want, "znany emoji w palecie: " + btn.textContent);
      assert.equal(btn.title, want, "polska nazwa w tooltipie dla " + btn.textContent);
      assert.notEqual(btn.title, btn.textContent, "tooltip nie powtarza samego znaku");
    }

    const search = $(ui.root, ".emoji-search");
    search.value = "uśmiech";
    search.dispatchEvent(new ui.win.Event("input", { bubbles: true }));
    const filtered = $$(ui.root, ".emoji-grid .emoji-item");
    assert.ok(filtered.length > 0 && filtered.length < EMOJI_ALL.length, "filtr zaweza liste");
    for (const btn of filtered) {
      assert.equal(btn.title, byCh.get(btn.textContent), "polska nazwa po filtrowaniu");
    }
  } finally {
    ui.panel.destroy();
    ui.logic.destroy();
    ui.dom.window.close();
  }
});

test("emoji: tooltip listy ostatnich zachowuje symbol zgodnie z wzorcem", () => {
  const prev = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const values = new Map([["arkszept.emoji_recent", JSON.stringify(["😀", "👍"])]]);
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k) => (values.has(k) ? values.get(k) : null),
      setItem: (k, v) => values.set(k, String(v)),
      removeItem: (k) => values.delete(k),
    },
  });
  const ui = makeOverlayPanel();
  try {
    assert.ok(openEmoji(ui));
    const recent = $$(ui.root, ".emoji-recent .emoji-item");
    assert.deepEqual(recent.map((b) => b.textContent), ["😀", "👍"]);
    for (const btn of recent) assert.equal(btn.title, btn.textContent);
  } finally {
    ui.panel.destroy();
    ui.logic.destroy();
    ui.dom.window.close();
    if (prev) Object.defineProperty(globalThis, "localStorage", prev);
    else delete globalThis.localStorage;
  }
});
