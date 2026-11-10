// Parytet 6.1: wspólna ochrona klawiatury podczas kompozycji IME.
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { createArkszeptPanel } from "../src/arkadia_arkszept/arkszept_panel.js";

const tick = () => new Promise((resolve) => setTimeout(resolve, 20));
const $ = (root, selector) => root.querySelector(selector);
const panels = [];

afterEach(async () => {
  while (panels.length) panels.pop().close();
  await tick();
});

function makeLogic() {
  const storage = new Map();
  const sent = [];
  const logic = createArkszeptLogic({
    sendCommand: async (command) => { sent.push(command); },
    printLine: () => {},
    storageGet: (key) => (storage.has(key) ? storage.get(key) : null),
    storageSet: (key, value) => { storage.set(key, String(value)); return true; },
    storageRemove: (key) => { storage.delete(key); },
    currentChar: () => "adal",
    setTimeoutFn: (callback, ms) => ({ callback, ms, dead: false }),
    clearTimeoutFn: (timer) => { if (timer) timer.dead = true; },
    randomBytes: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
    cryptoSubtle: globalThis.crypto.subtle,
  });
  logic.init();
  return { logic, sent };
}

async function makePanelPlain() {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://arkadia.local/" });
  const { logic, sent } = makeLogic();
  await logic.addContact("Boria", "borii", "borii");
  logic.setEncryptOut("Boria", false);
  const panel = createArkszeptPanel({ logic, doc: dom.window.document });
  panel.open();
  panel.selectContact("Boria");
  panels.push(panel);
  return { dom, logic, panel, sent, root: panel._root };
}

function key(target, type, init = {}) {
  const win = target.ownerDocument.defaultView;
  const eventInit = { key: "Enter", bubbles: true, ...init };
  const keyCode = eventInit.keyCode;
  delete eventInit.keyCode;
  const event = new win.KeyboardEvent(type, eventInit);
  if (keyCode !== undefined) Object.defineProperty(event, "keyCode", { value: keyCode });
  target.dispatchEvent(event);
  return event;
}

function pressEnter(target, init = {}) {
  key(target, "keydown", init);
}

function composition(target, type) {
  const win = target.ownerDocument.defaultView;
  target.dispatchEvent(new win.CompositionEvent(type, { bubbles: true, data: "ę" }));
}

async function openMenu(dom, root) {
  $(root, ".menu-btn").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
}

test("6.1: zwykły Enter w kompozerze wysyła — kontrola bazy", async () => {
  const { panel, sent, root } = await makePanelPlain();
  const textarea = $(root, ".composer textarea");
  textarea.value = "zwykły tekst";
  const before = sent.length;
  pressEnter(textarea);
  await tick();
  assert.equal(sent.length, before + 1);
});

test("6.1: Enter z isComposing nie wysyła wiadomości", async () => {
  const { panel, sent, root } = await makePanelPlain();
  const textarea = $(root, ".composer textarea");
  textarea.value = "tekst IME";
  const before = sent.length;
  pressEnter(textarea, { isComposing: true });
  await tick();
  assert.equal(sent.length, before, "Enter należy do aktywnej kompozycji IME");
  assert.equal(textarea.value, "tekst IME", "szkic pozostaje nietknięty");
});

test("6.1: Ctrl+Enter z isComposing nie wysyła wiadomości", async () => {
  const { panel, sent, root } = await makePanelPlain();
  const textarea = $(root, ".composer textarea");
  textarea.value = "tekst IME";
  const before = sent.length;
  pressEnter(textarea, { ctrlKey: true, isComposing: true });
  await tick();
  assert.equal(sent.length, before, "Ctrl+Enter też należy do kompozycji IME");
  assert.equal(textarea.value, "tekst IME", "szkic pozostaje nietknięty");
});

test("6.1: Enter z keyCode 229 nie wysyła wiadomości", async () => {
  const { panel, sent, root } = await makePanelPlain();
  const textarea = $(root, ".composer textarea");
  textarea.value = "tekst IME";
  const before = sent.length;
  pressEnter(textarea, { keyCode: 229 });
  await tick();
  assert.equal(sent.length, before, "keyCode 229 oznacza zdarzenie IME");
  assert.equal(textarea.value, "tekst IME", "szkic pozostaje nietknięty");
});

test("6.1: compositionstart blokuje Enter w kompozerze", async () => {
  const { panel, sent, root } = await makePanelPlain();
  const textarea = $(root, ".composer textarea");
  textarea.value = "tekst IME";
  const before = sent.length;
  composition(textarea, "compositionstart");
  pressEnter(textarea);
  await tick();
  assert.equal(sent.length, before, "aktywna kompozycja blokuje wysyłkę");
  assert.equal(textarea.value, "tekst IME", "szkic pozostaje nietknięty");
  composition(textarea, "compositionend");
});

test("6.1: compositionend blokuje jedno zdarzenie, potem Enter działa", async () => {
  const { panel, sent, root } = await makePanelPlain();
  const textarea = $(root, ".composer textarea");
  textarea.value = "tekst po IME";
  const before = sent.length;
  composition(textarea, "compositionstart");
  composition(textarea, "compositionend");
  pressEnter(textarea);
  await tick();
  assert.equal(sent.length, before, "Enter bezpośrednio po compositionend nie wysyła");
  await tick();
  pressEnter(textarea);
  await tick();
  assert.equal(sent.length, before + 1, "kolejny zwykły Enter po ticku wysyła");
});

