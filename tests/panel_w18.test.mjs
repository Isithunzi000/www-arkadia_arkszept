// Fala W18: port 1:1 z dargoth HEAD —
// B2: historyWrap "nowe poniżej" (dg L2754 CSS, L7762-7775 DOM,
//     L3617-3627 renderNewBelow, L8032-8036 click, L3719-3734 scroll)
// emoji: picker z EMOJI_SECTIONS (kuratorskie sekcje + polskie nazwy,
//     dg renderEmojiPanel L6903-6986; www mialo lokalna krotka liste)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from "jsdom";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { createArkszeptPanel } from "../src/arkadia_arkszept/arkszept_panel.js";
import { EMOJI_ALL, EMOJI_SECTIONS } from "../src/arkadia_arkszept/emoji.js";

const tick = () => new Promise((r) => setTimeout(r, 20));
const payloadOf = (cmd) => cmd.slice(cmd.lastIndexOf(" ") + 1);

function makeFakeAudio() {
  const bpf = { 0: 8, 1: 6, 2: 7, 3: 4 };
  return {
    async start() {}, async stop() {
      const sr = 8000; const n = Math.round(1.2 * sr);
      const pcm = new Int16Array(n);
      for (let i = 0; i < n; i++) pcm[i] = Math.round(8000 * Math.sin((2 * Math.PI * 440 * i) / sr));
      return { pcm, sampleRate: sr, webm: null };
    },
    async encodeCodec2(pcm, codecId) {
      const frame = codecId === 2 ? 320 : 160;
      const out = new Uint8Array(Math.floor(pcm.length / frame) * bpf[codecId]);
      for (let i = 0; i < out.length; i++) out[i] = (i * 7 + codecId) & 0xff;
      return out;
    },
    async decodeCodec2(bits, codecId) {
      const frame = codecId === 2 ? 320 : 160;
      return new Int16Array(frame * Math.floor(bits.length / bpf[codecId]));
    },
    async playPcm() {}, async playWebm() {},
    async encodeOpusWebm() { throw new Error("brak opus w fake"); },
    async decodeAudioFile() { throw new Error("fake decode"); },
  };
}

function makeFakeIos() {
  return {
    async decodeImage() { return { rgba: new Uint8Array(4 * 8 * 8), width: 8, height: 8 }; },
    async encodeImage() { return new Uint8Array(40).fill(0xa5); },
    createImageUrl(bytes, format) { return "blob:fake-" + format + "-" + bytes.length; },
  };
}

function makeLogic(charName, opts = {}) {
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
    onEvent: () => {},
    ...opts,
  });
  logic.init();
  return { logic, storage, sent };
}

function makeDom() {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://arkadia.local/" });
  let seq = 0;
  dom.window.URL.createObjectURL = (blob) => "blob:panel-" + (++seq) + "-" + (blob && blob.size);
  dom.window.URL.revokeObjectURL = () => {};
  return dom;
}

async function setupPaired() {
  const domA = makeDom();
  const domB = makeDom();
  // panel czyta globalne localStorage (swiat przegladarki); w jsdom
  // przepinamy na magazyn domeny testowej
  globalThis.localStorage = domA.window.localStorage;
  const refA = { panel: null };
  const refB = { panel: null };
  const A = makeLogic("adal", {
    audio: makeFakeAudio(), ios: makeFakeIos(),
    onEvent: (t, p) => { if (refA.panel) refA.panel.handleEvent(t, p); },
  });
  const B = makeLogic("boria", {
    audio: makeFakeAudio(), ios: makeFakeIos(),
    onEvent: (t, p) => { if (refB.panel) refB.panel.handleEvent(t, p); },
  });
  const panelA = createArkszeptPanel({ logic: A.logic, doc: domA.window.document });
  refA.panel = panelA;
  A.panel = panelA;
  await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  await B.logic.addContact("Adal", "adala", "adalowa");
  await A.logic.pair("Boria");
  const offer = payloadOf(A.sent[A.sent.length - 1]);
  A.logic.onLine("Szepczesz do Boria: " + offer);
  B.logic.onLine("Adal szepcze do ciebie: " + offer);
  await tick();
  await B.logic.accept("Adal");
  const acc = payloadOf(B.sent[B.sent.length - 1]);
  B.logic.onLine("Szepczesz do Adal: " + acc);
  A.logic.onLine("Boria szepcze do ciebie: " + acc);
  await tick();
  panelA.open();
  panelA.selectContact("Boria");
  const emojiHost = panelA._root.querySelector(".emoji-host");
  const emojiButton = panelA._root.querySelector(".emoji-btn");
  emojiHost.getBoundingClientRect = () => ({ left: 0, top: 0, bottom: 600, width: 360 });
  emojiButton.getBoundingClientRect = () => ({ left: 100, top: 500, bottom: 528 });
  return { A, B, panelA, domA };
}

// stub layoutu: jsdom nie liczy scrollHeight — ustawiamy recznie
function stubScroll(root, { scrollHeight = 1000, clientHeight = 200, scrollTop = 0 } = {}) {
  const hist = root.querySelector(".hist");
  Object.defineProperty(hist, "scrollHeight", { value: scrollHeight, configurable: true });
  Object.defineProperty(hist, "clientHeight", { value: clientHeight, configurable: true });
  hist.scrollTop = scrollTop;
  return hist;
}

