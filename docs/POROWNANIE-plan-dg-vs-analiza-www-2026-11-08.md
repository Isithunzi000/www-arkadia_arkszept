# Porównanie: AUDYT + PLAN-NAPRAW (Dargoth) z analizą www vs Dargoth

Data: 2026-11-08
Dokument tymczasowy — do usunięcia po zakończeniu prac nad www w 100%.

## 1. Podstawa porównania

Porównano trzy źródła:

1. `AUDYT-UI-PROTOKOL-2026-11-06.md` — audyt kodu Dargoth (53 ustalenia), załącznik użytkownika; bajtowo identyczny z wersją w repo `arkadia-dargoth-arkszept` (sha256 `acb12b6900e73eac9c6416563f804b4a2347f2d21acb98aaf93e848ab9f15537`).
2. `PLAN-NAPRAW-AUDYT-2026-11-06.md` — plan napraw Dargoth z adnotacjami „Wykonano 2026-11-06/07/08" dla wszystkich 53 pozycji, decyzjami normatywnymi i wynikami bramek. Plan był wykonywany do 4.1.1; w repo dg został już usunięty zgodnie ze swoim cyklem życia (sekcja 9 planu).
3. `ANALIZA-www-vs-dargoth-2026-11-08.md` — własna analiza różnic www HEAD `6effc0be` vs dg HEAD `c0ed643` (4.1.1), oparta na dowodach file:line z kodu www.

Pytanie: czy audyt i plan zawierają coś innego, więcej lub różnego od wniosków analizy www vs dg.

## 2. Werdykt ogólny

- **Brak sprzeczności merytorycznych.** Wszystkie defekty www wykazane w analizie różnic mieszczą się w zakresie 53 pozycji audytu/planu, a norma transportu z planu jest zgodna z `docs/ZASADY-TRANSPORTU.md` użytym jako punkt odniesienia analizy.
- **Plan zawiera istotnie więcej niż analiza różnic** — z czterech powodów:
  1. Analiza www vs dg pokazywała **różnice na HEAD**; plan opisuje **pełny zakres defektów i sposób ich naprawy** w dg, w tym detale implementacyjne, których z samego diffu nie da się odczytać (nazwy funkcji, generacje, granice, testy znaczenia).
  2. Plan zawiera **decyzje normatywne** (sekcja 11) i doprecyzowania normy, które nie wynikają wprost z kodu (np. jedna własna oczekująca oferta PAIR, REJECT tylko jako świadoma odpowiedź, nic nie wysyłać przy błędzie persist).
  3. Audyt obejmował **cały plugin dg**, także obszary, których analiza www nie zweryfikowała (VoS/IoS szczegóły, klawiatura 6.4–6.7, kolekcje, dokumentacja). Część tych defektów może występować w www, ale analiza ich nie potwierdziła — były poza zakresem lub oznaczone jako NIE USTALONO.
  4. Plan niesie **metodologię dowodową** (testy behawioralne, kontrolowane Promise/zegar, liczenie komend, krytyczność K0/K1/K2, kolejność pakietów A–G) użyteczną bezpośrednio jako backlog portu.
- **Praktyczna konsekwencja:** plan z adnotacjami „Wykonano" jest lepszą listą kontrolną portu do www niż sama analiza różnic. Analiza różnic pozostaje ważna jako dowód stanu www i mapowanie priorytetów P1–P4.

## 3. Zgodności (plan potwierdza wnioski analizy)

