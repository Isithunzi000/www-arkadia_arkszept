// Strażnik atrybucji błędów gry per akcja kontrolna. Gra zwraca błąd
// asynchronicznie, bez adresata, dlatego każda akcja ustawia lastSentRef.ctrl.
// Rozpoznany błąd zatrzymuje lokalny sukces. DELETE po pomyślnym transporcie
// usuwa wpis lokalnie, ale nie przedstawia tego jako potwierdzenia odbiorcy.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = readFileSync(join(ROOT, "src/arkadia_arkszept/arkszept_logic.js"), "utf8");

function fnBody(name) {
  const m = SRC.match(new RegExp("function " + name + "\\([^)]*\\)[^{]*\\{"));
  if (!m) return "";
  const start = m.index;
  let depth = 0;
  for (let i = m.index + m[0].length - 1; i < SRC.length; i++) {
    if (SRC[i] === "{") depth++;
    else if (SRC[i] === "}") {
      depth--;
      if (depth === 0) return SRC.slice(start, i + 1);
    }
  }
  return "";
}

test("wszystkie akcje kontrolne ustawiają ctrl w lastSentRef", () => {
  for (const ctrl of ['"del"', '"del-leg"', '"wipe"', '"unpair"', '"pair-offer"', '"pair-accept"', '"pair-reject"', '"reset"', '"react"']) {
    assert.ok(SRC.includes("ctrl: " + ctrl), `akcja kontrolna bez ctrl ${ctrl} w lastSentRef`);
  }
});

test("CTRL_ERROR_MSGS jest kompletne, a handleSendError ma gałąź ctrl", () => {
  const i = SRC.indexOf("const CTRL_ERROR_MSGS");
  assert.ok(i >= 0, "brak CTRL_ERROR_MSGS");
  const decl = SRC.slice(i, i + 500);
  for (const frag of ["Nie wysłano usunięcia do ", "Nie wysłano wyczyszczenia do ",
    "Nie wysłano usunięcia parowania do ",
    "Nie wysłano żądania naprawy do ", "Nie wysłano reakcji do "]) {
    assert.ok(decl.includes(frag), `CTRL_ERROR_MSGS bez „${frag}”`);
  }
  assert.ok(SRC.includes("if (ctrl && CTRL_ERROR_MSGS[ctrl])"));
});

test("bramki form akcji kontrolnych są zgodne z nośnikiem transportu", () => {
  for (const [name, arg, what] of [
    ["unpair", "c", "usunięcie parowania"],
    ["repair", "c", "naprawa szyfrowania"],
    ["wipe", "c", "wyczyszczenie rozmowy"],
    ["deleteRemote", "c", "usunięcie wiadomości"],
    ["mcDeleteLeg", "rc", "usunięcie wiadomości"],
  ]) {
    const body = fnBody(name);
    assert.notEqual(body, "", `brak ${name}`);
    assert.ok(body.includes(`gateForms(${arg}, bearerOf(${arg}), "${what}")`),
      `${name}: bramka form niezgodna z transportem`);
    assert.ok(!body.includes(`gateForms(${arg}, "szept"`),
      `${name}: bramka sztywno na szept`);
  }
  for (const [name, what] of [
    ["pair", "parowanie"],
    ["accept", "parowanie"],
    ["reject", "odrzucenie oferty"],
  ]) {
    const body = fnBody(name);
    assert.notEqual(body, "", `brak ${name}`);
    assert.ok(body.includes(`gateForms(c, "szept", "${what}")`),
      `${name}: parowanie ma być wymuszone szeptem`);
  }
});

test("deleteRemote usuwa wpis dopiero po pomyślnym transporcie żądania", () => {
  const body = fnBody("deleteRemote");
  assert.notEqual(body, "", "brak deleteRemote");
  assert.ok(body.includes('kind: "del"'), "deleteRemote nie rejestruje korelacji kind del");
  assert.ok(body.includes("deletingEntries"), "deleteRemote bez guardu jednego kasowania w locie");
  assert.ok(body.includes('ctrl: "del"'), "deleteRemote bez ctrl w sentRef");
  assert.ok(body.includes("if (!result.ok)"), "deleteRemote bez kontroli wyniku transportu");
  assert.ok(body.includes("removeEntry(c, entry)"), "deleteRemote nie usuwa wpisu po transporcie");
  assert.ok(body.indexOf("if (!result.ok)") < body.indexOf("removeEntry(c, entry)"),
    "wpis jest usuwany przed sprawdzeniem wyniku transportu");
  assert.ok(body.includes('setStatus("Wysłano żądanie usunięcia do " + c.name, "success")'),
    "komunikat opisuje dostarczenie zamiast wysłania żądania");
});

test("korelacja kontrolna i timeout nie ustalają wyniku DELETE", () => {
  const i = SRC.indexOf("const controlEcho = new EchoTracker");
  assert.ok(i >= 0, "brak controlEcho");
  const config = SRC.slice(i, i + 320);
  assert.ok(!config.includes("onDelivered"));
  assert.ok(!config.includes("onMatch"));
  assert.ok(!config.includes("onTimeout"));
  const body = fnBody("deleteRemote");
  assert.ok(!body.includes("new Promise"), "DELETE nie może czekać na echo");
  assert.ok(!body.includes("resolve("), "DELETE nie może być rozstrzygane przez korelację");
});
