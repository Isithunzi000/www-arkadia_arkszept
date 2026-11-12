import { expect, test } from "@playwright/test";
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

async function activePanelControl(player) {
  return player.page.locator(PANEL).evaluate((host) => {
    const active = host.shadowRoot.activeElement;
    return active ? { tag: active.tagName, className: active.className } : null;
  });
}

async function voiceOperationState(player) {
  return player.page.evaluate(() => ({
    recording: window.__arkszept_core.logic.voiceState().recording,
    preview: Boolean(window.__arkszept_core.logic.voicePreview()),
    bind: window.__arkszept_core.logic.getVoiceBind(),
  }));
}

test(scenarioName("K01"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    const peerA = normalizeName(bartek.name);
    const peerB = normalizeName(adam.name);
    await seedContacts(players);
    await pair(adam, bartek);
    const markerA = tapMarker();
    const markerB = tapMarker();
    await openContact(adam, /bartek/i);
    const textarea = adam.page.locator(`${PANEL} .composer textarea`);
    await textarea.click();
    await textarea.evaluate((field) => {
      window.__k01Events = [];
      for (const type of ["compositionstart", "compositionupdate", "compositionend", "keydown", "input"]) {
        field.addEventListener(type, (event) => {
          window.__k01Events.push({
            type,
            data: event.data ?? null,
            key: event.key ?? null,
            code: event.code ?? null,
            isComposing: event.isComposing ?? null,
            keyCode: event.keyCode ?? null,
            value: field.value,
          });
        });
      }
    });
    const cdp = await adam.context.newCDPSession(adam.page);
    const message = "k01-zażółć-IME";
    try {
      await cdp.send("Input.imeSetComposition", {
        text: message,
        selectionStart: message.length,
        selectionEnd: message.length,
      });
      await expect(textarea).toHaveValue(message);
      await cdp.send("Input.dispatchKeyEvent", {
        type: "keyDown",
        key: "Enter",
        code: "Enter",
        windowsVirtualKeyCode: 13,
        nativeVirtualKeyCode: 13,
      });
      await cdp.send("Input.dispatchKeyEvent", {
        type: "keyUp",
        key: "Enter",
        code: "Enter",
        windowsVirtualKeyCode: 13,
        nativeVirtualKeyCode: 13,
      });
      const composingEnter = await adam.page.evaluate(() => window.__k01Events.find((event) =>
        event.type === "keydown" && event.key === "Enter"));
      expect(composingEnter).toBeDefined();
      expect(composingEnter.isComposing === true || composingEnter.keyCode === 229).toBe(true);
      expect(tapCommands(adam, markerA)).toHaveLength(0);
      expect(tapCommands(bartek, markerB)).toHaveLength(0);
      expect((await historyOf(adam, peerA)).filter((entry) => entry.dir === "out" || entry.dir === "in")).toHaveLength(0);
      expect((await historyOf(bartek, peerB)).filter((entry) => entry.dir === "out" || entry.dir === "in")).toHaveLength(0);

      await adam.page.clock.install();
      await adam.page.clock.fastForward(6000);
      await adam.page.clock.resume();
      expect(tapCommands(adam, markerA)).toHaveLength(0);
      expect(tapCommands(bartek, markerB)).toHaveLength(0);
      expect((await historyOf(adam, peerA)).filter((entry) => entry.dir === "out" || entry.dir === "in")).toHaveLength(0);
      expect((await historyOf(bartek, peerB)).filter((entry) => entry.dir === "out" || entry.dir === "in")).toHaveLength(0);

      await cdp.send("Input.insertText", { text: message });
      await expect.poll(() => adam.page.evaluate(() => window.__k01Events.some((event) =>
        event.type === "compositionend"))).toBe(true);
      await expect(textarea).toHaveValue(message);
      // compositionend blokuje Enter do końca bieżącej kolejki zdarzeń.
      // Oczekiwanie na następne zadanie jest warunkiem synchronizacji, nie opóźnieniem losowym.
      await adam.page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 0)));
      await textarea.press("Enter");
    } finally {
      await cdp.detach();
    }

    await waitForHistory(adam, peerA, (history) => history.filter((entry) =>
      entry.dir === "out" && entry.text === message && entry.status === "wyslano").length === 1);
    await waitForHistory(bartek, peerB, (history) => history.filter((entry) =>
      entry.dir === "in" && entry.text === message).length === 1);
    expect(await waitForTapCount(adam, markerA, 1)).toHaveLength(1);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
    const events = await adam.page.evaluate(() => window.__k01Events);
    expect(events.filter((event) => event.type === "compositionstart")).toHaveLength(1);
    expect(events.filter((event) => event.type === "compositionend" && event.data === message)).toHaveLength(1);
    expect(events.find((event) => event.type === "compositionend").value).toBe(message);
    expect(tapCommands(adam, markerA)).toHaveLength(1);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
  });
});


