# Plan parytetu ArkSzept dla klienta www z ArkSzept dla klienta Dargoth

Data: 2026-11-08
Status: zatwierdzony, w realizacji; etap 0 zweryfikowany. Dokument tymczasowy, usuwany po zamknięciu całości.
Zatwierdzenie: decyzje D1–D6 oraz pełny zakres 53/53 zaakceptowane przez właściciela; realizacja rozpoczęta po wyraźnym zezwoleniu.

## 1. Cel i definicja parytetu 1:1

Cel: plugin www ma zachowywać się **1:1 jak plugin Dargoth 4.1.1** we wszystkich znaczeniach produktu, z uwzględnieniem różnic architektury klientów.

Parytet 1:1 oznacza zgodność w czterech płaszczyznach:

1. **Norma produktu:** identyczna semantyka transportu i operacji jak w `docs/ZASADY-TRANSPORTU.md` (dg) — świadome wysyłki, zero ACK/delivered/read, sukces lokalny, błąd gry = niepowodzenie, brak echa/timeout ≠ niepowodzenie, echo wyłącznie techniczne, zero auto-retry, wyniki `wyslano`/`wyslano-czesciowo`/`nie-wyslano`, UNPAIR zdalny vs lokalny, multicast per noga, kolejka per sesja + epoki, persist przed transportem, izolacja postaci, TTL lokalny.
2. **Bezpieczeństwo i protokół:** wszystkie 53 pozycje audytu dg zrealizowane w www w tym samym znaczeniu (kolejki i epoki, CSPRNG, all-zero X25519, snapshoty, limity, walidacje).
3. **Format drutu:** bez jakiejkolwiek zmiany — interoperacyjność www ↔ dg ↔ Mudlet zachowana; decyzje 3.7 i 3.13 nie zmieniają pól ramek.
4. **Dokumentacja i testy znaczenia:** dokumentacja www opisuje rzeczywiste zachowanie; testy behawioralne dowodzą tych samych znaczeń co w dg.

Parytet **nie** oznacza identyczności bajtowej kodu: dg ma monolit `index.ts`, www ma rozdzielone `arkszept_logic.js` + `arkszept_panel.js` i inny host. Wspólny silnik (`wire.js`, `vos.js`, `ios.js`, `ios_state.js`, moduły kodeków) wyrównujemy z dg **niemal 1:1** tam, gdzie to możliwe; logikę i panel www przełączamy na ten sam model operacji bez kopiowania monolitu.

Punkt odniesienia (referencja): dg HEAD `c0ed64393c0fe91674b20025dfc801410994fcbb` (4.1.1), `Tests` zielone. Zweryfikowana baza www przed realizacją: HEAD `e11591b80a263d97382ae74f60e617f0f4dc9dda` (1.5.18), `Tests` zielone. Norma dodana commitem `af7d90b32895f3060c6ca6b27013547900b469da`.

## 2. Źródła prawdy i ich kolejność

1. `docs/ZASADY-TRANSPORTU.md` (dg) — norma nadrzędna; kopiujemy 1:1 do www w etapie 0 i od tego momentu obowiązuje w www.
2. Decyzje właściciela 2026-11-06 (sekcja 11 planu dg): jedna własna oczekująca oferta parowania; twardy limit countera uint32 bez auto-rekey i bez zawijania.
3. `PLAN-NAPRAW-AUDYT-2026-11-06.md` z adnotacjami „Wykonano" — docelowe zachowanie każdej z 53 pozycji (wiążący jest stan z „Wykonano", nie dosłowna treść zarzutu z audytu).
4. Kod dg 4.1.1 — referencja implementacyjna dla silnika wspólnego.
5. `ANALIZA-www-vs-dargoth-2026-11-08.md` — dowody stanu www (ustalenia A–X) i priorytety P1–P4.
6. `POROWNANIE-plan-dg-vs-analiza-www-2026-11-08.md` — mapowanie ustaleń na pozycje audytu i lista pozycji nierozstrzygniętych.

## 3. Różnice architektury klientów i zasady mapowania

| Aspekt | Dargoth | www | Zasada parytetu |
|---|---|---|---|
| Struktura kodu | monolit `index.ts` + moduły | `arkszept_logic.js` + `arkszept_panel.js` + moduły | zachowanie 1:1, struktura www zostaje; silnik wspólny wyrównywany niemal 1:1 |
| Typowanie | TypeScript, `tsc --noEmit` | JavaScript, brak tsconfig | brak sztucznego wymogu tsc w www; bramki www z sekcji 8 |
| Host UI | API pluginu klienta Dargoth | oficjalny klient www Arkadii | kontrolki i przepływy zachowują znaczenie normy; integracja z hostem bez zmian koncepcyjnych |
| Storage | API pluginu | storage klienta www | ten sam kontrakt: zapis przed transportem, błąd zapisu zatrzymuje operację, klucze per postać z tokenem kontekstu |
| Zmiana postaci / destroy | `destroy()` + `character_context.js` | reinicjalizacja i `charPrefix()` w www | odpowiednik tokenu postaci, generacji i pełnego sprzątania zasobów; zero komend po destroy |
| Testy | node:test + unittest Python + macierz przeglądarkowa | `node --test tests/*.test.mjs` + build; brak macierzy przeglądarkowej | testy behawioralne w node z DOM; weryfikacja dynamiczna przed wydaniem wg sekcji 10 |
| Moduły binarne | WASM Opus/Codec2/AVIF | te same moduły (bajtowo identyczne lub do synchronizacji) | moduły wspólne synchronizowane 1:1 z dg; AVIF w www wymaga pozyskania plików w etapie 0 |

## 4. Decyzje startowe do zatwierdzenia (z rekomendacjami)

Realizacja startuje dopiero po zatwierdzeniu tych decyzji:

- **D1. Zakres:** wszystkie 53 pozycje + norma + dokumentacja + testy znaczenia. Rekomendacja: pełny zakres, bez wybierania „ważniejszych" — parytet ma być 1:1.
- **D2. Numer wersji docelowej www:** rekomendacja **1.6.0** (jedna wersja po zamknięciu całości; drut bez zmian, ale model produktu się zmienia). Wydanie tylko po zielonej całości, z deterministycznym ZIP i opublikowanym assetem — jako jedna jednostka pracy na końcu.
- **D3. Sposób portu:** zachowanie z adnotacji „Wykonano" + kod dg jako referencja; wspólny silnik wyrównywany niemal 1:1; logika i panel www przechodzą na wspólny model operacji (odpowiednik `CharacterOperation` z identyfikatorem akcji, kontekstem postaci, epoką, nośnikiem, wersją szkicu i wynikiem linii). Bez kopiowania monolitu dg. **Komunikaty widoczne dla użytkownika przenoszone 1:1 z dg 4.1.1** (wyniki, błędy, limity, parowanie), z pominięciem odniesień do kontrolek specyficznych dla hosta; strażniki `teksty_*` oparte dziś o starą migawkę dg z repo testów aktualizujemy do prawdy o dg 4.1.1 — bez modyfikowania repo testów (potrzebna migawka referencyjna trafia do repo www).
- **D4. Weryfikacja dynamiczna, zaktualizowana 2026-11-12:** testy znaczenia pozostają w Node z DOM, a przed wydaniem powstaje jeden deterministyczny zestaw Playwright w **jednym projekcie Chromium**, obejmujący wszystkie 28 scenariuszy z sekcji 10 na prawdziwej paczce MV3 i oficjalnym buildzie klienta WWW z lokalnym symulatorem MUD. Nie jest to macierz Chromium/Firefox/WebKit ani zestaw uruchamiany po każdym commicie. Szczegóły: `docs/PLAN-CHROMIUM-www-1-6-0.md`. Po wyniku syntetycznym 28/28 użytkownik wykonuje jeszcze **krótką kontrolę na żywo** z kontem i serwerem gry: parowanie, tekst, VoS, IoS, błędny odbiór, IME i przeładowanie według `docs/SESJA-LIVE-www-1-6-0.md`. Wydanie wymaga obu zapisanych wyników; automatyzacja nie zastępuje integracji z produkcyjnym hostem i serwerem.
- **D5. Dokumenty robocze:** analiza, porównanie i ten plan pozostają w repo do czasu realizacji; po zamknięciu całości usuwane jednym końcowym commitem dokumentacji. Norma `docs/ZASADY-TRANSPORTU.md` i zaktualizowana dokumentacja produktu zostają trwale.
- **D6. Stare strażniki tekstowe w testach www** (`audit_ttl_react_texts`, `audit_voice_texts`, `ctrl_send_error`, `ctrl_discard` i podobne): aktualizowane świadomie w tym samym commicie co zmiana semantyki, z udokumentowanym dowodem RED→GREEN; zabronione jest „podpinanie" testów pod nowy stan bez dowodu oraz zostawianie strażników starego modelu dostarczeń.

