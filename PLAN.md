# ArkSzept www — plan portu 1:1

Repo: `Isithunzi000/www-arkadia_arkszept` (prywatne)
Źródło portu: `Isithunzi000/arkadia-dargoth-arkszept` @ v4.0.2 (commit `6f9d75e`, stan po fali naprawczej A1–A7 i audycie tekstów 100%)
Data planu: 2026-10-02
Aktualizacja: 2026-10-03 (grupowanie ramek GMCP domknięte dowodem
kodowym: `client.min.js` klienta www + publiczne źródła klienta Dargoth
`Delwing/arkadia-web-client-extension` + spec serwerowa forum t=740 —
§2.2 rozszerzone o kanał `gmcp_msgs` (typ `comm` = szept/telepatia),
sklejanie ramek po hooku i ANSI `whisper`; §3.3 z wymogiem akumulacji
per `type` w shimie (Dargoth sklebiał przed triggerami, www hook widzi
surowe ramki — bez akumulacji marker rozcięty między ramkami byłby
niewykryty); ryzyko 3 z §7 zamknięte; W1 i 6.3 doprecyzowane o
mid-line split; strażnik planu `tests/test_plan.mjs` (red→green:
5/5 FAIL przed zmianą, 5/5 PASS po);
wcześniejsza aktualizacja z dnia 2026-10-03: korekta po audycie
tekstów: pin źródła
aaa14f9 → 6f9d75e — różnica to wyłącznie stringi i komentarze, zero
logiki; testy python 213 → 219 (nowa klasa TestAuditTeksty, 6 strażników
tekstów); harness: 35 → 33 plików arkszept-* (249 przypadków bez zmian);
wcześniejsza aktualizacja z dnia 2026-10-02: pokrycie testów 100% — tabela w sekcji 6,
skrypty build doprecyzowane w 3.2, pełny zestaw dokumentów w 3.1;
audyt kodem repo A: W0 z zasiałem zipa + dwa workflowy,
konwencja EXT_VERSION, dwa adaptery dołożone do 3.3, liczby
skorygowane — 8047 linii / 234 testy node, wektory = zależność testów;
sekcja 6.5: harness scenariuszowy dargoth-testy — 249 przypadków
przechodzi na www, macierz w dargoth-testy obok truwer-parity,
zabezpieczenia minut Actions)
Aktualizacja 2026-10-03 (fala W0): celowanie multicastu domknięte
analizą w kodzie (rp index.ts:4785–4797 + TeamManager/ObjectManager
Dargotha + client.min.js www — klient www sam parsuje
`Objects.Nums`/`Objects.Data`; §3.3 z pełnym designem shimowego
własnego stanu, źródło danych nie jest już "do weryfikacji w W4");
e2e ustalone jako wyłącznie syntetyczne, bez prawdziwych kont
(regulamin gry zabrania automatycznego logowania; §6.3). Strażnicy:
`tests/test_plan.mjs` (red→green: 2/7 FAIL na starym planie),
`tests/test_gmcp_doc.mjs` (red→green: 1/7 FAIL — pole `desc`
dopisane do `Objects.Data`, obecne na drucie, nieudokumentowane
w spec forum t=740).
Aktualizacja 2026-10-03 (fala W2, krok 3): logika pluginu — `src/arkadia_arkszept/arkszept_logic.js`,
transliteracja 1:1 wycinka index.ts (repo A @ 6f9d75e): regexy gry (F3b), maszyna
parowania N/O/P (PAIR_OFFER/PAIR_ACCEPT/RESET_NOTIFY przez ContactMachine2),
szept tekstowy zaszyfrowany (seal/open Session2, armorPayload 1:1), echa serwera
(pendingSends + EchoTracker + TtlSet + noticedEchoes), błędy kontekstowe w oknie
3 s, TTL F9 + sweep, persistencja snapshotów (WIRE-v2 pkt. 11), telepatia
(dopełniacz → indeks odwrotny, cap 2 linie). Kontrakt logic↔shim zatwierdzony:
moduł czysty ESM (zero DOM/window/localStorage — IO przez deps), shim karmi
`onLine` → werdykt `pass`/`mask`/`replace`, komendy przez `onCommand`, notki
pomarańczowo przez deps.printLine. Bramkowanie comm w shimie (W2): ramki
gmcp_msgs typu `comm` nie trafiają do oryginalnego parsera — shim sklebia,
aplikuje werdykty i drukuje do `Output.buffer` jako `comm` (ścieżka klienta
www 1:1, kolor whisper z Char.Colors); bez handlera logiki bufor pre-module
fail-open (cap 200). Dowód red→green: `tests/logic.test.mjs` 9/9 (start 8/9
FAIL) — pełny round-trip kryptograficzny A↔B po drucie (X25519+AES-GCM,
WebCrypto), `tests/shim.test.mjs` przepisane na kontrakt W2 (16 testów);
bramka 294/294. Uproszczenia fazy (konsument w kolejnych falach, protokół
bez zmian): głos/obraz przychodzące = wpis+notka placeholder (odtwarzanie W5),
reakcje = toggle lokalny bez multicast (W4), UI panelu = zdarzenia
`deps.onEvent` (W3), `/arkszept` w W2 zjada komendę z notką o panelu;
kolorowanie obcego echa pomarańczowo (colorWhole) przesunięte do W3 (werdykt
`replace` niesie już tekst). FILES zipa: +arkszept_logic.js (15 wpisów).
Aktualizacja 2026-10-04 (fala W3, zamknięcie — 5 kroków: kontrakt foreign, panel,
main, leg harnessu + fixup unseen): (1) werdykt `replace` niesie flagę `foreign`
— obce echo koloruje shim ANSI 38;5;208 (port `colorWhole` z index.ts L1633;
drut nietknięty, zmiana UI-kontraktu wg decyzji 2026-10-04). (2) Panel
`arkszept_panel.js` — shadow DOM (izolacja od styli strony), lista kontaktów
(sort po aktywności, avatar djb2, badge, podgląd, szukajka), historia
(bubbles + statusy + info), kompozer (Enter=wyślij, Shift+Enter=nl, gate
`paired || !encryptOut`), strefa parowania Sparuj/Akceptuj/Napraw/Usuń jako
kliki na prawdziwej logice; zakres świadomie bez kontrolek per-kontakt (W4),
głosu/obrazu (W5/W6), reakcji (W7); devDep jsdom + `npm ci` w workflow; FILES
zipa 16 wpisów. (3) `arkszept_main.js` — forwarder `deps.onEvent` → panel
(koniec ring bufferu 50), `/arkszept` = `panel.toggle()` przez bramkę komend,
sweep TTL unref-owany. (4) Leg harnessu `arkadia-dargoth-testy` @ 6d7d8fcc —
re-sync mirrora (pin a79198a4, +panel), adapter `withDom` (jsdom na Clock,
panel jak w main), 5 scenariuszy panelowych przez fake-serwer (/arkszept
toggle, Sparuj→Akceptuj po szynie, Enter = szyfrogram na drucie + jawka w
historii, badge, restart na wspólnym storage). (5) Fixup: `unseenCount` w
logice (dostawa +1, wysyłka zeruje — w Dargothu robi to warstwa triggerów,
w www jedynym konsumentem jest panel); bugfix plain-send (gate `session.active`
z W2 przed gałęzią `encryptOut` — plain nie wymaga parowania, rozjazd
wykryły testy panelu). Dowody red→green: foreign (logic 8/9 + shim 22/23 na
starym), panel (ERR_MODULE_NOT_FOUND), main (3/3 FAIL na starym mainie),
unseen (badge = null w lecie harnessu). Bramki: www 309/309, harness 436
passed / 3 skipped, kontrole negatywne OK, CI zielone na wszystkich commitach
(d16ae99e, f674785e, a1f43cf8, a79198a4, 6d7d8fcc).
Aktualizacja 2026-10-04 (fala W2, krok 4 = leg www w harnessie, zamknięcie W2):
`arkadia-dargoth-testy` @ 8442627e — (a) mirror `engines/www-arkadia_arkszept/`
(te 15 plików z FILES, pin d5ea4bf) ze strażnikiem
`tests/www-arkszept-mirror-sync.test.mjs` (pin commit + sha256 14 plików
źródłowych + komplet FILES — ta sama konwencja co strażnik mirrora Dargotha),
(b) adapter `engine/arkszept-www.mjs` (`makeWwwInstance`: czysta logika ESM
z lustra związana z fake-serwerem Arkadii, Clock i storage — zero jsdom/vm,
komendy lecą przez `server.send`, linie przez `receiveLine` z werdyktem
widoczności, sweep co 1 s po clocku jak `arkszept_main.js`), (c) 6 scenariuszy
drucianych `tests/arkszept-www-wire.test.mjs`: parowanie N/O/P po szynie
(echa/dostawy zmaskowane, zero jawnego śladu szyfrogramu), szept zaszyfrowany
(marker 123ABD na drucie, jawka 1:1 u odbiorcy, echo = delivered), okno błędu
kontekstowego 3 s (mask w oknie, pass sieroty po clock.advance(3100)), TTL
na wirtualnym zegarze (sweep usuwa wpis po 31 s), persistencja snapshotu
(nowa instancja na współdzielonym storage widzi sparowany), bramka `/arkszept`.
Dowód red→green: test druciany RED przed adapterem (ERR_MODULE_NOT_FOUND);
komplet harnessu 431 passed / 3 skipped, kontrole negatywne OK, CI zielone.
Aktualizacja 2026-10-03 (fala W2, krok 1): moduły ESM w repo B —
sekcja 3.1 skopiowana 1:1 (11 plików bajt-w-bajt: wire/vos/webm/ios/emoji/
kodeki WASM/avif + `THIRD-PARTY-NOTICES.md` + `docs/` z wektorami), 16 plików
testów node przeniesionych ze zmianą wyłącznie prefiksu importów
(`"../X.js"` → `"../src/arkadia_arkszept/X.js"`; ścieżki wektorów bez
zmian), strażnik świeżości base64 WASM przeniesiony z pythona do node
(`tests/vos-wasm.test.mjs`). Loader zgodnie z §3.2: manifest z
`web_accessible_resources`, `arkszept_main.js` jako punkt montowania grafu
modułów, lista FILES zipa rozszerzona (zip release'owy odtwarzany dopiero
przy wydaniu, nie w tej fali). red→green: 2/4 FAIL w
`tests/loader.test.mjs` + 1/2 FAIL w `tests/vos-wasm.test.mjs` + pinezka
planu FAIL przed zmianą; pełna bramka po. (Uwaga: blok przywrócony w kroku 3 —
wcześniejszy zapis wypadł w wyścigu równoległych edycji tego samego pliku;
§3.2 i pinezki były na miejscu, więc bramka i CI były zielone.)
Aktualizacja 2026-10-03 (fala W1): shim drutu w arkszept.js — hook
`Gmcp.parse_option_subnegotiation` z akumulacją per `type` do `'\n'`
(port `pendingMsgTails`/`flushMessageBuffer` Dargotha; granica paczki =
zmiana typu albo prompt; strip ANSI przez `ANSI_RX` przed dostarczeniem
linii), hook `Input.send` (pusta brama komend — fale W2+ rejestrują
handlery), `sendQuiet` (`Client.send` + CRLF na żywym buildzie klienta,
fallback `Input.send` z echem, degraded), guardy `typeof` na wszystkich
globalach, powierzchnia diagnostyczno-testowa `__arkszept_shim`.
Strażnik `tests/shim.test.mjs` — 14 testów vm na mockach globali
klienta (mid-line split, granice typów/prompt, strip ANSI, chain,
guardy braku globali, współistnienie z cudzym hookiem w stylu cal);
red→green: 10/14 FAIL przed implementacją. Smoke headless chromium na
żywej stronie `arkadia.rpg.pl` (bez logowania, zgodnie z §6.3):
rozszerzenie załadowane, hooki założone, zero błędów konsoli.
Status planu: W0 i W1 zaakceptowane zielonym światłem 2026-10-03 —
**kolejne fale wymagają osobnego zielonego światła**

