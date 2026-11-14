# Plan syntetycznej weryfikacji ArkSzept WWW 1.6.0 w Chromium

Data: 2026-11-12  
Status: zatwierdzony, w realizacji; dokument roboczy usuwany po przeniesieniu wyników końcowych.

## 1. Decyzja i warunek zakończenia

Przed wydaniem powstaje jeden deterministyczny zestaw Playwright obejmujący 28/28 scenariuszy z `docs/SESJA-PARYTETU-www-1-6-0.md`. Zestaw ma **jeden projekt Chromium**, jednego workera i jedno pełne uruchomienie końcowe. Nie powstaje macierz Chromium/Firefox/WebKit i nie jest uruchamiana pełna macierz scenariuszowa po każdym commicie.

Drugi, osobny warunek stanowi krótka kontrola na żywo z `docs/SESJA-LIVE-www-1-6-0.md`. Syntetyczny wynik nie obejmuje produkcyjnego konta, serwera gry ani rzeczywistego echa gry i nie może zastąpić tej kontroli.

Warunki zamknięcia części syntetycznej:

1. wszystkie identyfikatory P01–P04, T01–T04, H01–H03, U01–U02, V01–V03, I01–I03, R01–R05, K01–K02 i L01–L02 mają wynik ZALICZONY w jednym pełnym przebiegu;
2. raport zawiera rzeczywiste liczby komend, testowany HEAD, SHA-256 paczki, wersje narzędzi i identyfikatory klienta;
3. pełne testy Node, build, dwie identyczne paczki i kontrole higieny przechodzą na tym samym HEAD;
4. zdalne drzewo i CI są zgodne z testowanym stanem;
5. wydanie nadal czeka na zapisany wynik kontroli na żywo.

## 2. Przypięte źródła i wersje

| Element | Przypięty stan lub reguła |
|---|---|
| Runtime testów | Node 24 zgodnie z CI |
| Playwright | `@playwright/test` 1.65.0, wpis i blokada zależności |
| Symulator WebSocket | `ws` 8.22.2, wpis i blokada zależności |
| Przeglądarka lokalna | systemowy Chromium; w raporcie pełna wersja odczytana z binarium |
| Rozszerzenie | świeża deterministyczna paczka z bieżącego `src/arkadia_arkszept`, rozpakowana i ładowana jako MV3 unpacked |
| Klient WWW | `engines/www-arkadia-client` z `Isithunzi000/arkadia-dargoth-testy`, commit `4c0b7f19466ad5c0767179c4dbd3dee0ae69b911` |
| Klient — kompletność | 105 plików, 13 645 300 B; manifest zawiera 103 zasoby, README i manifest są metadanymi |
| Klient — manifest | SHA-256 `7637b6c0667d989373a99aede98aa73eadd4c630f4b6ca6e3f0409291fad76b6` |
| Klient — skrypt | `js/client.min.js`, SHA-256 `b224be65f7efc4bb33591ca5fd33fa3c09fcfbdc83618cec5c8096644e2667ad` |
| Klient — strona | `index.html`, SHA-256 `66feae940b86a424c9252ae6812302c0125de4371a1a7b2703c948be122794be` |

Repo testów pozostaje wyłącznie źródłem odczytu. Nie wolno go modyfikować ani kopiować 105 plików klienta do repo WWW. W CI osobny checkout jest przypięty do powyższego commita; lokalnie ścieżka jest przekazywana przez `ARKSZEPT_HOST_MIRROR`.

## 3. Architektura środowiska

