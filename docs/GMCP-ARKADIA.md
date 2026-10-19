# GMCP na Arkadii — specyfikacja serwerowa

> Dokument referencyjny projektu. Uporządkowana transkrypcja oficjalnego
> wątku na forum Arkadii (Forum Techniczne):
> https://arkadia.rpg.pl/forum/viewtopic.php?t=740
> (pobrane 2026-10-03). Źródłem prawdy jest wątek forum — przy
> rozbieżnościach wygrywa tamta wersja.

## Wstęp

GMCP jest protokołem służącym do dwustronnego przesyłania danych
pomiędzy mudem i klientem, tak by były one niewidoczne dla gracza.

Oryginalna specyfikacja została stworzona przez Zuggsoft i Iron Realms;
można o niej (i o wszelkich mniej istotnych szczegółach technicznych)
poczytać tu:

- http://www.gammon.com.au/gmcp
- http://www.achaea.com/local/Achaea_GMCP ... 140311.pdf

Na Arkadii mamy własne wdrożenie, dostosowane do naszych skromnych
potrzeb.

Przesyłane poprzez GMCP wiadomości składają się z nagłówków oraz
ładunku. Nagłówki określają moduł danych.

## Moduły i zasady ogólne

Moduły dostępne na Arkadii: **Core, Char, Room, Objects, Gmcp_msgs,
Mail**.

- Przy połączeniu z mudem klient powinien zasygnalizować, z których
  modułów będzie korzystał za pomocą pakietu Supports z modulu Core.
  Przykład:
  ```
  Core.Supports.Set [ "Char", "Room" ]
  ```
- Na Arkadii domyślnie dla każdego włączone są moduły **Core, Char i
  Room**. Nie są wspierane wersje modułów, ani włączanie/wyłączanie
  poszczególnych pakietów.
- Wielkość liter w nazwach modułów nie ma znaczenia.

## Core

### Core.Ping

Komunikat dwustronny, służy do pingowania muda, Arkadia odpowie taką
samą wiadomością.

### Core.Supports.Add / Core.Supports.Remove / Core.Supports.Set

Komunikaty jednostronne, tylko od klienta do muda. Służą do
włączania/wyłączania modułów. Dane powinny mieć postać listy z
nazwami modułów.

### Core.Options.Add / Core.Options.Remove / Core.Options.Set

Komunikaty jednostronne, tylko od klienta do muda. Służą do
włączania/wyłączania opcji gmcp. Dane powinny mieć postać listy z
nazwami opcji.

Dostępne opcje:

- `base64_gmcp_msgs` — po włączeniu atrybut `text` w komunikatach
  przesyłanych przez gmcp (moduł gmcp_msgs) będzie zakodowany według
  standardu base64.

## Char

### Char.Info

Komunikat dwustronny, Arkadia przesyła dane o postaci, klient może ją
odpytać. Komunikat jest automatycznie wysyłany przez muda przy
logowaniu.

Dane mają postać obiektu JSON i zawierają parametry:

- `name` — STRING, imię
- `id` — INTEGER, unikalny identyfikator postaci
- `object_num` — INTEGER, numer obiektu postaci, jak w module Objects
- `gender` — STRING, płeć
- `race` — STRING, rasa
- `new_player` — BOOLEAN, czy gracz jest uznawany za żółtodzioba
- `guild_race` — STRING, opcjonalnie nazwa gildii pochodzeniowej
- `guild_lay` — STRING, opcjonalnie nazwa stowarzyszenia
- `guild_occ` — STRING, opcjonalnie nazwa zawodu

### Char.State

Komunikat dwustronny, Arkadia przesyła informacje o stanie postaci,
klient może ją odpytać. Komunikat jest automatycznie wysyłany przez
muda przy logowaniu oraz przy zmianie danego stanu postaci. W drugim
przypadku dane są wysyłane z minimalnym opóźnieniem.

Dane mają postać obiektu JSON i zawierają parametry:

- `hp` — INTEGER, od 0 do 6, poziom kondycji
- `mana` — INTEGER, od 0 do 8, poziom many
- `fatigue` — INTEGER, od 0 do 8, poziom zmęczenia
- `improve` — INTEGER, od 0 do 14, poziom postępów
- `form` — INTEGER, od 0 do 6, poziom formy
- `intox` — INTEGER, od 0 do 9, poziom upicia
- `headache` — INTEGER, od 0 do 5, poziom kaca
- `stuffed` — INTEGER, od 0 do 2, poziom głodu
- `soaked` — INTEGER, od 0 do 2, poziom pragnienia
- `encumbrance` — INTEGER, od 0 do 5, poziom obciążenia
- `panic` — INTEGER, od 0 do 4, poziom paniki

