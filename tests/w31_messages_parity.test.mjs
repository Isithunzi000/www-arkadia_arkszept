// Fala W31 (D5-B): wiadomosci 1:1 z dg — karta pelnej szerokosci zamiast
// dymkow lewo/prawo (dg msg L2773-2786: radius 12px, padding 0.4rem 0.6rem,
// margin-bottom 0.6rem, wlasna=surface / przychodzaca=surface-2 / info=
// transparent), meta NAD trescia (dg msg-meta L2779) z czasem (msg-time
// L2780), kanalami, kierunkiem, markerami, countdown (L2870), del (L2883)
// i react-btn (L2696) w META; tresc = msg-body 13px/1.45/anywhere (L2786);
// info = karta transparent z czasem (dg L3352-3360, 3464-3471); timed =
// przerywana ramka na karcie (L2866); confirm zamiast tresci (dg L3495);
// mc-status/reactions/react-row/vos-replay wewnatrz karty (dg L3550-3565).
// RED->GREEN wzorem w31_layout_parity.test.mjs.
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

function makeDom() {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://arkadia.local/" });
  dom.window.ResizeObserver = class {
    constructor(cb) { this.cb = cb; }
    observe(el) { this.el = el; this.cb([{ target: el }], this); }
  };
  return dom;
}

function makeLogic(charName) {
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
  });
  logic.init();
  return logic;
}

async function fixture(entries) {
  const dom = makeDom();
  const logic = makeLogic("adal");
  await logic.addContact("Boria", "borii", "borii");
  const panel = createArkszeptPanel({ logic, doc: dom.window.document });
  panel.open();
  const c = logic.getContact("Boria");
  for (const e of entries) c.history.push(e);
  panel.selectContact("Boria");
  return { dom, logic, panel, root: panel._root };
}

const $ = (root, sel) => root.querySelector(sel);
const $$ = (root, sel) => [...root.querySelectorAll(sel)];

const PANEL_SRC = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "../src/arkadia_arkszept/arkszept_panel.js"), "utf8");

test("W31.6: karta 1:1 dg — meta NAD trescia, tresc czysta, info z czasem", async () => {
  storeMap.clear();
  const { root } = await fixture([
    { dir: "out", text: "hej-borio", ts: Date.now(), status: "delivered", counter: 3 },
    { dir: "in", text: "czesc-adal", ts: Date.now() },
    { dir: "info", text: "Cos poszlo nie tak", kind: "error", ts: Date.now() },
  ]);
  const rows = $$(root, ".hist .row");
  assert.equal(rows.length, 3, "trzy wpisy = trzy karty");
  const [out, inn, info] = rows;
  // meta NAD trescia (dg: msg.appendChild(meta); msg.appendChild(body))
  const outKids = [...out.children];
  assert.ok(outKids[0].classList.contains("meta"), "meta pierwsza w karcie (dg L3463)");
  assert.ok(outKids[1].classList.contains("bubble"), "tresc za meta (dg L3493)");
  // tresc czysta — meta nie zyje w bubble (stary model)
  const bub = out.querySelector(".bubble");
  assert.equal(bub.textContent, "hej-borio", "bubble = sama tresc (meta poza)");
  assert.ok(out.querySelector(".meta .msg-time"), "czas jako .msg-time w meta (dg L2780)");
  // info = karta transparent Z meta czasu (dg L3363 + 3464)
  assert.ok(info.classList.contains("info"), "info karta z klasa info");
  assert.ok(info.classList.contains("error"), "info kind=error na karcie");
  assert.ok(info.querySelector(".meta .msg-time"), "info MA czas w meta (dg)");
  assert.ok(info.querySelector(".bubble"), "info tresc w bubble");
  assert.ok(inn.classList.contains("in"), "przychodzaca = .row.in (msg-in)");
});

test("W31.6: countdown i del w META (dg L3418/L3428), nie w tresci", async () => {
  storeMap.clear();
  const { root } = await fixture([
    { dir: "out", text: "mc-count", ts: Date.now(), status: "delivered", counter: 7,
      expiresAt: Date.now() + 30_000 },
  ]);
  const row = $(root, ".hist .row");
  assert.ok(row.querySelector(".meta .msg-countdown"), "countdown w meta (dg)");
  assert.ok(!row.querySelector(".bubble .msg-countdown"), "countdown NIE w tresci");
  assert.ok(row.querySelector(".meta .msg-del"), "akcja kasowania w meta (dg)");
  assert.ok(!row.querySelector(".bubble .msg-del"), "del NIE w tresci");
});

test("W31.6: confirm kasowania ZAMIAST tresci (dg L3493-3540)", async () => {
  storeMap.clear();
  const { dom, root } = await fixture([
    { dir: "out", text: "do-kasacji", ts: Date.now(), status: "delivered", counter: 7 },
  ]);
  const row = $(root, ".hist .row");
  row.querySelector(".msg-del").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  // klik robi renderHistory — hist jest przebudowany, pobierz wiersz na nowo
  const row2 = $(root, ".hist .row");
  assert.ok(row2.querySelector(".msg-confirm"), "confirm w karcie");
  assert.ok(!row2.querySelector(".bubble"), "tresc zastapiona confirmmem (dg: row zamiast body)");
  assert.ok(row2.querySelector(".meta"), "meta zostaje nad confirmmem");
  const cancel = [...row2.querySelectorAll(".msg-confirm button")].find((b) => b.textContent === "Anuluj");
  cancel.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  assert.ok($(root, ".hist .row").querySelector(".bubble"), "po Anuluj tresc wraca");
});

