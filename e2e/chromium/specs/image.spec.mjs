import { expect, test } from "@playwright/test";
import { deflateSync } from "node:zlib";
import { buildImageInner, estimateInnerLines } from "../../../src/arkadia_arkszept/wire.js";
import {
  historyOf,
  NAMES,
  normalizeName,
  openContact,
  PANEL,
  scenarioName,
  seedContacts,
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
    raw[row] = 0;
    for (let x = 0; x < width; x += 1) {
      const offset = row + 1 + x * 4;
      raw[offset] = (x * 255 / Math.max(1, width - 1)) | 0;
      raw[offset + 1] = (y * 255 / Math.max(1, height - 1)) | 0;
      raw[offset + 2] = (x * 17 + y * 29) & 0xff;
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

async function waitForFinalPreview(player) {
  await expect(player.page.locator(`${PANEL} .img-preview`)).toContainText("Obraz — podgląd", { timeout: 60000 });
  await expect.poll(() => player.page.evaluate(() =>
    window.__arkszept_core.logic.imageCanSend()), { timeout: 60000 }).toBe(true);
  await expect(player.page.locator(`${PANEL} .img-preview .img-info`))
    .toHaveText(/^\d+ lini[ei], ~\d+ s · (AVIF|WebP) · \d+×\d+ · jakość \d+/, { timeout: 60000 });
}

async function imageEntries(player, peer, direction) {
  return player.page.evaluate(([name, dir]) => {
    const history = window.__arkszept_core.logic.getContact(name)?.history || [];
    return history.filter((entry) => entry.dir === dir && entry.image).map((entry) => ({
      status: entry.status,
      text: entry.text,
      ttlSec: entry.ttlSec ?? null,
      image: {
        format: entry.image.format,
        width: entry.image.width,
        height: entry.image.height,
        caption: Array.from(typeof entry.image.caption === "string"
          ? new TextEncoder().encode(entry.image.caption)
          : entry.image.caption || []),
        bytes: Array.from(entry.image.bytes || []),
      },
    }));
  }, [peer, direction]);
}

test(scenarioName("I01"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    const peerA = normalizeName(bartek.name);
    const peerB = normalizeName(adam.name);
    await seedContacts(players);
    await pair(adam, bartek);
    await openContact(adam, /bartek/i);

    await adam.page.locator(`${PANEL} .img-btn`).click();
    await adam.page.locator(`${PANEL} input.image-input`).setInputFiles({
      name: "i01-syntetyczny.png",
      mimeType: "image/png",
      buffer: makePng(32, 24),
    });
    await waitForFinalPreview(adam);
    const preview = adam.page.locator(`${PANEL} .img-preview`);
    await expect(preview.locator(".img-pv")).toBeVisible();
    await expect(preview.locator(".img-info")).toContainText("32×24");
    const caption = "i01-podpis";
    await preview.locator(".img-caption").fill(caption);
    const previewLines = await adam.page.evaluate(() =>
      window.__arkszept_core.logic.imagePreview().lines);
    expect(previewLines).toBeGreaterThan(0);
    expect(previewLines).toBeLessThanOrEqual(6);

    const markerA = tapMarker();
    const markerB = tapMarker();
    await preview.locator("button", { hasText: "Wyślij" }).click();
    await waitForHistory(adam, peerA, (history) => history.some((entry) =>
      entry.dir === "out" && entry.image && entry.status === "wyslano"));
    await waitForHistory(bartek, peerB, (history) => history.some((entry) =>
      entry.dir === "in" && entry.image));
    const sent = (await imageEntries(adam, peerA, "out")).at(-1);
    const received = (await imageEntries(bartek, peerB, "in")).at(-1);
    expect(sent.status).toBe("wyslano");
    expect(new TextDecoder().decode(Uint8Array.from(sent.image.caption))).toBe(caption);
    expect(received.image).toEqual(sent.image);
    expect(received.text).toContain(caption);

    const inner = buildImageInner({
      format: sent.image.format,
      width: sent.image.width,
      height: sent.image.height,
      ttlSec: sent.ttlSec,
      caption: Uint8Array.from(sent.image.caption),
      bytes: Uint8Array.from(sent.image.bytes),
    });
    const expectedCommands = estimateInnerLines(inner.length);
    expect(expectedCommands).toBe(previewLines);
    expect(expectedCommands).toBeLessThanOrEqual(6);
    expect(await waitForTapCount(adam, markerA, expectedCommands)).toHaveLength(expectedCommands);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);

    await expect(bartek.page.locator(`${PANEL} .img-thumb`).first()).toBeVisible();
    await bartek.page.locator(`${PANEL} .img-open`).first().click();
    const zoom = bartek.page.locator(`${PANEL} .img-zoom`);
    await expect(zoom).toBeVisible();
    await expect(zoom.locator(".img-zoom-img")).toBeVisible();
    await zoom.click({ position: { x: 5, y: 5 } });
    await expect(zoom).toHaveCount(0);
    expect(tapCommands(adam, markerA)).toHaveLength(expectedCommands);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
  });
});


