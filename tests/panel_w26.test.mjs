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

async function waitFor(predicate, message) {
  for (let i = 0; i < 100; i++) {
    if (predicate()) return;
    await tick();
  }
  assert.ok(predicate(), message);
}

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
async function panelWithHistory(entry) {
  const dom = makeDom();
  const { logic } = makeLogic("adal");
  await logic.addContact("Boria", "borii", "borii");
  const panel = createArkszeptPanel({ logic, doc: dom.window.document });
  panel.open();
  logic.getContact("Boria").history.push(entry);
  panel.selectContact("Boria");
  return { dom, logic, panel, meta: $(panel._root, ".hist .row .meta") };
}

// --- znaczniki kierunku w meta (dg renderHistory L3383-3400) --------------
test("W26: multicast-out = znacznik 'Ty' w meta po ikonach kanalu 1:1 dg L3383-3390", async () => {
  const { meta } = await panelWithHistory({
    dir: "out", text: "mc-w26", ts: Date.now(), status: "wyslano", counter: 7,
    recipients: [{ name: "Boria", status: "wyslano", counter: 7 }],
  });
  assert.ok(meta, "meta istnieje");
  // W28: glif kanału = SVG (brak tekstu) — textContent to czas+Ty
  // W31 (D5-B): del × zyje w meta (dg L3440) — textContent konczy sie na ×
  assert.match(meta.textContent, /^\d{2}:\d{2}Ty×$/, "czas+Ty+del, brak spacji (dg: kanal, kierunek, del w meta)");
  assert.ok(meta.querySelector(".msg-chan svg.arkszept-ic"), "klodka = SVG przed kierunkiem (W28)");
  assert.ok(meta.querySelector(".msg-del"), "del × w meta 1:1 dg L3440 (W31 D5-B)");
  const dir = meta.querySelector(".dir-out");
  assert.ok(dir, "span .dir-out jak dg arkszept-dir-out");
  assert.equal(dir.textContent, "Ty");
});

test("W26: wpis przychodzacy = imie nadawcy w meta 1:1 dg L3394-3399", async () => {
  const { meta } = await panelWithHistory({
    dir: "in", text: "hej", ts: Date.now(), counter: 3,
  });
  assert.match(meta.textContent, /^\d{2}:\d{2}Boria$/, "czas+imie (kolejnosc dg: kanal, potem kierunek)");
  assert.ok(meta.querySelector(".msg-chan svg.arkszept-ic"), "klodka = SVG przed imieniem (W28)");
  const dir = meta.querySelector(".dir-in");
  assert.ok(dir, "span .dir-in jak dg arkszept-dir-in");
  assert.equal(dir.textContent, "Boria", "imie nadawcy 1:1 dg (c.name)");
});

test("W26: '(nie wysłano)' = osobny span BEZ spacji 1:1 dg 4.1.1", async () => {
  const { meta } = await panelWithHistory({
    dir: "out", text: "fail-w26", ts: Date.now(), status: "nie-wyslano", counter: 5,
  });
  // W31 (D5-B): del × zyje w meta (dg L3440) — wpis z counterem ma × na koncu
  assert.match(meta.textContent, /^\d{2}:\d{2}\(nie wysłano\)×$/,
    "brak spacji przed markiem + del w meta; brak twierdzenia o dostarczeniu");
  assert.ok(meta.querySelector(".msg-chan svg.arkszept-ic"), "klodka = SVG przed markiem (W28)");
});

test("W26: multicast-out failed = Ty przed markiem, kolejnosc 1:1 dg", async () => {
  const { meta } = await panelWithHistory({
    dir: "out", text: "mc-fail", ts: Date.now(), status: "nie-wyslano", counter: 9,
    recipients: [{ name: "Boria", status: "nie-wyslano", reason: "offline" }],
  });
  // W31 (D5-B): del × zyje w meta (dg L3440) — kolejnosc konczy ×
  assert.match(meta.textContent, /^\d{2}:\d{2}Ty\(nie wysłano\)×$/,
    "dg: kanal -> Ty -> (nie wysłano) -> del");
  assert.ok(meta.querySelector(".msg-chan svg.arkszept-ic"), "klodka = SVG przed Ty (W28)");
});

