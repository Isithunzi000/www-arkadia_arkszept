// Straznik swiezosci vos_wasm.js (port tests/test_vos_wasm.py z repo A):
// base64 w bundle'u musi dekodowac sie bajt w bajt do binariow
// zrodlowych w docs/arkszept-wasm/. Drugi test pinuje obecnosc modulow
// VoS w liscie FILES skryptu release'owego.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const ROOT = join(fileURLToPath(import.meta.url), "..", "..");

test("vos_wasm.js: base64 zgodna z binariami zrodlowymi", () => {
  const js = readFileSync(join(ROOT, "src", "arkadia_arkszept", "vos_wasm.js"), "utf8");
  const pairs = {
    CODEC2_WASM_B64: "docs/arkszept-wasm/codec2/arkszept_codec2.wasm",
    OPUS_WASM_B64: "docs/arkszept-wasm/opus-modul/arkszept_opus.wasm",
  };
  for (const [konst, rel] of Object.entries(pairs)) {
    const m = js.match(new RegExp(konst + '\\s*=\\s*\\n\\s*"([A-Za-z0-9+/=]+)";'));
    assert.ok(m, `brak stalej ${konst} w vos_wasm.js`);
    const decoded = Buffer.from(m[1], "base64");
    const src = readFileSync(join(ROOT, rel));
    assert.equal(
      createHash("sha256").update(decoded).digest("hex"),
      createHash("sha256").update(src).digest("hex"),
      `${konst} niezgodna z ${rel} — regeneruj: scripts/build_wasm_b64.py`,
    );
  }
});

test("make_release_zip.py: FILES zawiera moduly VoS", () => {
  const script = readFileSync(join(ROOT, "scripts", "make_release_zip.py"), "utf8");
  for (const name of ["vos.js", "vos_wasm.js", "webm.js",
                      "arkszept_codec2.js", "arkszept_opus.js"]) {
    assert.ok(script.includes(`"${name}"`), `brak ${name} w FILES make_release_zip.py`);
  }
});
