// Fala W31 (D5-A): parity struktury i CSS z dg — kolejnosc stref kolumny
// rozmowy 1:1 z dg convPane (L7967-7978): contactRow -> menuHost ->
// contactInlineHost -> bannerHost -> historyWrap -> composerRow -> (ukryte
// inputy) -> pickerHost -> metaRow -> checkRow -> bottomRow; oraz wartosci
// CSS 1:1 dg (rem->px po bazie 16px): lista 216px (L2603), wiersz kontaktu
// 32px/26px avatar/13px nazwa/11px podglad (L2612-2619), chipy 11px/24px/
// 999px (L2637), historia z obramowaniem (L2757), kompozer align-end +
// tool-btn 32px (L2643-2645), Wyslij = accent/min-h 28px (L2741), toggle
// Szyfruj obramowany accent (L2800), strefy meta/check/bottom (L2652,
// L2795-2799). RED->GREEN wzorem w28_1panel.test.mjs.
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
  // version podana, zeby stopka .ver-foot sie renderowala (panelVersion
  // z opts.version; bez niej bottom-row nie ma stopki — dg zawsze ma)
  const panel = createArkszeptPanel({ logic, doc: dom.window.document, version: "9.9.9-test" });
  panel.open();
  return { dom, logic, panel, root: panel._root };
}

const $ = (root, sel) => root.querySelector(sel);

const PANEL_SRC = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "../src/arkadia_arkszept/arkszept_panel.js"), "utf8");

test("W31.5: kolejnosc stref .main 1:1 dg convPane (L7967-7978)", async () => {
  storeMap.clear();
  const { root } = await fixture();
  $(root, ".crow").click();
  await tick();
  const main = $(root, ".main");
  const order = ["peer", "menu-host", "inline-guard-host", "pairzone",
    "hist-wrap", "composer", "picker-host", "meta-row", "check-row", "bottom-row"];
  const kids = [...main.children];
  let prev = -1;
  for (const cls of order) {
    const el = kids.find((k) => k.classList.contains(cls));
    assert.ok(el, "strefa ." + cls + " w .main");
    const idx = kids.indexOf(el);
    assert.ok(idx > prev, "." + cls + " po poprzedniej strefie (dg convPane)");
    prev = idx;
  }
  assert.equal(kids[kids.length - 1], $(root, ".bottom-row"), "bottom-row ostatni (dg L7978)");
  assert.ok(!$(root, ".kontrolki"), "pasek .kontrolki rozwiązany (strefy dg)");
});

test("W31.5: kompozer 1:1 dg — tools | textarea | ttl | Wyślij (L7890-7893)", async () => {
  storeMap.clear();
  const { root } = await fixture();
  $(root, ".crow").click();
  await tick();
  const tools = $(root, ".composer .composer-tools");
  assert.ok(tools, "host narzedzi w kompozerze (dg arkszept-composer-tools)");
  for (const cls of [".mic-btn", ".file-btn", ".img-btn", ".emoji-btn"]) {
    assert.ok(tools.querySelector(cls), cls + " w composer-tools");
  }
  const kids = [...$(root, ".composer").children];
  const iTools = kids.indexOf(tools);
  const iTa = kids.indexOf($(root, ".composer textarea"));
  const iTtl = kids.indexOf($(root, ".composer .ttl-btn"));
  const iSend = kids.indexOf($(root, ".composer .send-btn"));
  assert.ok(iTools === 0, "tools pierwsze w kompozerze (dg)");
  assert.ok(iTa > iTools && iTtl > iTa && iSend > iTtl,
    "kolejnosc: tools -> textarea -> ttl -> Wyslij");
});

test("W31.5: meta-row = licznik + Odbiorcy + rec (dg L7898-7915)", async () => {
  storeMap.clear();
  const { dom, logic, root } = await fixture();
  $(root, ".crow").click();
  await tick();
  assert.ok($(root, ".meta-row .do-btn"), "Odbiorcy w meta-row");
  assert.ok($(root, ".meta-row .rec"), "wskaznik nagrywania w meta-row");
  // licznik telepatii w meta-row PRZED Odbiorcy (dg kolejnosc)
  logic.setBearer("Boria", "telepatia");
  await tick();
  const ta = $(root, ".composer textarea");
  ta.value = "abc";
  ta.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  await tick();
  const lc = $(root, ".meta-row .lines-counter");
  assert.ok(lc, "licznik linii w meta-row");
  const mkids = [...$(root, ".meta-row").children];
  assert.ok(mkids.indexOf(lc) < mkids.indexOf($(root, ".meta-row .do-btn")),
    "licznik przed Odbiorcy (dg L7901-7904)");
});

