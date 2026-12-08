# Krótka kontrola na żywo ArkSzept WWW 1.6.0

Status: OCZEKUJE  
Warunek wstępny: syntetyczny zestaw Playwright ma zapisane 28/28, a testowany HEAD i SHA-256 paczki są zgodne z `docs/SESJA-PARYTETU-www-1-6-0.md`.

## 1. Przygotowanie

1. Użyj tej samej rozpakowanej paczki MV3 i jednego świeżego profilu Chromium. Wyłącz inną kopię rozszerzenia.
2. Nie wpisuj prawdziwych imion postaci do tego dokumentu, zrzutów ani załączników.
3. Zaloguj się na konto testowe w oficjalnym kliencie WWW. Nie zapisuj w repo nazwy konta, imion postaci, haseł, kontaktów ani prywatnych treści.
4. Jako klienta pomocniczego użyj **Dargoth 4.1.1**. Parowanie, tekst, głos i obraz mają potwierdzić interoperacyjność między rzeczywistymi klientami.
5. Używaj wyłącznie syntetycznych treści, np. `TEST LIVE T01`. Przygotuj mały poprawny WAV i PNG.
6. Nie zmieniaj źródeł ani paczki w trakcie kontroli. Defekt oznacza wynik NIEZALICZONY, nowy cykl RED→GREEN, nową paczkę i ponowienie objętego zakresu.

| Pole | Wartość |
|---|---|
| Testowany HEAD: | `752c70ce30abf45ab0620773f2314df94655b65c` |
| SHA-256 paczki: | `434d7f107adbfa7ebad9b52859e9d12b308605714979067cf9303184fd97655a` |
| Chromium: | `Chromium 151.0.7922.108 built on Debian GNU/Linux 12 (bookworm)` |
| Dargoth: | 4.1.1 / potwierdzenie OCZEKUJE |
| Data: | OCZEKUJE |
| Operator: | OCZEKUJE |

## 2. Scenariusze

### P01

Sparuj WWW z Dargoth 4.1.1 przez interfejs. Obie strony pokazują zgodny fingerprint; wiadomość działa bez ujawniania treści na drucie.

Wynik: OCZEKUJE

### T01

Wyślij jedną linię z WWW i odbierz w Dargoth, potem jedną linię w przeciwną stronę. Treść i status lokalny są zgodne z normą; brak automatycznych odpowiedzi i oznaczeń dostarczenia.

Wynik: OCZEKUJE

### V01

Nagraj lub wczytaj krótkie audio, sprawdź podgląd, wyślij i odtwórz po drugiej stronie. Sprawdź także odbiór VoS z Dargoth.

Wynik: OCZEKUJE

### I01

Wczytaj obraz, sprawdź końcowy podgląd i podpis, wyślij, odbierz i powiększ. Sprawdź także odbiór IoS z Dargoth.

Wynik: OCZEKUJE

### R05

W kontrolowany sposób odtwórz wcześniej zapisaną syntetyczną ramkę ze zmienionym jednym znakiem ładunku. WWW nie publikuje treści i nie wysyła automatycznej odpowiedzi.

Wynik: OCZEKUJE

### K01

W polu wiadomości użyj prawdziwej kompozycji IME. Enter w trakcie kompozycji nie wysyła; po zakończeniu świadomy Enter wysyła dokładnie raz bez utraty znaków.

Wynik: OCZEKUJE

### L02

Rozpocznij przetwarzanie większego pliku i przeładuj stronę przed zakończeniem. Stara operacja nie wraca; nowa świadoma operacja działa raz, a panel nie jest zduplikowany.

Wynik: OCZEKUJE

## 3. Uwagi i decyzja

Błędy środowiska lub połączenia opisać osobno od defektów produktu, bez zgadywania przyczyny:  
`OCZEKUJE`

Zaobserwowane różnice względem Dargoth 4.1.1:  
`OCZEKUJE`

**Przed zapisaniem wyniku wszystkich siedmiu kontroli nie wolno wydać wersji 1.6.0.** Syntetyczny wynik 28/28 nie zastępuje kontroli na zywo. Po zaliczeniu obu części wolno przygotować manifest 1.6.0 i GitHub Release; publikacja marketplace wymaga osobnego polecenia.

W bieżącej sesji użytkownik wydał bezpośrednie polecenie wykonania GitHub Release 1.6.0 przed tą kontrolą. Jest to decyzja o wydaniu, a nie dowód wykonania kontroli: status pozostaje OCZEKUJE, wszystkie siedem wyników pozostaje niewykonanych, a pola HEAD i SHA-256 jedynie wskazują paczkę wydania.
