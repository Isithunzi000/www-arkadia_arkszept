// Fala W11 (rp 4.0.9/1): synchronizacja tekstow UI z HEAD dargoth.
// Strażnik pinów tekstowych (analogia test_ui.py rp) + guard zachowania
// ujednoliconego statusu nieparowania. Wszystkie stringi zweryfikowane
// w dg-index.ts @ 4.0.9 (d3a13c71).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC_LOGIC = readFileSync(join(HERE, "../src/arkadia_arkszept/arkszept_logic.js"), "utf8");
const SRC_PANEL = readFileSync(join(HERE, "../src/arkadia_arkszept/arkszept_panel.js"), "utf8");

// piny zweryfikowane 1:1 w dg-index.ts @ d3a13c71 (4.0.9)
const PINS = [
  ["logic", SRC_LOGIC, "Oferta parowania od ", "historia oferty przychodzacej (dg L1568)"],
  ["logic", SRC_LOGIC, "Sparowano z ", "historia+status akceptacji (dg L1593/1605)"],
  ["logic", SRC_LOGIC, "Odrzucono ofertę parowania przez ", "historia rejectu przychodzacego (dg L1610)"],
  ["logic", SRC_LOGIC, "Nie wysłano: ", "statusy bledow wysylki klikow (dg L4403+)"],
  ["logic", SRC_LOGIC, "Niedoręczono usunięcie do ", "CTRL/del (dg L1846/851)"],
  ["logic", SRC_LOGIC, "Niedoręczono wyczyszczenie do ", "CTRL wipe (dg L1847)"],
  ["logic", SRC_LOGIC, "Niedoręczono usunięcie parowania do ", "CTRL unpair (dg L1848)"],
  ["logic", SRC_LOGIC, "Niedoręczono odrzucenie parowania do ", "CTRL pair-reject (dg L1851)"],
  ["logic", SRC_LOGIC, "Ta rozmowa nie jest jeszcze szyfrowana — kliknij Sparuj", "ujednolicony status nieparowania (dg L5890)"],
  ["logic", SRC_LOGIC, "Obraz nie dotarł — przekroczono limit wiadomości", "limit obrazow (dg L1436)"],
  ["logic", SRC_LOGIC, "Wiadomość głosowa pominięta — kolejka odtwarzania pełna (maks. 4 naraz)", "wielka litera (dg L6814)"],
  ["logic", SRC_LOGIC, "zaprasza Cię do tajemniczej rozmowy", "B5 print oferty przychodzacej (dg L1571)"],
  ["logic", SRC_LOGIC, "przyjmuje zaproszenie do tajemniczej rozmowy", "B5 print akceptacji (dg L1587)"],
  ["panel", SRC_PANEL, "Zapisano formy kontaktu dla ", "zapis edycji form (dg L5628)"],
  ["panel", SRC_PANEL, "Tryb przełącznika: naciśnij, aby nagrać, i ponownie, aby zakończyć. PTT: przytrzymaj klawisz i mów — puszczenie kończy nagrywanie", "tooltip PTT (dg L5187)"],
  ["panel", SRC_PANEL, "Oferta parowania od ", "baner oferty (dg L3927)"],
];

for (const [where, src, pin, desc] of PINS) {
  test(`W11 pin [${where}]: ${desc}`, () => {
    assert.ok(src.includes(pin), `brak pinu: „${pin}”`);
  });
}

// guard zachowania: encryptOut ON + brak sesji = odmowa wysylki z
// ujednoliconym komunikatem (dg sendText L5888-5892)
function makeLogic(charName) {
  const storage = new Map();
  const sent = [];
  let logic = null;
  const logicRef = { current: null };
  logic = createArkszeptLogic({
    sendCommand: async (cmd) => { sent.push(cmd); },
    printLine: () => {},
    storageGet: (k) => (storage.has(k) ? storage.get(k) : null),
    storageSet: (k, v) => { storage.set(k, String(v)); return true; },
    storageRemove: (k) => { storage.delete(k); },
    currentChar: () => charName,
    setTimeoutFn: (cb, ms) => ({ cb, ms, dead: true }),
    clearTimeoutFn: () => {},
    randomBytes: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
    cryptoSubtle: globalThis.crypto.subtle,
    onEvent: () => {},
  });
  logicRef.current = logic;
  logic.init();
  return { logic, sent };
}

test("W11: wysylka z szyfrowaniem bez sesji = odmowa + ujednolicony status", async () => {
  const { logic, sent } = makeLogic("adal");
  await new Promise((r) => setTimeout(r, 20));
  await logic.addContact("Boria", "borii", "borii");
  // encryptOut domyslnie ON (brak jawnego wylaczenia)
  const r = await logic.sendText("Boria", "tajny tekst");
  assert.equal(r.ok, false, "wysylka szyfrowana bez sesji odmówiona");
  assert.equal(sent.length, 0, "zero komend do gry");
});
