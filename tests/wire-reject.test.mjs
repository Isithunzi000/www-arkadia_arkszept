// B6 (port tests/wire-reject.test.mjs rp 4.0.4): ramka PAIR_REJECT (0x05) —
// build/parse roundtrip i semantyka maszyny. Reject kasuje NADAWCĘ oferty
// (jego pending); odrzucający czyści incoming. Guard anty-spam: reject bez
// oczekującej oferty = ignored, bez zmian stanu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPairRejectFrame, parseFrame2, ContactMachine2 } from "../src/arkadia_arkszept/wire.js";

const KP = { pub: new Uint8Array(32).fill(1), priv: new Uint8Array(32).fill(2) };
const KP2 = { pub: new Uint8Array(32).fill(3), priv: new Uint8Array(32).fill(4) };

function mkMachine(kp = KP, caps = 0x37, snap = null) {
  return new ContactMachine2({
    generateKeyPair: () => ({ pub: kp.pub.slice(), priv: kp.priv.slice() }),
    persist: () => true,
    snapshot: snap,
    caps,
  });
}

test("buildPairRejectFrame: pusta ramka 0x05, roundtrip parse", () => {
  const frame = buildPairRejectFrame();
  assert.equal(frame.length, 1);
  assert.equal(frame[0], 0x05);
  const parsed = parseFrame2(frame);
  assert.equal(parsed.type, "reject");
});

test("parseFrame2: reject z dlugoscia != 1 odrzucone", () => {
  assert.equal(parseFrame2(new Uint8Array([0x05, 0x00])), null);
  assert.equal(parseFrame2(new Uint8Array([0x02, 0x00])), null, "stare typy nietknięte");
});

test("rxReject: brak oferty = ignored, stan nietkniety", () => {
  const m = mkMachine();
  const r = m.rxReject();
  assert.equal(r.kind, "ignored");
  assert.equal(m.state, "niesparowany");
});

test("rxReject: kasuje jedyna oferte, stan wraca z oczekuje", () => {
  const m = mkMachine();
  m.clickPair();
  assert.equal(m.state, "oczekuje");
  const r = m.rxReject();
  assert.equal(r.kind, "rejected");
  assert.equal(m.pendingCount, 0);
  assert.equal(m.state, "niesparowany");
});

test("rxReject: skrzyzowane oferty — czysci pending, incoming zostaje", () => {
  const m = mkMachine();
  m.clickPair(); // nasza oferta wisi
  m.rxOffer(KP2.pub); // rozmowca wyslal nam oferte naraz
  const r = m.rxReject(); // rozmowca odrzucil nasza oferte
  assert.equal(r.kind, "rejected");
  assert.equal(m.pendingCount, 0);
  assert.equal(m.state, "niesparowany");
  assert.notEqual(m.incoming, null, "oferta rozmowcy zostaje do akceptacji");
});

test("4.6: clearIncomingOffer zwraca wynik, a brak oferty jest jednoznaczny", () => {
  const m = mkMachine();
  m.rxOffer(KP2.pub);
  assert.notEqual(m.incoming, null);
  assert.deepEqual(m.clearIncomingOffer(), { ok: true });
  assert.equal(m.incoming, null);
  assert.deepEqual(m.clearIncomingOffer(), { ok: false, reason: "brak oferty do odrzucenia" });
});