## 5. Etap 0 — przygotowanie (bez zmian zachowania)

1. Odświeżyć HEAD www i dg; potwierdzić, że analiza i mapowania są nadal aktualne.
2. Skopiować `docs/ZASADY-TRANSPORTU.md` 1:1 z dg do www (commit dokumentacji) — norma obowiązuje od razu, przed zmianami kodu.
3. Pozyskać brakujące pliki www (`avif_wasm.js`, dwa `.wasm`) metodą `GET /git/blobs/<sha>` (payload base64) z weryfikacją rozmiaru i git blob SHA1 wobec metadanych drzewa; po przerwanym transferze najpierw weryfikacja stanu na dysku, dopiero potem ponowienie. Warunek rozstrzygnięcia pozycji 5.14.
4. Zweryfikować w kodzie www wszystkie pozycje nierozstrzygnięte (lista poniżej, 20 pozycji) i dopisać wynik do macierzy w tym planie (commit dokumentacji). Dla każdej: POTWIERDZONE z file:line albo NIE WYSTĘPUJE z uzasadnieniem. Nie wolno przechodzić do pakietów z pustymi statusami.
5. Przygotować środowisko lokalne i potwierdzić **zieloną bazę** przed pierwszą zmianą kodu:
   - `npm ci` (dev deps, m.in. jsdom);
   - lustro wymaganego pliku `testy/engines/arkadia-dargoth-arkszept/index.ts` pobrane z repo testów przez API z weryfikacją SHA (część testów go wymaga; repo testów nie modyfikujemy);
   - testy uruchamiane Node 24 jak w CI (`npx -y node@24 --test tests/*.test.mjs`), nawet jeśli sandbox ma starszego Node — różnice wersji nie mogą fałszować wyników;
   - pełny zestaw testów oraz `node scripts/build.js` zielone na niezmienionej bazie; wynik (liczby testów, wersja Node, SHA HEAD) zapisany w tym planie. Bez zielonej bazy nie wolno zaczynać pakietu A.

Pozycje do weryfikacji w etapie 0 (20, w tym dwie o zakresie częściowym): 3.6; 4.2 (wyłącznie szkic/fokus); 4.9 (wyłącznie macierz komunikatów storage); 5.1; 5.2; 5.3; 5.5; 5.6; 5.12 (przepływy UI); 5.13 (przepływy UI); 5.14; 5.16; 5.17; 5.18; 6.4; 6.5; 6.6; 6.8; 7.2; 7.4.

Kryterium weryfikacji dla każdej pozycji: sekcje „Dowód"/„Zmiana"/„Regresja" z planu dg zastosowane do kodu www.

### Wyniki etapu 0 — zweryfikowane na bazie `e11591b`

**Norma i bramki.** `docs/ZASADY-TRANSPORTU.md` jest kopią 1:1 z dg HEAD `c0ed64393c0fe91674b20025dfc801410994fcbb`: 11 307 B, git blob SHA-1 `3273d37ca8244b73dbd33e2240e339d228967ee8`, SHA-256 `8ff7ad1e555ecb3a0c382cb6d649512f5ce18bb2da72ffbcafa2023ae2893fb2`. Commit www: `af7d90b32895f3060c6ca6b27013547900b469da`; `Tests` run 42508990405 zakończony sukcesem. Na bazie `e11591b` pełny zestaw Node 24 miał 801 testów w 27 zestawach: 800 zaliczonych, 0 błędów, 1 pominięty; `node scripts/build.js` zielony. Dwa buildy ZIP miały identyczny SHA-256 `bae5baec98ee1b58633130d77f17f6c52e30dddcf8040c58d457e2441d81814d`, zgodny z oficjalnym assetem 1.5.18. Po dodaniu normy ponownie: 801 testów, 800 zaliczonych, 0 błędów, 1 pominięty, build zielony; wersja paczki nadal 1.5.18.

