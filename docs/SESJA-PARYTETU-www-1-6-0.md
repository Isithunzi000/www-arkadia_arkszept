# Raport syntetycznej sesji parytetu ArkSzept WWW 1.6.0

Status: **ZALICZONA — 28/28 w jednym pełnym przebiegu; kontrola na żywo pozostaje niewykonana**
Zakres: jeden projekt Chromium w Playwright, prawdziwe rozszerzenie MV3 i oficjalny klient WWW z lokalnym symulatorem gry  
Plan wykonania: `docs/PLAN-CHROMIUM-www-1-6-0.md`

## 1. Identyfikacja przebiegu

| Pole | Wartość |
|---|---|
| Testowany HEAD: | `0cd800a8b3387fb6488cb904b9985378940a74c7` |
| SHA-256 paczki: | `434d7f107adbfa7ebad9b52859e9d12b308605714979067cf9303184fd97655a` |
| Wersja manifestu: | `1.6.0` |
| Node: | `v24.22.2` |
| Playwright: | `@playwright/test 1.65.0` |
| Chromium: | `Chromium 151.0.7922.108 built on Debian GNU/Linux 12 (bookworm)` |
| Konfiguracja: | jeden projekt Chromium, jeden worker |
| Klient — commit: | `4c0b7f19466ad5c0767179c4dbd3dee0ae69b911` |
| Klient — kompletność: | 105 plików, 13 645 300 B |
| Klient — SHA-256 manifestu: | `7637b6c0667d989373a99aede98aa73eadd4c630f4b6ca6e3f0409291fad76b6` |
| Hub: | `127.0.0.1:443`, bez kontaktu z produkcyjnym serwerem gry |
| Data pełnego przebiegu: | `2026-11-14T22:02:04+01:00` |
| Końcowe RC: | `0` |
| Łączny wynik: | **28/28 ZALICZONYCH** |

## 2. Zasady dowodów

1. Wynik pochodzi wyłącznie z jednego pełnego przebiegu końcowego na wskazanym HEAD i paczce. Filtrowane uruchomienia są diagnostyczne.
2. Nie zastępuj nieudanego scenariusza wynikiem testu Node. Test Node potwierdza kontrakt kodu, ale nie integracji rozszerzenia z klientem.
3. Liczby komend pochodzą z TAP symulatora, nie z oczekiwań testu. Znak `N` w kolumnie oczekiwanej oznacza liczbę odczytaną z tej samej operacji i porównaną z TAP.
4. Dla odbioru poprawnego i błędnego wymagane jest zero komend zwrotnych oraz brak automatycznych ponowień.
5. „Wysłano” oznacza lokalne przekazanie komend transportowi. Nie wolno raportować dostarczenia, odszyfrowania ani przeczytania u odbiorcy jako potwierdzonego przez protokół.
6. Błąd środowiska, fixture, zależności, certyfikatu lub przerwany przebieg nie jest wynikiem produktu. Taki wynik nie zalicza scenariusza.
7. Syntetyczny wynik nie potwierdza produkcyjnego konta, serwera ani echa gry. Osobnym warunkiem wydania jest `docs/SESJA-LIVE-www-1-6-0.md`.
8. Nie wpisywać prawdziwych imion postaci, haseł, tokenów, prywatnych treści ani surowych zaszyfrowanych ramek.

## 3. Wyniki scenariuszy

Kolumna „Komendy TAP” zawiera rzeczywiste wyniki TAP. „Łącznie” obejmuje także parowanie przygotowawcze i powtórzenia ramek; operacja mierzona od lokalnego znacznika jest wyszczególniona osobno. Komendy `hubctl` są oznaczone jako sterujące i nie są komendami pluginu.

### P01

**Zakres:** parowanie w dwie strony i fingerprint

- Oczekiwane komendy: 1 + 1
- Komendy TAP: 2: oferta 1 + akceptacja 1
- Wynik: ZALICZONY

### P02

**Zakres:** odrzucenie przychodzącej oferty

- Oczekiwane komendy: oferta 1 + odrzucenie 1
- Komendy TAP: 2: oferta 1 + odrzucenie 1; brak kolejnych komend
- Wynik: ZALICZONY

### P03

**Zakres:** blokada drugiej oferty i anulowanie

- Oczekiwane komendy: 0 bez zmiany; anulowanie 0; nowa oferta +1
- Komendy TAP: 2: oferta początkowa 1 + nowa oferta 1; blokada 0, anulowanie 0
- Wynik: ZALICZONY

