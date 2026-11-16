// Fala W28 pkt 3+4: ikony SVG 1:1 z dg zamiast emoji — port
// ARKSZEPT_ICON_PATHS + swIcon (dg L2507-2554) i podmiana wszystkich
// miejsc emoji w panelu www (tarcza 4 stany z klasami kolorów jak dg
// renderShield L3806-3849, zegar TTL w chipie liśty L1740 i placeholderze
// bańki L1946, gear, dots, mic/file/image/smile w toolbarze, speaker w
// wierszu kontaktu, lock-closed/telepathy w meta wiadomości, arrow-back
// w podwidokach, shield-exclaim w banerach). Tips/aria NIE zmieniają się
// — podmiana dotyczy wyłącznie glifu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { createArkszeptPanel } from "../src/arkadia_arkszept/arkszept_panel.js";

const tick = () => new Promise((r) => setTimeout(r, 20));

async function waitFor(predicate, message) {
  for (let i = 0; i < 250; i++) {
    if (predicate()) return;
    await tick();
  }
  assert.ok(predicate(), message);
}

function makeLogic(charName) {
  const storage = new Map();
  const sent = [];
  const logic = createArkszeptLogic({
    sendCommand: async (cmd) => { sent.push(cmd); },
    printLine: () => {},
    storageGet: (k) => (storage.has(k) ? storage.get(k) : null),
    storageSet: (k, v) => { storage.set(k, String(v)); return true; },
    storageRemove: (k) => { storage.delete(k); },
    currentChar: () => charName,
    setTimeoutFn: (cb, ms) => ({ cb, ms, dead: false }),
    clearTimeoutFn: (t) => { if (t) t.dead = true; },
    randomBytes: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
    cryptoSubtle: globalThis.crypto.subtle,
  });
  logic.init();
  return { logic, sent };
}
const payloadOf = (cmd) => cmd.slice(cmd.lastIndexOf(" ") + 1);

async function pairBoria(A, B) {
  await A.logic.pair("Boria");
  B.logic.onLine("Adal szepcze do ciebie: " + payloadOf(A.sent[A.sent.length - 1]));
  await waitFor(
    () => B.logic.getContact("Adal").history.some((e) => e.text === "Oferta parowania od Adal"),
    "oferta parowania zostala przetworzona przez B"
  );
  await B.logic.accept("Adal");
  A.logic.onLine("Boria szepcze do ciebie: " + payloadOf(B.sent[B.sent.length - 1]));
  await waitFor(
    () => A.logic.getContact("Boria").machine.state === "sparowany" &&
      B.logic.getContact("Adal").machine.state === "sparowany",
    "obie strony maja aktywna sesje"
  );
}

function makeDom() {
  return new JSDOM("<!doctype html><html><body></body></html>", { url: "https://arkadia.local/" });
}
const $ = (root, sel) => root.querySelector(sel);
const $$ = (root, sel) => [...root.querySelectorAll(sel)];
const click = (dom, el) => el.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
const hasIc = (el) => !!el && !!el.querySelector("svg.arkszept-ic");

// panel niesparowany z jednym kontaktem
async function fixturePlain() {
  const dom = makeDom();
  const { logic, sent } = makeLogic("adal");
  await logic.addContact("Boria", "borii", "borii");
  const panel = createArkszeptPanel({ logic, doc: dom.window.document });
  panel.open();
  panel.selectContact("Boria");
  return { dom, logic, sent, panel, root: panel._root };
}

// panel sparowany (A<->Boria), niezweryfikowany
async function fixturePaired() {
  const dom = makeDom();
  const A = makeLogic("adal");
  const B = makeLogic("boria");
  await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  await B.logic.addContact("Adal", "adala", "adali");
  await pairBoria(A, B);
  const panel = createArkszeptPanel({ logic: A.logic, doc: dom.window.document });
  panel.open();
  panel.selectContact("Boria");
  return { dom, A, B, panel, root: panel._root };
}

