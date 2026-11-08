# Porównanie: AUDYT + PLAN-NAPRAW (Dargoth) z analizą www vs Dargoth

Data: 2026-11-08 (korekta odwołań do pozycji: 2026-11-08, po ponownej weryfikacji nagłówków macierzy planu)
Dokument tymczasowy — do usunięcia po zakończeniu prac nad www w 100%.

## 1. Podstawa porównania

Porównano trzy źródła:

1. `AUDYT-UI-PROTOKOL-2026-11-06.md` — audyt kodu Dargoth (53 ustalenia), załącznik użytkownika; bajtowo identyczny z wersją w repo `arkadia-dargoth-arkszept` (sha256 `acb12b6900e73eac9c6416563f804b4a2347f2d21acb98aaf93e848ab9f15537`).
2. `PLAN-NAPRAW-AUDYT-2026-11-06.md` — plan napraw Dargoth z adnotacjami „Wykonano 2026-11-06/07/08" dla wszystkich 53 pozycji, decyzjami normatywnymi i wynikami bramek. Plan był wykonywany do 4.1.1; w repo dg został już usunięty zgodnie ze swoim cyklem życia (sekcja 9 planu).
3. `ANALIZA-www-vs-dargoth-2026-11-08.md` — własna analiza różnic www HEAD `6effc0be` vs dg HEAD `c0ed643` (4.1.1), oparta na dowodach file:line z kodu www. Numeracja pozycji audytu w tej analizie (ustalenia A–X) jest zgodna z nagłówkami macierzy planu i stanowi podstawę mapowań poniżej.

Pytanie: czy audyt i plan zawierają coś innego, więcej lub różnego od wniosków analizy www vs dg.

## 2. Werdykt ogólny

- **Brak sprzeczności merytorycznych.** Wszystkie defekty www wykazane w analizie różnic mieszczą się w zakresie 53 pozycji audytu/planu, a norma transportu z planu jest zgodna z `docs/ZASADY-TRANSPORTU.md` użytym jako punkt odniesienia analizy.
- **Plan zawiera istotnie więcej niż analiza różnic** — z czterech powodów:
  1. Analiza www vs dg pokazywała **różnice na HEAD**; plan opisuje **pełny zakres defektów i sposób ich naprawy** w dg, w tym detale implementacyjne, których z samego diffu nie da się odczytać (nazwy funkcji, generacje, granice, testy znaczenia).
  2. Plan zawiera **decyzje normatywne** (sekcja 11) i doprecyzowania normy, które nie wynikają wprost z kodu (np. jedna własna oczekująca oferta PAIR, błąd zapisu storage zatrzymuje operację przed transportem).
  3. Audyt obejmował **cały plugin dg**, także obszary, których analiza www nie zweryfikowała (część VoS/IoS, klawiatura 6.4–6.6, kolekcje, dokumentacja). Część tych defektów może występować w www, ale analiza ich nie potwierdziła — są oznaczone jako NIE USTALONO.
  4. Plan niesie **metodologię dowodową** (testy behawioralne, kontrolowane Promise/zegar, liczenie komend, krytyczność K0/K1/K2, kolejność pakietów A–G) użyteczną bezpośrednio jako backlog portu.
- **Praktyczna konsekwencja:** plan z adnotacjami „Wykonano" jest lepszą listą kontrolną portu do www niż sama analiza różnic. Analiza różnic pozostaje ważna jako dowód stanu www i mapowanie priorytetów P1–P4.

## 3. Zgodności (plan potwierdza wnioski analizy)

Mapowanie ustalenie analizy → pozycja planu dg (numeracja zweryfikowana z nagłówkami macierzy):

