// W6.6: twin produkcyjnego adaptera obrazow www na syntetycznym
// canvas/bitmap w node — scenariusz 1:1 z
// tests/arkszept-ios-prod-adapter.test.mjs po stronie Dargotha (4 testy).
// Dotychczasowe testy IoS wstrzykiwaly fake adapter (makeFakeIos), wiec
// produkcyjny tor byl nieobjety:
// - decodeImage: Blob -> createImageBitmap -> canvas 2d -> getImageData
//   (wymiary bitmapy czytane PRZED close — semantyka Chromium zeruje je)
// - encodeImage: putImageData -> downscale drawImage -> AVIF przez
//   PRAWDZIWY WASM (ravif z bundla base64) albo canvas.toBlob webp
// - createImageUrl: URL.createObjectURL z mime wg formatu
// Roznica legow: Dargoth injectuje syntetyke przez sandbox vm
// (extraSandbox); www to zwykly ESM wiec podkladamy globalThis
// (document.createElement, createImageBitmap, ImageData) i przełączamy
// aktywny kit po stronach (operacje scisle sekwencyjne). Kodek AVIF jest
// PRAWDZIWY — na drucie laduje realny bitstream (magic ftypavif).
// Pin 11578 B (szczebel 480q20, ziarno 42) przeniesiony z pomiaru
// Dargotha: bundel avif_enc.js/avif_wasm.js identyczny (sha256), enkoder
// deterministyczny.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { createWebIosAdapter } from "../src/arkadia_arkszept/arkszept_ios.js";
// 7K-B1: referencja do PRAWDZIWEGO ravif po stronie "worker-side" mocka —
// fake Worker enkoduje tym samym WASM co produkcja, wiec bitstream
// worker-vs-main-thread musi byc bajt-identyczny (determinizm ravif)
import createAvifEncRef from "../src/arkadia_arkszept/avif_enc.js";
import { AVIF_WASM_B64 } from "../src/arkadia_arkszept/avif_wasm.js";

const tick = () => new Promise((r) => setTimeout(r, 20));
const payloadOf = (cmd) => cmd.slice(cmd.lastIndexOf(" ") + 1);

async function waitFor(fn, what, timeoutMs = 30000) {
  const t0 = Date.now();
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() - t0 > timeoutMs) throw new Error(`waitFor timeout: ${what}`);
    await new Promise((r) => setTimeout(r, 25));
  }
}

// ---------------- syntetyczny canvas/bitmap (globalThis) ----------------
// Jeden mutowalny env; test przełącza aktywny kit per strona (useKit).
const env = { kit: null };
const hadDocument = "document" in globalThis;
const hadCreateImageBitmap = "createImageBitmap" in globalThis;
const hadImageData = "ImageData" in globalThis;
const origDocument = globalThis.document;
const origCreateImageBitmap = globalThis.createImageBitmap;
const origImageData = globalThis.ImageData;
const origUrlCreateObjectURL = URL.createObjectURL;

function installGlobals() {
  globalThis.document = {
    createElement: (tag) =>
      String(tag).toLowerCase() === "canvas" ? new env.kit.FakeCanvas() : {},
  };
  globalThis.createImageBitmap = async (blob) => env.kit.createImageBitmap(blob);
  globalThis.ImageData = class {
    constructor(data, w, h) { this.data = data; this.width = w; this.height = h; }
  };
  // node ma natywny URL.createObjectURL (blob:nodedata:...) — podmieniamy
  // na rejestrujacy (tworzy tez silna referencje na blob do asercji bajtow)
  URL.createObjectURL = (blob) => {
    const k = env.kit;
    k.objectUrlBlobs.push(blob);
    const u = "node-blob://ios-" + ++k.urlCounter;
    k.blobByUrl[u] = blob;
    return u;
  };
}
function restoreGlobals() {
  if (hadDocument) globalThis.document = origDocument;
  else delete globalThis.document;
  if (hadCreateImageBitmap) globalThis.createImageBitmap = origCreateImageBitmap;
  else delete globalThis.createImageBitmap;
  if (hadImageData) globalThis.ImageData = origImageData;
  else delete globalThis.ImageData;
  URL.createObjectURL = origUrlCreateObjectURL;
}
installGlobals();
after(() => restoreGlobals());
function useKit(kit) { env.kit = kit; }