1. **3.6 — POTWIERDZONE.** `src/arkadia_arkszept/arkszept_logic.js:707-763`: po nieudanym primary i fallback `decodeAndDispatch()` kończy na `if (r.kind === "dup") return;` w linach 741 i 755, więc późniejszy właściwy kandydat nie jest sprawdzany.
2. **4.2, zakres szkicu/fokusu — POTWIERDZONE.** `src/arkadia_arkszept/arkszept_panel.js:4359-4383`: `sendNow()` czyści pole po `await` wyłącznie na podstawie `result.ok`; nie sprawdza właściciela rozmowy, wersji szkicu, nowej edycji, selection ani fokusu. `src/arkadia_arkszept/arkszept_logic.js:1379-1465` również nie ma wspólnego guardu wersji szkicu.
3. **4.9, macierz storage i komunikatów — POTWIERDZONE.** `src/arkadia_arkszept/arkszept_logic.js:268-283`: adapter ignoruje wynik `false` backendu, nie obsługuje odrzuceń asynchronicznych, a `storageRemove()` nie zwraca wyniku. Macierz: snapshot sesji `:305-327` i entropii `:3245-3262` przechodzą przez ten adapter, lecz usuwanie snapshotu `:370-372` jest niesprawdzone; lista kontaktów `:440-448` nie zwraca wyniku, a `addContact()` `:3148-3170`, `editContact()` `:3180-3188` i `removeContact()` `:3197-3204` zwracają sukces po zmianie RAM bez potwierdzonego zapisu. TTL `:3027-3030`, PTT `:1927-1929`, autoplay `:2007-2009`, Enter `:2019-2021`, skala szarości `:2603-2605`, cooldowny VoS `:2134-2135` i IoS `:2613-2615` mają niesprawdzone zapisy. `setVoiceBind()` `:1945-1952` zwraca `true` mimo ignorowanego wyniku adaptera. Panel pokazuje sukces/zmianę bez wyniku dla edycji kontaktu `src/arkadia_arkszept/arkszept_panel.js:1813`, bindu `:3880-3883` i `:4024-4027`, PTT `:3902-3905`, autoplay `:3852-3856` oraz pozostałych setterów przekazanych bez wyniku. Ostatnie emoji `:2084-2094` połykają błąd `localStorage.setItem()`. Nośnik pozostaje celowo wyłącznie w RAM (`setBearer()` w logice `:3207-3212`). Historia rozmów nie ma osobnego trwałego zapisu w tym repo. Wniosek: wszystkie typy trwałych danych wymagają jednolitego kontraktu; błąd klucza/sesji musi przerwać operację przed komendą, a ustawienia nie mogą ogłaszać sukcesu.
4. **5.1 — POTWIERDZONE.** `src/arkadia_arkszept/arkszept_logic.js:2516-2591`: globalne `vosProcessingFile` i `vosPreview` nie mają właściciela ani generacji pliku; po awaitach decode `:2538` i Opus `:2572` wynik publikowany jest bez kontroli aktualności `:2577-2588`.
5. **5.2 — POTWIERDZONE.** `src/arkadia_arkszept/arkszept_logic.js:2387-2511`: `sendVoice()` wielokrotnie czyta globalny `vosPreview` przed i po awaitach; nie zamraża PCM, diety, podpisu, odbiorców, nośnika ani sesji i nie sprawdza wersji podpisu. Odbiorcy są ponownie pobierani z `contacts` po kodowaniu `:2432-2436`.
6. **5.3 — POTWIERDZONE.** `src/arkadia_arkszept/arkszept_logic.js:2279-2324`: mikrofon przekazuje `trimmed.pcm` bez przycięcia do podglądu, ograniczając tylko prezentowane `durationMs`; tor plikowy używa `cutVoiceCap()` przy `:2560`, tor mikrofonu nie.
7. **5.5 — POTWIERDZONE.** `src/arkadia_arkszept/arkszept_panel.js:3050-3067`: każdy `input` podpisu wywołuje `renderHistory()`, które wykonuje `hist.replaceChildren()` przy `:2513`. Nie zachowuje aktywnego elementu, selection, kierunku zaznaczenia ani właściciela podglądu.
8. **5.6 — POTWIERDZONE.** `src/arkadia_arkszept/arkszept_audio.js:129-155`: mikrofon przy `sr !== 8000` stosuje prostą decymację `pcm[Math.floor(i * ratio)]`, bez wspólnego filtru `resampleTo8k` używanego przez tor plikowy.
9. **5.12, przepływy UI — POTWIERDZONE.** `src/arkadia_arkszept/arkszept_panel.js:3536-3552`: `pvUrlFor()`/`revokePvUrl()` wiążą URL wyłącznie z tożsamością `pvFor`, bez rekordu właściciel/generacja/zwolniony. `img.src` ustawiane jest przy `:3594-3597`, bez właścicielskich handlerów `load`/`error` i bez `iosPreviewUrl` jako rekordu generacji.
10. **5.13, przepływy UI — POTWIERDZONE.** Mimo generacji w `ios_state.js`, `src/arkadia_arkszept/arkszept_logic.js:2681-2689` ustawia status po błędzie decode niezależnie od wyniku `iosSt.fail(gen)`; `:2738-2758` ma globalne skutki po await encode bez wspólnego guardu; `:2793-2798` wykonuje `emitProcessing()` i `setStatus("")` także po odrzuceniu starej publikacji.
11. **5.14 — POTWIERDZONE.** Pliki WASM są już pozyskane i zweryfikowane. `src/arkadia_arkszept/arkszept_ios.js:69-137`: zadania `avifWorkerPending` nie mają timeoutu, `onerror` nie wywołuje `terminate()`, Blob URL workera `:91-92` nie jest zachowany ani odwołany, brak wspólnego `close()` i kontrolowanego odtworzenia zasobów.
12. **5.16 — NIE WYSTĘPUJE jako wykazana bieżąca korupcja; utwardzenie kontraktu pozostaje wymagane.** Worker używa dokładnego zakresu `pxU8.buffer.slice(pxU8.byteOffset, pxU8.byteOffset + pxU8.byteLength)` w `src/arkadia_arkszept/arkszept_ios.js:127`. Pozostałe `new Blob([bytes])` dla `Uint8Array` respektują widok. Nie wykazano błędnego wyniku, ale nadal brak jednej funkcji `exactArrayBuffer()` dla wszystkich wejść WASM/Blob/transferu.
13. **5.17 — POTWIERDZONE.** `src/arkadia_arkszept/arkszept_panel.js:3443-3450`, `:3452-3468` i `:3526-3534`: wszystkie odczyty `arrayBuffer()` mają `.then(...)` bez `.catch(...)`; brak generacji przechwyconej przed odczytem i kontrolowanego komunikatu błędu.
14. **5.18 — POTWIERDZONE, z częściową istniejącą obsługą.** Historia ma `revokeImageUrl()` w `src/arkadia_arkszept/arkszept_logic.js:1915-1920`, używane przy ewiccji, lokalnym WIPE, TTL i destroy. Jednak `removeEntry()` `:690-695`, odbiorczy WIPE `:885-887`, `deleteLocal()` `:3083-3090` i `removeContact()` `:3197-3204` usuwają wpisy bez zwolnienia URL. `imageAbort()` `:2625-2631` czyści stan IoS bez rejestru URL, podgląd panelu `:3536-3552` nie ma właściciela/generacji, a URL workera AVIF nie jest zwalniany. `closeZoom()` w panelu `:3744-3755` poprawnie zwalnia własny URL, lecz nie domyka pozostałych ścieżek.
15. **6.4 — POTWIERDZONE.** `src/arkadia_arkszept/arkszept_panel.js:3913-4014`: gałąź obrazu `:3971-3975` pomija samotne `iosEncoding`, a VoS `:3976-3984` pomija `vosProcessingFile`; ścieżka nie ma kompletnego guardu IME. Trwająca wysyłka nie jest rozróżniana od anulowalnego przetwarzania.
16. **6.5 — POTWIERDZONE.** `renderHistory()` zastępuje dzieci przez `hist.replaceChildren()` w `src/arkadia_arkszept/arkszept_panel.js:2513`, a `renderList()` przez `clist.replaceChildren()` przy `:2320`. Brak wspólnego zapisu/przywrócenia logicznego fokusu, selection i właściciela wersji; podpis VoS wymusza taki rerender przy każdym znaku `:3063-3067`.
17. **6.6 — POTWIERDZONE po pełnym przejściu listenerów click.** Braki: znikająca wiadomość `div.row` `src/arkadia_arkszept/arkszept_panel.js:2625-2629`, miniatura `img` `:2748-2754` i „nowe poniżej” `div` `:910-923` z click `:2969`. „Sparuj” i „bez szyfr.” są już natywnymi przyciskami `type="button"` odpowiednio `:2390-2403` i `:2406-2419`. Wiersz kontaktu ma `role="option"`, `tabIndex=0` i obsługę klawiatury listy `:2326-2329`, `:770-790`; pozostałe akcje używają natywnych przycisków/kontrolek albo istniejącej obsługi klawiatury dialogu.
18. **6.8 — POTWIERDZONE.** `sendNow()` przycina tekst dopiero przy wysyłce `src/arkadia_arkszept/arkszept_panel.js:4361`, ale licznik `:2220-2224` i blokada `:3278-3288` liczą surowe `textarea.value`, więc końcowe białe znaki mogą błędnie przekroczyć limit telepatii. `whisperCommand()` i `telepathyCommand()` w `src/arkadia_arkszept/wire.js:423-438` doklejają payload bez walidacji i kanonizacji; `bearerCommandFor()` w logice `:1326-1328` nie odrzuca pustej treści ani nie przycina końcowych separatorów. Bezpośrednie jawne `sendText()` `:1389` i jawna noga multicast `:1825` omijają przycięcie z panelu. Ramki mediów przechodzą przez `sendFrameLines()` i zawierają base32, więc ich treść nie może być modyfikowana.
19. **7.2 — POTWIERDZONE dla odczytu/renderu mimo limitu zapisu.** `src/arkadia_arkszept/arkszept_panel.js:2084-2094`: zapis ma `.slice(0, 16)`, lecz `emojiRecent()` nie przycina, nie deduplikuje ani nie filtruje aktywnej palety; `renderEmoji()` `:2177-2180` renderuje wszystkie odczytane elementy, także ze starego lub uszkodzonego zapisu.
20. **7.4 — POTWIERDZONE.** `README.md:33-38` opisuje checkbox „Telepatia” w stopce i dostarczenie śledzone echem, a `:39` menu ⋮ → „Sparuj”; opis jest niezgodny z docelowym UI i normą transportu.

