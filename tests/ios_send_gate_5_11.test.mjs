import { test } from "node:test";
import assert from "node:assert/strict";

import { createIosPreviewState, IMG_STATE_EMPTY } from "../src/arkadia_arkszept/ios_state.js";

function finalPreview(extra = {}) {
  return Object.assign({
    encoded: new Uint8Array([1, 2, 3]),
    format: 3,
    width: 2,
    height: 2,
    caption: "",
  }, extra);
}

function publishReady(st, extra = {}) {
  const generation = st.beginPick();
  assert.equal(st.publishFinal(generation, finalPreview(extra)), true);
  return generation;
}

test("5.11: niekompletny final nie moze otworzyc stanu gotowosci", () => {
  const invalid = [
    null,
    finalPreview({ provisional: true }),
    finalPreview({ format: 1 }),
    finalPreview({ encoded: new Uint8Array(0) }),
    finalPreview({ encoded: [1, 2, 3] }),
    finalPreview({ width: 0 }),
    finalPreview({ height: Number.NaN }),
    finalPreview({ caption: undefined }),
  ];
  for (const candidate of invalid) {
    const st = createIosPreviewState();
    const generation = st.beginPick();
    assert.equal(st.publishFinal(generation, candidate), false);
    assert.equal(st.state, IMG_STATE_EMPTY);
    assert.equal(st.canSend(), false);
    assert.equal(st.snapshot(), null);
  }
});

test("5.11: final dostaje biezaca generacje i rewizje", () => {
  const st = createIosPreviewState();
  const source = finalPreview();
  const generation = st.beginPick();
  assert.equal(st.publishFinal(generation, source), true);
  assert.notEqual(st.preview, source, "publikacja tworzy wlasny rekord podgladu");
  assert.equal(st.preview.generation, generation);
  assert.ok(Number.isSafeInteger(st.preview.revision));
  assert.equal(st.canSend(), true);
});

test("5.11: canSend odrzuca uszkodzony lub nieaktualny rekord", () => {
  const st = createIosPreviewState();
  publishReady(st);
  const valid = st.preview.encoded;
  st.preview.encoded = new Uint8Array(0);
  assert.equal(st.canSend(), false, "puste bajty zamykaja wysylke");
  st.preview.encoded = valid;
  assert.equal(st.canSend(), true);
  st.preview.generation += 1;
  assert.equal(st.canSend(), false, "obca generacja zamyka wysylke");
});

test("5.11: podpis zmienia tylko pole nalezace do biezacego podgladu", () => {
  const st = createIosPreviewState();
  publishReady(st);
  const detached = st.preview;
  assert.equal(st.updateCaption(detached, "aktualny"), true);
  assert.equal(st.preview.caption, "aktualny");

  publishReady(st);
  assert.equal(st.updateCaption(detached, "stary"), false);
  assert.equal(st.preview.caption, "", "odlaczone pole nie zmienia nowego finalu");
  assert.equal(st.updateCaption(st.preview, 42), false, "podpis musi byc tekstem");
});

test("5.11: migawka wysylki kopiuje takze bajty obrazu", () => {
  const st = createIosPreviewState();
  publishReady(st);
  const snapshot = st.snapshot();
  assert.ok(snapshot);
  assert.ok(Object.isFrozen(snapshot));
  assert.notEqual(snapshot, st.preview);
  assert.notEqual(snapshot.encoded, st.preview.encoded);

  st.preview.encoded[0] = 99;
  assert.equal(snapshot.encoded[0], 1, "pozniejsza edycja podgladu nie zmienia migawki");
  snapshot.encoded[1] = 88;
  assert.equal(st.preview.encoded[1], 2, "edycja bajtow migawki nie zmienia podgladu");
});
