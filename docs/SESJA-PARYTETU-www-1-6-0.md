# Kontrolowana sesja parytetu ArkSzept WWW przed wydaniem 1.6.0

Status: OCZEKUJE  
Zakres: 28 scenariuszy w rzeczywistym kliencie WWW  
Testowany commit: commit `fcdecb83509a3d1d1d44379ea36dc5c0e91400b7`  
Paczka: `releases/arkadia_arkszept_1_5_18.zip`  
SHA-256 paczki: `145cb56b521591cbca9a5969ced9d91fc31696c85ace9187dbf93517f3942f2f`  
Wersja w manifeście paczki: `1.5.18` — kandydat do wydania 1.6.0, nie wydanie 1.6.0

## 1. Warunek wydania i zasady dowodów

Przed zapisaniem w repo wyniku całej sesji nie wolno wydać wersji 1.6.0. Status `ZALICZONA` wolno ustawić dopiero wtedy, gdy wszystkie 28 scenariuszy ma wynik `ZALICZONY`, rzeczywiste liczby komend są wpisane, a żaden defekt nie pozostaje otwarty.

1. Sesję wykonuje użytkownik w rzeczywistym kliencie WWW, z udziałem gry i co najmniej jednego klienta pomocniczego. Scenariusz T04 wymaga dwóch odbiorców pomocniczych.
2. Nie zastępuj nieudanego scenariusza wynikiem testu Node. Test Node potwierdza kontrakt kodu, ale nie potwierdza działania rozszerzenia w przeglądarce ani integracji z hostem.
3. Nie wpisuj prawdziwych imion postaci do tego dokumentu, zrzutów ekranu, załączonych logów, opisów commitów ani wydania. W zapisach używaj wyłącznie oznaczeń `WWW`, `A` i `B`.
4. Treści testowe mają być syntetyczne, np. `TEST T01`, `TEST R02`. Nie używaj prywatnych wiadomości, haseł, tokenów, adresów ani prawdziwych danych kontaktów.
5. Nie zmieniaj źródeł ani paczki w trakcie sesji. Jeśli scenariusz ujawni defekt, zapisz wynik `NIEZALICZONY`, objętość i rzeczywiste liczby komend. Poprawka wymaga osobnego cyklu RED→GREEN, nowego commita, nowej paczki i ponownej sesji objętej zmianą.
6. Wynik `NIE WYKONANO` nie jest wynikiem zaliczonym. Brak możliwości wykonania scenariusza należy opisać bez zgadywania przyczyny.
7. W każdym scenariuszu zapisz rzeczywistą liczbę komend WWW. Wpisy `N` oznaczają liczbę linii pokazaną przez podgląd albo wynik tej samej operacji; nie wolno jej zgadywać.
8. „Wysłano” jest wyłącznie lokalnym wynikiem przekazania komend transportowi. Przez całą sesję interfejs nie może pokazywać tekstów ani ikon oznaczających dostarczenie do odbiorcy, otwarcie, odszyfrowanie przez rozmówcę albo przeczytanie.
9. Dla każdego odbioru poprawnego i błędnego obowiązuje zero komend zwrotnych WWW. Ręczne odtworzenie ramki przez operatora klienta pomocniczego jest osobną akcją testową i nie może wywołać automatycznej odpowiedzi WWW.
10. Po każdym scenariuszu sprawdź brak automatycznych ponowień, automatycznych odpowiedzi, opóźnionych komend po timeoutcie oraz komend po zmianie postaci lub przeładowaniu.

## 2. Przygotowanie

