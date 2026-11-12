import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import WebSocket from "ws";
import { commands as readTapCommands } from "../lib/tap.mjs";
import { decodeFrame, encodeFrame, gmcp, parseIncoming } from "../server/hub.mjs";
import { estimateMsgLines } from "../../../src/arkadia_arkszept/wire.js";
import {
  fingerprint,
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
  unpairViaMenu,
  waitForHistory,
  waitForSession,
  waitForTapCount,
  withPlayers,
  workDirectory,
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

function allTapCommands(player, marker) {
  const environment = JSON.parse(readFileSync(path.join(workDirectory(), "environment.json"), "utf8"));
  return readTapCommands(environment.tap, {
    who: player.name,
    after: marker,
    pluginOnly: false,
  }).map((entry) => entry.command);
}

async function setWhisperBlocked(player, receiver, blocked) {
  const marker = tapMarker();
  await player.page.evaluate((command) => window.__arkszept_shim.sendQuiet(command),
    `hubctl flag ${receiver.name} szeptblok ${blocked ? "on" : "off"}`);
  await expect.poll(() => allTapCommands(player, marker), { timeout: 10000 })
    .toEqual([`hubctl flag ${receiver.name} szeptblok ${blocked ? "on" : "off"}`]);
}

async function openRawPlayer(player) {
  const ws = new WebSocket("wss://127.0.0.1:443/wss", { rejectUnauthorized: false });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Timeout polaczenia testowego")), 10000);
    ws.once("open", () => { clearTimeout(timer); resolve(); });
    ws.once("error", (error) => { clearTimeout(timer); reject(error); });
  });
  const loggedIn = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Timeout char.info testowego")), 10000);
    ws.on("message", (data) => {
      const incoming = parseIncoming(decodeFrame(data.toString()));
      if (incoming.gmcp.some((message) => message.pkg === "char.info")) {
        clearTimeout(timer);
        resolve();
      }
    });
    ws.once("error", (error) => { clearTimeout(timer); reject(error); });
  });
  ws.send(encodeFrame(gmcp("char.login", { name: player.name })));
  await loggedIn;
  return ws;
}

async function replayCommands(player, commandList, marker) {
  const ws = await openRawPlayer(player);
  try {
    for (const command of commandList) ws.send(encodeFrame(command + "\r\n"));
    await waitForTapCount(player, marker, commandList.length);
  } finally {
    ws.terminate();
  }
}

async function installOpenProbe(player, peer) {
  await player.page.evaluate((name) => {
    const session = window.__arkszept_core.logic.getContact(name).machine.session;
    window.__lastSessionOpen = null;
    const original = session.open.bind(session);
    session.open = async (...args) => {
      const result = await original(...args);
      window.__lastSessionOpen = result.kind;
      return result;
    };
  }, peer);
}

async function lastOpenKind(player) {
  return player.page.evaluate(() => window.__lastSessionOpen);
}

test(scenarioName("R01"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    const peerA = normalizeName(bartek.name);
    const peerB = normalizeName(adam.name);
    await seedContacts(players);
    await pair(adam, bartek);
    await openContact(bartek, /adam/i);
    const markerA = tapMarker();
    const markerB = tapMarker();
    const text = "r01-poprawna-wiadomosc";

    await sendViaComposer(adam, /bartek/i, text);
    await waitForHistory(bartek, peerB, (history) => history.some((entry) =>
      entry.dir === "in" && entry.text === text));
    expect(await waitForTapCount(adam, markerA, 1)).toHaveLength(1);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
    const outgoing = (await historyOf(adam, peerA)).filter((entry) =>
      entry.dir === "out" && entry.text === text);
    const incoming = (await historyOf(bartek, peerB)).filter((entry) =>
      entry.dir === "in" && entry.text === text);
    expect(outgoing).toHaveLength(1);
    expect(outgoing[0].status).toBe("wyslano");
    expect(incoming).toHaveLength(1);

    await bartek.page.clock.install();
    await bartek.page.clock.fastForward(6000);
    await bartek.page.clock.resume();
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
    expect((await historyOf(bartek, peerB)).filter((entry) =>
      entry.dir === "in" && entry.text === text)).toHaveLength(1);
  });
});


