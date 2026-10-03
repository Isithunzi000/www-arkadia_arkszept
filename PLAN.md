# ArkSzept www — plan portu 1:1

Repo: `Isithunzi000/www-arkadia_arkszept` (prywatne)
Źródło portu: `Isithunzi000/arkadia-dargoth-arkszept` @ v4.0.2 (commit `aaa14f9`, stan po fali naprawczej A1–A7)
Data planu: 2026-10-02
Status planu: do akceptacji — **bez zielonego światła nie powstaje żadna linia kodu pluginu**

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

## 2. Stan wiedzy o platformie (zweryfikowane 2026-10-02)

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
- Auto-update: JSON z GitHub Pages (`isithunzi000.github.io/<repo>/index.json`).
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

### 3.2. Transformacja nazwana (bez logiki)

| Źródło | Cel | Charakter zmiany |
|---|---|---|
| `plugin.json` | `manifest.json` (MV3) | metadane + content script; zero logiki |
| `scripts/build_zip.py` | `scripts/build.js` + `make_release_zip.py` | scaffold z `www-arkadia_truwer` |

### 3.3. Port warstwowy — `index.ts` (7996 linii) → warstwy www

Zasada: logika przechodzi 1:1 (te same funkcje, te same nazwy tam gdzie
się da); wymieniane są wyłącznie adaptery IO.

| Warstwa rp | Gdzie trafia w www | Charakter |
|---|---|---|
| rejestr triggerów (`ECHO_RE`, `TELEPATHY_ECHO_RE`, `ERR_*`, GMCP-in) | hook `Gmcp.parse_option_subnegotiation` → regexy 1:1 na liniach `payload.text` (base64) | adapter IO; regexy bez zmian |
| maskowanie echa (D1) | kasowanie linii z ramki przed przekazaniem do oryginalnego parsera | prostsze niż w Mudlecie |
| aliasy/komendy pluginu | hook `Input.send` (wzór `/imperium` z cal) | adapter IO |
| `api.send` / wysyłka ramek | `Input.send` / `Client.send` z tłumionym echem (wzór z truwera) | adapter IO |
| echo resolution A1 (pendingKey/ctlKey/resolvePendingKey) | przechodzi wprost z logiką | 1:1 |
| kontakty, sesje, parowanie, ratchet UI, historie, TTL, multicast, reakcje, delete, budżety VoS | moduł logiki (kopiowany z `index.ts`, czysty JS bez DOM tam gdzie to możliwe) | 1:1 logika |
| UI (popup Dargotha, renderHistory, renderContactList, panele) | panel float/dock w stylu truwera (DOM, dark/light, drag/resize) | port renderowania; zachowane zachowania i przepływy |
| storage Dargotha (snapshoty sesji pkt 11) | `localStorage` per postać z prefiksem | adapter; semantyka bez zmian |
| adaptery audio Dargotha | `getUserMedia` + Web Audio | adapter; vos.js już izoluje kodeki |
| WebCrypto Dargoth | `crypto.subtle` (wire.js ma `createWebCryptoCrypt`) | adapter już istnieje |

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
7. **Auto-update dokładnie jak w cal/truwer** — ten sam mechanizm, ten
   sam układ: update_url w manifestie → GitHub Pages z repo
   (`isithunzi000.github.io/www-arkadia_arkszept/index.json`). Wszystko
   budowane jak na gotowca publicznego. Repo jest prywatne tylko
   przejściowo; po upublicznieniu Pages zaczyna działać bez żadnych
   zmian w kodzie i konfiguracji.

## 5. Fale (każda fala = osobne zielone światło)

### W0 — scaffold repo (bez logiki pluginu)

- Kopia struktury z `www-arkadia_truwer`: `manifest.json` (szkielet
  z update_url na GitHub Pages repo), CI build/test, skrypty zip,
  `index.json` w GitHub Pages repo (placeholder — jak u cal/truwer).
