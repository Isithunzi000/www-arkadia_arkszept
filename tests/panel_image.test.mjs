// Fala W6-krok 3: panel obrazowy (arkszept_panel.js) — port rp 4.0.2:
// przycisk 🖼 w kompozerze z gate (powód + odliczanie cooldownu),
// picker pliku + paste ze schowka, podgląd (.img-preview: caption 100 B,
// toggle grayscale A3 z persistem per postać), miniatura .img-thumb
// w dymku, zoom overlay z KLONEM blob URL (audyt W9: otwarty podgląd
// zoomu przeżywa revoke oryginału przy sweep/wipe). Logika = W6.1/W6.2.
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { createArkszeptPanel } from "../src/arkadia_arkszept/arkszept_panel.js";

const tick = () => new Promise((r) => setTimeout(r, 20));
const payloadOf = (cmd) => cmd.slice(cmd.lastIndexOf(" ") + 1);

async function waitFor(condition, message) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail(message);
}

function makeFakeIos(opts = {}) {
  return {
    encodings: [],
    decoded: opts.decoded || { rgba: new Uint8Array(4 * 800 * 600), width: 800, height: 600 },
    async decodeImage(bytes) {
      if (opts.decodeThrows || (opts.decodeShouldThrow && opts.decodeShouldThrow(bytes))) {
        throw new Error("fake: nieznany format");
      }
      if (opts.decodeGate) await opts.decodeGate;
      return this.decoded;
    },
    async encodeImage(d, maxDim, quality, format, gray) {
      this.encodings.push({ maxDim, quality, format, gray });
      if (opts.encodeThrows) throw new Error("fake: blad enkodera");
      if (format === 3 && opts.avifGate) await opts.avifGate;
      const size = opts.sizes ? opts.sizes.shift() : (opts.size ?? 400);
      return new Uint8Array(size).fill(0xa5);
    },
    createImageUrl(bytes, format) {
      return "blob:fake-" + format + "-" + bytes.length;
    },
  };
}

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

// jsdom nie ma createObjectURL/revokeObjectURL — stub panelowy (klony
// blob URL zoomu i podglądu), z rejestrem do asercji revoke
function makeDom() {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://arkadia.local/" });
  const created = [];
  const revoked = [];
  let seq = 0;
  dom.window.URL.createObjectURL = (blob) => {
    const u = "blob:panel-" + (++seq);
    created.push({ url: u, size: blob && blob.size });
    return u;
  };
  dom.window.URL.revokeObjectURL = (u) => { revoked.push(String(u)); };
  dom.window.__blobCreated = created;
  dom.window.__blobRevoked = revoked;
  return dom;
}

const $ = (root, sel) => root.querySelector(sel);
const $$ = (root, sel) => [...root.querySelectorAll(sel)];

async function setupPaired(optsA = {}, optsB = {}) {
  const iosA = optsA.ios || makeFakeIos();
  const iosB = optsB.ios || makeFakeIos();
  const domA = makeDom();
  const domB = makeDom();
  const A = makeLogic("adal", null, { ios: iosA, ...(optsA.deps || {}) });
  const B = makeLogic("boria", null, { ios: iosB, ...(optsB.deps || {}) });
  const panelA = createArkszeptPanel({ logic: A.logic, doc: domA.window.document });
  const panelB = createArkszeptPanel({ logic: B.logic, doc: domB.window.document });
  A.panel = panelA; B.panel = panelB;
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
  await waitFor(
    () => A.logic.getContact("Boria").machine.session.active &&
      B.logic.getContact("Adal").machine.session.active,
    "obie strony muszą mieć aktywną sesję przed testem obrazu"
  );
  panelA.open();
  panelB.open();
  panelA.selectContact("Boria");
  panelB.selectContact("Adal");
  return { A, B, iosA, iosB, domA, domB, panelA, panelB };
}

const rootA = (x) => (x.panelA ? x.panelA._root : x.panel._root);