### P04

**Zakres:** RESET_NOTIFY i zerwanie parowania

- Oczekiwane komendy: 1
- Komendy TAP: 4 łącznie: parowanie 2 + kontrola rozjazdu 1 + RESET_NOTIFY 1; odpowiedź 0
- Wynik: ZALICZONY

### T01

**Zakres:** jedna linia tekstu

- Oczekiwane komendy: 1; odbiór 0
- Komendy TAP: 3 łącznie: parowanie 2 + operacja 1; odbiór 0
- Wynik: ZALICZONY

### T02

**Zakres:** timed text z TTL

- Oczekiwane komendy: 1; wygaśnięcie 0
- Komendy TAP: 3 łącznie: parowanie 2 + operacja 1; wygaśnięcie i odbiór 0
- Wynik: ZALICZONY

### T03

**Zakres:** multipart tekstu

- Oczekiwane komendy: N; odbiór 0
- Komendy TAP: 4 łącznie: parowanie 2 + N=2; odbiór 0
- Wynik: ZALICZONY

### T04

**Zakres:** multicast do dwóch odbiorców

- Oczekiwane komendy: dokładnie 2; odbiory 0
- Komendy TAP: 6 łącznie: parowanie 4 + multicast 2; oba odbiory 0
- Wynik: ZALICZONY

### H01

**Zakres:** WIPE historii

- Oczekiwane komendy: 1; odbiór 0
- Komendy TAP: 4 transportowe + 1 sterująca: parowanie 2 + wiadomość 1 + WIPE 1; odbiór 0
- Wynik: ZALICZONY

### H02

**Zakres:** DELETE jednego wpisu

- Oczekiwane komendy: 1; odbiór 0
- Komendy TAP: 6 łącznie: parowanie 2 + wiadomości 3 + DELETE 1; odbiór 0
- Wynik: ZALICZONY

### H03

**Zakres:** dwie reakcje

- Oczekiwane komendy: 1 + 1; odbiory 0
- Komendy TAP: 5 łącznie: parowanie 2 + wiadomość 1 + reakcje 2; odbiory 0
- Wynik: ZALICZONY

### U01

**Zakres:** UNPAIR zaszyfrowany

- Oczekiwane komendy: 1; odbiór 0
- Komendy TAP: 3 łącznie: parowanie 2 + UNPAIR 1; odpowiedź 0
- Wynik: ZALICZONY

### U02

**Zakres:** UNPAIR lokalny

- Oczekiwane komendy: 0, także po czasie
- Komendy TAP: 2 łącznie: parowanie 2; lokalny UNPAIR 0, także po czasie
- Wynik: ZALICZONY

### V01

**Zakres:** VoS, podgląd, wysyłka i odtworzenie

- Oczekiwane komendy: N z wariantu; odbiór 0
- Komendy TAP: 4 łącznie: parowanie 2 + N=2; odbiór 0
- Wynik: ZALICZONY

### V02

**Zakres:** uszkodzone audio

- Oczekiwane komendy: 0
- Komendy TAP: 2 łącznie: parowanie 2; uszkodzone audio 0
- Wynik: ZALICZONY

### V03

**Zakres:** anulowanie podglądu VoS

- Oczekiwane komendy: 0
- Komendy TAP: 2 łącznie: parowanie 2; anulowanie 0
- Wynik: ZALICZONY

### I01

**Zakres:** IoS, końcowy podgląd, wysyłka i zoom

- Oczekiwane komendy: N <= 6; odbiór i zoom 0
- Komendy TAP: 3 łącznie: parowanie 2 + N=1 <= 6; odbiór i zoom 0
- Wynik: ZALICZONY

### I02

**Zakres:** uszkodzony obraz

- Oczekiwane komendy: 0
- Komendy TAP: 2 łącznie: parowanie 2; uszkodzony obraz 0
- Wynik: ZALICZONY

### I03

**Zakres:** anulowanie podglądu IoS

- Oczekiwane komendy: 0
- Komendy TAP: 2 łącznie: parowanie 2; anulowanie 0
- Wynik: ZALICZONY

### R01

**Zakres:** poprawny odbiór

- Oczekiwane komendy: 0
- Komendy TAP: 3 łącznie: parowanie 2 + wiadomość 1; odpowiedź 0
- Wynik: ZALICZONY

### R02

**Zakres:** duplikat ramki