test("6.1: Enter z IME nie zatwierdza formularza dodawania", async () => {
  const { dom, logic, panel, root } = await makePanelPlain();
  $(root, ".add-btn").click();
  await tick();
  const fields = [...root.querySelectorAll(".add-form .add-field")];
  assert.equal(fields.length, 3, "formularz dodawania ma trzy pola");
  const values = ["Celia", "celii", "celii"];
  fields.forEach((field, index) => {
    field.value = values[index];
    field.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
  pressEnter(fields[0], { isComposing: true });
  await tick();
  assert.equal(logic.getContact("Celia"), null, "IME nie dodaje kontaktu");
  assert.ok($(root, ".add-form"), "formularz pozostaje otwarty");
  pressEnter(fields[0]);
  await tick();
  assert.ok(logic.getContact("Celia"), "zwykły Enter nadal dodaje kontakt");
});

test("6.1: Enter z IME nie zatwierdza formularza edycji", async () => {
  const { dom, logic, panel, root } = await makePanelPlain();
  await openMenu(dom, root);
  $(root, '[data-action="edit"]').click();
  await tick();
  const fields = [...root.querySelectorAll(".edit-form .edit-field")];
  assert.equal(fields.length, 2, "formularz edycji ma dwa pola");
  fields[0].value = "boris";
  fields[1].value = "borisowi";
  fields.forEach((field) => field.dispatchEvent(new dom.window.Event("input", { bubbles: true })));
  pressEnter(fields[0], { isComposing: true });
  await tick();
  assert.equal(logic.getContact("Boria").genitive, "borii", "IME nie zapisuje form kontaktu");
  assert.ok($(root, ".edit-form"), "formularz pozostaje otwarty");
  pressEnter(fields[0]);
  await tick();
  assert.equal(logic.getContact("Boria").genitive, "boris", "zwykły Enter zapisuje edycję");
});

test("6.1: Enter z IME nie przełącza kontaktu z listy", async () => {
  const { logic, panel, root } = await makePanelPlain();
  await logic.addContact("Celia", "celii", "celii");
  panel.handleEvent("contacts", {});
  const row = $(root, '.crow[data-name="Celia"]');
  assert.ok(row, "drugi kontakt jest na liście");
  assert.equal(panel.activeName(), "Boria", "aktywna jest pierwotna rozmowa");
  pressEnter(row, { isComposing: true });
  await tick();
  assert.equal(panel.activeName(), "Boria", "IME nie zmienia aktywnej rozmowy");
  pressEnter(row);
  await tick();
  assert.equal(panel.activeName(), "Celia", "zwykły Enter nadal wybiera kontakt");
});

test("6.1: Escape z IME nie zamyka warstwy panelu", async () => {
  const { dom, panel, root } = await makePanelPlain();
  await openMenu(dom, root);
  assert.equal($(root, ".menu-btn").getAttribute("aria-expanded"), "true", "menu jest otwarte przed kontrolą");
  assert.ok(root.querySelectorAll(".menu-list [data-action]").length > 0, "menu ma pozycje akcji");
  const escapeEvent = new dom.window.KeyboardEvent("keydown", {
    key: "Escape", code: "Escape", bubbles: true, isComposing: true,
  });
  dom.window.document.dispatchEvent(escapeEvent);
  assert.equal(escapeEvent.isComposing, true, "fixture zachowuje znacznik IME");
  assert.equal(escapeEvent.defaultPrevented, false, "dokument nie obsługuje klawisza IME");
  await tick();
  assert.equal($(root, ".menu-btn").getAttribute("aria-expanded"), "true", "IME nie zamyka menu");
  dom.window.document.dispatchEvent(new dom.window.KeyboardEvent("keydown", {
    key: "Escape", code: "Escape", bubbles: true,
  }));
  await tick();
  assert.equal($(root, ".menu-btn").getAttribute("aria-expanded"), "false", "zwykły Escape nadal zamyka menu");
});

test("6.1: keyup z IME nie kończy nagrywania PTT", async () => {
  const { dom, logic, panel } = await makePanelPlain();
  let finished = 0;
  let recording = true;
  logic.voicePtt = () => true;
  logic.getVoiceBind = () => ({ code: "KeyV", ctrl: false, alt: false, shift: false });
  logic.voiceState = () => ({ recording });
  logic.voicePending = () => false;
  logic.finishVoice = async () => { finished += 1; recording = false; };
  dom.window.document.dispatchEvent(new dom.window.KeyboardEvent("keyup", {
    code: "KeyV", bubbles: true, isComposing: true,
  }));
  await tick();
  assert.equal(finished, 0, "keyup należący do IME nie kończy nagrywania");
  dom.window.document.dispatchEvent(new dom.window.KeyboardEvent("keyup", {
    code: "KeyV", bubbles: true,
  }));
  await tick();
  assert.equal(finished, 1, "zwykły keyup bindu nadal kończy nagrywanie");
});
