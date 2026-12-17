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

// 2026-12-15: README przepisane na wspolny szablon z wersja Dargotha —
// opis nosnika uproszczony do komunikatow gracza (reczny, swiadomy wybor;
// odbior zawsze). Kontrole produkcji (panel/logic powyzej) zostaja.
test("7.4: README opisuje nosnik zgodnie ze szablonem", () => {
    assert.match(readmeNormalized, /Domyślnym nośnikiem jest szept/);
    assert.match(readmeNormalized, /Telepatię wybiera się ręcznie i świadomie/);
    assert.match(readmeNormalized, /odbiór działa zawsze, niezależnie od wybranego nośnika/);
    assert.match(readmeNormalized, /w przypadku telepatii tylko do jednej osoby/);
    assert.doesNotMatch(readme, /checkbox \*\*Telepatia\*\* w stopce/);
    assert.doesNotMatch(readme, /dostarczenie śledzone jak przy szepcie/);
});

// 2026-12-17: IoS leci szeptem lub telepatia (telepatia = mniejsza
// pojemnosc nosnika); akapit o bibliotece protokolu bez naglowka sekcji,
// ze wspolnym leadem wersji Dargotha (spojnosc obu readme).
test("readme: IoS — nośnik szept lub telepatia z notą o pojemności", () => {
    assert.match(readmeNormalized,
        /\*\*IoS\*\* \(Image over Szept\)[\s\S]{0,260}nośnikiem jest szept lub telepatia/);
    assert.doesNotMatch(readmeNormalized, /nośnikiem jest tylko szept/);
    assert.match(readmeNormalized,
        /Telepatia jako nośnik opcjonalny ma „mniejszą pojemność” niż szept, więc przesłane obrazki lub dźwięk muszą być mniejsze\/krótsze/);
});

test("readme: moduły protokołu w bibliotece — akapit bez nagłówka", () => {
    assert.doesNotMatch(readme, /## Rdzeń protokołu/);
    // Akapit to WYŁĄCZNIE zdanie właściciela z linkiem — żadnych dopisków
    // technicznych (vendoring, piny, hasze); dyrektywa 2026-12-17.
    assert.doesNotMatch(readme, /vendoring|LIBRARY-PIN|PARITY-v1/);
    assert.match(readmeNormalized,
        /Moduły protokołu \(wire, ios, vos, webm, emoji, storage, character_context, kodeki WASM i adapter audio\) są wydzielone do biblioteki \[arkszept-js\]\(https:\/\/github\.com\/Isithunzi000\/arkszept-js\)\./);
});

test("7.4: README prowadzi przez parowanie i weryfikacje", () => {
    assert.match(readmeNormalized, /\*\*Sparuj\*\* → rozmówca klika \*\*Akceptuj\*\*/);
    assert.match(readmeNormalized, /kod bezpieczeństwa poza grą i kliknijcie \*\*Zweryfikuj\*\*/);
    assert.match(readmeNormalized, /Okno: alias `\/arkszept`/);
    assert.doesNotMatch(readme, /Menu ⋮ → \*\*Sparuj\*\*/);
});

// 2026-12-17: VoS opisany jezykiem gracza — bez „drutu”, „cap”, „rungi”
// i trybow enkodera (VOIP/AUDIO); dyrektywa wlasciciela.
test("readme: VoS — jezyk gracza bez zargonu technicznego", () => {
    assert.doesNotMatch(readme, /drut/i);
    assert.doesNotMatch(readmeNormalized, /\bcap\b/i);
    assert.doesNotMatch(readme, /rungi/);
    assert.doesNotMatch(readme, /\bVOIP\b|\bAUDIO\b/);
    assert.match(readmeNormalized,
        /nagrania z mikrofonu i pliki są kodowane z ustawieniami dobranymi do źródła/);
});