test("W31.6: CSS — karta 12px/surface/surface-2/transparent (dg L2773-2778)", () => {
  assert.match(PANEL_SRC, /\.row \{[^}]*border-radius:\s*12px/, "karta radius 12px");
  assert.match(PANEL_SRC, /\.row \{[^}]*margin-bottom:\s*10px/, "margin-bottom 0.6rem=10px");
  assert.match(PANEL_SRC, /\.row \{[^}]*padding:\s*6px 10px/, "padding 0.4rem 0.6rem");
  assert.match(PANEL_SRC, /\.row \{[^}]*border:\s*1px solid var\(--arkszept-border\)/, "border 1px");
  assert.match(PANEL_SRC, /\.row \{[^}]*background:\s*var\(--arkszept-surface\)/, "wlasna = surface (msg-own)");
  assert.match(PANEL_SRC, /\.row\.in\s*\{[^}]*background:\s*var\(--arkszept-surface-2\)/, "przychodzaca = surface-2 (msg-in)");
  assert.match(PANEL_SRC, /\.row\.info\s*\{[^}]*background:\s*transparent/, "info transparent (msg-info)");
  assert.ok(!/\.row\.out\s*\{[^}]*justify-content/.test(PANEL_SRC),
    "koniec dymkow lewo/prawo (dg nie wyrownuje)");
});

test("W31.6: CSS — body 13px/1.45/anywhere + meta flex baseline (dg L2779-2786)", () => {
  assert.match(PANEL_SRC, /\.bubble\s*\{[^}]*font-size:\s*13px/, "tresc 13px (msg-body)");
  assert.match(PANEL_SRC, /\.bubble\s*\{[^}]*line-height:\s*1\.45/, "line-height 1.45");
  assert.match(PANEL_SRC, /\.bubble\s*\{[^}]*overflow-wrap:\s*anywhere/, "overflow-wrap anywhere");
  assert.match(PANEL_SRC, /\.meta\s*\{[^}]*display:\s*flex[^}]*align-items:\s*baseline/, "meta flex baseline");
  assert.match(PANEL_SRC, /\.meta\s*\{[^}]*gap:\s*8px/, "meta gap 0.5rem=8px");
  assert.match(PANEL_SRC, /\.msg-time\s*\{[^}]*font-size:\s*11px/, "czas 11px dim");
  assert.match(PANEL_SRC, /\.dir-out\s*\{[^}]*color:\s*var\(--arkszept-accent\)[^}]*font-size:\s*12px/, "Ty = accent 12px");
  assert.match(PANEL_SRC, /\.msg-failed-mark\s*\{[^}]*background:\s*var\(--arkszept-bg\)/, "chip bledu na tle bg (dg L2785)");
  assert.match(PANEL_SRC, /\.msg-plain-mark\s*\{[^}]*color:\s*var\(--arkszept-accent\)/, "(jawnie) = c-info accent");
});

test("W31.6: CSS — timed na karcie, countdown/del/react/mc 1:1 dg", () => {
  assert.match(PANEL_SRC, /\.row\.msg-timed\s*\{[^}]*dashed/, "przerywana ramka na karcie (dg L2866)");
  assert.match(PANEL_SRC, /\.row\.msg-timed\s*\{[^}]*cursor:\s*pointer/, "karta timed klikalna");
  assert.match(PANEL_SRC, /\.msg-countdown\s*\{[^}]*color:\s*var\(--arkszept-accent\)/, "countdown accent (dg L2870)");
  assert.ok(!/\.msg-countdown\s*\{[^}]*display:\s*block/.test(PANEL_SRC),
    "countdown inline w meta (nie blok pod trescia)");
  assert.match(PANEL_SRC, /\.msg-del\s*\{[^}]*margin-left:\s*auto/, "del odsuniety w prawo meta (dg L2883)");
  assert.match(PANEL_SRC, /\.react-btn\s*\{[^}]*font-size:\s*11px[^}]*min-height:\s*20px/, "react-btn 11px/20px (dg L2696)");
  assert.match(PANEL_SRC, /\.reaction\s*\{[^}]*background:\s*var\(--arkszept-surface-2\)[^}]*border-radius:\s*0\.6rem/,
    "reakcja = pigulka surface-2 radius 0.6rem (dg L2699)");
  assert.match(PANEL_SRC, /\.mc-head\s*\{[^}]*align-items:\s*baseline/, "mc agregat baseline (dg L2667)");
  assert.match(PANEL_SRC, /\.mc-leg\s*\{[^}]*padding-left:\s*8px/, "wiersz nogi z wcieciem 0.5rem (dg L2669)");
});