| Obszar analizy www vs dg | Pozycje planu | Ocena |
|---|---|---|
| Wyścig `seal()`, brak kolejki/epok (defekt A) | 3.1, 3.2, 3.3 | zgodne; plan doprecyzowuje architekturę `CharacterOperation`, `operationQueue`, epoki reassembly |
| Model dostarczeń: echo→„dostarczono", timeout→failed (B–E) | 4.1–4.4, 7.4, sekcja 6 | zgodne; plan dodaje regułę „nie zgadywać echa" i zapis: brak echa nigdy nie jest błędem |
| UNPAIR bez rozdzielenia zdalny/lokalny (L) | 4.7, 6 (UI-v3) | zgodne |
| WIPE kasuje historię przed seal, REACTION optymistycznie (M) | 4.5, 4.8 | zgodne; plan dodaje kolejkę reakcji per wpis i wersjonowany toggle |
| `resolvePendingKey()` — kolizje form (I) | 3.10 | zgodne |
| Brak all-zero guard X25519 (F) | 3.4 | zgodne |
| `makeKeygen2` z fallbackiem do puli (F) | 3.5 | zgodne |
| `PENDING_OFFERS_CAP = 8` + pop przy REJECT (G) | 3.7 + decyzja 11.1 | zgodne co do różnicy; plan doprecyzowuje normę: **jedna** własna oczekująca oferta, kolejna po świadomym anulowaniu |
| Seal limit `Number.MAX_SAFE_INTEGER` (G) | 3.13 + decyzja 11.2 | zgodne; norma: countery `0..0xffffffff`, blokada kolejnego seal, świadome nowe parowanie |
| TTL zawijany `>>>0` (H) | 3.9 | zgodne |
| Częściowa walidacja `loadMachineSnapshot()` (J) | 3.11, 4.9 | zgodne |
| `charPrefix()` bez tokenu/generacji (K) | 3.2 (kontekst postaci), 7.1 | zgodne |
| `destroy()` bez rozstrzygania pendingSends (N) | 7.1 | zgodne; plan jest szerszy (rejestr wszystkich zasobów, generacja uruchomienia) |
| Klawiatura: IME, stopPropagation, Meta/Tab/Enter/Space (O) | 6.1, 6.2, 6.3 | zgodne |
| VoS: brak moduleSlot/recorderTimeout/resampleTo8k (P) | 5.4, 5.6, 5.8 | zgodne |
| IoS: brak limitów wejścia, metadanych, timeoutów, estymaty (P) | 5.9, 5.10, 5.11, 5.15 | zgodne |
| `ios_state.js`: podgląd/wersje/kopie bajtów (P) | 5.12, 5.13 | zgodne |
| Szkic, blokady przycisków (4.2 normy) | 4.2, 5.11 | zgodne z sekcją 4.2 analizy |

## 4. Co plan zawiera ponad analizę — nowe lub pełniejsze ustalenia

### 4.1. Doprecyzowania normy protokołu (najważniejsze dla portu)

1. **3.8 REJECT jest świadomą odpowiedzią, nie domyślną reakcją na błąd.** Nie wysyłać REJECT przy każdej niezgodności oferty; nie uznawać REJECT bez wcześniejszej nowej próby. Analiza www tego nie badała — **do weryfikacji w www**, czy i kiedy www wysyła PAIR_REJECT.
2. **4.3 Persist przed transportem, błąd persist = nic nie wysyłać.** Analiza odnotowała „błąd zapisu przerywa"; plan jest ostrzejszy: żadna ramka nie wychodzi, gdy zapis stanu się nie powiódł.
3. **4.4 Echo wyłącznie techniczne, nie zgadywać echa.** Sukces po przekazaniu komend transportowi; brak echa nie jest błędem; żadnych timerów dostarczenia.
4. **3.6 Dedup nie przerywa kandydatów.** `decodeAndDispatch()` po `sawDup` kontynuuje sprawdzanie pozostałych kandydatów zamiast kończyć dekodowanie. Analiza www nie weryfikowała tej ścieżki.
5. **Decyzje 11.1/11.2** (jedna oferta; twardy limit countera bez auto-rekey i bez zawijania) — norma do przeniesienia do www bez zmiany formatu drutu.
6. **Odbiór i TTL: zero komend zwrotnych** — wygaśnięcie TTL, odrzucenie, duplikat i błąd odszyfrowania nie mogą generować żadnej komendy gry. Analiza www nie badała ścieżek odbiorczych pod tym kątem.

### 4.2. Szczegóły implementacyjne napraw dg (instrukcja „jak", nie tylko „co")