Etap 0 nie pozostawia statusów nierozstrzygniętych. Powyższe ustalenia opisują bazę przed poprawkami, a nie stan docelowy; realizacja pozostaje odhaczana w macierzy dopiero w commicie zawierającym lokalny dowód RED→GREEN, test i implementację.

## 6. Pakiety realizacyjne A–G

Kolejność i zakres identyczne jak w wykonanym planie dg (zależności sprawdzone praktyką):

| Kolejność | Pakiet | Pozycje | Powód i warunek zakończenia |
|---|---|---|---|
| 0 | przygotowanie | etap 0 | norma w repo www; macierz bez statusów nierozstrzygniętych |
| 1 | A | 3.9, 3.10, 3.11, 4.9, 4.10 | CSPRNG bez fallbacku, all-zero guard, pełne snapshoty, storage przed transportem, kontekst postaci — warunek pozostałych zmian |
| 2 | B | 3.1–3.6, 3.12–3.13 | kolejka per sesja + epoki (seal/open/accept), reassembly z epoką, korelacja echa, dedup kandydatów, TTL 1..3600, limit uint32 |
| 3 | C | 3.7–3.8, 4.1–4.8, 6.8 | wspólny model operacji i wyniku, pending przed transportem, szkice, multipart/multicast, WIPE/DELETE/REACTION/UNPAIR, jedna oferta, białe znaki nośników |
| 4 | D | 6.1–6.7, 7.1, 7.2 | IME, propagacja, klawisze zarezerwowane, Escape, fokus, ARIA, pełny destroy, limit emoji |
| 5 | E | 5.1–5.8 | VoS: generacje pliku/podglądu, cap PCM, bitstream, fokus podpisu, antyaliasing, timeout rekordera, zasoby WASM |
| 6 | F | 5.9–5.18 | IoS: estymator i budżet, limity, blokady wysyłki, podglądy, generacje, worker AVIF, dekod z resize, subarray, `arrayBuffer()`, revoke URL |
| 7 | G | 7.3, 7.4 + dokumentacja | kodek 700C w dokumentacji; README, `ARKSZEPT-v1/v2`, `WIRE-v2`, `UI-v2/v3`, `PORT.md` i `PARITY-v1.json` zgodne z końcowym kodem i normą (te same korekty co w dg, w tym zakaz delivered/read/auto-send, jedna oferta, limit countera) |

Reguły zależności: E i F można wykonywać po C niezależnie od D; wspólnych zmian transportu nie wolno przenosić do rozbieżnych implementacji mediów; 7.1 traktować jako wspólny test końcowy po wszystkich pakietach; pakiet G dopiero po ustabilizowaniu kodu, ale znaczenie transportu obowiązuje od etapu 0. **Wewnątrz pakietu** kolejność pozycji podlega zależnościom z kolumny „Zależności" planu dg (np. 3.8 po 3.1/A/C; 6.8 po transporcie 4.1–4.4; 5.16 przed zmianami workerów; 5.14 po 5.10/5.13/7.1) — zależność wygrywa z kolejnością macierzy.

Realizacja per pozycja (albo mała grupa ściśle zależna): jeden commit = nowy test(y) + implementacja + odhaczenie pozycji w tym planie. Bez commitów zbiorczych obejmujących wiele pakietów.

## 7. Macierz pokrycia 53/53

Stan www z analizy i zamkniętego etapu 0 na bazie `e11591b`. Skróty: POTW. = potwierdzone w kodzie www; CZĘŚĆ. = potwierdzone częściowo. Kolumna „Realizacja" jest wypełniana podczas prac: commit + wynik RED→GREEN + bramki. Statusy wstępne nie oznaczają wykonanej poprawki.

