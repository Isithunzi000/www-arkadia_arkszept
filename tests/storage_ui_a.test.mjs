// Pakiet A / 4.9: UI nie oglasza sukcesu przed potwierdzeniem zapisu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { createArkszeptPanel } from "../src/arkadia_arkszept/arkszept_panel.js";
import { makeOverlayPanel, openEmoji, click } from "./overlay_testkit.mjs";

const tick = () => new Promise((resolve) => setTimeout(resolve, 30));
const localMap = new Map();
globalThis.localStorage = {
  getItem: (key) => (localMap.has(key) ? localMap.get(key) : null),
  setItem: (key, value) => { localMap.set(key, String(value)); return true; },
  removeItem: (key) => { localMap.delete(key); return true; },
};

const $ = (root, selector) => root.querySelector(selector);
const $$ = (root, selector) => [...root.querySelectorAll(selector)];

function fixture(opts = {}) {
  localMap.clear();
  const storage = new Map();
  storage.set("currentCharacter", "adal");
  for (const [key, value] of Object.entries(opts.initial || {})) storage.set(key, value);
  const statuses = [];
  let panel;
  const logic = createArkszeptLogic({
    sendCommand: async () => {},
    printLine: () => {},
    storageGet: (key) => (storage.has(key) ? storage.get(key) : null),
    storageSet: (key, value) => {
      if (opts.failKeys && opts.failKeys.includes(key)) return false;
      storage.set(key, String(value));
      return true;
    },
    storageRemove: (key) => {
      if (opts.failKeys && opts.failKeys.includes(key)) return false;
      storage.delete(key);
      return true;
    },
    currentChar: () => "adal",
    setTimeoutFn: (cb, ms) => ({ cb, ms, dead: false }),
    clearTimeoutFn: (timer) => { if (timer) timer.dead = true; },
    randomBytes: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
    cryptoSubtle: globalThis.crypto.subtle,
    onEvent: (name, payload) => {
      if (name === "status") statuses.push(payload);
      if (panel) panel.handleEvent(name, payload);
    },
  });
  logic.init();
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://arkadia.local/" });
  panel = createArkszeptPanel({ logic, doc: dom.window.document });
  panel.open();
  return { dom, storage, statuses, logic, panel, root: panel._root };
}

async function withContact(opts = {}) {
  const ui = fixture(opts);
  await ui.logic.addContact("Boria", "borii", "borii");
  ui.panel.selectContact("Boria");
  return ui;
}

function change(win, element) {
  element.dispatchEvent(new win.Event("change", { bubbles: true }));
}

test("4.9 UI dodanie: blad zapisu zostawia forme i pokazuje blad", async () => {
  const ui = fixture({ failKeys: ["adal:arkszept.contacts"] });
  $(ui.root, ".add-btn").click();
  const fields = $$(ui.root, ".hist .add-form .add-field");
  fields[0].value = "Boria";
  fields[1].value = "borii";
  fields[2].value = "borii";
  $(ui.root, ".hist .add-form .add-ok").click();
  await tick();
  assert.ok($(ui.root, ".hist .add-form"), "forma pozostaje otwarta");
  assert.equal($(ui.root, ".hist .add-form .add-err").textContent, "Nie zapisano kontaktu Boria. Spróbuj ponownie.");
  assert.equal($(ui.root, ".status").textContent, "Nie zapisano kontaktu Boria. Spróbuj ponownie.");
  assert.deepEqual(ui.logic.listContacts(), []);
});

test("4.9 UI Enter: blad przywraca poprzedni checkbox i pokazuje blad", async () => {
  const ui = await withContact({ failKeys: ["arkszept.enter_sends"] });
  const checkbox = $(ui.root, ".enter-check");
  assert.equal(checkbox.checked, true);
  checkbox.checked = false;
  change(ui.dom.window, checkbox);
  await tick();
  assert.equal(checkbox.checked, true);
  assert.equal($(ui.root, ".status").textContent, "Nie zapisano ustawienia klawisza Enter");
});

test("4.9 UI autoplay: blad przywraca poprzedni checkbox i pokazuje blad", async () => {
  const ui = await withContact({ failKeys: ["arkszept.voice_autoplay"] });
  $(ui.root, ".gear-btn").click();
  const checkbox = $(ui.root, ".ap-check");
  assert.equal(checkbox.checked, true);
  checkbox.checked = false;
  change(ui.dom.window, checkbox);
  await tick();
  assert.equal(checkbox.checked, true);
  assert.equal($(ui.root, ".status").textContent, "Nie zapisano ustawienia automatycznego odtwarzania");
});