// ---------------- mock Workera (7K-B1) ----------------
// FakeWorker emuluje semantyke classic workera z Blob URL: adapter buduje
// zrodlo z POBRANEGO tekstu glue (fetch z dysku — realny plik), wiec test
// widzi dokladnie to, co trafiloby do przegladarki. Strona "worker-side"
// enkoduje PRAWDZIWYM ravif (ten sam bundel co main-thread), wiec asercja
// bajt-parzystosci z referencja main-thread jest w 100% uczciwa.
const hadWorker = "Worker" in globalThis;
const hadFetch = "fetch" in globalThis;
const origWorker = globalThis.Worker;
const origFetch = globalThis.fetch;
function restoreWorkerFetch() {
  if (hadWorker) globalThis.Worker = origWorker;
  else delete globalThis.Worker;
  if (hadFetch) globalThis.fetch = origFetch;
  else delete globalThis.fetch;
}
after(() => restoreWorkerFetch());

function wasmFromB64Ref(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function installWorkerMock(opts = {}) {
  const calls = { fetches: [], messages: [], workerSource: null, sourceSettled: null };
  calls.sourceSettled = new Promise((resolve) => { calls.__resolveSource = resolve; });
  globalThis.Worker = class FakeWorker {
    constructor(url) {
      const blob = env.kit.blobByUrl[url];
      if (!blob) throw new Error("fake worker: nieznany blob URL " + url);
      blob.text().then((t) => { calls.workerSource = t; calls.__resolveSource(t); });
      this.onmessage = null;
      this.onerror = null;
      // asynchroniczny dispatch jak w prawdziwym workerze
      setTimeout(() => {}, 0);
    }
    postMessage(msg, transfer) {
      calls.messages.push({ msg, transfer: transfer || null });
      setTimeout(() => { this.__dispatch(msg); }, 0);
    }
    async __dispatch(msg) {
      const emit = (m) => this.onmessage && this.onmessage({ data: m });
      try {
        if (msg.type === "init") {
          if (opts.initFails) {
            emit({ type: "error", id: "__init__", message: "fake: init padl" });
            return;
          }
          const M = await createAvifEncRef({
            wasmBinary: new Uint8Array(msg.wasm), locateFile: (p) => p,
          });
          this.__enc = M.encode;
          emit({ type: "ready" });
        } else if (msg.type === "encode") {
          if (opts.encodeFails) {
            emit({ type: "error", id: msg.id, message: "fake: encode padl" });
            return;
          }
          const out = this.__enc(new Uint8Array(msg.rgba), msg.w, msg.h, msg.opts);
          if (!out) throw new Error("fake: encode null");
          const buf = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
          emit({ type: "encoded", id: msg.id, buf });
        }
      } catch (e) {
        emit({ type: "error", id: msg.id, message: String((e && e.message) || e) });
      }
    }
  };
  globalThis.fetch = async (url) => {
    calls.fetches.push(String(url));
    // realny glue z dysku — adapter ma szanse wykonac PRAWDZIWA transformacje
    const txt = readFileSync(fileURLToPath(url), "utf8");
    return { text: async () => txt };
  };
  return calls;
}

const AVIF_OPTS_Q40 = {
  quality: 40, qualityAlpha: 40, denoiseLevel: 0,
  tileRowsLog2: 0, tileColsLog2: 0, speed: 8,
  subsample: 1, chromaDeltaQ: false, sharpness: 0,
  enableSharpYUV: false, tune: 0, bitDepth: 8,
};

// deterministyczny gradient RGBA (gladki — dobrze sie kompresuje AVIF)
function gradient(w, h) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      px[i] = Math.round((x * 255) / w);
      px[i + 1] = Math.round((y * 255) / h);
      px[i + 2] = Math.round(((x + y) * 255) / (w + h));
      px[i + 3] = 255;
    }
  }
  return px;
}

// szum z ziarna (mulberry32) — do testu zjazdu po drabince presetow
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function noisyImage(w, h, amp, block, seed) {
  const px = new Uint8ClampedArray(w * h * 4);
  const bw = Math.ceil(w / block), bh = Math.ceil(h / block);
  const rnd = mulberry32(seed);
  const noise = [];
  for (let i = 0; i < bw * bh; i++) noise.push([rnd(), rnd(), rnd()]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const n = noise[Math.floor(y / block) * bw + Math.floor(x / block)];
      px[i] = Math.round((1 - amp) * ((x * 255) / w) + amp * n[0] * 255);
      px[i + 1] = Math.round((1 - amp) * ((y * 255) / h) + amp * n[1] * 255);
      px[i + 2] = Math.round((1 - amp) * (((x + y) * 255) / (w + h)) + amp * n[2] * 255);
      px[i + 3] = 255;
    }
  }
  return px;
}

