// Fala W29: zmiana rozmiaru okna panelu www + persist geometrii.
// www nie ma chrome klienta (dg: registerPersistentPopup z resize
// wbudowanym), wiec panel musi miec wlasny grip w rogu wrapu — pointer
// events 1:1 jak drag headera (L3816-3826), clamp min 280x250 (mechanika
// dg), zapis {w,h,left,top} do localStorage (klucz arkszept.win_geom,
// konwencja jak arkszept.emoji_recent L1611) i przywrocenie przed RO,
// zeby applyLayout od razu liczyl na docelowej szerokosci.
// W31 (D1): domysl 360x560 — szerokosc 1:1 z dg (initialWidth 360,
// useDockablePopup L139), wysokosc podbita z 480 (dg ma auto-height —
// www musi miec liczbe, to rozjazd wymuszony klientem).

import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { createArkszeptPanel } from "../src/arkadia_arkszept/arkszept_panel.js";

const tick = () => new Promise((r) => setTimeout(r, 20));

// wspolny storage dla wszystkich instancji (panel czyta global localStorage)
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

function makeDom(width = 800) {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://arkadia.local/" });
  dom.window.ResizeObserver = class {
    constructor(cb) { this.cb = cb; }
    observe(el) { this.el = el; this.cb([{ target: el }], this); }
  };
  return dom;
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

async function fixture(width = 800, charName = "adal") {
  const dom = makeDom(width);
  trackRo(dom);
  const logic = makeLogic(charName);
  await logic.addContact("Boria", "borii", "borii");
  const panel = makePanel(dom, logic);
  return { dom, logic, panel, root: panel._root };
}

function fire(dom, el, type, x, y) {
  const ev = new dom.window.Event(type, { bubbles: true });
  ev.clientX = x; ev.clientY = y; ev.pointerId = 1;
  el.dispatchEvent(ev);
}

// symulacja przeciagania gripa z (x1,y1) do (x2,y2); zwraca wrap
function dragGrip(dom, root, x1, y1, x2, y2) {
  const wrap = $(root, ".wrap");
  const grip = $(root, ".resize-grip");
  grip.setPointerCapture = () => {}; // jsdom nie implementuje
  fire(dom, grip, "pointerdown", x1, y1);
  fire(dom, grip, "pointermove", x2, y2);
  fire(dom, grip, "pointerup", x2, y2);
  return wrap;
}

test("W29: grip .resize-grip istnieje w wrapie", async () => {
  storeMap.clear();
  const { root } = await fixture();
  assert.ok($(root, ".wrap"), "wrap istnieje");
  assert.ok($(root, ".resize-grip"), "grip istnieje");
});

test("W29/W31: domyslny rozmiar 360x560 inline bez zapisu (1:1 dg szer. 360)", async () => {
  storeMap.clear();
  const { root } = await fixture();
  const wrap = $(root, ".wrap");
  assert.equal(wrap.style.width, "360px", "szerokosc domyslna 1:1 dg");
  assert.equal(wrap.style.height, "560px", "wysokosc domyslna (dg: auto)");
});

test("W29: przeciaganie gripa zmienia rozmiar wrapu", async () => {
  storeMap.clear();
  const { dom, root } = await fixture();
  const wrap = dragGrip(dom, root, 360, 560, 500, 640);
  assert.equal(wrap.style.width, "500px", "szerokosc rosnie");
  assert.equal(wrap.style.height, "640px", "wysokosc rosnie");
});

test("W29: clamp min 280x250", async () => {
  storeMap.clear();
  const { dom, root } = await fixture();
  const wrap = dragGrip(dom, root, 360, 560, 100, 90);
  assert.equal(parseInt(wrap.style.width, 10) >= 280, true, `min szerokosc 280 (jest ${wrap.style.width})`);
  assert.equal(parseInt(wrap.style.height, 10) >= 250, true, `min wysokosc 250 (jest ${wrap.style.height})`);
});

test("W29: geometria zapisuje sie do localStorage (arkszept.win_geom)", async () => {
  storeMap.clear();
  const { dom, root } = await fixture();
  dragGrip(dom, root, 360, 560, 500, 640);
  const raw = storeMap.get("arkszept.win_geom");
  assert.ok(raw, "klucz arkszept.win_geom zapisany");
  const geom = JSON.parse(raw);
  assert.equal(geom.w, 500);
  assert.equal(geom.h, 640);
  assert.equal(typeof geom.left, "number", "left zapisany");
  assert.equal(typeof geom.top, "number", "top zapisany");
});

test("W29: nowa instancja panelu przywraca zapisana geometrie", async () => {
  storeMap.clear();
  {
    const { dom, root } = await fixture(800, "adal");
    dragGrip(dom, root, 360, 560, 560, 660);
  }
  // druga instancja (inny dom, ten sam storage): przywrocenie
  {
    const { root } = await fixture(800, "adal");
    const wrap = $(root, ".wrap");
    assert.equal(wrap.style.width, "560px", "przywrocona szerokosc");
    assert.equal(wrap.style.height, "660px", "przywrocona wysokosc");
  }
});

test("W29: przywrocenie dzieje sie w buildzie, przed open() i RO", async () => {
  storeMap.clear();
  {
    const { dom, root } = await fixture(800, "adal");
    dragGrip(dom, root, 360, 560, 560, 660);
  }
  // nowa instancja BEZ open(): geometria ma byc juz na wrapie
  const dom2 = makeDom(800);
  trackRo(dom2);
  const panel2 = createArkszeptPanel({ logic: makeLogic("adal"), doc: dom2.window.document });
  const wrap2 = panel2._root.querySelector(".wrap");
  assert.equal(wrap2.style.width, "560px", "restore w buildzie (przed open)");
  assert.equal(wrap2.style.height, "660px", "restore wysokosci w buildzie");
});
