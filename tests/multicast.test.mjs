// Fala W4-krok 4: multicast logika 1:1 z rp 4.0.2 (U3 + C1/C2 + fala D):
// - sendMulticast: wysyłka SZEREGOWA (jedna noga w locie — echo/błędy gry
//   nie podają adresata), dymek własny z nogami per odbiorca w aktywnej
//   rozmowie (host), TTL z hosta, pomijanie niesparowanych z powodem.
// - noga jawna gdy odbiorca ma encryptOut=false (bez ramki, bez śledzenia).
// - noga zaszyfrowana: counter + fp8 epoki PER NOGA (C1), agregat dymka
//   (dowolna pending -> pending; wszystkie delivered -> delivered; inaczej
//   failed), timeout echa = noga failed "brak echa".
// - deleteRemote 1:1 (fala D): wpis znika lokalnie DOPERO na echu ramki
//   DELETE; deletingEntries pilnuje jednego kasowania w locie.
// - mcDeleteAll (C2): DELETE szeregowo per dostarczona noga; wpis grupowy
//   znika, gdy wszystkie dostarczone nogi oznaczono (na echach).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";

const tick = () => new Promise((r) => setTimeout(r, 20));

function makeLogic(charName, sharedStorage, opts = {}) {
  const storage = sharedStorage || new Map();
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
    onEvent: () => {},
    ...opts,
  });
  logic.init();
  return { logic, storage, sent, timers };
}

const fireTimers = (timers) => {
  const pending = timers.filter((t) => !t.dead);
  for (const t of pending) { t.dead = true; t.cb(); }
};

const payloadOf = (cmd) => cmd.slice(cmd.lastIndexOf(" ") + 1);

// parowanie A<->Boria i A<->Celia (dwa pełne SAS po drucie)
async function setupThree() {
  const A = makeLogic("adal");
  const B = makeLogic("boria");
  const C = makeLogic("celia");
  await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  await B.logic.addContact("Adal", "adala", "adalowi");
  await A.logic.addContact("Celia", "celii", "celii");
  await C.logic.addContact("Adal", "adala", "adalowi");
  const pairOne = async (peer, other, otherName, gen) => {
    await A.logic.pair(peer);
    const offer = payloadOf(A.sent[A.sent.length - 1]);
    // echo oferty u nadawcy (realny drut) — zjadamy, zanim poleci dalej
    A.logic.onLine("Szepczesz do " + peer + ": " + offer);
    other.logic.onLine("Adal szepcze do ciebie: " + offer);
    await tick();
    await other.logic.accept("Adal");
    const acc = payloadOf(other.sent[other.sent.length - 1]);
    other.logic.onLine("Szepczesz do Adal: " + acc);
    A.logic.onLine(gen + " szepcze do ciebie: " + acc);
    await tick();
  };
  await pairOne("Boria", B, "Boria", "Boria");
  await pairOne("Celia", C, "Celia", "Celia");
  return { A, B, C };
}