// --- B2: DOM historyWrap + pill "nowe poniżej" ---
test("W18 B2: .hist-wrap kotwiczy .hist i pill .newbelow (dg L7762-7775)", async () => {
  const { panelA } = await setupPaired();
  const root = panelA._root;
  const wrap = root.querySelector(".hist-wrap");
  assert.ok(wrap, "B2: .hist-wrap istnieje (dg arkszept-history-wrap)");
  assert.ok(wrap.querySelector(".hist"), "B2: .hist wewnątrz wrap");
  const pill = wrap.querySelector(".newbelow");
  assert.ok(pill, "B2: pill .newbelow istnieje");
  assert.match(pill.textContent, /nowe poniżej/, 'B2: etykieta "nowe poniżej" (dg L7768)');
  assert.ok(pill.querySelector(".newbelow-count"), "B2: licznik .newbelow-count");
});

test("W18 B2: unseen + odjazd od dołu = pill z licznikiem (dg L3623)", async () => {
  const { A, panelA } = await setupPaired();
  const root = panelA._root;
  const hist = stubScroll(root, { scrollHeight: 1000, clientHeight: 200, scrollTop: 0 });
  assert.ok(hist.scrollHeight - hist.scrollTop - hist.clientHeight > 48, "fixture: nie przy dole");
  A.logic.getContact("Boria").unseenCount = 3;
  panelA.handleEvent("history", { name: "Boria" });
  await tick();
  const pill = root.querySelector(".newbelow");
  assert.ok(pill, "B2: pill w DOM");
  assert.equal(pill.style.display, "inline-flex", "B2: pill widoczny");
  assert.equal(pill.querySelector(".newbelow-count").textContent, "3", "B2: licznik = unseen");
});

test("W18 B2: klik w pill scrolluje na dół i zeruje unseen (dg L8032-8036)", async () => {
  const { A, panelA } = await setupPaired();
  const root = panelA._root;
  stubScroll(root, { scrollHeight: 1000, clientHeight: 200, scrollTop: 0 });
  A.logic.getContact("Boria").unseenCount = 2;
  panelA.handleEvent("history", { name: "Boria" });
  await tick();
  const pill = root.querySelector(".newbelow");
  assert.equal(pill.style.display, "inline-flex");
  pill.click();
  await tick();
  const hist = root.querySelector(".hist");
  assert.equal(hist.scrollTop, hist.scrollHeight, "B2: scroll na dół po kliku");
  assert.equal(A.logic.getContact("Boria").unseenCount, 0, "B2: unseen wyzerowane");
  assert.equal(pill.style.display, "none", "B2: pill schowany po zejściu na dół");
});

test("W18 B2: widok modalny (TTL) chowa pill (dg historyModalOpen L3737)", async () => {
  const { A, panelA } = await setupPaired();
  const root = panelA._root;
  stubScroll(root, { scrollHeight: 1000, clientHeight: 200, scrollTop: 0 });
  A.logic.getContact("Boria").unseenCount = 2;
  panelA.handleEvent("history", { name: "Boria" });
  await tick();
  const pill = root.querySelector(".newbelow");
  assert.equal(pill.style.display, "inline-flex");
  root.querySelector(".ttl-btn").click(); // otwiera widok TTL
  await tick();
  assert.equal(pill.style.display, "none", "B2: pill schowany przy widoku TTL");
});

// --- emoji: sekcje z EMOJI_SECTIONS ---
test("W18 emoji: picker renderuje sekcje EMOJI_SECTIONS z nagłówkami", async () => {
  const { panelA } = await setupPaired();
  const root = panelA._root;
  root.querySelector(".emoji-btn").click();
  await tick();
  const panel = root.querySelector(".emoji-panel");
  assert.ok(panel, "picker otwarty");
  const heads = [...panel.querySelectorAll(".emoji-head")].map((h) => h.textContent);
  for (const s of EMOJI_SECTIONS) {
    assert.ok(heads.includes(s.name), `sekcja "${s.name}" w pickrze`);
  }
  const items = panel.querySelectorAll(".emoji-item");
  assert.equal(items.length, EMOJI_ALL.length, "wszystkie emoji z sekcji (bez recent)");
});

test("W18 emoji: wyszukiwarka po polskiej nazwie z kuratorskiego zestawu", async () => {
  const { panelA } = await setupPaired();
  const root = panelA._root;
  root.querySelector(".emoji-btn").click();
  await tick();
  const panel = root.querySelector(".emoji-panel");
  const search = panel.querySelector(".emoji-search");
  search.value = "puszczenie";
  search.dispatchEvent(new panel.ownerDocument.defaultView.Event("input", { bubbles: true }));
  await tick();
  const items = [...panel.querySelectorAll(".emoji-item")];
  assert.equal(items.length, 1, "dokładnie 1 trafienie");
  assert.equal(items[0].textContent, "😉", "puszczenie oka = 😉");
});

test("W18 emoji: recent persist po kluczu dargoth (arkszept.emoji_recent, max 16)", async () => {
  const { panelA, domA } = await setupPaired();
  const root = panelA._root;
  root.querySelector(".emoji-btn").click();
  await tick();
  const panel = root.querySelector(".emoji-panel");
  // wstaw pierwszy element z zestawu
  panel.querySelector(".emoji-item").click();
  await tick();
  const raw = domA.window.localStorage.getItem("arkszept.emoji_recent");
  assert.ok(raw, "recent zapisany pod kluczem dg");
  const list = JSON.parse(raw);
  assert.equal(list[0], EMOJI_ALL[0].ch, "ostatnio użyte na początku");
});