// --- warstwa unseen (dg appendHistory L3705-3727) -------------------------
// dg liczy unseen++ WYŁĄCZNIE gdy: okno ZAMKNIĘTE albo kontakt NIEAKTYWNY
// albo (aktywny i NIE na dole). Stare www inkrementowało przy KAŻDEJ
// dostawie w logice — bramkę (setUnseenGate) rejestruje panel ze stanem UI.

// pelny handshake + panel strony A z eventami kierowanymi do panelu
async function makePanelPair() {
  const dom = makeDom();
  let panel = null;
  const A = makeLogic("adal", null, (name, payload) => {
    if (panel) panel.handleEvent(name, payload);
  });
  const B = makeLogic("boria");
  await tick(); // entropy pool
  await A.logic.addContact("Boria", "borii", "borii");
  await B.logic.addContact("Adal", "adala", "adali");
  const r = await A.logic.pair("Boria");
  assert.equal(r.ok, true);
  B.logic.onLine("Adal szepcze do ciebie: " + A.sent[A.sent.length - 1].split(" ").pop());
  await waitFor(() => B.logic.getContact("Adal").machine.incoming !== null,
    "oferta parowania przetworzona");
  const acc = await B.logic.accept("Adal");
  assert.equal(acc.ok, true);
  A.logic.onLine("Boria szepcze do ciebie: " + B.sent[B.sent.length - 1].split(" ").pop());
  await waitFor(() => A.logic.getContact("Boria").machine.state === "sparowany" &&
    B.logic.getContact("Adal").machine.state === "sparowany",
  "obie strony maja gotowa sesje");
  panel = createArkszeptPanel({ logic: A.logic, doc: dom.window.document });
  return { A, B, panel, root: panel._root };
}

// B wysyla tekst do A jako linie gry (ramka szyfrowana)
async function deliverText(B, A, text) {
  await B.logic.sendText("Adal", text);
  const cmd = B.sent[B.sent.length - 1];
  const payload = cmd.slice(cmd.lastIndexOf(" ") + 1);
  A.logic.onLine("Boria szepcze do ciebie: " + payload);
  await waitFor(() => A.logic.getContact("Boria").history.some((entry) => entry.text === text),
    "wiadomosc zostala dostarczona do historii");
}

test("W26: aktywna rozmowa przy dole — ZERO inkrementacji unseen 1:1 dg L3711-3716", async () => {
  const { A, B, panel, root } = await makePanelPair();
  panel.open();
  panel.selectContact("Boria");
  A.logic.getContact("Boria").unseenCount = 0;
  await deliverText(B, A, "wiadomosc przy dole");
  assert.equal(A.logic.getContact("Boria").unseenCount, 0,
    "RED na starym kodzie: blind increment dawal 1; dg: open+active+at-bottom = bez zmian");
  const pill = $(root, ".newbelow");
  assert.ok(pill, "pill istnieje");
  assert.equal(pill.style.display, "none", "brak licznika = brak pill'a (1:1 dg renderNewBelow)");
});

test("W26: kontakt nieaktywny — unseen++ 1:1 dg L3725-3726", async () => {
  const { A, B, panel } = await makePanelPair();
  await A.logic.addContact("Caria", "carii", "carii");
  panel.open();
  panel.selectContact("Caria"); // Boria zostaje nieaktywna takze przy fallbacku otwarcia
  await deliverText(B, A, "wiadomosc do nieaktywnego");
  assert.equal(A.logic.getContact("Boria").unseenCount, 1,
    "dg: !isActive -> unseen++ (nieaktywny = nie widzi historii)");
});

test("W26: panel zamkniety — unseen++ 1:1 dg L3725-3726", async () => {
  const { A, B, panel } = await makePanelPair();
  // panel nieotwarty: host.style.display === "none" -> okno zamkniete
  assert.equal(panel ? "created" : "missing", "created");
  await deliverText(B, A, "wiadomosc przy zamknietym oknie");
  assert.equal(A.logic.getContact("Boria").unseenCount, 1,
    "dg: !open -> unseen++ (uzytkownik nie widzi historii)");
});