test("multicast: wysyłka szeregowa, nogi per odbiorca z counter+fp, agregat delivered", async () => {
  const { A, B, C } = await setupThree();
  const sentBefore = A.sent.length;
  const p = A.logic.sendMulticast("Boria", "hej multi", ["Boria", "Celia"]);
  await tick();
  // dwie nogi = dwie ramki szeptem (szeregowo: druga po echu pierwszej)
  A.logic.onLine("Szepczesz do borii: " + payloadOf(A.sent[A.sent.length - 1]));
  await tick(); await tick();
  // teraz druga noga poleci dopiero po echu pierwszej
  assert.equal(A.sent.length - sentBefore >= 2, true, "co najmniej dwie nogi na drucie");
  // dostarcz ramki do odbiorców i zjedz echa
  const bFrame = payloadOf(A.sent[sentBefore]);
  const cFrame = payloadOf(A.sent[A.sent.length - 1]);
  const vB = B.logic.onLine("Adal szepcze do ciebie: " + bFrame);
  const vC = C.logic.onLine("Adal szepcze do ciebie: " + cFrame);
  await tick();
  assert.equal(vB.action, "mask");
  assert.equal(vC.action, "mask");
  // echa obu nóg u nadawcy (szeregowa kolejka: noga 2 czekała na echo 1)
  A.logic.onLine("Szepczesz do borii: " + bFrame);
  A.logic.onLine("Szepczesz do celii: " + cFrame);
  await tick();
  const r = await p;
  assert.equal(r.failed.length, 0, "brak niedoręczonych: " + JSON.stringify(r.failed));
  const entry = A.logic.getContact("Boria").history.find((e) => e.dir === "out" && e.text === "hej multi");
  assert.ok(entry, "dymek własny u hosta");
  assert.equal(entry.status, "delivered", "agregat: wszystkie nogi delivered");
  assert.equal(entry.recipients.length, 2, "dwie nogi");
  for (const leg of entry.recipients) {
    assert.equal(leg.status, "delivered");
    assert.equal(typeof leg.counter, "number", "noga pamięta counter ramki (C1)");
    assert.equal(typeof leg.sessionFp, "string", "noga pamięta fp8 epoki sesji (C1)");
  }
  const bMsg = B.logic.getContact("Adal").history.find((e) => e.text === "hej multi");
  const cMsg = C.logic.getContact("Adal").history.find((e) => e.text === "hej multi");
  assert.ok(bMsg && cMsg, "obaj odbiorcy dostali treść");
});

test("multicast: brak echa = noga failed 'brak echa', dymek failed", async () => {
  const { A, B, C } = await setupThree();
  const sentBefore = A.sent.length;
  const p = A.logic.sendMulticast("Boria", "echo tylko dla B", ["Boria", "Celia"]);
  await tick();
  A.logic.onLine("Szepczesz do borii: " + payloadOf(A.sent[A.sent.length - 1]));
  await tick(); await tick();
  B.logic.onLine("Adal szepcze do ciebie: " + payloadOf(A.sent[sentBefore]));
  await tick();
  // Celii nie dostarczamy i nie odsyłamy echa — timeout nogi
  fireTimers(A.timers);
  const r = await p;
  assert.equal(r.failed.length, 1, "jedna noga niedoręczona");
  assert.equal(r.failed[0].name, "Celia");
  const entry = A.logic.getContact("Boria").history.find((e) => e.dir === "out" && e.text === "echo tylko dla B");
  assert.equal(entry.status, "failed", "agregat: część nóg niedostarczona -> failed");
  const celiaLeg = entry.recipients.find((l) => l.name === "Celia");
  assert.equal(celiaLeg.reason, "brak echa");
});

test("multicast: noga jawna dla odbiorcy z encryptOut=false (bez ramki)", async () => {
  const { A, B, C } = await setupThree();
  A.logic.setEncryptOut("Celia", false);
  const sentBefore = A.sent.length;
  const p = A.logic.sendMulticast("Boria", "jawny multicast", ["Boria", "Celia"]);
  await tick();
  A.logic.onLine("Szepczesz do borii: " + payloadOf(A.sent[A.sent.length - 1]));
  await tick(); await tick();
  B.logic.onLine("Adal szepcze do ciebie: " + payloadOf(A.sent[sentBefore]));
  // noga Celii = jawny szept (bez ramki, bez echa do czekania)
  await tick(); await tick();
  const r = await p;
  assert.equal(r.failed.length, 0, JSON.stringify(r.failed));
  const entry = A.logic.getContact("Boria").history.find((e) => e.dir === "out" && e.text === "jawny multicast");
  const celiaLeg = entry.recipients.find((l) => l.name === "Celia");
  assert.equal(celiaLeg.plain, true, "noga oznaczona jako jawna");
  assert.equal(celiaLeg.status, "delivered");
  const plainCmd = A.sent.find((c, i) => i >= sentBefore && c.includes("jawny multicast"));
  assert.ok(plainCmd, "jawny szept na drucie dla Celii");
});

