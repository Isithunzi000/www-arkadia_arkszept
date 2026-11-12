import { expect, test } from "@playwright/test";
import { deflateSync } from "node:zlib";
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

const CRC_TABLE = Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  return crc >>> 0;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const name = Buffer.from(type, "ascii");
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  name.copy(chunk, 4);
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(Buffer.concat([name, data])), 8 + data.length);
  return chunk;
}

function makePng(width, height) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y += 1) {
    const row = y * (1 + width * 4);
    for (let x = 0; x < width; x += 1) {
      const offset = row + 1 + x * 4;
      raw[offset] = (x * 31 + y * 17) & 0xff;
      raw[offset + 1] = (x * 13 + y * 29) & 0xff;
      raw[offset + 2] = (x * 7 + y * 11) & 0xff;
      raw[offset + 3] = 255;
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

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

function wireCommands(player, marker, additionalNames = []) {
  return [player.name, ...additionalNames].flatMap((name) => tapCommands({ name }, marker));
}

async function installDeferredDecode(player, key) {
  await player.page.evaluate((probeKey) => {
    const core = window.__arkszept_core;
    const originalDecode = core.iosAdapter.decodeImage.bind(core.iosAdapter);
    const originalProcess = core.logic.imageProcessFile;
    const probe = {
      started: 0,
      completed: 0,
      released: 0,
      release: null,
      operation: null,
    };
    window[probeKey] = probe;
    core.iosAdapter.decodeImage = (bytes) => {
      probe.started += 1;
      return new Promise((resolve, reject) => {
        probe.release = () => {
          probe.released += 1;
          return originalDecode(bytes).then((decoded) => {
            probe.completed += 1;
            resolve(decoded);
          }, reject);
        };
      });
    };
    core.logic.imageProcessFile = (...args) => {
      probe.operation = originalProcess.apply(core.logic, args);
      return probe.operation;
    };
  }, key);
}

async function startDeferredImage(player, filename) {
  await player.page.locator(`${PANEL} .img-btn`).click();
  await player.page.locator(`${PANEL} input.image-input`).setInputFiles({
    name: filename,
    mimeType: "image/png",
    buffer: makePng(32, 24),
  });
}

async function imageOperationState(player) {
  return player.page.evaluate(() => ({
    previewAbsent: window.__arkszept_core.logic.imagePreview() === null,
    encoding: window.__arkszept_core.logic.iosEncoding(),
    cooldownLeft: window.__arkszept_core.logic.imageCooldownLeft(),
  }));
}

test(scenarioName("L01"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    const peerA = normalizeName(bartek.name);
    const peerB = normalizeName(adam.name);
    const nextCharacter = "CelinaTestowa";
    await seedContacts(players);
    await pair(adam, bartek);
    await installDeferredDecode(adam, "__l01Probe");
    const markerA = tapMarker();
    const markerB = tapMarker();

    await startDeferredImage(adam, "l01-stara-operacja.png");
    await expect.poll(() => adam.page.evaluate(() => window.__l01Probe.started)).toBe(1);
    expect((await imageOperationState(adam)).encoding).toBe(true);

    await adam.page.evaluate((name) => window.__arkszept_shim.sendQuiet(`hubctl char ${name}`), nextCharacter);
    await expect.poll(() => adam.page.evaluate(() => window.Game?.data?.char?.name)).toBe(nextCharacter);
    await expect.poll(() => adam.page.evaluate(() => window.__arkszept_core.logic.listContacts())).toEqual([]);
    expect(await imageOperationState(adam)).toEqual({ previewAbsent: true, encoding: false, cooldownLeft: 0 });

    await adam.page.evaluate(() => window.__l01Probe.release());
    const result = await adam.page.evaluate(async () => await window.__l01Probe.operation);
    expect(result).toEqual({ ok: false, reason: "przerwane" });
    const probe = await adam.page.evaluate(() => ({
      started: window.__l01Probe.started,
      completed: window.__l01Probe.completed,
      released: window.__l01Probe.released,
    }));
    expect(probe).toEqual({ started: 1, completed: 1, released: 1 });
    await expect(adam.page.locator(`${PANEL} .img-preview`)).toHaveCount(0);
    expect((await historyOf(adam, peerA)).filter((entry) => entry.image)).toEqual([]);
    expect((await historyOf(bartek, peerB)).filter((entry) => entry.image)).toEqual([]);
    expect(wireCommands(adam, markerA, [nextCharacter])).toEqual([]);
    expect(wireCommands(bartek, markerB)).toEqual([]);
  });
});

test(scenarioName("L02"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    const peerA = normalizeName(bartek.name);
    const peerB = normalizeName(adam.name);
    await seedContacts(players);
    await pair(adam, bartek);
    await installDeferredDecode(adam, "__l02Probe");
    const markerA = tapMarker();
    const markerB = tapMarker();

    await startDeferredImage(adam, "l02-przerwana-operacja.png");
    await expect.poll(() => adam.page.evaluate(() => window.__l02Probe.started)).toBe(1);
    expect((await imageOperationState(adam)).encoding).toBe(true);
    await adam.page.reload({ waitUntil: "load", timeout: 60000 });
    await relogin(adam);
    await waitForSession(adam, peerA);

    await expect(adam.page.locator(PANEL)).toHaveCount(1);
    expect(await imageOperationState(adam)).toEqual({ previewAbsent: true, encoding: false, cooldownLeft: 0 });
    expect((await historyOf(adam, peerA)).filter((entry) => entry.image)).toEqual([]);
    expect((await historyOf(bartek, peerB)).filter((entry) => entry.image)).toEqual([]);
    expect(wireCommands(adam, markerA)).toEqual([]);
    expect(wireCommands(bartek, markerB)).toEqual([]);

    const message = "l02-nowa-operacja";
    await sendViaComposer(adam, /bartek/i, message);
    await waitForHistory(adam, peerA, (history) => history.filter((entry) =>
      entry.dir === "out" && entry.text === message && entry.status === "wyslano").length === 1);
    await waitForHistory(bartek, peerB, (history) => history.filter((entry) =>
      entry.dir === "in" && entry.text === message).length === 1);
    expect(await waitForTapCount(adam, markerA, 1)).toHaveLength(1);
    expect(wireCommands(bartek, markerB)).toEqual([]);
    await expect(adam.page.locator(PANEL)).toHaveCount(1);
    expect((await historyOf(adam, peerA)).filter((entry) => entry.image)).toEqual([]);
  });
});