| Ustalenie analizy www vs dg | Pozycja planu | Ocena |
|---|---|---|
| A. Wyścig `Session2.seal()` | 3.1 | zgodne; plan doprecyzowuje kolejkę per sesja i epoki |
| B. Wyścigi `Session2.open()` | 3.2 | zgodne |
| C. Wyścigi `clickAccept()`/`rxAccept()` | 3.3 | zgodne; plan dodaje persist kandydata przed rekey |
| D. Reassembly bez epok sesji | 3.4 | zgodne; klucz `owner:epoch:bearer` + `clearWhere()` |
| E. Kolizje kontrolnego echa i stałego „AAA" | 3.5 | zgodne; kubełki per operacja, pełny payload, selektywny discard |
| G. Fallback deszyfracji na dup — NIE USTALONO w www | 3.6 | plan: po `sawDup` kontynuować kandydatów, nie przerywać dekodowania |
| P. PAIR_REJECT i wiele ofert (`PENDING_OFFERS_CAP = 8`, pop) | 3.7 + decyzja 11.1 | zgodne co do różnicy; norma: jedna własna oczekująca oferta, świadome anulowanie |
| Sekcja 3 pkt 9: UNPAIR z teardown mimo nieudanego seal | 3.8 | zgodne; kolejność seal → persist → wysyłka → lokalne usunięcie + osobna operacja lokalna |
| Q. Entropia: pula zastępcza i jej wyścigi | 3.9 | zgodne; klucze wyłącznie z CSPRNG, snapshot puli walidowany |
| R. Brak odrzucenia all-zero X25519 | 3.10 | zgodne |
| S. Niedostateczna walidacja snapshotów | 3.11 | zgodne; atomowe odrzucenie uszkodzonych wpisów |
| T. TTL w konstruktorze może się zawinąć | 3.12 | zgodne; zakres 1..3600 odrzucany przed złożeniem ramki |
| U. DELETE/REACTION węższe niż counter sesji | 3.13 + decyzja 11.2 | zgodne; `MAX_SEND_COUNTER = 0xffffffff`, blokada przed szyfrowaniem |
| F. Pending rejestrowane po transporcie | 4.1 | zgodne; rejestracja przed transportem |
| I. Brak wspólnego blokowania wysyłek i utrata szkicu | 4.2 | zgodne (mechanizm); szczegóły szkicu UI w www nierozstrzygnięte |
| H. Częściowa awaria multipart jako „Nie wysłano" | 4.3 | zgodne; wynik `wyslano-czesciowo`, zatrzymanie po błędzie, szkic |
| Sekcja 3 pkt 10: multicast — wyniki nóg `pending/delivered/failed` | 4.4 | zgodne; niezależne nogi, wyniki lokalne per noga |
| J. Kolizje form w `resolvePendingKey()` | 4.5 | zgodne; rozstrzyganie wyłącznie jednoznacznych trafień |
| K. Lokalne `{ok:false}` nie domyka kontrolek | 4.6 | zgodne; discard echa i domknięcie operacji przy błędzie lokalnym |
| L. WIPE kasuje historię bez rollbacku | 4.7 | zgodne; atomowa transakcja WIPE |
| M. REACTION zostaje lokalnie mimo niepowodzenia | 4.8 | zgodne; kolejka per wpis + wersjonowany toggle |
| N. Zapis kontaktów i ustawień połyka błędy | 4.9 | zgodne (struktura); błąd zapisu = stop przed transportem, komunikat |
| O. Dynamiczny prefiks postaci | 4.10 | zgodne; `character_context.js`: token per operacja, generacje |
| Sekcja 3 pkt 1–5: model „dostarczono", echo, timeout = failed | 3.5, 4.1–4.4 + norma i 7.4 | zgodne; plan i norma usuwają delivered/read/timeout z modelu produktu |
| V. VoS: brak walidacji bitstreamu | 5.4 | zgodne; `voiceMinimumSamples`, `voiceBitstreamComplete` (walidator nadawczy) |
| V. VoS: aliasing mikrofonu — szczegół nierozstrzygnięty w www | 5.6 | plan: `resampleTo8k` windowed-sinc, pomiar redukcji aliasu ≥65% |
| V. VoS: brak `recorderTimeoutMs` | 5.7 | zgodne; timeout `onstop` MediaRecordera |
| V. VoS: brak `moduleSlot` | 5.8 | zgodne; pojedyncza inicjalizacja WASM z anulowaniem |
| V. IoS: estymatory i budżet | 5.9 | zgodne; `estimateInnerLines` + odwrotny budżet base32 |
| V. IoS: limity wejścia i timeouty drabinki | 5.10 | zgodne; 32 MiB / 16 Mpx / 30 s rung / 15 s dekod |
| V. IoS: `canSend()` bez aktualności/kompletności | 5.11 | zgodne; `iosSendOperation`/`iosSendDisabled` |
| V. IoS: podgląd bez walidacji/rewizji | 5.12 | zgodne w silniku; `iosPreviewUrl` rekord z właścicielem; przepływy UI nierozstrzygnięte |
| V. IoS: skutki starych generacji | 5.13 | zgodne w silniku; `iosOperationCurrent`; przepływy UI nierozstrzygnięte |
| V. IoS: pełny dekod przed downscalem | 5.15 | zgodne; `readImageMetadata` przed alokacjami, resize z fallbackiem |
| W. 6.1 IME, 6.2 propagacja binda, 6.3 klawisze zarezerwowane/Meta | 6.1, 6.2, 6.3 | zgodne |
| W. 6.7 braki ARIA błędów/statusów | 6.7 | zgodne; pełny zakres planu szerszy (menu, dialogi, aria-busy) |
| X. 7.1 `destroy()` bez rozstrzygania pendingSends | 7.1 | zgodne strukturalnie; plan szerszy: rejestr zasobów, generacja uruchomienia |
| X. 7.3 kodek 700C — sprzeczność dokumentacji | 7.3 | zgodne; odbiór ID 3 działa, drabinka nadawcza wybiera 6/0/1/2 |