test(scenarioName("R02"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    const peerB = normalizeName(adam.name);
    await seedContacts(players);
    await pair(adam, bartek);
    await openContact(bartek, /adam/i);
    const initialMarker = tapMarker();
    const text = "r02-jedna-widoczna-kopia";

    await sendViaComposer(adam, /bartek/i, text);
    await waitForHistory(bartek, peerB, (history) => history.some((entry) =>
      entry.dir === "in" && entry.text === text));
    const [command] = await waitForTapCount(adam, initialMarker, 1);
    const before = await historyOf(bartek, peerB);
    expect(before.filter((entry) => entry.dir === "in" && entry.text === text)).toHaveLength(1);
    await installOpenProbe(bartek, peerB);
    const markerA = tapMarker();
    const markerB = tapMarker();

    await replayCommands(adam, [command], markerA);
    await expect.poll(() => lastOpenKind(bartek), { timeout: 15000 }).toBe("dup");
    expect(await historyOf(bartek, peerB)).toEqual(before);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);

    await bartek.page.clock.install();
    await bartek.page.clock.fastForward(6000);
    await bartek.page.clock.resume();
    expect(await historyOf(bartek, peerB)).toEqual(before);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
  });
});


test(scenarioName("R03"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    const peerA = normalizeName(bartek.name);
    const peerB = normalizeName(adam.name);
    await seedContacts(players);
    await pair(adam, bartek);
    await openContact(bartek, /adam/i);
    await setWhisperBlocked(adam, bartek, true);
    const initialMarker = tapMarker();
    const message = "r03-niekompletna-" + "abcdefghij".repeat(240);

    await sendViaComposer(adam, /bartek/i, message);
    const expectedCommands = estimateMsgLines(new TextEncoder().encode(message).length, false);
    expect(expectedCommands).toBeGreaterThan(1);
    const captured = await waitForTapCount(adam, initialMarker, expectedCommands);
    await setWhisperBlocked(adam, bartek, false);
    expect((await historyOf(bartek, peerB)).filter((entry) =>
      entry.dir === "in" && entry.text === message)).toEqual([]);

    await bartek.page.evaluate(() => {
      window.__r03Incoming = 0;
      window.__r03Printed = [];
      const original = window.__arkszept_on_line__;
      window.__arkszept_shim.setLineHandler((line) => {
        const verdict = original(line);
        if (/^.+ szepcze do ciebie: /.test(line)) window.__r03Incoming += 1;
        return verdict;
      });
      const buffer = window.Output.buffer;
      const push = buffer.push.bind(buffer);
      buffer.push = (...items) => {
        for (const item of items) window.__r03Printed.push(String(item.text || ""));
        return push(...items);
      };
      window.__arkszept_shim.drainOutput();
    });
    await bartek.page.clock.install();
    const markerA = tapMarker();
    const markerB = tapMarker();
    await replayCommands(adam, [captured[0]], markerA);
    await expect.poll(() => bartek.page.evaluate(() => window.__r03Incoming),
      { timeout: 15000 }).toBe(1);
    expect(await bartek.page.evaluate(() => window.__arkszept_shim.drainOutput())).toEqual([]);
    expect((await historyOf(bartek, peerB)).filter((entry) =>
      entry.dir === "in" && entry.text === message)).toEqual([]);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);

    await bartek.page.clock.fastForward(120000);
    await expect.poll(() => bartek.page.evaluate(() =>
      window.__r03Printed.filter((text) => text.includes("AdamTestowy szepcze do ciebie:")).length),
    { timeout: 15000 }).toBe(1);
    expect((await historyOf(bartek, peerB)).filter((entry) =>
      entry.dir === "in" && entry.text === message)).toEqual([]);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);

    const secondMarker = tapMarker();
    await replayCommands(adam, [captured[1]], secondMarker);
    await expect.poll(() => bartek.page.evaluate(() => window.__r03Incoming),
      { timeout: 15000 }).toBe(2);
    await bartek.page.clock.fastForward(6000);
    expect((await historyOf(bartek, peerB)).filter((entry) =>
      entry.dir === "in" && entry.text === message)).toEqual([]);
    expect(await bartek.page.evaluate(() =>
      window.__r03Printed.filter((text) => text.includes("AdamTestowy szepcze do ciebie:")).length)).toBe(1);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
    await bartek.page.clock.resume();
  });
});


