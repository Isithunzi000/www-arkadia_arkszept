import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { createArkszeptPanel } from "../src/arkadia_arkszept/arkszept_panel.js";

const READ_ERROR = "Nie udało się odczytać pliku — wybierz go ponownie";
const tick = () => new Promise((resolve) => setTimeout(resolve, 20));

async function waitFor(predicate, message) {
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  assert.fail(message);
}

function deferred() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

async function fixture() {
  const storage = new Map();
  let character = "adal";
  const logic = createArkszeptLogic({
    sendCommand: async () => {},
    printLine: () => {},
    storageGet: (key) => storage.has(key) ? storage.get(key) : null,
    storageSet: (key, value) => { storage.set(key, String(value)); return true; },
    storageRemove: (key) => { storage.delete(key); return true; },
    currentChar: () => character,
    setTimeoutFn: () => ({}),
    clearTimeoutFn: () => {},
    randomBytes: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
    cryptoSubtle: globalThis.crypto.subtle,
    onEvent: () => {},
  });
  logic.init();
  await logic.addContact("Boria", "borii", "borii");
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "https://arkadia.local/",
  });
  const panel = createArkszeptPanel({ logic, doc: dom.window.document });
  panel.open();
  panel.selectContact("Boria");
  const calls = { audio: [], image: [] };
  logic.voiceProcessFile = async (...args) => { calls.audio.push(args); return { ok: true }; };
  logic.imageProcessFile = async (...args) => { calls.image.push(args); return { ok: true }; };
  return {
    logic, panel, dom, calls,
    setCharacter(value) { character = value; },
  };
}

function file(ctx, name, type, read) {
  const value = new ctx.dom.window.File([new Uint8Array([1, 2, 3])], name, { type });
  value.arrayBuffer = read;
  return value;
}

function pick(ctx, selector, value) {
  const input = ctx.panel._root.querySelector(selector);
  assert.ok(input, selector);
  Object.defineProperty(input, "files", { value: [value], configurable: true });
  input.dispatchEvent(new ctx.dom.window.Event("change", { bubbles: true }));
}

function paste(ctx, value) {
  const textarea = ctx.panel._root.querySelector(".composer textarea");
  const event = new ctx.dom.window.Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", { value: { files: [value] } });
  textarea.dispatchEvent(event);
}

test("5.17: wszystkie wejscia plikow uzywaja chronionego odczytu", () => {
  const panel = readFileSync(new URL("../src/arkadia_arkszept/arkszept_panel.js", import.meta.url), "utf8");
  const logic = readFileSync(new URL("../src/arkadia_arkszept/arkszept_logic.js", import.meta.url), "utf8");
  assert.match(panel, /async function readFileForCharacter\(file, contact, readCurrent\)/);
  assert.equal((panel.match(/await readFileForCharacter\(/g) || []).length, 2);
  assert.equal((panel.match(/void voiceProcessPickedFile\(f, c\)/g) || []).length, 2);
  assert.equal((panel.match(/void imageProcessPickedFile\(f, c\)/g) || []).length, 2);
  assert.equal(panel.includes("f.arrayBuffer().then"), false);
  assert.match(logic, /captureCharacterOperation: captureCharacterOperation/);
  assert.match(logic, /characterOperationCurrent: characterOperationCurrent/);
});

test("5.17: odrzucony odczyt ma komunikat i zero przetwarzania we wszystkich wejsciach", async (t) => {
  t.mock.method(console, "error", () => {});
  const cases = [
    ["picker audio", ".audio-input", "audio.webm", "audio/webm", "audio"],
    ["picker obrazu", ".image-input", "obraz.png", "image/png", "image"],
    ["wklejanie audio", null, "audio.webm", "audio/webm", "audio"],
    ["wklejanie obrazu", null, "obraz.png", "image/png", "image"],
  ];
  for (const [label, selector, name, type, kind] of cases) {
    const ctx = await fixture();
    const value = file(ctx, name, type, () => Promise.reject(new Error("kontrolowany blad odczytu")));
    if (selector) pick(ctx, selector, value); else paste(ctx, value);
    await waitFor(() => ctx.panel._root.querySelector(".status").textContent === READ_ERROR,
      label + ": komunikat bledu");
    assert.equal(ctx.calls[kind].length, 0, label + ": brak przetwarzania");
    assert.equal(ctx.panel._root.querySelector(".status").className, "status err", label);
    ctx.panel.destroy();
    ctx.logic.destroy();
  }
});

test("5.17: odczyt zakonczony po zmianie postaci jest ignorowany", async () => {
  const ctx = await fixture();
  const pending = deferred();
  pick(ctx, ".audio-input", file(ctx, "audio.webm", "audio/webm", () => pending.promise));
  ctx.setCharacter("caria");
  assert.equal(ctx.logic.syncCharacterContext(), true);
  pending.resolve(new Uint8Array([1, 2, 3]).buffer);
  await tick();
  assert.equal(ctx.calls.audio.length, 0);
  assert.equal(ctx.panel._root.querySelector(".status").textContent.includes(READ_ERROR), false);
  ctx.panel.destroy();
  ctx.logic.destroy();
});

test("5.17: starszy odczyt nie wyprzedza nowszego wyboru", async () => {
  const ctx = await fixture();
  const pending = deferred();
  pick(ctx, ".image-input", file(ctx, "stary.png", "image/png", () => pending.promise));
  pick(ctx, ".image-input", file(ctx, "nowy.png", "image/png",
    async () => new Uint8Array([4, 5, 6]).buffer));
  await waitFor(() => ctx.calls.image.length === 1, "nowy obraz przetworzony");
  assert.equal(ctx.calls.image[0][2], "nowy.png");
  pending.resolve(new Uint8Array([1, 2, 3]).buffer);
  await tick();
  assert.equal(ctx.calls.image.length, 1);
  ctx.panel.destroy();
  ctx.logic.destroy();
});