1. Zweryfikuj SHA-256 pobranej paczki przed rozpakowaniem. Rozpakuj ją i wczytaj folder `arkadia_arkszept` przez `chrome://extensions/` → **Tryb deweloperski** → **Wczytaj rozpakowany**.
2. Wyłącz albo usuń inną kopię ArkSzeptu w profilu testowym, aby nie było dwóch aktywnych instancji. Otwórz oficjalny klient WWW i odśwież stronę.
3. Sprawdź, że `/arkszept` otwiera panel, a rozszerzenie nie zgłasza błędu ładowania. Zapisz rzeczywistą przeglądarkę i jej wersję poniżej.
4. Przygotuj postać testową WWW oraz odbiorców A i B. Jako klienta pomocniczego użyj ArkSzeptu Dargoth 4.1.1 przynajmniej w P01, T01, V01 i I01, aby objąć interoperacyjność między klientami.
5. Dodaj kontakty z poprawnymi formami dopełniacza i celownika. Przed pierwszym parowaniem usuń lokalnie stare parowania po obu stronach. Nie zapisuj w dokumencie rzeczywistych nazw ani form.
6. Wyłącz automatyczne odtwarzanie na czas kontroli liczby komend, jeśli utrudnia obserwację. Nie zmieniaj ustawień niezwiązanych ze scenariuszem.
7. Wszystkie operacje wykonuj świadomie z interfejsu, chyba że scenariusz odbioru wymaga ręcznego odtworzenia wcześniej zapisanej komendy w kliencie pomocniczym.

Przeglądarka i wersja: `OCZEKUJE`  
Klient pomocniczy i wersja: `OCZEKUJE`  
Data rozpoczęcia: `OCZEKUJE`  
Potwierdzony SHA-256 paczki: `OCZEKUJE`

## 3. Licznik komend WWW

Licznik obejmuje wywołania `Client.send` w rzeczywistym kliencie WWW. Nie jest częścią produktu i nie zmienia plików rozszerzenia. Uruchom go w konsoli przeglądarki na stronie klienta WWW przed scenariuszami. Jeśli `Client.send` nie jest dostępny, przerwij pomiar i zapisz problem środowiska zamiast szacować liczbę komend.

```js
window.__sesjaParytetu160 = (() => {
  const previous = window.__sesjaParytetu160;
  if (previous && typeof previous.restore === "function") previous.restore();
  if (typeof Client === "undefined" || typeof Client.send !== "function") {
    throw new Error("Brak Client.send — licznik komend jest niedostępny");
  }
  const original = Client.send;
  const api = {
    active: true,
    count: 0,
    commands: [],
    reset() {
      this.count = 0;
      this.commands.length = 0;
    },
    restore() {
      this.active = false;
      if (Client.send === wrapped) Client.send = original;
      this.count = 0;
      this.commands.length = 0;
    },
  };
  function wrapped(...args) {
    if (api.active) {
      api.count += 1;
      api.commands.push(String(args[0]));
    }
    return Reflect.apply(original, this, args);
  }
  Client.send = wrapped;
  if (Client.send !== wrapped) throw new Error("Nie ustawiono licznika komend");
  return api;
})();
```

Przed każdym scenariuszem wykonaj `window.__sesjaParytetu160.reset()`. Po scenariuszu odczytaj `window.__sesjaParytetu160.count` i wpisz wynik. Pole `commands` może służyć wyłącznie do kontroli syntetycznych ramek; nie kopiuj jego zawartości do repo. Po całej sesji wykonaj `window.__sesjaParytetu160.restore()`.

## 4. Scenariusze parowania i sesji

### P01 — parowanie, akceptacja i weryfikacja

1. Wyzeruj licznik WWW. Kliknij **Sparuj** dla A.
2. Oczekiwany wynik: dokładnie 1 komenda WWW, oferta pozostaje jedyną oczekującą ofertą dla A, brak automatycznego ponowienia. Samo odebranie oferty w A nie może wywołać automatycznej akceptacji.
3. W A kliknij **Akceptuj**. Oczekiwany wynik: dokładnie 1 świadoma komenda akceptacji w A; WWW nie wysyła kolejnej komendy po jej odebraniu.
4. Porównaj kod bezpieczeństwa poza grą i kliknij **Zweryfikuj** po obu stronach. Oczekiwany wynik: 0 dodatkowych komend WWW, obie strony mają aktywną sesję i zgodny kod.

Wynik: `OCZEKUJE`  
Komendy WWW — oferta / po akceptacji / weryfikacja: `OCZEKUJE / OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

### P02 — odrzucenie przychodzącej oferty

1. Z A wyślij ofertę do WWW, ale nie akceptuj jej automatycznie. Wyzeruj licznik WWW przed kliknięciem decyzji.
2. W WWW kliknij **Odrzuć**.
3. Oczekiwany wynik: dokładnie 1 komenda WWW z odrzuceniem, oferta znika lokalnie, brak aktywnej sesji. A otrzymuje wynik odrzucenia bez wysyłania kolejnej komendy. WWW nie ponawia odrzucenia.

Wynik: `OCZEKUJE`  
Komendy WWW — odrzucenie / późniejsze automatyczne: `OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