function makeImageKit(opts = {}) {
  const kit = {
    dims: opts.dims || { width: 300, height: 150 }, // rozmiar "bitmapy" pliku
    bitmapThrows: opts.bitmapThrows === true,
    webpBytes: opts.webpBytes || null, // skryptowane bajty z canvas.toBlob
    pixelGen: opts.pixelGen || null, // (w,h)=>Uint8ClampedArray zamiast gradientu
    canvases: [], bitmaps: [], objectUrlBlobs: [], toBlobCalls: [],
    blobByUrl: {}, // 7K-B1: mapa blob URL -> Blob (lookup po stronie mock Workera)
    urlCounter: 0,
  };

  class FakeCanvas {
    constructor() {
      this.width = 0;
      this.height = 0;
      this.isFakeCanvas = true;
      this.stored = null; // {data, width, height} z putImageData
      kit.canvases.push(this);
    }
    getContext(kind) {
      if (kind !== "2d") return null;
      if (this.ctx) return this.ctx;
      const self = this;
      this.ctx = {
        draws: [], puts: [], gets: [],
        drawImage(src, ...rest) {
          this.draws.push({
            srcIsCanvas: !!src.isFakeCanvas, srcIsBitmap: !!src.isFakeBitmap, rest,
          });
        },
        putImageData(img, x, y) {
          self.stored = {
            data: new Uint8ClampedArray(img.data), width: img.width, height: img.height,
          };
          this.puts.push({ width: img.width, height: img.height, x, y });
        },
        getImageData(x, y, w, h) {
          this.gets.push({ x, y, w, h });
          const data = (self.stored && self.stored.width === w && self.stored.height === h)
            ? new Uint8ClampedArray(self.stored.data)
            : (kit.pixelGen ? kit.pixelGen(w, h) : gradient(w, h));
          return { data, width: w, height: h };
        },
      };
      return this.ctx;
    }
    toBlob(cb, mime, q) {
      kit.toBlobCalls.push({ mime, q, canvasW: this.width, canvasH: this.height });
      cb(kit.webpBytes ? new Blob([kit.webpBytes], { type: mime }) : null);
    }
  }
  kit.FakeCanvas = FakeCanvas;

  kit.createImageBitmap = async () => {
    if (kit.bitmapThrows) throw new Error("fake: nie da sie zdekodowac bitmapy");
    // wierna semantyka Chromium: close() ZERUJE wymiary bitmapy (bug
    // produkcyjny v3.5.2: decodeImage czytalo bmp.width PO close -> 0x0)
    const b = {
      isFakeBitmap: true, width: kit.dims.width, height: kit.dims.height,
      closed: false,
      close() { this.closed = true; this.width = 0; this.height = 0; },
    };
    kit.bitmaps.push(b);
    return b;
  };
  return kit;
}

// ---------------- instancje z PRODUKCYJNYM adapterem ----------------

function makeLogic(charName, opts = {}) {
  const storage = opts.storage || new Map();
  const sent = [];
  const statuses = [];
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
    onEvent: (name, payload) => { if (name === "status") statuses.push(payload); },
    ios: createWebIosAdapter(), // KLUCZ W6.6: produkcja, nie fake
    ...opts.deps,
  });
  logic.init();
  return { logic, storage, sent, statuses };
}

async function setupPair(optsA = {}, optsB = {}) {
  const kitA = makeImageKit(optsA.kit || {});
  const kitB = makeImageKit(optsB.kit || {});
  const A = makeLogic("adal", { storage: optsA.storage });
  const B = makeLogic("boria", { storage: optsB.storage });
  A.kit = kitA; B.kit = kitB;
  // refillSpareKeyPair() asynchroniczny — bez tykniecia pair() pada
  await tick(); await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  await B.logic.addContact("Adal", "adala", "adalowa");
  useKit(kitA);
  await A.logic.pair("Boria");
  const offer = payloadOf(A.sent[A.sent.length - 1]);
  A.logic.onLine("Szepczesz do Boria: " + offer);
  B.logic.onLine("Adal szepcze do ciebie: " + offer);
  await tick();
  useKit(kitB);
  await B.logic.accept("Adal");
  const acc = payloadOf(B.sent[B.sent.length - 1]);
  B.logic.onLine("Szepczesz do Adal: " + acc);
  useKit(kitA);
  A.logic.onLine("Boria szepcze do ciebie: " + acc);
  await waitFor(
    () => A.logic.getContact("Boria").machine.session.active &&
      B.logic.getContact("Adal").machine.session.active &&
      (A.logic.getContact("Boria").machine.peerCaps & 4) !== 0,
    "aktywne sesje i zgodność AVIF przed testem adaptera",
  );
  return { A, B };
}