## 1. Cel i zakres

Port szyfrowanych szeptów ArkSzept na oficjalnego klienta www Arkadii
(`arkadia.rpg.pl`) jako rozszerzenie Chrome (Manifest V3, content script
`world: MAIN`), wzorując się na istniejących rozszerzeniach autora
(`www-arkadia_cal`, `www-arkadia_truwer`).

Wymagania nadrzędne:

1. **Pełna interoperacyjność wire** — rozmowa www ↔ Dargoth musi działać
   bez żadnych wyjątków (ten sam format ramki, te same chunki).
2. **Port 1:1 „na ile się da”** — nic nie jest projektowane od nowa;
   każda logika z `arkadia-dargoth-arkszept` przechodzi albo wprost
   (plik 1:1), albo warstwowo (ta sama funkcja, inny adapter IO).
3. **Zero zmian protokołu** — protokół ArkSzept v1 (spec v1.8) jest
   zamrożony; port go konsumuje, nie modyfikuje.
4. Zero danych wrażliwych i wulgaryzmów w repo (skan przy każdym gate).

## 2. Stan wiedzy o platformie (zweryfikowane 2026-10-02, rozszerzone 2026-10-03)

### 2.1. Jak działają istniejące rozszerzenia www

- `manifest.json` MV3 + jeden plik JS; content script `world: MAIN`,
  `run_at: document_idle` na `https://arkadia.rpg.pl/*`.
- Guard startowy na globalach klienta (`Input`, `Gmcp`, `Output`,
  `Text`), flaga `__arkadia_*_loaded__`, całość w IIFE.
- Hooki (podmiana funkcji na globalach klienta):
  - `Input.send(cmd)` — przechwyt komend własnych (`/pauza` itd.),
    reszta do oryginału;
  - `Gmcp.parse_option_subnegotiation(match)` — ramka GMCP jako string
    IAC…SE; można ją **modyfikować przed wyświetleniem** (cal kasuje z
    niej linie i pakuje z powrotem);
  - wysyłka bez echa: `window.client.sendCommand` z tłumionym
    `echoCommand` + fallback do zapamiętanego oryginału `Input.send`
    (w obecnym buildzie klienta `window.client` nie istnieje).
- Stan w `localStorage` **per postać** (klucz `currentCharacter` z
  klienta + prefiks pluginu; wspólne dane pod kluczem wspólnym).
- Auto-update **w kodzie rozszerzenia** (zweryfikowane w cal.js:17,1330-1445
  i truwer.js:12,1841-1990 — identyczny mechanizm w obu): stała
  `UPDATE_URL = 'https://isithunzi000.github.io/<repo>/index.json'`;
  ~1 s po starcie `fetch(UPDATE_URL, {cache:'no-store'})`; porównanie
  semver `versionNewer(remote, EXT_VERSION)`; nowsza wersja = overlay
  w stronie gry (z-index 99999) z przyciskiem Pobierz (fetch blob →
  download zip, fallback `window.open`) i „Później"; flaga
  `__arkadia_update_active__` + event `arkadia_update_dismissed`
  (nieszkodliwość równoległych rozszerzeń). **Brak `update_url` w
  manifeście** — rozszerzenie unpacked (Wczytaj rozpakowany) nie używa
  Chrome auto-update; użytkownik rozpakowuje nowy ZIP do tego samego
  folderu i odświeża ręcznie. `index.json` buduje `scripts/build.js`
  z `releases/` (guard wersji B2). Gh Pages serwuje z ACAO `*`, więc
  fetch ze strony gry działa (cal/truwer tak żyją na produkcji).
