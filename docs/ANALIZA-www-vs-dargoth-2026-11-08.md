# Analiza porównawcza: ArkSzept WWW vs ArkSzept Dargoth

Data: 2026-11-08
Zakres: analiza statyczna kodu, zero zmian w repozytoriach.

## 1. Podstawa porównania

| | Dargoth (dg) | WWW |
|---|---|---|
| Repozytorium | `Isithunzi000/arkadia-dargoth-arkszept` | `Isithunzi000/www-arkadia_arkszept` |
| HEAD (sprawdzony na żywo 2026-11-08) | `c0ed64393c0fe91674b20025dfc801410994fcbb` | `6effc0be6739475eaeb6b4df94c6f9da2982a8dc` |
| Wersja | 4.1.1 (release opublikowany) | 1.5.18 |
| Norma produktu | `docs/ZASADY-TRANSPORTU.md` (2026-11-06) + audyt 53/53 zrealizowany | brak odpowiednika normy; model sprzed decyzji transportowych |

Weryfikacja materiału:
- dg: lokalna kopia porównana ze zdalnym drzewem HEAD — 217/217 plików tekstowych zgodnych 1:1 po git blob SHA1 (poza binarnym `dist/arkszept.zip`).
- www: pobrano świeże źródła z HEAD przez Git Data API; 167 plików zweryfikowanych po git blob SHA1. Nie pozyskano kompletnych: `src/arkadia_arkszept/avif_wasm.js`, `docs/arkszept-wasm/avif/avif_enc.wasm`, `docs/arkszept-wasm/libopus/opus_demo.wasm` (przerwane transfery). Żaden wniosek nie opiera się na tych plikach; są to osadzone binaria enkoderów, nie logika protokołu/UI. ZIP-y dystrybucyjne pominięto świadomie.

## 2. Wniosek główny