// v1.8 I2: cooldown 120 s globalny — sekwencje wielu obrazow czyscza LS
function clearIosCooldown(inst) {
  inst.storage.delete("arkszept.v3.ios.cooldown");
}

// wysylka obrazu A->B z rozliczeniem echa. Ramka obrazu o rozmiarze
// N-liniiowym leci na N osobnych szeptach (kazdy z pasem line-frame:
// msgId/seq/total) — B sklada wpis dopiero po OSTATNIEJ linii, wiec
// dostarczamy i echoujemy WSZYSTKIE (jak sendAndDeliver w vos twin).
async function sendAndDeliverImage(A, B) {
  const sentBefore = A.sent.length;
  const pSend = A.logic.sendImage("Boria");
  await waitFor(() => A.sent.length > sentBefore, "ramka obrazu na drucie");
  await tick();
  const cmds = A.sent.slice(sentBefore);
  for (const c of cmds) assert.match(c, /^szepnij borii /i, "linia obrazu szeptem");
  const wires = cmds.map(payloadOf);
  for (const w of wires) {
    const v = B.logic.onLine("Adal szepcze do ciebie: " + w);
    assert.equal(v.action, "mask", "linia obrazu zamaskowana u B");
  }
  await waitFor(() => lastImageEntry(B), "wpis obrazu u B");
  for (const w of wires) A.logic.onLine("Szepczesz do Boria: " + w);
  const res = await pSend;
  assert.equal(res.ok, true, "sendImage ok");
  return wires;
}

const lastImageEntry = (inst) =>
  inst.logic.getContact("Adal").history.filter((e) => e.image).at(-1);

const lastStatus = (statuses) => (statuses.length ? statuses[statuses.length - 1].text : "");

// plik z markerem "metadanych" — produkcja robi re-encode normatywny,
// wiec marker NIE MOGE przetrwac na drucie
function secretFile(marker = "EXIF-GPS-SECRET") {
  const bytes = new TextEncoder().encode(marker + "x".repeat(400));
  return { bytes, name: "fota.png" };
}

async function blobBytes(blob) {
  return new Uint8Array(await blob.arrayBuffer());
}

const bytesEqual = (a, b) =>
  a.length === b.length && a.every((v, i) => v === b[i]);

const latin1 = (bytes) => new TextDecoder("latin1").decode(bytes);

// ---------------- testy (1:1 z twinem Dargotha) ----------------