| Pozycja | Temat | Stan www | Pakiet | Realizacja |
|---|---|---|---|---|
| 3.1 | wyścig `Session2.seal()` | POTW. (A) | B | [x] ten commit; RED: 3 awarie; GREEN: testy ukierunkowane 102/102, pelne 878 zdane, 0 bledow, 1 pominiety; build OK |
| 3.2 | wyścigi `Session2.open()` | POTW. (B) | B | [x] ten commit; RED: 5 awarii; GREEN: testy ukierunkowane 107/107, pelne 883 zdane, 0 bledow, 1 pominiety; build OK |
| 3.3 | wyścigi `clickAccept()`/`rxAccept()` | POTW. (C) | B | [x] ten commit; RED: 7 awarii; GREEN: testy ukierunkowane 172/172, pelne 890 zdane, 0 bledow, 1 pominiety; build OK |
| 3.4 | reassembly bez epoki | POTW. (D) | B | [x] ten commit; RED: 9 awarii; GREEN: nowe 11/11, testy ukierunkowane 162/162, pelne 901 zdane, 0 bledow, 1 pominiety; build OK |
| 3.5 | kolizje echa i „AAA" | POTW. (E) | B | [x] ten commit; RED: korelacja 9 awarii, teksty 10 awarii; GREEN: testy ukierunkowane 126/126, pelne 913 zdane, 0 bledow, 1 pominiety, paczka 10/10; build OK |
| 3.6 | fallback deszyfracji na dup | POTW. (etap 0 pkt 1) | B | [x] ten commit; RED: 4 awarie; GREEN: nowe 6/6, testy ukierunkowane 257/257, pelne 919 zdane, 0 bledow, 1 pominiety, paczka 10/10; build OK |
| 3.7 | PAIR_REJECT bez identyfikatora oferty | POTW. (P) | C | [x] ten commit; RED: 6 awarii; GREEN: nowe 10/10, testy ukierunkowane 121/121, pelne 952 zdane, 0 bledow, 1 pominiety, paczka 8/8; build OK |
| 3.8 | teardown mimo nieudanego UNPAIR seal | POTW. (sekcja 3 pkt 9) | C | [x] ten commit; RED: 10 awarii; GREEN: nowe 10/10, testy ukierunkowane 224/224, pelne 962 zdane, 0 bledow, 1 pominiety, paczka 8/8; build OK |
| 3.9 | `EntropyPool2` / CSPRNG | POTW. (Q) | A | [x] ten commit; RED: 9 awarii; GREEN: testy ukierunkowane 122/122, pelne 844 zdane, 0 bledow, 1 pominiety; build OK |
| 3.10 | brak kontroli all-zero X25519 | POTW. (R) | A | [x] ten commit; RED: 3 awarie + osobny RED obslugi UI 1/1; GREEN: testy ukierunkowane 122/122, pelne 844 zdane, 0 bledow, 1 pominiety; build OK |
| 3.11 | walidacja snapshotów | CZĘŚĆ. (S) | A | [x] ten commit; RED: 31 awarii; GREEN: testy ukierunkowane 122/122, pelne 844 zdane, 0 bledow, 1 pominiety; build OK |
| 3.12 | TTL przez `>>> 0` | POTW. (T) | B | [x] ten commit; RED: walidacja 14 awarii, drut 1 awaria; GREEN: testy ukierunkowane 109/109, pelne 936 zdane, 0 bledow, 1 pominiety, paczka 10/10; build OK |
| 3.13 | uint32 DELETE/REACTION | POTW. (U) | B | [x] ten commit; RED: 5 awarii; GREEN: testy ukierunkowane 127/127, pelne 942 zdane, 0 bledow, 1 pominiety, paczka 10/10; build OK |
| 4.1 | pending po transporcie | POTW. (F) | C | [x] ten commit; RED: 4 awarie; GREEN: nowe 5/5, testy ukierunkowane 178/178, pelne 967 zdane, 0 bledow, 1 pominiety, paczka 8/8; build OK |
| 4.2 | równoległe wysyłki i szkic | POTW. (I; etap 0 pkt 2) | C | [x] ten commit; RED: 6 awarii; GREEN: nowe 6/6, testy ukierunkowane 274/274, pelne 973 zdane, 0 bledow, 1 pominiety, paczka 8/8; build OK |
| 4.3 | częściowa awaria multipart | POTW. (H) | C | [x] ten commit; RED: 1 awaria i 2 kontrole zielone; GREEN: nowe 3/3, testy ukierunkowane 487/487, pelne 976 zdane, 0 bledow, 1 pominiety, paczka 8/8; build OK |
| 4.4 | multicast bez izolacji wyników | POTW. semantycznie (pkt 10) | C | [x] ten commit; RED: 4 awarie i osobny RED poznego bledu 1 awaria; GREEN: nowe 5/5, testy ukierunkowane 196/196, pelne 981 zdane, 0 bledow, 1 pominiety, paczka 8/8; build OK |
| 4.5 | kolizje form kontaktów | POTW. (J) | C | [x] ten commit; RED: 1 awaria i 3 kontrole zielone; GREEN: nowe 4/4, testy ukierunkowane 26/26, pelne 985 zdane, 0 bledow, 1 pominiety, paczka 8/8; build OK |
| 4.6 | `{ok:false}` ignorowane przez kontrolki | POTW. (K) | C | [x] ten commit; RED: 8 zamierzonych awarii; GREEN: nowe 8/8, testy ukierunkowane 33/33, pelne 992 zdane, 0 bledow, 1 pominiety, paczka 8/8; build OK |
| 4.7 | WIPE bez rollbacku | POTW. (L) | C | [x] ten commit; RED: 4 zamierzone awarie i 3 zielone kontrole bazy; GREEN: nowe 7/7, testy ukierunkowane 22/22, pelne 999 zdane, 0 bledow, 1 pominiety, paczka 8/8; build OK |
| 4.8 | REACTION bez rollbacku | POTW. (M) | C | [x] ten commit; RED: 8 zamierzonych awarii i 1 zielona kontrola bazy; GREEN: nowe 9/9, testy ukierunkowane 62/62, pelne 1008 zdanych, 0 bledow, 1 pominiety, paczka 8/8; build OK |
| 4.9 | nieudane zapisy storage jako sukces | POTW. (N; etap 0 pkt 3) | A | [x] commit `140cd7c2`; RED: na rodzicu `374df149` pelny `storage_ui_a` mial 9 zamierzonych awarii UI i RC 1; GREEN: na commicie poprawki `storage_a` + `storage_ui_a` 24/24 i RC 0, Tests 42530084264 zielony; build OK |
| 4.10 | dynamiczny prefiks postaci | POTW. (O) | A | [x] ten commit; RED: 7 awarii; GREEN: testy ukierunkowane 42/42, pelne 875 zdane, 0 bledow, 1 pominiety; build OK |
| 5.1 | stare przetwarzanie pliku audio | POTW. (etap 0 pkt 4) | E | [x] implementacja domknieta w 7.1 (`d91840d9`); RED: wlasciwy RED 7.1 mial 8 zamierzonych awarii i 2 zielone kontrole bazy, a kontrola 5.1 przed 5.2 byla zielona; GREEN: lacznie z 5.2 nowe 6/6, powiazane 146/146, pelne 1093 zdane, 0 bledow, 1 pominiety, kontrole buildu i paczki 14/14; Build 42882156901 i Tests 42882156883 zielone; build OK |
| 5.2 | `sendVosPreview()` na globalnym podglądzie | POTW. (etap 0 pkt 5) | E | [x] ten commit; RED: 5 zamierzonych awarii i 1 zielona kontrola 5.1; GREEN: nowe 6/6, powiazane 146/146, pelne 1093 zdane, 0 bledow, 1 pominiety, kontrole buildu i paczki 14/14; build OK |
| 5.3 | mikrofon bez capu PCM | POTW. (etap 0 pkt 6) | E | [x] ten commit; RED: 2 zamierzone awarie i 15 zielonych kontroli po utrwaleniu synchronizacji starych testow; GREEN: plik wysylki 17/17, powiazane 148/148, pelne 1095 zdanych, 0 bledow, 1 pominiety, kontrole buildu i paczki 14/14; build OK |
| 5.4 | pusty bitstream krótkiego dźwięku | POTW. braki w `vos.js` (V) | E | [x] ten commit; RED: 8 zamierzonych awarii i 40 zielonych kontroli; GREEN: dwa pliki 48/48, powiazane 156/156, pelne 1103 zdane, 0 bledow, 1 pominiety, kontrole buildu i paczki 14/14; build OK |
| 5.5 | utrata fokusu podpisu VoS | POTW. (etap 0 pkt 7) | E | [x] ten commit; RED: 1 zamierzona awaria i 8 zielonych kontroli bazy; GREEN: plik kontroli 9/9, powiazane 257/257, pelne 1104 zdane, 0 bledow, 1 pominiety, kontrole buildu i paczki 14/14; build OK |
| 5.6 | aliasing mikrofonu | POTW. (etap 0 pkt 8) | E | [x] ten commit; RED: 1 zamierzona awaria (0,00% redukcji) i 8 zielonych kontroli po utrwaleniu synchronizacji parowania; GREEN: plik adaptera 9/9, powiazane 149/149, pelne 1105 zdanych, 0 bledow, 1 pominiety, kontrole buildu i paczki 14/14; build OK |
| 5.7 | brak timeoutu `onstop` | POTW. brak `recorderTimeoutMs` (V) | E | [x] ten commit; RED: 3 zamierzone awarie i 12 zielonych kontroli bazy; GREEN: plik cyklu zycia 15/15, odtwarzanie po utrwaleniu fixture 10/10, powiazane 152/152, pelne 1108 zdanych, 0 bledow, 1 pominiety, kontrole buildu i paczki 14/14; build OK |
| 5.8 | zasoby WASM, równoległa inicjalizacja | POTW. brak `moduleSlot` (V) | E | [x] ten commit; RED: 4 zamierzone awarie i 2 zielone kontrole bazy; GREEN: plik zasobow 6/6, powiazane 158/158, pelne 1114 zdane, 0 bledow, 1 pominiety, kontrole buildu i paczki 14/14; build OK |
| 5.9 | błędny estymator IoS | POTW. (V) | F | [x] ten commit; RED: 9 zamierzonych awarii i 31 zielonych kontroli bazy; GREEN: docelowe 40/40, powiazane 264/264, pelne 1124 zdane, 0 bledow, 1 pominiety, kontrole buildu i paczki 14/14; build OK |
| 5.10 | limity podglądu i rekompresji | POTW. (V) | F | [x] ten commit; RED: 11 zamierzonych awarii i 29 zielonych kontroli bazy; GREEN: docelowe 40/40, powiazane 272/272, pelne 1136 zdane, 0 bledow, 1 pominiety, kontrole buildu i paczki 14/14; build OK |
| 5.11 | wysyłka odblokowana samym podpisem | POTW. `canSend()` (V) | F | [x] ten commit; RED: 7 zamierzonych awarii i 27 zielonych kontroli bazy; GREEN: docelowe 34/34, powiazane 334/334, pelne 1143 zdane, 0 bledow, 1 pominiety, kontrole buildu i paczki 14/14; build OK |
| 5.12 | stary `iosPreviewUrl` | POTW. (V; etap 0 pkt 9) | F | [x] ten commit; RED: 3 zamierzone awarie i 11 zielonych kontroli bazy; GREEN: docelowe 14/14, powiazane 348/348, pelne 1147 zdane, 0 bledow, 1 pominiety, kontrole buildu i paczki 14/14; build OK |
| 5.13 | skutki starych generacji IoS | POTW. (V; etap 0 pkt 10) | F | [x] ten commit; RED: 5 zamierzonych awarii i 2 zielone kontrole bazy; GREEN: docelowe 7/7, powiazane 355/355, pelne 1154 zdane, 0 bledow, 1 pominiety, kontrole buildu i paczki 14/14; build OK |
| 5.14 | AVIF worker bez timeoutu/teardown | POTW. (etap 0 pkt 11) | F | [x] ten commit; RED: 6 zamierzonych awarii i 1 zielona kontrola bazy; GREEN: docelowe 7/7, powiazane 128/128, pelne 1161 zdane, 0 bledow, 1 pominiety, kontrole buildu i paczki 14/14; build OK |
| 5.15 | pełny dekod przed downscalem | POTW. brak `readImageMetadata` (V) | F | [x] ten commit; RED: 7 zamierzonych awarii i 1 zielona kontrola bazy; GREEN: docelowe 8/8, powiazane 136/136, pelne 1169 zdane, 0 bledow, 1 pominiety, kontrole buildu i paczki 14/14; build OK |
| 5.16 | warunkowe `bytes.buffer` | brak wykazanej korupcji; kontrakt do utwardzenia (etap 0 pkt 12) | F | [x] ten commit; RED: 1 zamierzona awaria strukturalna i 3 zielone kontrole bajtow; GREEN: docelowe 4/4, powiazane 139/139, pelne 1173 zdane, 0 bledow, 1 pominiety (przebieg sekwencyjny), utwardzone pomocniki 22/22, kontrole buildu i paczki 14/14; build OK |
| 5.17 | nieobsłużone `arrayBuffer()` | POTW. (etap 0 pkt 13) | F | [x] ten commit; RED: 4 zamierzone awarie (struktura, odrzucenie, zmiana postaci, kolejnosc); GREEN: docelowe 4/4, powiazane 99/99, pelne 1177 zdane, 0 bledow, 1 pominiety (129 plikow w 5 rozlacznych czesciach, kazda RC 0), kontrole buildu i paczki 14/14; build OK |
| 5.18 | niepełne revoke Blob URL | POTW. (etap 0 pkt 14) | F | [x] ten commit; RED: 4 zamierzone awarie (deleteLocal, deleteRemote, odbiorcze DELETE i WIPE) i 7 zielonych kontroli; GREEN: docelowe 11/11, powiazane 218/218, pelne 1188 zdane, 0 bledow, 1 pominiety (130 plikow w 5 rozlacznych czesciach, kazda RC 0), kontrole buildu i paczki 14/14; build OK |
| 6.1 | Enter podczas IME | POTW. (W) | D | [x] ten commit; RED: 10 zamierzonych awarii i 1 zielona kontrola bazy; GREEN: nowe 11/11, pelne 1027 zdanych, 0 bledow, 1 pominiety, paczka 8/8; build OK |
| 6.2 | brak `stopPropagation()` binda | POTW. (W) | D | [x] ten commit; RED: 2 zamierzone awarie i 1 zielona kontrola bazy; GREEN: nowe 3/3, pelne 1030 zdanych, 0 bledow, 1 pominiety, paczka 8/8; build OK |
| 6.3 | Tab/Enter/Space/modyfikatory w bindzie | POTW. (W) | D | [x] ten commit; RED: 13 zamierzonych awarii i 1 zielona kontrola bazy; GREEN: nowe 14/14, powiazane 28/28, pelne 1044 zdane, 0 bledow, 1 pominiety, paczka 8/8; build OK |
| 6.4 | Escape bez stanów przetwarzania | POTW. (W; etap 0 pkt 15) | D | [x] ten commit; RED: 2 zamierzone awarie i 1 zielona kontrola bazy; GREEN: nowe 3/3, powiazane 36/36, pelne 1047 zdanych, 0 bledow, 1 pominiety, paczka 8/8; build OK |
| 6.5 | rerender i fokus | POTW. (W; etap 0 pkt 16) | D | [x] ten commit; RED: 6 zamierzonych awarii i 2 zielone kontrole bazy; GREEN: nowe 8/8, testy panelu 178/178, pelne 1055 zdanych, 0 bledow, 1 pominiety, paczka 8/8; build OK |
| 6.6 | klikalne elementy bez klawiatury | POTW. wyczerpująco (W; etap 0 pkt 17) | D | [x] ten commit; RED: 4 zamierzone awarie i 5 zielonych kontrol bazy; GREEN: nowe 9/9, testy panelu 196/196, pelne 1064 zdane, 0 bledow, 1 pominiety, paczka 8/8; build OK |
| 6.7 | braki ARIA i statusów | POTW. braki (W) | D | [x] ten commit; RED: 9 zamierzonych awarii; GREEN: nowe 9/9, testy panelu 205/205, pelne 1073 zdane, 0 bledow, 1 pominiety, kontrole paczki 9/9; build OK |
| 6.8 | końcowe białe znaki przy telepatii | POTW. (W; etap 0 pkt 18) | C | [x] ten commit; RED: 6 zamierzonych awarii i 2 zielone kontrole bazy; GREEN: nowe 8/8, testy ukierunkowane 89/89, pelne 1016 zdanych, 0 bledow, 1 pominiety, paczka 8/8; build OK |
| 7.1 | niepełny `destroy()` | POTW. strukturalnie (X) | D | [x] ten commit; RED: 8 zamierzonych awarii i 2 zielone kontrole bazy; GREEN: nowe 10/10, powiazane 337/337, pelne 1083 zdane, 0 bledow, 1 pominiety, kontrole buildu i paczki 14/14; build OK |
| 7.2 | nieograniczone ostatnie emoji | POTW. (X; etap 0 pkt 19) | D | [x] ten commit; RED: 2 zamierzone awarie i 2 zielone kontrole bazy; GREEN: nowe 4/4, powiazane 234/234, pelne 1087 zdanych, 0 bledow, 1 pominiety, kontrole buildu i paczki 14/14; build OK |
| 7.3 | Codec2 700C — kod i dokumentacja | POTW. rozjazd dokumentacji (X) | G | [x] ten commit; RED: 4 zamierzone awarie opisow i 2 zielone kontrole drutu/nadawcy; GREEN: docelowe 6/6, powiazane 338/338 (26 plikow), pelne 1194 zdane, 0 bledow, 1 pominiety (131 plikow w 5 rozlacznych czesciach, kazda RC 0); bez zmian zachowania i drutu; kontrole buildu i paczki 14/14; build OK |
| 7.4 | README starego UI | POTW. (X; etap 0 pkt 20) | G | [x] ten commit; RED: 2 zamierzone awarie opisow README i 3 zielone kontrole UI/transportu; GREEN: docelowe 5/5, powiazane 277/277 (25 plikow), pelne 1199 zdane, 0 bledow, 1 pominiety (132 pliki, kazdy RC 0; utwardzono oczekiwanie w panel_voice); bez zmian produkcji i drutu; deterministyczna paczka bez zmian bajtowych, kontrole buildu i paczki 15/15; build OK |

