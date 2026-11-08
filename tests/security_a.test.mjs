// Pakiet A: wymagany CSPRNG, odrzucenie all-zero X25519 i atomowe snapshoty.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import {
  ContactMachine2,
  EntropyPool2,
  armorPayload,
  buildPairAcceptFrame,
  deriveSessionKeys2,
  x25519Base,
} from "../src/arkadia_arkszept/wire.js";

const b64 = (bytes) => Buffer.from(bytes).toString("base64");
const decodeB64 = (value) => new Uint8Array(Buffer.from(value, "base64"));
const fixedPriv = (fill) => new Uint8Array(32).fill(fill);
const fixedPair = (fill) => {
  const priv = fixedPriv(fill);
  return { priv, pub: x25519Base(priv) };
};
const lowOrderPoint = () => {
  const point = new Uint8Array(32);
  point[0] = 1;
  return point;
};

function validSnapshot() {
  return {
    version: 1,
    state: "sparowany",
    verified: false,
    pending: [],
    incoming: null,
    fp8: b64(new Uint8Array(8).fill(3)),
    peerCaps: 0x37,
    session: {
      kSend: b64(new Uint8Array(32).fill(4)),
      kRecv: b64(new Uint8Array(32).fill(5)),
      nextSend: 0,
      lastRecv: -1,
    },
  };
}

function validOffer() {
  return { pub: b64(new Uint8Array(32).fill(6)), priv: b64(new Uint8Array(32).fill(7)) };
}

async function parseSnapshot(value) {
  const wire = await import("../src/arkadia_arkszept/wire.js");
  assert.equal(typeof wire.parseMachineSnapshot2, "function", "brak jedynego parsera snapshotu");
  return wire.parseMachineSnapshot2(value, decodeB64);
}

function makeLogic(options = {}) {
  const storage = options.storage || new Map();
  const sent = [];
  const printed = [];
  const events = [];
  const storageReads = [];
  let randomCalls = 0;
  const logic = createArkszeptLogic({
    sendCommand: async (cmd) => { sent.push(cmd); return true; },
    printLine: (text) => { printed.push(text); },
    storageGet: (key) => {
      storageReads.push(key);
      return storage.has(key) ? storage.get(key) : null;
    },
    storageSet: (key, value) => { storage.set(key, String(value)); return true; },
    storageRemove: (key) => { storage.delete(key); return true; },
    currentChar: () => "adal",
    setTimeoutFn: () => ({}),
    clearTimeoutFn: () => {},
    randomBytes: (n) => {
      randomCalls += 1;
      if (options.randomBytes) return options.randomBytes(n);
      return globalThis.crypto.getRandomValues(new Uint8Array(n));
    },
    cryptoSubtle: globalThis.crypto.subtle,
    onEvent: (name, payload) => { events.push({ name, payload }); },
  });
  logic.init();
  return {
    logic,
    storage,
    sent,
    printed,
    events,
    storageReads,
    randomCalls: () => randomCalls,
  };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 20));

function machineState(machine) {
  return JSON.stringify(machine.snapshot(), (_key, value) => (
    value instanceof Uint8Array ? Array.from(value) : value
  ));
}

// 3.9 — brak zapasowej pary, puli i jej persist w torze tworzenia kluczy.

test("3.9: inicjalizacja nie tworzy zapasowej pary, parowanie pobiera jeden klucz", async () => {
  const ctx = makeLogic();
  assert.equal(ctx.randomCalls(), 0, "inicjalizacja nie wolno generowac klucza na zapas");
  await ctx.logic.addContact("Boria", "borii", "borii");
  const result = await ctx.logic.pair("Boria");
  assert.equal(result.ok, true);
  assert.equal(ctx.randomCalls(), 1);
});

test("3.9: brak CSPRNG zatrzymuje parowanie bez komendy i bez oferty", async () => {
  const ctx = makeLogic({ randomBytes: () => null });
  await tick();
  await ctx.logic.addContact("Boria", "borii", "borii");
  const result = await ctx.logic.pair("Boria");
  assert.equal(result.ok, false);
  assert.equal(result.reason, "Przeglądarka nie udostępniła bezpiecznego generatora liczb losowych");
  assert.equal(ctx.sent.length, 0);
  assert.equal(ctx.logic.getContact("Boria").machine.pending.length, 0);
  assert.equal(ctx.logic.getContact("Boria").machine.state, "niesparowany");
});

test("3.9: tor kluczy nie zapisuje puli entropii", async () => {
  const ctx = makeLogic();
  await ctx.logic.addContact("Boria", "borii", "borii");
  const result = await ctx.logic.pair("Boria");
  assert.equal(result.ok, true);
  await tick();
  assert.equal([...ctx.storage.keys()].some((key) => key.includes("arkszept.v2.entropy")), false);
});

