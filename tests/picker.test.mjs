// Fala W4-krok 5: picker odbiorców (UI-v3 pkt 7.2) 1:1 z rp 4.0.2:
// - przycisk Do: z etykietą mcLabel() — bieżący kontakt albo Wybrani
//   (pierwsze dwa alfabetycznie + "+K"); telepatia zawsze bieżący (1:1).
// - radio "Bieżący kontakt" / "Wybrani:" + checklista kontaktów
//   alfabetycznie (stabilna), niesparowane disabled z tytułem
//   "Sparuj najpierw"; ręczna zmiana kasuje notkę auto-zaznaczenia (1d).
// - auto-select "Cała drużyna" / "Wszyscy na lokacji": NIGDY nie wysyła
//   (UI-v3 pkt 7.2) — tylko ustawia zaznaczenie; 0 trafień = trwała
//   notka + powrót na Bieżący; dopasowanie słowo-po-słowie po
//   normalizacji diakrytyków (GMCP desc to pełny opis, nie czyste imię).
// - wysyłka przy mcMode=picked i nośniku szept = logic.sendMulticast;
//   telepatia zawsze 1:1 (sendText).
// - przełączenie rozmowy resetuje picker (zaznaczenie zawsze do zestawu
//   widocznego na etykiecie Do:).
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { createArkszeptPanel } from "../src/arkadia_arkszept/arkszept_panel.js";

const tick = () => new Promise((r) => setTimeout(r, 20));

function makeLogic(charName, sharedStorage) {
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
    onEvent: () => {},
  });
  logic.init();
  return { logic, storage, sent };
}

function makeDom() {
  return new JSDOM("<!doctype html><html><body></body></html>", { url: "https://arkadia.local/" });
}

const $ = (root, sel) => root.querySelector(sel);
const $$ = (root, sel) => [...root.querySelectorAll(sel)];

async function pairOne(A, B, aName, bName, bGen, bDat) {
  await A.logic.addContact(bName, bGen, bDat);
  await B.logic.addContact(aName, "adala", "adalowi");
  await A.logic.pair(bName);
  const offer = A.sent[A.sent.length - 1].slice(A.sent[A.sent.length - 1].lastIndexOf(" ") + 1);
  B.logic.onLine(aName + " szepcze do ciebie: " + offer);
  await tick();
  await B.logic.accept(aName);
  const acc = B.sent[B.sent.length - 1].slice(B.sent[B.sent.length - 1].lastIndexOf(" ") + 1);
  A.logic.onLine(bName + " szepcze do ciebie: " + acc);
  await tick();
}

async function setupA() {
  const A = makeLogic("adal");
  const B = makeLogic("boria");
  const C = makeLogic("celia");
  await tick();
  await pairOne(A, B, "Adal", "Boria", "borii", "borii");
  await pairOne(A, C, "Adal", "Celia", "celii", "celii");
  return { A, B, C };
}

function openPanelWith(dom, logic, name) {
  const panel = createArkszeptPanel({ logic, doc: dom.window.document });
  panel.open();
  panel.selectContact(name);
  return panel;
}

test("panel: picker Do: — checklista alfabetyczna, niesparowane disabled", async () => {
  const { A } = await setupA();
  await A.logic.addContact("Dagmara", "dagmary", "dagmarze");
  const dom = makeDom();
  const panel = openPanelWith(dom, A.logic, "Boria");
  const root = panel._root;
  const doBtn = $(root, ".do-btn");
  assert.ok(doBtn, "przycisk Do:");
  assert.equal(doBtn.textContent, "Odbiorcy: Boria ▾", "etykieta = bieżący kontakt");
  doBtn.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  assert.ok($(root, ".picker"), "picker otwarty");
  assert.equal($(root, ".picker-head").textContent, "Odbiorcy");
  const radios = $$(root, ".picker-radio");
  assert.equal(radios.length, 2, "radio bieżący + wybrani");
  assert.equal(radios[0].textContent, "● Bieżący kontakt (Boria)");
  assert.equal(radios[0].getAttribute("aria-checked"), "true");
  assert.equal(radios[1].textContent, "○ Wybrani:");
  // checklista alfabetycznie: Boria (sp.), Celia (sp.), Dagmara (nie)
  const items = $$(root, ".pick-item");
  assert.deepEqual(items.map((i) => i.textContent.trim()), ["Boria", "Celia", "Dagmara"]);
  assert.equal(items[0].querySelector("input").disabled, false, "sparowana noga aktywna");
  assert.equal(items[2].querySelector("input").disabled, true, "niesparowana zablokowana");
  assert.equal(items[2].title, "Sparuj najpierw");
  const count = $(root, ".pick-count");
  assert.equal(count.textContent, "wybrano: 0 — sparowani");
});

