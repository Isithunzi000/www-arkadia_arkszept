// Fala 7 (ustal. 7): drabinka IoS — re-enkod skali szarosci ZAWSZE pelna
// drabinka (ucinanie rungow >640 px przy wolnym enkoderzie tylko dla
// swiezego picku) + osobne, przemierzone tabele .gray + etykieta bez
// nieprawdziwego "mniej linii". RED 2026-12-14 przed implementacja.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { IOS_PRESETS } from "../src/arkadia_arkszept/ios.js";

const tick = () => new Promise((r) => setTimeout(r, 20));

async function waitFor(condition, message) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail(message);
}

// fake deps.ios jak w ios_send.test.mjs — sterowanie drabinka bez enkodera
function makeFakeIos(opts = {}) {
  return {
    encodings: [],
    decoded: opts.decoded || { rgba: new Uint8Array(4 * 800 * 600), width: 800, height: 600 },
    async decodeImage() { return this.decoded; },
    async encodeImage(d, maxDim, quality, format, gray) {
      this.encodings.push({ maxDim, quality, format, gray });
      const delay = format === 3 ? (opts.avifDelay ?? 0) : (opts.webpDelay ?? 0);
      if (delay) await new Promise((r) => setTimeout(r, delay));
      return new Uint8Array(opts.size ?? 400).fill(0xa5);
    },
    createImageUrl(bytes, format) { return "blob:fake-" + format + "-" + bytes.length; },
  };
}

function makeLogic(charName, opts = {}) {
  const storage = new Map();
  const sent = [];
  const timers = [];
  const logic = createArkszeptLogic({
    sendCommand: async (cmd) => { sent.push(cmd); },
    printLine: () => {},
    storageGet: (k) => (storage.has(k) ? storage.get(k) : null),
    storageSet: (k, v) => { storage.set(k, String(v)); return true; },
    storageRemove: (k) => { storage.delete(k); },
    currentChar: () => charName,
    setTimeoutFn: (cb, ms) => { const t = { cb, ms, dead: false }; timers.push(t); return t; },
    clearTimeoutFn: (t) => { if (t) t.dead = true; },
    randomBytes: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
    cryptoSubtle: globalThis.crypto.subtle,
    ...opts,
  });
  logic.init();
  return { logic, storage, sent };
}

const payloadOf = (cmd) => cmd.slice(cmd.lastIndexOf(" ") + 1);

async function setupPair(optsA = {}) {
  const iosA = optsA.ios || makeFakeIos();
  const A = makeLogic("adal", { ios: iosA });
  const B = makeLogic("boria");
  await tick(); await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  await B.logic.addContact("Adal", "adala", "adalowa");
  await A.logic.pair("Boria");
  const offer = payloadOf(A.sent[A.sent.length - 1]);
  A.logic.onLine("Szepczesz do " + A.logic.getContact("Boria").dative + ": " + offer);
  B.logic.onLine("Adal szepcze do ciebie: " + offer);
  await tick();
  await B.logic.accept("Adal");
  const acc = payloadOf(B.sent[B.sent.length - 1]);
  B.logic.onLine("Szepczesz do " + B.logic.getContact("Adal").dative + ": " + acc);
  A.logic.onLine("Boria szepcze do ciebie: " + acc);
  await waitFor(
    () => A.logic.getContact("Boria").machine.session.active &&
      (A.logic.getContact("Boria").machine.peerCaps & 4) !== 0,
    "sesja AVIF przed testem obrazu",
  );
  return { A, iosA };
}

const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

test("7a: re-enkod skali szarosci zawsze pelna drabinka mimo wolnego enkodera", async () => {
  // wolny ravif AVIF (avg > 1200 ms po pierwszym przejezdzie); re-enkod
  // z toggle'a NIE moze ucinac rungow > 640 px (usterka live: kolor 5
  // linii -> gray 3 -> powrot koloru 3 zamiast 5)
  const ios = makeFakeIos({ avifDelay: 1300, size: 400 });
  const { A } = await setupPair({ ios });
  const first = await A.logic.imageProcessFile("Boria", JPG, "a.png");
  assert.equal(first.ok, true);
  const r = await A.logic.imageProcessFile("Boria", JPG, "a.png", { rescale: true, gray: true });
  assert.equal(r.ok, true, "re-enkod gray ok");
  const avifRungs = ios.encodings.filter((e) => e.format === 3 && e.gray);
  assert.ok(avifRungs.length > 0, "byl przejazd AVIF gray");
  assert.equal(avifRungs[0].maxDim, 1024, "re-enkod zaczyna od pelnego wymiaru");
});

test("7a: swiezy pick zachowuje adaptacyjne ucinanie przy wolnym enkoderze", async () => {
  // drugi swiezy pick z wolnego AVIF: pomiar avg > 1200 juz istnieje,
  // wiec rungi > 640 px sa pomijane (decyzja 7K-B1 zostaje dla picku)
  const ios = makeFakeIos({ avifDelay: 1300, size: 400 });
  const { A } = await setupPair({ ios });
  await A.logic.imageProcessFile("Boria", JPG, "a.png");
  ios.encodings.length = 0;
  const second = await A.logic.imageProcessFile("Boria", JPG, "b.png");
  assert.equal(second.ok, true);
  const avifRungs = ios.encodings.filter((e) => e.format === 3);
  assert.ok(avifRungs.length > 0, "byl przejazd AVIF");
  assert.equal(avifRungs[0].maxDim, 640, "swiezy pick ucina rungi > 640 przy wolnym enkoderze");
});

test("7b: tabele gray przemierzone 2026-12-14 (parzystosc per rung z kolorami)", async () => {
  // avif: szum wiaze kazdy zysk szarosci (luma szumu ~ entropia koloru),
  // wiec pomiar dal pelna parzystosc rung; webp: ostatnie dwa rungi
  // dostaja +10 jakosci (480/q30 -> q50 budget nie wiaze). Twarde
  // przypiecie wartosci — przyszla przemiara musi isc z nowym testem.
  assert.deepEqual(IOS_PRESETS.avif.gray, IOS_PRESETS.avif.color,
    "avif gray: parzystosc zmierzona na fixture");
  assert.deepEqual(IOS_PRESETS.webp.gray,
    [[640, 30], [640, 20], [480, 40], [480, 30], [400, 50], [320, 50]],
    "webp gray: przemierzone rungi 2026-12-14");
  for (const format of ["avif", "webp"]) {
    assert.equal(IOS_PRESETS[format].gray.length, IOS_PRESETS[format].color.length,
      `${format}: tyle samo rung gray co color`);
    IOS_PRESETS[format].gray.forEach(([md, q], i) => {
      const [cmd, cq] = IOS_PRESETS[format].color[i];
      assert.ok(md <= cmd, `${format} rung ${i}: wymiar gray <= color`);
      assert.ok(q >= cq, `${format} rung ${i}: jakosc gray >= color`);
    });
  }
});

test("7c: etykieta podgladu gray bez nieprawdziwego 'mniej linii'", async () => {
  const panel = readFileSync(new URL("../src/arkadia_arkszept/arkszept_panel.js", import.meta.url), "utf8");
  assert.ok(!panel.includes("mniej linii"), "panel www bez 'mniej linii'");
  assert.ok(panel.includes("Wyślij w skali szarości"), "etykieta gray zostaje");
});