### P03 — jedna oferta i świadome anulowanie

1. Wyczyść lokalny stan parowania z A. Wyzeruj licznik WWW i kliknij **Sparuj**. Oczekiwany wynik: 1 komenda.
2. Spróbuj wysłać drugą ofertę do tego samego A bez anulowania pierwszej. Oczekiwany wynik: nadal 1 komenda, komunikat o istniejącej ofercie, brak zastąpienia jej w tle.
3. Kliknij **Anuluj ofertę**. Oczekiwany wynik: nadal 1 komenda; anulowanie jest wyłącznie lokalne.
4. Kliknij ponownie **Sparuj**. Oczekiwany wynik: dokładnie 2 komendy łącznie od początku scenariusza; nowa oferta jest jedyną oczekującą. Brak automatycznego anulowania i ponowienia między krokami.

Wynik: `OCZEKUJE`  
Komendy WWW — pierwsza / druga próba / anulowanie / nowa oferta: `OCZEKUJE / OCZEKUJE / OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

### P04 — świadomy reset szyfrowania

1. Sparuj WWW z A i wyzeruj licznik WWW.
2. Kliknij **Napraw szyfrowanie**.
3. Oczekiwany wynik: dokładnie 1 komenda WWW z RESET_NOTIFY, następnie lokalne usunięcie parowania i propozycja ponownego sparowania. A po odebraniu resetu usuwa właściwą sesję z zero komend zwrotnych.
4. Odczekaj co najmniej 5 sekund. Oczekiwany wynik: 0 dodatkowych komend WWW, brak automatycznego resetu i parowania. Przed kolejnym scenariuszem sparuj strony świadomie.

Wynik: `OCZEKUJE`  
Komendy WWW — reset / po 5 sekundach: `OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

## 5. Scenariusze tekstu i TTL

### T01 — zwykły tekst 1:1

1. Sparuj WWW z A, wyzeruj licznik WWW i wyślij krótkie `TEST T01` szeptem.
2. Oczekiwany wynik: dokładnie 1 komenda WWW, lokalny wynik `wysłano`, jedna wiadomość w historii.
3. A odczytuje dokładnie tę samą treść z zero komend zwrotnych. Brak echa lub upływ czasu nie zmienia wyniku na niepowodzenie i nie uruchamia ponowienia.

Wynik: `OCZEKUJE`  
Komendy WWW — wysyłka / odbiór odpowiedzi nie jest wymagany / automatyczne: `OCZEKUJE / OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

### T02 — timed text i wygaśnięcie TTL

1. Ustaw TTL na 30 sekund dla rozmowy z A. Wyzeruj licznik WWW i wyślij krótkie `TEST T02` jako timed text.
2. Oczekiwany wynik: dokładnie 1 komenda WWW, wynik `wysłano`, odliczanie własnej kopii rozpoczyna się po lokalnym sukcesie.
3. W A odsłoń wiadomość zgodnie z działaniem interfejsu. Oczekiwany wynik: zero komend zwrotnych przy odbiorze i odsłonięciu.
4. Po upływie TTL obie lokalne kopie znikają zgodnie z ich własnym odliczaniem. Oczekiwany wynik: 0 komend WWW przy wygaśnięciu, brak DELETE i brak synchronizacji czasu między stronami. Po scenariuszu wyłącz TTL.

Wynik: `OCZEKUJE`  
Komendy WWW — wysyłka / odsłonięcie / wygaśnięcie: `OCZEKUJE / OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

### T03 — multipart

