import { expect, test } from "@playwright/test";
import {
  buildVoiceInner,
  estimateInnerLines,
  voiceBudgetBytes,
} from "../../../src/arkadia_arkszept/wire.js";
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

function makeWav(rate, seconds, frequency, amplitude = 0.5) {
  const count = Math.round(rate * seconds);
  const data = Buffer.alloc(count * 2);
  const fade = Math.round(rate * 0.02);
  for (let i = 0; i < count; i += 1) {
    let level = amplitude;
    if (i < fade) level *= i / fade;
    if (i > count - fade) level *= (count - i) / fade;
    const sample = Math.round(Math.sin(2 * Math.PI * frequency * i / rate) * level * 32767);
    data.writeInt16LE(sample, i * 2);
  }
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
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

async function installPlaybackProbe(player) {
  await player.page.evaluate(() => {
    window.__playedAudio = [];
    const originalCreate = AudioContext.prototype.createBufferSource;
    AudioContext.prototype.createBufferSource = function () {
      const node = originalCreate.call(this);
      const originalStart = node.start.bind(node);
      node.start = (...args) => {
        const buffer = node.buffer;
        if (buffer) {
          const channel = buffer.getChannelData(0);
          let sum = 0;
          for (let i = 0; i < channel.length; i += 1) sum += channel[i] * channel[i];
          window.__playedAudio.push({
            sampleRate: buffer.sampleRate,
            length: buffer.length,
            rms: Math.sqrt(sum / Math.max(1, channel.length)),
          });
        }
        return originalStart(...args);
      };
      return node;
    };
  });
}

async function playedAudio(player) {
  return player.page.evaluate(() => window.__playedAudio || []);
}

async function installAudioContextProbe(player) {
  await player.page.evaluate(() => {
    const OriginalAudioContext = window.AudioContext;
    window.__audioContexts = [];
    window.AudioContext = class extends OriginalAudioContext {
      constructor(...args) {
        super(...args);
        window.__audioContexts.push(this);
      }
    };
  });
}

async function voiceOperationState(player) {
  return player.page.evaluate(() => {
    const logic = window.__arkszept_core.logic;
    return {
      preview: logic.voicePreview() === null,
      recording: logic.voiceState().recording,
      pending: logic.voicePending(),
      processing: logic.vosProcessingFile(),
      cooldownLeft: logic.voiceCooldownLeft(),
      audioStates: (window.__audioContexts || []).map((context) => context.state),
    };
  });
}

async function voiceEntries(player, peer, direction) {
  return player.page.evaluate(([name, dir]) => {
    const history = window.__arkszept_core.logic.getContact(name)?.history || [];
    return history.filter((entry) => entry.dir === dir && entry.voice).map((entry) => ({
      status: entry.status,
      text: entry.text,
      voice: {
        codecId: entry.voice.codecId,
        durationMs: entry.voice.durationMs,
        caption: Array.from(typeof entry.voice.caption === "string"
          ? new TextEncoder().encode(entry.voice.caption)
          : entry.voice.caption || []),
        bitstream: Array.from(entry.voice.bitstream || []),
      },
    }));
  }, [peer, direction]);
}

test(scenarioName("V01"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    const peerA = normalizeName(bartek.name);
    const peerB = normalizeName(adam.name);
    await seedContacts(players);
    await pair(adam, bartek);
    await installPlaybackProbe(adam);
    await installPlaybackProbe(bartek);
    await openContact(adam, /bartek/i);

    const wav = makeWav(16000, 2.4, 440);
    await adam.page.locator(`${PANEL} .file-btn`).click();
    await adam.page.locator(`${PANEL} input.audio-input`).setInputFiles({
      name: "v01-syntetyczny.wav",
      mimeType: "audio/wav",
      buffer: wav,
    });
    const preview = adam.page.locator(`${PANEL} .vos-preview`);
    await expect(preview).toContainText("Wiadomość głosowa — podgląd", { timeout: 30000 });
    await expect(preview).toContainText("z pliku: v01-syntetyczny.wav");
    await expect(preview).toContainText("2,4 s");

    const plan = await adam.page.evaluate((name) => {
      const logic = window.__arkszept_core.logic;
      const current = logic.voicePreview();
      const value = logic.voicePlan(name, [name]);
      return {
        lines: value.lines,
        variants: value.variants.map((variant) => ({ codecId: variant.codecId, names: variant.names })),
        durationMs: current.durationMs,
        pcmLength: current.pcm.length,
      };
    }, peerA);
    expect(plan.variants).toHaveLength(1);
    expect(plan.variants[0].codecId).toBe(6);
    expect(plan.durationMs).toBeGreaterThan(2000);
    expect(plan.pcmLength).toBeGreaterThan(30000);

    await preview.locator("button", { hasText: "Odtwórz" }).click();
    await expect.poll(async () => (await playedAudio(adam)).length, { timeout: 30000 }).toBe(1);
    const previewPlayback = (await playedAudio(adam))[0];
    expect(previewPlayback.sampleRate).toBeGreaterThan(0);
    expect(previewPlayback.length).toBeGreaterThan(10000);
    expect(previewPlayback.rms).toBeGreaterThan(0.001);

    const caption = "v01-podpis";
    await preview.locator(".vos-caption").fill(caption);
    const markerA = tapMarker();
    const markerB = tapMarker();
    await preview.locator("button", { hasText: "Wyślij" }).click();

    await waitForHistory(adam, peerA, (history) => history.some((entry) =>
      entry.dir === "out" && entry.voice && entry.status === "wyslano"));
    await waitForHistory(bartek, peerB, (history) => history.some((entry) =>
      entry.dir === "in" && entry.voice));
    const sent = (await voiceEntries(adam, peerA, "out")).at(-1);
    const received = (await voiceEntries(bartek, peerB, "in")).at(-1);
    expect(sent.status).toBe("wyslano");
    expect(sent.voice.codecId).toBe(plan.variants[0].codecId);
    expect(sent.voice.durationMs).toBe(plan.durationMs);
    expect(new TextDecoder().decode(Uint8Array.from(sent.voice.caption))).toBe(caption);
    expect(received.voice).toEqual(sent.voice);

    const inner = buildVoiceInner(
      sent.voice.codecId,
      sent.voice.durationMs,
      Uint8Array.from(sent.voice.caption),
      Uint8Array.from(sent.voice.bitstream),
      voiceBudgetBytes(plan.lines),
    );
    const expectedCommands = estimateInnerLines(inner.length);
    expect(expectedCommands).toBeGreaterThan(0);
    expect(await waitForTapCount(adam, markerA, expectedCommands)).toHaveLength(expectedCommands);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);

    await expect.poll(async () => (await playedAudio(bartek)).length, { timeout: 30000 }).toBe(1);
    const receivedPlayback = (await playedAudio(bartek))[0];
    expect(receivedPlayback.sampleRate).toBeGreaterThan(0);
    expect(receivedPlayback.length).toBeGreaterThan(10000);
    expect(receivedPlayback.rms).toBeGreaterThan(0.001);
    expect(tapCommands(adam, markerA)).toHaveLength(expectedCommands);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
  });
});


