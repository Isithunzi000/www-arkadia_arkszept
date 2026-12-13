// Fala L1 (testy live 2026-12-13): 3a notka konsolowa [ArkSzept] u odbiorcy
// bez kontaktu, 3b Anuluj oferte takze przy skrzyzowaniu LO z incoming,
// 6 oferta przychodzaca widoczna w stanie sparowanym (parity z dg).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LOGIC = readFileSync(join(ROOT, "src/arkadia_arkszept/arkszept_logic.js"), "utf8");
const PANEL = readFileSync(join(ROOT, "src/arkadia_arkszept/arkszept_panel.js"), "utf8");

function fnBody(src, name) {
  const m = src.match(new RegExp("(?:async )?function " + name + "\\([^)]*\\)[^{]*\\{"));
  if (!m) return "";
  const start = m.index;
  let depth = 0;
  for (let i = m.index + m[0].length - 1; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  return "";
}

test("L1-3a: oferta od nieznanego nadawcy daje notke [ArkSzept] w konsoli gry", () => {
  const body = fnBody(LOGIC, "handleControlFrame2");
  assert.notEqual(body, "", "brak handleControlFrame2");
  const i = body.indexOf("const c = sender");
  const j = body.indexOf("if (!c)");
  assert.ok(i >= 0 && j > i, "brak prologu sender/findContactCi");
  const head = body.slice(j, j + 700);
  assert.ok(head.includes('printGame("[ArkSzept] "'), "galez !c bez notki konsolowej [ArkSzept]");
  assert.ok(head.includes('frame.type === "offer"'), "notka bez bramki typu offer");
  assert.ok(head.includes("frame.pub"), "notka bez bramki pub");
  const lit = head.match(/printGame\("(\[ArkSzept\][^"]*)"/);
  assert.ok(lit, "nie udalo sie wyciagnac literalu notki");
  assert.match(lit[1], /^[\x20-\x7e]*$/, "notka zawiera znaki spoza ASCII (styl imperium_cal)");
});

test("L1-3b: Anuluj oferte dostepne takze przy skrzyzowaniu LO z incoming (www)", () => {
  const body = fnBody(PANEL, "renderPairZoneInner");
  assert.notEqual(body, "", "brak renderPairZoneInner");
  const i = body.indexOf("if (m.incoming)");
  assert.ok(i >= 0, "brak galezi m.incoming");
  const branch = body.slice(i, i + 1400);
  assert.ok(branch.includes("m.pendingCount > 0"), "galez incoming bez warunku pendingCount");
  assert.ok(branch.includes("Anuluj ofertę"), "galez incoming bez przycisku Anuluj oferte");
});

test("L1-6: oferta przychodzaca widoczna takze w stanie sparowanym (www)", () => {
  const body = fnBody(PANEL, "renderPairZoneInner");
  assert.notEqual(body, "", "brak renderPairZoneInner");
  const iAccept = body.indexOf("if (canAcceptOffer(c))");
  const iSparowany = body.indexOf('if (state === "sparowany")');
  assert.ok(iAccept >= 0 && iSparowany >= 0, "brak galezi canAcceptOffer/sparowany");
  assert.ok(iAccept < iSparowany,
    "galez canAcceptOffer musi byc PRZED galezia sparowany (parity z dg renderBanner)");
});
