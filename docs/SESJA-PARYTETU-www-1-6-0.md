# Raport syntetycznej sesji parytetu ArkSzept WWW 1.6.0

Status: **OCZEKUJE na pełny przebieg 28/28**  
Zakres: jeden projekt Chromium w Playwright, prawdziwe rozszerzenie MV3 i oficjalny klient WWW z lokalnym symulatorem gry  
Plan wykonania: `docs/PLAN-CHROMIUM-www-1-6-0.md`

## 1. Identyfikacja przebiegu

| Pole | Wartość |
|---|---|
| Testowany HEAD: | `OCZEKUJE` |
| SHA-256 paczki: | `OCZEKUJE` |
| Wersja manifestu: | `1.5.18`, kandydat do 1.6.0 |
| Node: | `OCZEKUJE` |
| Playwright: | `@playwright/test 1.65.0` |
| Chromium: | `OCZEKUJE` |
| Konfiguracja: | jeden projekt Chromium, jeden worker |
| Klient — commit: | `4c0b7f19466ad5c0767179c4dbd3dee0ae69b911` |
| Klient — kompletność: | 105 plików, 13 645 300 B |
| Klient — SHA-256 manifestu: | `7637b6c0667d989373a99aede98aa73eadd4c630f4b6ca6e3f0409291fad76b6` |
| Hub: | `127.0.0.1:443`, bez kontaktu z produkcyjnym serwerem gry |
| Data pełnego przebiegu: | `OCZEKUJE` |
| Końcowe RC: | `OCZEKUJE` |
| Łączny wynik: | `OCZEKUJE na 28/28` |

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

Kolumna „Komendy” po zakończeniu zawiera rzeczywisty wynik TAP. Przed przebiegiem wszystkie pola pozostają jako `OCZEKUJE`; nie są traktowane jako zaliczone.

### P01

**Zakres:** parowanie w dwie strony i fingerprint

- Oczekiwane komendy: 1 + 1
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### P02

**Zakres:** odrzucenie przychodzącej oferty

- Oczekiwane komendy: 1
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### P03

**Zakres:** blokada drugiej oferty i anulowanie

- Oczekiwane komendy: 0 bez zmiany; anulowanie 0; nowa oferta +1
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### P04

**Zakres:** RESET_NOTIFY i zerwanie parowania

- Oczekiwane komendy: 1
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### T01

**Zakres:** jedna linia tekstu

- Oczekiwane komendy: 1; odbiór 0
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### T02

**Zakres:** timed text z TTL

- Oczekiwane komendy: 1; wygaśnięcie 0
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### T03

**Zakres:** multipart tekstu

- Oczekiwane komendy: N; odbiór 0
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### T04

**Zakres:** multicast do dwóch odbiorców

- Oczekiwane komendy: dokładnie 2; odbiory 0
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### H01

**Zakres:** WIPE historii

- Oczekiwane komendy: 1; odbiór 0
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### H02

**Zakres:** DELETE jednego wpisu

- Oczekiwane komendy: 1; odbiór 0
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### H03

**Zakres:** dwie reakcje

- Oczekiwane komendy: 1 + 1; odbiory 0
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### U01

**Zakres:** UNPAIR zaszyfrowany

- Oczekiwane komendy: 1; odbiór 0
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### U02

**Zakres:** UNPAIR lokalny

- Oczekiwane komendy: 0, także po czasie
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### V01

**Zakres:** VoS, podgląd, wysyłka i odtworzenie

- Oczekiwane komendy: N z wariantu; odbiór 0
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### V02

**Zakres:** uszkodzone audio

- Oczekiwane komendy: 0
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### V03

**Zakres:** anulowanie podglądu VoS

- Oczekiwane komendy: 0
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### I01

**Zakres:** IoS, końcowy podgląd, wysyłka i zoom

- Oczekiwane komendy: N <= 6; odbiór i zoom 0
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### I02

**Zakres:** uszkodzony obraz

- Oczekiwane komendy: 0
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### I03

**Zakres:** anulowanie podglądu IoS

- Oczekiwane komendy: 0
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### R01

**Zakres:** poprawny odbiór

- Oczekiwane komendy: 0
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### R02

**Zakres:** duplikat ramki

- Oczekiwane komendy: 0, jedna kopia
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### R03

**Zakres:** niekompletny multipart i timeout 120 s

- Oczekiwane komendy: 0
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### R04

**Zakres:** dwie zmiany epoki i stara ramka

- Oczekiwane komendy: 0
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### R05

**Zakres:** uszkodzony ładunek

- Oczekiwane komendy: 0 przed świadomą naprawą
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### K01

**Zakres:** IME i Enter

- Oczekiwane komendy: kompozycja 0; wysyłka 1
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### K02

**Zakres:** klawisze, fokus i bind

- Oczekiwane komendy: 0 poza końcową wysyłką 1
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### L01

**Zakres:** zmiana postaci podczas starej operacji

- Oczekiwane komendy: stara operacja 0
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

### L02

**Zakres:** przeładowanie podczas starej operacji

- Oczekiwane komendy: wznowienie 0; nowa operacja 1
- Komendy TAP: OCZEKUJE
- Wynik: OCZEKUJE

## 4. Bramki końcowe

| Kontrola | Wynik |
|---|---|
| Pełny zestaw Node 24 z końcowym RC | OCZEKUJE |
| Pełny zestaw Playwright 28/28 z końcowym RC | OCZEKUJE |
| Build i dwa deterministyczne ZIP-y | OCZEKUJE |
| Walidacja zawartości paczki i manifestu | OCZEKUJE |
| Zero komend zwrotnych przy odbiorze | OCZEKUJE |
| Zero komunikatów o dostarczeniu lub przeczytaniu | OCZEKUJE |
| Higiena repo i zgodność zdalnego drzewa | OCZEKUJE |
| Zielone wymagane CI na testowanym HEAD | OCZEKUJE |
| Osobna kontrola na żywo | OCZEKUJE |

## 5. Decyzja

**Wydanie 1.6.0 jest zablokowane.** Dokument może wskazać zaliczenie części syntetycznej dopiero po wpisaniu rzeczywistych wyników wszystkich 28 scenariuszy, identyfikacji paczki i końcowego RC. Nawet po 28/28 wydanie pozostaje zablokowane do zapisania wyniku krótkiej kontroli na żywo.