test(scenarioName("V02"), async () => {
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
    const markerA = tapMarker();
    const markerB = tapMarker();

    await adam.page.locator(`${PANEL} .file-btn`).click();
    await adam.page.locator(`${PANEL} input.audio-input`).setInputFiles({
      name: "v02-uszkodzony.mp3",
      mimeType: "audio/mpeg",
      buffer: Buffer.from("v02-to-nie-jest-plik-audio".repeat(20)),
    });
    await expect(adam.page.locator(`${PANEL} .status`))
      .toContainText("Format nieobsługiwany", { timeout: 30000 });
    await expect(adam.page.locator(`${PANEL} .vos-preview`)).toHaveCount(0);
    const state = await voiceOperationState(adam);
    expect(state.preview).toBe(true);
    expect(state.recording).toBe(false);
    expect(state.pending).toBe(false);
    expect(state.processing).toBe(false);
    expect(state.cooldownLeft).toBe(0);
    expect((await historyOf(adam, peerA)).filter((entry) => entry.voice)).toEqual([]);
    expect((await historyOf(bartek, peerB)).filter((entry) => entry.voice)).toEqual([]);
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


test(scenarioName("V03"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    const peerA = normalizeName(bartek.name);
    const peerB = normalizeName(adam.name);
    await seedContacts(players);
    await pair(adam, bartek);
    await installAudioContextProbe(adam);
    await openContact(adam, /bartek/i);

    await adam.page.locator(`${PANEL} .file-btn`).click();
    await adam.page.locator(`${PANEL} input.audio-input`).setInputFiles({
      name: "v03-syntetyczny.wav",
      mimeType: "audio/wav",
      buffer: makeWav(16000, 2.4, 440),
    });
    const preview = adam.page.locator(`${PANEL} .vos-preview`);
    await expect(preview).toContainText("Wiadomość głosowa — podgląd", { timeout: 30000 });
    await expect(preview).toContainText("z pliku: v03-syntetyczny.wav");
    const markerA = tapMarker();
    const markerB = tapMarker();

    await preview.locator("button", { hasText: "Anuluj" }).click();
    await expect(adam.page.locator(`${PANEL} .vos-preview`)).toHaveCount(0);
    await expect(adam.page.locator(`${PANEL} .status`)).toContainText("Wiadomość głosowa anulowana");
    const state = await voiceOperationState(adam);
    expect(state.preview).toBe(true);
    expect(state.recording).toBe(false);
    expect(state.pending).toBe(false);
    expect(state.processing).toBe(false);
    expect(state.cooldownLeft).toBe(0);
    expect(state.audioStates.length).toBeGreaterThan(0);
    expect(state.audioStates.every((value) => value === "closed")).toBe(true);
    expect((await historyOf(adam, peerA)).filter((entry) => entry.voice)).toEqual([]);
    expect((await historyOf(bartek, peerB)).filter((entry) => entry.voice)).toEqual([]);
    expect(tapCommands(adam, markerA)).toHaveLength(0);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);

    await adam.page.clock.install();
    await adam.page.clock.fastForward(10000);
    await adam.page.clock.resume();
    expect(tapCommands(adam, markerA)).toHaveLength(0);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
    expect((await voiceOperationState(adam)).cooldownLeft).toBe(0);
  });
});
