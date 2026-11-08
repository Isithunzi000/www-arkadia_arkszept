// Fala W4-krok 3: kontrolki per-contact 1:1 z rp 4.0.2 (index.ts):
// - pasek nad kompozytorem: checkbox "Szyfruj szepty" (encryptOut),
//   chip TTL z presetami TTL_PRESETS/TTL_LABELS ([0,30,120,600,3600]),
//   menu ⋮: "Wyczyść u obu stron" (WIPE, disabled gdy !encryptOut),
//   "Edytuj kontakt" (genitive/dative/nośnik), "Usuń kontakt",
//   "Usuń parowanie" (gdy sparowane/desync).
// - logika: wipe() wysyła zbrojoną ramkę WIPE (buildWipeHistoryInner),
//   rejestruje echo kontrolne kind "wipe", lastSentRef.ctrl = "wipe";
//   ttlSec() getter per kontakt; TTL_LABELS.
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

// parowanie A<->B po drucie (dowod jak w logic.test.mjs)
async function pairAB() {
  const A = makeLogic("adal");
  const B = makeLogic("boria");
  await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  await B.logic.addContact("Adal", "adala", "adalowi");
  await A.logic.pair("Boria");
  const offer = A.sent[A.sent.length - 1].slice(A.sent[A.sent.length - 1].lastIndexOf(" ") + 1);
  B.logic.onLine("Adal szepcze do ciebie: <P>".replace("<P>", offer));
  await tick();
  await B.logic.accept("Adal");
  const acc = B.sent[B.sent.length - 1].slice(B.sent[B.sent.length - 1].lastIndexOf(" ") + 1);
  A.logic.onLine("Boria szepcze do ciebie: <P>".replace("<P>", acc));
  await tick();
  return { A, B };
}

test("logika: wipe() wysyła ramkę WIPE; rozmówca czyści historię", async () => {
  const { A, B } = await pairAB();
  await A.logic.sendText("Boria", "wiadomosc do wyczyszczenia");
  await tick();
  assert.ok(B.logic.getContact("Adal").history.length > 0, "historia u B przed WIPE");
  const r = await A.logic.wipe("Boria");
  assert.equal(r.ok, true, "wipe ok: " + (r.reason || ""));
  const frame = A.sent[A.sent.length - 1];
  const payload = frame.slice(frame.lastIndexOf(" ") + 1);
  const v = B.logic.onLine("Adal szepcze do ciebie: " + payload);
  await tick();
  assert.equal(v.action, "mask", "ramka WIPE zjedzona");
  const hist = B.logic.getContact("Adal").history;
  const wipeInfo = hist.find((e) => e.kind === "info" && /wyczyszczona/i.test(e.text || ""));
  assert.ok(wipeInfo, "u B wpis info o wyczyszczeniu");
});

test("logika: ttlSec() getter + presety; odrzucenie wartości spoza presetów", async () => {
  const { A } = await pairAB();
  assert.equal(typeof A.logic.ttlSec, "function", "brak ttlSec()");
  assert.equal(A.logic.ttlSec("Boria"), null, "domyślnie wyłączone");
  await A.logic.setDisappearing("Boria", 30);
  assert.equal(A.logic.ttlSec("Boria"), 30);
  await A.logic.setDisappearing("Boria", 45); // poza TTL_PRESETS
  assert.equal(A.logic.ttlSec("Boria"), null, "45 s odrzucone (niepreset)");
  await A.logic.setDisappearing("Boria", 0); // 0 = wyłączenie
  assert.equal(A.logic.ttlSec("Boria"), null);
});

test("logika: TTL_LABELS pokrywa wszystkie presety", async () => {
  const { A } = await pairAB();
  const logicAny = A.logic;
  const presets = [0, 30, 120, 600, 3600];
  assert.equal(typeof logicAny.TTL_LABELS, "object", "brak TTL_LABELS");
  for (const p of presets) {
    assert.equal(typeof logicAny.TTL_LABELS[p], "string", `brak etykiety dla ${p}`);
  }
});