test("plik -> decodeImage (bitmap+canvas) -> AVIF z PRAWDZIWEGO WASM -> drut -> createImageUrl u B; re-encode zdejmuje metadane", async () => {
  const { A, B } = await setupPair({ kit: { dims: { width: 300, height: 150 } } });
  const f = secretFile();

  const r = await A.logic.imageProcessFile("Boria", f.bytes, f.name);
  assert.equal(r.ok, true, "imageProcessFile ok");

  // decodeImage: bitmapa zamknieta, drawImage(bmp) na canvasie 300x150,
  // getImageData pelnego rozmiaru
  assert.equal(A.kit.bitmaps.length, 1, "createImageBitmap wywolane");
  assert.equal(A.kit.bitmaps[0].closed, true, "bmp.close() po dekodowaniu");
  const decCanvas = A.kit.canvases.find((c) => c.width === 300 && c.height === 150);
  assert.ok(decCanvas, "canvas decode 300x150");
  assert.ok(decCanvas.ctx.draws.some((d) => d.srcIsBitmap), "drawImage(bmp)");
  assert.ok(decCanvas.ctx.gets.some((g) => g.w === 300 && g.h === 150),
    "getImageData(0,0,300,150)");

  // podglad: format AVIF (caps bit2 u B), pierwszy rung drabinki
  const pv = A.logic.imagePreview();
  assert.ok(pv, "podglad po decodeImage");
  assert.equal(pv.format, 3, "AVIF (caps bit2 peera)");
  assert.equal(pv.maxDim, 1024, "pierwszy rung drabinki");
  assert.equal(pv.quality, 40);
  assert.equal(pv.width, 300, "skala z maxDim (300<=1024 bez zmian)");
  assert.equal(pv.height, 150);
  // realny bitstream AVIF z WASM (magic ftypavif w pierwszych bajtach)
  const magic = latin1(pv.encoded.slice(0, 16));
  assert.ok(magic.includes("ftypavif"), `realny AVIF z WASM, magic: ${magic}`);
  // re-encode normatywny: marker metadanych zrodla NIE przetrwal
  assert.ok(!latin1(pv.encoded).includes("EXIF-GPS-SECRET"),
    "metadane zrodla usuniete z zakodowanego");

  // wysylka z captionem
  clearIosCooldown(A);
  A.logic.setImageCaption("zachodnia brama");
  const sentBefore = A.sent.length;
  const pSend = A.logic.sendImage("Boria");
  await waitFor(() => A.sent.length > sentBefore, "ramka obrazu na drucie");
  const wire = payloadOf(A.sent[A.sent.length - 1]);
  assert.match(A.sent[A.sent.length - 1], /^szepnij borii /i);

  // B: dostarczenie -> pelny wpis obrazu (W6.2)
  const verdict = B.logic.onLine("Adal szepcze do ciebie: " + wire);
  assert.equal(verdict.action, "mask");
  await waitFor(() => B.logic.getContact("Adal").history.at(-1)?.image,
    "wpis obrazu u B");
  const bEntry = B.logic.getContact("Adal").history.at(-1);
  assert.ok(bEntry.image, "wpis obrazu u B");
  assert.equal(bEntry.image.format, 3);

  // B: createImageUrl dostalo DOKLADNIE bajty z drutu, mime image/avif
  useKit(B.kit);
  const url = B.logic.imageUrlFor(bEntry);
  assert.match(url, /^node-blob:\/\/ios-/);
  const bBlob = B.kit.objectUrlBlobs[B.kit.objectUrlBlobs.length - 1];
  assert.equal(bBlob.type, "image/avif", "mime avif u B");
  const bBytes = await blobBytes(bBlob);
  assert.ok(bytesEqual(bBytes, bEntry.image.bytes),
    "bajty u B === bajty z drutu");
  assert.ok(bytesEqual(bEntry.image.bytes, pv.encoded),
    "bajty z drutu === zakodowane u A");
  assert.ok(!latin1(bEntry.image.bytes).includes("EXIF-GPS-SECRET"),
    "marker nie przetrwal drutu");

  // echo -> delivered
  useKit(A.kit);
  A.logic.onLine("Szepczesz do Boria: " + wire);
  const res = await pSend;
  assert.equal(res.ok, true);
  assert.equal(A.logic.getContact("Boria").history.at(-1).status, "wyslano");
});