test(scenarioName("K02"), async () => {
  await withPlayers(TWO, async (players) => {
    const [adam, bartek] = players;
    const peerA = normalizeName(bartek.name);
    const peerB = normalizeName(adam.name);
    await seedContacts(players);
    await pair(adam, bartek);
    const markerA = tapMarker();
    const markerB = tapMarker();
    await openContact(adam, /bartek/i);
    const textarea = adam.page.locator(`${PANEL} .composer textarea`);
    await textarea.click();
    await textarea.pressSequentially("k02 pierwsza");
    await textarea.press("Shift+Enter");
    await textarea.pressSequentially("druga");
    const enterCheck = adam.page.locator(`${PANEL} .enter-check`);
    await enterCheck.uncheck();
    await textarea.press("Enter");
    await textarea.pressSequentially("trzecia");
    const message = "k02 pierwsza\ndruga\ntrzecia";
    await expect(textarea).toHaveValue(message);
    expect(tapCommands(adam, markerA)).toHaveLength(0);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);

    await textarea.press("Tab");
    const tabFocus = await activePanelControl(adam);
    expect(tabFocus.tag).toBe("BUTTON");
    expect(tabFocus.className.split(/\s+/)).toContain("ttl-btn");
    await adam.page.keyboard.press("Space");
    await expect(adam.page.locator(`${PANEL} .ttl-view`)).toBeVisible();
    await adam.page.keyboard.press("Escape");
    await expect(adam.page.locator(`${PANEL} .ttl-view`)).toHaveCount(0);
    const escapeFocus = await activePanelControl(adam);
    expect(escapeFocus.tag).toBe("BUTTON");
    expect(escapeFocus.className.split(/\s+/)).toContain("ttl-btn");
    await expect(textarea).toHaveValue(message);
    expect(tapCommands(adam, markerA)).toHaveLength(0);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);

    await adam.page.locator(`${PANEL} .menu-btn`).click();
    await adam.page.locator(`${PANEL} .menu-item[data-action="settings"]`).click();
    await expect(adam.page.locator(`${PANEL} .settings`)).toBeVisible();
    const setBind = adam.page.locator(`${PANEL} .settings button`, { hasText: "Ustaw bind" });
    const bindLabel = adam.page.locator(`${PANEL} .bind-label`);
    await setBind.click();
    await expect(bindLabel).toContainText("Ustawianie");
    await adam.page.keyboard.press("Escape");
    await expect(bindLabel).toHaveText("Aktualny: brak");
    await expect(adam.page.locator(`${PANEL} .settings`)).toBeVisible();
    expect((await voiceOperationState(adam)).bind).toBeNull();

    await setBind.click();
    await expect(bindLabel).toContainText("Ustawianie");
    await adam.page.keyboard.press("Control");
    await expect(bindLabel).toContainText("Ustawianie");
    for (const reserved of ["Tab", "Enter", "Space"]) {
      await adam.page.keyboard.press(reserved);
      await expect(adam.page.locator(`${PANEL} .status`))
        .toContainText("Tab, Enter i Space są zarezerwowane dla interfejsu");
      await expect(bindLabel).toContainText("Ustawianie");
      expect((await voiceOperationState(adam)).bind).toBeNull();
    }
    // Zarezerwowane klawisze zachowują natywną nawigację. Ponowny wybór
    // przechwytywania zamyka np. otwartą listę i przywraca fokus panelowi.
    await setBind.click();
    await expect(bindLabel).toContainText("Ustawianie");
    await adam.page.keyboard.press("Control+Shift+F8");
    await expect.poll(async () => (await voiceOperationState(adam)).bind).toEqual({
      code: "F8", ctrl: true, alt: false, shift: true,
    });
    await expect(bindLabel).toHaveText("Aktualny: CTRL+SHIFT+F8");
    await adam.page.locator(`${PANEL} .settings-back`).click();
    await expect(adam.page.locator(`${PANEL} .settings`)).toHaveCount(0);
    await expect(textarea).toHaveValue(message);

    await adam.page.keyboard.press("Control+Shift+F8");
    await expect.poll(async () => (await voiceOperationState(adam)).recording, { timeout: 20000 }).toBe(true);
    await expect(adam.page.locator(`${PANEL} .rec-time`)).toHaveText("0:01", { timeout: 5000 });
    await adam.page.keyboard.press("Control+Shift+F8");
    await expect.poll(async () => (await voiceOperationState(adam)).preview, { timeout: 20000 }).toBe(true);
    expect((await voiceOperationState(adam)).recording).toBe(false);
    await adam.page.keyboard.press("Escape");
    await expect.poll(async () => (await voiceOperationState(adam)).preview).toBe(false);
    await expect(textarea).toHaveValue(message);
    expect(tapCommands(adam, markerA)).toHaveLength(0);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
    expect((await historyOf(adam, peerA)).filter((entry) => entry.dir === "out" || entry.dir === "in")).toHaveLength(0);
    expect((await historyOf(bartek, peerB)).filter((entry) => entry.dir === "out" || entry.dir === "in")).toHaveLength(0);

    await textarea.click();
    await textarea.press("Control+Enter");
    await waitForHistory(adam, peerA, (history) => history.filter((entry) =>
      entry.dir === "out" && entry.text === message && entry.status === "wyslano").length === 1);
    await waitForHistory(bartek, peerB, (history) => history.filter((entry) =>
      entry.dir === "in" && entry.text === message).length === 1);
    expect(await waitForTapCount(adam, markerA, 1)).toHaveLength(1);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
    expect(tapCommands(adam, markerA)).toHaveLength(1);
    expect(tapCommands(bartek, markerB)).toHaveLength(0);
  }, { fakeMedia: true });
});