- CI: `scripts/build.js` + `make_release_zip.py` + testy `node:test`;
  zipy release'owe w repo pod `releases/`.

### 2.2. Wnętrze klienta www (`client.min.js`, zweryfikowane)

- `Input.send(cmd)` — brama komend (dzieli po `\n`, zmienne, blokada
  aliasów → `Output.send(style_blocked_command)`).
- `Gmcp.parse_option_subnegotiation(match)` — parser ramek GMCP.
- `Output.send(html, type)` — wyjście do okna (`type: "command"`).
- `Client.send(str)` — surowy zapis do socketu (dokleja `\r\n`);
  **limit ~45 000 znaków na ramkę GMCP** (`!(a.length>45e3)`).
- `Client.options.echo` — opcja echa komend.
- API klienta jest **prywatne i nieudokumentowane** — ryzyko
  współpracy z przyszłymi wersjami klienta (guardy obowiązkowe).
- Tekst gry przychodzi **wyłącznie** pakietami `gmcp_msgs`
  (`{type, text: base64}`; klient przy łączeniu sam wysyła
  `core.options.add ["base64_gmcp_msgs"]`); surowy tekst telnetowy
  z `Client.read` jest porzucany — klient wyświetla tylko GMCP.
- Sklejanie wielowierszowe dzieje się **po hooku**, na wyświetlaniu:
  kolejne ramki `gmcp_msgs` o tym samym `type` doklejane są do jednego
  wpisu `Output.buffer` (`text += atob(...)`); hook widzi każdą ramkę
  osobno — może zawierać fragment linii, całą linię albo kilka linii
  naraz (mid-line split między ramkami jest realny i po stronie www
  nikt go za hook nie łączy).
- Typy `gmcp_msgs` udokumentowane serwerowo (oficjalny wątek forum
  t=740): **szept i telepatia = `comm`**; pełna lista: `combat.avatar`,
  `combat.team`, `combat.others`, `emotes`, `comm`, `room.combat`,
  `room.long`, `room.short`, `room.item`, `room.exits`,
  `room.contents*`, `living.long`, `object.long`, `system`,
  `system.login`, `mail`, `editor*`, `notification*`, `prompt`,
  `other`.
- ANSI: linie szeptu noszą kolor użytkownika (`whisper` w
  `Char.Colors`, forum t=740) — hook musi stripować ANSI przed
  matchem markera i nakładać kolor z powrotem na odszyfrowany tekst.
- Źródło klienta Dargoth jest publiczne
  (`Delwing/arkadia-web-client-extension`, zweryfikowane 2026-10-03):
  `MudClient.flushMessageBuffer()` sklebia ciągłe ramki tego samego
  typu **przed** triggerami (`pendingMsgTails` per typ, granica paczki:
  zmiana typu albo prompt; dowód e2e: `gmcp-partial-line.spec.ts`),
  potem `Client.onLine` → `Triggers.parseMultiline` → `splitLines` →
  `parseLine` per linia → merge z powrotem w jeden blok wyświetlania.

## 3. Mapowanie 1:1 modułów

### 3.1. Przejście wprost (1:1, zero zmian, node --test przechodzi)

| Plik w rp | Rola | Uwagi |
|---|---|---|
| `wire.js` | protokół: ramki, armor, ratchet, Reassembler, EchoTracker, EntropyPool, Session2, ContactMachine2, budżety VoS | serce interoperacyjności; bez zmian |
| `vos.js` | wybór kodeka, tłumienie ciszy, warianty multicastu, capy | bez zmian |
| `webm.js` | muxer/demuxer WebM (po A3/A4) | bez zmian |
| `ios.js` | obrazki IoS (overhead, kapsułka) | bez zmian |
| `arkszept_codec2.js`, `arkszept_opus.js`, `vos_wasm.js` | adaptery WASM kodeków | bez zmian |
| `avif_enc.js`, `avif_wasm.js` | enkoder AVIF | bez zmian (pliki generowane) |
| `emoji.js` | emoji reakcji | bez zmian |
| `docs/ARKSZEPT-v1.md`, `docs/ARKSZEPT-v2.md` | spec protokołu | kopiowane jako źródło prawdy; www nie zmienia speca |
| `docs/WIRE-v2.md` | spec drutu (ramki, armor, ratchet) | kopiowane jako źródło prawdy; bez niego W2 stoi na czytaniu kodu zamiast speca |
| `docs/UI-v2.md`, `docs/UI-v3.md`, `docs/PORT.md` | referencja UI i portu | kopiowane dla fal W3/W4 (zachowania do zachowania 1:1) |
| `docs/arkszept-wasm/` (całe drzewo, łącznie z `wektory/`) | źródła binariów WASM + receptura + złote wektory | obowiązkowe: bez nich `build_wasm_b64.py` nie ma czego regenerować, a strażnik świeżości base64 nie ma jak weryfikować. Wektory (`op6_wasm.bit`, `vos_v18_*.armor`, `wasm_*.c2`) to twarda zależność 8 testów node — bez nich wire3/vos-codec/vos-multipart/opus-golden padają z ENOENT |
| `THIRD-PARTY-NOTICES.md` | licencje third-party (opus, codec2, avif) | wchodzi do zipa release'owego — wymóg licencyjny |

### 3.2. Transformacja nazwana (bez logiki)

| Źródło | Cel | Charakter zmiany |
|---|---|---|
| `plugin.json` | `manifest.json` (MV3) | metadane + content script; zero logiki |
| `scripts/build_zip.py` | `scripts/make_release_zip.py` | wzorzec cal/truwer: deterministyczny zip (FIXED_DATE 1980-01-01, STORED, sortowane wpisy, podwójny build = identyczny SHA-256); zmieniają się tylko PKG i lista plików (~15 plików JS zamiast 2) |
| — (CI Pages) | `scripts/build.js` | wzorzec cal/truwer: wybór najnowszego wersjonowanego zipa z `releases/`, guard spójności wersji (nazwa zipa == EXT_VERSION w źródle == version w manifest.json), kopia do `dist/`, zapis `index.json`. **Konwencja sztywna:** guard czyta regexem `var EXT_VERSION\s*=\s*'([^']+)'` — główny JS www musi deklarować dokładnie `var EXT_VERSION = 'X.Y.Z'` (var + apostrofy, nie const/cudzysłowy), plus nagłówek `// arkadia_arkszept vX.Y.Z \| DD-MM-YYYY` i `var EXT_DATE` — inaczej CI padnie w guardzie |
| `scripts/stamp_build_date.py` | `scripts/stamp_build_date.py` | wzorzec cal/truwer: stempel `EXT_DATE` + nagłówek `// arkadia_arkszept vX.Y.Z \| DD-MM-YYYY` w głównym JS **przed** zipem. Brak konfliktu z determinizmem: stempel to treść źródła ustalana w dniu release'u; zip z tego samego źródła zawsze daje ten sam SHA-256. Strażnik: `stamp.test.mjs` |
| `scripts/build_wasm_b64.py` | `scripts/build_wasm_b64.py` | przechodzi 1:1 — regeneracja `vos_wasm.js`/`avif_wasm.js` z `docs/arkszept-wasm/`. Binaria zostają w base64 w bundle JS: content script world MAIN nie pobiera `.wasm` przez `web_accessible_resources` (origin rozszerzenia), WebAssembly z base64 działa od razu |
| — (MV3/ESM) | loader modułów w `arkszept.js` + `arkszept_main.js` | skrypt treści MV3 jest klasyczny i nie załaduje modułów ESM (`wire.js`/`vos.js`/…; `vos_wasm.js` używa `import.meta.url`); `arkszept.js` wstrzykuje `<script type="module" src="chrome-extension://<id>/arkadia_arkszept/arkszept_main.js">`, manifest dostaje `web_accessible_resources: ["arkadia_arkszept/*.js"]` dla `https://arkadia.rpg.pl/*`; baza URL z `chrome.runtime.getURL('arkadia_arkszept/')`, fallback `document.currentScript.src` (chrome.runtime bywa niedostępny w world MAIN); arkadia.rpg.pl nie wysyła nagłówka CSP (curl 2026-10-03), więc tag `module` przechodzi; strażniki: `tests/loader.test.mjs` |

