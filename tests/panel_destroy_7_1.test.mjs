import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { createArkszeptPanel } from "../src/arkadia_arkszept/arkszept_panel.js";

function trackListeners(target) {
  const active = new Set();
  const add = target.addEventListener.bind(target);
  const remove = target.removeEventListener.bind(target);
  target.addEventListener = (type, fn, options) => {
    const record = { type, fn, options };
    active.add(record);
    add(type, fn, options);
  };
  target.removeEventListener = (type, fn, options) => {
    for (const record of active) {
      if (record.type === type && record.fn === fn) active.delete(record);
    }
    remove(type, fn, options);
  };
  return active;
}

function fixture() {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "https://arkadia.local/",
    pretendToBeVisual: true,
  });
  const { window: win } = dom;
  const docListeners = trackListeners(win.document);
  const winListeners = trackListeners(win);
  const intervals = new Map();
  const timeouts = new Map();
  let nextTimer = 1;
  win.setInterval = (cb, ms) => {
    const id = nextTimer++;
    intervals.set(id, { cb, ms });
    return id;
  };
  win.clearInterval = (id) => { intervals.delete(id); };
  win.setTimeout = (cb, ms) => {
    const id = nextTimer++;
    timeouts.set(id, { cb, ms });
    return id;
  };
  win.clearTimeout = (id) => { timeouts.delete(id); };
  let nextUrl = 1;
  const revoked = [];
  win.URL.createObjectURL = () => "blob:test-" + nextUrl++;
  win.URL.revokeObjectURL = (url) => { revoked.push(url); };
  const observers = [];
  win.ResizeObserver = class {
    constructor(cb) { this.cb = cb; this.disconnected = false; observers.push(this); }
    observe(target) { this.target = target; this.cb([{ target }], this); }
    disconnect() { this.disconnected = true; }
  };

  const storage = new Map();
  storage.set("currentCharacter", "adal");
  storage.set("adal:arkszept.contacts", JSON.stringify([
    { name: "Boria", genitive: "borii", dative: "borii" },
  ]));
  globalThis.localStorage = win.localStorage;
  const logic = createArkszeptLogic({
    sendCommand: async () => {},
    printLine: () => {},
    storageGet: (key) => storage.has(key) ? storage.get(key) : null,
    storageSet: (key, value) => { storage.set(key, String(value)); return true; },
    storageRemove: (key) => { storage.delete(key); return true; },
    currentChar: () => "adal",
    setTimeoutFn: () => ({}),
    clearTimeoutFn: () => {},
    randomBytes: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
    cryptoSubtle: globalThis.crypto.subtle,
    onEvent: () => {},
  });
  logic.init();
  const contact = logic.getContact("Boria");
  contact.machine.state = "sparowany";
  contact.machine.session.kSend = new Uint8Array(32).fill(1);
  contact.machine.session.kRecv = new Uint8Array(32).fill(2);
  contact.machine.peerCaps = 31;
  contact.machine.fp8 = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  const panel = createArkszeptPanel({ logic, doc: win.document });
  panel.open();
  panel.selectContact("Boria");
  return {
    dom, win, logic, contact, panel, docListeners, winListeners,
    intervals, timeouts, observers, revoked,
  };
}

test("7.1: destroy panelu zwalnia DOM, listenery, observacje, timery i URL-e", () => {
  const ui = fixture();
  ui.logic.voiceState = () => ({ recording: true, preview: false });
  ui.panel.handleEvent("processing", {});
  assert.equal(ui.intervals.size, 1, "fixture: aktywny licznik nagrywania");

  ui.contact.history.push({
    dir: "in", text: "obraz", ts: Date.now(), plain: false,
    image: { format: 2, bytes: new Uint8Array([1, 2, 3]) },
  });
  ui.panel.handleEvent("history", { name: "Boria" });
  ui.panel._root.querySelector(".img-open").click();
  assert.ok(ui.panel._root.querySelector(".img-zoom"), "fixture: zoom otwarty");
  ui.panel._root.dispatchEvent(new ui.win.Event("compositionend", { bubbles: true }));
  assert.equal(ui.timeouts.size, 1, "fixture: odlozone zakonczenie IME");
  assert.equal(ui.observers.length, 1, "fixture: observator rozmiaru");

  assert.equal(typeof ui.panel.destroy, "function");
  const panelDocListeners = [...ui.docListeners].filter((r) =>
    r.options === true && ["pointerdown", "click", "keydown", "keyup"].includes(r.type)
  );
  assert.equal(panelDocListeners.length, 4, "fixture: cztery listenery dokumentu panelu");
  ui.panel.destroy();
  assert.equal(ui.win.document.getElementById("arkadia-arkszept-panel"), null);
  assert.equal(
    panelDocListeners.some((r) => ui.docListeners.has(r)),
    false,
    "listenerzy dokumentu panelu odczepieni"
  );
  assert.equal(ui.winListeners.size, 0, "listenerzy okna odczepieni");
  assert.equal(ui.observers[0].disconnected, true);
  assert.equal(ui.intervals.size, 0, "interwal zatrzymany");
  assert.equal(ui.timeouts.size, 0, "timer IME zatrzymany");
  assert.deepEqual(ui.revoked, ["blob:test-1"], "URL zoomu zwolniony");
  assert.equal(ui.panel.isOpen(), false);

  ui.panel.open();
  ui.panel.handleEvent("status", { text: "po zamknieciu" });
  assert.equal(ui.win.document.getElementById("arkadia-arkszept-panel"), null);
  const clearCount = ui.timeouts.size + ui.intervals.size;
  ui.panel.destroy();
  assert.equal(ui.timeouts.size + ui.intervals.size, clearCount);
  assert.deepEqual(ui.revoked, ["blob:test-1"], "podwojny destroy nie zwalnia ponownie");
});