1. Lokalny proces Node udostępnia statyczny, niezmodyfikowany klient i symulator MUD wyłącznie na `127.0.0.1:443`.
2. Certyfikat TLS jest generowany na czas przebiegu dla `arkadia.rpg.pl`; klucz i certyfikat pozostają poza repo i są usuwane przy sprzątaniu.
3. Chromium używa `launchPersistentContext`, `--load-extension`, `--disable-extensions-except` i `--host-resolver-rules` mapujących `arkadia.rpg.pl` oraz host aktualizacji na `127.0.0.1`.
4. Origin pozostaje `https://arkadia.rpg.pl`. Nie ma logowania do produkcji, produkcyjnych haseł, kontaktów z serwerem gry ani prawdziwych imion postaci.
5. Każdy gracz syntetyczny ma osobny kontekst i świeży profil. T04 używa trzech kontekstów. Profile, procesy huba i obsługiwane sockety są zamykane w `finally`.
6. Rozszerzenie jest budowane do tymczasowego ZIP-a przez istniejącą funkcję `build()` z `scripts/make_release_zip.py`, z wersją odczytaną z manifestu. Testowany katalog pochodzi z rozpakowania tego ZIP-a, nie z luźnych plików roboczych.
7. Symulator odtwarza potwierdzony handshake, `char.info`, `objects.*`, relay szeptu i telepatii, echo oraz błędy gry. TAP zapisuje rzeczywiste komendy tekstowe; surowe ramki szyfrowane nie trafiają do raportu ani repo.
8. Kontrola czasu wykorzystuje zegar Playwright. R03 nie czeka 120 sekund czasu ściennego. Pozostałe oczekiwania są warunkowe, z ograniczonymi timeoutami; losowe opóźnienia i ponawianie niestabilnych testów są zabronione.

## 4. Kontrakt przed implementacją

Strażnik Node ma odrzucić brak środowiska przed jego dodaniem, a po implementacji sprawdzać:

- dokładnie jeden projekt `chromium`, `workers: 1`, brak Firefox i WebKit;
- komplet 28 identyfikatorów i zakaz zastępowania scenariusza innym testem;
- przypięcie commita klienta oraz SHA-256 manifestu;
- weryfikację wszystkich wpisów manifestu według rozmiaru i SHA-256 przed startem przeglądarki;
- brak skopiowanego klienta w drzewie repo WWW;
- lokalny adres huba, mapowanie DNS i brak produkcyjnych poświadczeń;
- ładowanie rozpakowanej paczki MV3, nie atrap DOM ani jsdom;
- generowanie i usuwanie certyfikatu oraz profili poza repo;
- osobne polecenia `test` dla Node i `test:chromium` dla pełnego zestawu;
- raport maszynowy JSON i raport w dokumencie checklisty;
- manifest produkcyjny nadal w wersji 1.5.18 aż do commita wydania.

Testy środowiska nie mogą przechodzić przez samo pominięcie nieobecnego lustra. Przebieg `test:chromium` bez prawidłowego `ARKSZEPT_HOST_MIRROR` ma zakończyć się błędem konfiguracji, który nie jest RED produktu.

## 5. Przypadki i dowody

Licznik komend pochodzi z TAP symulatora i jest resetowany znacznikiem operacji. Liczba dotyczy komend gry wysłanych przez wskazanego gracza; GMCP logowania, konfiguracji i pingów nie jest wliczane do komend pluginu. Przy odbiorze obowiązuje porównanie TAP przed i po zdarzeniu oraz po kontrolowanym upływie czasu. „Wysłano” pozostaje wynikiem lokalnym zgodnie z `docs/ZASADY-TRANSPORTU.md`.

