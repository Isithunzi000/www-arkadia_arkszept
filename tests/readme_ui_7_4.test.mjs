// 7.4: README ma opisywac aktualny chip nosnika, parowanie w pairzone
// i techniczna role echa. Kontrole produkcji pozostaja zielone przed
// korekta dokumentacji; awarie RED dotycza wylacznie starego README.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const normalize = (text) => text.replace(/\s+/g, " ");

const panel = normalize(read("../src/arkadia_arkszept/arkszept_panel.js"));
const logic = normalize(read("../src/arkadia_arkszept/arkszept_logic.js"));
const readme = read("../README.md");
const readmeNormalized = normalize(readme);

test("7.4: nosnik wybiera chip w naglowku z pozycjami menuitemradio", () => {
    assert.match(panel, /bearerChip\.className = "bearer-chip"/);
    assert.match(panel, /peer\.appendChild\(bearerChip\)/);
    assert.match(panel, /bearerChip\.textContent = \(c\.bearer === "telepatia" \? "Telepatia" : "Szept"\) \+ " ▾"/);
    assert.match(panel, /for \(const b of \["szept", "telepatia"\]\)/);
    assert.match(panel, /item\.setAttribute\("role", "menuitemradio"\)/);
    assert.match(panel, /item\.setAttribute\("aria-checked", c\.bearer === b \? "true" : "false"\)/);
});

test("7.4: parowanie jest w pairzone i CTA pustej historii, oferta ma dwie decyzje", () => {
    assert.match(panel, /pairzone\.appendChild\(mkBtn\("primary", "Sparuj", pairTooltip\(c\)/);
    assert.match(panel, /pairzone\.appendChild\(mkBtn\("primary", "Akceptuj"/);
    assert.match(panel, /pairzone\.appendChild\(mkBtn\("danger", "Odrzuć"/);
    assert.match(panel, /c\.machine\.state === "niesparowany" && c\.history\.length === 0/);
    assert.match(panel, /cta\.className = "pbtn primary empty-cta"; cta\.textContent = "Sparuj"/);
});

test("7.4: telepatia uzywa pomysl do, ma dwie linie, a parowanie zawsze idzie szeptem", () => {
    assert.match(logic, /const TELEPATHY_MAX_LINES = 2/);
    assert.match(logic, /bearer === "telepatia" \? telepathyCommand\(c\.genitive, body\) : whisperCommand\(c\.dative, body\)/);
    assert.match(logic, /bearer === "telepatia" && totalLines > TELEPATHY_MAX_LINES/);
    assert.match(logic, /gateForms\(c, "szept", "parowanie"\)/);
    assert.match(logic, /sendFrameLines\(c, frame, "AAA", "szept", sentRef\)/);
});

test("7.4: README opisuje chip nosnika i echo wylacznie jako korelacje techniczna", () => {
    assert.match(readmeNormalized, /chip \*\*Szept ▾\*\* \/ \*\*Telepatia ▾\*\* w nagłówku/);
    assert.match(readmeNormalized, /`pomysl do` zamiast `szepnij`/);
    assert.match(readmeNormalized, /echo gry służy wyłącznie technicznej korelacji i nie potwierdza dostarczenia ani przeczytania/);
    assert.match(readmeNormalized, /tekst max 2 linie na wiadomość/);
    assert.match(readmeNormalized, /tylko 1:1/);
    assert.match(readmeNormalized, /parowanie zawsze szeptem/);
    assert.doesNotMatch(readme, /checkbox \*\*Telepatia\*\* w stopce/);
    assert.doesNotMatch(readme, /dostarczenie śledzone jak przy szepcie/);
});

test("7.4: README wskazuje pairzone, CTA pustej historii oraz Akceptuj i Odrzuc", () => {
    assert.match(readmeNormalized, /\*\*Sparuj\*\* znajduje się w pasku parowania nad rozmową/);
    assert.match(readmeNormalized, /przy pustej historii także jako przycisk onboardingu/);
    assert.match(readmeNormalized, /\*\*Akceptuj\*\* albo \*\*Odrzuć\*\*/);
    assert.doesNotMatch(readme, /Menu ⋮ → \*\*Sparuj\*\*/);
});
