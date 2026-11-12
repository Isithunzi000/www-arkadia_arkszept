import { expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { bootPlayer, waitForCharacterReady } from "./player.mjs";
import { commandMarker, commands } from "./tap.mjs";
import { SCENARIOS } from "../scenarios.mjs";

export const PANEL = "#arkadia-arkszept-panel";
export const NAMES = Object.freeze(["AdamTestowy", "BartekTestowy", "CelinaTestowa"]);
export const CASE_FORMS = Object.freeze({
  AdamTestowy: { genitive: "adama", dative: "adamowi" },
  BartekTestowy: { genitive: "bartka", dative: "bartkowi" },
  CelinaTestowa: { genitive: "celiny", dative: "celinie" },
});

export function normalizeName(name) {
  return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
}

export function scenarioName(id) {
  const scenario = SCENARIOS.find((entry) => entry.id === id);
  if (!scenario) throw new Error("Nieznany scenariusz: " + id);
  return `${scenario.id}: ${scenario.title}`;
}

function environment(workDir) {
  return JSON.parse(readFileSync(path.join(workDir, "environment.json"), "utf8"));
}

export function workDirectory() {
  const value = process.env.ARKSZEPT_E2E_WORKDIR;
  if (!value) throw new Error("Brak ARKSZEPT_E2E_WORKDIR");
  return path.resolve(value);
}

export function tapMarker(workDir = workDirectory()) {
  return commandMarker(environment(workDir).tap);
}

export function tapCommands(player, marker, workDir = workDirectory()) {
  return commands(environment(workDir).tap, { who: player.name, after: marker })
    .map((entry) => entry.command);
}

export async function waitForTapCount(player, marker, expected) {
  await expect.poll(() => tapCommands(player, marker).length, { timeout: 15000 }).toBe(expected);
  return tapCommands(player, marker);
}

export async function withPlayers(names, callback, options = {}) {
  const players = [];
  const workDir = workDirectory();
  let result;
  let failure;
  try {
    for (const name of names) {
      players.push(await bootPlayer({
        name,
        workDir,
        fakeMedia: Boolean(options.fakeMedia),
        initScript: options.initScript,
      }));
    }
    result = await callback(players);
    for (const player of players) expect(player.errors, `Bledy strony: ${player.name}`).toEqual([]);
  } catch (error) {
    failure = error;
  }
  const cleanupErrors = [];
  for (const player of players.reverse()) {
    try { await player.close(); } catch (error) { cleanupErrors.push(error); }
  }
  if (failure) throw failure;
  if (cleanupErrors.length) throw new AggregateError(cleanupErrors, "Blad zamykania graczy");
  return result;
}

export async function seedContact(player, name) {
  const forms = CASE_FORMS[name];
  if (!forms) throw new Error("Brak syntetycznych form dla " + name);
  const result = await player.page.evaluate(([n, genitive, dative]) =>
    window.__arkszept_core.logic.addContact(n, genitive, dative),
  [name, forms.genitive, forms.dative]);
  expect(result.ok, JSON.stringify({ name, reason: result.reason })).toBe(true);
}

export async function seedContacts(players) {
  for (const player of players) {
    for (const peer of players) {
      if (peer.name !== player.name) await seedContact(player, peer.name);
    }
  }
}

export async function backToList(player) {
  const back = player.page.locator(`${PANEL} .back-btn`);
  if (await back.isVisible().catch(() => false)) await back.click();
}

export async function openContact(player, peerPattern) {
  const panel = player.page.locator(PANEL);
  if (!await panel.isVisible().catch(() => false)) await player.panelToggle();
  await expect(panel).toBeVisible();
  const inConversation = await player.page.locator(`${PANEL} .back-btn`).isVisible().catch(() => false);
  if (inConversation) {
    const peer = await player.page.locator(`${PANEL} .peer`).textContent().catch(() => "") || "";
    if (peerPattern.test(peer)) return;
  }
  await backToList(player);
  const row = player.page.locator(`${PANEL} .clist .crow`, { hasText: peerPattern });
  await row.locator(".cmeta").click();
  await expect(player.page.locator(`${PANEL} .peer`)).toBeVisible();
}

export async function sendViaComposer(player, peerPattern, text) {
  await openContact(player, peerPattern);
  const textarea = player.page.locator(`${PANEL} .composer textarea`);
  await textarea.fill(text);
  await textarea.press("Enter");
}

export async function historyOf(player, key, dir = null) {
  return player.page.evaluate(([name, direction]) => {
    const contact = window.__arkszept_core.logic.getContact(name);
    if (!contact) return [];
    return direction ? contact.history.filter((entry) => entry.dir === direction) : contact.history;
  }, [key, dir]);
}

export async function waitForHistory(player, key, predicate) {
  await expect.poll(async () => predicate(await historyOf(player, key)), { timeout: 20000 }).toBe(true);
}

export async function waitForSession(player, key, active = true) {
  await player.page.waitForFunction(([name, expected]) => {
    const contact = window.__arkszept_core.logic.getContact(name);
    return Boolean(contact) && Boolean(contact.machine?.session?.active) === expected;
  }, [key, active], { timeout: 20000 });
}

export async function fingerprint(player, key) {
  return player.page.evaluate((name) => {
    const contact = window.__arkszept_core.logic.getContact(name);
    const bytes = contact?.machine?.fp8;
    return bytes ? btoa(String.fromCharCode(...bytes)) : null;
  }, key);
}

export async function relogin(player) {
  const login = player.page.locator("#login_body");
  if (await login.isVisible().catch(() => false)) {
    await player.page.fill("#input_connect_login", player.name);
    await player.page.fill("#input_connect_password", "haslo-syntetyczne-e2e");
    await player.page.locator("#button_login").click();
  }
  await player.page.waitForSelector("html.game", { timeout: 30000 });
  await player.page.waitForFunction(() => Boolean(window.__arkszept_shim), null, { timeout: 30000 });
  await player.page.waitForFunction(() => Boolean(window.__arkszept_core), null, { timeout: 30000 });
  await waitForCharacterReady(player.page, player.name);
}

export async function menuClick(player, action) {
  await player.page.locator(`${PANEL} .menu-btn`).click();
  await player.page.locator(`${PANEL} .menu-item[data-action="${action}"]`).click();
}

export async function unpairViaMenu(player) {
  await menuClick(player, "unpair");
  await player.page.locator(`${PANEL} .menu-item[data-action="unpair-yes"]`).click();
}

export async function setBearer(player, bearer) {
  const label = bearer === "szept" ? "Szept" : "Telepatia";
  await player.page.locator(`${PANEL} .peer .bearer-chip`).click();
  await player.page.locator(`${PANEL} .bearer-menu .menu-item`, { hasText: label }).click();
  await expect(player.page.locator(`${PANEL} .peer .bearer-chip`)).toContainText(label);
}