// 3.10 — all-zero jest bledem przed HKDF, a stan parowania pozostaje nietkniety.

test("3.10: deriveSessionKeys2 odrzuca all-zero przed pierwszym HKDF", async () => {
  const own = fixedPair(11);
  let hmacCalls = 0;
  const crypt = {
    hmacSha256: async (key, bytes) => {
      hmacCalls += 1;
      return new Uint8Array(await globalThis.crypto.subtle.sign("HMAC", await globalThis.crypto.subtle.importKey(
        "raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), bytes));
    },
  };
  let error = null;
  try {
    await deriveSessionKeys2(own.priv, own.pub, lowOrderPoint(), crypt);
  } catch (err) {
    error = err;
  }
  assert.equal(hmacCalls, 0, "HKDF nie moze zostac wywolany dla all-zero");
  assert.match(error && error.message, /all-zero shared secret/);
});

test("3.10: rxAccept z all-zero zachowuje oferte, caps, klucze i liczniki", async () => {
  const own = fixedPair(12);
  const machine = new ContactMachine2({ generateKeyPair: () => own, persist: () => true });
  machine.clickPair();
  const before = machineState(machine);
  const result = await machine.rxAccept(lowOrderPoint(), own.pub.slice(0, 8), 0x3f);
  assert.deepEqual(result, { kind: "invalid", reason: "invalid-peer-key" });
  assert.equal(machineState(machine), before);
});

test("3.10: clickAccept z all-zero zachowuje oferte i cala sesje", async () => {
  const own = fixedPair(13);
  const machine = new ContactMachine2({ generateKeyPair: () => own, persist: () => true });
  machine.rxOffer(lowOrderPoint(), 0x19);
  const before = machineState(machine);
  const result = await machine.clickAccept();
  assert.deepEqual(result, { ok: false, reason: "invalid-peer-key" });
  assert.equal(machineState(machine), before);
});

test("3.10: nieprawidlowy PAIR_ACCEPT daje lokalny blad bez odpowiedzi i falszywego sukcesu", async () => {
  const ctx = makeLogic();
  await tick();
  await ctx.logic.addContact("Boria", "borii", "borii");
  assert.equal((await ctx.logic.pair("Boria")).ok, true);
  const contact = ctx.logic.getContact("Boria");
  const offer = contact.machine.pending[0];
  const before = machineState(contact.machine);
  const sentBefore = ctx.sent.length;
  const frame = buildPairAcceptFrame(lowOrderPoint(), offer.pub.slice(0, 8), 0x3f);
  for (const payload of armorPayload(frame, "AAA")) {
    ctx.logic.onLine("Boria szepcze do ciebie: " + payload);
  }
  await tick();
  assert.equal(machineState(contact.machine), before);
  assert.equal(ctx.sent.length, sentBefore);
  assert.equal(ctx.printed.some((text) => text.includes("przyjmuje zaproszenie")), false);
  assert.equal(contact.history.at(-1).text, "Nieprawidłowy klucz publiczny rozmówcy — parowanie i dotychczasowa sesja pozostały bez zmian.");
  assert.equal(contact.history.at(-1).kind, "error");
});

// 3.11 — jeden atomowy schemat odczytu, migracja starego poprawnego zapisu.

test("3.11: parser akceptuje kompletny snapshot wersji 1", async () => {
  const result = await parseSnapshot(validSnapshot());
  assert.equal(result.ok, true);
  assert.equal(result.migrated, false);
  assert.equal(result.snapshot.peerCaps, 0x37);
  assert.deepEqual(result.snapshot.session.nextSend, 0);
  assert.equal(result.snapshot.fp8.length, 8);
});

test("3.11: parser migruje stary zapis i domyslnie ustawia peerCaps 0", async () => {
  const legacy = validSnapshot();
  delete legacy.version;
  delete legacy.peerCaps;
  const result = await parseSnapshot(legacy);
  assert.equal(result.ok, true);
  assert.equal(result.migrated, true);
  assert.equal(result.snapshot.peerCaps, 0);
});

const invalidSnapshots = [
  ["null", () => null],
  ["tablica", () => []],
  ["nieobslugiwana wersja", () => ({ ...validSnapshot(), version: 2 })],
  ["brak peerCaps w wersji 1", () => { const v = validSnapshot(); delete v.peerCaps; return v; }],
  ["nieznany stan", () => ({ ...validSnapshot(), state: "inny" })],
  ["verified niebooleowskie", () => ({ ...validSnapshot(), verified: "false" })],
  ["wiecej niz jedna oferta", () => ({ ...validSnapshot(), pending: [validOffer(), validOffer()] })],
  ["uciety klucz oferty", () => ({ ...validSnapshot(), pending: [{ ...validOffer(), priv: b64(new Uint8Array(31)) }] })],
  ["bledny base64", () => ({ ...validSnapshot(), incoming: "!!!!" })],
  ["counter jako tekst", () => { const v = validSnapshot(); v.session.nextSend = "0"; return v; }],
  ["counter ujemny", () => { const v = validSnapshot(); v.session.nextSend = -1; return v; }],
  ["counter ulamkowy", () => { const v = validSnapshot(); v.session.nextSend = 0.5; return v; }],
  ["counter niebezpieczny", () => { const v = validSnapshot(); v.session.nextSend = Number.MAX_SAFE_INTEGER + 1; return v; }],
  ["lastRecv ponizej -1", () => { const v = validSnapshot(); v.session.lastRecv = -2; return v; }],
  ["peerCaps poza zakresem", () => ({ ...validSnapshot(), peerCaps: 0x40 })],
  ["brak fp8 przy sparowaniu", () => ({ ...validSnapshot(), fp8: null })],
  ["oczekiwanie bez oferty", () => ({ ...validSnapshot(), state: "oczekuje", fp8: null, session: { kSend: null, kRecv: null, nextSend: 0, lastRecv: -1 } })],
  ["niesparowany z oferta", () => ({ ...validSnapshot(), state: "niesparowany", pending: [validOffer()], fp8: null, session: { kSend: null, kRecv: null, nextSend: 0, lastRecv: -1 } })],
  ["niesparowany z kluczami", () => ({ ...validSnapshot(), state: "niesparowany", fp8: null })],
  ["niesparowany zweryfikowany", () => ({ ...validSnapshot(), state: "niesparowany", verified: true, fp8: null, session: { kSend: null, kRecv: null, nextSend: 0, lastRecv: -1 } })],
];

for (const [label, makeValue] of invalidSnapshots) {
  test("3.11: parser atomowo odrzuca " + label, async () => {
    const result = await parseSnapshot(makeValue());
    assert.equal(result.ok, false);
    assert.equal("snapshot" in result, false, "odrzucenie nie moze zwrocic czesci stanu");
    assert.equal(typeof result.reason, "string");
  });
}

for (const [label, snapshot] of [
  ["null", null],
  ["pusty obiekt", {}],
  ["krotka pula", { pool: new Uint8Array(31), events: 64, draws: 0 }],
  ["ujemne zdarzenia", { pool: new Uint8Array(32), events: -1, draws: 0 }],
  ["ulamkowe pobory", { pool: new Uint8Array(32), events: 64, draws: 0.5 }],
  ["licznik jako tekst", { pool: new Uint8Array(32), events: "64", draws: 0 }],
]) {
  test("3.11: EntropyPool2 odrzuca snapshot: " + label, () => {
    assert.throws(
      () => new EntropyPool2({ persist: () => true, snapshot }),
      /EntropyPool2: nieprawidlowy snapshot/,
    );
  });
}

test("3.11: nowy zapis maszyny zawiera wersje 1", async () => {
  const ctx = makeLogic();
  await tick();
  await ctx.logic.addContact("Boria", "borii", "borii");
  const result = await ctx.logic.pair("Boria");
  assert.equal(result.ok, true);
  const raw = ctx.storage.get("adal:arkszept.v2.machine.boria");
  assert.equal(typeof raw, "string");
  assert.equal(JSON.parse(raw).version, 1);
});

test("3.11: uszkodzony zapis nie tworzy sesji, blokuje wysylke i pozostaje w storage", async () => {
  const storage = new Map();
  storage.set("currentCharacter", "adal");
  storage.set("adal:arkszept.contacts", JSON.stringify([{ name: "Boria", genitive: "borii", dative: "borii" }]));
  const damaged = validSnapshot();
  damaged.fp8 = null;
  const raw = JSON.stringify(damaged);
  storage.set("adal:arkszept.v2.machine.boria", raw);
  const ctx = makeLogic({ storage });
  await tick();
  const contact = ctx.logic.getContact("Boria");
  assert.equal(contact.machine.state, "niesparowany");
  assert.equal(contact.machine.session.active, false);
  assert.equal(contact.history.at(-1).text, "Odrzucono uszkodzony zapis szyfrowania. Surowe dane pozostawiono bez zmian. Sparuj ponownie, aby utworzyć nową sesję.");
  const sent = await ctx.logic.sendText("Boria", "nie wolno wyslac");
  assert.equal(sent.ok, false);
  assert.equal(ctx.sent.length, 0);
  assert.equal(ctx.storage.get("adal:arkszept.v2.machine.boria"), raw);
});
