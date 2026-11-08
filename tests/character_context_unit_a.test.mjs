// Pakiet A / 4.10: niezmienny token, generacje i zamkniety kontekst.
import { test } from "node:test";
import assert from "node:assert/strict";

test("4.10 token postaci: generacje, niezmiennosc i bledy odczytu", async () => {
  const { createCharacterContext } = await import("../src/arkadia_arkszept/character_context.js");
  let value = " Adal ";
  let fail = false;
  const context = createCharacterContext({
    getItem() {
      if (fail) throw new Error("odczyt odrzucony");
      return value;
    },
  }, "currentCharacter");
  const adal = context.capture();
  assert.equal(adal.name, "Adal");
  assert.equal(adal.prefix, "Adal:");
  assert.equal(adal.generation, 1);
  assert.equal(context.storageKey(adal, "arkusz"), "Adal:arkusz");
  assert.equal(context.isCurrent(adal), true);
  assert.deepEqual(context.refresh(), { changed: false, previous: adal, current: adal });

  value = "Boria";
  const changed = context.refresh();
  const boria = changed.current;
  assert.equal(changed.changed, true);
  assert.equal(changed.previous, adal);
  assert.equal(boria.generation, 2);
  assert.equal(adal.prefix, "Adal:");
  assert.equal(context.isCurrent(adal), false);
  assert.equal(context.isCurrent(boria), true);
  assert.equal(context.storageKey(null, "arkusz"), null);

  fail = true;
  const closed = context.refresh();
  assert.equal(closed.changed, true);
  assert.equal(closed.current, null);
  assert.equal(context.capture(), null);
  assert.equal(context.isCurrent(boria), false);
  assert.equal(context.storageKey(context.capture(), "arkusz"), null);
});
