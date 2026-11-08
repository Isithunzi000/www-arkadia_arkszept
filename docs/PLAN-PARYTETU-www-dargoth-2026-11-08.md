# Plan parytetu ArkSzept dla klienta www z ArkSzept dla klienta Dargoth

Data: 2026-11-08
Status: plan roboczy — do zatwierdzenia przed rozpoczęciem realizacji; dokument tymczasowy, usuwany po zamknięciu całości.
Zakres tego dokumentu: wyłącznie planowanie. Żadnych zmian w kodzie przed wyraźnym zatwierdzeniem planu i zezwoleniem na realizację.

## 1. Cel i definicja parytetu 1:1

Cel: plugin www ma zachowywać się **1:1 jak plugin Dargoth 4.1.1** we wszystkich znaczeniach produktu, z uwzględnieniem różnic architektury klientów.

Parytet 1:1 oznacza zgodność w czterech płaszczyznach:

1. **Norma produktu:** identyczna semantyka transportu i operacji jak w `docs/ZASADY-TRANSPORTU.md` (dg) — świadome wysyłki, zero ACK/delivered/read, sukces lokalny, błąd gry = niepowodzenie, brak echa/timeout ≠ niepowodzenie, echo wyłącznie techniczne, zero auto-retry, wyniki `wyslano`/`wyslano-czesciowo`/`nie-wyslano`, UNPAIR zdalny vs lokalny, multicast per noga, kolejka per sesja + epoki, persist przed transportem, izolacja postaci, TTL lokalny.
2. **Bezpieczeństwo i protokół:** wszystkie 53 pozycje audytu dg zrealizowane w www w tym samym znaczeniu (kolejki i epoki, CSPRNG, all-zero X25519, snapshoty, limity, walidacje).
3. **Format drutu:** bez jakiejkolwiek zmiany — interoperacyjność www ↔ dg ↔ Mudlet zachowana; decyzje 3.7 i 3.13 nie zmieniają pól ramek.
4. **Dokumentacja i testy znaczenia:** dokumentacja www opisuje rzeczywiste zachowanie; testy behawioralne dowodzą tych samych znaczeń co w dg.

Parytet **nie** oznacza identyczności bajtowej kodu: dg ma monolit `index.ts`, www ma rozdzielone `arkszept_logic.js` + `arkszept_panel.js` i inny host. Wspólny silnik (`wire.js`, `vos.js`, `ios.js`, `ios_state.js`, moduły kodeków) wyrównujemy z dg **niemal 1:1** tam, gdzie to możliwe; logikę i panel www przełączamy na ten sam model operacji bez kopiowania monolitu.

Punkt odniesienia (referencja): dg HEAD `c0ed64393c0fe91674b20025dfc801410994fcbb` (4.1.1). Baza www: HEAD `6effc0be` (1.5.18) + późniejsze commity dokumentów roboczych. Przed startem realizacji odświeżyć oba HEAD-y i powtórzyć kontrolę różnic.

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
- **D4. Weryfikacja dynamiczna:** www nie ma macierzy przeglądarkowej i plan jej nie dodaje per commit. Rekomendacja: testy znaczenia realizować jako testy node z DOM (www ma już harness `panel_*`, `overlay_testkit`), a przed wydaniem wykonać jedną kontrolowaną sesję w rzeczywistym kliencie www według checklisty z sekcji 10. **Sesję wykonuje użytkownik we własnej przeglądarce** (realny klient wymaga gry i konta); asystent przygotowuje checklistę krok po kroku z oczekiwanymi wynikami i liczbą komend, a wynik zapisuje w repo przed wydaniem — wydanie bez potwierdzonej checklisty jest niedopuszczalne. Budowa nowej macierzy przeglądarkowej dla www (pełna automatyzacja zamiast sesji użytkownika) — poza tym planem, osobna decyzja na życzenie.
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

Stan www z analizy (ustalenia A–X). Skróty: POTW. = potwierdzone w kodzie www na HEAD `6effc0be`; CZĘŚĆ. = potwierdzone częściowo; WER. = wymaga weryfikacji w etapie 0. Kolumna „Realizacja" jest wypełniana podczas prac: commit + wynik RED→GREEN + bramki.

