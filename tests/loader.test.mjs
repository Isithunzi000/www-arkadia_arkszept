// Fala W0 (2026-10-12): loader modulow ESM — przepisany. Defekt produkcyjny:
// stary loader w shime (extensionBaseUrl) zakladal chrome.runtime albo
// document.currentScript w world MAIN; MV3 nie daje chrome.runtime w MAIN,
// a currentScript jest zawsze null dla skryptow tresci -> extensionBaseUrl()
// zwracalo null -> loadModules() cicho returnowal -> plugin w ogole nie
// wstawal w prawdziwym Chrome (RED udowodniony syntetycznie: repro Playwright
// na klientcie www: __arkszept_core undefined, /arkszept lecialo do gry,
// gra odpowiadala echem "> /arkszept"). e2e nie zlapalo, bo adapter
// doklejal modul recznie (workaround "defekt repoB" z raportu E1).
// Nowa projektura: osobny skrypt tresci w swiecie IZOLOWANYM liczy URL
// przez chrome.runtime.getURL i wstrzykuje <script type="module">; DOM
// wspolny, wiec modul wykonuje sie w MAIN i widzi __arkszept_shim.
// Manifest: web_accessible "*.js" (pliki plasko przy manifeście — layout
// release ZIP; stara wartosc "arkadata_arkszept/*.js" wskazywala
// nieistniejacy zagniezdzony podkatalog = 404 nawet gdyby loader dzialal).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src', 'arkadia_arkszept');
const LOADER = readFileSync(join(SRC, 'arkszept_loader.js'), 'utf8');
const SHIM = readFileSync(join(SRC, 'arkszept.js'), 'utf8');
const MANIFEST = JSON.parse(readFileSync(join(SRC, 'manifest.json'), 'utf8'));

// Kontekst swiata izolowanego: pelne API rozszerzenia (chrome.runtime),
// wspolny DOM. DOM klienta www (Input/Gmcp) loadera nie obchodzi — musi
// wstrzyknac modul nawet gdy klient jeszcze nie wstawil globali.
function makeSandbox(opts = {}) {
  const appended = [];
  const el = () => ({
    style: {},
    attrs: {},
    setAttribute(k, v) { this.attrs[k] = v; },
  });
  const sb = {
    console,
    document: {
      documentElement: {
        appendChild: (x) => { appended.push(x); },
      },
      createElement: (tag) => ({ tagName: tag, ...el() }),
    },
  };
  if (opts.chrome) sb.chrome = opts.chrome;
  sb.window = sb; // window === globalThis jak w przegladarce
  vm.createContext(sb);
  vm.runInContext(LOADER, sb);
  return { sb, appended };
}

test('manifest: loader jako osobny content script w swiecie izolowanym', () => {
  const scripts = MANIFEST.content_scripts || [];
  const loader = scripts.find((e) => (e.js || []).includes('arkszept_loader.js'));
  assert.ok(loader, 'manifest musi rejestrowac arkszept_loader.js');
  assert.equal(loader.world, undefined, 'loader bez "world" = swiat izolowany (chrome.runtime dostepne)');
  assert.equal(loader.run_at, 'document_idle');
  const shim = scripts.find((e) => (e.js || []).includes('arkszept.js'));
  assert.ok(shim, 'shim drutu nadal zarejestrowany');
  assert.equal(shim.world, 'MAIN', 'shim zostaje w MAIN (hooki Input/Gmcp)');
});

test('manifest: web_accessible_resources = plaskie *.js (layout release ZIP)', () => {
  const war = MANIFEST.web_accessible_resources || [];
  const flat = war.some((e) => Array.isArray(e.resources) && e.resources.includes('*.js'));
  assert.ok(flat, 'pliki plasko przy manifeście; arkadia_arkszept/*.js wskazywalo nieistniejacy podkatalog');
  const nested = war.some((e) => Array.isArray(e.resources) && e.resources.includes('arkadia_arkszept/*.js'));
  assert.ok(!nested, 'stara zagniezdzona sciezka = 404 w produkcji');
});

test('loader: chrome.runtime.getURL -> dokladnie jeden tag module z arkszept_main.js', () => {
  const { sb, appended } = makeSandbox({
    chrome: { runtime: { getURL: (p) => 'chrome-extension://testid/' + p } },
  });
  assert.equal(appended.length, 1, 'dokladnie jeden tag modulu');
  assert.equal(appended[0].type, 'module');
  assert.equal(appended[0].src, 'chrome-extension://testid/arkszept_main.js');
  assert.equal(sb.__arkadia_arkszept_loader__, true, 'flaga jednokrotnego wykonania');
});

test('loader: brak chrome (srodowisko bez API rozszerzenia) -> cisza, bez wyjatku', () => {
  const { appended } = makeSandbox({});
  assert.equal(appended.length, 0, 'bez zrodla URL rozszerzenia nic nie wstrzykujemy');
});

test('loader: brak documentElement -> cisza, bez wyjatku', () => {
  const appended = [];
  const sb = {
    console,
    chrome: { runtime: { getURL: (p) => 'chrome-extension://testid/' + p } },
    document: { createElement: () => ({ style: {} }) },
  };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(LOADER, sb);
  assert.equal(appended.length, 0);
  assert.doesNotThrow(() => vm.runInContext(LOADER, sb), 'powtorne wykonanie = no-op');
});

test('shim: martwy extensionBaseUrl usuniety (jedna sciezka ladowania)', () => {
  assert.ok(!SHIM.includes('function extensionBaseUrl'), 'stary loader musi zniknac z shima');
  assert.ok(!SHIM.includes('function loadModules'), 'shim nie wstrzykuje modulow');
  assert.ok(SHIM.includes('__arkszept_shim'), 'powierzchnia diagnostyczna shima nietknieta');
});

test('release: arkszept_loader.js w FILES make_release_zip.py', () => {
  const scriptSrc = readFileSync(join(ROOT, 'scripts', 'make_release_zip.py'), 'utf8');
  assert.ok(scriptSrc.includes('"arkszept_loader.js"'), 'loader w ZIP-ie release');
  assert.ok(existsSync(join(SRC, 'arkszept_loader.js')), 'plik loadera w src');
});
