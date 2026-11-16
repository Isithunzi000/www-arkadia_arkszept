// Fala W13: audyt UI wzgledem dg HEAD —
// B1: filtr "Wszyscy na lokacji" (blad portu 1:1; dg L5062-5067: !== "player")
// K2: rozlacznosc podgladow VoS/IoS (dg L6369/6644/7135: otwarcie jednego
//     przerywa drugi)
// B3: Esc zamyka warstwy od wierzchu stosu (dg onRootKeydown L2236+);
//     kolejnosc K6: picker NAD podgladami (dg L2258-2262)
// B4: SAS — widok kodu bezpieczenstwa z kotwicy 4.0.2 (dg renderSasView
//     L3195 + onShieldClick jako toggle L3855-3879); luka portu W3
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { JSDOM } from "jsdom";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { createArkszeptPanel } from "../src/arkadia_arkszept/arkszept_panel.js";
import { sasFromFp8 } from "../src/arkadia_arkszept/wire.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC_PANEL = readFileSync(join(HERE, "../src/arkadia_arkszept/arkszept_panel.js"), "utf8");

const tick = () => new Promise((r) => setTimeout(r, 20));
const payloadOf = (cmd) => cmd.slice(cmd.lastIndexOf(" ") + 1);

async function waitFor(predicate, message) {
  for (let i = 0; i < 250; i++) {
    if (predicate()) return;
    await tick();
  }
  assert.ok(predicate(), message);
}

// --- B1: strażnik na filtr (pada na obecnym kodzie) ---
test("W13 B1: filtr lokacji — allowlist zamieniona na !== \"player\" (dg L5067)", () => {
  assert.ok(SRC_PANEL.includes('o.__category !== "player"'),
    "brak poprawnego filtra B1");
  assert.ok(!SRC_PANEL.includes('o.__category === "player" || o.__category === "team"'),
    "stara allowlist nadal obecna");
});

