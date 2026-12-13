// teksty_dg_w_www.test.mjs — fala W25: STRAZNIK ODWROTNY.
// Kierunek: DARGOTH -> www. dg = prawda zrodlowa; www = port 1:1 co do
// literki (jedyny legalny wyjatek: KONSTRUKCJA klienta www — patrz
// ALLOWLIST). Audyt W24 wykryl, ze dotychczasowy guard (teksty_ui_1_1)
// sprawdza tylko kierunek www -> dg (wymusza brak wynalazkow www) — ale
// nie pilnuje, czy teksty dg w ogole DOSTALY sie do portu. Ten plik
// wyciaga WSZYSTKIE literaly UI z zrodla dg i wymaga ich obecnosci w
// zrodle www (minus dynamiczne i allowliste).
// Uruchamianie z katalogu www-plugin: node --test tests/teksty_dg_w_www.test.mjs
import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DG_SRC = [
  path.join(HERE, "..", "..", "testy", "engines", "arkadia-dargoth-arkszept", "index.ts"),
  path.join(HERE, "..", "testy", "engines", "arkadia-dargoth-arkszept", "index.ts"),
].find(fs.existsSync);
if (!DG_SRC) throw new Error("brak testy/engines/arkadia-dargoth-arkszept/index.ts (sibling ani pod repo)");
const DG = fs.readFileSync(DG_SRC, "utf8");
// www ma podzial na moduly (panel/logic/wire/...) — literal dg moze zyc w
// kazdym z nich; guard skanuje CALY katalog zrodlowy www.
const WWW_DIR = path.join(HERE, "..", "src", "arkadia_arkszept");
const WWW = fs.readdirSync(WWW_DIR).filter((f) => f.endsWith(".js"))
  .map((f) => fs.readFileSync(path.join(WWW_DIR, f), "utf8")).join("\n");

// ---------------------------------------------------------------------------
// Ekstrakcja literalow UI z dg: textContent/title/placeholder/aria-label =
// "..." oraz setAttribute("aria-label", "..."). Min 4 znaki, bez szablonow
// ${} (dynamiczne kompozycje weryfikuja testy panelu, nie guard tekstowy).
// ---------------------------------------------------------------------------
function extractLiterals(src) {
  const out = new Set();
  const re1 = /(?:textContent|title|placeholder|aria-label)\s*=\s*"((?:[^"\\$]|\\.){4,160})"/g;
  const re2 = /setAttribute\(\s*"aria-label",\s*"((?:[^"\\$]|\\.){4,160})"\)/g;
  const re3 = /"((?:[^"\\$]|\\.){4,160})"\s*,\s*"(?:info|ok|warn|error|success)"/g; // setStatus(tekst, kolor)
  let m;
  for (const re of [re1, re2, re3]) {
    while ((m = re.exec(src)) !== null) out.add(m[1]);
  }
  return [...out];
}

const literals = extractLiterals(DG);

// Repo testow moze jeszcze zawierac silnik 4.0.28. Te literaly sa sprzeczne
// z norma transportu i dg 4.1.1: nigdy nie wolno dopuscic ich do WWW, ale
// starszy wzorzec nie moze wymuszac ich obecnosci. Aktualne odpowiedniki
// ("wyslano" / "nie wyslano") wymusza takze tests/teksty_ui_1_1.test.mjs.
const OBSOLETE_TRANSPORT_LITERALS = new Set([
  "(niedostarczono)",
  " — dostarczono do serwera",
  "Usunięto u rozmówcy — dostarczono do serwera",
  "Wysłano żądanie wyczyszczenia — dostarczono do serwera",
  "Żądanie dostarczone do serwera",
  " (brak potwierdzenia z serwera)",
  "Wysłano żądanie wyczyszczenia (brak potwierdzenia z serwera)",
  " — porównaj kod bezpieczeństwa (brak potwierdzenia z serwera)",
  "Żądanie wysłane (brak potwierdzenia z serwera)",
  "Wysyłanie oferty parowania…",
  "Wysyłanie akceptacji parowania…",
  "Wysyłanie odrzucenia oferty…",
]);