// procesowanie pliku przez ukryty input .image-input (jak W5.5 audio)
async function driveImageInput(ctx, bytes, name, type) {
  const inp = $(rootA(ctx), ".image-input");
  assert.ok(inp, ".image-input w DOM kompozera");
  assert.equal(inp.style.display, "none", "input pozostaje niewidoczny");
  const f = new ctx.domA.window.File([new Uint8Array(bytes)], name, { type });
  f.arrayBuffer = async () => new Uint8Array(bytes).buffer;
  Object.defineProperty(inp, "files", { value: [f], configurable: true });
  inp.dispatchEvent(new ctx.domA.window.Event("change", { bubbles: true }));
  await tick();
  await tick();
}

test("W6.3: gate 🖼 — sparowany enabled; brak caps bit2 i szyfrowanie OFF blokują z powodem", async () => {
  const dom = makeDom();
  const L = makeLogic("adal", null, { ios: makeFakeIos() });
  await L.logic.addContact("Boria", "borii", "borii");
  const panel = createArkszeptPanel({ logic: L.logic, doc: dom.window.document });
  panel.open();
  panel.selectContact("Boria");
  const img = $(panel._root, ".img-btn");
  assert.equal(img.disabled, true);
  assert.match(img.title, /sparuj najpierw/);
  const ctx = await setupPaired();
  const imgA = $(rootA(ctx), ".img-btn");
  assert.equal(imgA.disabled, false, "sparowany + caps 0x37 -> obraz aktywny");
  // W19 1:1 dg L7055 (renderIosButton): title "Wyślij obraz"
  assert.equal(imgA.title, "Wyślij obraz");
  ctx.A.logic.getContact("Boria").machine.peerCaps = 0x35; // 0x37 & ~0x02: AVIF bez bazowego IoS
  ctx.panelA.handleEvent("contacts", {});
  assert.equal(imgA.disabled, true);
  assert.match(imgA.title, /bez obrazów/);
  ctx.A.logic.getContact("Boria").machine.peerCaps = 0x37;
  ctx.A.logic.setEncryptOut("Boria", false);
  ctx.panelA.handleEvent("contacts", {});
  assert.equal(imgA.disabled, true);
  assert.match(imgA.title, /wymagają szyfrowania/);
});

test("W6.3: picker -> podgląd .img-preview (caption, gray A3, Wyślij/Anuluj)", async () => {
  const ctx = await setupPaired();
  await driveImageInput(ctx, [1, 2, 3], "f.png", "image/png");
  const pv = $(rootA(ctx), ".img-preview");
  assert.ok(pv, "blok podglądu po przetworzeniu pliku");
  assert.match($(rootA(ctx), ".img-preview h4").textContent, /Obraz — podgląd/);
  assert.ok($(rootA(ctx), ".img-caption"), "input caption");
  const info = pv.textContent;
  assert.match(info, /800×600/);
  assert.match(info, /AVIF/);
  const gray = $(rootA(ctx), ".img-gray");
  assert.ok(gray, "toggle grayscale A3");
  assert.equal(typeof gray.checked, "boolean");
  assert.equal(gray.title, "Zapisz preferencję skali szarości dla kolejnych obrazów");
  const btns = $$(rootA(ctx), ".img-preview .pbtn");
  assert.ok(btns.some((b) => b.textContent === "Wyślij"));
  assert.ok(btns.some((b) => b.textContent === "Anuluj"));
  // Anuluj zamyka podgląd
  btns.find((b) => b.textContent === "Anuluj").click();
  await tick();
  assert.equal($(rootA(ctx), ".img-preview"), null);
  assert.equal(ctx.A.logic.imagePreview(), null, "logika też porzuciła podgląd");
});

test("W6.3: paste obrazka do textarei otwiera podgląd (audio idzie dalej do głosu)", async () => {
  const ctx = await setupPaired();
  const ta = $(rootA(ctx), "textarea");
  const win = ctx.domA.window;
  const f = new win.File([new Uint8Array([9, 9])], "wklejka.png", { type: "image/png" });
  f.arrayBuffer = async () => new Uint8Array([9, 9]).buffer;
  const ev = new win.Event("paste", { bubbles: true });
  Object.defineProperty(ev, "clipboardData", { value: { files: [f] } });
  ta.dispatchEvent(ev);
  await tick();
  await tick();
  assert.ok($(rootA(ctx), ".img-preview"), "paste obrazu otwiera podgląd obrazu");
});