- Model operacji: `CharacterOperation` z identyfikatorem akcji, kontaktem, postacią, epoką, nośnikiem, wersją szkicu, liniami i liczbą przekazanych; wynik `wyslano` / `wyslano-czesciowo` / `nie-wyslano`.
- Wersjonowanie obiektów UI: szkice, podpisy, podglądy, generacje wyboru pliku/audio; spóźnione wyniki są odrzucane, nie nadpisują nowszego stanu.
- Właściciele zasobów: rejestr Blob URL, workerów, AudioContext, timerów; idempotentne revoke/destroy; generacja uruchomienia pluginu przy destroy/reinit.
- VoS: `cutVoiceCap`, timeout `onstop` MediaRecordera, `resampleTo8k` (windowed-sinc, pomiar redukcji aliasu ≥65%), `moduleSlot`, `voiceMinimumSamples`, `voiceBitstreamComplete` jako walidator wyłącznie nadawczy.
- IoS: `estimateInnerLines` + odwrotny budżet base32, `readImageMetadata` (PNG/JPEG/GIF/WebP bez dekodowania pikseli), `runIosLadder` z limitami 32 MiB / 16 Mpx / 30 s rung / 15 s dekod, `exactArrayBuffer` (subarray), `readFileForCharacter` (obsługa `arrayBuffer()`), `releaseContactImageUrls` / `revokeImageUrl`, kontrola generacji workera AVIF z timeoutem i `terminate()`.
- Klawiatura/UI poza zakresem analizy: 6.4 Escape z warstwami przetwarzania, 6.5 zachowanie fokusu/karetki przy rerenderze (WeakMap, stabilne klucze), 6.6 klikalne elementy z semantyką przycisku, 6.7 pełne ARIA (alert/status/aria-modal/menu strzałki), 6.8 `normalizeComposerText` + `bearerCommandFor` (końcowe białe znaki, estymata linii).
- 7.2 Ostatnie emoji: twardy limit 16, LRU, deduplikacja, walidacja identyfikatorów z palety, przycięcie przy odczycie i zapisie.
- 7.3/7.4 Dokumentacja: codec_id 3 (700C) pozostaje znany i dekodowany; drabinka nadawcza wybiera wyłącznie 6/0/1/2; README/UI/WIRE/ARKSZEPT zgodne z normą transportu; PORT i PARITY z zakazem przenoszenia delivered/read/auto-send.

### 4.3. Metodologia i organizacja pracy

- Krytyczność K0/K1/K2 i zależności między pozycjami; kolejność pakietów A–G.
- Testy behawioralne zamiast wyłącznie tekstowych; kontrolowane Promise i zegar zamiast losowych opóźnień; dokładne liczenie komend i ich kolejności; zero komend przy odbiorze/TTL/destroy.
- Pełna macierz Chromium/Firefox/WebKit jednorazowo przed wydaniem; niestabilny test naprawiać, nie ponawiać w nieskończoność.
- Cykl życia dokumentu: plan usuwany po spełnieniu warunków zamknięcia; audyt i norma zostają. Zgodne z poleceniem tymczasowego przechowywania dokumentów dla www.

## 5. Różnice perspektywy i korekty do własnej analizy

1. **Zakres „NIE USTALONO" w analizie www jest po stronie www, nie dg.** Plan rozstrzyga stan dg dla wszystkich 53 pozycji; analiza www pozostawiła otwarte m.in. G (fallback deszyfracji), szkic UI, przepływy VoS/IoS UI, 6.4–6.6, 6.8, 7.2–7.4. Te pozycje należy zweryfikować w kodzie www przed portem — plan daje gotowe kryteria (kolumny Dowód/Zmiana/Regresja/Zakończenie).
2. **Bajtowa identyczność modułów wspólnych nie dowodzi obecności poprawek w www.** Poprawki dg często leżą w `wire.js`/panelu/adapterach, nie w identycznych modułach (`emoji.js`, `webm.js`, codec2). Przykład: limit ostatnich emoji (7.2) może dotyczyć kodu wspólnego lub panelu — w www wymaga osobnej weryfikacji mimo identycznego `emoji.js`.
3. **Czytać „Wykonano", nie tylko „Dowód".** Plan miejscami prostuje nadprecyzowania audytu (np. 5.14: `avifWorkerBootP` resetuje się po `onerror`, więc nie każdy błąd workera jest trwałą blokadą). Przy portowaniu wiążący jest końcowy stan opisany w „Wykonano" i norma, nie dosłowna treść zarzutu z audytu.
4. **Priorytety P1–P4 z analizy pozostają zgodne z K0/K1 planu.** P1 (krypto/wyścigi/countery) = 3.1–3.13; P2 (transport) = 4.1–4.10; P3 (izolacja/lifecycle) = 3.2, 7.1; P4 (media/UI) = 5.x, 6.x, 7.2–7.4. Plan dodaje kolejność wewnątrz priorytetów przez zależności (np. 7.1 K0 jako test końcowy, 6.8 po 4.1–4.4, 5.16 przed zmianami workerów).
5. **Brak rozbieżności co do drutu.** Obie analizy potwierdzają: format drutu bez zmian, decyzje 3.7/3.13 nie zmieniają pól; interoperacyjność www↔dg zachowana, różnice są semantyczne i bezpieczeństwowe.

