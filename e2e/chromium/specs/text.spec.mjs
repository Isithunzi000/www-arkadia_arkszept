import { expect, test } from "@playwright/test";
import {
  historyOf,
  NAMES,
  normalizeName,
  openContact,
  PANEL,
  scenarioName,
  seedContacts,
  sendViaComposer,
  tapCommands,
  tapMarker,
  waitForHistory,
  waitForSession,
  waitForTapCount,
  withPlayers,
} from "../lib/ui.mjs";

const TWO = NAMES.slice(0, 2);
const THREE = NAMES.slice(0, 3);

async function pair(sender, receiver) {
  const senderPeer = normalizeName(receiver.name);
  const receiverPeer = normalizeName(sender.name);
  await openContact(sender, new RegExp(receiver.name, "i"));
  await sender.page.locator(`${PANEL} .pairzone button`, { hasText: "Sparuj" }).click();
  await openContact(receiver, new RegExp(sender.name, "i"));
  await expect(receiver.page.locator(`${PANEL} .pairzone button`, { hasText: "Akceptuj" })).toBeVisible();
  await receiver.page.locator(`${PANEL} .pairzone button`, { hasText: "Akceptuj" }).click();
  await waitForSession(sender, senderPeer);
  await waitForSession(receiver, receiverPeer);
}

async function selectTtl30(player) {
  await player.page.locator(`${PANEL} .ttl-btn`).click();
  await player.page.locator(`${PANEL} .ttl-view .ttl-item`, { hasText: "30 sekund" }).click();
  await expect(player.page.locator(`${PANEL} .status`)).toContainText("Znikające wiadomości: 30 sekund");
  await player.page.locator(`${PANEL} .ttl-view .ttl-back`).click();
}

async function advance31Seconds(player) {
  await player.page.clock.install();
  await player.page.clock.fastForward(31000);
  await player.page.clock.resume();
}

async function groupEntries(player, message) {
  return player.page.evaluate((text) => {
    const logic = window.__arkszept_core.logic;
    return logic.listContacts().flatMap((name) => logic.getContact(name)?.history || [])
      .filter((entry) => entry.dir === "out" && entry.text === text && entry.recipients);
  }, message);
}

test(scenarioName("T01"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    const peerA = normalizeName(bartek.name);
    const peerB = normalizeName(adam.name);
    await seedContacts(players);
    await pair(adam, bartek);
    const markerA = tapMarker();
    const markerB = tapMarker();
    const message = "t01-jedna-linia";
    await sendViaComposer(adam, /bartek/i, message);
    await waitForHistory(adam, peerA, (history) => history.some((entry) =>
      entry.dir === "out" && entry.text === message && entry.status === "wyslano"));
    await waitForHistory(bartek, peerB, (history) => history.some((entry) =>
      entry.dir === "in" && entry.text === message));
    expect(await waitForTapCount(adam, markerA, 1)).toHaveLength(1);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
    const outgoing = (await historyOf(adam, peerA)).find((entry) =>
      entry.dir === "out" && entry.text === message);
    const incoming = (await historyOf(bartek, peerB)).find((entry) =>
      entry.dir === "in" && entry.text === message);
    expect(outgoing.status).toBe("wyslano");
    expect(incoming.text).toBe(message);
    expect(tapCommands(adam, markerA)).toHaveLength(1);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
  });
});


test(scenarioName("T02"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    const peerA = normalizeName(bartek.name);
    const peerB = normalizeName(adam.name);
    await seedContacts(players);
    await pair(adam, bartek);
    await selectTtl30(adam);
    const markerA = tapMarker();
    const markerB = tapMarker();
    const message = "t02-wiadomosc-czasowa";
    await sendViaComposer(adam, /bartek/i, message);
    await waitForHistory(adam, peerA, (history) => history.some((entry) =>
      entry.dir === "out" && entry.text === message && entry.status === "wyslano" && entry.ttlSec === 30));
    const timed = bartek.page.locator(`${PANEL} .hist .row.msg-timed`);
    await expect(timed).toHaveCount(1);
    await expect(bartek.page.locator(`${PANEL} .hist`)).not.toContainText(message);
    await timed.click();
    await waitForHistory(bartek, peerB, (history) => history.some((entry) =>
      entry.dir === "in" && entry.text === message && entry.ttlSec === 30 && Number.isFinite(entry.expiresAt)));
    expect(await waitForTapCount(adam, markerA, 1)).toHaveLength(1);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);

    await advance31Seconds(adam);
    await expect.poll(async () => (await historyOf(adam, peerA)).some((entry) =>
      entry.dir === "out" && entry.text === message)).toBe(false);
    expect((await historyOf(bartek, peerB)).some((entry) =>
      entry.dir === "in" && entry.text === message)).toBe(true);
    expect(tapCommands(adam, markerA)).toHaveLength(1);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);

    await advance31Seconds(bartek);
    await expect.poll(async () => (await historyOf(bartek, peerB)).some((entry) =>
      entry.dir === "in" && entry.text === message)).toBe(false);
    expect(tapCommands(adam, markerA)).toHaveLength(1);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
  });
});