| Id | Realizacja i wymagany dowód |
|---|---|
| P01 | dwie strony, oferta i akceptacja przez UI; jedna komenda na akcję, zgodny fingerprint, weryfikacja bez drutu |
| P02 | przychodząca oferta, świadome odrzucenie; jedna komenda, brak sesji i późniejszych komend |
| P03 | druga oferta bez anulowania nie wychodzi; anulowanie lokalne 0; nowa świadoma oferta +1 |
| P04 | RESET_NOTIFY po kliknięciu, lokalny teardown, zero automatycznego parowania |
| T01 | jedna linia, status `wyslano`, identyczna treść u odbiorcy, zero komend zwrotnych |
| T02 | timed text z TTL 30 s, niezależne lokalne wygaśnięcia po kontrolowanym czasie, zero DELETE |
| T03 | co najmniej dwie linie z jednej akcji; `N` odczytane z operacji i TAP, jedna złożona wiadomość |
| T04 | trzy konteksty, dwie niezależne nogi, dokładnie dwie komendy, wyniki per odbiorca i zero komend zwrotnych |
| H01 | WIPE przez UI, jedna komenda, lokalny skutek bez cofania po braku echa, odbiór bez odpowiedzi |
| H02 | DELETE właściwego wpisu, jedna komenda, pozostała historia i reakcje bez zmian |
| H03 | dwie świadome reakcje, po jednej komendzie, poprawna zmiana u odbiorcy bez odpowiedzi |
| U01 | zaszyfrowany UNPAIR, persist przed transportem, teardown po przekazaniu, zero odpowiedzi odbiorcy |
| U02 | UNPAIR lokalny, zero ramek i zero komend również po kontrolowanym czasie |
| V01 | prawdziwy syntetyczny WAV, podgląd i odtworzenie, `N` z wariantu i TAP, dekod oraz odtworzenie u odbiorcy |
| V02 | uszkodzony plik audio, kontrolowany błąd, brak wysyłki i nieobsłużonych odrzuceń |
| V03 | anulowanie gotowego podglądu, zero komend, brak wpisu i cooldownu, zasoby sprzątnięte |
| I01 | prawdziwy syntetyczny PNG, końcowy podgląd, `N <= 6`, obraz i podpis u odbiorcy, zoom bez drutu |
| I02 | uszkodzony plik obrazu, kontrolowany błąd, zero komend i brak starego podglądu |
| I03 | anulowanie końcowego podglądu, zero komend, brak wpisu i cooldownu, zwolnienie zasobów |
| R01 | poprawna zaszyfrowana wiadomość z drugiej strony, jedna publikacja, zero komend zwrotnych |
| R02 | ponowienie tej samej komendy, jedna widoczna kopia, brak zmiany historii i zero komend |
| R03 | tylko pierwszy z co najmniej dwóch fragmentów; brak publikacji, zegar +120 s, sprzątnięcie bufora i zero komend |
| R04 | zapisana stara ramka, dwa kompletne re-parowania, odtworzenie po zmianie epok; brak publikacji i RESET_NOTIFY |
| R05 | jeden zmieniony znak ładunku bez zmiany długości; kontrolowany błąd, brak publikacji i zero komend przed świadomą naprawą |
| K01 | prawdziwe zdarzenia kompozycji przez CDP; Enter podczas IME 0, po `compositionend` świadoma wysyłka 1, treść bez utraty znaków |
| K02 | Shift+Enter, Tab, Enter, Space, modyfikatory, Escape, fokus i bind; zero komend poza końcową świadomą wysyłką |
| L01 | opóźnione przetwarzanie pliku, rzeczywista zmiana `char.info`, stara operacja nie publikuje nic w nowym kontekście i nie wysyła |
| L02 | przeładowanie podczas opóźnionego przetwarzania, zero wznowienia; nowa operacja ma jedną komendę i jedną instancję panelu |

Scenariusze są weryfikacją istniejącej normy, nie powodem do zmiany oczekiwań pod bieżący kod. Niepowodzenie produktu wymaga osobnego lokalnego RED na niezmienionym kodzie, poprawki i ponownego pełnego przebiegu właściwego pliku. Błąd fixture, zależności, certyfikatu, procesu albo timeout środowiska nie jest RED produktu.

## 6. Etapy i commity