### 3.3. Port warstwowy — `index.ts` (8047 linii @ 6f9d75e) → warstwy www

Zasada: logika przechodzi 1:1 (te same funkcje, te same nazwy tam gdzie
się da); wymieniane są wyłącznie adaptery IO.

| Warstwa rp | Gdzie trafia w www | Charakter |
|---|---|---|
| rejestr triggerów (`ECHO_RE`, `TELEPATHY_ECHO_RE`, `ERR_*`, GMCP-in) | hook `Gmcp.parse_option_subnegotiation` → regexy 1:1 na liniach `payload.text` (base64) | adapter IO; regexy bez zmian; shim **sam sklebia ramki per `type` do `'\n'`** (Dargoth robił to w `flushMessageBuffer` przed triggerami — www hook widzi surowe ramki), strip ANSI przed matchem, kolor `whisper` z powrotem po dekrypcji |
| maskowanie echa (D1) | kasowanie linii z ramki przed przekazaniem do oryginalnego parsera | prostsze niż w Mudlecie |
| aliasy/komendy pluginu | hook `Input.send` (wzór `/imperium` z cal) | adapter IO |
| `api.send` / wysyłka ramek | `Input.send` / `Client.send` z tłumionym echem (wzór z truwera) | adapter IO |
| echo resolution A1 (pendingKey/ctlKey/resolvePendingKey) | przechodzi wprost z logiką | 1:1 |
| kontakty, sesje, parowanie, ratchet UI, historie, TTL, multicast, reakcje, delete, budżety VoS | moduł logiki (kopiowany z `index.ts`, czysty JS bez DOM tam gdzie to możliwe) | 1:1 logika |
| UI (popup Dargotha, renderHistory, renderContactList, panele) | panel float/dock w stylu truwera (DOM, dark/light, drag/resize) | port renderowania; zachowane zachowania i przepływy |
| storage Dargotha (snapshoty sesji pkt 11) | `localStorage` per postać z prefiksem | adapter; semantyka bez zmian |
| adaptery audio Dargotha | `getUserMedia` + Web Audio | adapter minimalny: index.ts już używa browser-native (`AudioContext` ×10, `MediaRecorder` ×7, `getUserMedia` — zweryfikowane); vos.js już izoluje kodeki |
| WebCrypto Dargoth | `crypto.subtle` (wire.js ma `createWebCryptoCrypt`) | adapter już istnieje |
| `colors.fromHex` ×2 (output.print pomarańczowy, colorWhole) | stały kolor CSS w panelu | adapter trywialny — niewymieniony wcześniej, dopisany po audycie |
| `team.getMembers` + `objects.getObjectsOnLocation` ×1 (celowanie multicastu, rp index.ts:4785–4797) | shim zbiera ramki `Objects.Nums`/`Objects.Data` w hooku `Gmcp.parse_option_subnegotiation` i utrzymuje **własny stan** (port ~80 linii wycinka TeamManager/ObjectManager Dargotha: nums = replace, data = merge per id, `team===true` wchodzi z `desc`, `team===false` usuwa po mapowaniu id→nazwa) | semantyka 1:1 z Dargoth; bez czytania `Game.data` klienta (ta sama zasada co akumulacja ramek `comm`); guard identyczny jak w rp (`apiRef && apiRef.team ? … : []`) — legalna degradacja do `[]`. Klient www sam parsuje te pakiety do `Game.data.objects` (potwierdzone w client.min.js), więc dane na drucie są; źródło danych **domknięte analizą 2026-10-03**, design + testy (jednostkowe semantyki stanu + macierz harnessu: istniejące scenariusze multicast dostają drugi silnik) przypisane do W4 |

Cała powierzchnia Dargotha zamknięta w 13 punktach (audyt 2026-10-03):
9× `triggers.register`, 1× `aliases.register`, 3× `command.send(…, false)`,
`output.print` + `AnsiAwareBuffer`, `colors.fromHex` ×2, popup ×2
(`registerPersistentPopup`, `addPopupMenuEntry`), `team.getMembers`,
`getObjectsOnLocation`. Każdy ma adapter powyżej albo łagodną degradację.

## 4. Decyzje (podjęte 2026-10-02)

1. **Osobne repo** `www-arkadia_arkszept` (prywatne obecnie,
   publiczne w przyszłości — plugin jest prywatny); wersjonowanie
   rozszerzenia niezależne od wersji dargothowej
   (start 1.0.0; wersja protokołu pozostaje v1 / spec v1.8).
2. **CHUNK_SIZE 3736 bez zmian** — plugin powstał na Dargotha i to on
   definiuje ograniczenia drutu; www respektuje 3736 mimo że klient www
   znosi ~45k. Żadnej „zgodności z Mudletem" — w tym projekcie nie ma
   Mudleta.
3. **Nie zmieniamy wire** — jeden protokół, jeden mechanizm, różnica to
   tylko klienci (Dargoth ↔ www). Brak jakichkolwiek flag www;
   detekcja partnera wyłącznie przez protokół (jak dotychczas).
4. **Licencja AGPL-3.0** jak w pozostałych repo autora.
5. **Dystrybucja bez Chrome Web Store** — identyczna jak dla
   www_cal/www_truwer: zip MV3 z repo. Repo prywatne do czasu
   upublicznienia pluginu.
6. **Język rozszerzenia**: JS (ES2020), bez TypeScript — zgodnie z
   konwencją www_cal/www_truwer; `index.ts` służy jako źródło logiki
   do transliteracji, nie jako plik budowany.
7. **Auto-update dokładnie jak w cal/truwer** — ten sam mechanizm co w
   §2.1: check w kodzie rozszerzenia (`UPDATE_URL` → GitHub Pages
   `index.json` → overlay z downloadem nowego ZIP-a, ręczny reload
   unpacked). Żadnego `update_url` w manifeście. Repo jest prywatne tylko
   przejściowo; po upublicznieniu Pages zaczyna działać bez żadnych
   zmian w kodzie i konfiguracji.

## 5. Fale (każda fala = osobne zielone światło)

### W0 — scaffold repo (bez logiki pluginu)

Audyt 2026-10-03: "pusty zip" jest niewykonalny — przenoszony wzorzec
`build.js` robi exit(1) przy pustym `releases/`, a strażnicy czytają
zip. W0 zasiewa szkielet jak cal/truwer przy 1.0.0.

- Struktura jak `www-arkadia_truwer`: `src/arkadia_arkszept/`
  (źródła w drzewie — testy modułów działają na src/, strażnicy
  metadata/build/stamp czytają zip z `releases/` — obie konwencje
  współistnieją), `releases/`, `scripts/`, `tests/`.
