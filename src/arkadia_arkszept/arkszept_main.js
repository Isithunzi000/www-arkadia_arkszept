// arkszept_main.js — punkt wejsciowy modulow ESM arkadia_arkszept (W2).
//
// MV3: skrypt tresci (arkszept.js, klasyczny) wstrzykuje ten plik jako
// <script type="module"> z URL rozszerzenia (web_accessible_resources;
// arkadia.rpg.pl nie wysyla CSP). Tu laduje sie graf modulow
// kryptograficznych 1:1 z repo A (bez jakichkolwiek zmian w modulach)
// i wystawia most na shim drutu (window.__arkszept_shim).
//
// Logika pluginu (maszyna parowania N/O/P, szept tekstowy www<->Dargoth)
// dochodzi w dalszych krokach fali W2 — ten plik jest stabilnym punktem
// montowania: moduly sa ladowane i rejestrowane od pierwszego kroku,
// wiec smoke załadowania grafu jest mozliwy juz teraz.
import * as Wire from "./wire.js";
import * as Vos from "./vos.js";
import * as Emoji from "./emoji.js";

window.__arkszept_core = {
  wire: Wire,
  vos: Vos,
  emoji: Emoji,
  shim: function () { return window.__arkszept_shim || null; },
};