- Strażnicy: `tests/metadata.test.mjs` (manifest: nazwa, wersja,
  matches arkadia.rpg.pl, world MAIN), `tests/build.test.mjs`.
- Done: zielone CI, pusty zip buduje się deterministycznie.

### W1 — shim drutu (hooki + wysyłka + echo)

- Adapter www: hook GMCP (roz pakowanie ramki, regexy 1:1 z rp),
  hook Input.send, wysyłka z tłumionym echem, guardy na brak
  globali klienta.
- Smoke test headless (chromium): rozszerzenie ładuje się na stronie
  klienta bez błędów, hooki założone.
- Done: hooki działają na żywej stronie; brak kolizji z cal/truwer.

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
  per noga z agregatem.

### W5 — głosówki

- getUserMedia + Web Audio + vos.js/webm.js 1:1; kodeki WASM;
  odtwarzanie z autoplay preference.
- Done: głosówka www→Dargoth i z powrotem, wszystkie tiery.

### W6 — IoS (obrazki)

- avif 1:1, podgląd, zoom overlay, revoke URL-e (teardown A5).
- Done: obrazek www↔Dargoth w obie strony.

### W7 — TTL, wipe, timed text, reakcje, delete

- Znikające wiadomości, reakcje, usuwanie, czyszczenie historii.
- Done: pełna parzystość funkcji z rp v4.0.2.

### W8 — release 1.0.0

- Zip MV3, GitHub Release (tytuł = numer wersji wg standardu repo),
  auto-update JSON, README z instrukcją instalacji, dokument portu.
- Done: release 1.0.0 opublikowany, auto-update działa.

## 6. Testy

- **Przechodzą 1:1 z rp** (node --test): wire, webm (A3/A4), vos —
  uruchamiane w CI www-arkadia_arkszept bez zmian.
- **Nowe**: strażnicy MV3/metadata (scaffold truwer), testy shimów na
  mockach globali klienta (Input/Gmcp/Output), testy storage per postać.
- **E2E**: ręczne scenariusze www↔Dargoth (dwie sesje gry); headless
  chromium tylko do smoke ładowania (pełny login gry w e2e — decyzja
  opcjonalna w W1).
- **Red→green** obowiązuje każdą falę: test padający lokalnie przed
  fixem, RED w komunikacie commita, zielone CI przed falą zależną.

## 7. Ryzyka i świadome odstępstwa od 1:1

1. **Prywatne API klienta** — zmiana buildu klienta może złamać hooki;
   mitigacja: guardy `typeof`, wersjonowanie, szybki hotfix release.
2. **UI nie przechodzi 1:1 wizualnie** — popup Dargotha ≠ panel www;
   zachowania i przepływy 1:1, wygląd wg standardu truwera.
3. **Rozmiar payloadów GMCP** — klient www dzieli/łączy linie w ramkach
   inaczej niż Dargoth (multi-line w jednej ramce); regexy działają
   wieloliniowo, wymaga weryfikacji na żywej grze w W1 (zanim W2
   zacznie się na tym opierać).
4. **Równoległe rozszerzenia** — cal/truwer też hookują GMCP; kolejność
   łańcuchowa hooków musi być nieszkodliwa (test w W1).
5. **Sesja gry** — reconnect/reload karty: snapshoty LS przywracają
   sesje kryptograficzne, ale grace/clock-skew wymaga testu praktycznego.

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

- [ ] W0 scaffold repo (zielone światło: __)
- [ ] W1 shim drutu (zielone światło: __)
- [ ] W2 rdzeń tekstowy 1:1 (zielone światło: __)
- [ ] W3 UI panelu (zielone światło: __)
- [ ] W4 echo resolution + kontrolki (zielone światło: __)
- [ ] W5 głosówki (zielone światło: __)
- [ ] W6 IoS (zielone światło: __)
- [ ] W7 TTL/wipe/timed/reakcje/delete (zielone światło: __)
- [ ] W8 release 1.0.0 (zielone światło: __)