1. Przygotuj syntetyczny tekst wymagający co najmniej 2 linii szeptu. Wyzeruj licznik WWW i wyślij go jedną świadomą akcją do A.
2. Oczekiwany wynik: dokładnie `N` komend WWW, gdzie `N >= 2` i jest całkowitą liczbą linii tej operacji; wynik `wysłano` oznacza `N/N` przekazanych linii.
3. A składa i pokazuje jedną kompletną wiadomość z zero komend zwrotnych. Nie ma automatycznego uzupełniania ani ponowienia całości.
4. Zapisz rzeczywiste `N`, wynik linii i zachowanie szkicu.

Wynik: `OCZEKUJE`  
Oczekiwane `N` z operacji / komendy WWW / wynik linii: `OCZEKUJE / OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

### T04 — multicast z niezależnymi nogami

1. Sparuj WWW z A i B. Wybierz obu odbiorców, użyj krótkiego `TEST T04`, który mieści się w jednej linii na odbiorcę, i wyzeruj licznik WWW.
2. Kliknij **Wyślij** raz. Oczekiwany wynik: dokładnie 2 komendy WWW — po 1 dla A i B; brak dodatkowej komendy grupowej.
3. Historia pokazuje osobny wynik każdej nogi i liczbę jej linii. Błąd albo pominięcie jednej nogi nie może cofnąć drugiej ani wywołać ponowienia.
4. A i B odbierają właściwą treść niezależnie, każdy z zero komend zwrotnych. Samo wybranie odbiorców przed wysyłką nie może nic wysłać.

Wynik: `OCZEKUJE`  
Komendy WWW — wybór odbiorców / wysyłka / automatyczne: `OCZEKUJE / OCZEKUJE / OCZEKUJE`  
Wynik nogi A / nogi B: `OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

## 6. Operacje na historii

### H01 — WIPE, wyczyszczenie rozmowy

1. Przygotuj w WWW i A historię z co najmniej jedną syntetyczną wiadomością. Wyzeruj licznik WWW.
2. Kliknij **Wyczyść rozmowę** i potwierdź operację.
3. Oczekiwany wynik: dokładnie 1 komenda WWW, lokalny skutek zgodny z rzeczywistym wynikiem transportu, brak cofnięcia po braku echa lub timeoutcie.
4. A czyści właściwą historię po odebraniu z zero komend zwrotnych. Nie ma potwierdzenia skutku u odbiorcy ani automatycznego ponowienia.

Wynik: `OCZEKUJE`  
Komendy WWW — wysyłka / po odbiorze w A / automatyczne: `OCZEKUJE / OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

### H02 — DELETE, usunięcie wiadomości

1. Wyślij z WWW do A nową syntetyczną wiadomość, potem wyzeruj licznik WWW przed usunięciem.
2. Użyj **Usuń wiadomość** dla tego wpisu.
3. Oczekiwany wynik: dokładnie 1 komenda WWW z DELETE; lokalny wpis znika dopiero po pomyślnym przekazaniu operacji. Brak echa nie cofa skutku.
4. A usuwa właściwy wpis z zero komend zwrotnych. Inne wpisy i reakcje pozostają bez zmian.

Wynik: `OCZEKUJE`  
Komendy WWW — DELETE / automatyczne: `OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

### H03 — REACTION, dodanie i zmiana reakcji

1. Przygotuj zaszyfrowany wpis z bieżącej epoki i upewnij się, że A obsługuje reakcje. Wyzeruj licznik WWW.
2. Dodaj reakcję do wpisu. Oczekiwany wynik: dokładnie 1 komenda WWW i lokalny wynik `wysłano` bez twierdzenia o skutku u A.
3. A pokazuje właściwą reakcję z zero komend zwrotnych.
4. Zmień własną reakcję jako osobną świadomą akcję. Oczekiwany wynik: 1 dodatkowa komenda, brak podwójnego wysłania, brak cofnięcia po timeoutcie.

Wynik: `OCZEKUJE`  
Komendy WWW — pierwsza reakcja / zmiana / automatyczne: `OCZEKUJE / OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

## 7. Usuwanie parowania

### U01 — zdalne UNPAIR

1. Sparuj WWW z A i wyzeruj licznik WWW.
2. Kliknij **Usuń parowanie** i potwierdź.
3. Oczekiwany wynik: dokładnie 1 komenda WWW z poprawnie zaszyfrowanym UNPAIR; dopiero po jej przekazaniu następuje lokalne usunięcie kluczy. Brak czekania na odpowiedź.
4. A usuwa właściwe parowanie z zero komend zwrotnych. Historia pozostaje zgodna z regułami produktu, a nowa wiadomość szyfrowana wymaga ponownego parowania.

Wynik: `OCZEKUJE`  
Komendy WWW — UNPAIR / po odbiorze w A / automatyczne: `OCZEKUJE / OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

