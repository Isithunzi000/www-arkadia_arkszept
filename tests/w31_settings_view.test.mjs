// Fala W31 (D4): widok Ustawień 1:1 z dg renderSettingsView/closeSettingsView
// (index.ts L5124-5135, L5236-5262):
// - ustawienia renderuja sie w STREFIE HISTORII (jak Pomoc/TTL/SAS),
//   nie jako osobny pasek miedzy kontrolkami a kompozerem;
// - naglowek widoku ma strzalke wstecz (aria-label "Wroc") — do tej pory
//   jedynymi wyjsciami byly Esc albo ukryty w 1-panel trybik (pulapka
//   zgloszona przez ownera: z widoku ustawien otwartego z menu trojkropka
//   nie bylo widocznej drogi powrotu);
// - klik strzalki zamyka ustawienia; w 1-panel wracamy do widoku sprzed
//   wejscia (lista albo rozmowa), w 2-panel zostajemy w rozmowie;
// - Esc nadal zamyka (panel_layers L229) — regresja.
// RED->GREEN wzorem w28_1panel.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { createArkszeptPanel } from "../src/arkadia_arkszept/arkszept_panel.js";

const tick = () => new Promise((r) => setTimeout(r, 20));

const storeMap = new Map();
globalThis.localStorage = {
  getItem: (k) => (storeMap.has(k) ? storeMap.get(k) : null),
  setItem: (k, v) => { storeMap.set(k, String(v)); },
  removeItem: (k) => { storeMap.delete(k); },
  clear: () => { storeMap.clear(); },
};

function makeLogic(charName, opts = {}) {
  const storage = new Map();
  const logic = createArkszeptLogic({
    sendCommand: async () => {},
    printLine: () => {},
    storageGet: (k) => (storage.has(k) ? storage.get(k) : null),
    storageSet: (k, v) => { storage.set(k, String(v)); return true; },
    storageRemove: (k) => { storage.delete(k); },
    currentChar: () => charName,
    setTimeoutFn: (cb, ms) => ({ cb, ms, dead: false }),
    clearTimeoutFn: (t) => { if (t) t.dead = true; },
    randomBytes: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
    cryptoSubtle: globalThis.crypto.subtle,
    ...opts,
  });
  logic.init();
  return logic;
}

function makeDom() {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://arkadia.local/" });
  dom.window.ResizeObserver = class {
    constructor(cb) { this.cb = cb; }
    observe(el) { this.el = el; this.cb([{ target: el }], this); }
  };
  return dom;
}

function trackRo(dom) {
  dom.window.__roInstances = [];
  const Original = dom.window.ResizeObserver;
  dom.window.ResizeObserver = class extends Original {
    constructor(cb) { super(cb); dom.window.__roInstances.push(this); }
  };
}

function setWidth(dom, panel, width) {
  const host = panel._root.host;
  host.getBoundingClientRect = () => ({
    width, height: 560, top: 0, left: 0, right: width, bottom: 560,
    x: 0, y: 0, toJSON: () => ({}),
  });
  for (const ro of (dom.window.__roInstances || [])) {
    if (ro.el === host) ro.cb([{ target: host }], ro);
  }
}

async function fixture(width = 800) {
  const dom = makeDom();
  trackRo(dom);
  const logic = makeLogic("adal");
  await logic.addContact("Boria", "borii", "borii");
  const panel = createArkszeptPanel({ logic, doc: dom.window.document });
  panel.open();
  setWidth(dom, panel, width);
  return { dom, logic, panel, root: panel._root };
}

const $ = (root, sel) => root.querySelector(sel);
const $$ = (root, sel) => [...root.querySelectorAll(sel)];

function openSettingsViaGear(root) {
  $(root, ".gear-btn").click();
}

function openSettingsViaMenu(root) {
  $(root, ".menu-btn").click();
  const item = $$(root, ".menu-list .menu-item")
    .find((el) => el.textContent.includes("Ustawienia"));
  assert.ok(item, "menu trojkropka ma pozycje Ustawienia");
  item.click();
}

test("W31.2: ustawienia renderuja sie w strefie historii (.hist), nie paskiem", async () => {
  storeMap.clear();
  const { root } = await fixture(800);
  openSettingsViaGear(root);
  await tick();
  const settings = $(root, ".hist .settings");
  assert.ok(settings, "widok ustawien wewnatrz strefy historii");
  assert.ok(settings.querySelector("h4"), "tytul widoku");
});

test("W31.2: naglowek ustawien ma strzalke wstecz (aria-label Wroc)", async () => {
  storeMap.clear();
  const { root } = await fixture(800);
  openSettingsViaGear(root);
  await tick();
  const back = $(root, ".hist .settings .settings-back");
  assert.ok(back, "strzalka wstecz w naglowku ustawien");
  assert.equal(back.getAttribute("aria-label"), "Wróć", "aria-label 1:1 dg");
});

test("W31.2: klik strzalki zamyka ustawienia i przywraca historie (2-panel)", async () => {
  storeMap.clear();
  const { root } = await fixture(800);
  openSettingsViaGear(root);
  await tick();
  $(root, ".hist .settings .settings-back").click();
  await tick();
  assert.ok(!$(root, ".hist .settings"), "ustawienia zamkniete");
  assert.equal($(root, ".side").classList.contains("hidden"), false, "lista widoczna (2-panel)");
  assert.equal($(root, ".main").classList.contains("hidden"), false, "rozmowa widoczna (2-panel)");
});

test("W31.2: 1-panel — klik strzalki z ustawien wraca do aktywnej rozmowy", async () => {
  storeMap.clear();
  const { root } = await fixture(500); // < 640 = 1-panel
  // przejsc do rozmowy (kolumna main), otworzyc ustawienia z menu trojkropka
  $(root, ".crow").click();
  await tick();
  openSettingsViaMenu(root);
  await tick();
  assert.ok($(root, ".hist .settings"), "ustawienia otwarte z menu trojkropka");
  $(root, ".hist .settings .settings-back").click();
  await tick();
  assert.ok(!$(root, ".hist .settings"), "ustawienia zamkniete");
  assert.equal($(root, ".side").classList.contains("hidden"), true, "1-panel: lista schowana");
  assert.equal($(root, ".main").classList.contains("hidden"), false, "1-panel: rozmowa przywrocona");
  assert.ok($(root, ".composer textarea"), "kompozer jest dostepny bez ponownego otwierania rozmowy");
});

test("W31.2: 1-panel — ustawienia otwarte z listy wracaja do listy", async () => {
  storeMap.clear();
  const { root } = await fixture(500);
  openSettingsViaGear(root);
  await tick();
  assert.ok($(root, ".hist .settings"), "ustawienia otwarte z listy");
  $(root, ".hist .settings .settings-back").click();
  await tick();
  assert.equal($(root, ".side").classList.contains("hidden"), false, "lista zostaje przywrocona");
  assert.equal($(root, ".main").classList.contains("hidden"), true, "rozmowa nie jest wymuszana");
});

test("W31.2: Esc nadal zamyka ustawienia (regresja)", async () => {
  storeMap.clear();
  const { dom, root } = await fixture(800);
  openSettingsViaGear(root);
  await tick();
  assert.ok($(root, ".hist .settings"), "ustawienia otwarte");
  const ev = new dom.window.KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true });
  // handler na dokumencie strony w fazie capture (L3462)
  dom.window.document.dispatchEvent(ev);
  await tick();
  assert.ok(!$(root, ".hist .settings"), "Esc zamyka ustawienia");
});
