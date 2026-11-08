// Fala W31 (D2): menu nosnika i menu trojkropkowe 1:1 z dg:
// - przycisk menu ⋮ w naglowku rozmowy (.peer), na koncu wiersza
//   (dg contactRow L7741-7797: backBtn, convName, bearerChip, ttlChip,
//   shieldBtn, menuBtn);
// - oba menu renderuja sie w overlayu .menu-host pod naglowkiem
//   (dg .arkszept-menu-host L2582: position:absolute; top:2.45rem=39px;
//   left/right 0.45rem=7px; bottom 0.3rem=5px; z-index 30;
//   pointer-events:none, dzieci auto) — dropdown NAD trescia, nigdy
//   "gdzieś na dole" w pasku kontrolek;
// - pozycje menu 13px / min-height 32px (dg .arkszept-menu-item L2843).
// RED->GREEN wzorem w28_1panel.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { createArkszeptPanel } from "../src/arkadia_arkszept/arkszept_panel.js";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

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

async function fixture() {
  const dom = makeDom();
  const logic = makeLogic("adal");
  await logic.addContact("Boria", "borii", "borii");
  const panel = createArkszeptPanel({ logic, doc: dom.window.document });
  panel.open();
  return { dom, logic, panel, root: panel._root };
}

const $ = (root, sel) => root.querySelector(sel);

const PANEL_SRC = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "../src/arkadia_arkszept/arkszept_panel.js"), "utf8");

test("W31.4: menu ⋮ w naglowku rozmowy (.peer .menu-btn), nie w kontrolkach", async () => {
  storeMap.clear();
  const { root } = await fixture();
  $(root, ".crow").click();
  await tick();
  assert.ok($(root, ".peer .menu-btn"), "menu-btn w naglowku peer");
  assert.ok(!$(root, ".kontrolki .menu-btn"), "menu-btn zniknal z kontrolek");
  // kolejnosc 1:1 dg contactRow: menuBtn NA KONCU wiersza (po tarczy)
  const peer = $(root, ".peer");
  const kids = [...peer.children];
  assert.ok(kids.indexOf($(root, ".menu-btn")) > kids.indexOf($(root, ".shield-btn")),
    "menu-btn za tarcza na koncu wiersza naglowka");
});

test("W31.4: menu nosnika otwiera sie w overlayu .menu-host pod naglowkiem", async () => {
  storeMap.clear();
  const { root } = await fixture();
  $(root, ".crow").click();
  await tick();
  $(root, ".bearer-chip").click();
  await tick();
  const bm = $(root, ".menu-host .bearer-menu");
  assert.ok(bm, "bearer-menu w .menu-host");
  assert.equal(bm.style.display, "", "bearer-menu widoczne");
  assert.ok(!$(root, ".kontrolki .bearer-menu"), "bearer-menu zniknelo z kontrolek");
  // pozycje Szept/Telepatia jak dotad
  const items = [...bm.querySelectorAll("[role='menuitemradio'], .menu-item, button")];
  assert.ok(items.length >= 2, "pozycje Szept/Telepatia w menu nosnika");
});

test("W31.4: menu ⋮ otwiera sie w overlayu .menu-host pod naglowkiem", async () => {
  storeMap.clear();
  const { root } = await fixture();
  $(root, ".crow").click();
  await tick();
  $(root, ".peer .menu-btn").click();
  await tick();
  const ml = $(root, ".menu-host .menu-list:not(.bearer-menu)");
  assert.ok(ml, "menu-list w .menu-host");
  assert.equal(ml.style.display, "", "menu-list widoczne");
  assert.ok(!$(root, ".kontrolki .menu-list"), "zadne menu nie zostalo w kontrolkach");
  assert.ok([...ml.querySelectorAll(".menu-item")].length > 0, "pozycje menu w overlayu");
});

test("W31.4: .menu-host to overlay 1:1 dg (CSS) i dziecko .main pod .peer", async () => {
  storeMap.clear();
  const { root } = await fixture();
  // dg L2582: position:absolute; top:2.45rem(=39px); left/right 0.45rem(=7px);
  // bottom:0.3rem(=5px); z-index:30; pointer-events:none — dzieci auto
  assert.match(PANEL_SRC, /\.menu-host\{[^}]*position:\s*absolute/, "menu-host absolute");
  assert.match(PANEL_SRC, /\.menu-host\{[^}]*top:\s*39px/, "menu-host top 39px (dg 2.45rem)");
  assert.match(PANEL_SRC, /\.menu-host\{[^}]*pointer-events:\s*none/, "menu-host pointer-events none");
  assert.match(PANEL_SRC, /\.menu-host \.menu-list\{[^}]*pointer-events:\s*auto/, "menu w hoscie lapie kliki");
  // .main kotwiczy overlay
  assert.match(PANEL_SRC, /\.main \{[^}]*position:\s*relative/, ".main relative (kotwica overlayu)");
  // DOM: .menu-host w .main, zaraz za .peer (dg convPane: contactRow -> menuHost)
  const main = $(root, ".main");
  const mh = $(root, ".main > .menu-host");
  assert.ok(mh, "menu-host dzieckiem .main");
  const kids = [...main.children];
  assert.equal(kids.indexOf(mh), kids.indexOf($(root, ".peer")) + 1,
    "menu-host zaraz za naglowkiem peer");
});

test("W31.4: pozycje menu 13px / min-height 32px (dg .arkszept-menu-item L2843)", async () => {
  assert.match(PANEL_SRC, /\.menu-host \.menu-item\{[^}]*font-size:\s*13px/, "menu-item 13px");
  assert.match(PANEL_SRC, /\.menu-host \.menu-item\{[^}]*min-height:\s*32px/, "menu-item min-height 32px");
});

test("W31.4: regresja — Esc zamyka menu, menu ⋮ i nosnika wzajemnie rozlaczne", async () => {
  storeMap.clear();
  const { dom, root } = await fixture();
  $(root, ".crow").click();
  await tick();
  // nosnik otwarty -> klik ⋮ zamyka nosnik, otwiera ⋮
  $(root, ".bearer-chip").click();
  await tick();
  assert.ok($(root, ".menu-host .bearer-menu").style.display === "", "nosnik otwarty");
  $(root, ".peer .menu-btn").click();
  await tick();
  assert.equal($(root, ".menu-host .bearer-menu").style.display, "none", "klik ⋮ zamyka nosnik");
  assert.equal($(root, ".menu-host .menu-list:not(.bearer-menu)").style.display, "", "menu ⋮ otwarte");
  // Esc zamyka menu ⋮
  dom.window.document.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
  await tick();
  assert.equal($(root, ".menu-host .menu-list:not(.bearer-menu)").style.display, "none", "Esc zamyka menu");
});
