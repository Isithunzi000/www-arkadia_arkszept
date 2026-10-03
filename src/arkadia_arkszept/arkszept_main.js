// arkszept_main.js — punkt wejsciowy modulow ESM arkadia_arkszept (W2).
//
// MV3: skrypt tresci (arkszept.js, klasyczny) wstrzykuje ten plik jako
// <script type="module"> z URL rozszerzenia (web_accessible_resources;
// arkadia.rpg.pl nie wysyla CSP). Tu laduje sie graf modulow
// kryptograficznych 1:1 z repo A (bez zmian w modulach) + logika
// pluginu (arkszept_logic.js, transliteracja index.ts) i most na shim
// drutu (window.__arkszept_shim).
//
// Kolejnosc startu: shim (klasyczny) laduje sie jako pierwszy i do
// momentu rejestracji handlera buforuje ramki comm (fail-open);
// po zaladowaniu tego modulu bufor jest odtwarzany w kolejnosci.
import * as Wire from "./wire.js";
import * as Vos from "./vos.js";
import * as Emoji from "./emoji.js";
import { createArkszeptLogic } from "./arkszept_logic.js";

const ORANGE_ANSI = "\u001B[38;5;208m";
const RESET_ANSI = "\u001B[0m";

function depsForPage() {
  const shim = () => window.__arkszept_shim || null;
  const lastEvents = [];
  return {
    sendCommand: (cmd) => {
      const s = shim();
      if (s) s.sendQuiet(cmd);
    },
    printLine: (text) => {
      // notka pomaranczowa jak output.print w Dargoth (colors.fromHex);
      // druk = push do Output.buffer typu 'comm' (sciezka klienta www)
      try {
        if (window.Output && Array.isArray(window.Output.buffer)) {
          window.Output.buffer.push({ text: ORANGE_ANSI + text + RESET_ANSI, type: "comm" });
        }
      } catch (e) { /* ignore */ }
    },
    storageGet: (k) => window.localStorage.getItem(k),
    storageSet: (k, v) => { window.localStorage.setItem(k, v); return true; },
    storageRemove: (k) => window.localStorage.removeItem(k),
    currentChar: () => {
      try { return window.localStorage.getItem("currentCharacter") || ""; }
      catch (e) { return ""; }
    },
    setTimeoutFn: (cb, ms) => window.setTimeout(cb, ms),
    clearTimeoutFn: (id) => window.clearTimeout(id),
    randomBytes: (n) => window.crypto.getRandomValues(new Uint8Array(n)),
    cryptoSubtle: (window.crypto && window.crypto.subtle) || null,
    onEvent: (name, payload) => {
      lastEvents.push({ name, payload, ts: Date.now() });
      if (lastEvents.length > 50) lastEvents.shift();
    },
  };
}

const deps = depsForPage();
const logic = createArkszeptLogic(deps);
logic.init();

// Werdyktownik linii + brama komend: shim pytaja o kazda linie/komende.
window.__arkszept_on_line__ = (line) => logic.onLine(line);
window.__arkszept_on_command__ = (cmd) => logic.onCommand(cmd);

// Odtworzenie zbuforowanych ramek comm (shim czekal na ten handler).
const shim = window.__arkszept_shim || null;
if (shim && typeof shim.setLineHandler === "function") {
  shim.setLineHandler(window.__arkszept_on_line__);
}

// cykliczny sweep TTL (F9): co 1 s jak w index.ts
window.setInterval(() => {
  try { logic.sweepExpired(); } catch (e) { /* ignore */ }
}, 1000);

window.__arkszept_core = {
  wire: Wire,
  vos: Vos,
  emoji: Emoji,
  logic: logic,
  shim: () => window.__arkszept_shim || null,
};