- **Zasiew 1.0.0:** `src/arkadia_arkszept/manifest.json` (MV3, szkielet
  bez update_url — autoaktualizacja w kodzie per §2.1,
  matches arkadia.rpg.pl, world MAIN) + `src/arkadia_arkszept/arkszept.js`
  — szkielet IIFE z guardem globali i konwencją wersji z §3.2:
  nagłówek `// arkadia_arkszept v1.0.0 | DD-MM-YYYY`,
  `var EXT_VERSION = '1.0.0'`, `var EXT_DATE = 'DD-MM-YYYY'`
  + check aktualizacji per analogia §2.1 (`UPDATE_URL`,
  `versionNewer`, overlay z downloadem — infra jak w cal/truwer,
  nie logika pluginu).
  Zero logiki pluginu.
- `releases/arkadia_arkszept_1_0_0.zip` zbudowany `make_release_zip.py`
  (deterministyczny, FIXED_DATE 1980-01-01) i zacommitowany — bez
  zasiewu Tests i Pages nie mają czego czytać.
- **Dwa workflowy** (nie jeden): `Tests` (node --test na każdy push,
  wzorzec `tests.yml` z rp) + `Pages` (build.js + deploy Pages na
  push `releases/*.zip`, wzorzec `build.yml` z truwer).
- Strażnicy: `tests/metadata.test.mjs` (czyta zip: nagłówek spójny z
  EXT_VERSION/EXT_DATE, manifest.version i nazwa zipa == EXT_VERSION),
  `tests/build.test.mjs`, `tests/stamp.test.mjs` (komplet jak cal/truwer).
- Skrypty wg sekcji 3.2: `make_release_zip.py`, `build.js` (CI Pages),
  `stamp_build_date.py` — wszystkie na wzorcu cal/truwer.
- `.gitignore` z `dist/` (truwer go nie ma — my dodajemy).
- Done: zielone CI (obie workflow), podwójny build zipa = identyczny
  SHA-256.

### W1 — shim drutu (hooki + wysyłka + echo)

- Adapter www: hook GMCP (rozpakowanie ramki, **akumulacja per `type`
  do `'\n'`** — semantyka `flushMessageBuffer` Dargotha: bez tego
  marker rozcięty między ramkami byłby niewykryty; strip ANSI),
  hook Input.send, wysyłka z tłumionym echem, guardy na brak
  globali klienta.
- Smoke test headless (chromium): rozszerzenie ładuje się na stronie
  klienta bez błędów, hooki założone.
- Done: hooki działają na żywej stronie; akumulacja przetestowana na
  mocku ramek z mid-line split; brak kolizji z cal/truwer.

### W2 — rdzeń tekstowy 1:1 (wire.js + sesje + szept)

- Przeniesienie plików z sekcji 3.1 (1:1) + modułu logiki.
- Parowanie N/O/P, szept tekstowy 1:1 www↔www.
- Testy node z rp przechodzą 1:1; test ręczny www↔Dargoth.
- Done: zaszyfrowany szept tekstowy między klientami www i Dargoth.

### W3 — UI panelu

- Panel float/dock (historia, kontakty, lista rozmów) w stylu truwera;
  storage per postać; renderHistory/renderContactList portowane.
- Done: pełny cykl rozmowy z UI, restart przeglądarki nie gubi sesji
  (snapshot pkt 11).

### W4 — echo resolution + kontrolki (A1–A7 w pakiecie)

- Port pendingKey/ctlKey/resolvePendingKey, WIPE/UNPAIR/DELETE/
  REACTION/RESET_NOTIFY, multicast z budżetami.
- Done: scenariusze kolizji echa przechodzą (regresje A1/A2), multicast
  per noga z agregatem (szeregowy, C1 counter+fp per noga), picker
  odbiorców (UI-v3 7.2), leg www 9 scenariuszy W4 w harnessie (50
  testów) z fixami portu 1:1 (del-leg, deleteIncoming F10, C3 reakcje
  per noga, noteSent na jawce).

### W5 — głosówki

- getUserMedia + Web Audio + vos.js/webm.js 1:1; kodeki WASM;
  odtwarzanie z autoplay preference.
- Done: głosówka www→Dargoth i z powrotem, wszystkie tiery; fala
  domknięta krokiem W5.7 — pełny zestaw repoB zielony 404/404
  (w tym twin produkcyjnego adaptera W5.6 i strażnicy tekstów
  głosowych, przegląd pinezek VoS z pythona).
- Krokowanie (decyzje zablokowane 2026-10-04, zielone światło W5):
  - **W5.0** domknięcie planu (ta sekcja + ryzyko 8 + pinezki strażnika).
  - **W5.1** logika toru wysyłki: kontrakt `deps.audio`
    (getUserMedia/MediaRecorder/AudioContext/decodeAudioFile/playWebm/
    playPcm wstrzykiwane wyłącznie z `arkszept_main.js`), drabinka
    kodeków z `vos.js`, wpis głosowy z bitstreamem, nogi szeregowe
    przez istniejący `sendMulticastLeg`, budżet per noga
    (`voiceBudgetBytes`), cap 10 s multicast / hard-stop solo,
    interlock encryptOut z twardym gatem, cooldown V6 120 s od
    pierwszej udanej nogi.
  - **W5.2** logika odtwarzania: placeholder `voicePending` (W2)
    zastąpiony decode+odtwarzaniem, kolejka autoplay (`vosPump`/
    `vosEnqueue`), `vosPurgeContact` w `wipe`.
  - **W5.3** panel: mikrofon w kompozerze, wskaźnik nagrywania,
    podgląd (odtwarzaj/wyślij/anuluj), dymek głosowy z ▶, mini-ikonka
    wyciszenia w wierszu kontaktu, ustawienia autoplay (globalny
    checkbox wg uproszczenia U6a), gate cooldownu na micu,
    **PTT i voice bind portowane razem z ustawieniami** (pełna
    parzystość z rp, nie odraczane).
  - **W5.4** adapter produkcyjny w `arkszept_main.js` (browser-native)
    + smoke test na żywej stronie (bez logowania, jak W1).
  - **W5.5** harness www-leg: `makeWwwInstance` z `deps.audio`
    (fake adapter z `makeFakeVos`), twiny 5 scenariuszy (vos 16,
    vos-etykiety 4, vos-file 8, vos-legs-guard 1, mute 5 = 34 testy).
  - **W5.6** twin produkcyjnego adaptera www na syntetycznym
    Web Audio w node (osobny krok końcowy; w Dargothu pokrywa
    `createWebVosAdapter`, w www nowy plik testowy).
  - **W5.7** strażnicy repoB (przegląd pinezek głosowych z pythona),
    zamknięcie fali w PLAN + tracker `[x] W5`.
- Granica modułów (decyzja 2026-10-04): logika = tor szyfrowany +
  kolejka autoplay + decyzje odtwarzania; panel = wyłącznie render i
  kliki; adapter audio = tylko `arkszept_main.js` (kontrakt `deps.audio`).
  Największe ryzyko fali: rp trzyma całość VoS w jednym `index.ts` —
  podział wykonywać konsekwentnie wg tej granicy.
- Twiny bez `fake-mic-stub`: dotyczy e2e Dargotha (chromium); www-leg
  ma determinizm z natury przez wstrzyknięcie adaptera (zapis w §6.3).

### W6 — IoS (obrazki)

- avif 1:1, podgląd, zoom overlay, revoke URL-e (teardown A5).
- Done: obrazek www↔Dargoth w obie strony; fala domknięta krokiem
  W6.7 — pełny zestaw repoB zielony 450/450 (w tym twin produkcyjnego
  adaptera W6.6 i strażnicy tekstów IoS, przegląd pinezek z pythona;
  korekta zaległości: aria-label przycisku obrazu 1:1 z rp U7c).