// Literaly wycofane z obu produktow ustaleniami z testow live 2026-12-13
// (pozycja menu „Usuń parowanie lokalnie" — parowanie kasuje wylacznie
// zdalny UNPAIR). Pin mirrora w repo testow (4.2.2) jeszcze je niesie,
// wiec guard nie moze wymuszac ich obecnosci w www; test
// unpair_local_removal.test.mjs pilnuje, zeby nigdy nie wrocily.
const REMOVED_UI_LITERALS = new Set([
  "Parowanie usunięte lokalnie — nie wysłano żadnej komendy",
  // fala 7 (ustal. 7): obietnica "mniej linii" nie byla prawdziwa —
  // drabinka gray miesci sie tam, gdzie kolor (pomiar 2026-12-14).
  // Pin mirrora w repo testow (4.2.2) jeszcze ja niesie; test
  // ios_gray_ladder.test.mjs pilnuje, zeby nigdy nie wrocila.
  "Wyślij w skali szarości (mniej linii)",
]);

// ---------------------------------------------------------------------------
// ALLOWLIST — legalne braki w www, wyacznie KONSTRUKCJA klienta:
// "Enter wysyła" — instrukcja binda kompozera dg (www nie renderuje jej
//   w DOM, bo nie ma wlasnego klawiaturowego binda z opisem); teksty
//   kompozera sa 1:1 (placeholder "Treść szeptu" W22a).
// "Wróć do listy rozmów" — www ma klikalne kolumny listy/rozmowy bez
//   osobnego przycisku nawigacji (KONSTRUKCJA widoku); nawigacja dziala
//   1:1 funkcjonalnie (klik wiersza = switchTo).
// ---------------------------------------------------------------------------
const ALLOWLIST = [
  {lit: "Enter wysyła", why: "KONSTRUKCJA: instrukcja binda kompozera dg; www nie renderuje jej w DOM (wlasny bind bez etykiety)"},
  {lit: "Wróć do listy rozmów", why: "KONSTRUKCJA: www nawiguje kliknieciem kolumny listy/rozmowy, bez osobnego przycisku"},
];

test("W25: guard odwrotnny wyciaga litery UI z dg", () => {
  assert.ok(literals.length > 70, "ekstraktor powinien znalezc >70 literalow, znalazl " + literals.length);
});

test("W25: kazdy aktualny literal UI dg istnieje w www (minus allowlista)", () => {
  const allowed = new Set(ALLOWLIST.map((a) => a.lit));
  const missing = literals.filter((l) =>
    !allowed.has(l) && !OBSOLETE_TRANSPORT_LITERALS.has(l) &&
    !REMOVED_UI_LITERALS.has(l) && !WWW.includes(l));
  assert.deepEqual(missing, [],
    "litery dg nieobecne w www: " + JSON.stringify(missing));
});

test("3.5: przestarzale literaly transportu nigdy nie wystepuja w www", () => {
  const stale = [...OBSOLETE_TRANSPORT_LITERALS].filter((l) => WWW.includes(l));
  assert.deepEqual(stale, [], "przestarzale litery transportu: " + JSON.stringify(stale));
});

test("W25: wycofane litery UI nigdy nie wracaja do www", () => {
  const back = [...REMOVED_UI_LITERALS].filter((l) => WWW.includes(l));
  assert.deepEqual(back, [], "wycofane litery w www: " + JSON.stringify(back));
});

test("W25: allowlista konstrukcyjna — wpisy udokumentowane", () => {
  for (const a of ALLOWLIST) {
    assert.ok(DG.includes(a.lit), "literal z allowlisty faktycznie w dg: " + a.lit);
    assert.ok(a.why.startsWith("KONSTRUKCJA"), "uzasadnienie musi byc konstrukcyjne: " + a.lit);
  }
});