**Kontrola referencji 53/53.** Historyczny plan Dargoth pobrany z `e0523fe7d31a6e1235b0cc8acf77a87f8fd9e6e1` zawiera wszystkie 53 sekcje 3.1–7.4: 51 pozycji ma adnotacje „Wykonano", natomiast 7.3 i 7.4 sa bez adnotacji Wykonano w tej migawce referencyjnej. Macierz obejmuje 53/53 pozycji WWW; kazda ma odhaczenie oraz zapis RED, GREEN i buildu. Roznica 53–51 nie oznacza pominiecia dwoch innych pozycji.

Dodatkowo poza macierzą (norma nadrzędna, realizowana w pakietach B/C/G): usunięcie statusów `pending`/`delivered`/`failed`, „dostarczono do serwera", „niedostarczono", „brak potwierdzenia" z kodu, UI i testów; zastąpienie wynikami `wyslano`/`wyslano-czesciowo`/`nie-wyslano`; usunięcie timerów echa zmieniających wynik; „Usuń u wszystkich odbiorców" bez uzależnienia od fikcyjnego stanu dostarczenia.

## 8. Zasady wykonania (wiążące dla każdego commita)

1. **RED→GREEN lokalnie, nigdy przez CI:** najpierw nowy test zachowania uruchomiony lokalnie na niezmienionym kodzie — musi paść (wynik zapisany w opisie pracy); dopiero potem implementacja; po niej test przechodzi. Dotyczy to także aktualizacji starych strażników (D6).
2. **Test + implementacja w jednym commicie**; odhaczenie pozycji w tym planie w tym samym commicie.
3. **Testy behawioralne, nie wyłącznie tekstowe:** kontrolowane Promise i deterministyczna kolejność zamiast losowych opóźnień; kontrolowany zegar dla TTL/timeoutów; dokładne liczenie komend gry i ich kolejności; testy odbioru/TTL/destroy wymagają zera komend.
4. **Pełne bramki przed każdym commitem:** cały zestaw testów zielony lokalnie na Node 24 (`npx -y node@24 --test tests/*.test.mjs`, zgodnie z CI; obejmuje m.in. `build.test.mjs`) oraz `node scripts/build.js` zielony. Środowisko jak w etapie 0 (npm ci + lustro pliku silnika z repo testów).
5. **Opis commita sprawdzony lokalnie** `validateCommitMsg` z `tests/commit_msg.test.mjs` przed wysłaniem (ASCII, krótka pierwsza linia, bez żargonu i nazw technicznych).
6. **Po commicie:** weryfikacja przez API (SHA, rodzic, opis, ścieżki drzewa, zawartość krytycznych plików 1:1), potem zielone CI przed pracami zależnymi. Zakres CI: `Tests` (Node 24) startuje przy każdym pushu; `Build`/Pages startuje tylko dla ZIP w `releases/` i ręcznie — dlatego deterministyczny build weryfikujemy lokalnie przy każdej zmianie źródeł, a workflow `Build` dodatkowo przed wydaniem. Bez force-push; po timeoutcie najpierw weryfikacja stanu, nigdy ślepe ponowienie.
7. **Zmiana źródeł paczki:** dwa deterministyczne buildy ZIP o identycznym SHA-256 przed wydaniem; kontrola listy plików i zgodności elementów ZIP ze źródłami.
8. **Zero danych wrażliwych, imion postaci i wulgaryzmów** w kodzie, testach, dokumentach i opisach; zero tokenów w repo.
9. **Bez zmian poza repo www** (dg, Mudlet, repo testów nietknięte); **zero publikacji do marketplace** i innych usług zewnętrznych — GitHub Release dopiero na końcu jako część wydania; marketplace wyłącznie na osobny, wyraźny rozkaz.
10. Niestabilny test naprawiać, nie ponawiać w nieskończoność; nie zgadywać przyczyn — diagnoza z logów.
11. **Wersja pluginu (`manifest.json`) bez zmian przez cały okres prac** (1.5.18); bump wyłącznie w commicie wydania z sekcji 10.
12. **Wznowienie po przerwie lub utracie kontekstu:** odczytać świeży HEAD www i ten plan z main, sprawdzić CI i stan macierzy, kontynuować od pierwszej nieodhaczonej pozycji; nie powtarzać odhaczonej pracy; przed wznowieniem potwierdzić zieloną bazę testów na aktualnym HEAD (środowisko z etapu 0).

