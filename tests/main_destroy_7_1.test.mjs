import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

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

const boot = await (async () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "https://arkadia.local/",
    pretendToBeVisual: true,
  });
  const { window: win } = dom;
  const docListeners = trackListeners(win.document);
  const winListeners = trackListeners(win);
  const intervals = new Map();
  let nextTimer = 1;
  win.setInterval = (cb, ms) => {
    const id = nextTimer++;
    intervals.set(id, { cb, ms });
    return id;
  };
  win.clearInterval = (id) => { intervals.delete(id); };
  win.setTimeout = (cb, ms, ...args) => {
    const timer = setTimeout(cb, ms, ...args);
    if (timer.unref) timer.unref();
    return timer;
  };
  win.clearTimeout = (timer) => clearTimeout(timer);
  win.localStorage.setItem("currentCharacter", "adal");
  win.Output = { buffer: [] };
  const shim = {
    lineHandler: null,
    sent: [],
    setLineHandler(fn) { this.lineHandler = fn; },
    sendQuiet(cmd) { this.sent.push(cmd); },
  };
  win.__arkszept_shim = shim;
  const closes = { audio: 0, ios: 0 };
  globalThis.__arkszeptVosAdapter = {
    async close() { closes.audio += 1; },
  };
  globalThis.__arkszeptIosAdapter = {
    async close() { closes.ios += 1; },
  };
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.localStorage = win.localStorage;
  try {
    await import("../src/arkadia_arkszept/arkszept_main.js");
  } finally {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.localStorage;
    delete globalThis.__arkszeptVosAdapter;
    delete globalThis.__arkszeptIosAdapter;
  }
  return { dom, win, shim, closes, intervals, docListeners, winListeners, core: win.__arkszept_core };
})();

test("7.1 kontrola: punkt wejscia przed teardown ma aktywny handler i sweep", () => {
  assert.equal(typeof boot.shim.lineHandler, "function");
  assert.equal(boot.intervals.size, 1);
  assert.equal(boot.core.logic.onCommand("/arkszept"), true);
});

test("7.1: pagehide wykonuje wspolny, idempotentny teardown calego pluginu", async () => {
  const oldLine = boot.win.__arkszept_on_line__;
  const oldCommand = boot.win.__arkszept_on_command__;
  const panelDocListeners = [...boot.docListeners].filter((r) =>
    r.options === true && ["pointerdown", "click", "keydown", "keyup"].includes(r.type)
  );
  assert.equal(panelDocListeners.length, 4, "fixture: cztery listenery dokumentu panelu");
  boot.win.dispatchEvent(new boot.win.Event("pagehide"));
  if (typeof boot.core.destroy === "function") await boot.core.destroy();
  else await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(boot.closes.audio, 1, "adapter audio zamkniety");
  assert.equal(boot.closes.ios, 1, "adapter obrazu zamkniety");
  assert.equal(boot.intervals.size, 0, "sweep zatrzymany");
  assert.equal(boot.shim.lineHandler, null, "handler linii odczepiony");
  assert.equal(boot.win.__arkszept_on_line__, undefined);
  assert.equal(boot.win.__arkszept_on_command__, undefined);
  assert.equal(boot.win.document.getElementById("arkadia-arkszept-panel"), null);
  assert.equal([...boot.winListeners].some((r) => r.type === "storage"), false);
  assert.equal([...boot.winListeners].some((r) => r.type === "resize"), false);
  assert.equal([...boot.winListeners].some((r) => r.type === "blur"), false);
  assert.equal(
    panelDocListeners.some((r) => boot.docListeners.has(r)),
    false,
    "listenerzy dokumentu panelu odczepieni"
  );
  assert.equal(oldLine("Szepnij komu co?").action, "pass");
  assert.equal(oldCommand("/arkszept"), false);
  assert.deepEqual(boot.shim.sent, [], "zero komend po destroy");

  if (typeof boot.core.destroy === "function") await boot.core.destroy();
  boot.win.dispatchEvent(new boot.win.Event("pagehide"));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(boot.closes.audio, 1, "podwojny destroy nie zamyka audio ponownie");
  assert.equal(boot.closes.ios, 1, "podwojny destroy nie zamyka obrazu ponownie");
  assert.equal(boot.intervals.size, 0);
  assert.deepEqual(boot.shim.sent, []);
});