async function imageOperationState(player) {
  return player.page.evaluate(() => {
    const logic = window.__arkszept_core.logic;
    return {
      previewAbsent: logic.imagePreview() === null,
      encoding: logic.iosEncoding(),
      cooldownLeft: logic.imageCooldownLeft(),
    };
  });
}

async function installImageUrlProbe(player) {
  await player.page.evaluate(() => {
    window.__imageUrls = { created: [], revoked: [] };
    const originalCreate = URL.createObjectURL.bind(URL);
    const originalRevoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      const url = originalCreate(blob);
      window.__imageUrls.created.push(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      window.__imageUrls.revoked.push(url);
      return originalRevoke(url);
    };
  });
}

async function activeImageUrls(player) {
  return player.page.evaluate(() => {
    const probe = window.__imageUrls;
    const revoked = new Set(probe.revoked);
    return probe.created.filter((url) => !revoked.has(url));
  });
}

test(scenarioName("I02"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    const peerA = normalizeName(bartek.name);
    const peerB = normalizeName(adam.name);
    await seedContacts(players);
    await pair(adam, bartek);
    await openContact(adam, /bartek/i);
    await adam.page.evaluate(() => {
      window.__unhandledRejections = [];
      window.addEventListener("unhandledrejection", (event) => {
        window.__unhandledRejections.push(String(event.reason));
      });
    });

    await adam.page.locator(`${PANEL} .img-btn`).click();
    await adam.page.locator(`${PANEL} input.image-input`).setInputFiles({
      name: "i02-stary-podglad.png",
      mimeType: "image/png",
      buffer: makePng(32, 24),
    });
    await waitForFinalPreview(adam);
    await expect(adam.page.locator(`${PANEL} .img-preview .img-info`)).toContainText("32×24");
    const markerA = tapMarker();
    const markerB = tapMarker();

    await adam.page.locator(`${PANEL} .img-btn`).click();
    await adam.page.locator(`${PANEL} input.image-input`).setInputFiles({
      name: "i02-uszkodzony.png",
      mimeType: "image/png",
      buffer: Buffer.from("i02-to-nie-jest-plik-obrazu".repeat(20)),
    });
    await expect(adam.page.locator(`${PANEL} .status`))
      .toContainText("Format nieobsługiwany", { timeout: 30000 });
    await expect(adam.page.locator(`${PANEL} .img-preview`)).toHaveCount(0);
    const state = await imageOperationState(adam);
    expect(state.previewAbsent).toBe(true);
    expect(state.encoding).toBe(false);
    expect(state.cooldownLeft).toBe(0);
    expect((await historyOf(adam, peerA)).filter((entry) => entry.image)).toEqual([]);
    expect((await historyOf(bartek, peerB)).filter((entry) => entry.image)).toEqual([]);
    expect(await adam.page.evaluate(() => window.__unhandledRejections)).toEqual([]);
    expect(tapCommands(adam, markerA)).toHaveLength(0);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);

    await adam.page.clock.install();
    await adam.page.clock.fastForward(6000);
    await adam.page.clock.resume();
    expect(tapCommands(adam, markerA)).toHaveLength(0);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
    expect(await adam.page.evaluate(() => window.__unhandledRejections)).toEqual([]);
  });
});

test(scenarioName("I03"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    const peerA = normalizeName(bartek.name);
    const peerB = normalizeName(adam.name);
    await seedContacts(players);
    await pair(adam, bartek);
    await installImageUrlProbe(adam);
    await openContact(adam, /bartek/i);

    await adam.page.locator(`${PANEL} .img-btn`).click();
    await adam.page.locator(`${PANEL} input.image-input`).setInputFiles({
      name: "i03-syntetyczny.png",
      mimeType: "image/png",
      buffer: makePng(32, 24),
    });
    await waitForFinalPreview(adam);
    const preview = adam.page.locator(`${PANEL} .img-preview`);
    await expect(preview.locator(".img-pv")).toBeVisible();
    expect(await activeImageUrls(adam)).toHaveLength(1);
    const markerA = tapMarker();
    const markerB = tapMarker();

    await preview.locator("button", { hasText: "Anuluj" }).click();
    await expect(adam.page.locator(`${PANEL} .img-preview`)).toHaveCount(0);
    await expect(adam.page.locator(`${PANEL} .status`)).toContainText("Obraz anulowany");
    const state = await imageOperationState(adam);
    expect(state.previewAbsent).toBe(true);
    expect(state.encoding).toBe(false);
    expect(state.cooldownLeft).toBe(0);
    expect(await activeImageUrls(adam)).toEqual([]);
    expect((await historyOf(adam, peerA)).filter((entry) => entry.image)).toEqual([]);
    expect((await historyOf(bartek, peerB)).filter((entry) => entry.image)).toEqual([]);
    expect(tapCommands(adam, markerA)).toHaveLength(0);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);

    await adam.page.clock.install();
    await adam.page.clock.fastForward(10000);
    await adam.page.clock.resume();
    expect(tapCommands(adam, markerA)).toHaveLength(0);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
    expect((await imageOperationState(adam)).cooldownLeft).toBe(0);
    expect(await activeImageUrls(adam)).toEqual([]);
  });
});
