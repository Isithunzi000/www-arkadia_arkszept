// Fala W28 pkt 1: tryb 1-panel dla www — port 1:1 z dg (U1, UI-v3 pkt 2):
// stan singlePaneView + ResizeObserver z progiem TWO_PANE_MIN_PX = 640
// (dg L158/L730-732/L7953-7965), applyLayout (dg L4718-4727),
// renderPaneVisibility (dg L4729-4743), strzałka wstecz z badge'm
// nieprzeczytanych (dg L7685-7699 + renderBackBadge L3631-3641),
// goBackToList z dirty guardem (dg L4705-4716), przełączanie przy
// selectContact (dg switchTo L4683), forma dodawania (dg L7653-7658),
// otwieranie/zamykanie Ustawień w 1-panel (dg open/closeSettingsView
// L5206-5233), pusta lista = widok listy (dg renderEmptyState L5256).
// W jsdom ResizeObserver nie istnieje → domyślnie twoPane (jak dg);
// testy wstrzykują mock RO + sterują szerokością przez getBoundingClientRect.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { createArkszeptPanel } from "../src/arkadia_arkszept/arkszept_panel.js";

const tick = () => new Promise((r) => setTimeout(r, 20));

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

function makeDom(width = 800) {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://arkadia.local/" });
  // mock RO: observe() synchronie odpala callback z aktualnym rect
  dom.window.ResizeObserver = class {
    constructor(cb) { this.cb = cb; }
    observe(el) { this.el = el; this.cb([{ target: el }], this); }
  };
  return dom;
}

function setWidth(dom, panel, width) {
  const host = panel._root.host;
  host.getBoundingClientRect = () => ({
    width, height: 480, top: 0, left: 0, right: width, bottom: 480,
    x: 0, y: 0, toJSON: () => ({}),
  });
  // re-trigger RO callback przez ponowny observe nie jest potrzebny:
  // applyLayout wołamy przez symulację zdarzenia — najprościej: nowy RO
  // nie istnieje, więc panel musi dać się przemierzyć — używamy wewnętrznej
  // ścieżki przez kolejne open() (open() nie reinicjuje RO) — zamiast tego
  // wywołujemy ręcznie poprzez podmianę i dispatch: najczystsze = klasa
  // RO przechowuje instancje
  for (const ro of (dom.window.__roInstances || [])) {
    if (ro.el === host) ro.cb([{ target: host }], ro);
  }
}

function trackRo(dom) {
  dom.window.__roInstances = [];
  const Original = dom.window.ResizeObserver;
  dom.window.ResizeObserver = class extends Original {
    constructor(cb) { super(cb); dom.window.__roInstances.push(this); }
  };
}

function makePanel(dom, logic) {
  const panel = createArkszeptPanel({ logic, doc: dom.window.document });
  panel.open();
  return panel;
}

const $ = (root, sel) => root.querySelector(sel);
const click = (dom, el) => el.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));

async function fixture(width = 800) {
  const dom = makeDom(width);
  trackRo(dom);
  const logic = makeLogic("adal");
  await logic.addContact("Boria", "borii", "borii");
  await logic.addContact("Caria", "carii", "carii");
  const panel = makePanel(dom, logic);
  setWidth(dom, panel, width);
  return { dom, logic, panel, root: panel._root };
}

test("W28 1-panel: <640 px = lista na start, rozmowa po wyborze kontaktu, strzałka powrotna", async () => {
  const { dom, logic, panel, root } = await fixture(500);
  assert.equal(root.host.dataset.layout, "single", "layout single poniżej 640 px (dg L4722)");
  // start na liście (dg singlePaneView='list')
  assert.ok(!$(root, ".side").classList.contains("hidden"), "side widoczne na starcie");
  assert.ok($(root, ".main").classList.contains("hidden"), "main ukryte na starcie");
  assert.ok($(root, ".back-btn").classList.contains("hidden"), "strzałka ukryta na liście (dg L4738)");
  // wybór kontaktu → rozmowa
  panel.selectContact("Boria");
  await tick();
  assert.ok($(root, ".side").classList.contains("hidden"), "side ukryte po wyborze rozmowy");
  assert.ok(!$(root, ".main").classList.contains("hidden"), "main widoczne po wyborze rozmowy");
  const back = $(root, ".back-btn");
  assert.ok(!back.classList.contains("hidden"), "strzałka widoczna w rozmowie");
  assert.equal(back.getAttribute("aria-label"), "Wróć do listy rozmów", "aria 1:1 dg L7690");
  // powrót strzałką → lista
  click(dom, back);
  await tick();
  assert.ok(!$(root, ".side").classList.contains("hidden"), "side wraca po strzale");
  assert.ok($(root, ".main").classList.contains("hidden"), "main chowa się po strzale");
});

test("W28 1-panel: >=640 px = two-pane, brak strzałki (regresja)", async () => {
  const { root } = await fixture(800);
  assert.equal(root.host.dataset.layout, "two", "layout two od 640 px");
  assert.ok(!$(root, ".side").classList.contains("hidden"), "side widoczne");
  assert.ok(!$(root, ".main").classList.contains("hidden"), "main widoczne");
  assert.ok($(root, ".back-btn").classList.contains("hidden"), "strzałka ukryta w two-pane");
});