### U02 — lokalne usunięcie parowania

1. Sparuj WWW z A i wyzeruj licznik WWW.
2. Kliknij **Usuń parowanie lokalnie** i potwierdź.
3. Oczekiwany wynik: dokładnie 0 komend WWW, brak przygotowania ramki, natychmiastowe usunięcie wyłącznie lokalnych kluczy. A nie otrzymuje UNPAIR ani RESET_NOTIFY.
4. Odczekaj co najmniej 5 sekund. Oczekiwany wynik: nadal 0 komend, brak automatycznego parowania. Przed dalszymi testami sparuj strony świadomie.

Wynik: `OCZEKUJE`  
Komendy WWW — operacja / po 5 sekundach: `OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

## 8. Wiadomości głosowe VoS

### V01 — poprawne nagranie i wysyłka VoS

1. Sparuj WWW z A obsługującym głos. Nagraj krótką, syntetyczną wiadomość, odtwórz podgląd i zapisz liczbę linii `N` pokazaną dla właściwego wariantu.
2. Wyzeruj licznik WWW bezpośrednio przed **Wyślij**. Kliknij raz.
3. Oczekiwany wynik: dokładnie `N` komend WWW, brak podwójnej wysyłki, wynik `wysłano` po przekazaniu wszystkich linii. Podgląd i migawka treści nie zmieniają się podczas operacji.
4. A dekoduje i odtwarza tę samą wiadomość z zero komend zwrotnych. Automatyczne odtwarzanie po stronie A również nie może nic wysłać.

Wynik: `OCZEKUJE`  
`N` z podglądu / komendy WWW / komendy automatyczne: `OCZEKUJE / OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

### V02 — błędny plik lub błąd przetwarzania VoS

1. Wybierz uszkodzony albo nieobsługiwany plik audio z syntetyczną nazwą. Nie używaj prywatnych nagrań.
2. Oczekiwany wynik: kontrolowany komunikat błędu albo odrzucenie pliku, brak gotowego przycisku wysyłki, brak nieobsłużonego błędu konsoli.
3. Oczekiwane komendy WWW: 0. Żadna część ramki, RESET_NOTIFY ani automatyczne ponowienie nie może zostać wysłane.

Wynik: `OCZEKUJE`  
Komendy WWW — przetwarzanie / po błędzie: `OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

### V03 — anulowanie VoS przed wysyłką

1. Przygotuj poprawny podgląd krótkiego nagrania i wyzeruj licznik WWW.
2. Kliknij **Anuluj** w podglądzie.
3. Oczekiwany wynik: dokładnie 0 komend WWW, podgląd i zasoby nagrania są sprzątnięte, historia nie dostaje nowej wiadomości, cooldown wysyłki nie startuje.
4. Odczekaj co najmniej 5 sekund. Oczekiwany wynik: nadal 0 komend i brak spóźnionej publikacji starego podglądu.

Wynik: `OCZEKUJE`  
Komendy WWW — anulowanie / po 5 sekundach: `OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

## 9. Obrazy IoS

### I01 — poprawny obraz i wysyłka IoS

1. Sparuj WWW z A obsługującym obrazy. Wybierz niewielki syntetyczny obraz, poczekaj na końcowy podgląd i zapisz pokazaną liczbę linii `N`.
2. Wyzeruj licznik WWW bezpośrednio przed **Wyślij**. Kliknij raz.
3. Oczekiwany wynik: dokładnie `N` komend WWW, `N` mieści się w limicie obrazu, brak wysyłki przed gotowością podglądu i brak podwójnej operacji.
4. A pokazuje obraz zgodny z podglądem i podpisem z zero komend zwrotnych. Dekodowanie, powiększenie i zamknięcie obrazu nie wysyłają komend.

