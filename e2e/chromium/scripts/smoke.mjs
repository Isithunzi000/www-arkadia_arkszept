import assert from "node:assert/strict";
import path from "node:path";
import globalSetup from "../global-setup.mjs";
import globalTeardown from "../global-teardown.mjs";
import { bootPlayer } from "../lib/player.mjs";

let player;
try {
  await globalSetup();
  const work = path.resolve(process.env.ARKSZEPT_E2E_WORKDIR);
  player = await bootPlayer({ name: "AdamTestowy", workDir: work });
  const state = await player.page.evaluate(() => ({
    character: window.Game?.data?.char?.name,
    shim: Boolean(window.__arkszept_shim),
    core: Boolean(window.__arkszept_core),
    storedFallback: localStorage.getItem("currentCharacter"),
  }));
  assert.equal(state.character, "AdamTestowy");
  assert.equal(state.shim, true);
  assert.equal(state.core, true);
  assert.equal(state.storedFallback, null);
  await player.panelToggle();
  await player.page.locator("#arkadia-arkszept-panel").waitFor({ state: "visible" });
  assert.equal(await player.page.locator("#arkadia-arkszept-panel").count(), 1);
  assert.deepEqual(player.errors, []);
  console.log(JSON.stringify({ result: "OK", character: state.character, panels: 1 }));
} finally {
  if (player) await player.close();
  await globalTeardown();
}
