// Fala W3 (2026-10-04): panel UI (arkszept_panel.js) — shadow DOM, jsdom.
// Zakres: lista kontaktow (sortowanie/aktywnosc/badge/podglad/szukajka),
// historia (bubbles + statusy + info), kompozer (Enter=wyślij, Shift+Enter
// = nowa linia, gate wysylki), strefa parowania (Sparuj/Akceptuj/Usuń/
// Napraw) jako kliki na PRAWDZIWEJ logice (dwie instancje, dowod druciany
// jak w logic.test.mjs), zdarzenia deps.onEvent -> handleEvent.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { createArkszeptPanel } from "../src/arkadia_arkszept/arkszept_panel.js";

const tick = () => new Promise((r) => setTimeout(r, 20));

async function waitFor(predicate, message) {
  for (let i = 0; i < 100; i++) {
    if (predicate()) return;
    await tick();
  }
  assert.ok(predicate(), message);
}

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
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://arkadia.local/" });
  return dom;
}

const $ = (root, sel) => root.querySelector(sel);
const $$ = (root, sel) => [...root.querySelectorAll(sel)];

function pressEnter(textarea, shiftKey) {
  const win = textarea.ownerDocument.defaultView;
  textarea.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Enter", shiftKey: !!shiftKey, bubbles: true }));
}

test("panel: mount w body, shadow DOM, open/close/toggle", () => {
  const dom = makeDom();
  const { logic } = makeLogic("adal");
  const panel = createArkszeptPanel({ logic, doc: dom.window.document });
  const host = dom.window.document.getElementById("arkadia-arkszept-panel");
  assert.ok(host, "host w body");
  assert.ok(host.shadowRoot, "shadow root");
  assert.equal(panel.isOpen(), false);
  assert.equal(host.style.display, "none");
  panel.open();
  assert.equal(panel.isOpen(), true);
  assert.equal(host.style.display, "");
  panel.toggle();
  assert.equal(panel.isOpen(), false);
});

test("panel: lista kontaktow — sortowanie po aktywnosci, badge, podglad, szukajka", async () => {
  const dom = makeDom();
  const { logic } = makeLogic("adal");
  await logic.addContact("Boria", "borii", "borii");
  await logic.addContact("Celia", "celii", "celii");
  logic.setEncryptOut("Boria", false);
  await logic.sendText("Boria", "starsza wiadomosc");
  await tick();
  logic.setEncryptOut("Celia", false);
  await logic.sendText("Celia", "swiezsza wiadomosc");
  await tick();
  const panel = createArkszeptPanel({ logic, doc: dom.window.document });
  panel.open();
  panel.selectContact("Celia");
  const root = panel._root;
  const names = $$($ (root, ".clist"), ".cname").map((e) => e.textContent);
  assert.deepEqual(names, ["Celia", "Boria"], "ostatnia aktywnosc na gorze");
  const prev = $$(root, ".cprev").map((e) => e.textContent);
  assert.deepEqual(prev, ["swiezsza wiadomosc", "starsza wiadomosc"]);
  // badge: dorzuc wiadomosc do Boria przez zdarzenie logiki (symulacja)
  const boria = logic.getContact("Boria");
  boria.unseenCount = 3;
  panel.handleEvent("history", { name: "Boria" });
  const badge = $$($ (root, ".clist"), ".badge").pop();
  assert.equal(badge && badge.textContent, "3");
  // szukajka filtruje
  const search = $(root, ".search");
  search.value = "cel";
  search.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  assert.deepEqual($$($ (root, ".clist"), ".cname").map((e) => e.textContent), ["Celia"]);
});

test("panel: historia — bubbles, statusy wysylki, linie info", async () => {
  const dom = makeDom();
  const { logic } = makeLogic("adal");
  await logic.addContact("Boria", "borii", "borii");
  logic.setEncryptOut("Boria", false);
  await logic.sendText("Boria", "czesc borio");
  await tick();
  const panel = createArkszeptPanel({ logic, doc: dom.window.document });
  panel.open();
  panel.selectContact("Boria");
  const root = panel._root;
  const bub = $(root, ".bubble");
  assert.ok(bub.textContent.includes("czesc borio"), "tresc wiadomosci");
  assert.ok(bub.textContent.includes("✗") === false, "jawny szept bez statusu failed");
  // brak wybranego kontaktu -> pusty obszar historii (W22 1:1 dg:
  // dg renderHistory nie ma gałęzi !c; wynalazek hintu wyparty)
  const p2 = createArkszeptPanel({ logic: makeLogic("x").logic, doc: makeDom().window.document });
  p2.open();
  assert.equal($(p2._root, ".hist").textContent.trim(), "");
});