test("W28 1-panel: badge nieprzeczytanych na strzale (suma poza aktywną rozmową)", async () => {
  const { dom, logic, panel, root } = await fixture(500);
  panel.selectContact("Boria");
  await tick();
  // Caria pisze do Adala — widok rozmowy z Borią, więc unseen Carii
  // ląduje w badge strzały (dg renderBackBadge L3631-3641). Stan unseen
  // ustawiamy wprost + zdarzenie contacts (to je renderuje) — ścieżka
  // wire'owa ma własne testy; tu audytujemy tylko badge.
  logic.getContact("Caria").unseenCount = 1;
  panel.handleEvent("contacts");
  await tick();
  const badge = $(root, ".back-badge");
  assert.ok(badge, "badge istnieje");
  assert.equal(badge.textContent, "1", "badge liczy nieprzeczytane spoza aktywnej rozmowy");
  assert.ok(!badge.classList.contains("hidden"), "badge widoczny przy n>0");
});

test("W28 1-panel: brudna forma blokuje powrót strzałą (guard jak przy zmianie rozmowy)", async () => {
  const { dom, logic, panel, root } = await fixture(500);
  panel.selectContact("Boria");
  await tick();
  click(dom, $(root, ".add-btn"));
  await tick();
  // forma dodawania otwarta w 1-panel → main musi być widoczny (dg L7653-7658)
  assert.ok(!$(root, ".main").classList.contains("hidden"), "forma dodawania w widoku rozmowy");
  const field = $(root, ".add-field");
  field.value = "X";
  field.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  await tick();
  click(dom, $(root, ".back-btn"));
  await tick();
  assert.ok($(root, ".form-guard"), "guard niezapisanych zmian zamiast nawigacji");
  assert.ok(!$(root, ".main").classList.contains("hidden"), "bez nawigacji przy brudnej formie");
});

test("W28 1-panel: czysta forma = powrót bez pytania", async () => {
  const { dom, panel, root } = await fixture(500);
  panel.selectContact("Boria");
  await tick();
  click(dom, $(root, ".add-btn"));
  await tick();
  click(dom, $(root, ".back-btn"));
  await tick();
  assert.ok(!$(root, ".form-guard"), "czysta forma nie pyta");
  assert.ok(!$(root, ".side").classList.contains("hidden"), "powrót do listy");
});

test("W28 1-panel: Ustawienia z menu ⋮ otwierają widok rozmowy; zamknięcie wraca do rozmowy", async () => {
  const { dom, panel, root } = await fixture(500);
  panel.selectContact("Boria");
  await tick();
  click(dom, $(root, ".menu-btn"));
  await tick();
  const item = [...root.querySelectorAll(".menu-list [data-action]")]
    .find((b) => b.getAttribute("data-action") === "settings");
  assert.ok(item, "pozycja Ustawienia w menu");
  click(dom, item);
  await tick();
  assert.ok(!$(root, ".main").classList.contains("hidden"), "ustawienia widoczne w 1-panel");
  assert.ok(!$(root, ".settings").classList.contains("hidden") || $(root, ".settings").style.display !== "none",
    "widok ustawień otwarty");
  click(dom, $(root, ".gear-btn"));
  await tick();
  assert.ok($(root, ".side").classList.contains("hidden"), "po zamknięciu ustawień lista zostaje schowana");
  assert.ok(!$(root, ".main").classList.contains("hidden"), "po zamknięciu ustawień powrót do rozmowy");
});

test("W28 1-panel: usunięcie aktywnego kontaktu przez logikę wraca do widoku listy", async () => {
  // RED W28-luka: zdarzenie 'contacts' ustawiało singlePaneView='list' (via
  // renderEmptyState 1:1 dg L5256), ale NIE wołało renderPaneVisibility —
  // klasy .hidden zostawały na .side/.main z poprzedniego widoku rozmowy.
  // Wykryte e2e (views: remove-all + reseed → wiersz niewidoczny mimo
  // pustej listy). 1:1 dg: pusta lista = widok listy, natychmiast.
  const { logic, panel, root } = await fixture(500);
  panel.selectContact("Boria");
  await tick();
  assert.ok($(root, ".side").classList.contains("hidden"), "rozmowa po wyborze kontaktu");
  await logic.removeContact("Boria");
  await logic.removeContact("Caria");
  // w tym harnessie zdarzenia dostarcza main.js — tu ręcznie (jak test
  // badge'a powyżej): logika już emitowała, panel ma dostać 'contacts'
  panel.handleEvent("contacts");
  await tick();
  assert.ok(!$(root, ".side").classList.contains("hidden"), "usunięcie aktywnego = powrót do listy");
  assert.ok($(root, ".main").classList.contains("hidden"), "main schowane po powrocie do listy");
});

test("W28 1-panel: przejście RO przez próg 640 px przełącza layout na żywo", async () => {
  const { dom, panel, root } = await fixture(800);
  assert.equal(root.host.dataset.layout, "two");
  setWidth(dom, panel, 500);
  await tick();
  assert.equal(root.host.dataset.layout, "single", "RO przestawia na single (dg L7953-7965)");
  assert.ok(!$(root, ".side").classList.contains("hidden"), "single: start od listy");
  assert.ok($(root, ".main").classList.contains("hidden"), "single: main ukryte");
  setWidth(dom, panel, 700);
  await tick();
  assert.equal(root.host.dataset.layout, "two", "powrót powyżej progu");
  assert.ok(!$(root, ".main").classList.contains("hidden"), "two-pane: oba widoczne");
});