test("W6.3: caption >100 B — licznik czerwony, Wyślij disabled", async () => {
  const ctx = await setupPaired();
  await driveImageInput(ctx, [1, 2, 3], "f.png", "image/png");
  const input = $(rootA(ctx), ".img-caption");
  input.value = "x".repeat(101);
  input.dispatchEvent(new ctx.domA.window.Event("input", { bubbles: true }));
  await tick();
  const count = $(rootA(ctx), ".img-capcount");
  assert.match(count.textContent, /101\/100 B/);
  assert.equal(count.classList.contains("over"), true);
  const sendV = $$(rootA(ctx), ".img-preview .pbtn").find((b) => b.textContent === "Wyślij");
  assert.equal(sendV.disabled, true, "Wyślij zablokowane ponad 100 B");
  input.value = "krótko";
  input.dispatchEvent(new ctx.domA.window.Event("input", { bubbles: true }));
  await tick();
  assert.equal($(rootA(ctx), ".img-capcount").classList.contains("over"), false);
  assert.equal(sendV.disabled, false);
});

test("5.11: podpis na prowizorce nie odblokowuje Wyslij", async () => {
  let releaseFinal;
  const avifGate = new Promise((resolve) => { releaseFinal = resolve; });
  const ctx = await setupPaired({ ios: makeFakeIos({ avifGate }) });
  const pending = ctx.A.logic.imageProcessFile("Boria", new Uint8Array([1, 2, 3]), "f.png");
  try {
    await waitFor(
      () => ctx.A.logic.imagePreview() && ctx.A.logic.imagePreview().provisional,
      "prowizorka musi byc widoczna przed edycja podpisu",
    );
    ctx.panelA.handleEvent("processing");
    const send = $$(rootA(ctx), ".img-preview .pbtn").find((b) => b.textContent === "Wyślij");
    assert.ok(send);
    assert.equal(send.disabled, true, "prowizorka startuje z zablokowana wysylka");
    const input = $(rootA(ctx), ".img-caption");
    input.value = "podpis w trakcie";
    input.dispatchEvent(new ctx.domA.window.Event("input", { bubbles: true }));
    assert.equal(send.disabled, true, "sam podpis nie zdejmuje blokady finalu");
    assert.equal(ctx.A.logic.imageCanSend(), false);
  } finally {
    releaseFinal();
    await pending;
  }
  ctx.panelA.handleEvent("processing");
  const send = $$(rootA(ctx), ".img-preview .pbtn").find((b) => b.textContent === "Wyślij");
  assert.equal(send.disabled, false, "dopiero kompletny final odblokowuje wysylke");
});

test("5.11: odlaczone pole podpisu nie zmienia nowszego podgladu", async () => {
  const ctx = await setupPaired();
  await ctx.A.logic.imageProcessFile("Boria", new Uint8Array([1, 2, 3]), "pierwszy.png");
  ctx.panelA.handleEvent("processing");
  const detached = $(rootA(ctx), ".img-caption");
  assert.ok(detached);

  await ctx.A.logic.imageProcessFile("Boria", new Uint8Array([4, 5, 6]), "drugi.png");
  ctx.panelA.handleEvent("processing");
  assert.equal(ctx.A.logic.imagePreview().sourceName, "drugi.png");
  detached.value = "stary podpis";
  detached.dispatchEvent(new ctx.domA.window.Event("input", { bubbles: true }));
  assert.equal(ctx.A.logic.imagePreview().caption, "");
  assert.equal($(rootA(ctx), ".img-caption").value, "");
});

test("W6.3: toggle grayscale A3 — flips iosGray() z persistem per postać", async () => {
  const ctx = await setupPaired();
  await driveImageInput(ctx, [1, 2, 3], "f.png", "image/png");
  const gray = $(rootA(ctx), ".img-gray");
  const before = ctx.A.logic.iosGray();
  gray.checked = !before;
  gray.dispatchEvent(new ctx.domA.window.Event("change", { bubbles: true }));
  await tick();
  assert.equal(ctx.A.logic.iosGray(), !before, "klik przełączył iosGray()");
  const grayKey = [...ctx.A.storage.keys()].find((k) => k.endsWith("arkszept.v3.ios.gray"));
  assert.ok(grayKey, "klucz gray per postać w storage (z prefiksem postaci)");
  assert.equal(ctx.A.storage.get(grayKey), !before ? "1" : "0", "zapisana wartość");
  // re-render nie gubi stanu toggle'a
  ctx.panelA.handleEvent("history", { name: "Boria" });
  assert.equal($(rootA(ctx), ".img-gray").checked, !before);
});

