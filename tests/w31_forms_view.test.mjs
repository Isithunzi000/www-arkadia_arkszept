// Fala W31 (D3): formularze dodawania/edycji kontaktu 1:1 z dg
// (renderHistory L3298-3310 + buildAddInline L5426 / buildEditInline L5481):
// - forma to PELNY WIDOK w strefie historii (podmienia wpisy jak Pomoc/TTL),
//   nie waski pasek w kontrolkach nad kompozerem;
// - pola na pelna szerokosc (dg .arkszept-add-inputs .arkszept-input
//   flex:1 1 8rem; min-width:7rem, L2807), placeholder mniejszy niz tekst
//   (dg 10.5px vs 13px, L2596) — opis "Dopelniacz (kogo? czego?)" ma sie
//   miescic w polu;
// - guard brudnej formy (Masz niezapisane zmiany) zyje w pasie pod
//   naglowkiem (dg contactInlineHost L5313-5404), nie w kontrolkach;
// - Anuluj/Esc/guard — regresja (zachowanie z W16).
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

test("W31.3: forma dodawania renderuje sie w strefie historii (.hist .add-form)", async () => {
  storeMap.clear();
  const { root } = await fixture();
  $(root, ".add-btn").click();
  await tick();
  const form = $(root, ".hist .add-form");
  assert.ok(form, "forma dodawania w strefie historii");
  assert.ok(form.querySelector("input"), "pola w formie");
  assert.ok(!$(root, ".kontrolki .add-form"), "formy nie ma w kontrolkach");
});

test("W31.3: forma edycji renderuje sie w strefie historii (.hist .edit-form)", async () => {
  storeMap.clear();
  const { root } = await fixture();
  $(root, ".crow").click();
  await tick();
  $(root, ".menu-btn").click();
  const item = [...root.querySelectorAll(".menu-list .menu-item")]
    .find((el) => el.textContent.includes("Edytuj kontakt"));
  assert.ok(item, "menu ma Edytuj kontakt");
  item.click();
  await tick();
  const form = $(root, ".hist .edit-form");
  assert.ok(form, "forma edycji w strefie historii");
  assert.ok(!$(root, ".kontrolki .edit-form"), "formy nie ma w kontrolkach");
});

test("W31.3: pola formy na pelna szerokosc + placeholder mniejszy (CSS 1:1 dg)", async () => {
  // dg L2807: .arkszept-add-inputs .arkszept-input{flex:1 1 8rem;min-width:7rem}
  assert.match(PANEL_SRC, /\.add-form \.add-inputs input[^{]*\{[^}]*flex:\s*1 1 8rem/,
    "pola add: flex 1 1 8rem jak dg");
  assert.match(PANEL_SRC, /\.edit-form \.edit-inputs input[^{]*\{[^}]*flex:\s*1 1 8rem/,
    "pola edit: flex 1 1 8rem jak dg");
  // dg L2596: placeholder 10.5px przy foncie pola 13px
  assert.match(PANEL_SRC, /::placeholder\{[^}]*font-size:\s*10\.5px/, "placeholder 10.5px jak dg");
});

test("W31.3: guard brudnej formy w pasie pod naglowkiem (.inline-guard-host)", async () => {
  storeMap.clear();
  const { dom, root } = await fixture();
  $(root, ".add-btn").click();
  await tick();
  const nameInput = $(root, ".hist .add-form input");
  nameInput.value = "Czes";
  nameInput.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  // brudna forma + powrot do listy = guard
  const back = $(root, ".back-btn");
  if (back && !back.classList.contains("hidden")) back.click();
  else $(root, ".gear-btn"); // 2-panel: guard przez zaznaczenie innej rozmowy nie ma sensu
  await tick();
  const guard = $(root, ".inline-guard-host .form-guard");
  assert.ok(guard, "pasek guarda w hoscie pod naglowkiem");
  assert.ok(!$(root, ".kontrolki .form-guard"), "guarda nie ma w kontrolkach");
});

test("W31.3: Anuluj zamyka forme i przywraca historie (regresja W16)", async () => {
  storeMap.clear();
  const { root } = await fixture();
  $(root, ".add-btn").click();
  await tick();
  assert.ok($(root, ".hist .add-form"), "forma otwarta");
  const cancel = [...root.querySelectorAll(".hist .add-form button")]
    .find((b) => b.textContent === "Anuluj");
  cancel.click();
  await tick();
  assert.ok(!$(root, ".hist .add-form"), "forma zamknieta");
});