Wynik: `OCZEKUJE`  
`N` z podglądu / komendy WWW / komendy automatyczne: `OCZEKUJE / OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

### I02 — błędny plik lub błąd przetwarzania IoS

1. Wybierz uszkodzony albo nieobsługiwany plik obrazu z syntetyczną nazwą. Wyzeruj licznik WWW.
2. Oczekiwany wynik: kontrolowany komunikat błędu, brak gotowego podglądu do wysyłki, brak nieobsłużonego odrzucenia i brak starego obrazu pod nową operacją.
3. Oczekiwane komendy WWW: 0. Nie wolno wysłać części obrazu, RESET_NOTIFY ani automatycznego ponowienia.

Wynik: `OCZEKUJE`  
Komendy WWW — przetwarzanie / po błędzie: `OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

### I03 — anulowanie IoS przed wysyłką

1. Przygotuj poprawny końcowy podgląd syntetycznego obrazu i wyzeruj licznik WWW.
2. Kliknij **Anuluj** przed wysyłką.
3. Oczekiwany wynik: dokładnie 0 komend WWW, podgląd znika, zasoby są zwalniane, historia nie dostaje wpisu, cooldown IoS nie startuje.
4. Odczekaj co najmniej 5 sekund. Oczekiwany wynik: nadal 0 komend, brak spóźnionego wysłania lub przywrócenia starego podglądu.

Wynik: `OCZEKUJE`  
Komendy WWW — anulowanie / po 5 sekundach: `OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

## 10. Odbiór poprawny i błędny

W scenariuszach R02–R05 operator klienta pomocniczego odtwarza lub modyfikuje wyłącznie syntetyczne komendy. Zapisane komendy muszą zachować właściwego odbiorcę i format gry. Nie wolno wklejać ich zawartości do repo. Ręczna komenda operatora jest działaniem testowym; wymagane **zero komend zwrotnych** dotyczy automatycznej reakcji WWW na odebraną ramkę.

### R01 — poprawny odbiór

1. Wyzeruj licznik WWW. Z A wyślij do WWW jedną poprawną, zaszyfrowaną wiadomość `TEST R01`.
2. Oczekiwany wynik: dokładnie jedna nowa wiadomość w WWW, poprawna treść, właściwy kontakt i epoka.
3. Oczekiwane komendy zwrotne WWW: 0 — bez ACK, odpowiedzi technicznej, RESET_NOTIFY i automatycznego tekstu do A.
4. Odsłonięcie, odtworzenie albo powiększenie treści również nie może nic wysłać.

Wynik: `OCZEKUJE`  
Komendy WWW — odbiór / lokalne użycie treści: `OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

### R02 — zduplikowany odbiór

1. Zapisz w A jedną poprawną, jednoliniową komendę zaszyfrowanej wiadomości `TEST R02` skierowaną do WWW. Wyślij ją raz i odczekaj na pojawienie się wpisu.
2. Wyzeruj licznik WWW. Odtwórz ręcznie w A dokładnie tę samą komendę, bez zmiany treści, licznika i epoki.
3. Oczekiwany wynik: duplikat nie tworzy drugiej wiadomości, nie zmienia reakcji ani historii i nie przesuwa stanu w sposób umożliwiający ponowne odtworzenie.
4. Oczekiwane komendy zwrotne WWW: 0 po pierwszym i powtórzonym odbiorze.

Wynik: `OCZEKUJE`  
Komendy WWW — pierwszy odbiór / duplikat: `OCZEKUJE / OCZEKUJE`  
Liczba widocznych kopii: `OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

### R03 — niepełny multipart

1. Pozyskaj w kliencie A komplet `N >= 2` syntetycznych komend jednego multipartu skierowanego do WWW, ale nie wykonuj całego zestawu do aktywnego odbiorcy. Nie zmieniaj źródeł pluginu.
2. Wyzeruj licznik WWW i wyślij ręcznie wyłącznie pierwszą komendę. Pozostałych nie wysyłaj.
3. Oczekiwany wynik: brak fałszywie złożonej całości i brak publikacji treści jako poprawnej wiadomości. Po upływie 120 sekund bufor jest sprzątnięty zgodnie z zachowaniem produktu, bez wpływu na inne wiadomości.
4. Oczekiwane komendy zwrotne WWW: 0 po pierwszym fragmencie, podczas oczekiwania i po timeoutcie. Brak automatycznej prośby o ponowienie.

Wynik: `OCZEKUJE`  
Liczba linii całości / wysłane fragmenty / komendy WWW po 120 sekundach: `OCZEKUJE / OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