## 6. Nowa lista kontrolna dla www (poza defektami już wykazanymi)

Poniższe pozycje planu **nie zostały potwierdzone ani wykluczone** w analizie www. Przy planowaniu portu każdą należy zweryfikować w kodzie www (obecność defektu), zamiast zakładać automatycznie:

| Pozycja planu | Temat | Status w analizie www |
|---|---|---|
| 3.6 | dedup kontynuuje kandydatów | nie badano |
| 3.8 | REJECT jako świadoma odpowiedź, nonce REJECT | nie badano |
| 4.3 | błąd persist = zero ramek | częściowo (odnotowano przerwanie, nie pełny kontrakt) |
| 4.4 | zero komend przy odbiorze/TTL/wygaśnięciu | nie badano ścieżek odbiorczych |
| 4.4 | „nie zgadywać echa" | nie badano |
| 5.1–5.3 | krótkie audio, cap PCM (`cutVoiceCap`) | nie badano |
| 5.5, 5.7 | podpis/wersje VoS, błędy kodeków/WASM | nie badano |
| 5.14, 5.16–5.18 | AVIF worker timeout, `exactArrayBuffer`, `arrayBuffer()`, pełne revoke | nie badano (AVIF WASM niepozyskany) |
| 6.4–6.6 | Escape warstwy, fokus/rerender, klikalne elementy | nie badano |
| 6.7 | pełne ARIA | częściowo (brak alert/live/invalid/describedby) |
| 6.8 | końcowe białe znaki, estymata linii | nie badano |
| 7.2 | limit 16 ostatnich emoji | nie badano |
| 7.3, 7.4 | zgodność dokumentacji www z kodem i normą | nie badano |

## 7. Rekomendacja organizacyjna portu (bez kodowania)

1. Przyjąć plan dg (53 pozycje z „Wykonano") jako backlog portu do www; analiza różnic dostarcza dowodów obecności defektów dla pozycji z sekcji 3, a sekcja 6 powyżej wymaga weryfikacji.
2. Normą docelową dla www uczynić `docs/ZASADY-TRANSPORTU.md` + decyzje 11.1/11.2 + doprecyzowania 3.8/4.3/4.4 — bez zmiany drutu.
3. Kolejność zgodna z zależnościami planu: A (TTL, storage, persist) → B (krypto/protokół) → C (transport/UI wysyłki) → D (klawiatura/dostępność) → E/F (VoS/IoS) → G (lifecycle/dokumentacja), z 7.1 jako wspólnym testem końcowym i jedną pełną macierzą przed wydaniem.
4. Każdą pozycję portować z lokalnym dowodem RED→GREEN i testami behawioralnymi wg sekcji 7 planu; bez przenoszenia statusów delivered/read/auto-send do www.
5. Po zakończeniu całości: usunąć tymczasowe dokumenty analityczne z repo www; norma i zaktualizowana dokumentacja produktu zostają.

## 8. Konwencja komunikatów commitów w tym repozytorium

`tests/commit_msg.test.mjs` uruchamia w CI strażnik opisu commita (ten sam zestaw reguł co w repo Dargoth). Wymogi: wyłącznie ASCII, pierwsza linia najwyżej 100 znaków, zakaz żargonu wewnętrznego (m.in. słowa: fala, red, green, hunt, lustro, interop, mirror, e2e, dg, www, harness, spec), zakaz numerów przebiegów, kodów etapów, identyfikatorów commitów i nazw camelCase. Reguła dotyczy całego opisu, także ciała. Przy commitach dokumentów analitycznych nie używać w opisie nazw skróconych klientów ani identyfikatorów technicznych; przykład poprawnego opisu: `docs: dodaje tymczasowe analizy porownawcze klientow`.

## 9. Ograniczenia

- Porównanie dotyczy dokumentów dg i analizy różnic; nie wykonano nowych odczytów kodu www dla pozycji z sekcji 6 — są one jawnie oznaczone jako nieweryfikowane.
- Plan opisuje naprawy dg zakończone przed 4.1.1; analiza www dotyczy HEAD `6effc0be`. Stan www może się zmienić — przed portem odświeżyć HEAD i powtórzyć weryfikację pozycji z sekcji 6.
- Trzy pliki www (AVIF WASM/JS) nie zostały pozyskane; wnioski o AVIF w www pozostają nierozstrzygnięte.