## 4. Co plan zawiera ponad analizę — nowe lub pełniejsze ustalenia

### 4.1. Doprecyzowania normy protokołu (najważniejsze dla portu)

1. **3.7 + decyzja 11.1: jedna własna oczekująca oferta parowania.** Druga oferta wymaga świadomego anulowania pierwszej; PAIR_REJECT dotyczy zawsze jedynej oferty; bez automatycznego anulowania i ponowień; anulowanie nie wysyła komendy; snapshot z wieloma ofertami jest odrzucany. Format ramki 0x05 bez zmian.
2. **4.9: błąd zapisu storage zatrzymuje operację.** Zapis przed transportem; nieudany zapis = operacja nie wychodzi do gry i nie jest pokazywana jako sukces; komunikat lokalny zamiast cichego `false`.
3. **3.5 + norma: echo wyłącznie techniczne.** Korelacja po pełnym payload + odbiorca + nośnik + aktualność epoki, wymóg dokładnie jednego kandydata; brak echa nigdy nie jest błędem ani warunkiem sukcesu; żadnych timerów dostarczenia zmieniających wynik.
4. **3.6: dedup nie przerywa kandydatów.** `decodeAndDispatch()` po `sawDup` kontynuuje sprawdzanie pozostałych kandydatów zamiast kończyć dekodowanie. Www: NIE USTALONO.
5. **Decyzja 11.2: twardy limit countera.** Countery `0..0xffffffff`, blokada kolejnego seal przed szyfrowaniem/persist/transportem, świadome nowe parowanie resetuje liczniki nowej epoki; bez auto-rekey i zawijania. Zwykłe ponowne zalogowanie nie resetuje countera (stan z persist).
6. **Norma: odbiór i TTL bez komend zwrotnych.** Wygaśnięcie TTL, odrzucenie, duplikat i błąd odszyfrowania nie mogą generować żadnej komendy gry (norma + testy znaczenia). Analiza www potwierdziła brak komend na ścieżkach odbiorczych, ale pełne testy znaczenia www wymagają dopisania przy porcie.

### 4.2. Szczegóły implementacyjne napraw dg (instrukcja „jak", nie tylko „co")

- Model operacji: `CharacterOperation` z identyfikatorem akcji, kontaktem, postacią, epoką, nośnikiem, wersją szkicu, liniami i liczbą przekazanych; wynik `wyslano` / `wyslano-czesciowo` / `nie-wyslano`.
- Wersjonowanie obiektów UI: szkice, podpisy, podglądy, generacje wyboru pliku/audio; spóźnione wyniki są odrzucane, nie nadpisują nowszego stanu.
- Właściciele zasobów: rejestr Blob URL, workerów, AudioContext, timerów; idempotentne revoke/destroy; generacja uruchomienia pluginu przy destroy/reinit.
- VoS: `cutVoiceCap` (5.3), timeout `onstop` MediaRecordera (5.7), `resampleTo8k` windowed-sinc z pomiarem redukcji aliasu ≥65% (5.6), `moduleSlot` (5.8), `voiceMinimumSamples`/`voiceBitstreamComplete` (5.4), generacja operacji pliku VoS wspólna z `vosAbort()` (5.1, 6.4).
- IoS: `estimateInnerLines` + odwrotny budżet base32 (5.9), `readImageMetadata` — PNG/JPEG/GIF/WebP bez dekodowania pikseli (5.15), `runIosLadder` z limitami (5.10), `exactArrayBuffer` dla subarray (5.16), `readFileForCharacter` z obsługą `arrayBuffer()` (5.17), `releaseContactImageUrls`/`revokeImageUrl` (5.18), generacja workera AVIF z timeoutem i `terminate()` (5.14).
- Klawiatura/UI poza zakresem analizy: 6.4 Escape z warstwami przetwarzania, 6.5 zachowanie fokusu/karetki przy rerenderze (WeakMap, stabilne klucze), 6.6 klikalne elementy z semantyką przycisku, 6.7 pełne ARIA (alert/status/aria-modal/menu strzałki), 6.8 `normalizeComposerText` + `bearerCommandFor` (końcowe białe znaki, wspólna estymata linii).
- 7.2 Ostatnie emoji: twardy limit 16, LRU, deduplikacja, walidacja identyfikatorów z palety, przycięcie przy odczycie i zapisie.
- 7.3/7.4 Dokumentacja: codec_id 3 (700C) pozostaje znany i dekodowany; drabinka nadawcza wybiera wyłącznie 6/0/1/2; README/UI/WIRE/ARKSZEPT zgodne z normą transportu; PORT i PARITY z zakazem przenoszenia delivered/read/auto-send.

