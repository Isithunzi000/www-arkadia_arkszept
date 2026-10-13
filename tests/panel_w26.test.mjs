// Fala W26 (2026-10-13): domkniecie portu www do 100% 1:1 z dg rp 4.0.9
// (repo/testy/engines/arkadia-dargoth-arkszept/index.ts = prawda).
// Zakres fali: znaczniki kierunku w meta wpisu (dg renderHistory L3383-3400),
// warstwa unseen jak w dg (triggery scroll/active zamiast slepej inkrementacji
// w logice), trwalosc snapshotu maszyny po reloadzie, determinizm IoS,
// audyt sciezka-po-sciezce. Kazda zmiana red→green, lokalnie.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { createArkszeptPanel } from "../src/arkadia_arkszept/arkszept_panel.js";

const tick = () => new Promise((r) => setTimeout(r, 20));

function makeLogic(charName, sharedStorage, onEvent) {
  const storage = sharedStorage || new Map();
  const sent = [];
  const logic = createArkszeptLogic({
    sendCommand: async (cmd) => { sent.push(cmd); },
    printLine: () => {},
    storageGet: (k) => (storage.has(k) ? storage.get(k) : null),
    storageSet: (k, v) => { storage.set(k, String(v)); return true; },
    storageRemove: (k) => { storage.delete(k); },
    currentChar: () => charName,
    setTimeoutFn: () => ({}),
    clearTimeoutFn: () => {},
    randomBytes: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
    cryptoSubtle: globalThis.crypto.subtle,
    onEvent: onEvent || (() => {}),
  });
  logic.init();
  return { logic, storage, sent };
}

function makeDom() {
  return new JSDOM("<!doctype html><html><body></body></html>", { url: "https://arkadia.local/" });
}

const $ = (root, sel) => root.querySelector(sel);

// panel z kontaktem Boria i wpisem historii podanym przez caller
function panelWithHistory(entry) {
  const dom = makeDom();
  const { logic } = makeLogic("adal");
  logic.addContact("Boria", "borii", "borii");
  const panel = createArkszeptPanel({ logic, doc: dom.window.document });
  panel.open();
  logic.getContact("Boria").history.push(entry);
  panel.selectContact("Boria");
  return { dom, logic, panel, meta: $(panel._root, ".hist .row .meta") };
}

// --- znaczniki kierunku w meta (dg renderHistory L3383-3400) --------------
test("W26: multicast-out = znacznik 'Ty' w meta po ikonach kanalu 1:1 dg L3383-3390", async () => {
  const { meta } = panelWithHistory({
    dir: "out", text: "mc-w26", ts: Date.now(), status: "delivered", counter: 7,
    recipients: [{ name: "Boria", status: "delivered", counter: 7 }],
  });
  assert.ok(meta, "meta istnieje");
  assert.match(meta.textContent, /^\d{2}:\d{2}🔒Ty$/, "czas+klodka+Ty, brak spacji (dg: kanal, potem kierunek)");
  const dir = meta.querySelector(".dir-out");
  assert.ok(dir, "span .dir-out jak dg arkszept-dir-out");
  assert.equal(dir.textContent, "Ty");
});

test("W26: wpis przychodzacy = imie nadawcy w meta 1:1 dg L3394-3399", async () => {
  const { meta } = panelWithHistory({
    dir: "in", text: "hej", ts: Date.now(), counter: 3,
  });
  assert.match(meta.textContent, /^\d{2}:\d{2}🔒Boria$/, "czas+klodka+imie (kolejnosc dg: kanal, potem kierunek)");
  const dir = meta.querySelector(".dir-in");
  assert.ok(dir, "span .dir-in jak dg arkszept-dir-in");
  assert.equal(dir.textContent, "Boria", "imie nadawcy 1:1 dg (c.name)");
});

test("W26: '(niedostarczono)' = osobny span BEZ spacji 1:1 dg L3391-3394", async () => {
  const { meta } = panelWithHistory({
    dir: "out", text: "fail-w26", ts: Date.now(), status: "failed", counter: 5,
  });
  assert.match(meta.textContent, /^\d{2}:\d{2}🔒\(niedostarczono\)$/,
    "brak spacji przed markiem (stary www: 'czas (niedostarczono)' z spacja)");
});

test("W26: multicast-out failed = Ty przed markiem, kolejnosc 1:1 dg", async () => {
  const { meta } = panelWithHistory({
    dir: "out", text: "mc-fail", ts: Date.now(), status: "failed", counter: 9,
    recipients: [{ name: "Boria", status: "failed", reason: "offline" }],
  });
  assert.match(meta.textContent, /^\d{2}:\d{2}🔒Ty\(niedostarczono\)$/,
    "dg: kanal -> Ty -> (niedostarczono)");
});