test("peer bez caps bit2 -> WebP przez canvas.toBlob; downscale 1600x800 -> 640x320 na zmniejszonym canvasie", async () => {
  const shared = new Map();
  let { A, B } = await setupPair(
    { kit: { dims: { width: 1600, height: 800 } }, storage: shared },
    { storage: shared });

  // peerCaps bez bit2 (AVIF): VoS+IoS = 0x01+0x02; mutacja snapshota
  // maszyny + przebudowa A z tego samego storage (jak twin Dargotha)
  const key = "adal:arkszept.v2.machine.boria";
  const snap = JSON.parse(A.storage.get(key));
  snap.peerCaps = 0x03;
  A.storage.set(key, JSON.stringify(snap));
  A.logic.destroy();
  A = makeLogic("adal", { storage: shared });
  A.kit = makeImageKit({ dims: { width: 1600, height: 800 } });
  useKit(A.kit);
  if (!A.logic.getContact("Boria")) await A.logic.addContact("Boria", "borii", "borii");

  // skryptowane bajty webp z toBlob (tor przegladarkowy — natywny glue)
  const webp = new Uint8Array(1500);
  new TextEncoder().encodeInto("RIFF....WEBPVP8 ", webp);
  webp.fill(7, 16);
  A.kit.webpBytes = webp;

  const f = secretFile();
  const r = await A.logic.imageProcessFile("Boria", f.bytes, f.name);
  assert.equal(r.ok, true, "imageProcessFile ok");
  const pv = A.logic.imagePreview();
  assert.ok(pv, "podglad po downscale webp");
  assert.equal(pv.format, 0, "WebP (peer bez bit2)");
  assert.equal(pv.width, 640, "pierwszy rung webp 640");
  assert.equal(pv.height, 320);
  assert.equal(pv.quality, 30);

  // Dekod 5.15 ogranicza zrodlo 1600x800 do 1024x512 przed drabinka.
  // Enkoder startuje od tego rozmiaru i wykonuje rung 640x320 (skala 0.625).
  const srcCanvas = A.kit.canvases.find((c) => c.ctx.puts.length > 0);
  assert.deepEqual(
    { width: srcCanvas.ctx.puts[0].width, height: srcCanvas.ctx.puts[0].height },
    { width: 1024, height: 512 }, "putImageData po ograniczeniu dekodu 1024x512");
  const scaled = A.kit.canvases.find((c) => c.ctx.draws.some((d) => d.srcIsCanvas));
  assert.ok(scaled, "zmniejszony canvas");
  assert.deepEqual([scaled.width, scaled.height], [640, 320], "wymiary po skali 0.4");
  assert.equal(scaled.ctx.draws[0].srcIsCanvas, true, "drawImage z canvasu zrodlowego");
  assert.deepEqual(scaled.ctx.draws[0].rest, [0, 0, 640, 320],
    "drawImage(…, 0, 0, 640, 320)");
  // toBlob na zmniejszonym canvasie, webp quality 30/100
  assert.deepEqual(
    { mime: A.kit.toBlobCalls[0].mime, q: A.kit.toBlobCalls[0].q,
      canvasW: A.kit.toBlobCalls[0].canvasW, canvasH: A.kit.toBlobCalls[0].canvasH },
    { mime: "image/webp", q: 0.3, canvasW: 640, canvasH: 320 },
    "toBlob webp q0.3 na 640x320");

  clearIosCooldown(A);
  A.logic.setImageCaption("most");
  const wires = await sendAndDeliverImage(A, B);
  assert.ok(wires.length >= 1, "co najmniej jedna linia obrazu");
  const bEntry = lastImageEntry(B);
  assert.ok(bEntry, "wpis obrazu u B");
  assert.equal(bEntry.image.format, 0);
  assert.ok(bytesEqual(bEntry.image.bytes, webp),
    "bajty webp z toBlob poszly na drut bez zmian");

  useKit(B.kit);
  const url = B.logic.imageUrlFor(bEntry);
  assert.match(url, /^node-blob:\/\/ios-/);
  const bBlob = B.kit.objectUrlBlobs[B.kit.objectUrlBlobs.length - 1];
  assert.equal(bBlob.type, "image/webp", "mime webp u B");
  assert.ok(bytesEqual(await blobBytes(bBlob), webp), "bajty u B === webp z toBlob");
});

test("createImageBitmap rzuca -> status bledu, zero podgladu i wysylki", async () => {
  const { A } = await setupPair({ kit: { bitmapThrows: true } });
  const sentBefore = A.sent.length;
  const f = secretFile();
  const r = await A.logic.imageProcessFile("Boria", f.bytes, f.name);
  assert.equal(r.ok, false);
  assert.match(lastStatus(A.statuses), /Format nieobsługiwany — nie da się zdekodować obrazu/);
  assert.ok(!A.logic.imagePreview(), "zero podgladu");
  assert.equal(A.sent.length, sentBefore, "zero wysylki");
  assert.equal(A.kit.canvases.length, 0, "canvas nietkniety przy bledzie bitmapy");
});

