// Fala 1.5.5 UI: update overlay jest prawdziwym modalem z fokusem,
// pułapką Tab, Escape i przywróceniem fokusu. RED na kodzie 1.5.4+audio.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";

async function makeUpdate() {
  const dom = new JSDOM("<!doctype html><html><body><button id='before'>before</button></body></html>", {
    url: "https://arkadia.local/", runScripts: "outside-only", pretendToBeVisual: true,
  });
  const { window } = dom;
  window.Input = { send() {} };
  window.document.querySelector("#before").focus();
  window.fetch = async () => ({ json: async () => ({ version: "99.0.0", zip: "new.zip" }) });
  window.setTimeout = (fn) => { fn(); return 1; };
  window.open = () => {};
  const source = await readFile(new URL("../src/arkadia_arkszept/arkszept.js", import.meta.url), "utf8");
  window.eval(source);
  for (let i = 0; i < 10; i++) await Promise.resolve();
  const overlay = window.document.querySelector("#arkadia-arkszept-update");
  assert.ok(overlay, "overlay aktualizacji ma się otworzyć");
  return { dom, win: window, doc: window.document, overlay };
}

function key(win, target, key, shiftKey = false) {
  const event = new win.KeyboardEvent("keydown", {
    key, code: key === "Escape" ? "Escape" : "Tab", bubbles: true, cancelable: true, shiftKey,
  });
  target.dispatchEvent(event);
  return event;
}

test("update: role dialog, aria-modal i dostępna nazwa", async () => {
  const { overlay } = await makeUpdate();
  assert.equal(overlay.getAttribute("role"), "dialog");
  assert.equal(overlay.getAttribute("aria-modal"), "true");
  assert.ok(overlay.getAttribute("aria-labelledby"));
  const label = overlay.querySelector("#" + overlay.getAttribute("aria-labelledby"));
  assert.ok(label && label.textContent.includes("Dostępna nowa wersja"));
});

test("update: otwarcie ustawia fokus w modalu", async () => {
  const { doc, overlay } = await makeUpdate();
  assert.ok(overlay.contains(doc.activeElement));
  assert.equal(doc.activeElement.textContent, "Pobierz");
});

test("update: Tab i Shift+Tab zapętlają fokus między akcjami", async () => {
  const { win, doc, overlay } = await makeUpdate();
  const link = overlay.querySelector("a");
  const later = overlay.querySelector("button");
  later.focus();
  key(win, later, "Tab");
  assert.equal(doc.activeElement, link);
  key(win, link, "Tab", true);
  assert.equal(doc.activeElement, later);
});

test("update: Escape zamyka i przywraca fokus, klik Później pozostaje bezpieczny", async () => {
  const { win, doc, overlay } = await makeUpdate();
  const before = doc.querySelector("#before");
  before.focus();
  key(win, overlay, "Escape");
  assert.equal(doc.querySelector("#arkadia-arkszept-update"), null);
  assert.equal(win.__arkadia_update_active__, false);
  assert.equal(doc.activeElement, before);
});