### Char.Colors

Komunikat dwustronny, Arkadia przesyła informacje o ustawieniach
kolorów, klient może ją odpytać (należy przesłać brak ładunku lub
pusty JSON) lub zmienić ustawienia (należy przesłać ładunek ze
zmienianymi ustawieniami, Arkadia odpowie komunikatem z ładunkiem
zawierającym ustawienia po zmianie).

Komunikat jest automatycznie wysyłany po zalogowaniu oraz przy zmianie
ustawień komendą `kolor`.

Dane mają postać obiektu JSON i mogą zawierać parametry:
`attack_target`, `current_target`, `defence_target`, `emote`, `enemy`,
`general_combat`, `high_inflicted_damage`, `high_received_damage`,
`high_state`, `long_desc_autumn`, `long_desc_spring`,
`long_desc_summer`, `long_desc_winter`, `low_inflicted_damage`,
`low_received_damage`, `low_state`, `medium_inflicted_damage`,
`medium_received_damage`, `medium_state`, `met_char`,
`no_inflicted_damage`, `no_received_damage`, `noob`, `other_char`,
`room_exits`, `short_desc_day`, `short_desc_night`, `shout`, `talk`,
`team_member`, `text`, `whisper`.

Każdy z nich może przyjmować wartość NULL dla koloru wyłączonego lub
INTEGER, od 0 do 255, gdzie pierwsze 16 to kolory ANSI a następnie
XTERM.

### Char.Options

Komunikat dwustronny, Arkadia przesyła informacje o ustawieniach
opcji, klient może ją odpytać (należy przesłać brak ładunku lub pusty
JSON) lub zmienić ustawienia (należy przesłać ładunek ze zmienianymi
ustawieniami, Arkadia odpowie komunikatem z ładunkiem zawierającym
ustawienia po zmianie; dla ustawień, których nie udało się zmienić,
automatycznie dołączy pakiet `Char.Options.Info`).

Komunikat jest automatycznie wysyłany po zalogowaniu oraz przy zmianie
ustawień komendą `opcje`.

Dane mają postać obiektu JSON i mogą zawierać parametry:
`autocorrect`, `blood`, `boards_hidden`, `brief`, `colors`,
`common_hidden`, `condition`, `death_startloc`, `echo`, `form`,
`group_cover`, `hand`, `keepalive`, `knowledge_hidden`, `mail_hidden`,
`max_idle_time`, `more_len`, `no_get_items`, `no_prompt`,
`order_attack`, `order_block`, `order_break_cover`, `order_cover`,
`panic`, `parsing_order`, `relations_hidden`, `screen_width`,
`special`, `state_info`, `stop_combat_escape`, `stop_combat_hide`,
`title_extra`, `title_lay`, `title_race`, `who_presence`,
`withdrawal`.

Dopuszczalne wartości mogą się dynamicznie zmieniać, można je poznać
za pomocą pakietu `Char.Options.Info`.

### Char.Options.Info

Komunikat dwustronny, Arkadia przesyła informacje o możliwych
wartościach ustawień opcji, klient może ją odpytać.

Komunikat jest automatycznie wysyłany po zalogowaniu, przy zmianie
ustawień komendą `opcje` oraz przy każdym odpytaniu muda pakietem
`Char.Options`.

Dane mają postać obiektu JSON i mogą zawierać parametry:
`autocorrect`, `blood`, `boards_hidden`, `brief`, `colors`,
`common_hidden`, `condition`, `death_startloc`, `echo`, `form`,
`group_cover`, `hand`, `keepalive`, `knowledge_hidden`, `mail_hidden`,
`max_idle_time`, `more_len`, `no_get_items`, `no_prompt`,
`order_attack`, `order_block`, `order_break_cover`, `order_cover`,
`panic`, `parsing_order`, `relations_hidden`, `screen_width`,
`special`, `state_info`, `stop_combat_escape`, `stop_combat_hide`,
`title_extra`, `title_lay`, `title_race`, `who_presence`,
`withdrawal`.

