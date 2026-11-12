import { expect, test } from "@playwright/test";
import {
  historyOf,
  NAMES,
  normalizeName,
  openContact,
  PANEL,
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
} from "../lib/ui.mjs";

const TWO = NAMES.slice(0, 2);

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

async function menuAction(player, action) {
  await player.page.locator(`${PANEL} .menu-btn`).click();
  await player.page.locator(`${PANEL} .menu-item[data-action="${action}"]`).click();
}

async function setNoEcho(sender, receiver) {
  await sender.sendCommand(`hubctl flag ${receiver.name} noecho on`);
  await expect.poll(() => sender.page.locator("body").textContent()).toContain("Ok.");
}

async function react(player, message, emoji) {
  const row = player.page.locator(`${PANEL} .hist .row`, { hasText: message }).first();
  await row.locator(".react-btn").click();
  await row.locator(".react-row .react-pick", { hasText: emoji }).first().click();
}

async function reactionsOf(player, message) {
  const row = player.page.locator(`${PANEL} .hist .row`, { hasText: message }).first();
  const reactions = row.locator(".reactions");
  return await reactions.count() ? await reactions.textContent() || "" : "";
}

test(scenarioName("H01"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    const peerA = normalizeName(bartek.name);
    const peerB = normalizeName(adam.name);
    await seedContacts(players);
    await pair(adam, bartek);
    await sendViaComposer(adam, /bartek/i, "h01-przed-wyczyszczeniem");
    await waitForHistory(bartek, peerB, (history) => history.some((entry) =>
      entry.dir === "in" && entry.text === "h01-przed-wyczyszczeniem"));
    await adam.page.clock.install();
    await setNoEcho(adam, bartek);
    const markerA = tapMarker();
    const markerB = tapMarker();

    await menuAction(adam, "wipe");
    await adam.page.locator(`${PANEL} .menu-item[data-action="wipe-yes"]`).click();
    await waitForHistory(adam, peerA, (history) => history.length === 0);
    await waitForHistory(bartek, peerB, (history) => history.some((entry) =>
      entry.dir === "info" && /wyczyszczona/i.test(entry.text || "")));
    expect(await waitForTapCount(adam, markerA, 1)).toHaveLength(1);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);

    await adam.page.clock.fastForward(6000);
    await adam.page.clock.resume();
    expect(await historyOf(adam, peerA)).toEqual([]);
    expect(tapCommands(adam, markerA)).toHaveLength(1);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
    expect((await historyOf(bartek, peerB)).some((entry) =>
      entry.dir === "info" && /wyczyszczona/i.test(entry.text || ""))).toBe(true);
  });
});


test(scenarioName("H02"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    const peerA = normalizeName(bartek.name);
    const peerB = normalizeName(adam.name);
    const kept = "h02-pozostala-wiadomosc";
    const removed = "h02-wiadomosc-do-usuniecia";
    await seedContacts(players);
    await pair(adam, bartek);
    await sendViaComposer(adam, /bartek/i, kept);
    await waitForHistory(bartek, peerB, (history) => history.some((entry) =>
      entry.dir === "in" && entry.text === kept));
    await sendViaComposer(adam, /bartek/i, removed);
    await waitForHistory(bartek, peerB, (history) => history.some((entry) =>
      entry.dir === "in" && entry.text === removed));
    await react(adam, kept, "👍");
    await expect.poll(() => reactionsOf(adam, kept)).toContain("👍 ja");
    await expect.poll(() => reactionsOf(bartek, kept)).toContain("👍");
    const markerA = tapMarker();
    const markerB = tapMarker();

    const row = adam.page.locator(`${PANEL} .hist .row`, { hasText: removed }).first();
    await row.locator(".msg-del").click();
    await adam.page.locator(`${PANEL} .hist .msg-confirm button`, { hasText: "Usuń u obu stron" }).click();
    await expect.poll(async () => (await historyOf(adam, peerA)).some((entry) =>
      entry.text === removed)).toBe(false);
    await waitForHistory(bartek, peerB, (history) =>
      !history.some((entry) => entry.text === removed) && history.some((entry) =>
        entry.dir === "info" && /usunął wiadomość/i.test(entry.text || "")));
    expect(await waitForTapCount(adam, markerA, 1)).toHaveLength(1);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);

    expect((await historyOf(adam, peerA)).some((entry) => entry.text === kept)).toBe(true);
    expect((await historyOf(bartek, peerB)).some((entry) => entry.text === kept)).toBe(true);
    expect(await reactionsOf(adam, kept)).toContain("👍 ja");
    expect(await reactionsOf(bartek, kept)).toContain("👍");
    expect(tapCommands(adam, markerA)).toHaveLength(1);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
  });
});


test(scenarioName("H03"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    const peerB = normalizeName(adam.name);
    const message = "h03-zmiana-reakcji";
    await seedContacts(players);
    await pair(adam, bartek);
    await sendViaComposer(adam, /bartek/i, message);
    await waitForHistory(bartek, peerB, (history) => history.some((entry) =>
      entry.dir === "in" && entry.text === message));
    const markerA = tapMarker();
    const markerB = tapMarker();

    await react(adam, message, "👍");
    await expect.poll(() => reactionsOf(adam, message)).toContain("👍 ja");
    await expect.poll(() => reactionsOf(bartek, message)).toContain("👍");
    expect(await waitForTapCount(adam, markerA, 1)).toHaveLength(1);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);

    const markerSecondA = tapMarker();
    await react(adam, message, "❤️");
    await expect.poll(() => reactionsOf(adam, message)).toContain("❤️ ja");
    await expect.poll(() => reactionsOf(bartek, message)).toContain("❤️");
    expect(await reactionsOf(adam, message)).not.toContain("👍");
    expect(await reactionsOf(bartek, message)).not.toContain("👍");
    expect(await waitForTapCount(adam, markerSecondA, 1)).toHaveLength(1);
    expect(tapCommands(adam, markerA)).toHaveLength(2);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
  });
});


test(scenarioName("U01"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    const peerA = normalizeName(bartek.name);
    const peerB = normalizeName(adam.name);
    await seedContacts(players);
    await pair(adam, bartek);
    const markerA = tapMarker();
    const markerB = tapMarker();

    await menuAction(adam, "unpair");
    await adam.page.locator(`${PANEL} .menu-item[data-action="unpair-yes"]`).click();
    await waitForSession(adam, peerA, false);
    await waitForSession(bartek, peerB, false);
    expect(await waitForTapCount(adam, markerA, 1)).toHaveLength(1);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);

    await adam.page.reload({ waitUntil: "load" });
    await relogin(adam);
    await waitForSession(adam, peerA, false);
    await waitForSession(bartek, peerB, false);
    expect(tapCommands(adam, markerA)).toHaveLength(1);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
  });
});


test(scenarioName("U02"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    const peerA = normalizeName(bartek.name);
    const peerB = normalizeName(adam.name);
    await seedContacts(players);
    await pair(adam, bartek);
    await adam.page.clock.install();
    const markerA = tapMarker();
    const markerB = tapMarker();

    await menuAction(adam, "unpair-local");
    await adam.page.locator(`${PANEL} .menu-item[data-action="unpair-local-yes"]`).click();
    await waitForSession(adam, peerA, false);
    await waitForSession(bartek, peerB, true);
    expect(tapCommands(adam, markerA)).toHaveLength(0);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);

    await adam.page.clock.fastForward(10000);
    await adam.page.clock.resume();
    await waitForSession(adam, peerA, false);
    await waitForSession(bartek, peerB, true);
    expect(tapCommands(adam, markerA)).toHaveLength(0);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
  });
});