### 4.3. Metodologia i organizacja pracy

- Krytyczność K0/K1/K2 i zależności między pozycjami; kolejność pakietów A–G (sekcja 7 poniżej).
- Testy behawioralne zamiast wyłącznie tekstowych; kontrolowane Promise i zegar zamiast losowych opóźnień; dokładne liczenie komend i ich kolejności; zero komend przy odbiorze/TTL/destroy.
- Pełna macierz przeglądarkowa jednorazowo przed wydaniem (w dg: Chromium/Firefox/WebKit); niestabilny test naprawiać, nie ponawiać w nieskończoność.
- Cykl życia dokumentu: plan usuwany po spełnieniu warunków zamknięcia; audyt i norma zostają. Zgodne z poleceniem tymczasowego przechowywania dokumentów dla www.

## 5. Różnice perspektywy i korekty do własnej analizy

1. **Zakres „NIE USTALONO" w analizie www jest po stronie www, nie dg.** Plan rozstrzyga stan dg dla wszystkich 53 pozycji; analiza www pozostawiła otwarte pozycje wymienione w sekcji 6. Należy je zweryfikować w kodzie www przed portem — plan daje gotowe kryteria (Dowód/Zmiana/Regresja/Zakończenie).
2. **Bajtowa identyczność modułów wspólnych nie dowodzi obecności poprawek w www.** Poprawki dg często leżą w logice/panelu/adapterach, nie w identycznych modułach (`emoji.js`, `webm.js`, codec2). Przykład: limit ostatnich emoji (7.2) wymaga w www osobnej weryfikacji mimo identycznego `emoji.js`.
3. **Czytać „Wykonano", nie tylko „Dowód".** Plan miejscami prostuje nadprecyzowania audytu (np. 5.14: `avifWorkerBootP` resetuje się po `onerror`, więc nie każdy błąd workera jest trwałą blokadą). Przy portowaniu wiążący jest końcowy stan opisany w „Wykonano" i norma, nie dosłowna treść zarzutu z audytu.
4. **Priorytety P1–P4 z analizy pozostają zgodne z wagami planu.** P1 (krypto/wyścigi/countery) = 3.1–3.13; P2 (transport) = 4.1–4.10 i 3.5, 3.7, 3.8; P3 (izolacja/lifecycle) = 4.10, 3.4, 7.1, 4.9; P4 (media/UI) = 5.x, 6.x, 7.2–7.4. Plan dodaje kolejność wewnątrz priorytetów przez zależności (np. 7.1 jako wspólny test końcowy, 6.8 w pakiecie C po transporcie, 5.16 przed zmianami workerów).
5. **Brak rozbieżności co do drutu.** Obie analizy potwierdzają: format drutu bez zmian, decyzje 3.7/3.13 nie zmieniają pól; interoperacyjność www↔dg zachowana, różnice są semantyczne i bezpieczeństwowe.

## 6. Lista pozycji nierozstrzygniętych w www (do etapu weryfikacji)

Poniższe pozycje planu **nie zostały potwierdzone ani wykluczone** w analizie www. Przed portem każdą należy zweryfikować w kodzie www (obecność defektu), zamiast zakładać automatycznie:

