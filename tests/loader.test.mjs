// Fala W2 (2026-10-03): loader modulow ESM. Skrypt tresci MV3 jest
// klasyczny — nie zaladuje modulow ESM (wire/vos/...). arkszept.js musi
// wstrzyknac <script type="module"> z URL rozszerzenia; manifest musi
// udostepniac pliki przez web_accessible_resources.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../src/arkadia_arkszept/arkszept.js', import.meta.url), 'utf8');
const MANIFEST = readFileSync(new URL('../src/arkadia_arkszept/manifest.json', import.meta.url), 'utf8');

function makeSandbox(opts = {}) {
  const appended = [];
  const sb = {
    console,
    setTimeout: () => 0,
    clearTimeout: () => {},
    fetch: () => Promise.resolve({ json: () => Promise.resolve({}) }),
    Input: { send: () => {} },
    Gmcp: { on: () => {}, received: [] },
    Output: { append: () => {} },
    Client: { send: () => {} },
    document: {
      currentScript: opts.currentScript || null,
      documentElement: { appendChild: (el) => appended.push(el) },
      createElement: (tag) => ({ tagName: tag, style: {}, attrs: {},
        setAttribute(k, v) { this.attrs[k] = v; } }),
      body: { appendChild: () => {} },
      addEventListener: () => {},
    },
  };
  if (opts.chrome) sb.chrome = opts.chrome;
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(SRC, sb);
  return { sb, appended };
}

test('manifest: web_accessible_resources dla modulow ESM', () => {
  const m = JSON.parse(MANIFEST);
  const war = m.web_accessible_resources || [];
  assert.ok(
    war.some((e) => Array.isArray(e.resources) && e.resources.includes('arkadia_arkszept/*.js')),
    'manifest musi udostepniac arkadia_arkszept/*.js (loader wstrzykuje arkszept_main.js)'
  );
});

test('loader: chrome.runtime.getURL -> tag module z arkszept_main.js', () => {
  const { appended } = makeSandbox({
    chrome: { runtime: { getURL: (p) => 'chrome-extension://testid/' + p } },
  });
  assert.equal(appended.length, 1, 'dokladnie jeden tag modulu');
  assert.equal(appended[0].type, 'module');
  assert.equal(
    appended[0].src,
    'chrome-extension://testid/arkadia_arkszept/arkszept_main.js'
  );
});

test('loader: fallback document.currentScript (brak chrome w MAIN world)', () => {
  const { appended } = makeSandbox({
    currentScript: { src: 'chrome-extension://testid/arkadia_arkszept/arkszept.js' },
  });
  assert.equal(appended.length, 1);
  assert.equal(appended[0].type, 'module');
  assert.equal(
    appended[0].src,
    'chrome-extension://testid/arkadia_arkszept/arkszept_main.js'
  );
});

test('loader: brak chrome i currentScript -> cisza, bez wyjatku', () => {
  const { appended } = makeSandbox({});
  assert.equal(appended.length, 0, 'bez zrodla URL rozszerzenia nic nie wstrzykujemy');
});