## 9. Plan testów

Nowe grupy przypadków (przeniesione znaczenia z planu dg, realizowane w node z DOM):

- współbieżność seal/open/accept/rekey/teardown i awaria persist w każdym kroku;
- epoki reassembly po rekey/reset/unpair i zmianie postaci;
- korelacja błędów serwera bez echa jako warunku sukcesu; sukces bez echa;
- zero/część/całość dla każdej długości multipart i każdego nośnika; szkic po częściowej awarii;
- multicast z niezależnymi błędami nóg i brakiem globalnej blokady/rollbacku;
- pełne przejścia WIPE/DELETE/REACTION/UNPAIR bez odpowiedzi odbiorcy; UNPAIR zdalny vs lokalny (licznik komend zero dla lokalnego);
- TTL z kontrolowanym zegarem i zero komend przy wygaśnięciu; zakres 1..3600;
- ochrona szkicu, podpisu, podglądu i fokusu przy odwróconych awaitach;
- IME, Tab, Enter, Space, Meta/Ctrl/Alt, Escape i kolejność modali;
- zmiana postaci i destroy we wszystkich stanach asynchronicznych; podwójny destroy i reinit;
- VoS: krótkie audio, cap PCM, aliasing, MediaRecorder bez `onstop`, błędy kodeków i WASM;
- IoS: dokładny budżet, generacje, timeout workera, duże wymiary, subarray, odrzucenia Blob, pełne revoke;
- uszkodzone snapshoty, kolizje form, jedna oferta parowania, limit uint32, ograniczone kolekcje (emoji 16);
- brak nieobsłużonych odrzuceń i wiszących Promise po wszystkich ścieżkach błędów;
- strażniki dokumentacji i tekstów: zero delivered/read/auto-retry w UI i dokumentacji; testy statyczne tylko jako dodatek do behawioralnych.

## 10. Weryfikacja parytetu końcowego i wydanie

Po zamknięciu wszystkich 53 pozycji:

1. Pełne bramki na końcowym HEAD: cały zestaw testów na Node 24, `node scripts/build.js`, dwa deterministyczne buildy ZIP o identycznym SHA-256.
2. Kontrola parytetu zachowań z dg: przejście macierzy 53/53 i potwierdzenie, że każda pozycja ma w www to samo znaczenie co stan „Wykonano" w dg (albo uzasadnione „nie dotyczy" z powodu architektury — spodziewana liczba takich pozycji: zero).
3. Weryfikacja dynamiczna w dwóch częściach (D4): pełny syntetyczny zestaw Playwright 28/28 z checklistą i raportem `docs/SESJA-PARYTETU-www-1-6-0.md`, a następnie krótka kontrola na żywo `docs/SESJA-LIVE-www-1-6-0.md`. Oba dokumenty mają status OCZEKUJE. Syntetyczny wynik obejmuje parowanie, tekst i timed text, multipart, multicast, historię, UNPAIR, VoS, IoS, odbiór poprawny i błędny, IME, klawiaturę, zmianę postaci oraz przeładowanie; kontrola na żywo potwierdza integrację z rzeczywistym serwerem i hostem. Wydanie bez zapisanych 28/28 oraz zaliczonej kontroli na żywo jest zablokowane.
4. Kontrola formatu drutu: bez zmian pól; zgodność z dg i Mudletem potwierdzona istniejącymi testami kontraktu.
5. Wydanie (D2): bump wersji w `manifest.json` + deterministyczny ZIP w `releases/` + GitHub Release z tagiem i assetem jako jedna jednostka pracy; po ZIP w `releases/` obserwować zielony workflow `Build`/Pages; weryfikacja assetu po publikacji (bez automatycznego usuwania/przesyłania przy błędnym odczycie).
6. Końcowy commit dokumentacji: usunięcie dokumentów roboczych (analiza, porównanie, ten plan) oraz zakończonego `docs/PLAN-wyrownanie-2026-11-05.md` (sprawdzone: brak odwołań w kodzie i testach); norma i dokumentacja produktu zostają.