| Pozycja planu | Temat | Status w analizie www |
|---|---|---|
| 3.6 | fallback deszyfracji przerywany na dup | NIE USTALONO |
| 4.2 | szczegóły szkicu/fokusu przy kończeniu wysyłki | mechanizm potwierdzony; szkic NIE USTALONO |
| 4.9 | pełna macierz komunikatów sukcesu przy awarii storage | struktura potwierdzona; komunikaty NIE USTALONO |
| 5.1–5.3 | stare przetwarzanie pliku audio, globalny podgląd, cap PCM mikrofonu | NIE USTALONO (przepływy UI) |
| 5.5 | utrata fokusu podpisu VoS | NIE USTALONO |
| 5.6 | szczegół resamplingu mikrofonu w www | NIE USTALONO (funkcja może być wspólna) |
| 5.12–5.13 | przepływy Blob URL i generacji IoS w UI | silnik potwierdzony; przepływy NIE USTALONO |
| 5.14 | AVIF worker: timeout, generacje, teardown | NIE USTALONO (plik `avif_wasm.js` niepozyskany) |
| 5.16 | `exactArrayBuffer` dla subarray | NIE USTALONO |
| 5.17 | obsługa odrzuceń `arrayBuffer()` | NIE USTALONO |
| 5.18 | pełne revoke Blob URL | NIE USTALONO |
| 6.4 | Escape dla stanów przetwarzania | NIE USTALONO |
| 6.5 | utrata fokusu/zaznaczenia przy rerenderach | NIE USTALONO |
| 6.6 | klikalne elementy bez semantyki klawiatury | NIE USTALONO wyczerpująco |
| 6.8 | końcowe białe znaki w guardzie telepatii | NIE USTALONO |
| 7.2 | limit ostatnich emoji | NIE USTALONO |
| 7.4 | zgodność README www z aktualnym UI i normą | NIE USTALONO |

## 7. Rekomendacja organizacyjna portu (bez kodowania)

1. Przyjąć plan dg (53 pozycje z „Wykonano") jako backlog portu do www; analiza różnic dostarcza dowodów obecności defektów dla pozycji z sekcji 3, a sekcja 6 wymaga weryfikacji.
2. Normą docelową dla www uczynić `docs/ZASADY-TRANSPORTU.md` + decyzje 11.1/11.2 + doprecyzowania z sekcji 4.1 — bez zmiany drutu.
3. Kolejność pakietów dokładnie jak w planie dg (zależności zweryfikowane wykonaniem): **A** = 3.9, 3.10, 3.11, 4.9, 4.10 (bezpieczny persist, CSPRNG, przestrzeń postaci) → **B** = 3.1–3.6, 3.12–3.13 (atomowość sesji, epoki, deszyfracja, TTL) → **C** = 3.7–3.8, 4.1–4.8, 6.8 (wynik operacji, szkice, multicast, WIPE/DELETE/REACTION/UNPAIR) → **D** = 6.1–6.7, 7.1, 7.2 (klawiatura, fokus, dostępność, lifecycle) → **E** = 5.1–5.8 (VoS) → **F** = 5.9–5.18 (IoS) → **G** = 7.3, 7.4 i korekty dokumentacji normatywnej. Pakiety E i F można wykonywać po C niezależnie od D; nie wolno przenosić wspólnych zmian transportu do rozbieżnych implementacji mediów.
4. Każdą pozycję portować z lokalnym dowodem RED→GREEN i testami behawioralnymi wg sekcji 7 planu dg; bez przenoszenia statusów delivered/read/auto-send do www.
5. Po zakończeniu całości: usunąć tymczasowe dokumenty analityczne z repo www; norma i zaktualizowana dokumentacja produktu zostają.

## 8. Konwencja komunikatów commitów w tym repozytorium

`tests/commit_msg.test.mjs` uruchamia w CI strażnik opisu commita (ten sam zestaw reguł co w repo Dargoth). Wymogi: wyłącznie ASCII, pierwsza linia najwyżej 100 znaków, zakaz żargonu wewnętrznego (m.in. słowa: fala, red, green, hunt, lustro, interop, mirror, e2e, dg, www, harness, spec), zakaz numerów przebiegów, kodów etapów, identyfikatorów commitów i nazw camelCase. Reguła dotyczy całego opisu, także ciała. Przy commitach dokumentów analitycznych nie używać w opisie nazw skróconych klientów ani identyfikatorów technicznych; przykład poprawnego opisu: `docs: dodaje tymczasowe analizy porownawcze klientow`.

## 9. Ograniczenia

- Porównanie dotyczy dokumentów dg i analizy różnic; nie wykonano nowych odczytów kodu www dla pozycji z sekcji 6 — są one jawnie oznaczone jako nieweryfikowane.
- Plan opisuje naprawy dg zakończone przed 4.1.1; analiza www dotyczy HEAD `6effc0be`. Stan www może się zmienić — przed portem odświeżyć HEAD i powtórzyć weryfikację pozycji z sekcji 6.
- Trzy pliki www (AVIF WASM/JS) nie zostały pozyskane; wnioski o AVIF w www pozostają nierozstrzygnięte.