test("deleteRemote 1:1: wpis znika dopiero na echu ramki DELETE (fala D)", async () => {
  const { A, B } = await setupThree();
  await A.logic.sendText("Boria", "do skasowania");
  await tick();
  const frame = payloadOf(A.sent[A.sent.length - 1]);
  B.logic.onLine("Adal szepcze do ciebie: " + frame);
  A.logic.onLine("Szepczesz do borii: " + frame);
  await tick();
  const entry = A.logic.getContact("Boria").history.find((e) => e.dir === "out" && e.text === "do skasowania");
  assert.ok(entry, "wpis delivered u nadawcy");
  assert.equal(typeof entry.counter, "number", "wpis 1:1 ma counter");
  const p = A.logic.deleteRemote("Boria", entry);
  await tick();
  assert.ok(A.logic.getContact("Boria").history.includes(entry),
    "wpis NIE zniknął optymistycznie przed echem");
  // dostarcz ramkę DELETE do B (B kasuje wpis po swojej stronie)
  const delFrame = payloadOf(A.sent[A.sent.length - 1]);
  B.logic.onLine("Adal szepcze do ciebie: " + delFrame);
  await tick();
  const bGone = !B.logic.getContact("Adal").history.some((e) => e.text === "do skasowania");
  assert.ok(bGone, "B skasował wpis po ramce DELETE");
  // echo serwera u nadawcy -> dopiero teraz kasujemy lokalnie
  A.logic.onLine("Szepczesz do borii: " + delFrame);
  const r = await p;
  assert.equal(r, true, "deleteRemote rozstrzygnięte sukcesem");
  assert.ok(!A.logic.getContact("Boria").history.includes(entry),
    "wpis zniknął u nadawcy dopiero po echu");
});

test("mcDeleteAll: po echach wszystkich nóg wpis grupowy znika u hosta", async () => {
  const { A, B, C } = await setupThree();
  const sentBefore = A.sent.length;
  const p = A.logic.sendMulticast("Boria", "multi do skasowania", ["Boria", "Celia"]);
  await tick();
  A.logic.onLine("Szepczesz do borii: " + payloadOf(A.sent[A.sent.length - 1]));
  await tick(); await tick();
  // echo drugiej nogi (szeregowo — dopiero po nim p się zamyka)
  A.logic.onLine("Szepczesz do celii: " + payloadOf(A.sent[A.sent.length - 1]));
  await tick();
  B.logic.onLine("Adal szepcze do ciebie: " + payloadOf(A.sent[sentBefore]));
  C.logic.onLine("Adal szepcze do ciebie: " + payloadOf(A.sent[A.sent.length - 1]));
  await p;
  const entry = A.logic.getContact("Boria").history.find((e) => e.dir === "out" && e.text === "multi do skasowania");
  assert.equal(entry.status, "delivered");
  const q = A.logic.mcDeleteAll("Boria", entry);
  await tick();
  // dwie ramki DELETE szeregowo: echo pierwszej zwalnia drugą
  const del1 = payloadOf(A.sent[A.sent.length - 1]);
  B.logic.onLine("Adal szepcze do ciebie: " + del1);
  A.logic.onLine("Szepczesz do borii: " + del1);
  await tick(); await tick();
  const del2 = payloadOf(A.sent[A.sent.length - 1]);
  C.logic.onLine("Adal szepcze do ciebie: " + del2);
  A.logic.onLine("Szepczesz do celii: " + del2);
  await q;
  assert.ok(!A.logic.getContact("Boria").history.includes(entry),
    "wpis grupowy zniknął po oznaczeniu wszystkich nóg");
  for (const leg of entry.recipients) assert.equal(leg.deleted, true, "nogi oznaczone deleted");
});
