// Strażnik selektywnego kasowania korelacji kontrolnej przy błędzie gry
// oraz atrybucji resetu i reakcji. Ramki DELETE/WIPE/UNPAIR/REACTION mają
// msgId z licznika sesji, a stałe "AAA" występuje w ramkach pozasesyjnych.
// Identyfikator operacji zapobiega usunięciu korelacji innej ramki o tym
// samym msgId. Sukces operacji powstaje lokalnie po transporcie, nie na echu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = readFileSync(join(ROOT, "src/arkadia_arkszept/arkszept_logic.js"), "utf8");
const WIRE = readFileSync(join(ROOT, "src/arkadia_arkszept/wire.js"), "utf8");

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

function after(marker, length = 1400) {
  const i = SRC.indexOf(marker);
  assert.ok(i >= 0, `brak kotwicy ${marker}`);
  return SRC.slice(i, i + length);
}

test("reset: repair ustawia atrybucję błędu i identyfikator korelacji", () => {
  const body = fnBody("repair");
  assert.notEqual(body, "", "brak repair");
  assert.ok(body.includes("const controlOperationId = registerControlEcho(c, r.frame, \"AAA\", { kind: \"reset\""),
    "repair bez rejestracji korelacji przez wspólną funkcję");
  assert.ok(body.includes("ctrl: \"reset\", controlOperationId: controlOperationId"),
    "repair bez controlOperationId w sentRef");
  assert.ok(body.includes("lastSentRef = sentRef"), "repair bez lastSentRef");
  assert.ok(body.includes("lastSentAt = now()"), "repair bez lastSentAt");
});

test("handleSendError: gałąź del-leg kasuje wyłącznie korelację bieżącej operacji", () => {
  const body = after('if (ctrl === "del-leg")', 1200);
  assert.ok(body.includes("controlEcho.discard(ctlKey(msgId || \"AAA\"), controlOperationId)"),
    "gałąź del-leg bez selektywnego kasowania korelacji");
});

test("handleSendError: gałąź catch-all kasuje wyłącznie korelację bieżącej operacji", () => {
  const body = after("if (ctrl && CTRL_ERROR_MSGS[ctrl])");
  assert.ok(body.includes("controlEcho.discard(ctlKey(msgId || \"AAA\"), controlOperationId)"),
    "gałąź catch-all bez selektywnego kasowania korelacji");
});

test("lastSentRef i akcje zachowują msgId oraz controlOperationId", () => {
  for (const name of ["deleteRemote", "mcDeleteLeg", "wipe", "unpair"]) {
    const body = fnBody(name);
    assert.notEqual(body, "", `brak ${name}`);
    assert.ok(body.includes("lastSentRef = sentRef"), `${name} bez lastSentRef`);
    assert.ok(body.includes("msgId: msgId"), `${name} bez msgId w sentRef`);
    assert.ok(body.includes("controlOperationId: controlOperationId"), `${name} bez identyfikatora operacji`);
  }
  const body = fnBody("sendReactionQueued");
  assert.notEqual(body, "", "brak sendReactionQueued");
  assert.ok(body.includes('ctrl: "react"'), "sendReactionQueued bez ctrl react");
  assert.ok(body.includes("msgId: msgId"), "sendReactionQueued bez msgId w sentRef");
  assert.ok(body.includes("controlOperationId: controlOperationId"), "sendReactionQueued bez identyfikatora operacji");
  assert.ok(body.includes("lastSentAt = now()"), "sendReactionQueued bez lastSentAt");
});

test("CTRL_ERROR_MSGS zawiera statusy dla resetu i reakcji", () => {
  const i = SRC.indexOf("const CTRL_ERROR_MSGS");
  assert.ok(i >= 0, "brak CTRL_ERROR_MSGS");
  const decl = SRC.slice(i, i + 800);
  assert.ok(decl.includes('"reset"'), "CTRL_ERROR_MSGS bez statusu dla resetu");
  assert.ok(decl.includes('"react"'), "CTRL_ERROR_MSGS bez statusu dla reakcji");
});

test("mcDeleteLeg: sukces i oznaczenie nogi powstają po pomyślnym transporcie", () => {
  const body = fnBody("mcDeleteLeg");
  assert.notEqual(body, "", "brak mcDeleteLeg");
  assert.ok(body.includes("const result = await sendFrameLines"), "brak wyniku transportu");
  assert.ok(body.includes("if (!result.ok)"), "brak obsługi nieudanego transportu");
  assert.ok(body.includes("mcDelLegSent({"), "brak lokalnego oznaczenia nogi po transporcie");
  assert.ok(body.includes('if (completed || announce) setStatus("Wysłano żądanie usunięcia do " + rc.name, "success")'),
    "komunikat sukcesu nie respektuje completed lub announce");
  assert.ok(body.indexOf("if (!result.ok)") < body.indexOf("mcDelLegSent({"),
    "noga jest oznaczana przed sprawdzeniem wyniku transportu");
});

test("mcDelLegSent: domknięcie grupy zależy od lokalnych wyników nóg", () => {
  const body = fnBody("mcDelLegSent");
  assert.notEqual(body, "", "brak mcDelLegSent");
  assert.ok(body.includes("meta.leg.deleted = true"));
  assert.ok(body.includes('legs.every((l) => l.deleted || l.status === "nie-wyslano")'));
  assert.ok(body.includes("removeEntry(host, meta.entry)"));
});

test("komentarze bez nieprawdziwego stałego AAA dla ramek kasowania", () => {
  assert.ok(!SRC.includes('ramki DELETE mają msgId "AAA"'));
  assert.ok(!SRC.includes('ramki DELETE maja msgId "AAA"'));
  assert.ok(!WIRE.includes('rejestruje pod msgId "AAA"'));
});


test("mcDelLegSent: tabela stanow blokuje usuniecie dla nog nierozstrzygnietych", () => {
  const body = fnBody("mcDelLegSent");
  assert.notEqual(body, "", "brak mcDelLegSent");
  const factory = new Function("deps", `
    const { contacts } = deps;
    const ui = null;
    const activeContactName = "HostTest";
    const mcAggregate = () => undefined;
    const removeEntry = (host, entry) => {
      host.history = host.history.filter((item) => item !== entry);
    };
    const emitHistory = () => undefined;
    const isWindowOpen = () => false;
    const renderHistory = () => undefined;
    ${body}
    return mcDelLegSent;
  `);
  const cases = [
    { status: "pending", deleted: false, completed: false },
    { status: "wyslano-czesciowo", deleted: false, completed: false },
    { status: "nie-wyslano", deleted: false, completed: true },
    { status: "wyslano", deleted: false, completed: false },
    { status: "wyslano", deleted: true, completed: true },
  ];
  for (const item of cases) {
    const first = { status: "wyslano", deleted: false };
    const second = { status: item.status, deleted: item.deleted };
    const entry = { recipients: [first, second] };
    const host = { history: [entry] };
    const contacts = new Map([["HostTest", host]]);
    const complete = factory({ contacts });
    assert.equal(complete({ hostName: "HostTest", entry, leg: first }), item.completed,
      `${item.status}, deleted=${item.deleted}: bledny wynik domkniecia`);
    assert.equal(host.history.includes(entry), !item.completed,
      `${item.status}, deleted=${item.deleted}: bledny stan historii`);
  }
});
