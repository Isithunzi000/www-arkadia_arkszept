// Fala W30: skin 1:1 z dargoth — tokeny UI-v2 (dg ARKSZEPT_TOKENS
// L2494-2503 + ARKSZEPT_CSS_VARS L2556-2566), font dziedziczony (dg:
// font-family:inherit, monospace WYLACZNIE dla kodu SAS), ikony obrys
// 1.5 (dg UI-v2 par. 6), stopka wersji 1:1 dg L7957-7959
// ("v" + VERSION + " | " + BUILD_DATE). Wersja plynie shimem
// (__arkszept_shim.version/buildDate, arkszept.js) do main.js do panelu.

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
  dom.window.ResizeObserver = class {
    constructor(cb) { this.cb = cb; }
    observe(el) { this.el = el; this.cb([{ target: el }], this); }
  };
  return dom;
}

async function fixture(panelOpts = {}) {
  const dom = makeDom(800);
  const logic = makeLogic("adal");
  await logic.addContact("Boria", "borii", "borii");
  const panel = createArkszeptPanel({ logic, doc: dom.window.document, ...panelOpts });
  panel.open();
  const style = panel._root.querySelector("style");
  return { dom, logic, panel, root: panel._root, css: style ? style.textContent : "" };
}

test("W30: tokeny dg zdefiniowane w CSS panelu (ARKSZEPT_CSS_VARS 1:1)", async () => {
  const { css } = await fixture();
  const tokens = {
    "--arkszept-bg": "#14161a",
    "--arkszept-surface": "#1d2026",
    "--arkszept-surface-2": "#232730",
    "--arkszept-text": "#e6e8ec",
    "--arkszept-text-dim": "#9aa0ab",
    "--arkszept-accent": "#d99a4e",
    "--arkszept-ok": "#6fbf73",
    "--arkszept-danger": "#d9534f",
    "--arkszept-border": "#2c313a",
  };
  for (const [k, v] of Object.entries(tokens)) {
    assert.ok(css.includes(k + ":" + v), `token ${k}:${v} w CSS (dg L2556-2566)`);
  }
});

test("W30: stara fioletowa skorka wyeliminowana z CSS chrome", async () => {
  const { css } = await fixture();
  assert.ok(!css.includes("#7c5cff"), "fiolet #7c5cff precz z chrome (accent = amber)");
  assert.ok(!css.includes("#d95f76"), "roz #d95f76 precz (danger = dg token)");
  assert.ok(!/#[0-9a-f]{6}/i.test(css.match(/\.pill-plain\s*\{[^}]*\}/)?.[0] || ""), "pill-plain bez surowego heksa");
});

test("W30: .wrap dziedzczy font (zero monospace w font shorthand)", async () => {
  const { css } = await fixture();
  const wrapRule = css.match(/\.wrap\s*\{[^}]*\}/)?.[0] || "";
  assert.ok(!/monospace/.test(wrapRule), ".wrap bez monospace (dg: inherit)");
  // monospace wylacznie dla kodu SAS (dg .arkszept-sas L2804) oraz dla
  // surowych ramek w dzienniku (.log-payload) — tekst kodowy drutu 1:1
  // jak w dg (.arkszept-log-payload L3064), bez tego O/0 i I/1 sa
  // nierozroznialne w zwyklej czcionce UI.
  const MONO_ALLOW = [/sas/, /log-payload/];
  const monoRules = [...css.matchAll(/[^{}]+\{[^{}]*monospace[^{}]*\}/g)].map(m => m[0]);
  for (const r of monoRules) {
    assert.ok(MONO_ALLOW.some((re) => re.test(r)),
      `monospace poza allowlista (${MONO_ALLOW.join(", ")}): ${r.trim().slice(0, 60)}`);
  }
});

test("W30: ikony obrys 1.5 (dg UI-v2 par. 6)", async () => {
  const { css, panel } = await fixture();
  // swIcon ustawia stroke-width na SVG — po W30 ma byc 1.5
  const anySvg = panel._root.querySelector("svg");
  assert.ok(anySvg, "jakies svg w panelu");
  assert.equal(anySvg.getAttribute("stroke-width"), "1.5", "stroke-width 1.5");
});

test("W30: stopka wersji 1:1 dg (vX.Y.Z | DD-MM-RRRR)", async () => {
  const { root } = await fixture({ version: "1.5.4", buildDate: "22-10-2026" });
  const foot = root.querySelector(".ver-foot");
  assert.ok(foot, "stopka .ver-foot istnieje");
  assert.equal(foot.textContent, "v1.5.4 | 22-10-2026", "tresc 1:1 dg L7959");
});

test("W30: stopka bez wersji = brak elementu (tryb e2e/inject)", async () => {
  const { root } = await fixture();
  assert.ok(!root.querySelector(".ver-foot"), "bez opts.version brak stopki");
});
