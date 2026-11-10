// Parytet 6.3: wspólna polityka zapisu i aktywacji bindu głosowego.
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { createArkszeptPanel } from "../src/arkadia_arkszept/arkszept_panel.js";

const panels = [];
const previousBind = { code: "KeyV", ctrl: true, alt: false, shift: false };
const tick = () => new Promise((resolve) => setTimeout(resolve, 10));

afterEach(async () => {
  while (panels.length) panels.pop().close();
  await tick();
});

async function makePanel(bind = previousBind) {
  const dom = new JSDOM("<!doctype html><html><body><button id=\"host\">host</button></body></html>", {
    url: "https://arkadia.local/",
  });
  const storage = new Map();
  const logic = createArkszeptLogic({
    sendCommand: async () => {},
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
  await logic.addContact("Boria", "borii", "borii");
  await logic.setVoiceBind(bind);
  await logic.setVoicePtt(true);
  let started = 0;
  logic.voiceState = () => ({ recording: false });
  logic.voicePending = () => false;
  logic.voicePreview = () => null;
  logic.startVoice = async () => { started += 1; return { ok: true }; };
  const panel = createArkszeptPanel({ logic, doc: dom.window.document });
  panel.open();
  panel.selectContact("Boria");
  panels.push(panel);
  panel._root.querySelector(".mic-btn").disabled = false;
  return { dom, logic, root: panel._root, started: () => started };
}

function key(target, init) {
  const { altGraph = false, ...eventInit } = init;
  const event = new target.ownerDocument.defaultView.KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    composed: true,
    ...eventInit,
  });
  if (altGraph) {
    Object.defineProperty(event, "getModifierState", {
      value: (modifier) => modifier === "AltGraph",
    });
  }
  target.dispatchEvent(event);
  return event;
}

function button(root, selector, text) {
  const found = [...root.querySelectorAll(selector)].find((item) => item.textContent === text);
  assert.ok(found, `brak przycisku: ${text}`);
  return found;
}

async function startCapture(root) {
  root.querySelector(".menu-btn").click();
  await tick();
  button(root, ".menu-list .menu-item", "Ustawienia").click();
  await tick();
  button(root, ".settings .pbtn", "Ustaw bind").click();
  await tick();
  assert.match(root.querySelector(".bind-label").textContent, /Ustawianie/);
}

function hostTarget(dom) {
  return dom.window.document.getElementById("host");
}

function countHostKeys(dom) {
  let count = 0;
  dom.window.document.addEventListener("keydown", () => { count += 1; });
  return () => count;
}

test("6.3: prawidłowa kombinacja zapisuje się — kontrola bazy", async () => {
  const { dom, logic, root } = await makePanel();
  await startCapture(root);
  key(hostTarget(dom), { code: "KeyN", key: "n", ctrlKey: true });
  await tick();
  assert.deepEqual(logic.getVoiceBind(), { code: "KeyN", ctrl: true, alt: false, shift: false });
  assert.match(root.querySelector(".status").textContent, /Bind nagrywania: CTRL\+N/);
});

const reserved = [
  ["Tab", { code: "Tab", key: "Tab" }],
  ["Enter", { code: "Enter", key: "Enter" }],
  ["NumpadEnter", { code: "NumpadEnter", key: "Enter" }],
  ["Space", { code: "Space", key: " " }],
];

for (const [name, init] of reserved) {
  test(`6.3: przechwytywanie odrzuca ${name} bez konsumpcji`, async () => {
    const { dom, logic, root, started } = await makePanel();
    await startCapture(root);
    const hostKeys = countHostKeys(dom);
    const event = key(hostTarget(dom), init);
    assert.equal(event.defaultPrevented, false, "klawisz interfejsu zachowuje domyślną akcję");
    assert.equal(hostKeys(), 1, "klawisz interfejsu dociera do hosta");
    assert.equal(logic.getVoiceBind().code, previousBind.code, "poprzedni bind pozostaje zapisany");
    assert.match(root.querySelector(".bind-label").textContent, /Ustawianie/, "przechwytywanie trwa dalej");
    assert.match(root.querySelector(".status").textContent, /Tab, Enter i Space są zarezerwowane dla interfejsu/);
    assert.equal(started(), 0);
  });
}

const systemModifiers = [
  ["Meta", { code: "KeyM", key: "m", metaKey: true }, /Meta i AltGraph są zarezerwowane dla systemu i pisania/],
  ["AltGraph", { code: "AltGraph", key: "AltGraph", altGraph: true }, /Meta i AltGraph są zarezerwowane dla systemu i pisania/],
];

for (const [name, init, message] of systemModifiers) {
  test(`6.3: przechwytywanie odrzuca ${name} bez konsumpcji`, async () => {
    const { dom, logic, root, started } = await makePanel();
    await startCapture(root);
    const hostKeys = countHostKeys(dom);
    const event = key(hostTarget(dom), init);
    assert.equal(event.defaultPrevented, false, "modyfikator systemowy zachowuje domyślną akcję");
    assert.equal(hostKeys(), 1, "modyfikator systemowy dociera do hosta");
    assert.equal(logic.getVoiceBind().code, previousBind.code, "poprzedni bind pozostaje zapisany");
    assert.match(root.querySelector(".bind-label").textContent, /Ustawianie/, "przechwytywanie trwa dalej");
    assert.match(root.querySelector(".status").textContent, message);
    assert.equal(started(), 0);
  });
}

test("6.3: po odrzuceniu można zapisać prawidłową kombinację", async () => {
  const { dom, logic, root } = await makePanel();
  await startCapture(root);
  key(hostTarget(dom), { code: "Enter", key: "Enter" });
  key(hostTarget(dom), { code: "KeyN", key: "n", ctrlKey: true });
  await tick();
  assert.deepEqual(logic.getVoiceBind(), { code: "KeyN", ctrl: true, alt: false, shift: false });
  assert.doesNotMatch(root.querySelector(".bind-label").textContent, /Ustawianie/);
  assert.match(root.querySelector(".status").textContent, /Bind nagrywania: CTRL\+N/);
});

for (const [name, init] of reserved) {
  test(`6.3: aktywacja starego bindu ${name} jest niekonsumowana`, async () => {
    const legacyBind = { code: init.code, ctrl: false, alt: false, shift: false };
    const { dom, root, started } = await makePanel(legacyBind);
    assert.ok(root, "panel jest dostępny");
    const hostKeys = countHostKeys(dom);
    const event = key(hostTarget(dom), init);
    assert.equal(started(), 0, "zarezerwowany klawisz nie uruchamia nagrywania");
    assert.equal(event.defaultPrevented, false);
    assert.equal(hostKeys(), 1, "host zachowuje klawisz interfejsu");
  });
}

for (const [name, init] of systemModifiers) {
  test(`6.3: aktywacja z ${name} jest niekonsumowana`, async () => {
    const legacyBind = name === "AltGraph"
      ? { code: "AltGraph", ctrl: false, alt: false, shift: false }
      : previousBind;
    const activationInit = name === "Meta"
      ? { code: "KeyV", key: "v", ctrlKey: true, metaKey: true }
      : init;
    const { dom, started } = await makePanel(legacyBind);
    const hostKeys = countHostKeys(dom);
    const event = key(hostTarget(dom), activationInit);
    assert.equal(started(), 0, "modyfikator systemowy nie uruchamia nagrywania");
    assert.equal(event.defaultPrevented, false);
    assert.equal(hostKeys(), 1, "host zachowuje modyfikator systemowy");
  });
}