test("panel: kompozer — Enter wysyla (encryptOut OFF = jawny szept), Shift+Enter nie wysyla", async () => {
  const dom = makeDom();
  const { logic, sent } = makeLogic("adal");
  await logic.addContact("Boria", "borii", "borii");
  logic.setEncryptOut("Boria", false);
  const panel = createArkszeptPanel({ logic, doc: dom.window.document });
  panel.open();
  panel.selectContact("Boria");
  const root = panel._root;
  const ta = $(root, ".composer textarea");
  const before = sent.length;
  ta.value = "jawny test";
  pressEnter(ta, false);
  await tick();
  assert.equal(sent.length, before + 1, "Enter wyslal");
  assert.ok(sent[sent.length - 1].startsWith("szepnij borii jawny test"), "komenda szeptu: " + sent[sent.length - 1]);
  assert.equal(ta.value, "", "kompozer wyczyszczony");
  ta.value = "nowa linia";
  pressEnter(ta, true);
  await tick();
  assert.equal(sent.length, before + 1, "Shift+Enter = nowa linia, zero wysylki");
});

test("panel: kompozer zablokowany bez parowania przy wlaczonym szyfrowaniu", async () => {
  const dom = makeDom();
  const { logic } = makeLogic("adal");
  await logic.addContact("Boria", "borii", "borii");
  const panel = createArkszeptPanel({ logic, doc: dom.window.document });
  panel.open();
  panel.selectContact("Boria");
  const root = panel._root;
  assert.equal($(root, ".composer button").disabled, true, "wyslij disabled");
  assert.equal($(root, ".composer textarea").disabled, true, "textarea disabled");
});

test("panel: Sparuj — klik = logic.pair, strefa pokazuje oczekiwanie", async () => {
  const dom = makeDom();
  const { logic } = makeLogic("adal");
  await logic.addContact("Boria", "borii", "borii");
  await tick(); // spare keypair
  const panel = createArkszeptPanel({ logic, doc: dom.window.document });
  panel.open();
  panel.selectContact("Boria");
  const root = panel._root;
  const pairBtn = $$($ (root, ".pairzone"), ".pbtn").find((b) => b.textContent === "Sparuj");
  assert.ok(pairBtn, "przycisk Sparuj widoczny");
  pairBtn.click();
  await waitFor(() => logic.getContact("Boria").machine.state === "oczekuje" &&
    $(root, ".pairzone").textContent.includes("Wysłana oferta parowania oczekuje"),
    "oferta wyslana i strefa odswiezona");
  assert.equal(logic.getContact("Boria").machine.state, "oczekuje", "oferta wyslana");
  assert.match($ (root, ".pairzone").textContent,
    /Wysłana oferta parowania oczekuje na decyzję rozmówcy/);
  assert.ok($$(root, ".pairzone .pbtn").some((b) => b.textContent === "Anuluj ofertę"),
    "swiadome anulowanie jedynej oferty jest dostepne");
  assert.equal($$(root, ".pairzone .pbtn").filter((b) => b.textContent === "Sparuj").length, 0,
    "przycisk kolejnej oferty zniknal");
});

test("panel: Akceptuj po ofercie z drutu, potem Usuń parowanie", async () => {
  const A = makeLogic("adal");
  const B = makeLogic("boria");
  await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  await B.logic.addContact("Adal", "adala", "adali");
  const r = await A.logic.pair("Boria");
  assert.equal(r.ok, true);
  const offer = A.sent[A.sent.length - 1].split(" ").pop();
  B.logic.onLine("Adal szepcze do ciebie: " + offer);
  await tick();

  const dom = makeDom();
  const panel = createArkszeptPanel({ logic: B.logic, doc: dom.window.document });
  panel.open();
  panel.selectContact("Adal");
  const root = panel._root;
  const accBtn = $$($ (root, ".pairzone"), ".pbtn").find((b) => b.textContent === "Akceptuj");
  assert.ok(accBtn, "Akceptuj widoczne po ofercie");
  accBtn.click();
  await waitFor(() => B.logic.getContact("Adal").machine.state === "sparowany", "sparowane po kliku");
  assert.equal(B.logic.getContact("Adal").machine.state, "sparowany", "sparowane po kliku");
  // W26-5 H: stan "sparowany" = tarcza (dg renderShield L3831), nie tekst
  // w strefie — dodatkowy przycisk sas-toggle wyparty 1:1 z dg
  assert.ok($ (root, ".shield-btn").getAttribute("aria-label").includes("Sparowano"),
    "tarcza pokazuje stan sparowany 1:1 dg");

  // W32: pairzone NIE ma juz "Usuń parowanie" (dg F3d) — jedyna droga =
  // menu ⋮ z potwierdzeniem "Na pewno? [Tak][Nie]" (1.5.3, dg L4278-4284)
  assert.ok(!$$($ (root, ".pairzone"), ".pbtn").some((b) => b.textContent === "Usuń parowanie"),
    "brak przycisku w pairzone");
  $(root, ".menu-btn").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  const unItem = $$(root, ".menu-list [data-action]").find((b) => b.getAttribute("data-action") === "unpair");
  assert.ok(unItem, "Usuń parowanie w menu ⋮");
  unItem.click();
  await tick();
  const yes = $(root, '.menu-list [data-action="unpair-yes"]');
  assert.ok(yes, "potwierdzenie Tak");
  yes.click();
  await waitFor(() => B.logic.getContact("Adal").machine.state === "niesparowany", "rozlaczone");
  assert.equal(B.logic.getContact("Adal").machine.state, "niesparowany", "rozlaczone");
});

