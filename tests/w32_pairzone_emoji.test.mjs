// Fala W32 (1.5.4): dwie luki parity wzgledem dg 4.0.14/4.0.15.
// A: pairzone NIE ma przycisku "Usuń parowanie" — jedyna droga = menu ⋮
//    z potwierdzeniem "Na pewno? [Tak][Nie]" (dg F3d: pasek akcji usuniety,
//    L4035-4037; menu = jedyne zrodlo akcji destrukcyjnych, L4050-4053).
//    Pusty pairzone (sparowany+zweryfikowany, stan oczekuje) chowa sie
//    (display:none) — pusty pasek nad rozmowa nie moze zostac.
// B: picker emoji kotwiczony do przycisku (dg anchorEmoji L7031-7047,
//    4.0.15a/b/c): .emoji-host = overlay na .wrap (inset:0,
//    pointer-events:none, dg L2587), panel position:absolute z left/
//    bottom/maxHeight liczonymi JS; przy otwarciu menu ⋮ i picker
//    zamykanie wzajemne (dg toggleEmojiPanel L6915-6956); po wstawieniu
//    emoji panel re-kotwiczy (autogrow textarea, dg re-anchor w
//    renderPicker).
// dg = prawda (testy/engines/arkadia-dargoth-arkszept/index.ts, v4.0.15).
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { createArkszeptPanel } from "../src/arkadia_arkszept/arkszept_panel.js";

const tick = () => new Promise((r) => setTimeout(r, 20));

function makeDom() {
  return new JSDOM("<!doctype html><html><body></body></html>", { url: "https://arkadia.local/" });
}
const $ = (root, sel) => root.querySelector(sel);
const $$ = (root, sel) => [...root.querySelectorAll(sel)];

function makeLogic(charName, sharedStorage, opts = {}) {
  const storage = sharedStorage || new Map();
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
    onEvent: () => {},
    ...opts,
  });
  logic.init();
  return { logic, storage, sent };
}
const payloadOf = (cmd) => cmd.slice(cmd.lastIndexOf(" ") + 1);

// panel z kontaktem SPAROWANYM (jak w26_5.makePanelPaired) — kontakt
// po parowaniu jest NIEZWERYFIKOWANY (SAS recznie), encryptOut=true
async function makePanelPaired() {
  const dom = makeDom();
  const A = makeLogic("adal");
  const B = makeLogic("boria");
  await tick();
  A.logic.addContact("Boria", "borii", "borii");
  B.logic.addContact("Adal", "adala", "adali");
  await A.logic.pair("Boria");
  B.logic.onLine("Adal szepcze do ciebie: " + payloadOf(A.sent[A.sent.length - 1]));
  await tick();
  await B.logic.accept("Adal");
  A.logic.onLine("Boria szepcze do ciebie: " + payloadOf(B.sent[B.sent.length - 1]));
  await tick();
  const panel = createArkszeptPanel({ logic: A.logic, doc: dom.window.document });
  panel.open();
  panel.selectContact("Boria");
  return { dom, A, B, panel, root: panel._root };
}

async function openMenu(dom, root) {
  $(root, ".menu-btn").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  return [...root.querySelectorAll(".menu-list [data-action]")];
}

// czekaj na predykat (async unpair/render), nie na zegar
async function waitFor(pred, label, tries = 100) {
  for (let i = 0; i < tries; i++) {
    if (pred()) return;
    await tick();
  }
  throw new Error("waitFor timeout: " + label);
}

const pairBtns = (root) => $$(root, ".pairzone .pbtn").map((b) => b.textContent);

// --- A: pairzone bez "Usuń parowanie" -------------------------------------

test("W32 A1: pairzone sparowanego (niezweryfikowanego) = baner SAS, BEZ 'Usuń parowanie'", async () => {
  const { A, panel, root } = await makePanelPaired();
  const c = A.logic.getContact("Boria");
  assert.equal(c.machine.state, "sparowany", "sanity: sparowany");
  assert.equal(c.machine.verified, false, "sanity: niezweryfikowany");
  panel.selectContact("Boria");
  const banner = $(root, ".pairzone .pair-banner");
  assert.ok(banner, "baner SAS zostaje (dg renderBanner L3952-3966)");
  assert.match(banner.textContent, /Kod bezpieczeństwa/, "tresc baneru 1:1");
  assert.ok(!pairBtns(root).includes("Usuń parowanie"),
    "pairzone NIE ma 'Usuń parowanie' (dg F3d: akcja tylko w menu ⋮ z guardem)");
});

