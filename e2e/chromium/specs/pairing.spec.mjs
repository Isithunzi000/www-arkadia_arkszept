import { expect, test } from "@playwright/test";
import {
  fingerprint,
  historyOf,
  openContact,
  relogin,
  scenarioName,
  seedContacts,
  sendViaComposer,
  tapCommands,
  tapMarker,
  waitForHistory,
  waitForSession,
  waitForTapCount,
  withPlayers,
  normalizeName,
  PANEL,
} from "../lib/ui.mjs";

const TWO = ["AdamTestowy", "BartekTestowy"];
const PEER_A = normalizeName(TWO[1]);
const PEER_B = normalizeName(TWO[0]);

async function offer(players) {
  const [adam, bartek] = players;
  await openContact(adam, /bartek/i);
  await adam.page.locator(`${PANEL} .pairzone button`, { hasText: "Sparuj" }).click();
  await openContact(bartek, /adam/i);
  await expect(bartek.page.locator(`${PANEL} .pairzone button`, { hasText: "Akceptuj" })).toBeVisible();
}

async function pair(players) {
  const [adam, bartek] = players;
  await offer(players);
  await bartek.page.locator(`${PANEL} .pairzone button`, { hasText: "Akceptuj" }).click();
  await waitForSession(adam, PEER_A);
  await waitForSession(bartek, PEER_B);
}

test(scenarioName("P01"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    await seedContacts(players);
    const markerA = tapMarker();
    const markerB = tapMarker();
    await pair(players);
    const commandsA = await waitForTapCount(adam, markerA, 1);
    const commandsB = await waitForTapCount(bartek, markerB, 1);
    expect(commandsA[0]).toMatch(/^szepnij bartkowi 123ABD/);
    expect(commandsB[0]).toMatch(/^szepnij adamowi 123ABD/);
    const fpA = await fingerprint(adam, PEER_A);
    const fpB = await fingerprint(bartek, PEER_B);
    expect(fpA).toBeTruthy();
    expect(fpA).toBe(fpB);
    expect(tapCommands(adam, markerA)).toHaveLength(1);
    expect(tapCommands(bartek, markerB)).toHaveLength(1);
  });
});

test(scenarioName("P02"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    await seedContacts(players);
    const markerA = tapMarker();
    const markerB = tapMarker();
    await offer(players);
    await bartek.page.locator(`${PANEL} .pairzone button`, { hasText: "Odrzuć" }).click();
    await waitForHistory(adam, PEER_A, (history) => history.some((entry) =>
      entry.dir === "info" && entry.text.includes("Odrzucono ofertę parowania przez")));
    await waitForHistory(bartek, PEER_B, (history) => history.some((entry) =>
      entry.dir === "info" && entry.text.includes("Odrzucono ofertę parowania od")));
    await waitForSession(adam, PEER_A, false);
    await waitForSession(bartek, PEER_B, false);
    expect(await waitForTapCount(adam, markerA, 1)).toHaveLength(1);
    expect(await waitForTapCount(bartek, markerB, 1)).toHaveLength(1);
    expect((await historyOf(adam, PEER_A)).some((entry) => entry.dir === "in")).toBe(false);
  });
});

test(scenarioName("P03"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    await seedContacts(players);
    const markerA = tapMarker();
    const markerB = tapMarker();
    await offer(players);
    await waitForTapCount(adam, markerA, 1);
    await expect(adam.page.locator(`${PANEL} .pairzone button`, { hasText: "Sparuj" })).toHaveCount(0);
    const duplicate = await adam.page.evaluate((name) => window.__arkszept_core.logic.pair(name), PEER_A);
    expect(duplicate.ok).toBe(false);
    expect(tapCommands(adam, markerA)).toHaveLength(1);
    await adam.page.locator(`${PANEL} .pairzone button`, { hasText: "Anuluj ofertę" }).click();
    await expect(adam.page.locator(`${PANEL} .pairzone button`, { hasText: "Sparuj" })).toBeVisible();
    expect(tapCommands(adam, markerA)).toHaveLength(1);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
    await adam.page.locator(`${PANEL} .pairzone button`, { hasText: "Sparuj" }).click();
    await waitForTapCount(adam, markerA, 2);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
  });
});

test(scenarioName("P04"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    await seedContacts(players);
    await pair(players);
    await bartek.page.evaluate(() => {
      const key = Object.keys(localStorage).find((name) => name.includes("arkszept.v2.machine"));
      if (!key) throw new Error("Brak migawki maszyny");
      const snapshot = JSON.parse(localStorage.getItem(key));
      snapshot.session.kRecv = snapshot.session.kSend;
      localStorage.setItem(key, JSON.stringify(snapshot));
    });
    await bartek.page.reload();
    await relogin(bartek);
    await sendViaComposer(adam, /bartek/i, "p04-kontrola-rozjazdu");
    await bartek.page.waitForFunction((name) => {
      const contact = window.__arkszept_core.logic.getContact(name);
      return contact?.desync === true;
    }, PEER_B, { timeout: 20000 });
    await openContact(bartek, /adam/i);
    const markerA = tapMarker();
    const markerB = tapMarker();
    await bartek.page.locator(`${PANEL} .pairzone button`, { hasText: "Napraw szyfrowanie" }).click();
    await waitForHistory(adam, PEER_A, (history) => history.some((entry) =>
      entry.dir === "info" && entry.text.includes("Rozmówca naprawił szyfrowanie")));
    await waitForSession(adam, PEER_A, false);
    await waitForSession(bartek, PEER_B, false);
    expect(await waitForTapCount(bartek, markerB, 1)).toHaveLength(1);
    expect(tapCommands(adam, markerA)).toHaveLength(0);
    await expect(adam.page.locator(`${PANEL} .pairzone button`, { hasText: "Akceptuj" })).toHaveCount(0);
    expect(tapCommands(adam, markerA)).toHaveLength(0);
    expect(tapCommands(bartek, markerB)).toHaveLength(1);
  });
});