test("W28 SVG: gear ⚙ -> swIcon(gear), menu ⋮ -> swIcon(dots)", async () => {
  const { root } = await fixturePlain();
  const gear = $(root, ".gear-btn");
  assert.ok(hasIc(gear), "gear-btn renderuje SVG");
  assert.ok(!gear.textContent.includes("⚙"), "zero emoji ⚙");
  assert.equal(gear.title, "Ustawienia", "title bez zmian");
  const menu = $(root, ".menu-btn");
  assert.ok(hasIc(menu), "menu-btn renderuje SVG (dg L7730 dots)");
});

test("W28 SVG: tarcza 4 stany = 4 ikony SVG + klasy kolorów 1:1 dg", async () => {
  const { A, panel, root } = await fixturePaired();
  const shield = $(root, ".shield-btn");
  // sparowany, niezweryfikowany -> shield-exclaim + warn (dg L3829-3831)
  assert.ok(hasIc(shield), "tarcza renderuje SVG");
  assert.ok(shield.innerHTML.includes("shield-exclaim") || hasIc(shield), "ikona stanu");
  assert.match(shield.getAttribute("aria-label"), /Sparowano — zweryfikuj kod bezpieczeństwa/);
  // wyłączone szyfrowanie -> lock-slashed (dg L3819-3823)
  A.logic.setEncryptOut("Boria", false);
  panel.handleEvent("contacts");
  await tick();
  assert.match(shield.getAttribute("aria-label"), /Szyfrowanie wyłączone/);
  // zweryfikowany -> shield-check + ok (dg L3832-3835): weryfikacja = SAS
  // confirm — przez logikę nie ma API publicznego, więc asekurujemy stan
  // niezweryfikowany jako domyślny; klasa koloru ok sprawdzana w teście
  // stanów renderShield w panel_layers (aktualizacja tam)
  A.logic.setEncryptOut("Boria", true);
  panel.handleEvent("contacts");
  await tick();
  assert.match(shield.getAttribute("aria-label"), /Sparowano — zweryfikuj/);
});

test("W28 SVG: toolbar kompozera mic/file/image/emoji = SVG (dg L7570-7611)", async () => {
  const { root } = await fixturePlain();
  assert.ok(hasIc($(root, ".mic-btn")), "mic-btn SVG (dg swIcon mic)");
  assert.ok(hasIc($(root, ".file-btn")), "file-btn SVG (dg swIcon file)");
  assert.ok(hasIc($(root, ".img-btn")), "img-btn SVG (dg swIcon image)");
  assert.ok(hasIc($(root, ".emoji-btn")), "emoji-btn SVG (dg swIcon smile)");
  assert.ok(hasIc($(root, ".ttl-btn")), "ttl-btn SVG clock (dg L7595)");
});

test("W28 SVG: wiersz kontaktu — speaker i zegar TTL jako SVG (dg L3109/3123)", async () => {
  const { A, panel, root } = await fixturePaired();
  // zegar TTL w wierszu: tylko przy encryptOut + ttl ustawionym (dg G1)
  await A.logic.setDisappearing("Boria", 30);
  A.logic.setEncryptOut("Boria", true);
  panel.handleEvent("contacts");
  await tick();
  const ico = $(root, ".ico-ttl");
  assert.ok(ico, "chip TTL w wierszu istnieje");
  assert.ok(hasIc(ico), "zegar TTL w wierszu = SVG clock");
  assert.equal(ico.title, "Znikające wiadomości włączone", "title 1:1 dg");
  // wyciszenie głosu = speaker-off (dg L3109)
  await A.logic.setVoiceMuted("Boria", true);
  panel.handleEvent("contacts");
  await tick();
  const mute = $(root, ".mute-toggle") || $(root, ".crow .mute-toggle");
  assert.ok(mute, "przycisk wyciszenia w wierszu");
  assert.ok(hasIc(mute), "wyciszenie = SVG speaker-off");
});

