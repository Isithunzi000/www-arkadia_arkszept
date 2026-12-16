// 7.3: Codec2 700C jest znanym kodekiem odbiorczym, ale pozostaje poza
// nadawcza drabinka. Test rozdziela zachowanie protokolu od zgodnosci opisow.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pickCodec } from "../src/arkadia_arkszept/vos.js";
import {
    buildVoiceInner,
    parseVoiceInner,
    VOICE_KNOWN_CODECS,
} from "../src/arkadia_arkszept/wire.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("700C: drut akceptuje codec_id 3 i zachowuje bitstream", () => {
    assert.ok(VOICE_KNOWN_CODECS.includes(3));
    const frame = buildVoiceInner(
        3,
        2000,
        new Uint8Array([65]),
        new Uint8Array([1, 2, 3, 4]),
    );
    const parsed = parseVoiceInner(frame);
    assert.ok(parsed);
    assert.equal(parsed.codecId, 3);
    assert.equal(parsed.durationMs, 2000);
    assert.deepEqual([...parsed.bitstream], [1, 2, 3, 4]);
});

test("700C: nadawca wybiera wylacznie 0/1/2/6, a brak wariantu daje null", () => {
    for (const durationMs of [1, 1000, 10000, 60000, 600000]) {
        for (const captionLen of [0, 100, 1000, 5000, 20000]) {
            for (const peerCaps of [0x09, 0x29]) {
                const codec = pickCodec({
                    durationMs,
                    captionLen,
                    dietBytes: peerCaps === 0x29 ? 100 : null,
                    peerCaps,
                });
                assert.ok(codec === null || [0, 1, 2, 6].includes(codec),
                    `niedozwolony codec ${codec} dla ${durationMs}/${captionLen}`);
                assert.notEqual(codec, 3);
                // 1.2.0: 1300 (id 2) wypadl z drabinki nadawczej — odbior
                // tylko, jak 700C
                assert.notEqual(codec, 2);
            }
        }
    }
    assert.equal(pickCodec({
        durationMs: 600000,
        captionLen: 20000,
        dietBytes: null,
        peerCaps: 0x09,
    }), null);
});

test("700C: komentarz drabinki nadawczej opisuje odbior i brak auto-doboru", () => {
    const source = read("../src/arkadia_arkszept/vos.js");
    const normalized = source.replace(/\s*\*\s*/g, " ").replace(/\s+/g, " ");
    assert.match(normalized, /700C \(3\) has receive and decode support/);
    assert.match(normalized, /the sender ladder does not select it/);
    assert.match(normalized, /the receiver accepts and decodes (it|them)/);
    assert.match(normalized, /1300 is receive-only/);
    assert.match(normalized, /stay outside the sender ladder/);
    assert.doesNotMatch(source, /700C \(id 3\) odrzucone na zawsze/);
    assert.doesNotMatch(source, /700C pozostaje martwe/);
});

test("700C: komentarz listy znanych kodekow nie nazywa ID 3 rezerwacja", () => {
    const source = read("../src/arkadia_arkszept/wire.js");
    assert.match(source, /0-3 = Codec2/);
    assert.match(source, /3 = 700C, supported on the wire and at decode/);
    assert.match(source, /the sender ladder in vos\.js selects only 0\/1\/2/);
    assert.doesNotMatch(source, /3 = 700C reserved/);
    assert.doesNotMatch(source, /700C reserved, odrzucone na zawsze/);
});

test("700C: komentarz testu diet nie powtarza sprzecznej decyzji", () => {
    const source = read("vos-diet.test.mjs");
    assert.match(source, /700C \(punkt 1\) ma odbior i dekodowanie/);
    assert.match(source, /nadawcza drabinka go nie wybiera/);
    assert.doesNotMatch(source, /700C \(punkt 1\) odrzucone na zawsze/);
});

test("700C: specyfikacja opisuje odbior, dekodowanie i brak auto-doboru", () => {
    const spec = read("../docs/ARKSZEPT-v1.md");
    const normalized = spec.replace(/\s+/g, " ");
    assert.match(normalized, /poza drabinką nadawcy; zakres odbiorczy opisuje pkt\. 16\.5/);
    assert.match(normalized, /odbiór i dekodowanie; nadawca poza drabinką/);
    assert.match(normalized, /Odbiorca akceptuje i dekoduje Codec2 700C/);
    assert.match(normalized, /nie jest rezerwacją ani nieznanym kodekiem/);
    assert.match(normalized, /nadawcza drabinka nigdy go nie wybiera/);
    assert.match(normalized, /wynikiem jest brak wariantu, a nie przejście na 700C/);
    assert.match(normalized, /700C obsługiwane na odbiorze/);
    assert.doesNotMatch(spec, /700C[^\n]*(?:reserved|odrzucone na zawsze|pozostaje martwe)/i);
    assert.doesNotMatch(spec, /Rezygnacja zamknięta/);
});