// --- harness (jak panel_image.test.mjs) ---
const bpf = { 0: 8, 1: 6, 2: 7, 3: 4 };
function makeFakeAudio(opts = {}) {
  return {
    started: 0,
    async start() { this.started += 1; },
    async stop() {
      const sr = 8000;
      const n = Math.round(((opts.durationMs ?? 1200) * sr) / 1000);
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
    async playPcm() {},
    async playWebm() {},
    async encodeOpusWebm() { throw new Error("brak opus w fake"); },
    async decodeAudioFile() { throw new Error("fake decode"); },
  };
}

function makeFakeIos(opts = {}) {
  return {
    async decodeImage() { return { rgba: new Uint8Array(4 * 8 * 8), width: 8, height: 8 }; },
    async encodeImage() { return new Uint8Array(opts.size ?? 40).fill(0xa5); },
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

const $ = (root, sel) => root.querySelector(sel);
const cleanups = new Set();

afterEach(() => {
  for (const cleanup of cleanups) cleanup();
  cleanups.clear();
});

async function setupPaired() {
  const domA = makeDom();
  const domB = makeDom();
  const audioA = makeFakeAudio();
  const audioB = makeFakeAudio();
  const iosA = makeFakeIos();
  const iosB = makeFakeIos();
  // main.js: deps.onEvent -> panel.handleEvent — forwarder przez ref,
  // bo panel powstaje po logice (D.onEvent lapany w konstruktorze)
  const refA = { panel: null };
  const refB = { panel: null };
  const A = makeLogic("adal", {
    audio: audioA,
    ios: iosA,
    onEvent: (t, p) => { if (refA.panel) refA.panel.handleEvent(t, p); },
  });
  const B = makeLogic("boria", {
    audio: audioB,
    ios: iosB,
    onEvent: (t, p) => { if (refB.panel) refB.panel.handleEvent(t, p); },
  });
  const panelA = createArkszeptPanel({ logic: A.logic, doc: domA.window.document });
  const panelB = createArkszeptPanel({ logic: B.logic, doc: domB.window.document });
  refA.panel = panelA; refB.panel = panelB;
  A.panel = panelA; B.panel = panelB;
  await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  await B.logic.addContact("Adal", "adala", "adalowa");
  await A.logic.pair("Boria");
  const offer = payloadOf(A.sent[A.sent.length - 1]);
  A.logic.onLine("Szepczesz do Boria: " + offer);
  B.logic.onLine("Adal szepcze do ciebie: " + offer);
  await waitFor(
    () => B.logic.getContact("Adal").history.some((e) => e.text === "Oferta parowania od Adal"),
    "oferta parowania zostala przetworzona przez B"
  );
  await B.logic.accept("Adal");
  const acc = payloadOf(B.sent[B.sent.length - 1]);
  B.logic.onLine("Szepczesz do Adal: " + acc);
  A.logic.onLine("Boria szepcze do ciebie: " + acc);
  await waitFor(
    () => A.logic.getContact("Boria").machine.state === "sparowany" &&
      B.logic.getContact("Adal").machine.state === "sparowany",
    "obie strony maja aktywna sesje"
  );
  panelA.open();
  panelA.selectContact("Boria");
  cleanups.add(() => {
    panelA.destroy();
    panelB.destroy();
    A.logic.destroy();
    B.logic.destroy();
    domA.window.close();
    domB.window.close();
  });
  return { A, B, panelA, domA };
}

// --- K2: rozlacznosc podgladow ---
test("W13 K2: start nagrywania VoS przerywa otwarty podglad IoS", async () => {
  const { A } = await setupPaired();
  const r = await A.logic.imageProcessFile("Boria", new Uint8Array(64).fill(1), "x.png");
  assert.equal(r.ok, true, "podglad IoS otwarty");
  assert.ok(A.logic.imagePreview(), "imagePreview istnieje");
  const rv = await A.logic.startVoice("Boria", ["Boria"]);
  assert.equal(rv.ok, true, "start nagrywania dozwolony");
  assert.equal(A.logic.imagePreview(), null, "K2: podglad IoS przerwany przez VoS");
});

test("W13 K2: otwarcie podgladu IoS przerywa podglad/nagrywanie VoS", async () => {
  const { A } = await setupPaired();
  const rv = await A.logic.startVoice("Boria", ["Boria"]);
  assert.equal(rv.ok, true);
  const rf = await A.logic.finishVoice();
  assert.equal(rf.ok, true, "podglad VoS po zatrzymaniu");
  assert.ok(A.logic.voicePreview(), "voicePreview istnieje");
  const r = await A.logic.imageProcessFile("Boria", new Uint8Array(64).fill(1), "x.png");
  assert.equal(r.ok, true, "podglad IoS otwarty");
  assert.equal(A.logic.voicePreview(), null, "K2: podglad VoS przerwany przez IoS");
});

// --- B4: SAS (widok kodu z kotwicy 4.0.2) ---
// W26-5 H: kanoniczna ścieżka dg (onShieldClick L3842-3873) = TARCZA;
// przycisk .sas-toggle portu W13 usunięty (dg renderPairZone L4018-4023 ma
// tylko tarczę+baner+menu)
test("W13 B4: klik w tarczę otwiera widok SAS z kodem fp8 (dg onShieldClick)", async () => {
  const { A, panelA } = await setupPaired();
  const c = A.logic.getContact("Boria");
  const shield = $(panelA._root, ".shield-btn");
  assert.ok(shield, "tarcza stanu w nagłówku");
  shield.click();
  await tick();
  const view = $(panelA._root, ".sasview");
  assert.ok(view, "widok SAS otwarty");
  const code = $(view, ".sas-code");
  assert.ok(code, "element kodu");
  assert.equal(code.textContent, sasFromFp8(c.machine.fp8), "kod = sasFromFp8(fp8)");
  assert.ok($(view, ".sas-cta"), "CTA Potwierdzam zgodnosc (niezweryfikowany)");
});

test("W13 B4: drugi klik w tarczę zamyka widok SAS (toggle, dg onShieldClick)", async () => {
  const { panelA } = await setupPaired();
  const shield = $(panelA._root, ".shield-btn");
  shield.click();
  await tick();
  assert.ok($(panelA._root, ".sasview"), "otwarty");
  $(panelA._root, ".shield-btn").click();
  await tick();
  assert.equal($(panelA._root, ".sasview"), null, "toggle: drugi klik zamyka");
});

// --- B3/K6: Esc zamyka warstwy od wierzchu stosu ---
function esc(dom) {
  dom.window.document.dispatchEvent(
    new dom.window.KeyboardEvent("keydown", { code: "Escape", bubbles: true }));
}

test("W13 B3: Esc zamyka widok SAS", async () => {
  const { panelA, domA } = await setupPaired();
  $(panelA._root, ".shield-btn").click();
  await tick();
  assert.ok($(panelA._root, ".sasview"));
  esc(domA);
  await tick();
  assert.equal($(panelA._root, ".sasview"), null, "Esc zamyka SAS");
});

test("W13 B3: Esc zamyka ustawienia i menu TTL", async () => {
  const { panelA, domA } = await setupPaired();
  // ustawienia
  const st = $(panelA._root, ".menu-btn");
  st.click();
  await tick();
  // otworz widok ustawien przez pozycje menu (szukamy przycisku Ustawienia)
  const items = [...panelA._root.querySelectorAll("button")];
  const ust = items.find((b) => b.textContent.includes("Ustawienia"));
  assert.ok(ust, "pozycja Ustawienia w menu");
  ust.click();
  await tick();
  // W31 (D4): ustawienia renderuja sie w strefie historii (jak Pomoc/TTL)
  assert.ok($(panelA._root, ".hist .settings"), "ustawienia otwarte");
  esc(domA);
  await tick();
  assert.equal($(panelA._root, ".hist .settings"), null, "Esc zamyka ustawienia");
  // TTL (W17): ⏱ otwiera widok presetów w strefie historii; Esc zamyka
  $(panelA._root, ".ttl-btn").click();
  await tick();
  assert.ok($(panelA._root, ".ttl-view"), "widok TTL otwarty");
  esc(domA);
  await tick();
  assert.equal($(panelA._root, ".ttl-view"), null, "Esc zamyka widok TTL");
});

// produkcyjna sciezka IoS: ukryty input .image-input -> handler panelu
// sam wywoluje renderAll po imageProcessFile (logika nie emituje zdarzenia
// na sukcesie — identycznie jak driveImageInput w panel_image.test.mjs)
async function driveImageInput(ctx, bytes, name, type) {
  const inp = $(ctx.panelA._root, ".image-input");
  assert.ok(inp, ".image-input w DOM kompozera");
  const f = new ctx.domA.window.File([new Uint8Array(bytes)], name, { type });
  f.arrayBuffer = async () => new Uint8Array(bytes).buffer;
  Object.defineProperty(inp, "files", { value: [f], configurable: true });
  inp.dispatchEvent(new ctx.domA.window.Event("change", { bubbles: true }));
  await tick();
  await tick();
}

test("W13 K6: Esc najpierw zamyka picker, dopiero potem podglad IoS", async () => {
  const { panelA, domA } = await setupPaired();
  await driveImageInput({ panelA, domA }, new Uint8Array(64).fill(1), "x.png", "image/png");
  assert.ok($(panelA._root, ".img-preview"), "podglad IoS otwarty");
  $(panelA._root, ".do-btn").click(); // picker NAD podgladem
  await tick();
  assert.ok($(panelA._root, ".picker"), "picker otwarty");
  assert.ok($(panelA._root, ".img-preview"), "podglad IoS nadal otwarty");
  esc(domA);
  await tick();
  assert.equal($(panelA._root, ".picker"), null, "K6: Esc zamyka PICKER");
  assert.ok($(panelA._root, ".img-preview"), "podglad IoS nietkniety");
  esc(domA);
  await tick();
  assert.equal($(panelA._root, ".img-preview"), null, "drugi Esc zamyka podglad");
});