- Oczekiwane komendy: 0, jedna kopia
- Komendy TAP: 4 łącznie: parowanie 2 + oryginał 1 + duplikat 1; odpowiedź 0
- Wynik: ZALICZONY

### R03

**Zakres:** niekompletny multipart i timeout 120 s

- Oczekiwane komendy: 0
- Komendy TAP: 6 transportowe + 2 sterujące: parowanie 2 + oryginał N=2 + powtórzenia 2; odpowiedź 0
- Wynik: ZALICZONY

### R04

**Zakres:** dwie zmiany epoki i stara ramka

- Oczekiwane komendy: 0
- Komendy TAP: 10 łącznie: parowanie 2 + wiadomość 1 + dwa cykle rozłączenia i parowania 6 + stara ramka 1; odpowiedź 0
- Wynik: ZALICZONY

### R05

**Zakres:** uszkodzony ładunek

- Oczekiwane komendy: 0 przed świadomą naprawą
- Komendy TAP: 5 transportowe + 2 sterujące: parowanie 2 + oryginał 1 + zmieniona ramka 1 + świadoma naprawa 1; przed naprawą odpowiedź 0
- Wynik: ZALICZONY

### K01

**Zakres:** IME i Enter

- Oczekiwane komendy: kompozycja 0; wysyłka 1
- Komendy TAP: 3 łącznie: parowanie 2 + świadoma wysyłka 1; kompozycja 0
- Wynik: ZALICZONY

### K02

**Zakres:** klawisze, fokus i bind

- Oczekiwane komendy: 0 poza końcową wysyłką 1
- Komendy TAP: 3 łącznie: parowanie 2 + końcowa wysyłka 1; pozostałe klawisze 0
- Wynik: ZALICZONY

### L01

**Zakres:** zmiana postaci podczas starej operacji

- Oczekiwane komendy: stara operacja 0
- Komendy TAP: 2 transportowe (parowanie) + 1 sterująca; stara operacja 0
- Wynik: ZALICZONY

### L02

**Zakres:** przeładowanie podczas starej operacji

- Oczekiwane komendy: wznowienie 0; nowa operacja 1
- Komendy TAP: 3 łącznie: parowanie 2 + nowa operacja 1; wznowienie 0
- Wynik: ZALICZONY

## 4. Bramki końcowe

| Kontrola | Wynik |
|---|---|
| Pełny zestaw Node 24 z końcowym RC | ZALICZONY: 1230 testów, 1229 zaliczonych, 0 błędów, 1 pominięty, RC 0 |
| Pełny zestaw Playwright 28/28 z końcowym RC | ZALICZONY: 28/28, jeden przebieg, RC 0 |
| Build i dwa deterministyczne ZIP-y | ZALICZONE: `scripts/build.js`, RC 0; dwa ZIP-y bajtowo identyczne, SHA-256 `434d7f107adbfa7ebad9b52859e9d12b308605714979067cf9303184fd97655a` |
| Walidacja zawartości paczki i manifestu | ZALICZONA: 24 wpisy ZIP, manifest 1.6.0, zawartość zgodna bajtowo ze źródłami |
| Zero komend zwrotnych przy odbiorze | ZALICZONE we wszystkich scenariuszach odbioru; brak automatycznych odpowiedzi i ponowień |
| Zero komunikatów o dostarczeniu lub przeczytaniu | ZALICZONE: brak komunikatów o dostarczeniu lub przeczytaniu w pakiecie |
| Higiena repo i zgodność zdalnego drzewa | ZALICZONA dla testowanego HEAD `0cd800a8b3387fb6488cb904b9985378940a74c7`; 294 pliki kodu, testów, skryptów i dokumentów bez niezgodności w bazowym drzewie |
| Zielone wymagane CI na testowanym HEAD | ZALICZONE: Tests run `43373546454`, HEAD `0cd800a8b3387fb6488cb904b9985378940a74c7` |
| Osobna kontrola na żywo | OCZEKUJE — żadna z siedmiu kontroli nie została wykonana |

## 5. Decyzja

**Część syntetyczna jest zaliczona: 28/28, RC 0, na paczce 1.6.0 o wskazanym SHA-256.** Kontrola na żywo pozostaje niewykonana i żadna z jej siedmiu pozycji nie jest traktowana jako zaliczona. W bieżącej sesji użytkownik wydał bezpośrednie polecenie wykonania GitHub Release 1.6.0 mimo tego braku. Wydanie obejmuje wyłącznie repozytorium GitHub, bez marketplace i innych publikacji zewnętrznych.