test("4.9 UI PTT: blad przywraca poprzednia wartosc i pokazuje blad", async () => {
  const ui = await withContact({ failKeys: ["adal:arkszept.voice_ptt"] });
  $(ui.root, ".gear-btn").click();
  const select = $(ui.root, ".ptt-select");
  select.value = "on";
  change(ui.dom.window, select);
  await tick();
  assert.equal(select.value, "off");
  assert.equal($(ui.root, ".status").textContent, "Nie zapisano trybu bindu nagrywania");
});

test("4.9 UI czyszczenie bindu: blad nie jest zglaszany jako sukces", async () => {
  const bind = JSON.stringify({ code: "KeyR", ctrl: true, alt: false, shift: false });
  const ui = await withContact({
    initial: { "arkszept.voice_bind": bind },
    failKeys: ["arkszept.voice_bind"],
  });
  $(ui.root, ".gear-btn").click();
  const clear = $$(ui.root, ".hist .settings button").find((button) => button.textContent === "Wyczyść bind");
  assert.ok(clear);
  clear.click();
  await tick();
  assert.equal($(ui.root, ".status").textContent, "Nie zapisano usunięcia bindu nagrywania — poprzednia kombinacja pozostała aktywna");
  assert.equal(ui.logic.getVoiceBind().code, "KeyR");
});

test("4.9 UI przechwycenie bindu: blad zachowuje poprzednia kombinacje", async () => {
  const bind = JSON.stringify({ code: "KeyR", ctrl: true, alt: false, shift: false });
  const ui = await withContact({
    initial: { "arkszept.voice_bind": bind },
    failKeys: ["arkszept.voice_bind"],
  });
  $(ui.root, ".gear-btn").click();
  const set = $$(ui.root, ".hist .settings button").find((button) => button.textContent === "Ustaw bind");
  set.click();
  ui.dom.window.document.dispatchEvent(new ui.dom.window.KeyboardEvent("keydown", {
    key: "t", code: "KeyT", ctrlKey: true, bubbles: true, cancelable: true,
  }));
  await tick();
  assert.equal($(ui.root, ".status").textContent, "Nie zapisano bindu nagrywania — poprzednia kombinacja pozostała aktywna");
  assert.equal(ui.logic.getVoiceBind().code, "KeyR");
});

test("4.9 UI TTL: blad zapisu nie jest zglaszany jako zmiana ustawienia", async () => {
  const ui = await withContact({ failKeys: ["adal:arkszept.v2.machine.boria.disappearing"] });
  const ttlButton = $(ui.root, ".ttl-btn");
  ttlButton.disabled = false;
  ttlButton.click();
  const preset = $(ui.root, '[data-ttl="30"]');
  assert.ok(preset);
  preset.click();
  await tick();
  assert.equal(ui.logic.ttlSec("Boria"), null);
  assert.equal($(ui.root, ".status").textContent, "Nie zapisano ustawienia znikających wiadomości — wybór pozostał bez zmian");
});

test("4.9 UI emoji: wstawienie zostaje, blad historii emoji jest jawny", async () => {
  const ui = makeOverlayPanel();
  globalThis.localStorage.setItem = (key, value) => {
    if (key === "arkszept.emoji_recent") return false;
    localMap.set(key, String(value));
    return true;
  };
  ui.panel.selectContact("Boria");
  assert.ok(openEmoji(ui));
  const item = $(ui.root, ".emoji-grid .emoji-item");
  assert.ok(item);
  click(ui.win, item);
  await tick();
  assert.ok($(ui.root, ".composer textarea").value.endsWith(item.textContent));
  assert.equal($(ui.root, ".status").textContent, "Emoji wstawione, ale nie zapisano historii ostatnio używanych emoji");
});

test("4.9 UI geometria: nieudany zapis nie jest połykany", async () => {
  const ui = await withContact();
  globalThis.localStorage.setItem = (key, value) => {
    if (key === "arkszept.win_geom") return false;
    localMap.set(key, String(value));
    return true;
  };
  const header = $(ui.root, ".hd");
  header.setPointerCapture = () => {};
  const down = new ui.dom.window.Event("pointerdown", { bubbles: true });
  Object.assign(down, { clientX: 10, clientY: 10, pointerId: 1 });
  header.dispatchEvent(down);
  const up = new ui.dom.window.Event("pointerup", { bubbles: true });
  Object.assign(up, { pointerId: 1 });
  header.dispatchEvent(up);
  await tick();
  assert.equal($(ui.root, ".status").textContent, "Nie zapisano położenia i rozmiaru okna");
});