test(scenarioName("R04"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    const peerA = normalizeName(bartek.name);
    const peerB = normalizeName(adam.name);
    await seedContacts(players);
    await pair(adam, bartek);
    await openContact(bartek, /adam/i);
    const initialMarker = tapMarker();
    const text = "r04-stara-ramka-po-epokach";

    await sendViaComposer(adam, /bartek/i, text);
    await waitForHistory(bartek, peerB, (history) => history.some((entry) =>
      entry.dir === "in" && entry.text === text));
    const [oldCommand] = await waitForTapCount(adam, initialMarker, 1);
    const fingerprints = [await fingerprint(adam, peerA)];
    expect(fingerprints[0]).toBeTruthy();

    for (let cycle = 0; cycle < 2; cycle += 1) {
      await openContact(adam, /bartek/i);
      await unpairViaMenu(adam);
      await waitForSession(adam, peerA, false);
      await waitForSession(bartek, peerB, false);
      await pair(adam, bartek);
      await openContact(bartek, /adam/i);
      fingerprints.push(await fingerprint(adam, peerA));
      expect(fingerprints.at(-1)).toBeTruthy();
      expect(fingerprints.at(-1)).not.toBe(fingerprints.at(-2));
    }

    await installOpenProbe(bartek, peerB);
    const markerA = tapMarker();
    const markerB = tapMarker();
    await replayCommands(adam, [oldCommand], markerA);
    await expect.poll(() => lastOpenKind(bartek), { timeout: 15000 }).not.toBeNull();
    expect(["dup", "badtag"]).toContain(await lastOpenKind(bartek));
    expect((await historyOf(bartek, peerB)).filter((entry) =>
      entry.dir === "in" && entry.text === text)).toHaveLength(1);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);

    await bartek.page.clock.install();
    await bartek.page.clock.fastForward(6000);
    await bartek.page.clock.resume();
    expect((await historyOf(bartek, peerB)).filter((entry) =>
      entry.dir === "in" && entry.text === text)).toHaveLength(1);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
  });
});


test(scenarioName("R05"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    const peerA = normalizeName(bartek.name);
    const peerB = normalizeName(adam.name);
    await seedContacts(players);
    await pair(adam, bartek);
    await openContact(bartek, /adam/i);
    await setWhisperBlocked(adam, bartek, true);
    const initialMarker = tapMarker();
    const text = "r05-zmieniony-jeden-znak";

    await sendViaComposer(adam, /bartek/i, text);
    const [command] = await waitForTapCount(adam, initialMarker, 1);
    await setWhisperBlocked(adam, bartek, false);
    expect((await historyOf(bartek, peerB)).filter((entry) =>
      entry.dir === "in" && entry.text === text)).toEqual([]);
    const match = command.match(/^(\S+\s+\S+\s+)(\S+)$/);
    expect(match).not.toBeNull();
    const payload = match[2];
    const changedAt = Math.floor(payload.length / 2);
    const replacement = payload[changedAt] === "A" ? "B" : "A";
    const changedPayload = payload.slice(0, changedAt) + replacement + payload.slice(changedAt + 1);
    const tampered = match[1] + changedPayload;
    expect(tampered).toHaveLength(command.length);
    expect([...tampered].filter((value, index) => value !== command[index])).toHaveLength(1);

    await installOpenProbe(bartek, peerB);
    const markerA = tapMarker();
    const markerB = tapMarker();
    await replayCommands(adam, [tampered], markerA);
    await expect.poll(() => lastOpenKind(bartek), { timeout: 15000 }).toBe("badtag");
    await expect(bartek.page.locator(`${PANEL} .status`))
      .toContainText("Napraw szyfrowanie", { timeout: 15000 });
    await expect(bartek.page.locator(`${PANEL} .pairzone button`, { hasText: "Napraw szyfrowanie" }))
      .toBeVisible();
    expect((await historyOf(bartek, peerB)).filter((entry) =>
      entry.dir === "in" && entry.text === text)).toEqual([]);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);

    await bartek.page.clock.install();
    await bartek.page.clock.fastForward(6000);
    await bartek.page.clock.resume();
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
    expect((await historyOf(bartek, peerB)).filter((entry) =>
      entry.dir === "in" && entry.text === text)).toEqual([]);

    await bartek.page.locator(`${PANEL} .pairzone button`, { hasText: "Napraw szyfrowanie" }).click();
    expect(await waitForTapCount(bartek, markerB, 1)).toHaveLength(1);
    await waitForSession(bartek, peerB, false);
    await waitForSession(adam, peerA, false);
    expect((await historyOf(bartek, peerB)).filter((entry) =>
      entry.dir === "in" && entry.text === text)).toEqual([]);
  });
});