test("panel: zaznaczenie Wybrani — etykieta Do: i wysyłka multicast szeptem", async () => {
  const { A } = await setupA();
  const dom = makeDom();
  const panel = openPanelWith(dom, A.logic, "Boria");
  const root = panel._root;
  const calls = [];
  const origMc = A.logic.sendMulticast;
  A.logic.sendMulticast = (...a) => { calls.push(a); return origMc.apply(A.logic, a); };
  $(root, ".do-btn").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  const items = $$(root, ".pick-item");
  for (const it of items) {
    const cb = it.querySelector("input");
    cb.checked = true;
    cb.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    await tick();
  }
  assert.equal($(root, ".do-btn").textContent, "Odbiorcy: Boria, Celia ▾", "etykieta po zaznaczeniu");
  const ta = $(root, ".composer textarea");
  ta.value = "hej multi";
  ta.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  await tick(); await tick();
  assert.equal(calls.length, 1, "sendMulticast wołane raz");
  assert.deepEqual(calls[0], ["Boria", "hej multi", ["Boria", "Celia"]],
    "sendMulticast(host, tekst, posortowani odbiorcy)");
});

test("panel: etykieta Do: z +K przy więcej niż dwóch wybranych", async () => {
  const { A } = await setupA();
  const D = makeLogic("dagmara");
  await tick();
  await pairOne(A, D, "Adal", "Dagmara", "dagmary", "dagmarze");
  const dom = makeDom();
  const panel = openPanelWith(dom, A.logic, "Boria");
  const root = panel._root;
  $(root, ".do-btn").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  for (const it of $$(root, ".pick-item")) {
    const cb = it.querySelector("input");
    cb.checked = true;
    cb.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    await tick();
  }
  assert.equal($(root, ".do-btn").textContent, "Odbiorcy: Boria, Celia +1 ▾");
});

test("panel: telepatia 1:1 — picker zablokowany, wysyłka nie-multicast", async () => {
  const { A } = await setupA();
  A.logic.getContact("Boria").bearer = "telepatia";
  const dom = makeDom();
  const panel = openPanelWith(dom, A.logic, "Boria");
  const root = panel._root;
  const mcCalls = [];
  const textCalls = [];
  const origMc = A.logic.sendMulticast;
  const origText = A.logic.sendText;
  A.logic.sendMulticast = (...a) => { mcCalls.push(a); return origMc.apply(A.logic, a); };
  A.logic.sendText = (...a) => { textCalls.push(a); return origText.apply(A.logic, a); };
  assert.equal($(root, ".do-btn").textContent, "Odbiorcy: Boria ▾", "telepatia = bieżący kontakt");
  $(root, ".do-btn").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  const radios = $$(root, ".picker-radio");
  assert.equal(radios.length, 1, "tylko radio bieżący na telepatii");
  assert.equal(radios[0].disabled, true, "radio zablokowane");
  assert.ok(!$(root, ".pick-list"), "brak checklisty na telepatii");
  const note = $(root, ".picker-note");
  assert.ok(note && note.textContent.includes("Telepatia jest 1:1"), "notka o zakazie multicastu");
  const ta = $(root, ".composer textarea");
  ta.value = "sekret";
  ta.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  await tick(); await tick();
  assert.equal(mcCalls.length, 0, "sendMulticast NIE wołane na telepatii");
  assert.equal(textCalls.length, 1, "sendText 1:1");
  assert.deepEqual(textCalls[0].slice(0, 2), ["Boria", "sekret"]);
});