## 11. Warunki zamknięcia całego planu

Plan jest zakończony dopiero, gdy jednocześnie:

1. wszystkie 53 pozycje mają wykonany zakres zgodny ze stanem „Wykonano" w dg;
2. każda poprawka ma lokalny dowód RED→GREEN zapisany przy pozycji;
3. pełny `npm test` i build przechodzą na końcowym HEAD, CI zielone;
4. paczka jest świeża, deterministyczna i zgodna ze źródłami;
5. sekcja 10 wykonana w całości, z wynikami zapisanymi w repo przed usunięciem dokumentów roboczych (wynik przeniesiony do dokumentacji produktu lub opisu wydania);
6. nie ma automatycznych wysyłek, ACK, delivered/read, retry ani timeoutów zmieniających sukces w niepowodzenie;
7. TTL, rollback, multicast i UNPAIR są zgodne z `docs/ZASADY-TRANSPORTU.md`;
8. dokumentacja www i testy statyczne nie zawierają starych sprzeczności;
9. kod i historia nowych zmian nie zawierają danych wrażliwych ani prawdziwych imion postaci;
10. wydanie ma poprawną wersję, tag i opublikowany ZIP zgodny z testowanym commitem.

## 12. Cykl życia tego dokumentu

- Podczas pracy pozycje oznacza się w macierzy razem z commitem zawierającym test i poprawkę; wyników nie zostawiać wyłącznie w czacie.
- Po spełnieniu warunków z sekcji 11 plan, analiza i porównanie są usuwane z repo jednym końcowym commitem dokumentacji. Nie zostawiać pustych planów ani list zamkniętych zadań jako stałej dokumentacji.
- `docs/ZASADY-TRANSPORTU.md` oraz zaktualizowane README i dokumenty normatywne www pozostają trwałe; usunięcie planu nie może usunąć wiedzy potrzebnej do utrzymania kodu.

## 13. Czego ten plan nie obejmuje

- Zmian formatu drutu i jakichkolwiek zmian w repo dg, Mudlet ani repo testów.
- Macierzy Chromium/Firefox/WebKit. Zakres D4 obejmuje wyłącznie jeden projekt Chromium dla 28 scenariuszy oraz osobną krótką kontrolę na żywo; nie dodaje pełnej macierzy przeglądarkowej ani jej uruchamiania po każdym commicie.
- Publikacji do marketplace Dargoth/Vercel ani innych usług zewnętrznych (wyłącznie osobny, wyraźny rozkaz).
- Audytu www „od zera" pod kątem defektów własnych niewystępujących w dg (np. shim GMCP/loader) — może być osobnym zadaniem po parytecie.

## 14. Realizacja zaktualizowanej weryfikacji dynamicznej

1. [x] Naprawiono integrację aktywnej postaci wykrytą podczas przygotowania środowiska. Oficjalny klient udostępnia nazwę jako `Game.data.char.name`, natomiast adapter WWW odczytywał wyłącznie nieobecny w hoście klucz `currentCharacter`. W prawdziwym Chromium bez ręcznej ingerencji `addContact()` zwracało `ok: false`; bezpośredni zapis `localStorage` działał, a po ustawieniu właściwego kontekstu kontakt zapisał się poprawnie. Test `tests/main_character_context.test.mjs` na niezmienionym kodzie zakończył się właściwym RED: 1 test, 1 błąd asercji, RC 1. Adapter używa rzeczywistej nazwy hosta z zachowaniem fallbacku i izolacji danych per postać; test regresji i cztery powiązane pliki główne przechodzą 12/12, RC 0. Test, implementacja i odhaczenie pozycji trafiają do jednego commita.
2. [x] Dodano fundament jednego zestawu Chromium zgodnie z `docs/PLAN-CHROMIUM-www-1-6-0.md`. Kontrakt `tests/chromium_environment.test.mjs` na niezmienionym środowisku dał właściwy RED: 9 testów, 1 zaliczony, 8 zamierzonych awarii z powodu braku fundamentu, RC 1. Po implementacji pełny plik przechodzi 9/9, RC 0. Środowisko ma jeden projekt Chromium i jednego workera, przypięte zależności, komplet 28 identyfikatorów, weryfikację wszystkich zasobów lustra, lokalny hub, TAP i przygotowanie paczki przez istniejący builder. Kontrola na prawdziwym Chromium 151.0.7922.108, oficjalnym kliencie i rozpakowanej paczce MV3 zakończyła się RC 0: aktywna postać pochodzi z hosta, jeden panel, zero błędów strony; certyfikat, profile i proces huba zostały usunięte. Nie skopiowano 105 plików klienta do repo WWW i nie zmodyfikowano repo testów. Przed commitem pełna bramka Node zakończyła się w 6/6 części z RC 0: 1222 testy, 1221 zaliczonych, 1 pominięty, 0 błędów. Build przeszedł, dwie niezależne paczki są identyczne bajtowo i mają SHA-256 `049f3990ecf41f3bee3565ce3477842f14d5f4e5946fd3012a1c7c0c9ca140a0`; ich zawartość jest zgodna ze źródłem, a manifest pozostaje w wersji 1.5.18.
3. [x] Uruchomiono wszystkie 28 scenariuszy w jednym pełnym przebiegu na paczce 1.6.0: 28/28, RC 0, zero nieoczekiwanych, pominiętych i niestabilnych wyników. Bazowy HEAD: `0cd800a8b3387fb6488cb904b9985378940a74c7`; SHA-256 paczki: `434d7f107adbfa7ebad9b52859e9d12b308605714979067cf9303184fd97655a`. Pełny Node 24: 1230 testów, 1229 zaliczonych, 1 pominięty, 0 błędów, RC 0. Build RC 0; dwa ZIP-y są bajtowo identyczne, 24 wpisy są zgodne ze źródłami. Rzeczywiste liczby TAP i wyniki zapisano w `docs/SESJA-PARYTETU-www-1-6-0.md`.
4. [ ] Kontrola `docs/SESJA-LIVE-www-1-6-0.md` pozostaje niewykonana; żadna z siedmiu pozycji nie jest zaliczona.
5. Dokumenty `PLAN-CHROMIUM-www-1-6-0.md`, `SESJA-PARYTETU-www-1-6-0.md` i `SESJA-LIVE-www-1-6-0.md` są robocze. Przed ich usunięciem z sekcją 12 wyniki końcowe trzeba przenieść do opisu wydania lub trwałej dokumentacji.
6. [x] Przygotowano wydanie 1.6.0 na bezpośrednie polecenie użytkownika przed kontrolą na żywo. Strażniki wersji i paczki dały lokalny RED: 17 testów, 12 zaliczonych, 5 zamierzonych błędów, RC 1; po podbiciu wersji i zbudowaniu paczki: 17/17, RC 0. Zakres publikacji to wyłącznie commit, tag i GitHub Release z assetem; kontrola na żywo zachowuje status OCZEKUJE.