### R04 — ramka z innej epoki

1. W bieżącej sesji zapisz jedną poprawną, jednoliniową komendę `TEST R04` z A do WWW. Nie odtwarzaj jej jeszcze.
2. Wykonaj dwa świadome, kompletne re-parowania A z WWW, aby ramka pochodziła sprzed aktualnej i poprzedniej epoki. Nie zmieniaj kontaktu ani nośnika.
3. Wyzeruj licznik WWW i odtwórz zapisaną starą komendę w A.
4. Oczekiwany wynik: stara ramka nie zostaje opublikowana jako aktualna wiadomość, nie nadpisuje nowej sesji i nie koliduje z reassembly bieżącej epoki.
5. Oczekiwane komendy zwrotne WWW: 0. W szczególności brak automatycznego RESET_NOTIFY i automatycznego parowania.

Wynik: `OCZEKUJE`  
Komendy WWW — stara ramka / późniejsze automatyczne: `OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

### R05 — ramka nieodszyfrowalna

1. W aktualnej sesji zapisz poprawną, jednoliniową komendę zaszyfrowanej wiadomości z A do WWW, ale jej nie odtwarzaj.
2. Zmień jeden znak w środku zakodowanego ładunku na inny dozwolony znak, bez zmiany długości, markera, adresata i liczby linii. Nie zmieniaj nagłówka komendy gry.
3. Wyzeruj licznik WWW i wyślij zmodyfikowaną komendę z A.
4. Oczekiwany wynik: treść nie zostaje odszyfrowana ani opublikowana jako poprawna; WWW pokazuje kontrolowany błąd odbioru i propozycję świadomego działania, jeśli przewiduje ją ten stan.
5. Oczekiwane komendy zwrotne WWW: 0. **Napraw szyfrowanie** wolno kliknąć dopiero jako osobną akcję po zapisaniu wyniku tego scenariusza.

Wynik: `OCZEKUJE`  
Komendy WWW — błędny odbiór / przed świadomą naprawą: `OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

## 11. IME i klawiatura w realnym hoście

### K01 — kompozycja IME

1. Umieść fokus w polu wiadomości i rozpocznij kompozycję IME z syntetycznym tekstem. Wyzeruj licznik WWW.
2. Naciśnij Enter w trakcie aktywnej kompozycji. Oczekiwany wynik: 0 komend, kompozycja nie zostaje przerwana, pole nie jest czyszczone, nie powstaje wiadomość.
3. Zakończ kompozycję i sprawdź treść. Następnie naciśnij Enter jako osobną, świadomą akcję wysyłki.
4. Oczekiwany wynik: dokładnie 1 komenda dla krótkiej wiadomości, wysłana treść jest zgodna z zakończoną kompozycją, brak podwójnego Entera i utraty znaków.

Wynik: `OCZEKUJE`  
Komendy WWW — Enter podczas IME / po zakończeniu i świadomej wysyłce: `OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

### K02 — klawisze, fokus i propagacja

1. W polu wiadomości sprawdź Shift+Enter: nowa linia, 0 komend. Sprawdź Tab: przewidywalne przejście fokusu, 0 komend i brak uruchomienia binda nagrywania.
2. Po ustawieniu fokusu na rozwijanym elemencie historii aktywuj go klawiaturą Enter i Space. Oczekiwany wynik: działa tylko wskazana kontrolka, 0 komend transportowych, fokus pozostaje widoczny i nie znika przy odświeżeniu historii.
3. Otwórz podgląd VoS albo IoS i zamknij go klawiszem Escape. Oczekiwany wynik: 0 komend, właściwy modal zostaje zamknięty, fokus wraca do logicznego elementu.
4. Sprawdź skonfigurowany bind nagrywania z Tab, Enter, Space oraz Ctrl, Alt i Meta. Żaden zarezerwowany klawisz ani modyfikator nie może uruchomić nagrywania ani przechwycić standardowej akcji hosta. Samo rozpoczęcie i zakończenie nagrania bez kliknięcia **Wyślij** ma dać 0 komend.
5. Na końcu wpisz krótki tekst i wyślij go Enterem. Oczekiwany wynik: dokładnie 1 komenda, brak dodatkowego zdarzenia klawiatury w hoście.

Wynik: `OCZEKUJE`  
Komendy WWW — kroki 1–4 / świadoma wysyłka z kroku 5: `OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