test(scenarioName("T03"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    const peerA = normalizeName(bartek.name);
    const peerB = normalizeName(adam.name);
    await seedContacts(players);
    await pair(adam, bartek);
    const markerA = tapMarker();
    const markerB = tapMarker();
    const message = "t03-wieloczesciowa-" + "abcdefghij".repeat(240);
    await sendViaComposer(adam, /bartek/i, message);
    await waitForHistory(adam, peerA, (history) => history.some((entry) =>
      entry.dir === "out" && entry.text === message && entry.status === "wyslano"));
    await waitForHistory(bartek, peerB, (history) => history.filter((entry) =>
      entry.dir === "in" && entry.text === message).length === 1);
    await expect.poll(() => tapCommands(adam, markerA).length).toBeGreaterThan(1);
    const commandsA = tapCommands(adam, markerA);
    const parts = commandsA.length;
    expect(parts).toBeGreaterThan(1);
    expect(tapCommands(adam, markerA)).toHaveLength(parts);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
    const outgoing = (await historyOf(adam, peerA)).filter((entry) =>
      entry.dir === "out" && entry.text === message);
    const incoming = (await historyOf(bartek, peerB)).filter((entry) =>
      entry.dir === "in" && entry.text === message);
    expect(outgoing).toHaveLength(1);
    expect(outgoing[0].status).toBe("wyslano");
    expect(incoming).toHaveLength(1);
    expect(incoming[0].text).toBe(message);
  });
});


test(scenarioName("T04"), async () => {
  await withPlayers(THREE, async (players) => {
    const [adam, bartek, celina] = players;
    const peerB = normalizeName(adam.name);
    const peerC = normalizeName(adam.name);
    await seedContacts(players);
    await pair(adam, bartek);
    await pair(adam, celina);
    const markerA = tapMarker();
    const markerB = tapMarker();
    const markerC = tapMarker();

    await adam.page.locator(`${PANEL} .do-btn`).click();
    for (const player of [bartek, celina]) {
      const checkbox = adam.page.locator(`${PANEL} .pick-item`, { hasText: player.name })
        .locator('input[type="checkbox"]');
      if (!await checkbox.isChecked()) await checkbox.click();
    }

    const message = "t04-dwoch-odbiorcow";
    const textarea = adam.page.locator(`${PANEL} .composer textarea`);
    await textarea.fill(message);
    await textarea.press("Enter");
    await expect.poll(async () => (await groupEntries(adam, message))
      .filter((entry) => entry.status === "wyslano").length).toBe(1);
    await waitForHistory(bartek, peerB, (history) => history.filter((entry) =>
      entry.dir === "in" && entry.text === message).length === 1);
    await waitForHistory(celina, peerC, (history) => history.filter((entry) =>
      entry.dir === "in" && entry.text === message).length === 1);
    expect(await waitForTapCount(adam, markerA, 2)).toHaveLength(2);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
    expect(tapCommands(celina, markerC)).toHaveLength(0);

    const groups = await groupEntries(adam, message);
    expect(groups).toHaveLength(1);
    expect(groups[0].status).toBe("wyslano");
    expect(groups[0].recipients).toHaveLength(2);
    expect(groups[0].recipients.every((leg) => leg.status === "wyslano")).toBe(true);
    expect(groups[0].recipients.map((leg) => leg.name).sort()).toEqual(
      [bartek.name, celina.name].map(normalizeName).sort());
    expect(tapCommands(adam, markerA)).toHaveLength(2);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
    expect(tapCommands(celina, markerC)).toHaveLength(0);
  });
});