Każdy z nich przyjmuje wartość tablicy ARRAY zawierającej dopuszczalne
wartości danej opcji. Ze względu na zaszłości historyczne niektóre
wartości mogą być nielogiczne (nie zawsze 1 oznacza opcję włączoną,
a 0 wyłączoną).

## Room

### Room.Info

Komunikat dwustronny, Arkadia przesyła informacje o lokacji, w której
znajduje się postać, klient może ją odpytać.

Komunikat jest automatycznie wysyłany wraz z komendą zerknij, spojrz
lub wejściem na lokację. Ilość wysyłanych informacji zależy od tego,
czy na lokacji jest dla postaci ciemno.

Dane mają postać obiektu JSON i zawierają parametry:

- `exits` — ARRAY, widoczne wyjścia z lokacji
- `map` — OBJECT, współrzędne lokacji na mapie klienta WWW

### Room.Time

Komunikat dwustronny, Arkadia przesyła informacje o aktualnym czasie
na lokacji, klient może ją odpytać.

Komunikat jest automatycznie wysyłany wraz ze zmianą pory dnia. Ilość
wysyłanych informacji zależy od tego, czy na lokacji jest dla postaci
ciemno.

Dane mają postać obiektu JSON i zawierają parametry:

- `daylight` — BOOLEAN, czy na lokacji jest dzień
- `season` — INTEGER, od 0 do 3, pora roku (wiosna, lato, jesień,
  zima)

## Objects

### Objects.Nums / Objects.Data

**Uwaga o wielkości liter (zweryfikowane 2026-10-19):** na drucie
nazwy tych pakietów lecą małymi literami (`objects.nums` /
`objects.data`); nazwy poniżej pochodzą ze spec forum t=740.
Konsument GMCP powinien matchować nazwy case-insensitive.

Komunikaty dwustronne, Arkadia przesyła informacje o obiektach na
lokacji, w której znajduje się postać gracza, klient może muda
odpytać.

Komunikat jest automatycznie wysyłany wraz z pojawieniem/zniknięciem
obiektów na/z lokacji lub wraz ze zmianą jednego z ich parametrów.
Dane są wysyłane z minimalnym opóźnieniem.

Obiekty mają swoje unikalne identyfikatory. Można je wykorzystywać w
komendach po dodaniu przedrostka `ob_`. Czyli obiekt o identyfikatorze
123 zostanie obejrzany po wpisaniu komendy `obejrzyj ob_123`.

Na tę chwilę przesyłane są tylko dane o istotach żywych (gracze,
npce). Ilość wysyłanych informacji zależy od tego, czy postać gracza
widzi dany obiekt.

Dane przesyłane są za pomocą dwóch typów wiadomości:

- `Objects.Nums` — dane mają postać uporządkowanej tablicy z
  identyfikatorami wszystkich obiektów na lokacji; w momencie
  zniknięcia/pojawienia się obiektu przesyłana jest nowa tablica,
  informacje o obiektach, które w niej się nie znajdują, przestają być
  aktualne.
- `Objects.Data` — dane mają postać obiektu JSON i dla poszczególnych
  obiektów na lokacji zawierającego parametry, które uległy zmianie
  (lub wszystkie, jeśli obiekt pojawił się na lokacji). Parametry to:
  - `living` — BOOLEAN, czy obiekt to istota żywa; na tę chwilę zawsze
    tak, należy to jednak sprawdzać, bo kiedyś może to ulec zmianie
  - `desc` — STRING, krótki opis obiektu (wyświetlana nazwa); **pole
    nie jest wymienione w spec forum t=740, ale jest obecne na
    drucie** — konsumują je oba klienty (interfejs `ObjectData.desc`
    w źródłach Dargotha, `Game.data.objects.descs` w kliencie www,
    zweryfikowane 2026-10-03 w `client.min.js`); plugin rp używa go
    jako nazwy przy celowaniu multicastu
  - `avatar` — BOOLEAN, czy obiekt to postać gracza
  - `hp` — INTEGER, od 0 do 6, poziom kondycji
  - `enemy` — BOOLEAN, czy obiekt jest wrogiem w walce postaci gracza
  - `attack_num` — INTEGER, identyfikator przeciwnika danego obiektu
    w walce
  - `team` — BOOLEAN, czy obiekt jest w drużynie postaci gracza
  - `team_leader` — BOOLEAN, czy obiekt jest przywódcą drużyny
  - `avatar_target` — BOOLEAN, czy postać gracza koncentruje się w
    walce na tym obiekcie
  - `attack_target` — BOOLEAN, czy obiekt jest celem ataku drużyny
    postaci gracza
  - `defense_target` — BOOLEAN, czy obiekt jest celem obrony drużyny
    postaci gracza
  - `hidden` — BOOLEAN, czy obiekt jest ukryty
  - `can_see_in_room` — BOOLEAN, czy postać gracza widzi coś na
    lokacji
  - `paralyzed` — BOOLEAN, czy postać gracza jest sparaliżowana
  - `editing` — BOOLEAN, czy postać gracza jest sparaliżowana przez
    pisanie tekstu