- Krokowanie (decyzje zablokowane 2026-10-05, zielone światło W6):
  - **W6.0** domknięcie planu (ta sekcja + ryzyko 9 + pinezki strażnika).
  - **W6.1** logika toru wysyłki: kontrakt `deps.ios`
    (decodeImage/encodeImage/createImageUrl wstrzykiwane wyłącznie
    z `arkszept_main.js`), `iosProcessBytes` 1:1 z rp (dekoduj →
    drabinka `IOS_PRESETS` → podgląd), interlock encryptOut z twardym
    gatem, cooldown I2 120 s globalny (timestamp przed pierwszym
    fragmentem, decyzja 28), caption ≤100 B, ramka IMAGE 0x04 przez
    istniejący tor szyfrowany, TTL-flag jak w rp.
  - **W6.2** logika odbioru: placeholder `imagePending` (W2) zastąpiony
    pełnym wpisem obrazu z blob URL, revoke URL-e (teardown A5)
    w wipe/TTL/sweep ewiccji.
  - **W6.3** panel: przycisk obrazu w kompozerze, gate z powodem
    + odliczaniem cooldownu, picker pliku + paste ze schowka,
    podgląd (caption, **toggle grayscale A3** z persistem per postać
    `arkszept.v3.ios.gray`), miniatura w dymku, **zoom overlay z klonem
    blob URL (audyt W9)**.
  - **W6.4** adapter produkcyjny w `arkszept_main.js`
    (createImageBitmap/canvas/toBlob + WASM AVIF z warmup w `init()`)
    + smoke test na żywej stronie (bez logowania, jak W1/W5.4).
  - **W6.5** harness www-leg w testy-sync: twiny scenariuszy IoS
    + mirror-sync guard rozszerzony o nowe pliki źródłowe www.
  - **W6.6** twin produkcyjnego adaptera www na syntetycznym
    canvas/createImageBitmap w node (osobny krok końcowy, jak W5.6;
    fake adapter harnessu ≠ produkcja).
  - **W6.7** strażnicy tekstów IoS (przegląd pinezek z pythona),
    zamknięcie fali w PLAN + tracker `[x] W6`.
- Granica modułów (decyzja 2026-10-05, jak W5): logika = tor szyfrowany
  obrazu + cooldown + decyzje odbioru; panel = wyłącznie render i
  kliki; adapter obrazowy = tylko `arkszept_main.js` (kontrakt
  `deps.ios`).

### W7 — TTL, wipe, timed text, reakcje, delete

- Znikające wiadomości, reakcje, usuwanie, czyszczenie historii.
- Done: fala domknięta krokiem W7.4 — pełny zestaw repoB zielony
  476/476 (W7.1 revealTimed 1:1 rp L3447 + 5 testów; W7.2 panel:
  placeholder click-to-reveal F9, countdown M:SS, picker reakcji U7c
  z agregatem C3, akcja kasowania F10 + logika canReact/sendReaction/
  deleteLocal/canDeleteRemote; W7.3 harness 536/536: re-sync mirrora
  www do e5cdf05abd61, twiny reakcji 1:1 i lifecycle TTL po stronie
  www; korekta zaległości z audytu: tooltip interlocku kontrolki TTL
  przy encryptOut OFF 1:1 z rp U7a L2790-2795). Rozjazdy odnotowane
  w strażnikach W7.4: glif zegara zamiast swIcon (brak rezerwy ikon
  w www), countdown jako span obok mety textContent, menu TTL z W4
  zamiast osobnego widoku rp (ta sama funkcja).
- Fundamenty z fal W2/W4/W6 (nie krokowane ponownie): tor TTL w
  wysyłce (TEXT_TIMED 0x05, `ttlSec`/`expiresAt` wpisów własnych,
  revealed przy wysyłce), wipe z teardown revoke URL-e (F-4c),
  `reactionIncoming` + togglowanie reakcji na wpisach i nogach
  multicastu, dispatch ramki `delete` z meta echa, menu TTL z
  presetami (W4), `sweepExpired` z revoke obrazów (W6.2).
- Krokowanie (decyzje zablokowane 2026-10-05, zielone światło W7):
  - **W7.0** domknięcie planu (ta sekcja + ryzyko 10 + pinezki
    strażnika w `plan.test.mjs`).
  - **W7.1** logika: `revealTimed` 1:1 z rp (odbiorca: `expiresAt`
    dopiero przy odsłonięciu wpisu, clamp unseen — F9), tombstone +
    epoch guard fp8 dla zdalnego kasowania (F10: kasowanie działa
    tylko na wpisy bieżącej epoki sesji), `doDeleteRemote` (ramka
    DELETE z licznikiem wpisu i fp sesji, generic echo), sweep z
    clamp unseen. Inwentarza źródła rp: `revealTimed` L3447,
    `sweepExpired` L3457, `doDeleteRemote` L5433.
  - **W7.2** panel: placeholder TTL click-to-reveal z countdown
    (format ⏳ jak F9 `test_countdown_format`), TTL view (scroll
    top, F9), picker reakcji (siatka emoji jak U7c) + wiersz reakcji
    na dymku z agregatem multicast (C3 „😊 Imię · 👍 Imię2"), akcja
    usuwania wpisu z UI (kasowanie zdalne bramkowane na bieżącej
    epoce sesji — F10 `test_remote_delete_gated_on_current_session`).
  - **W7.3** harness www-leg w testy-sync: twiny lifecycle TTL (F9),
    timed text (TEXT_TIMED 0x05 end-to-end), wipe, reakcje 1:1 —
    z inwentarza W7.0: po stronie www brak twinów TTL/timed/wipe
    (istnieją jedynie del-1of1, mc-delete, mc-reactions, emoji).
  - **W7.4** strażnicy tekstów W7 (przegląd pinezek F9/F10/U6c/U7c
    z pythona), zamknięcie fali w PLAN + tracker `[x] W7`.
- Granica modułów (decyzja 2026-10-05, jak W5/W6): logika = epoch
  guard, tombstone, reveal, sweep, wysyłka reakcji/kasowania; panel
  = wyłącznie render countdown, picker reakcji i akcje; największe
  ryzyko fali: epoch guard zależy od przywracania sesji z LS
  (ryzyko 5) — testy praktyczne reconnecta w W7.1.
- Done: pełna parzystość funkcji z rp v4.0.2.

### W8 — release 1.0.0

Fala zamknięciowa: prawdziwy zip release'owy + README + publikacja.
Dystrybucja wyłącznie przez GitHub Pages — **bez GitHub Release**
(decyzja D1, 2026-10-06: cal/truwer/treningi mają 0 GitHub Releases;
aktualizacja = `index.json` na Pages + powiadomienie w rozszerzeniu —
ArkSzept www działa tak samo **per analogia**, dyrektywa gracza).

Krokowanie:

- **W8.1**: `THIRD-PARTY-NOTICES.md` do `src/arkadia_arkszept/` (kopia 1:1
  z korzenia repo, decyzja D2 — skrypt `make_release_zip.py`, lista FILES
  i mirror harness już go tam oczekują; korzeń zostaje) + prawdziwy
  `releases/arkadia_arkszept_1_0_0.zip` (18 plików, D3; determinizm:
  podwójny build = identyczny SHA-256) + strażnicy publikacji (port
  `test_publication.py` rp: opis manifestu, wersja
  EXT_VERSION==manifest==nazwa zipa, notices kompletne w src i obecne
  w zipie, LICENSE, brak notek prywatnych w README).
  UWAGA: Pages już żyje z zip-stubem 3-plikowym (`index.json` z
  2026-10-03 na niego wskazuje) — podmiana zipa w W8.1 naprawia
  publikację.
- **W8.2**: `README.md` (D5: styl README Dargotha, bez zbędnego lania
  wody; szkielet sekcji per analogia z cal/truwer/treningi — Instalacja /
  Aktualizacja / Użycie / Znane ograniczenia / Licencje / Dla maintainera;
  wyłącznie różnice techniczne www vs Dargoth: instalacja unpacked
  zamiast uploadu do edytora, aktualizacja nadpisz-ten-sam-folder + ↺
  zamiast usuń+import (import w Dargothu tworzy duplikat), architektura
  bootloader `arkszept.js` + moduły ESM + kodeki WASM, zgodność drutu
  1:1 z pluginem Dargotha) + strażnicy README (sekcje, link Pages, brak
  notek prywatnych) + re-sync mirrora harness (panel.js z W7.4 + pin
  bump na sha W8.1).
- **W8.3**: weryfikacja live (`index.json` na Pages + pobrany zip z
  SHA-256 zgodnym z lokalnym, CI zielone po obu pushach) + domknięcie
  PLAN + tracker `[x] W8`.

Ryzyka:

- **R1**: workflow Pages odpala się tylko przy zmianie `releases/*.zip`
  (W8.1) — README (W8.2) go nie ruszy; zip publikuje się przed finalnym
  README, bez szkody (README nie wchodzi do zipa).
- **R2**: zip ~5.6 MB (`avif_wasm.js` 4.6 MB) — większy niż cokolwiek u
  cal/truwer/treningi, ale Pages nie ogranicza repo tej skali.
- **R3**: mirror harness pinezkuje sha repoB — commit harness dopiero
  po znanym shai W8.1/W8.2 (kolejność: repoB → harness).
- **R4**: mount gubi zapisy — grep-verify po każdej edycji, edycje
  pythonem z asercjami (precedens W7.2/W7.4).
- **R5**: dyrektywa „zero wulgaryzmów i danych wrażliwych" — strażnik
  publikacji pinezkuje notki prywatne w README (port rp).

Done: release 1.0.0 opublikowany wyłącznie przez GitHub Pages (bez GitHub
Release, decyzja D1 per analogia cal/truwer/treningi). W8.1: prawdziwy zip
18-plikowy z notices (SHA-256 44fab357…, determinizm podwójnego buildu),
strażnicy publikacji 8/8, fix ESM/CJS builda Pages. W8.2: README
release'owe (strażnicy 10/10) + mirror harness zsyncowany (pin
8451a798c31c). W8.3: weryfikacja live (index.json + alias + SHA-256 zipa
z Pages zgodne z repo), CI zielone po każdym kroku, tracker [x].

