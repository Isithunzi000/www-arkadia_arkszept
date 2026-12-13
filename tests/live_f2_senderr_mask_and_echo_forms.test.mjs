// Fala L2 (testy live 2026-12-13): 5 linie odmowy serwera maskowane
// bezwarunkowo (echo konsumuje rejestracje wysylki przed odmowa), 8 echo
// kontrolne korelowane po dopełniaczu LUB miejscowniku celu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LOGIC = readFileSync(join(ROOT, "src/arkadia_arkszept/arkszept_logic.js"), "utf8");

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

test("L2-5: cztery linie odmowy serwera ida przez werdykt bezwarunkowego masku", () => {
  const onLine = fnBody(LOGIC, "onLine");
  assert.notEqual(onLine, "", "brak onLine");
  for (const re of ["ERR_WHISPER_RE", "ERR_TELEPATHY_RE", "ERR_TELEPATHY_OFFLINE_RE", "ERR_TELEPATHY_INACTIVE_RE"]) {
    const i = onLine.indexOf(re + ".test(line)");
    assert.ok(i >= 0, `brak gate'u dla ${re}`);
    const gate = onLine.slice(i, onLine.indexOf("\n", i));
    assert.ok(gate.includes("sendErrorVerdict("), `gate ${re} nie uzywa sendErrorVerdict`);
    assert.ok(!gate.includes('action: "pass"'), `gate ${re} wciaz przepuszcza surowo`);
  }
  const verdict = fnBody(LOGIC, "sendErrorVerdict");
  assert.notEqual(verdict, "", "brak sendErrorVerdict");
  assert.ok(verdict.includes("handleSendError(errKind, bearer)"), "werdykt bez efektow handleSendError");
  assert.ok(verdict.includes("SEND_ERROR_MSGS[errKind]"), "werdykt bez statusu z rodzaju bledu");
  const tail = verdict.slice(verdict.indexOf("return"));
  assert.ok(tail.includes('action: "mask"'), "werdykt nie zwraca mask bezwarunkowo");
});

test("L2-8: echo kontrolne korelowane po dopełniaczu lub miejscowniku celu (www)", () => {
  const handleEcho = fnBody(LOGIC, "handleEcho");
  assert.notEqual(handleEcho, "", "brak handleEcho");
  const first = handleEcho.indexOf("controlEcho.matchEcho(");
  assert.ok(first >= 0, "brak pierwszego matchEcho");
  const second = handleEcho.indexOf("controlEcho.matchEcho(", first + 10);
  assert.ok(second > first, "brak drugiej proby matchEcho (dative|genitive)");
  const seg = handleEcho.slice(first, second + 500);
  const altHelper = fnBody(LOGIC, "dativeByGenitive");
  assert.notEqual(altHelper, "", "brak pomocnika dativeByGenitive");
  assert.ok(altHelper.includes("findByGenitive"), "pomocnik nie korzysta z findByGenitive");
  assert.ok(seg.includes("dativeByGenitive"), "druga proba nie uzywa dativeByGenitive");
});