**WWW 1.5.18 odpowiada stanowi Dargoth sprzed cyklu naprawczego 4.1.1 — zarówno pod względem modelu produktu (statusy „dostarczono", potwierdzenia echa, timeout jako niepowodzenie), jak i pod względem niemal wszystkich defektów wykrytych audytem 4.1.0.**

Ponieważ www i dg były wyrównywane funkcjonalnie 1:1 do dg 4.0.27 / www 1.5.17 (plan `docs/PLAN-wyrownanie-2026-11-05.md`), defekty opisane w audycie dg 4.1.0 mają w www swoje odpowiedniki — potwierdzone poniżej w kodzie www, nie zakładane z podobieństwa.

**Format drutu jest identyczny** (żadna ze zmian 4.1.1 nie zmieniła protokołu), więc komunikacja dg 4.1.1 ↔ www 1.5.18 działa. Rozjazd dotyczy semantyki pokazywanej użytkownikowi, bezpieczeństwa kryptograficznego i atomowości operacji — nie interoperacyjności ramek.

Najpoważniejsze pojedyncze ustalenie: **krytyczny wyścig `Session2.seal()` istnieje również w www** (brak kolejki i epok w `wire.js` www). Przy dwóch równoczesnych wysyłkach na tej samej sesji możliwe jest użycie tego samego klucza i licznika AES-GCM dla dwóch różnych wiadomości — to podważa poufność kanału, nie tylko spójność UI.

## 3. Dziesięć decyzji nadrzędnych normy transportu — stan w www

Ocena wykonana wobec `docs/ZASADY-TRANSPORTU.md` (obowiązująca w dg od 4.1.1; zapis „porty mają zachować te same znaczenia").

### 1. Wyłącznie świadoma wysyłka — www: częściowo zgodne, z zastrzeżeniami

Ścieżki odbiorcze nie wysyłają komend (zgodnie). Jednak:
- sukces parowania i wpisy w historii są uzależnione od echa serwera (`arkszept_logic.js:1499-1500`, `:1542`, `:1576` — komentarze „sukces … dopiero w onDelivered echa"), więc zdarzenie sieciowe steruje wynikiem operacji;
- timer echa po 5 s oznacza wpis jako `failed` (`arkszept_logic.js:1454-1461`, `:1767-1774`), czyli upływ czasu zmienia wynik operacji — norma tego zabrania.

### 2. Brak potwierdzeń odbioru — www: NIEZGODNE

Www ma pełny model potwierdzeń oparty na echach:
- `EchoTracker` z callbackiem `onDelivered` (`wire.js` www, klasa `EchoTracker`; użycie `arkszept_logic.js:535`);
- statusy „dostarczono do serwera" (`arkszept_logic.js:548`, `:554`, `:557`, `:574`, `:603`, `:605`);
- statusy „brak potwierdzenia z serwera" i „Niedoręczono usunięcie" (`:610-656`);
- statusy wpisów `pending`/`delivered`/`failed` (`:1438`, `:1707`, `:1826`) zamiast `wyslano`/`wyslano-czesciowo`/`nie-wyslano`;
- w UI: „✓ dostarczono: A, B" (`arkszept_panel.js:2441`) i „(niedostarczono)" (`arkszept_panel.js:2680`);
- noga jawna multicastu oznaczana `delivered` zaraz po `sendCommand` (`arkszept_logic.js:1826`);
- „Usuń u wszystkich odbiorców" działa tylko dla nóg `delivered` (`:2988`) — czyli fikcyjny stan „dostarczenia" steruje dostępnością operacji.

### 3. Sukces jako lokalny wynik operacji — www: NIEZGODNE

Sukces jest w www uzależniony od echa serwera (wpis dopiero w `onDelivered`), a brak echa po 5 s jest przedstawiany jako niepowodzenie („brak echa" → `failed`, `:1770-1772`). Norma: brak echa, brak odpowiedzi i upływ czasu nie są błędem.

### 4. Rozpoznany błąd gry = niepowodzenie; brak echa ≠ niepowodzenie — www: NIEZGODNE w części „brak echa"

Korelację błędów gry www ma (`handleSendError`, `lastSentRef`, `noteSent`), ale równolegle działa tor „brak echa = failed", którego norma nie dopuszcza.

### 5. Echo wyłącznie techniczne — www: NIEZGODNE

Echo w www: podnosi wynik do „dostarczono", jest warunkiem sukcesu parowania i wpisów, a jego brak cofa wynik do „failed". Dodatkowo techniczna strona korelacji jest słabsza niż w dg 4.1.1 (patrz sekcja 4, ustalenie E).

### 6. Brak automatycznych ponowień — www: zgodne

Nie znaleziono automatycznych retry; komunikaty „spróbuj ponownie" są świadomymi akcjami gracza. Zastrzeżenie: szkic po częściowej awarii multipart nie jest obsługiwany zgodnie z normą, bo www w ogóle nie rozróżnia częściowej wysyłki (sekcja 4, ustalenie H).

### 7. TTL lokalny i niezależny — www: zgodne z drobnym zastrzeżeniem

- odbiorca: `expiresAt` dopiero przy odsłonięciu (`arkszept_logic.js:3103-3110`) — zgodne;
- nadawca: `expiresAt = now() + ttl` po transporcie (`:1446-1447`, `:1813-1814`, `:2858-2859`) — zgodne;
- wygaszanie nie wysyła DELETE/ACK — zgodne;
- ZASTRZEŻENIE: konstruktor `buildTextTimedInner()` w www nie waliduje zakresu TTL — `Number(ttlSec) >>> 0` może po cichu zawinąć wartość (diff `wire.js`; dg 4.1.1 odrzuca wartości spoza 1..3600 przed złożeniem ramki). Presety UI ograniczają ekspozycję, ale kontrakt silnika jest niezgodny z pkt. 6.8 normy.

### 8. Rollback tylko dla rzeczywistego lokalnego niepowodzenia — www: NIEZGODNE w obie strony

- w www rollback następuje z powodu timeoutu echa (status `failed`), czyli z powodu niedozwolonego;
- jednocześnie brakuje rollbacku tam, gdzie norma go wymaga: WIPE kasuje historię przed seal/transport bez przywracania przy lokalnym niepowodzeniu (`arkszept_logic.js:1663-1686`), REACTION zostaje lokalnie mimo nieudanego seal/transportu (`:3049-3078`), UNPAIR wykonuje teardown mimo nieudanego seal (poniżej).

### 9. UNPAIR zdalny i lokalny rozdzielone — www: NIEZGODNE

`clickUnpair()` w `wire.js` www wykonuje `teardown()` natychmiast, także gdy `seal()` zwróci błąd (wtedy `frame` jest null, a `unpair()` w `arkszept_logic.js:1582-1612` i tak kasuje snapshot i pokazuje „Parowanie usunięte"). Rozmówca nie dostaje UNPAIR, a użytkownik nie dostaje przyczyny niepowodzenia. Brak osobnej, jawnie nazwanej operacji „Usuń parowanie lokalnie" (dg 4.1.1: `removePairingLocally()` + zdalny UNPAIR z kolejnością seal → persist → świadoma wysyłka → dopiero lokalne usunięcie).

### 10. Multicast z wynikiem per odbiorca — www: częściowo zgodne strukturalnie, NIEZGODNE semantycznie

Wynik per noga istnieje (`leg.status`), ale wartości to `pending`/`delivered`/`failed` z powodami „brak echa", a nie `wyslano`/`wyslano-czesciowo`/`nie-wyslano`. Timeout jednej nogi zmienia jej wynik na `failed` (`:1767-1774`) — norma zabrania. Brak globalnego rollbacku multicastu — zgodne.

## 4. Defekty audytu 4.1.0 obecne w www — potwierdzenia w kodzie

Grupy zgodne z audytem `docs/AUDYT-UI-PROTOKOL-2026-11-06.md`. Oznaczenia: POTWIERDZONE = wskazane miejsce w kodzie www na HEAD `6effc0be`; CZĘŚCIOWO = występuje w odmiennej/łagodniejszej postaci; NIE USTALONO = wymaga dodatkowej weryfikacji poza tą analizą.

### A. Wyścig Session2.seal() (audyt 3.1, krytyczny) — POTWIERDZONE

`wire.js` www (`Session2.seal`, ok. linii 1490-1510): brak `enqueue`, brak `epoch`, sprawdzenie `active` tylko na początku, `counter` i `kSend` pobierane przed `await encryptMsg2(...)`. Dg 4.1.1 dodał kolejkę per sesja (`operationQueue`, `enqueue`) i kontrolę epoki po każdym await. Www tego nie ma. Skutek jak w audycie: możliwe ponowne użycie nonce AES-GCM i cofanie stanu przez starszą operację.

### B. Wyścigi Session2.open() (3.2) — POTWIERDZONE

`open()` w www bez kolejki i bez kontroli epoki; wynik `persist()` po otwarciu ignorowany. Reassembler uruchamia dispatch asynchronicznie — kolejność TCP nie zapewnia sekwencyjnego przetwarzania. Dg 4.1.1: `enqueue` + `inactive` przy zmianie epoki/grace.

### C. Wyścigi clickAccept()/rxAccept() (3.3) — POTWIERDZONE

Www `clickAccept()`: `this.incoming` używane po awaitach bez sprawdzenia aktualności; brak `commitAccept` (persist kandydata przed rekey); `rxAccept()` robi rekey po derywacji bez kontroli kontekstu. Dg 4.1.1: kolejka + walidacja oferty po await + persist przed zmianą RAM.

### D. Reassembly bez epok sesji (3.4) — POTWIERDZONE

`bufferKey(sender, msgId)` w www nie zawiera właściciela postaci, epoki parowania ani nośnika. Dg 4.1.1 rozszerzył klucz o `owner:epoch:bearer` i dodał `clearWhere()`. Przy re-pair/reset i tym samym `sender:msgId` stare i nowe fragmenty mogą się mieszać (15-bitowe msgId zawija się co 32 768 wiadomości).

### E. Kolizje kontrolnego echa i stałego „AAA" (3.5) — POTWIERDZONE

Www `EchoTracker.register()` nadpisuje poprzedni wpis o tym samym ID (kasuje timer, jedna mapa `pending`); `matchEcho(id)` dopasowuje tylko po msgId; `discard(id)` bezwarunkowy. Dg 4.1.1: kubełki per operationId, dopasowanie po pełnym payload + odbiorca + nośnik + aktualność epoki, wymóg dokładnie jednego kandydata, selektywny discard. Www dodatkowo rejestruje pending tekstu/multicastu PO transporcie (ustalenie F), co pogarsza korelację.

### F. Pending rejestrowane po transporcie (4.1) — POTWIERDZONE

`sendText()`: `pendingSends.set(...)` dopiero po `await sendFrameLines(...)` (`arkszept_logic.js:1427` vs `:1462`). Noga multicastu analogicznie (`:1755` vs `:1777`). Echo lub błąd gry nadesłane przed rozstrzygnięciem await nie zostaną dopasowane; później powstaje fałszywy timeout/failed.

### G. Fallback deszyfracji na niewłaściwym dup (3.6) — NIE USTALONO

Nie weryfikowano pętli fallbacku w www (osobna ścieżka identyfikacji kontaktu). Do sprawdzenia przy porcie.

### H. Częściowa awaria multipart raportowana jako „Nie wysłano" (4.3) — POTWIERDZONE

`sendFrameLines()` (`arkszept_logic.js:1351-1370`): pętla `await D.sendCommand(...)` w try/catch zwraca `{ok:false}` bez liczby wysłanych linii. Brak wyniku „wysłano częściowo", brak wpisu przy częściowej wysyłce, brak zachowanego szkicu do świadomego ponowienia jako nowej operacji.

### I. Brak wspólnego blokowania wysyłek i utrata szkicu (4.2) — POTWIERDZONE (mechanizm), szczegóły UI do weryfikacji

Www `sendText()` nie ma guardu trwającej operacji; współbieżne `seal()` możliwe (łączy się z A). Szczegółowe zachowanie szkicu/fokusu w `arkszept_panel.js` przy kończeniu wysyłki nie było w pełni weryfikowane — NIE USTALONO dla samego szkicu.

### J. Kolizje form w resolvePendingKey() (4.5) — POTWIERDZONE

`arkszept_logic.js:1235-1247`: pętle `for (const c of findByGenitive(lc)) owner = c.name` i analogiczna dla celownika — przy kilku pasujących kontaktach wygrywa ostatni, mimo że komentarz (w dg) deklaruje rozstrzyganie tylko jednoznacznych trafień. Dg 4.1.1 wymaga jednoznaczności.

### K. Lokalne {ok:false} nie domyka kontrolek (4.6) — POTWIERDZONE

`unpair()` i `wipe()` rejestrują `controlEcho` przed transportem, ale przy `!sent.ok` nie discardują wpisu echa (`arkszept_logic.js:1593-1600`, `:1676-1684`); `sendReaction()` analogicznie (`:3068-3075`). `pair()` po nieudanym `clickPair`/transport zostawia ofertę do obsługi przez `handleSendError`/timeout. Dg 4.1.1 domknął te ścieżki.

### L. WIPE kasuje historię bez rollbacku (4.7) — POTWIERDZONE

`arkszept_logic.js:1663-1666`: revoke blob URL-i + `c.history = []` + `vosPurgeContact` PRZED `seal()`. Przy nieudanym seal/persist/transporcie historia jest bezpowrotnie utracona, a rozmówca nie dostaje WIPE.

### M. REACTION zostaje lokalnie mimo niepowodzenia (4.8) — POTWIERDZONE

`toggleReactionLocal()` przed `seal()` (`:3055`), brak cofania przy błędzie i brak discard echa przy lokalnym `!r.ok`.

### N. Zapis kontaktów i ustawień połyka błędy (4.9) — POTWIERDZONE (struktura), zakres komunikatów do weryfikacji

`saveContacts()` (`:440-448`) zwraca wynik `storageSet` bez reakcji UI na `false`. `persistContactMachine` łapie wyjątek i zwraca false (`:325-327`) — ale starszy `ContactMachine2` w www ignoruje wynik `persist()` w wielu miejscach (np. `rxAccept`, `markVerified`, `clearIncomingOffer`). Pełna macierz komunikatów sukcesu przy awarii storage — NIE USTALONO szczegółowo.

### O. Dynamiczny prefiks postaci (4.10) — POTWIERDZONE

`charPrefix()`/`contactsKey()` wyliczają prefiks z `storageGet("currentCharacter")` przy każdym wywołaniu (`arkszept_logic.js:228`, `:285-299`), bez tokenu/generacji i bez listenera przeładowującego kontakty. Dg 4.1.1 ma `character_context.js`: niezmienny token per operacja, generacje, błąd odczytu zamyka kontekst zamiast cofać do przestrzeni wspólnej. Www przy zmianie postaci bez pełnej reinicjalizacji może zapisać dane starej postaci w nowej przestrzeni.

### P. PAIR_REJECT i wiele ofert (3.7) — POTWIERDZONE (zmiana decyzji produktu)

Www `PENDING_OFFERS_CAP = 8` i `pending.pop()` przy REJECT; brak `cancelPairOffer()`. Dg 4.1.1: najwyżej jedna własna oczekująca oferta, świadome anulowanie, odrzucenie kolejnego „Sparuj" przed keygen/persist/transportem. Format drutu bez zmian — różnica czysto produktowa.

### Q. Entropia: pula zastępcza i jej wyścigi (3.9) — POTWIERDZONE (zmiana decyzji)

Www `makeKeygen2` ma wodospad CSPRNG → pula entropii → odmowa; `EntropyPool2` bez walidacji snapshotu i z opisanymi wyścigami. Dg 4.1.1: klucze wyłącznie z CSPRNG („CSPRNG niedostepny" = odmowa), pula nie zastępuje generatora, snapshot puli walidowany. Komunikat w www: „Nie udało się wygenerować kluczy — napisz coś w grze i spróbuj ponownie" (`arkszept_logic.js:112`) — odpowiada wycofanemu modelowi.

### R. Brak odrzucenia all-zero X25519 (3.10) — POTWIERDZONE

Www `deriveSessionKeys2` nie sprawdza shared secret przed HKDF. Dg 4.1.1: `validateSharedSecret2` + mapowanie na `invalid-peer-key` w accept/rxAccept. Warunek: aktywny atak punktem niskiego rzędu.

### S. Niedostateczna walidacja snapshotów (3.11) — CZĘŚCIOWO POTWIERDZONE

Www `loadMachineSnapshot()` (`:331-368`) ma walidację częściową: stan z listy, `Number.isFinite` counterów, długości kluczy, wymóg kluczy przy „sparowany". Brakuje względem dg 4.1.1 (`parseMachineSnapshot2`): safe integer i nieujemności counterów (www przepuszcza ułamkowe i ujemne), limitu liczby ofert, spójności relacji stanów (np. „oczekuje" z pustym pending, `verified` bez parowania), kontroli wersji snapshotu, atomowego odrzucenia przy uszkodzonej ofercie (www po cichu filtruje uszkodzone oferty zamiast odrzucić całość), walidacji snapshotu puli entropii.

### T. TTL w konstruktorze może się zawinąć (3.12) — POTWIERDZONE

Patrz sekcja 3 pkt 7.

### U. DELETE/REACTION węższe niż counter sesji (3.13) — POTWIERDZONE (zmiana granicy)

Www `seal()` blokuje dopiero przy `nextSend >= Number.MAX_SAFE_INTEGER` (`wire.js` www `:1494`). Dg 4.1.1: `MAX_SEND_COUNTER = 0xffffffff`, blokada przed szyfrowaniem/persist/transportem + świadome ponowne parowanie; dokładny komunikat o limicie. Www nie ma komunikatu o limicie epoki parowania.

### V. VoS/IoS — braki wspólnego silnika (audyt 5.x) — POTWIERDZONE w modułach

Różnice `vos.js`, `ios.js`, `ios_state.js`, `arkszept_audio.js` (www → braki względem dg 4.1.1):
- `vos.js`: brak `voiceMinimumSamples()` i `voiceBitstreamComplete()` — walidacji pustego/ulamkowego bitstreamu przed wysyłką (audyt 5.4: nagranie krótsze niż jedna ramka enkodera może dać wiadomość, którą odbiorca odrzuci);
- `ios.js`: brak limitów wejścia (`IMAGE_INPUT_MAX_BYTES` 32 MiB, 16 Mpx, 16384 px), brak `readImageMetadata()`/`validateDecodedImage()` (audyt 5.15: pełny dekod przed downscalem — ryzyko pamięciowe), brak timeoutów drabinki (`withIosTimeout`, `IOS_RUNG_TIMEOUT_MS`), brak dokładnych estymatorów `imageInnerBytes`/`imageWireLines`/`estimateInnerLines` (audyt 5.9: błędne użycie estymatora dla gotowego inner obrazu na granicy limitu linii), stary przybliżony `imageBudgetBytes`;
- `ios_state.js`: brak walidacji finalnego podglądu (`validFinalPreview`), brak rewizji (`revision`) i `updateCaption(owner, ...)`, `canSend()` bez kontroli aktualności/kompletności, `snapshot()` bez kopii bajtów `encoded` (audyt 5.11-5.13 oraz ochrona migawki wysyłki);
- `arkszept_audio.js`: brak `moduleSlot` (pojedyncza inicjalizacja WASM z anulowaniem i zwalnianiem — audyt 5.8), brak `recorderTimeoutMs` (audyt 5.7: zakończenie MediaRecorder może zawisnąć), import `resampleTo8k` z `vos.js` obecny w dg (audyt 5.6 dotyczy filtra antyaliasingowego w mikrofonowym downsamplingu — szczegół implementacji w www NIE USTALONO; sam plik `vos.js` www różni się od dg tylko w punktach wyżej, więc funkcja resamplingu może być wspólna — do weryfikacji przy porcie);
- `arkszept_opus.js`: w dg fabryka async, w www sync — powiązane z nowym torem inicjalizacji; bez wpływu na format drutu.
- Przepływy UI VoS/IoS w `arkszept_logic.js` (unieważnianie starych operacji, globalny podgląd po awaitach, Blob URL-e) — www ma `vosGeneration` (częściowa ochrona); pełna zgodność przepływów z ustaleń 5.1-5.3, 5.12-5.14, 5.17-5.18 NIE USTALONO — wymaga osobnej weryfikacji linia po linii przy porcie.

### W. Klawiatura, fokus, dostępność (audyt 6.x) — POTWIERDZONE główne pozycje

- 6.1 IME: brak `isComposing` i obsługi composition w całym `arkszept_panel.js`; Enter w textarea (`:4386-4399`) i Ctrl+Enter wysyłają bez kontroli kompozycji — POTWIERDZONE;
- 6.2 propagacja binda: aktywacja binda robi `preventDefault()` bez `stopPropagation()` (`:4046`) — POTWIERDZONE;
- 6.3 bind przyjmuje Tab/Enter/Space i nie zapisuje Meta: zapis `{code, ctrl, alt, shift}` z dowolnego `ev.code` (`:4024`), brak odrzuceń klawiszy zarezerwowanych, brak `metaKey` — POTWIERDZONE;
- 6.6/6.7 dostępność: www ma część ARIA (listbox kontaktów, aria-label przycisków, 25 wystąpień aria-label), ale brak `role="alert"`, `aria-live`, `aria-invalid`, `aria-describedby` dla błędów/statusów — POTWIERDZONE braki; klikalne elementy bez ról/tabindex — NIE USTALONO wyczerpująco;
- 6.4 Escape dla stanów „processing bez preview", 6.5 utrata fokusu/zaznaczenia przy rerenderach, 6.8 końcowe białe znaki w guardzie telepatii — NIE USTALONO (nie weryfikowano tych ścieżek w www).

### X. Lifecycle (audyt 7.x) — POTWIERDZONE główne pozycje

- 7.1 destroy(): `pendingSends.clear()` bez wywołania `onDone` (`arkszept_logic.js:3290-3291`) — oczekujące Promise nóg multicastu zostają nierozstrzygnięte; brak unieważnienia kontynuacji asynchronicznych (wysyłka, przetwarzanie pliku, derywacja klucza) po destroy; `refillSpareKeyPair()` może przypisać `spareKeyPair` po destroy — POTWIERDZONE strukturalnie;
- 7.2 nieograniczone ostatnie emoji z zewnętrznego storage — NIE USTALONO (nie weryfikowano `loadEmojiRecent` w www);
- 7.3 kodek 700C: www zachowuje starą sprzeczność komentarz/dokumentacja vs kod (`VOICE_KNOWN_CODECS` zawiera 3, komentarz mówi o „odrzuceniu na zawsze"); dg 4.1.1 rozstrzygnął: odbiór i dekodowanie ID 3 działa, nadawcza drabinka go nie wybiera — POTWIERDZONE jako rozjazd dokumentacji;
- 7.4 README opisujące starsze UI — NIE USTALONO dla www.

## 5. Co www MA zgodne z dg (bez potrzeby zmian)

Dla rzetelności obrazu — następujące elementy są w www obecne i zgodne z modelem dg:
- format drutu i kodeki na drucie: identyczne (`webm.js`, `emoji.js`, `arkszept_codec2.js`, `arkszept_audio_worklet.js`, `vos_wasm.js`, `avif_enc.js` — pliki bajtowo identyczne);
- matematyka ratcheta dla ścieżek sekwencyjnych: wspólna baza kodu;
- TTL odbiorcy liczone od odsłonięcia, wygaszanie bez ruchu sieciowego;
- brak automatycznych retry i brak automatycznych odpowiedzi na ramki;
- korelacja błędów gry z operacją (`handleSendError`, `noteSent`, `lastSentRef`) — istnieje, choć model statusów wokół niej jest niezgodny z normą;
- bramki `gateForms` na nośniku kontaktu (port z dg 4.0.27, www 1.5.17);
- deduplikacja kontaktów case-insensitive, walidacja częściowa snapshotów, częściowa ochrona generacji VoS (`vosGeneration`), część ARIA w panelu.

## 6. Priorytetyzacja ewentualnego wyrównania www

Kolejność zgodna z wagą, nie z łatwością:

**Priorytet 1 — bezpieczeństwo kryptograficzne (warunek dalszego używania www do szyfrowania):**
1. Kolejka per sesja + epoki w `Session2.seal/open` i `clickAccept/rxAccept` (ustalenia A, B, C) — eliminuje ryzyko ponownego użycia nonce AES-GCM.
2. Odrzucenie all-zero X25519 (R).
3. CSPRNG bez fallbacku do puli (Q).
4. Limit countera uint32 z blokadą przed szyfrowaniem i komunikatem (U).
5. Walidacja TTL w konstruktorze (T).
6. Pełny schemat snapshotów z atomowym odrzuceniem (S).

**Priorytet 2 — model transportu zgodny z normą (widoczne dla użytkownika):**
7. Usunięcie statusów „dostarczono"/„niedostarczono"/„brak potwierdzenia", zastąpienie wynikami `wyslano`/`wyslano-czesciowo`/`nie-wyslano`; echo tylko techniczne; timeout nigdy nie zmienia wyniku (sekcja 3 pkt 2-5, 10).
8. Pending przed transportem (F), pełna korelacja echa per operacja (E), jednoznaczny resolver form (J).
9. Multipart z wynikiem częściowym i szkicem do świadomego ponowienia (H).
10. UNPAIR: kolejność seal → persist → wysyłka → lokalne usunięcie; osobna operacja lokalna (sekcja 3 pkt 9).
11. WIPE/REACTION: atomowość przy lokalnym niepowodzeniu (L, M, K).

**Priorytet 3 — izolacja i cykl życia:**
12. Kontekst postaci z niezmiennym tokenem (O), epoki w reassembly (D).
13. destroy() domykające operacje i Promise (X).
14. Zapis ustawień z obsługą awarii storage (N).

**Priorytet 4 — media i UI:**
15. VoS/IoS: walidacje bitstreamu, limity obrazów, timeouty, estymatory, migawka podglądu (V).
16. Audio: inicjalizacja WASM, timeout MediaRecorder (V).
17. Klawiatura: IME, propagacja binda, klawisze zarezerwowane/Meta, ARIA błędów i statusów (W).
18. Decyzja produktowa o jednej oczekującej ofercie (P) — wymaga przeniesienia także zachowania UI (anulowanie oferty).

## 7. Uwagi o zakresie pracy

- Port nie jest mechanicznym kopiowaniem: dg ma monolit `index.ts` (450 KB), www ma rozdzielone `arkszept_logic.js` (132 KB) + `arkszept_panel.js` (208 KB). Wspólny silnik (`wire.js`, `vos.js`, `ios.js`, `ios_state.js`) można natomiast wyrównać niemal 1:1 — różnice są wprost opisane w sekcji 4.
- Norma `docs/ZASADY-TRANSPORTU.md` przewiduje testy znaczenia (pkt. 9): zero komend po odbiorze, zero komend po TTL/timeout/zamknięciu/zmianie postaci, sukces bez echa, błąd gry bez retry, brak rollbacku po sukcesie, wyniki multipart/multicast, kolejność UNPAIR, ochrona szkicu, przerwanie przy awarii persist. Testy www (94 pliki) zawierają strażniki starego modelu tekstowego (`audit_ttl_react_texts`, `audit_voice_texts`, `ctrl_send_error`, `ctrl_discard` itd.) — przy zmianie semantyki będą wymagały świadomej aktualizacji z dowodem RED→GREEN, a nie „naprawienia" testów do nowego stanu bez dowodu.
- Zmiana semantyki www nie wymaga zmian formatu drutu ani dostosowań w dg/Mudlecie.

## 8. Ograniczenia tej analizy

1. Analiza statyczna; żadne zachowanie nie było odtwarzane dynamicznie w przeglądarce.
2. Nie pozyskano `avif_wasm.js` i dwóch plików `.wasm` www — żaden wniosek na nich nie polega.
3. Pozycje oznaczone NIE USTALONO (G, część I, N-komunikaty, V-przepływy UI, W-6.4/6.5/6.6-szczegóły/6.8, X-7.2/7.4) wymagają weryfikacji przy planowaniu portu; nie wolno traktować ich jako potwierdzonych ani jako wykluczonych.
4. Nie wykonano pełnego auditu www „od zera" — analiza sprawdzała www przede wszystkim wobec znanych ustaleń dg. Www może mieć dodatkowe defekty własne (np. w shimie GMCP/loaderze), których ta analiza nie szukała.
5. Testy www nie były uruchamiane; ocena ich pokrycia opiera się na nazwach i znanym przeznaczeniu.