test("W32 A2: sparowany+zweryfikowany = pairzone pusty i UKRYTY (display:none)", async () => {
  const { A, panel, root } = await makePanelPaired();
  const c = A.logic.getContact("Boria");
  c.machine.verified = true;
  panel.selectContact("Boria"); // przerysowanie po mutacji (wzorzec w25)
  const pz = $(root, ".pairzone");
  assert.equal(pz.childElementCount, 0, "pairzone bez dzieci (baner znika po weryfikacji)");
  assert.equal(pz.style.display, "none", "pusty pairzone chowany — brak pustego paska nad rozmowa");
});

test("W32 A3: desync = notka + 'Napraw szyfrowanie', BEZ 'Usuń parowanie'", async () => {
  const { A, panel, root } = await makePanelPaired();
  const c = A.logic.getContact("Boria");
  c.desync = true;
  panel.selectContact("Boria");
  const pz = $(root, ".pairzone");
  assert.match(pz.textContent, /Nie można odszyfrować/, "pelna notka desync (dg L3906)");
  assert.ok(pairBtns(root).includes("Napraw szyfrowanie"), "Napraw szyfrowanie zostaje");
  assert.ok(!pairBtns(root).includes("Usuń parowanie"),
    "przy desync tez bez 'Usuń parowanie' w pairzone");
});

test("W32 A4: unpair TYLKO z menu ⋮ z potwierdzeniem — sciezka end-to-end", async () => {
  const { dom, A, root } = await makePanelPaired();
  const items = await openMenu(dom, root);
  const unpair = items.find((b) => b.getAttribute("data-action") === "unpair");
  assert.ok(unpair, "pozycja 'Usuń parowanie' w menu ⋮ (sekcja sparowana)");
  assert.equal(unpair.textContent, "Usuń parowanie");
  unpair.click();
  await tick();
  // confirm: menu przechodzi w tryb TYLKO-pytanie (1.5.3, dg L4184-4205)
  assert.match($(root, ".menu-list .menu-q").textContent, /Na pewno\?/, "pytanie potwierdzajace");
  const yes = $(root, '.menu-list [data-action="unpair-yes"]');
  assert.ok(yes, "przycisk Tak");
  assert.ok($(root, '.menu-list [data-action="unpair-cancel"]'), "przycisk Nie");
  yes.click();
  await waitFor(() => A.logic.getContact("Boria").machine.state === "niesparowany",
    "stan niesparowany po unpair");
  await waitFor(() => pairBtns(root).includes("Sparuj"), "pairzone pokazuje Sparuj");
  assert.ok(!pairBtns(root).includes("Usuń parowanie"), "po rozparowaniu tez bez przycisku");
});

// --- B: kotwiczenie pickera emoji (port dg 4.0.14/4.0.15) ------------------

// jsdom: getBoundingClientRect zwraca zera — mocki prostokatow
function mockRects(root) {
  const host = $(root, ".emoji-host");
  assert.ok(host, ".emoji-host istnieje (overlay na .wrap, dg L2587/L8027)");
  const btn = $(root, ".emoji-btn");
  const hostRect = { left: 100, top: 50, width: 800, height: 600, right: 900, bottom: 650 };
  const btnRect = { left: 450, top: 560, width: 28, height: 28, right: 478, bottom: 588 };
  host.getBoundingClientRect = () => hostRect;
  btn.getBoundingClientRect = () => btnRect;
  return { host, btn, hostRect, btnRect };
}

async function openEmoji(dom, root) {
  $(root, ".emoji-btn").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  return $(root, ".emoji-panel");
}