1. **Dokumenty i kontrakt:** zaktualizować D4, sekcje 10 i 13 planu głównego, niniejszy plan, checklistę syntetyczną, checklistę na żywo i ich strażnik. RED strażnika przed zmianą dokumentów; GREEN po zmianie.
2. **Integracja postaci:** test `main_character_context.test.mjs` ma już udokumentowany RED na niezmienionym kodzie. Następnie poprawka adaptera, pełne testy Node, build i jeden commit z testem oraz odhaczeniem sekcji 14 planu głównego.
3. **Fundament środowiska:** zależności, konfiguracja jednego Chromium, weryfikator klienta, hub, przygotowanie paczki, adapter gracza, TAP i sprzątanie. Najpierw lokalny RED testu kontraktu na braku fundamentu; commit dopiero po pełnym zielonym właściwym zestawie.
4. **Grupy scenariuszy:** P01–P04; T01–T04; H01–H03 i U01–U02; V01–V03; I01–I03; R01–R05; K01–K02 i L01–L02. Małe commity tematyczne, bez łączenia całego środowiska w jeden commit. Przed każdym commitem pełny Node oraz pełny właściwy plik Playwright z końcowym RC; uruchomienia filtrowane są wyłącznie diagnostyczne.
5. **Raport końcowy:** jedno pełne uruchomienie 28/28, zapis wyników, HEAD i SHA paczki; pełne Node, build, dwa identyczne ZIP-y, walidacja zawartości, higiena i weryfikacja zdalnego drzewa.
6. **CI i kontrola na żywo:** zielone wymagane CI, potem przekazanie krótkiej checklisty użytkownikowi. Bez wydania przed jej wynikiem.

Commit zawiera test i poprawkę defektu razem z odhaczeniem właściwej pozycji. RED nigdy nie jest sprawdzany przez CI. Nie wolno publikować czerwonego commita, wykonywać force-push ani zmieniać repo testów. Opis commita przechodzi `validateCommitMsg` przed wysłaniem.

## 7. Raport i powtarzalność

Przebieg zapisuje poza repo szczegółowy JSON z wynikami, licznikami i błędami. Do repo trafia wyłącznie zanonimizowany raport w `docs/SESJA-PARYTETU-www-1-6-0.md`:

- testowany HEAD i SHA-256 testowanego ZIP-a;
- wersja manifestu, Node, Playwright i Chromium;
- commit klienta i SHA-256 jego manifestu;
- 28 wyników z rzeczywistymi liczbami komend;
- błędy środowiska oddzielone od defektów produktu;
- zero automatycznych komend zwrotnych i brak tekstów o dostarczeniu lub przeczytaniu;
- końcowe RC pełnego przebiegu, data i status.

Ponowne uruchomienie po przerwaniu najpierw odczytuje procesy, logi i znaczniki. Nie wolno ślepo ponawiać pełnego zestawu ani uruchamiać drugiego przed odczytaniem RC poprzedniego. Nowy przebieg używa nowych profili i nowego TAP-u; stare pliki wynikowe nie są traktowane jako dowód bieżącego HEAD.

## 8. Wydanie i sprzątanie

Po części syntetycznej następuje kontrola na żywo: P01, T01, V01, I01, R05, K01 i L02. Zalecany jest rzeczywisty Dargoth 4.1.1 jako klient pomocniczy przynajmniej dla parowania, tekstu, głosu i obrazu.

Dopiero po dwóch zapisanych wynikach wolno zmienić manifest na 1.6.0, zbudować oficjalny ZIP, utworzyć tag i GitHub Release. Marketplace pozostaje wyłączony bez osobnego polecenia. Po wydaniu dokumenty robocze są usuwane zgodnie z planem głównym, a wyniki pozostają w opisie wydania lub trwałej dokumentacji.

W bieżącej sesji użytkownik wydał bezpośrednie polecenie wykonania GitHub Release 1.6.0 przed kontrolą na żywo. Część syntetyczna ma zapisane 28/28, RC 0 i zweryfikowaną paczkę 1.6.0; kontrola na żywo nadal ma status OCZEKUJE i nie jest zastępowana wynikiem syntetycznym.