## 12. Zmiana postaci i przeładowanie

### L01 — zmiana postaci w trakcie operacji

1. Na pierwszej postaci rozpocznij przetwarzanie większego syntetycznego obrazu albo przygotowanie podglądu VoS, ale nie klikaj **Wyślij**. Wyzeruj licznik WWW.
2. Przed zakończeniem operacji zmień aktywną postać na drugą. Odczekaj dłużej niż trwało wcześniejsze przetwarzanie i obserwaj konsolę oraz panel.
3. Oczekiwany wynik: 0 komend po zmianie, stara operacja nie publikuje podglądu ani historii w kontekście drugiej postaci, nie czyści nowszego szkicu i nie używa kluczy poprzedniej postaci.
4. Wróć do pierwszej postaci. Oczekiwany wynik: brak spóźnionej wysyłki i brak automatycznego wznowienia starej operacji. Dane obu postaci pozostają rozdzielone.

Wynik: `OCZEKUJE`  
Komendy WWW — po zmianie / po powrocie: `OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

### L02 — przeładowanie w trakcie operacji

1. Rozpocznij przetwarzanie syntetycznego pliku VoS albo IoS bez klikania **Wyślij**. Wyzeruj licznik WWW i przeładuj stronę przed zakończeniem operacji.
2. Oczekiwany wynik: 0 komend wysyłkowych związanych z przerwaną operacją, brak automatycznego wznowienia i brak wysyłki starej migawki po przeładowaniu.
3. Po ponownym załadowaniu otwórz panel i wykonaj nową krótką operację tekstową jako osobną akcję. Oczekiwany wynik: dokładnie 1 komenda, jedna instancja panelu i listenerów, brak podwójnego wysłania.
4. Odczekaj co najmniej 5 sekund. Oczekiwany wynik: 0 dodatkowych komend po zakończeniu nowej operacji.

Wynik: `OCZEKUJE`  
Komendy WWW — przerwana operacja / nowa operacja / późniejsze automatyczne: `OCZEKUJE / OCZEKUJE / OCZEKUJE`  
Dowód i uwagi: `OCZEKUJE`

## 13. Zakończenie i wynik sesji

1. Przejrzyj wszystkie scenariusze P01–P04, T01–T04, H01–H03, U01–U02, V01–V03, I01–I03, R01–R05, K01–K02 i L01–L02. Wymagany jest komplet 28/28 z wynikiem `ZALICZONY`.
2. Sprawdź ponownie całą sesję pod kątek automatycznych odpowiedzi, ponowień, komend po TTL, komend po błędnym odbiorze oraz tekstów sugerujących dostarczenie lub przeczytanie.
3. Przywróć oryginalny `Client.send` przez `window.__sesjaParytetu160.restore()` i usuń dane licznika z konsoli. Nie dołączaj surowych komend ani danych postaci do repo.
4. Uzupełnij podsumowanie i zapisz ten dokument z rzeczywistymi wynikami w repo przed wydaniem. Jeśli cokolwiek jest niezaliczone albo niewykonane, status pozostaje `OCZEKUJE`, a wydanie jest zablokowane.

Zaliczone scenariusze: `OCZEKUJE / 28`  
Niezaliczone scenariusze: `OCZEKUJE`  
Niewykonane scenariusze: `OCZEKUJE`  
Otwarte defekty: `OCZEKUJE`  
Potwierdzone zero automatycznych komend zwrotnych przy odbiorze: `OCZEKUJE`  
Potwierdzony brak tekstów o dostarczeniu i przeczytaniu: `OCZEKUJE`  
Data zakończenia: `OCZEKUJE`  
Status końcowy: `OCZEKUJE`