test("panel: auto-select drużyna — NIGDY nie wysyła; 0 trafień = notka", async () => {
  const { A } = await setupA();
  const dom = makeDom();
  const panel = openPanelWith(dom, A.logic, "Boria");
  const root = panel._root;
  const mcCalls = [];
  const origMc = A.logic.sendMulticast;
  A.logic.sendMulticast = (...a) => { mcCalls.push(a); return origMc.apply(A.logic, a); };
  A.logic.teamMembers = () => ["celia"];
  $(root, ".do-btn").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  const sentBefore = A.sent.length;
  $(root, ".pick-team").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  assert.equal($(root, ".do-btn").textContent, "Odbiorcy: Celia ▾", "zaznaczona tylko Celia");
  assert.equal(mcCalls.length, 0, "auto-select nie wysyła");
  assert.equal(A.sent.length, sentBefore, "zero NOWYCH komend na drucie po auto-select");
  // 0 trafień: notka trwała + powrót na bieżący
  A.logic.teamMembers = () => ["nikt-znajomy"];
  $(root, ".pick-team").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  const note = $(root, ".picker-note");
  assert.ok(note, "notka po 0 trafień");
  assert.equal(note.textContent,
    "Drużyna: brak sparowanych kontaktów do zaznaczenia — wybrano: 0 (opisy z gry ≠ imiona kontaktów)");
  assert.equal($(root, ".do-btn").textContent, "Odbiorcy: Boria ▾", "powrót na bieżący przy 0");
  // ręczna zmiana kasuje notkę (1d)
  const cb = $(root, ".pick-item input:not(:disabled)");
  cb.checked = true;
  cb.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  await tick();
  assert.ok(!$(root, ".picker-note"), "notka skasowana ręczną zmianą");
});

test("panel: auto-select lokacja — filtr !== player (dg L5067), dopasowanie po słowie z diakrytykami", async () => {
  const { A } = await setupA();
  const D = makeLogic("daria");
  await pairOne(A, D, "Adal", "Daria", "darii", "darii");
  const dom = makeDom();
  const panel = openPanelWith(dom, A.logic, "Boria");
  const root = panel._root;
  // dg L5062-5067: "__category" === "player" to JA SAM (avatar) — jedyny
  // wykluczony; stojacy gracz po stronie www ma '' (mapper arkszept.js
  // nie zna rest-noncombat). Stara allowlist player/team brala siebie
  // i gubila stojacych graczy — blad portu 1:1, fala W13/B1.
  A.logic.locationPlayers = () => [
    { desc: "Ćelia stoi przy ognisku", __category: "" }, // stojacy gracz
    { desc: "boria śpi na ziemi", __category: "team" },
    { desc: "daria siedzi na pniu", __category: "player" }, // ja — wykluczona mimo dopasowania
    { desc: "jakiś npc", __category: "" }, // kandydat, ale brak zgodnosci imienia
  ];
  $(root, ".do-btn").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  $(root, ".pick-location").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  const checked = $$(root, ".pick-item input:checked").map((i) => i.parentElement.textContent.trim());
  assert.deepEqual(checked.sort(), ["Boria", "Celia"],
    "diakrytyki + slowo + filtr kategorii; Daria (player = ja sam) wykluczona");
});

test("panel: przełączenie rozmowy resetuje zaznaczenie pickera", async () => {
  const { A } = await setupA();
  const dom = makeDom();
  const panel = openPanelWith(dom, A.logic, "Boria");
  const root = panel._root;
  $(root, ".do-btn").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  const cb = $$(root, ".pick-item input")[1]; // Celia
  cb.checked = true;
  cb.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  await tick();
  assert.equal($(root, ".do-btn").textContent, "Odbiorcy: Celia ▾");
  panel.selectContact("Celia");
  await tick();
  assert.ok(!$(root, ".picker"), "picker zamknięty po przełączeniu");
  assert.equal($(root, ".do-btn").textContent, "Odbiorcy: Celia ▾", "etykieta = nowy bieżący");
  $(root, ".do-btn").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  assert.equal($$(root, ".pick-item input:checked").length, 0, "zaznaczenie wyczyszczone");
  assert.equal($(root, ".picker-radio").getAttribute("aria-checked"), "true", "radio bieżący");
});
