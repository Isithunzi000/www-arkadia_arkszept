// Parytet 6.2: obsłużony bind głosowy konsumuje zdarzenie przed hostem.
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { createArkszeptPanel } from "../src/arkadia_arkszept/arkszept_panel.js";

const panels = [];

afterEach(() => {
  while (panels.length) panels.pop().close();
});

async function makePanel() {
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
  let bind = { code: "KeyV", ctrl: true, alt: false, shift: false };
  let started = 0;
  logic.getVoiceBind = () => bind;
  logic.voicePtt = () => true;
  logic.voiceState = () => ({ recording: false });
  logic.voicePending = () => false;
  logic.voicePreview = () => null;
  logic.startVoice = async () => { started += 1; return { ok: true }; };
  const panel = createArkszeptPanel({ logic, doc: dom.window.document });
  panel.open();
  panel.selectContact("Boria");
  panels.push(panel);
  panel._root.querySelector(".mic-btn").disabled = false;
  return {
    dom,
    panel,
    root: panel._root,
    started: () => started,
    setBind: (next) => { bind = next; },
  };
}

function key(target, init) {
  const event = new target.ownerDocument.defaultView.KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    composed: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

test("6.2: obsłużony bind zatrzymuje drugą akcję hosta", async () => {
  const { dom, started } = await makePanel();
  const target = dom.window.document.getElementById("host");
  let hostActions = 0;
  dom.window.document.addEventListener("keydown", () => { hostActions += 1; });
  const event = key(target, { code: "KeyV", key: "v", ctrlKey: true });
  assert.equal(started(), 1, "rozpoznany bind rozpoczyna nagrywanie");
  assert.equal(event.defaultPrevented, true, "obsłużony bind blokuje domyślną akcję");
  assert.equal(hostActions, 0, "host nie może wykonać drugiej akcji dla tego samego klawisza");
});

test("6.2: klawisz spoza bindu pozostaje niekonsumowany", async () => {
  const { dom, started } = await makePanel();
  const target = dom.window.document.getElementById("host");
  let hostActions = 0;
  dom.window.document.addEventListener("keydown", () => { hostActions += 1; });
  const event = key(target, { code: "KeyX", key: "x", ctrlKey: true });
  assert.equal(started(), 0, "inny klawisz nie rozpoczyna nagrywania");
  assert.equal(event.defaultPrevented, false);
  assert.equal(hostActions, 1, "host nadal otrzymuje zdarzenie nieobsłużone");
});

test("6.2: zwykły bind w polu tekstowym pozostaje pisaniem", async () => {
  const { dom, root, started, setBind } = await makePanel();
  setBind({ code: "KeyV", ctrl: false, alt: false, shift: false });
  const textarea = root.querySelector(".composer textarea");
  let panelEvents = 0;
  root.addEventListener("keydown", () => { panelEvents += 1; });
  const event = key(textarea, { code: "KeyV", key: "v" });
  assert.equal(started(), 0, "pisanie nie uruchamia nagrywania");
  assert.equal(event.defaultPrevented, false);
  assert.equal(panelEvents, 1, "zdarzenie dociera do panelu jako nieobsłużone pisanie");
});