test("W6.3: Wyślij -> drut -> dymek odbiorcy z miniaturą .img-thumb", async () => {
  const ctx = await setupPaired();
  await driveImageInput(ctx, [1, 2, 3], "f.png", "image/png");
  const input = $(rootA(ctx), ".img-caption");
  input.value = "zachodnia brama";
  input.dispatchEvent(new ctx.domA.window.Event("input", { bubbles: true }));
  await tick();
  const sentBefore = ctx.A.sent.length;
  $$(rootA(ctx), ".img-preview .pbtn").find((b) => b.textContent === "Wyślij").click();
  await waitFor(
    () => ctx.A.sent.length === sentBefore + 1,
    "ramka obrazu na drut; status: " + $(rootA(ctx), ".status").textContent
  );
  assert.equal(ctx.A.sent.length, sentBefore + 1, "ramka obrazu na drut");
  // odbiorca: dymek z miniaturą
  ctx.B.logic.onLine("Adal szepcze do ciebie: " + payloadOf(ctx.A.sent[ctx.A.sent.length - 1]));
  await waitFor(
    () => ctx.B.logic.getContact("Adal").history.some((entry) => entry.image),
    "obraz musi być w historii odbiorcy przed odświeżeniem panelu"
  );
  ctx.panelB.handleEvent("history", { name: "Adal" });
  const thumb = $(ctx.panelB._root, ".img-thumb");
  assert.ok(thumb, "miniatura .img-thumb w dymku odbiorcy");
  assert.equal(thumb.src, "blob:fake-3-400", "URL z cache logiki (lazy imageUrlFor)");
  assert.match(thumb.alt, /obraz \(800×600\) — zachodnia brama/);
  // nadawca po echu: też miniatura + podgląd zamknięty (re-render po history)
  ctx.A.logic.onLine("Szepczesz do Boria: " + payloadOf(ctx.A.sent[ctx.A.sent.length - 1]));
  await tick();
  ctx.panelA.handleEvent("history", { name: "Boria" });
  assert.ok($(rootA(ctx), ".img-thumb"), "miniatura po stronie nadawcy");
  assert.equal($(rootA(ctx), ".img-preview"), null, "podgląd zamknięty po wysyłce");
});

test("W6.3: zoom overlay z KLONEM blob URL — klon żyje po revoke oryginału, Zamknij zwalnia klon", async () => {
  const ctx = await setupPaired();
  await driveImageInput(ctx, [1, 2, 3], "f.png", "image/png");
  const sentBefore = ctx.A.sent.length;
  $$(rootA(ctx), ".img-preview .pbtn").find((b) => b.textContent === "Wyślij").click();
  await waitFor(
    () => ctx.A.sent.length === sentBefore + 1,
    "ramka obrazu dla zoomu; status: " + $(rootA(ctx), ".status").textContent
  );
  ctx.B.logic.onLine("Adal szepcze do ciebie: " + payloadOf(ctx.A.sent[ctx.A.sent.length - 1]));
  await waitFor(
    () => ctx.B.logic.getContact("Adal").history.some((entry) => entry.image),
    "obraz dla zoomu musi być w historii odbiorcy"
  );
  ctx.panelB.handleEvent("history", { name: "Adal" });
  const entry = ctx.B.logic.getContact("Adal").history.filter((e) => e.image).at(-1);
  const orig = ctx.B.logic.imageUrlFor(entry);
  const thumb = $(ctx.panelB._root, ".img-thumb");
  thumb.click();
  await tick();
  const ov = $(ctx.panelB._root, ".img-zoom");
  assert.ok(ov, "overlay zoomu otwarty");
  const zimg = $(ov, "img");
  assert.ok(zimg.src.startsWith("blob:panel-"), "podgląd zoomu = KLON (URL panelowy, nie logiczny)");
  assert.notEqual(zimg.src, orig, "klon ≠ oryginalny URL wpisu");
  assert.equal(ctx.domB.window.__blobCreated.length, 1, "dokładnie jeden klon");
  // audyt W9: revoke oryginału (sweep/wipe po stronie logiki) NIE niszczy zoomu
  ctx.B.logic.revokeImageUrl(entry);
  assert.equal(zimg.src.startsWith("blob:panel-"), true, "klon wciąż ustawiony po revoke oryginału");
  // W19 1:1 dg iosOpenOverlay L7393-7413: klik w dowolne miejsce zamyka
  // (bez przycisku "Zamknij"); klik zwalnia klon
  ov.click();
  await tick();
  assert.equal($(ctx.panelB._root, ".img-zoom"), null, "overlay zamknięty");
  assert.ok(
    ctx.domB.window.__blobRevoked.includes(zimg.src),
    "klon zwolniony revokeObjectURL przy zamknięciu"
  );
});


