# Plan wyrownania pluginu ArkSzept miedzy klientami (2026-11-05)

Zatwierdzony plan fal. Zakres: klient silnika Dargoth (repo
arkadia-dargoth-arkszept) i rozszerzenie WWW (repo www-arkadia_arkszept).
Klient Mudlet poza zakresem. Po wykonaniu dokument jest usuwany
(konwencja: wykonane plany to smieci).

Stan zrodlowy: silnik v4.0.26 (HEAD a14fd8c6), rozszerzenie v1.5.16
(HEAD bcd8391b), testy 571/571 (HEAD ea09b7d9).

## Zasada nadrzedna

Pelne wyrownanie funkcjonalne 1:1 miedzy klientami przy zachowaniu
roznic architektury (silnik: index.ts monolityczny; rozszerzenie:
moduly arkszept_logic.js / arkszept_panel.js / main.js / ios.js /
audio.js). Kazda zmiana portowana z wydania silnika 4.0.27 po jego
publikacji.

## Fala A — silnik 4.0.27

Uzasadnienie: akcje kontrolne (usuniecie parowania, naprawa szyfrowania,
wyczyszczenie rozmowy, usuniecie wiadomosci 1:1, usuniecie nogi
multicastu) sa wysylane nośnikiem kontaktu (bearerOf), a bramki form
wymagaly sztywno formy szeptu — przy kontakcie na telepatii bramka
zablokowala akcje, ktora i tak pojechalaby po telepatii. Parowanie
pozostaje wymuszone szeptem (osoba na lokacji).

1. RED: rozszerzenie tests/test_ctrl_send_error.py o klase
   TestCtrlGateTransport (5 akcji bramkuje bearerOf, parowanie zostaje
   szeptem). Dowod RED lokalny: nowe testy padaja na kodzie 4.0.26.
2. GREEN: 5 zmian gateForms w index.ts (miejsca: doUnpairClick,
   doResetNotifyClick, runWipe, doDeleteRemote, mcDeleteLeg).
3. Bramka lokalna: python3 -m unittest discover -s tests -t .
   (310 -> 316 testow, calosc zielona).
4. Commit: fix + pieczec 4.0.27 w jednostce pracy:
   - index.ts: PLUGIN_VERSION 4.0.27,
   - plugin.json: version 4.0.27,
   - tests/test_docs_audit.py: 3 piny (:88, :171, :174),
   - tests/test_publication.py: pin (:61),
   - docs/ARKSZEPT-v2.md: naglowek + wpis w historii zmian,
   - przebudowa paczki (scripts/build_zip.py, deterministyczna),
   - tag v4.0.27, wydanie GitHub "ArkSzept v4.0.27" z paczka
     i suma SHA-256 w tresci.
5. Synchronizacja repo testow: re-vendor 6 plikow silnika, podniesienie
   DG_PINNED/DG_VERSION, commit zgodny z konwencja pinow.

## Fala B — rozszerzenie 1.5.17 (port ze wydanego silnika 4.0.27)

1. RED: nowy tests/ctrl_discard.test.mjs + rozszerzenie
   tests/ctrl_send_error.test.mjs o "reset"/"react" i asercje bramek.
   Dowod RED lokalny.
2. GREEN (port 1:1 ze zmian silnika v4.0.25 -> 4.0.27):
   - CTRL_ERROR_MSGS: dopelnienie o reset/react,
   - handleSendError: kasowanie oczekiwania na potwierdzenie w galeziach
     del-leg i catch-all + atrybucja po msgId,
   - lastSentRef.msgId w deleteRemote / mcDeleteLeg / wipe / sendReaction,
   - repair(): rejestracja echa + lastSentRef + nośnik kontaktu,
   - unpair(): msgId zamiast klucza "AAA", straz ramki, nośnik kontaktu,
   - 5 bramek gateForms zgodnych z transportem (jak w fali A).
   Commit: fix: atrybucja bledow akcji kontrolnych i kasowanie
   oczekiwania na potwierdzenie.
3. RED -> GREEN: status sukcesu po udanym usunieciu u odbiorcy
   (onDelivered mc-del-leg). Commit: fix: status sukcesu po udanym
   usunieciu u odbiorcy.
4. Synchronizacja komentarzy wire.js 1:1 z silnikiem + komentarz w
   arkszept_logic.js. Commit: docs: korekta komentarzy o
   identyfikatorach ramek kasowania.
5. Usuniecie wykonanego dokumentu PLAN.md wraz z testami czysto
   strazniczymi (tests/plan.test.mjs, tests/audit_w8_plan.test.mjs),
   przyciecie sekcji B w audit_ttl_react_texts / audit_voice_texts /
   audit_ios_texts, oczyszczenie 2 komentarzy w arkszept.js.
   Commit: usuniecie wykonanego dokumentu planu.
6. Pieczec 1.5.17: manifest.json (version + opis zgodny z silnikiem
   "Prywatne, szyfrowane szepty miedzy graczami (alias /arkszept)"),
   arkszept.js (naglowek :1, EXT_VERSION :10),
   tests/audit_publikacja.test.mjs (:31-32 RELEASE_VER + ZIP_NAME),
   scripts/build.js, scripts/make_release_zip.py (lista plikow),
   dowod determinizmu (podwojny build = identyczny SHA-256),
   pelna bramka lokalna (node --test tests/*.test.mjs pod node 24).
   Commit: release: ArkSzept v1.5.17, tag v1.5.17, wydanie GitHub
   "ArkSzept v1.5.17" z paczka i suma SHA-256.

## Fala B2 — synchronizacja repo testow

1. Re-vendor 21 plikow mirrora rozszerzenia, podniesienie
   WWW_ARKSZEPT_PINNED + FILE_SHA256. Commit zgodny z konwencja pinow.
2. Wyrownanie parzycienstwa: usuniecie 3 wpisow z listy dopuszczen
   silnika (napisy o niedoreczeniu reakcji / zadania naprawy /
   "Usunięto u"), usuniecie wire.js z listy dopuszczalnych rozjezd,
   usuniecie obu wpisow opisow z list dopuszczen i zamiana testu opisu
   na asercje rownosci. Commit: test: wyrownanie parzycienstwa po
   porcie rozszerzenia.
3. Wzmocnienie tests/arkszept-mc-delete-www.test.mjs o asercje sukcesu
   po ponowieniu. Commit: test: scenariusz kasowania multicast z
   asercja sukcesu po ponowieniu.
4. Lokalna bramka vitest na dotknietych plikach; pelne 571 potwierdza
   CI.

## Zasady wiazace podczas wykonania

- Dowod RED lokalny przed kazda zmiana; commit dopiero przy calej
  zielonej bramce lokalnej. CI nigdy nie jest srodowiskiem dowodu.
- Komunikaty commitow: wylacznie ASCII, bez zargonu wewnetrznego
  (straznicy commit-msg w kazdym repo).
- Bez publikacji poza GitHub: zadnych kontaktow z marketplace Dargoth
  ani innymi uslugami zewnetrznymi.
- Zera wulgaryzmow i danych wrazliwych w repozytoriach.
- Bez polecenia push --force; po bledzie 504 weryfikacja stanu przed
  ponowieniem.