test("drabinka AVIF: obraz za ciezki zjezdza przez wszystkie 10 szczebli do 480q20, kazda proba prawdziwym WASM", async () => {
  // Szum amp=0.6/block=6 (ziarno 42) strojony pomiarem na tym buildzie
  // enkodera: wszystkie szczeble od 1024q40 po 560q20 ponad budzet
  // 6 linii; ostatni rung 480q20=11578 B miesci sie. Drabinka zgodna ze
  // specem 15.4 (pomiar 2026-09-29). Do tej pory zaden test www nie
  // wymuszal >1 iteracji petli presetow na PRAWDZIWYM kodeku.
  const { A, B } = await setupPair({
    kit: {
      dims: { width: 900, height: 675 },
      pixelGen: (w, h) => noisyImage(w, h, 0.6, 6, 42),
    },
  });

  const f = secretFile();
  const r = await A.logic.imageProcessFile("Boria", f.bytes, f.name);
  assert.equal(r.ok, true, "imageProcessFile ok po zjezdzie po drabince");

  // dziesiec prob encode, kazda na canvasie o wymiarach presetu (skala ze
  // 900x675); canvas dekodujacy (900x675 z drawImage z bitmapy) nie jest
  // proba encode — filter wyklucza go przez srcIsBitmap
  const attempts = A.kit.canvases
    .filter((c) => c.ctx.gets.length > 0 && !c.ctx.draws.some((d) => d.srcIsBitmap))
    .map((c) => `${c.width}x${c.height}`);
  assert.deepEqual(attempts,
    ["900x675", "900x675", "900x675", "900x675", "840x630", "800x600",
     "720x540", "640x480", "560x420", "480x360"],
    "proby: 1024q40,1024q30,960q30,900q30,840q30,800q30,720q20,640q20,560q20,480q20");

  // podglad: ladowanie na ostatnim szczeblu 480/q20
  const pv = A.logic.imagePreview();
  assert.ok(pv, "podglad po drabince");
  assert.equal(pv.maxDim, 480, "szczebel 480");
  assert.equal(pv.quality, 20, "jakosc q20");
  assert.equal(pv.width, 480, "wymiary po skali");
  assert.equal(pv.height, 360);
  assert.equal(pv.format, 3, "AVIF");
  assert.ok(pv.lines <= 6, `mieści się w budżecie 6 linii (jest ${pv.lines})`);

  // drut: dokladnie 11578 B (deterministyczny encode tego builda —
  // bundel avif identyczny z pomiarem Dargotha), czyli 5 linii —
  // ostatni szczebel, ktory sie miescil
  assert.equal(pv.encoded.length, 11578, "11578 B po encodzie 480q20");

  clearIosCooldown(A);
  A.logic.setImageCaption("zachod");
  const wires = await sendAndDeliverImage(A, B);
  assert.equal(wires.length, pv.lines, "obraz na dokladnie tylu liniach ile zbudzetowano");
  const bEntry = lastImageEntry(B);
  assert.ok(bEntry, "wpis obrazu u B");
  assert.ok(bytesEqual(bEntry.image.bytes, pv.encoded),
    "bajty u B === bajty ze szczebla 480q20");
});

// ---------------- 7K-B1: ravif AVIF w Web Workerze ----------------

test("7K-B1: AVIF enkodowany w Workerze — init/encode protokol, transformacja glue ESM->classic, bajt-parzystosc z main-thread", async () => {
  const calls = installWorkerMock();
  const { A } = await setupPair({ kit: { dims: { width: 300, height: 150 } } });

  const r = await A.logic.imageProcessFile("Boria", secretFile().bytes, "fota.png");
  assert.equal(r.ok, true, "imageProcessFile ok przez worker");
  const pv = A.logic.imagePreview();
  assert.ok(pv, "podglad po enkodzie workerem");
  assert.equal(pv.format, 3, "AVIF");
  const magic = latin1(pv.encoded.slice(0, 16));
  assert.ok(magic.includes("ftypavif"), `realny AVIF, magic: ${magic}`);

  // adapter pobral PRZEZ fetch tekst glue i zbudowal Blob URL workera
  assert.ok(calls.fetches.some((u) => u.endsWith("avif_enc.js")),
    "fetch glue avif_enc.js: " + calls.fetches.join(","));
  await calls.sourceSettled;
  const src = calls.workerSource;
  assert.ok(src.includes("arkszept avif worker dispatch"),
    "zrodlo workera = glue + dispatch");
  assert.ok(!src.includes("export default Module;"),
    "strip eksportu ESM (classic worker)");
  assert.ok(!src.includes("import.meta"),
    "import.meta zastapione self.location.href (classic worker)");

  // protokol: init z transferem WASM, potem encode z transferem RGBA
  const initMsg = calls.messages.find((m) => m.msg.type === "init");
  assert.ok(initMsg, "wiadomosc init");
  assert.ok(initMsg.transfer && initMsg.transfer.includes(initMsg.msg.wasm),
    "wasm przekazany transferem (zero-copy)");
  const encMsgs = calls.messages.filter((m) => m.msg.type === "encode");
  assert.ok(encMsgs.length >= 1, "co najmniej jeden enkod przez workera");
  for (const m of encMsgs) {
    assert.equal(m.msg.w * m.msg.h * 4, m.msg.rgba.byteLength, "RGBA 4 bajty/px");
    assert.ok(m.transfer && m.transfer.includes(m.msg.rgba),
      "RGBA przekazane transferem");
    assert.equal(m.msg.opts.speed, 8, "ravif speed 8 w workerze");
  }

  // bajt-parzystosc z main-thread: ten sam bundel, te same pixele+opts
  const M = await createAvifEncRef({
    wasmBinary: wasmFromB64Ref(AVIF_WASM_B64), locateFile: (p) => p,
  });
  const ref = M.encode(new Uint8Array(gradient(300, 150).buffer), 300, 150, AVIF_OPTS_Q40);
  assert.ok(bytesEqual(pv.encoded, ref),
    `worker bitstream === main-thread (${pv.encoded.length} B vs ${ref.length} B)`);
});