test("5.12: Anuluj i nowy obraz uzywaja wlasnych adresow", async () => {
  const ctx = await setupPaired();
  await ctx.A.logic.imageProcessFile("Boria", new Uint8Array([1, 2, 3]), "pierwszy.png");
  ctx.panelA.handleEvent("processing");
  const firstUrl = $(rootA(ctx), ".img-pv").src;
  $$(rootA(ctx), ".img-preview .pbtn").find((b) => b.textContent === "Anuluj").click();
  assert.equal(ctx.domA.window.__blobRevoked.filter((url) => url === firstUrl).length, 1);

  await ctx.A.logic.imageProcessFile("Boria", new Uint8Array([4, 5, 6]), "drugi.png");
  ctx.panelA.handleEvent("processing");
  const secondUrl = $(rootA(ctx), ".img-pv").src;
  assert.notEqual(secondUrl, firstUrl);
  assert.equal(ctx.domA.window.__blobRevoked.filter((url) => url === firstUrl).length, 1);
  assert.equal(ctx.domA.window.__blobRevoked.includes(secondUrl), false);
});

test("5.12: nowy pick zachowuje poprzedni adres do publikacji finalu", async () => {
  let releaseDecode;
  const decodeGate = new Promise((resolve) => { releaseDecode = resolve; });
  const ctx = await setupPaired({ ios: makeFakeIos({ decodeGate }) });
  // Pierwszy obraz musi powstac bez blokady; blokada dotyczy dopiero drugiego picku.
  const ios = ctx.iosA;
  const gatedDecode = ios.decodeImage;
  ios.decodeImage = async function () {
    return { rgba: new Uint8Array(4 * 800 * 600), width: 800, height: 600 };
  };
  await ctx.A.logic.imageProcessFile("Boria", new Uint8Array([1, 2, 3]), "pierwszy.png");
  ctx.panelA.handleEvent("processing");
  const firstUrl = $(rootA(ctx), ".img-pv").src;
  ios.decodeImage = gatedDecode;

  const pending = ctx.A.logic.imageProcessFile("Boria", new Uint8Array([4, 5, 6]), "drugi.png");
  try {
    ctx.panelA.handleEvent("processing");
    assert.equal($(rootA(ctx), ".img-pv").src, firstUrl, "stary obraz zostaje do publikacji nowego finalu");
    assert.equal(ctx.domA.window.__blobRevoked.filter((url) => url === firstUrl).length, 0,
      "aktywny adres nie moze byc zwolniony podczas dekodowania");
  } finally {
    releaseDecode();
    await pending;
  }
  ctx.panelA.handleEvent("processing");
  assert.notEqual($(rootA(ctx), ".img-pv").src, firstUrl);
  assert.equal(ctx.domA.window.__blobRevoked.filter((url) => url === firstUrl).length, 1);
});

test("5.12: pozne zdarzenie starego obrazu zwalnia tylko jego adres", async () => {
  const ctx = await setupPaired();
  await ctx.A.logic.imageProcessFile("Boria", new Uint8Array([1, 2, 3]), "pierwszy.png");
  ctx.panelA.handleEvent("processing");
  const oldImage = $(rootA(ctx), ".img-pv");
  const firstUrl = oldImage.src;

  await ctx.A.logic.imageProcessFile("Boria", new Uint8Array([4, 5, 6]), "drugi.png");
  oldImage.dispatchEvent(new ctx.domA.window.Event("load"));
  assert.equal(ctx.domA.window.__blobRevoked.filter((url) => url === firstUrl).length, 1);
  ctx.panelA.handleEvent("processing");
  const secondUrl = $(rootA(ctx), ".img-pv").src;
  assert.notEqual(secondUrl, firstUrl);
  assert.equal(ctx.domA.window.__blobRevoked.includes(secondUrl), false);
});

