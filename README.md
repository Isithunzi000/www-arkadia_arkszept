# arkadia_arkszept

Rozszerzenie do przeglądarki (Chrome i Firefox): **szyfrowane szepty** między graczami dla oficjalnego
klienta [arkadia.rpg.pl](https://arkadia.rpg.pl). Serwer gry nie widzi
treści — klucze sesji ustalane są automatycznie przy parowaniu (X25519),
bez haseł do przepisywania; wystarczy porównać z rozmówcą kod
bezpieczeństwa poza grą. Drut w pełni zgodny z pluginem
[ArkSzept dla Dargotha](https://github.com/Isithunzi000/arkadia-dargoth-arkszept)
— obie wersje rozmawiają ze sobą wymiennie.

## Instalacja (Chrome)

1. Pobierz [arkadia_arkszept.zip](https://isithunzi000.github.io/www-arkadia_arkszept/arkadia_arkszept.zip)
2. Rozpakuj ZIP — powstanie folder `arkadia_arkszept`
3. Chrome: `chrome://extensions/` → włącz **Tryb deweloperski** → **Wczytaj rozpakowany** → wskaż folder `arkadia_arkszept`

## Aktualizacja (Chrome)

Rozszerzenie samo sprawdza dostępność nowej wersji i wyświetla powiadomienie.

1. Pobierz nowy [arkadia_arkszept.zip](https://isithunzi000.github.io/www-arkadia_arkszept/arkadia_arkszept.zip)
2. Rozpakuj do **tego samego folderu** `arkadia_arkszept` (nadpisz pliki)
3. Chrome: `chrome://extensions/` → kliknij **↺** na rozszerzeniu arkadia_arkszept

## Firefox

1. Wejdź na [listę wydań](https://github.com/Isithunzi000/www-arkadia_arkszept/releases/latest) (pobieranie wymaga konta na GitHubie z dostępem do tego repozytorium) i pobierz najnowszy plik `arkadia_arkszept_*.xpi`
2. Firefox: `about:addons` (Ctrl+Shift+A) → koło zębate ⚙ → **Zainstaluj dodatek z pliku…** → wskaż pobrany XPI
3. Zatwierdź instalację — dodatek jest podpisany, działa bez trybu dewelopera

Wymagania: **Firefox 128 lub nowszy**.

### Aktualizacja (Firefox)

Całkowicie automatyczna — co jakiś czas Firefox sprawdza `updates.json` na GitHub Pages i sam pobiera oraz instaluje nową wersję. Nic nie trzeba pobierać ani klikać; nową wersję widać na liście `about:addons`.

## Użycie

- Okno: alias `/arkszept`.
- Dodaj kontakt: imię, dopełniacz (forma „kogo", np. `bartka`) i celownik
  (forma „komu", np. `bartkowi`) — gra jest czuła na przypadek komendy,
  wtyczka nigdy nie zgaduje odmiany.
- Formy można później poprawić: menu ⋮ → **Edytuj kontakt** (np. po
  zmianie odmiany imienia przez MG) — bez utraty parowania.
- Opcjonalny nośnik: chip **Szept ▾** / **Telepatia ▾** w nagłówku otwiera
  menu wyboru nośnika. **Telepatia** wysyła `pomysl do` zamiast `szepnij`;
  echo gry służy wyłącznie technicznej korelacji i nie potwierdza
  dostarczenia ani przeczytania (odbiór telepatii działa zawsze). Telepatia:
  tekst max 2 linie na wiadomość (dłuższy = komunikat i odrzut przed
  wysyłką), tylko 1:1; parowanie zawsze szeptem (osoba na lokacji).
- **Sparuj** znajduje się w pasku parowania nad rozmową, a przy pustej
  historii także jako przycisk onboardingu. Rozmówca zobaczy ofertę
  parowania i może kliknąć **Akceptuj** albo **Odrzuć**.
- Porównajcie kod bezpieczeństwa (4×4 cyfry) bezpiecznym kanałem poza grą
  i kliknijcie **Zweryfikuj** — to potwierdza, że nikt nie podmienił kluczy.
- Piszcie — serwer gry widzi wyłącznie zaszyfrowane ramki.
- **Wyczyść rozmowę** czyści historię u Ciebie i u rozmówcy.
- **Usuń parowanie** rozłącza szyfrowanie; można sparować się ponownie
  w każdej chwili.
- Checkbox „Szyfruj szepty" przy kontakcie wyłącza szyfrowanie wychodzących
  (domyślnie włączony; ustawienie chwilowe, po restarcie klienta wraca
  włączone).
- Sparowanie przeżywa restart klienta — stan jest trzymany lokalnie.

## Znane ograniczenia

- Jawny (niezaszyfrowany) szept zaczynający się od sekwencji `123ABD`
  zostanie po stronie odbiorcy pominięty — ta sekwencja jest markerem
  ramek szyfrowanych, więc taka linia wygląda jak uszkodzony szyfrogram
  i nie trafia na ekran. Nie zaczynaj jawnych szeptów od `123ABD`.
  Ograniczenie wspólne z pluginem Dargotha — obie wersje używają tego
  samego markera.

## Licencje

Rozszerzenie: **AGPL-3.0** (plik `LICENSE`). Komponenty osób trzecich
(kodeki audio WASM): Codec2 na LGPL-2.1, libopus na BSD-3-Clause,
glue Emscripten na MIT — pełne atrybucje i teksty licencji w
`THIRD-PARTY-NOTICES.md` (plik trafia do paczki ZIP).

## Dla maintainera

Budowa różni się od pluginu Dargotha tym, że rozszerzenie to wiele
plików: `arkszept.js` to bootloader (shim drutu + checker aktualizacji),
reszta to moduły ESM ładowane przez niego (logika, panel, drut, kodeki
WASM w base64 — `web_accessible_resources` w `manifest.json`). Źródła
żyją w `src/arkadia_arkszept/` i są bajtowo identyczne z zawartością
najnowszego zipa w `releases/` (pilnują tego strażnicy publikacji
`tests/audit_publikacja.test.mjs` i `tests/release_files.test.mjs`).

Nowa wersja: edytuj źródła w `src/arkadia_arkszept/`, potem
`python3 scripts/make_release_zip.py src X.Y.Z` → **jeden commit** ze
zmianą w `src/` i nowym zipem w `releases/` → push. Workflow Pages sam
buduje `dist/` i `index.json` — odpala się wyłącznie przy zmianie
`releases/*.zip` (commity dotykające tylko `src/`, README czy skryptów
go nie ruszają). Build jest deterministyczny: te same źródła = identyczny
SHA-256 zipa. Rozszerzenie powiadamia graczy o nowej wersji samo,
przez `index.json` na Pages.

Testy: `npm test` (node:test, zero zależności produkcyjnych). Mirror
źródeł w repo testowym `arkadia-dargoth-testy` pinezkuje ten sam komplet
plików i wersję.