test("panel: pasek kontrolek — szyfruj / TTL / menu ⋮", async () => {
  const dom = makeDom();
  // W26-5 G 1:1 dg renderMenu L4190-4240: sekcja wipe żyje w stanie
  // sparowanym — fixture musi być sparowany (wcześniej test pinał
  // odchylenie www: wipe widoczne też niesparowanemu)
  const { A } = await pairAB();
  const { logic } = A;
  const panel = createArkszeptPanel({ logic, doc: dom.window.document });
  panel.open();
  panel.selectContact("Boria");
  const root = panel._root;

  // checkbox szyfrowania: domyślnie zaznaczony, odznaczenie = plain
  const enc = $(root, ".enc-check");
  assert.ok(enc, "checkbox szyfrowania");
  assert.equal(enc.checked, true, "domyślnie szyfrowanie włączone");
  enc.checked = false;
  enc.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  await tick();
  assert.equal(logic.getContact("Boria").encryptOut, false, "encryptOut=false po odznaczeniu");
  enc.checked = true;
  enc.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  await tick();
  assert.equal(logic.getContact("Boria").encryptOut, true);

  // W17 1:1 z dargoth: ⏱ otwiera widok presetów w strefie historii;
  // wybór 30 s ustawia i pokazuje chip w nagłówku
  const ttlBtn = $(root, ".ttl-btn");
  assert.ok(ttlBtn, "przycisk TTL");
  ttlBtn.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  const view = $(root, ".ttl-view");
  assert.ok(view, "widok TTL otwarty");
  const items = $$(root, ".ttl-view .ttl-item");
  assert.equal(items.length, 5, "5 presetów TTL");
  const it30 = items.find((e) => e.getAttribute("data-ttl") === "30");
  assert.ok(it30, "preset 30 s obecny");
  it30.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  assert.equal(logic.ttlSec("Boria"), 30, "TTL 30 s zapisany");
  const chip = $(root, ".ttl-chip");
  assert.equal(chip.style.display, "", "chip TTL widoczny w nagłówku");
  assert.equal(chip.textContent, "⏱ 30 sekund", "chip pokazuje etykietę 1:1 z dg");

  // menu ⋮: WIPE disabled gdy szyfrowanie wyłączone (sparowane — dg L4203-4207)
  const menuBtn = $(root, ".menu-btn");
  assert.ok(menuBtn, "przycisk menu ⋮");
  const enc2 = $(root, ".enc-check");
  enc2.checked = false;
  enc2.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  await tick();
  menuBtn.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  const wipeItem = $$$(root, "[data-action]", "wipe");
  assert.ok(wipeItem, "pozycja WIPE w menu");
  assert.equal(wipeItem.disabled, true, "WIPE zablokowane bez szyfrowania");
  enc2.checked = true;
  enc2.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  await tick();
  menuBtn.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  assert.equal($$$(root, "[data-action]", "wipe").disabled, false, "WIPE odblokowane z szyfrowaniem");

  // W16 1:1 z dargoth: Edytuj kontakt — forma ma tytuł i dwa pola
  // (dopełniacz/celownik); nośnik NIE jest w formie (osobna kontrolka
  // w pasku, dg W4/W17), zapis idzie przez editContact (nie addContact).
  const editItem = $$$$(root);
  editItem.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  assert.equal(
    $(root, ".edit-form .edit-title").textContent,
    "Edycja: Boria (imię bez zmian)",
    "tytuł formy edycji 1:1 z dg buildEditInline",
  );
  const g = $(root, ".edit-form .edit-field");
  const d = $(root, ".edit-form .edit-field:nth-of-type(2)");
  assert.ok(g && d, "formularz edycji: dwa pola form");
  assert.equal(g.placeholder, "Dopełniacz (kogo? czego?)");
  assert.equal(d.placeholder, "Celownik (komu? czemu?)");
  assert.equal($(root, ".edit-form select"), null, "brak selectu nośnika w formie (W16)");
  g.value = "boris";
  d.value = "borisowi";
  $(root, ".edit-form .edit-save").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  const c = logic.getContact("Boria");
  assert.equal(c.genitive, "boris");
  assert.equal(c.dative, "borisowi");
  // nośnik nadal konfigurowalny — przez logikę (kontrolka w pasku = W17)
  logic.setBearer("Boria", "telepatia");
  assert.equal(logic.getContact("Boria").bearer, "telepatia");
});

// pomocnicze: pierwszy [data-action] o danej wartości
function $$$(root, sel, action) {
  return [...root.querySelectorAll(sel)].find((e) => e.getAttribute("data-action") === action) || null;
}
// pozycja "Edytuj kontakt" (kolejność w menu rp: WIPE, Edytuj kontakt, Usuń kontakt…)
function $$$$(root) {
  return [...root.querySelectorAll("[data-action]")].find((e) => e.getAttribute("data-action") === "edit") || null;
}