test("5.12: adres utracony podczas tworzenia jest odwolywany lokalnie", async () => {
  const ctx = await setupPaired();
  await ctx.A.logic.imageProcessFile("Boria", new Uint8Array([1, 2, 3]), "obraz.png");
  const create = ctx.domA.window.URL.createObjectURL;
  let createdUrl = null;
  ctx.domA.window.URL.createObjectURL = (blob) => {
    createdUrl = create(blob);
    ctx.A.logic.imageAbort();
    return createdUrl;
  };
  ctx.panelA.handleEvent("processing");
  assert.ok(createdUrl);
  assert.equal(ctx.A.logic.imagePreview(), null);
  assert.equal(ctx.domA.window.__blobRevoked.filter((url) => url === createdUrl).length, 1);
  assert.equal($(rootA(ctx), ".img-pv"), null, "nieaktualny adres nie trafia do elementu");
});

test("audio lifecycle: close/reopen zachowuje podglad IoS", async () => {
  const { A, panelA } = await setupPaired();
  const result = await A.logic.imageProcessFile("Boria", new Uint8Array(64).fill(1), "x.png");
  assert.equal(result.ok, true);
  panelA.handleEvent("history", { name: "Boria" });
  assert.ok($(rootA(A), ".img-preview"));
  panelA.close();
  panelA.open();
  assert.ok(A.logic.imagePreview());
  assert.ok($(rootA(A), ".img-preview"));
});


test("Parytet: błędny pick nie nadpisuje źródła przywróconego obrazu", async () => {
  const ios = makeFakeIos({ decodeShouldThrow: (bytes) => bytes[0] === 9 });
  const ctx = await setupPaired({ ios });
  const oldBytes = new Uint8Array([1, 2, 3]);
  await driveImageInput(ctx, oldBytes, "stary.png", "image/png");
  assert.equal(ctx.A.logic.imagePreview().sourceName, "stary.png");

  await driveImageInput(ctx, [9, 9, 9], "bledny.png", "image/png");
  assert.equal(ctx.A.logic.imagePreview().sourceName, "stary.png");

  const original = ctx.A.logic.imageProcessFile;
  let rescaleCall = null;
  ctx.A.logic.imageProcessFile = async (...args) => {
    rescaleCall = args;
    return original(...args);
  };
  const gray = $(rootA(ctx), ".img-gray");
  gray.checked = !gray.checked;
  gray.dispatchEvent(new ctx.domA.window.Event("change", { bubbles: true }));
  await waitFor(() => rescaleCall !== null, "przełącznik szarości nie rozpoczął przeliczenia");
  await waitFor(() => !gray.disabled, "przeliczenie szarości nie zakończyło się");
  assert.deepEqual(rescaleCall[1], oldBytes, "przeliczenie musi używać bajtów starego finalu");
  assert.equal(rescaleCall[2], "stary.png");
  assert.equal(rescaleCall[3].rescale, true);
});

test("Parytet: widok ustawień zamyka sukces obrazu, a błąd go zachowuje", async () => {
  const ios = makeFakeIos({ decodeShouldThrow: (bytes) => bytes[0] === 9 });
  const ctx = await setupPaired({ ios });
  $(rootA(ctx), ".gear-btn").click();
  assert.ok($(rootA(ctx), ".hist .settings"));

  await driveImageInput(ctx, [9], "bledny.png", "image/png");
  assert.ok($(rootA(ctx), ".hist .settings"), "błąd nie może zamykać widoku ustawień");

  await driveImageInput(ctx, [1], "dobry.png", "image/png");
  assert.equal($(rootA(ctx), ".hist .settings"), null, "sukces publikuje podgląd w rozmowie");
  assert.ok($(rootA(ctx), ".img-preview"));
});