| Pozycja | Temat | Stan www | Pakiet | Realizacja |
|---|---|---|---|---|
| 3.1 | wyścig `Session2.seal()` | POTW. (A) | B | [ ] |
| 3.2 | wyścigi `Session2.open()` | POTW. (B) | B | [ ] |
| 3.3 | wyścigi `clickAccept()`/`rxAccept()` | POTW. (C) | B | [ ] |
| 3.4 | reassembly bez epoki | POTW. (D) | B | [ ] |
| 3.5 | kolizje echa i „AAA" | POTW. (E) | B | [ ] |
| 3.6 | fallback deszyfracji na dup | WER. (G) | B | [ ] |
| 3.7 | PAIR_REJECT bez identyfikatora oferty | POTW. (P) | C | [ ] |
| 3.8 | teardown mimo nieudanego UNPAIR seal | POTW. (sekcja 3 pkt 9) | C | [ ] |
| 3.9 | `EntropyPool2` / CSPRNG | POTW. (Q) | A | [ ] |
| 3.10 | brak kontroli all-zero X25519 | POTW. (R) | A | [ ] |
| 3.11 | walidacja snapshotów | CZĘŚĆ. (S) | A | [ ] |
| 3.12 | TTL przez `>>> 0` | POTW. (T) | B | [ ] |
| 3.13 | uint32 DELETE/REACTION | POTW. (U) | B | [ ] |
| 4.1 | pending po transporcie | POTW. (F) | C | [ ] |
| 4.2 | równoległe wysyłki i szkic | POTW. mechanizm; szkic WER. (I) | C | [ ] |
| 4.3 | częściowa awaria multipart | POTW. (H) | C | [ ] |
| 4.4 | multicast bez izolacji wyników | POTW. semantycznie (pkt 10) | C | [ ] |
| 4.5 | kolizje form kontaktów | POTW. (J) | C | [ ] |
| 4.6 | `{ok:false}` ignorowane przez kontrolki | POTW. (K) | C | [ ] |
| 4.7 | WIPE bez rollbacku | POTW. (L) | C | [ ] |
| 4.8 | REACTION bez rollbacku | POTW. (M) | C | [ ] |
| 4.9 | nieudane zapisy storage jako sukces | POTW. struktura; komunikaty WER. (N) | A | [ ] |
| 4.10 | dynamiczny prefiks postaci | POTW. (O) | A | [ ] |
| 5.1 | stare przetwarzanie pliku audio | WER. (V) | E | [ ] |
| 5.2 | `sendVosPreview()` na globalnym podglądzie | WER. (V) | E | [ ] |
| 5.3 | mikrofon bez capu PCM | WER. (V) | E | [ ] |
| 5.4 | pusty bitstream krótkiego dźwięku | POTW. braki w `vos.js` (V) | E | [ ] |
| 5.5 | utrata fokusu podpisu VoS | WER. | E | [ ] |
| 5.6 | aliasing mikrofonu | WER. (V) | E | [ ] |
| 5.7 | brak timeoutu `onstop` | POTW. brak `recorderTimeoutMs` (V) | E | [ ] |
| 5.8 | zasoby WASM, równoległa inicjalizacja | POTW. brak `moduleSlot` (V) | E | [ ] |
| 5.9 | błędny estymator IoS | POTW. (V) | F | [ ] |
| 5.10 | limity podglądu i rekompresji | POTW. (V) | F | [ ] |
| 5.11 | wysyłka odblokowana samym podpisem | POTW. `canSend()` (V) | F | [ ] |
| 5.12 | stary `iosPreviewUrl` | POTW. silnik; przepływy WER. (V) | F | [ ] |
| 5.13 | skutki starych generacji IoS | POTW. silnik; przepływy WER. (V) | F | [ ] |
| 5.14 | AVIF worker bez timeoutu/teardown | WER. (pliki niepozyskane) | F | [ ] |
| 5.15 | pełny dekod przed downscalem | POTW. brak `readImageMetadata` (V) | F | [ ] |
| 5.16 | warunkowe `bytes.buffer` | WER. | F | [ ] |
| 5.17 | nieobsłużone `arrayBuffer()` | WER. | F | [ ] |
| 5.18 | niepełne revoke Blob URL | WER. | F | [ ] |
| 6.1 | Enter podczas IME | POTW. (W) | D | [ ] |
| 6.2 | brak `stopPropagation()` binda | POTW. (W) | D | [ ] |
| 6.3 | Tab/Enter/Space/modyfikatory w bindzie | POTW. (W) | D | [ ] |
| 6.4 | Escape bez stanów przetwarzania | WER. (W) | D | [ ] |
| 6.5 | rerender i fokus | WER. (W) | D | [ ] |
| 6.6 | klikalne elementy bez klawiatury | WER. wyczerpująco (W) | D | [ ] |
| 6.7 | braki ARIA i statusów | POTW. braki (W) | D | [ ] |
| 6.8 | końcowe białe znaki przy telepatii | WER. (W) | C | [ ] |
| 7.1 | niepełny `destroy()` | POTW. strukturalnie (X) | D | [ ] |
| 7.2 | nieograniczone ostatnie emoji | WER. (X) | D | [ ] |
| 7.3 | Codec2 700C — kod i dokumentacja | POTW. rozjazd dokumentacji (X) | G | [ ] |
| 7.4 | README starego UI | WER. (X) | G | [ ] |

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
3. Jedna kontrolowana sesja w rzeczywistym kliencie www (D4) z checklistą: parowanie/akceptacja/odrzucenie/anulowanie oferty; reset; tekst, timed text, multipart, multicast, WIPE, DELETE, REACTION, oba warianty usunięcia parowania; VoS i IoS poprawne/błędne/anulowane; odbiór poprawny/zduplikowany/niepełny/z innej epoki/nieodszyfrowalny — zawsze zero komend zwrotnych; IME i klawiatura w realnym hoście; brak tekstów o dostarczeniu/przeczytaniu; zmiana postaci i przeładowanie w trakcie operacji.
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
- Budowy nowej macierzy przeglądarkowej dla www (D4 — osobna decyzja).
- Publikacji do marketplace Dargoth/Vercel ani innych usług zewnętrznych (wyłącznie osobny, wyraźny rozkaz).
- Audytu www „od zera" pod kątem defektów własnych niewystępujących w dg (np. shim GMCP/loader) — może być osobnym zadaniem po parytecie.