test("panel: zdarzenie history przerysowuje aktywna rozmowe i liste", async () => {
  const dom = makeDom();
  const { logic } = makeLogic("adal");
  await logic.addContact("Boria", "borii", "borii");
  logic.setEncryptOut("Boria", false);
  const panel = createArkszeptPanel({ logic, doc: dom.window.document });
  panel.open();
  panel.selectContact("Boria");
  const root = panel._root;
  await logic.sendText("Boria", "pierwsza");
  await tick();
  panel.handleEvent("history", { name: "Boria" });
  const bubbles = $$(root, ".bubble").map((b) => b.textContent);
  assert.ok(bubbles.some((t) => t.includes("pierwsza")), "wiadomosc po evencie");
  assert.ok(bubbles.every((t) => !t.includes("druga-nie-ma")), "sanity");
  // status eventu
  panel.handleEvent("status", { text: "cos sie stalo", kind: "info" });
  assert.equal($(root, ".status").textContent, "cos sie stalo");
});

test("panel: zdarzenie pair odblokowuje composer aktywnego kontaktu", async () => {
  // W5-regresja (www): runBusy konczy sie renderAll zanim druga strona
  // zaakceptuje oferte, wiec ostatnie updateControls widzi stan niesparowany
  // i composer zostaje zablokowany mimo gotowej sesji; odswiezenie kontrolek
  // po zdarzeniu pair jest konieczne, bo zaden pozniejszy renderAll nie
  // nastapi bez dzialania uzytkownika.
  const A = makeLogic("adal");
  const B = makeLogic("boria");
  await tick(); // spare keypair z init
  await A.logic.addContact("Boria", "borii", "borii");
  await B.logic.addContact("Adal", "adala", "adali");

  const dom = makeDom();
  const panel = createArkszeptPanel({ logic: A.logic, doc: dom.window.document });
  panel.open();
  panel.selectContact("Boria");
  const root = panel._root;

  const pairBtn = $$(root, ".pairzone .pbtn").find((b) => b.textContent === "Sparuj");
  assert.ok(pairBtn, "przycisk Sparuj widoczny");
  pairBtn.click(); // runBusy: koncowy renderAll widzi stan PRZED akceptacja
  await tick();
  assert.equal(A.logic.getContact("Boria").machine.state, "oczekuje");

  const offerCmd = A.sent[A.sent.length - 1];
  const offerPayload = offerCmd.slice(offerCmd.lastIndexOf(" ") + 1);
  await B.logic.onLine("Adal szepcze do ciebie: " + offerPayload);
  await tick();
  const r2 = await B.logic.accept("Adal");
  assert.equal(r2.ok, true);
  const acceptCmd = B.sent[B.sent.length - 1];
  const acceptPayload = acceptCmd.slice(acceptCmd.lastIndexOf(" ") + 1);
  B.logic.onLine("Szepczesz do " + B.logic.getContact("Adal").dative + ": " + acceptPayload);
  await A.logic.onLine("Boria szepcze do ciebie: " + acceptPayload);
  await waitFor(() => A.logic.getContact("Boria").machine.state === "sparowany", "sesja gotowa");
  assert.equal(A.logic.getContact("Boria").machine.state, "sparowany", "sesja gotowa");

  // main.js: deps.onEvent -> panelRef.handleEvent — symulujemy to samo
  panel.handleEvent("pair", { name: "Boria" });
  assert.equal($(root, ".composer textarea").disabled, false, "textarea odblokowana po pair");
  assert.equal($(root, ".composer button").disabled, false, "wyslij odblokowane po pair");
});