test("W32 B1: anchorEmoji liczy left/bottom/maxHeight 1:1 z dg L7031-7047", async () => {
  const { dom, root } = await makePanelPaired();
  const { host, hostRect, btnRect } = mockRects(root);
  const panel = await openEmoji(dom, root);
  assert.ok(panel, "panel otwarty");
  assert.equal(panel.parentElement, host, "panel w .emoji-host, NIE w .main (layout parity)");
  // host(100,50,800x600,bottom650) btn(450,560): left=min(max(4,350),556)=350;
  // spaceAbove=560-50-8=502 -> maxHeight=176; bottom=max(0,650-560+4)=94
  assert.equal(panel.style.left, "350px", "left = pozycja przycisku wzgledem hosta");
  assert.equal(panel.style.maxHeight, "176px", "maxHeight clamp 176 (dg 4.0.15b)");
  assert.equal(panel.style.bottom, "94px", "panel NAD przyciskiem (bottom=hostBottom-btnTop+4)");

  // clamp: waski host (width 200) -> maxLeft=max(4,-44)=4
  hostRect.width = 200;
  await openEmoji(dom, root); // toggle: zamknij
  const p2 = await openEmoji(dom, root);
  assert.equal(p2.style.left, "4px", "clamp left do 4 przy waskim hoscie");

  // clamp: przycisk daleko w prawo -> left do maxLeft (800-240-4=556)
  hostRect.width = 800;
  btnRect.left = 800;
  await openEmoji(dom, root);
  const p3 = await openEmoji(dom, root);
  assert.equal(p3.style.left, "556px", "clamp left do maxLeft");

  // clamp: malo miejsca nad przyciskiem -> maxHeight min 96 (dg 4.0.15b)
  btnRect.left = 450;
  btnRect.top = 110; // spaceAbove=110-50-8=52
  await openEmoji(dom, root);
  const p4 = await openEmoji(dom, root);
  assert.equal(p4.style.maxHeight, "96px", "maxHeight nie spada ponizej 96");
});

test("W32 B2: otwarcie pickera zamyka menu ⋮ (wzajemne wykluczanie, dg L6946-6952)", async () => {
  const { dom, root } = await makePanelPaired();
  mockRects(root);
  await openMenu(dom, root);
  const menuList = $(root, ".menu-host .menu-list:not(.bearer-menu)");
  assert.equal(menuList.style.display, "", "menu otwarte (sanity)");
  const panel = await openEmoji(dom, root);
  assert.ok(panel, "picker otwarty");
  assert.equal(menuList.style.display, "none", "menu ⋮ zamkniete przy otwarciu pickera");
});

test("W32 B3: CSS .emoji-host (inset:0, pointer-events:none) i .emoji-panel absolute", async () => {
  const { root } = await makePanelPaired();
  const css = $(root, "style").textContent.replace(/\s+/g, " ");
  const hostRule = css.match(/\.emoji-host\s*{([^}]*)}/);
  assert.ok(hostRule, "regula .emoji-host w CSS (dg L2587)");
  assert.match(hostRule[1], /inset:\s*0/, "host pokrywa .wrap");
  assert.match(hostRule[1], /pointer-events:\s*none/, "host nie łapie klikow");
  const panelRule = css.match(/\.emoji-panel\s*{([^}]*)}/);
  assert.ok(panelRule, "regula .emoji-panel");
  assert.match(panelRule[1], /position:\s*absolute/, "panel absolute (kotwiczony JS), nie fixed");
  assert.doesNotMatch(panelRule[1], /position:\s*fixed/, "fixed (right:16px bottom:90px) wyparte");
});

test("W32 B4: wstawienie emoji re-kotwiczy panel (autogrow textarea, dg renderPicker)", async () => {
  const { dom, root } = await makePanelPaired();
  const { btnRect } = mockRects(root);
  const panel = await openEmoji(dom, root);
  assert.equal(panel.style.left, "350px", "kotwica poczatkowa");
  btnRect.left = 200; // panel "przesunal sie" (np. po autogrow/resize)
  const item = $(root, ".emoji-grid .emoji-item");
  assert.ok(item, "emoji w siatce");
  item.click();
  await tick();
  assert.equal(panel.style.left, "100px", "left przeliczone po wstawieniu (200-100)");
  assert.ok($(root, ".composer textarea").value.includes(item.textContent),
    "emoji wstawione do kompozera (regresja)");
});