## 6. Testy

**Zasada nadrzędna: 100% pokrycia — żaden test rp nie ginie.** Jeśli
trzeba coś portować, portujemy; jeśli dołożyć — dokładamy.

### 6.1. Testy node rp (234, ground truth @ 6f9d75e) — przechodzą 1:1 z modułami z sekcji 3.1

wire (test/2/3/4, crypt-adapter, estimate, ratchet), vos (codec, diet,
multipart, tier, vos), webm (vint), ios (codec), opus-golden —
uruchamiane w CI www-arkadia_arkszept bez zmian. Wymagają
`docs/arkszept-wasm/wektory/` w repo (8 testów czyta złote wektory —
bez nich ENOENT, zweryfikowane 2026-10-03).

### 6.2. Testy python rp (219) — portowane do node, plik po pliku

Wszystkie są strażnikami (czytają źródło jako tekst, pinezkują
zachowania regexami/asercjami), więc port = przepisanie każdego guarda
na `.test.mjs` przeciw ztransliterowanemu modułowi logiki (nazwy
funkcji zachowane wg sekcji 3.3, większość asercji przechodzi niemal
mechanicznie). Docelowo w www repo sam node:test — jeden toolchain,
zgodnie z konwencją cal/truwer.

**Grupa A — strażnicy logiki (188) → port 1:1 asercji do node:**

| Plik rp | Testów | Co pinezkują | Fala |
|---|---|---|---|
| `test_protocol.py` | 36 | protokół: brak maszynerii ACK, szyfrogram znika z ekranu, notki | W2/W4 |
| `test_ui.py` | 115 | zachowania UI: scroll z retry, D9-1, fala 6/F8, strażnicy tekstów | W3/W4 |
| `test_w3e.py` | 16 | decyzje W3e: ikony telepatii/autoplay | W3 |
| `test_w8_fala_c.py` | 4 | guardy F-6/F-10 | W4 |
| `test_pending_sends.py` | 10 | kluczowanie pendingSends per kontakt (A1/A2) | W4 |
| `test_ctrl_send_error.py` | 5 | atrybucja błędów per akcja kontrolna | W4 |
| `test_mc_leg_meta.py` | 2 | counter + fp sesji per noga multicastu | W4 |

**Grupa B — strażnicy infra (29) → adaptacja do realiów www:**

| Plik rp | Testów | Cel w www | Fala |
|---|---|---|---|
| `test_metadata.py` | 4 | spójność wersji manifest ↔ EXT_VERSION (+ guard w build.js) | W0 |
| `test_publication.py` | 8 | zip release'owy + README www | W8 |
| `test_repo_hygiene.py` | 3 | higiena repo www | W0 |
| `test_docs_audit.py` | 13 | audyt dokumentów portu (spec + notatki licencyjne) | W2 |
| `test_name_blocklist.py` | 1 | bloklista imion — koncepcja bez zmian | W0 |

**Grupa C — strażnik WASM (2) → przechodzi wprost:** `test_vos_wasm.py`
pilnuje świeżości base64 w `vos_wasm.js` — plik przechodzi 1:1, więc i
test (ścieżki dostosowane).

### 6.3. Nowa powierzchnia www — nowe testy (każda fala dobija swoje red→green)

- **W0**: strażnicy scaffoldu jak cal/truwer: `metadata.test.mjs`,
  `build.test.mjs`, `stamp.test.mjs` (trzech, nie dwóch).
- **W1**: testy shimów na mockach globali klienta (Input/Gmcp/Output),
  guardy braku globali, test nieszkodliwości łańcucha hooków z
  cal/truwer, test akumulacji per `type` na sekwencji ramek z
  rozciętą linią (mid-line split).
- **W2–W7**: testy modułu logiki (portowane z 6.2) + storage per postać.
- **E2E**: wyłącznie **syntetyczne** (mock-websocket + fake-serwer
  harnessu) — **bez prawdziwych kont** i bez automatycznego logowania
  (zabronione regulaminem gry; decyzja wiążąca 2026-10-03, owner).
  Headless chromium tylko do smoke ładowania strony bez sesji gry;
  ręczne scenariusze www↔Dargoth (dwie sesje gry) pozostają testem
  akceptacyjnym ownera, nie bramką CI.

### 6.4. Red→green

Obowiązuje każdą falę: test padający lokalnie przed fixem, RED w
komunikacie commita, zielone CI przed falą zależną. Dotyczy także
portowanych strażników: gdy guard z rp zaczyna pilnować ztransliterowanego
kodu, RED = guard padający na brak modułu/nazwy przed falą, która go
wprowadza.

### 6.5. Harness scenariuszowy (`arkadia-dargoth-testy`)

Repo `arkadia-dargoth-testy` to centralny harness testowy Dargotha:
**prawdziwy kod pluginu w vm** (TS → esbuild → jsdom), fake-serwer
Arkadii, wirtualny zegar, zero mocków logiki. Dziś: 33 pliki
`arkszept-*` (**249 przypadków vitest**) + e2e na prawdziwym kliencie
Dargoth (Playwright, mock-websocket: arkszept.spec + audity 1-7 +
media/multicast/telepatia/reakcje/vos6). Scenariusze dwuinstancyjne
(parowanie SAS, round-trip — na drucie tylko zbrojony szyfrogram, WIPE,
UNPAIR, RESET_NOTIFY, desync fail-open, restart ze snapshotem, re-pair,
skrzyżowane oferty, zagubione echo) + asercja regulaminowa (odebranie
NIGDY nie odpowiada) + kontrole negatywne (mutanty) + walidatory ZIP.
**To źródło prawdy behawioralnej — przy zasadzie „zero testów ginie"
scenariusze przechodzą na www, nie znikają.**

