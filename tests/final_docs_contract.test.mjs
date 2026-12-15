import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const docs = Object.fromEntries([
  "docs/ARKSZEPT-v1.md",
  "docs/ARKSZEPT-v2.md",
  "docs/WIRE-v2.md",
  "docs/UI-v2.md",
  "docs/UI-v3.md",
  "docs/PORT.md",
].map((path) => [path, read(path)]));
const wire = read("src/arkadia_arkszept/wire.js");
const parity = JSON.parse(read("docs/PARITY-v1.json"));

function absent(paths, patterns) {
  const found = [];
  for (const path of paths) {
    for (const pattern of patterns) {
      if (pattern.test(docs[path])) found.push(`${path}: ${pattern}`);
    }
  }
  assert.deepEqual(found, []);
}

test("dokumenty nie przedstawiaja echa ani timeoutu jako dostarczenia", () => {
  absent(Object.keys(docs), [
    /delivered/i,
    /dostarczone do serwera/i,
    /dostarczono/i,
    /niedostarczono/i,
    /cz[eę][sś]ciowa dostawa/i,
    /zweryfikowano, dostarczono/i,
  ]);
  assert.match(docs["docs/ARKSZEPT-v1.md"], /brak ACK/i);
  assert.match(docs["docs/WIRE-v2.md"], /brak ACK/i);
});

test("dokumenty opisuja jedna oferte i epoke reassembly", () => {
  absent(["docs/ARKSZEPT-v1.md", "docs/WIRE-v2.md"], [
    /najnowsz[aą] ofert[eę]/i,
    /osiem najnowszych/i,
    /≤\s*8/,
    /kolizja bufor[oó]w niemo[żz]liwa/i,
  ]);
  assert.match(docs["docs/ARKSZEPT-v1.md"], /najwy[żz]ej jedna w[łl]asna oczekuj[aą]ca oferta/i);
  assert.match(docs["docs/WIRE-v2.md"], /najwy[żz]ej jedna oczekuj[aą]ca\s+oferta/i);
  assert.equal(docs["docs/WIRE-v2.md"].includes("epok"), true);
});

test("dokumenty WWW nie opisuja zapasowej puli entropii", () => {
  absent(Object.keys(docs), [
    /pul\w* entropii/i,
    /arkszept\.v3\.entropy/i,
    /entropyStorageKey/i,
    /EntropyPool\w*/i,
  ]);
  assert.match(docs["docs/ARKSZEPT-v1.md"], /crypto\.getRandomValues/);
  assert.match(docs["docs/WIRE-v2.md"], /crypto\.getRandomValues/);
});

test("dokumentacja UI rozroznia wynik transportu od dostarczenia", () => {
  for (const path of ["docs/UI-v2.md", "docs/UI-v3.md"]) {
    assert.match(docs[path], /wys[łl]ano cz[eę][sś]ciowo/i, path);
    assert.match(docs[path], /nie wys[łl]ano/i, path);
    assert.doesNotMatch(docs[path], /✓[^\n]*dostarcz/i, path);
  }
});

test("metadane parytetu wymieniaja tylko rzeczywiscie identyczne pliki", () => {
  assert.deepEqual(parity.byteIdenticalFiles.map((entry) => entry.www), [
    "src/arkadia_arkszept/arkszept_audio.js",
    "src/arkadia_arkszept/arkszept_audio_worklet.js",
    "src/arkadia_arkszept/arkszept_codec2.js",
    "src/arkadia_arkszept/arkszept_opus.js",
    "src/arkadia_arkszept/avif_enc.js",
    "src/arkadia_arkszept/avif_wasm.js",
    "src/arkadia_arkszept/character_context.js",
    "src/arkadia_arkszept/emoji.js",
    "src/arkadia_arkszept/ios.js",
    "src/arkadia_arkszept/ios_state.js",
    "src/arkadia_arkszept/profile.js",
    "src/arkadia_arkszept/storage.js",
    "src/arkadia_arkszept/vos.js",
    "src/arkadia_arkszept/vos_wasm.js",
    "src/arkadia_arkszept/webm.js",
    "src/arkadia_arkszept/wire.js",
  ]);
  assert.deepEqual(parity.byteIdenticalDocumentation, [
    "docs/ARKSZEPT-v1.md",
    "docs/PORT.md",
    "docs/UI-v2.md",
    "docs/UI-v3.md",
    "docs/WIRE-v2.md",
    "docs/ZASADY-TRANSPORTU.md",
  ]);
});

test("opis nadawczego VOICE obejmuje Codec2 700C", () => {
  assert.equal(wire.includes("@param {number} codecId 0-3 Codec2, 6 Opus/diet"), true);
  assert.equal(wire.includes("ASK_VOICE_CODEC: unknown codec_id (0-3 Codec2, 6 Opus/diet)"), true);
  assert.equal(wire.includes("3 reserved"), false);
});