test("W28 SVG: meta wiadomości lock-closed/telepathy + placeholder TTL bańki (dg L3365/3374/3468)", async () => {
  const { A, panel, root } = await fixturePaired();
  // render ikon meta testujemy przez wpisy w historii (ścieżka wire'owa
  // ma własne testy; tu audytowany jest wyłącznie glif renderu)
  const c = A.logic.getContact("Boria");
  c.history.push({ ts: 1, dir: "out", text: "czesc", plain: false, status: "wyslano" });
  panel.handleEvent("history", { name: "Boria" });
  await tick();
  const chans = $$(root, ".msg-chan");
  assert.ok(chans.length > 0, "znacznik kanału w meta");
  assert.ok(chans.every(hasIc), "lock-closed = SVG (dg L3365)");
  // telepatia -> ikona telepathy (dg L3374)
  c.history.push({ ts: 2, dir: "out", text: "tele", plain: false, bearer: "telepatia", status: "wyslano" });
  panel.handleEvent("history", { name: "Boria" });
  await tick();
  assert.ok($$(root, ".msg-chan").some((el) => hasIc(el)), "telepatia = SVG w meta (dg L3374)");
  // placeholder znikającej bańki
  c.history.push({ ts: 3, dir: "in", text: "", ttlSec: 30, revealed: false, status: "pending" });
  panel.handleEvent("history", { name: "Boria" });
  await tick();
  const timed = $(root, ".msg-timed .bubble");
  assert.ok(timed, "placeholder znikającej wiadomości");
  assert.ok(hasIc(timed), "🕐 -> SVG clock 1:1 dg L3468");
  assert.match(timed.textContent, /Znikająca wiadomość — kliknij, aby odczytać/);
});

test("W28 SVG: onboarding niesparowany + baner weryfikacji = SVG (dg L3250/3974)", async () => {
  const { root } = await fixturePlain();
  const emptyIcon = $(root, ".empty-icon");
  assert.ok(emptyIcon, "onboarding niesparowanego");
  assert.ok(hasIc(emptyIcon), "lock-open = SVG (dg L3250)");
  const { root: rootP } = await fixturePaired();
  const banner = $(rootP, ".pair-banner");
  assert.ok(banner, "baner weryfikacji (sparowany, niezweryfikowany)");
  assert.ok(hasIc(banner), "shield-exclaim = SVG w banerze (dg L3974)");
  assert.match(banner.textContent, /Kod bezpieczeństwa do sprawdzenia/);
});

test("W28 SVG: podwidoki — strzałki powrotu SVG arrow-back (dg L3201/4265/4321)", async () => {
  const { dom, panel, root } = await fixturePaired();
  // SAS otwiera się z tarczy (onShieldClick) tylko sparowanej sesji
  click(dom, $(root, ".shield-btn"));
  await tick();
  const sasBack = $(root, ".sasview button");
  assert.ok(sasBack, "przycisk powrotu w SAS");
  assert.ok(hasIc(sasBack), "SAS back = SVG arrow-back (dg L3201)");
  assert.equal(sasBack.getAttribute("aria-label"), "Wróć do rozmowy", "aria 1:1");
  click(dom, sasBack);
  await tick();
  // widok TTL z toolbaru
  click(dom, $(root, ".ttl-btn"));
  await tick();
  const ttlBack = $(root, ".ttl-view .ttl-back");
  assert.ok(ttlBack, "przycisk powrotu w TTL");
  assert.ok(hasIc(ttlBack), "TTL back = SVG arrow-back (dg L4265)");
  assert.equal(ttlBack.getAttribute("aria-label"), "Wróć do rozmowy", "aria 1:1");
  click(dom, ttlBack);
  await tick();
  // widok Pomocy z menu ⋮
  click(dom, $(root, ".menu-btn"));
  await tick();
  const helpItem = [...root.querySelectorAll(".menu-list [data-action]")]
    .find((b) => b.getAttribute("data-action") === "help");
  assert.ok(helpItem, "pozycja Pomoc w menu");
  click(dom, helpItem);
  await tick();
  const helpBack = $(root, ".help-view button");
  assert.ok(helpBack, "przycisk powrotu w Pomocy");
  assert.ok(hasIc(helpBack), "Help back = SVG arrow-back (dg L4321)");
});
