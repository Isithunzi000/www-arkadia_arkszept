import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { ORIGIN, UPDATE_HOST } from "./pins.mjs";

export async function waitForCharacterReady(page, name) {
  await page.waitForFunction((expected) => {
    const core = window.__arkszept_core;
    return window.Game?.data?.char?.name === expected &&
      Boolean(core?.logic?.captureCharacterOperation());
  }, name, { timeout: 20000 });
}

export async function bootPlayer({ name, workDir, initScript, fakeMedia = false }) {
  const metadata = JSON.parse(readFileSync(path.join(workDir, "environment.json"), "utf8"));
  const extensionDir = metadata.package.extensionDir;
  const profile = path.join(workDir, "profiles", `${name}-${randomUUID()}`);
  mkdirSync(profile, { recursive: true });
  let context;
  try {
    context = await chromium.launchPersistentContext(profile, {
      executablePath: metadata.chromiumPath,
      headless: false,
      ignoreHTTPSErrors: true,
      args: [
        "--host-resolver-rules=MAP arkadia.rpg.pl 127.0.0.1, MAP isithunzi000.github.io 127.0.0.1",
        "--no-sandbox",
        "--ignore-certificate-errors",
        "--disable-dev-shm-usage",
        `--load-extension=${extensionDir}`,
        `--disable-extensions-except=${extensionDir}`,
        ...(fakeMedia ? ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] : []),
      ],
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    if (initScript) await page.addInitScript(initScript);
    await page.goto(ORIGIN, { waitUntil: "load", timeout: 60000 });
    await page.waitForSelector("#login_body", { state: "visible", timeout: 20000 });
    await page.fill("#input_connect_login", name);
    await page.fill("#input_connect_password", "haslo-syntetyczne-e2e");
    await page.locator("#button_login").click();
    await page.waitForSelector("html.game", { timeout: 45000 });
    await page.waitForFunction(() => Boolean(window.__arkszept_shim), null, { timeout: 20000 });
    await page.waitForFunction(() => Boolean(window.__arkszept_core), null, { timeout: 20000 });
    await waitForCharacterReady(page, name);
    let closed = false;
    const close = async () => {
      if (closed) return;
      closed = true;
      try { await context.close(); }
      finally { rmSync(profile, { recursive: true, force: true }); }
    };
    return {
      name, page, context, errors, close,
      panelToggle: async () => page.evaluate(() => window.__arkszept_on_command__("/arkszept")),
      sendCommand: async (command) => page.evaluate((value) => window.Input.send(value), command),
      core: () => page.evaluate(() => Boolean(window.__arkszept_core)),
    };
  } catch (error) {
    if (context) await context.close().catch(() => {});
    rmSync(profile, { recursive: true, force: true });
    throw error;
  }
}

export const TEST_UPDATE_HOST = UPDATE_HOST;