## Gmcp_msgs

Komunikat jednostronny, Arkadia nie wysyła tekstu określonego typu
poprzez czysty telnet, lecz poprzez GMCP, tak by klient mógł go
odpowiednio przekierować (na przykład do innego okna).

Dane mają postać obiektu JSON i zawierają parametry:

- `text` — STRING, komunikat
- `type` — STRING, typ komunikatu, możliwe wartości:
  - `combat.avatar` — komunikaty walki postaci gracza
  - `combat.team` — komunikaty walki drużyny postaci gracza
  - `combat.others` — komunikaty walki innych osób
  - `emotes` — emocje skierowane do postaci gracza
  - `comm` — komunikaty związane z mówieniem/szeptaniem/krzyczeniem
  - `room.combat` — komunikaty zawierające opis walki na lokacji
  - `room.long` — komunikaty zawierające długi opis lokacji
  - `room.short` — komunikaty zawierające krótki opis lokacji
  - `room.item` — komunikaty zawierające opisy szczegółowych
    przedmiotów na lokacji
  - `room.exits` — komunikaty zawierające opisy wyjść z lokacji
  - `room.contents.living` — komunikaty zawierające opis istot żywych
    na lokacji
  - `room.contents.object` — komunikaty zawierające opis obiektów na
    lokacji nie będących istotami żywymi
  - `room.contents` — komunikaty zawierające opis nieokreślonych
    obiektów na lokacji
  - `living.long` — komunikaty zawierające długi opis żywej istoty
  - `object.long` — komunikaty zawierające długi opis każdego innego
    obiektu
  - `system` — komunikaty systemowe
  - `system.login` — komunikaty związane z logowaniem i obsługą konta
  - `mail` — komunikaty związane z pocztą
  - `editor.mail` — komunikaty związane z edycją listów
  - `editor` — komunikaty związane z edycją pozostałych tekstów
  - `notification.mail` — powiadomienia związane z pocztą
  - `notification.common` — powiadomienia związane z Wieściami
  - `notification.knowledge` — powiadomienia związane z wiedzą
  - `notification.relations` — powiadomienia związane z relacjami
  - `notification.boards` — powiadomienia związane z notkami na
    tablicach
  - `notification` — pozostałe powiadomienia
  - `prompt` — komunikaty ze znakiem zachęty terminala
  - `other` — wszystkie pozostałe komunikaty

## Mail

### Mail.State

Komunikat dwustronny, Arkadia przesyła informację czy postać ma
nieprzeczytaną pocztę, klient może ją odpytać.

Komunikat jest automatycznie wysyłany po zalogowaniu oraz przy
otrzymywaniu i czytaniu poczty.

Dane mają postać obiektu JSON i zawierają parametr:

- `unread` — BOOLEAN, czy postać ma nieprzeczytaną pocztę
- `unreceived` — BOOLEAN, czy postać ma nieodebraną pocztę
- `unsent` — BOOLEAN, czy postać ma niewysłaną pocztę

## Notatki projektowe (nie część specyfikacji)

- Szept i telepatia przychodzą jako `gmcp_msgs` typu `comm`
  (potwierdzone obserwacją klientów 2026-10-03).
- Kolor linii szeptu pochodzi z `Char.Colors.whisper` — linie noszą
  kody ANSI ustawień gracza.
- Klient www (`client.min.js`) przy łączeniu wysyła
  `core.options.add ["base64_gmcp_msgs"]`; klient Dargoth wysyła
  `Core.Options.Set ["base64_gmcp_msgs"]`.
- Klient www wyświetla wyłącznie tekst z `gmcp_msgs`; surowy tekst
  telnetowy z bufora odbiorczego jest porzucany.