test("W31.5: check-row = Szyfruj + Enter; bottom-row = status + stopka", async () => {
  storeMap.clear();
  const { root } = await fixture();
  assert.ok($(root, ".check-row .enc-label"), "Szyfruj w check-row");
  assert.ok($(root, ".check-row .enter-label"), "Enter wysyła w check-row");
  assert.ok($(root, ".bottom-row .status"), "status w bottom-row");
  assert.ok($(root, ".bottom-row .ver-foot"), "stopka w bottom-row");
});

test("W31.5: CSS — lista 216px w 2-panel, rosnaca w 1-panel (dg L2603-2604)", () => {
  assert.match(PANEL_SRC, /\[data-layout="two"\] \.side\s*\{[^}]*flex:\s*0 0 216px/,
    "side 216px w 2-panel (dg 13.5rem)");
  assert.match(PANEL_SRC, /\[data-layout="single"\] \.side\s*\{[^}]*flex:\s*1 1 auto/,
    "side rosnaca w 1-panel (dg)");
});

test("W31.5: CSS — wiersz kontaktu 1:1 dg (L2612-2619)", () => {
  assert.match(PANEL_SRC, /\.crow\s*\{[^}]*min-height:\s*32px/, "wiersz min-height 32px");
  assert.match(PANEL_SRC, /\.crow\.on\s*\{[^}]*box-shadow:\s*inset 2px 0 0/,
    "aktywny = inset 2px accent (dg row-active, nie border-left)");
  assert.match(PANEL_SRC, /\.avatar\s*\{[^}]*width:\s*26px/, "avatar 26px");
  assert.match(PANEL_SRC, /\.avatar\s*\{[^}]*font-size:\s*13px/, "avatar font 13px");
  assert.match(PANEL_SRC, /\.cname\s*\{[^}]*font-size:\s*13px/, "nazwa 13px");
  assert.match(PANEL_SRC, /\.cprev\s*\{[^}]*font-size:\s*11px/, "podglad 11px");
});

test("W31.5: CSS — chipy naglowka 1:1 dg (L2637)", () => {
  assert.match(PANEL_SRC, /\.bearer-chip, \.ttl-chip\s*\{[^}]*min-height:\s*24px/, "chip 24px");
  assert.match(PANEL_SRC, /\.bearer-chip, \.ttl-chip\s*\{[^}]*border-radius:\s*999px/, "chip radius 999px");
  assert.match(PANEL_SRC, /\.bearer-chip, \.ttl-chip\s*\{[^}]*font-size:\s*11px/, "chip font 11px");
});

test("W31.5: CSS — historia obramowana jak dg (L2757)", () => {
  assert.match(PANEL_SRC, /\.hist \{[^}]*border:\s*1px solid var\(--arkszept-border\)/, "hist border");
  assert.match(PANEL_SRC, /\.hist \{[^}]*border-radius:\s*0\.25rem/, "hist radius 0.25rem");
  assert.match(PANEL_SRC, /\.hist \{[^}]*background:\s*var\(--arkszept-bg\)/, "hist tlo bg");
});

test("W31.5: CSS — kompozer + tool-btn + Wyślij 1:1 dg (L2643-2645, L2741)", () => {
  assert.match(PANEL_SRC, /\.composer\s*\{[^}]*align-items:\s*flex-end/, "composer align-end");
  assert.match(PANEL_SRC, /\.tool-btn\s*\{[^}]*min-width:\s*32px/, "tool-btn 32px szer");
  assert.match(PANEL_SRC, /\.tool-btn\s*\{[^}]*min-height:\s*32px/, "tool-btn 32px wys");
  assert.match(PANEL_SRC, /\.send-btn\s*\{[^}]*min-height:\s*28px/, "Wyslij min-height 28px");
  assert.match(PANEL_SRC, /\.send-btn\s*\{[^}]*color:\s*var\(--arkszept-bg\)/,
    "Wyslij tekst w kolorze tla (dg arkszept-btn)");
});

test("W31.5: CSS — Szyfruj jako obramowany toggle accent (dg L2800) + strefy", () => {
  assert.match(PANEL_SRC, /\.enc-label\s*\{[^}]*border:\s*1px solid var\(--arkszept-accent\)/,
    "Szyfruj border accent");
  assert.match(PANEL_SRC, /\.enc-label\s*\{[^}]*font-weight:\s*500/, "Szyfruj font 500");
  assert.match(PANEL_SRC, /\.meta-row\s*\{[^}]*font-size:\s*11px/, "meta-row 11px");
  assert.match(PANEL_SRC, /\.meta-row:empty\s*\{[^}]*display:\s*none/, "pusta meta-row chowa sie (dg)");
  assert.match(PANEL_SRC, /\.status \{[^}]*font-size:\s*12px/, "status 12px (dg L2795)");
  assert.match(PANEL_SRC, /\.ver-foot\s*\{[^}]*font-size:\s*11px/, "stopka 11px (dg L2798)");
  assert.match(PANEL_SRC, /\.main > div:empty\s*\{[^}]*display:\s*none/,
    "puste hosty stref chowaja sie (dg conv-pane>div:empty)");
});