test("7K-B1: worker init pada -> plan B main-thread, wynik identyczny jak bez workera", async () => {
  const calls = installWorkerMock({ initFails: true });
  const { A } = await setupPair({ kit: { dims: { width: 300, height: 150 } } });

  const r = await A.logic.imageProcessFile("Boria", secretFile().bytes, "fota.png");
  assert.equal(r.ok, true, "fallback main-thread daje ok");
  const pv = A.logic.imagePreview();
  assert.ok(pv, "podglad po fallbacku");
  assert.equal(pv.format, 3, "AVIF (nie prowizorka WebP)");
  const magic = latin1(pv.encoded.slice(0, 16));
  assert.ok(magic.includes("ftypavif"), "realny AVIF z fallbacku: " + magic);

  const M = await createAvifEncRef({
    wasmBinary: wasmFromB64Ref(AVIF_WASM_B64), locateFile: (p) => p,
  });
  const ref = M.encode(new Uint8Array(gradient(300, 150).buffer), 300, 150, AVIF_OPTS_Q40);
  assert.ok(bytesEqual(pv.encoded, ref), "fallback === referencja main-thread");
  // init faktycznie probowany (worker byl, zmarl w init) — encode NIE poszedl workera
  assert.ok(calls.messages.some((m) => m.msg.type === "init"), "init wyslany");
  assert.ok(!calls.messages.some((m) => m.msg.type === "encoded"),
    "zero encoded z workera — padl w init");
});

test("7K-B1: worker pada MID-ENCODE -> plan B main-thread, obraz dostarczalny", async () => {
  const calls = installWorkerMock({ encodeFails: true });
  const { A, B } = await setupPair({ kit: { dims: { width: 300, height: 150 } } });

  const r = await A.logic.imageProcessFile("Boria", secretFile().bytes, "fota.png");
  assert.equal(r.ok, true, "mid-encode error zjedzony, fallback daje ok");
  const pv = A.logic.imagePreview();
  assert.ok(pv, "podglad po fallbacku mid-encode");
  assert.equal(pv.format, 3, "AVIF");
  const magic = latin1(pv.encoded.slice(0, 16));
  assert.ok(magic.includes("ftypavif"), "realny AVIF z fallbacku: " + magic);
  // init przeszedl (ready), encode dostal error z workera — fallback zrealizowany
  assert.ok(calls.messages.some((m) => m.msg.type === "init"), "init wyslany");
  assert.ok(calls.messages.some((m) => m.msg.type === "encode"), "encode do workera wyslany");

  // koniec-lanca: wysylka dziala (fallback daje pelnowartosciowy podglad)
  clearIosCooldown(A);
  A.logic.setImageCaption("brama");
  const wires = await sendAndDeliverImage(A, B);
  assert.ok(wires.length >= 1, "obraz z fallbacku idzie na drut");
  assert.ok(bytesEqual(lastImageEntry(B).image.bytes, pv.encoded),
    "bajty u B === bajty z fallbacku");
});


test("5.10: adapter odrzuca nieprawidlowy rung przed alokacja canvas", async () => {
  const kit = makeImageKit({
    dims: { width: 16, height: 8 }, webpBytes: new Uint8Array([1, 2, 3]),
  });
  useKit(kit);
  const adapter = createWebIosAdapter();
  const source = { width: 16, height: 8, rgba: new Uint8Array(16 * 8 * 4) };
  await assert.rejects(
    adapter.encodeImage(source, 1025, 30, 0, false),
    (err) => err && err.code === "IOS_RUNG_DIMENSION",
  );
  assert.equal(kit.canvases.length, 0);
});