**Miejsce macierzy www:** `arkadia-dargoth-testy`, obok `truwer-parity`
(precedens 2026-09: rdzeń rozszerzenia www i rdzeń pluginu Dargoth w
identycznym deterministycznym środowisku, wyniki bajtowo identyczne).
Jedno źródło scenariuszy, dwa silniki (mirror Dargoth + kod www). Plugin
www to czysty JS ES2020 — ładuje się w vm **prościej** niż TS rp (bez
esbuild). Sterowanie: shim z W1 (mocki globali Input/Gmcp/Output +
localStorage) zamiast `api` Dargotha; te same fixtures, fake-serwer i
asercje w obu legach.

**Przypisanie scenariuszy do fal (red→green lokalnie, per fala):**
- **W2:** bind, engine-v3, escape, reinit-guard + główna suita arkszept
- **W3:** lista-layout, ui-polish, kompozer, w3b, w3e
- **W4:** formy-telepatia, multicast, mc-delete, mc-reactions,
  telepatia-limity, nosniki, del-1of1, interlock, emoji
- **W5:** vos (6 suit), fake-mic-stub, mute — twiny www-leg: vos,
  vos-etykiety, vos-file, vos-legs-guard, mute (34 testy); fake-mic-stub
  pomijany (e2e Dargotha — www-leg deterministyczny przez wstrzyknięcie
  adaptera); prod-adapter = nowy twin syntetyczny w W5.6
- **W6:** ios (4 suit)
- **W7:** reakcje, lifecycle-w8
- Kontrole negatywne portować z pierwszą suitą, którą pinezkują.
  Strażnik syncu (analog `arkszept-mirror-sync`): pin wersji www w
  harnessie + komplet plików — bump po każdym release www.

**Minuty Actions (twardo, zgodnie z polityką repo 2026-09-24):**
- leg www = vitest w vm, **bez przeglądarki** — tani; odpala się na
  triggerach `dargoth-testy`, **nie** na pushach repo www (jedno źródło
  scenariuszy, brak podwójnego palenia minut);
- repo www: Tests na push (node --test, sekundy) + Pages **tylko** na
  `releases/*.zip`;
- e2e www (opcjonalnie po W2): chromium na push / pełna macierz
  ręcznie + strażnik wzorowany 1:1 na `workflow-macierz.test.mjs`.

## 7. Ryzyka i świadome odstępstwa od 1:1

1. **Prywatne API klienta** — zmiana buildu klienta może złamać hooki;
   mitigacja: guardy `typeof`, wersjonowanie, szybki hotfix release.
2. **UI nie przechodzi 1:1 wizualnie** — popup Dargotha ≠ panel www;
   zachowania i przepływy 1:1, wygląd wg standardu truwera.
3. **Grupowanie ramek GMCP — ZAMKNIĘTE dowodem kodowym 2026-10-03**
   (`client.min.js` + `Delwing/arkadia-web-client-extension` + spec
   forum t=740): oba klienty sklebiają ciągłe ramki tego samego typu,
   ale www robi to **po hooku** (na wyświetlaniu), Dargoth **przed**
   triggerami. Wymóg portu: akumulacja per `type` do `'\n'` w shimie
   W1 + test na mocku z mid-line split (wzorzec `gmcp-partial-line`).
   Na grze zostaje wyłącznie standardowy test akceptacyjny W1.
4. **Równoległe rozszerzenia** — cal/truwer też hookują GMCP; kolejność
   łańcuchowa hooków musi być nieszkodliwa (test w W1).
5. **Sesja gry** — reconnect/reload karty: snapshoty LS przywracają
   sesje kryptograficzne, ale grace/clock-skew wymaga testu praktycznego.
6. **Web Audio w content script world MAIN (W5)** — getUserMedia/
   MediaRecorder/AudioContext działają w kontekście origin strony
   (`arkadia.rpg.pl`, HTTPS): zgoda użytkownika na mikrofon jest
   wymagana przy pierwszym nagraniu, a autoplay policy może wymagać
   gestu przed odtworzeniem. Mitigacja: smoke test na żywej stronie
   w W5.4 (bez logowania, jak W1), ręczne ▶ na dymku jako ścieżka
   obejścia polityki autoplay, preferencja autoplay 1:1 z rp (LS,
   domyślnie włączona). Drut i szyfrowanie nietknięte — ryzyko dotyczy
   wyłącznie warstwy audio przeglądarki.
9. **canvas/createImageBitmap w MAIN world (W6)** — dekodowanie
   i enkodowanie obrazu działa w kontekście origin strony
   (`arkadia.rpg.pl`): `createImageBitmap`, canvas 2d i `toBlob`
   zależą od polityk przeglądarki, blob URL od `createObjectURL`
   (CSP origin — brak wg curl 2026-10-03), a WASM AVIF startuje
   asynchronicznie. Mitigacja: warmup modułu WASM w `init()` (jak
   spare keys w logice), fallback WebP przez `toBlob` bez WASM
   (jak w rp), smoke test na żywej stronie w W6.4.
10. **Zegar klienta jako miara TTL (W7)** — `expiresAt` liczone
    lokalnie z `Date.now()`: clock-skew między stronami skraca lub
    wydłuża życie wpisu o różnicę zegarów nadawcy i odbiorcy.
    Mitigacja: clamp sweep (F9 `test_sweep_and_unseen_clamp`),
    TTL non-retroactive (włączony preset nie działa wstecz na stare
    wpisy), akceptacja zgodna z rp (`expiresAt` zawsze lokalne po
    stronie odbiorcy). Drut i szyfrowanie nietknięte — rozjazd
    wyłącznie kosmetyczny (wpis żyje krócej/dłużej o skew).

## 8. Zasady wiążące dla prac w tym repo

- Cała komunikacja i komunikaty commitów po polsku; pytania tekstem.
- Commit per krok; tracker checkbox w tym samym commicie.
- Zero wulgaryzmów, danych wrażliwych, prawdziwych imion postaci
  (bloklista rp), wzmianek o AI/narzędziach w treści repo.
- GitHub wyłącznie przez REST API + PAT z plików projektu; nigdy
  force-push; po 504/timeout — GET-weryfikacja przed retry.
- Tytuł release = tylko numer wersji; opis w body.
- Żadnego kodu pluginu przed zielonym światłem dla danej fali.

## 9. Tracker

- [x] W0 scaffold repo (zielone światło: 2026-10-03)
- [x] W1 shim drutu (zielone światło: 2026-10-03)
- [x] W2 rdzeń tekstowy 1:1 (zielone światło: 2026-10-03, leg www w harnessie 2026-10-04)
- [x] W3 UI panelu (zielone światło: 2026-10-04)
- [x] W4 echo resolution + kontrolki (zielone światło: 2026-10-04; checkbox doklejony w W5.7 — zaległość z zamknięcia fali)
- [x] W5 głosówki (zielone światło: 2026-10-04, domknięcie fali z W5.7)
- [x] W6 IoS (zielone światło: 2026-10-05, domknięcie fali z W6.7)
- [x] W7 TTL/wipe/timed/reakcje/delete (zielone światło: 2026-10-06, domknięcie fali z W7.4)
- [x] W8 release 1.0.0 (zielone światło: 2026-10-06, domknięcie fali z W8.3)
