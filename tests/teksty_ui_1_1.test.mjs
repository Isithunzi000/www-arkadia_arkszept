// teksty_ui_1_1.test.mjs — fala W19: strażnik tekstów UI 1:1 z dargoth.
// dg = prawda źródłowa (repo/testy/engines/arkadia-dargoth-arkszept/index.ts).
// Guard statyczny źródła panelu: każdy wpis tabeli decyzyjnej ma
//   FORBIDDEN (stary tekst www, musi zniknąć) i REQUIRED (tekst dg, musi być).
// Wyjątki-TECH (klient www) są w ALLOWLIST — muszą ISTNIEĆ (stróż obu stron:
// pilnuje też, by poprawka ich nie zniszczyła).
// Decyzje zweryfikowane ręcznie względem dg (numery linii dg w komentarzach).
// Uruchamianie z katalogu www-plugin: node --test tests/teksty_ui_1_1.test.mjs
import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
// W25: www ma podzial na moduly (panel/logic/wire/...) — teksty UI zyja
// w kazdym z nich; guard skanuje CALY katalog zrodlowy www (straznik
// obu stron: forbidden i required i allowlist)
const SRC_DIR = path.join(HERE, "..", "src", "arkadia_arkszept");
const src = fs.readdirSync(SRC_DIR).filter((f) => f.endsWith(".js"))
  .map((f) => fs.readFileSync(path.join(SRC_DIR, f), "utf8")).join("\n");

// ---------------------------------------------------------------------------
// TABELA DECYZYJNA W19 — POPRAWKI (www zbiega do dg)
// forbidden: string unikalny dla starej wersji www (pusta = brak)
// required: fragment źródła, który MUSI wystąpić (tekst dg, kompozycja lub
//           wywołanie funkcji — po implementacji)
// ---------------------------------------------------------------------------
const POPRAWKI = [
  // W25: luki behawioralne z audytu W24 — port 1:1 z dg.
  // W25-F2: onboarding pustej rozmowy (dg renderEmptyOnboarding L3243-3268)
  {id: "W25-F2a", forbidden: null, required: '"Ta rozmowa nie jest jeszcze szyfrowana"'},
  {id: "W25-F2b", forbidden: null, required: '"Szyfrowane od Ciebie do rozmówcy — serwer gry nie widzi treści"'},
  // W25-F3: status multicast per noga (dg buildMcStatus L3566-3618)
  {id: "W25-F3a", forbidden: '"✓ dostarczono: "', required: '"✓ wysłano: " + sent.join(", ")'},
  {id: "W25-F3b", forbidden: '"Rozwiń statusy multicastu"', required: '"Rozwiń statusy per odbiorca"'},
  {id: "W25-F3c", forbidden: '" — usunięto u odbiorcy"', required: '" — wysłano żądanie usunięcia"'},
  {id: "W25-F3d", forbidden: null, required: 'mc-toggle'},
  // W25-F4: tarcza stanu szyfrowania (dg renderShield L3813-3824)
  {id: "W25-F4a", forbidden: null, required: '"Szyfrowanie wyłączone — wiadomości wychodzą jawnie"'},
  {id: "W25-F4b", forbidden: null, required: '"Rozmowa nie jest szyfrowana"'},
  {id: "W25-F4c", forbidden: null, required: '"Sparowano — zweryfikuj kod bezpieczeństwa"'},
  {id: "W25-F4d", forbidden: null, required: '"Połączenie zweryfikowane"'},
  {id: "W25-F4e", forbidden: null, required: 'shield-btn'},
  // W25-F5: pigulki w wierszach listy (dg renderContactList L3100-3160)
  {id: "W25-F5a", forbidden: null, required: '"Brak parowania z " + '},
  {id: "W25-F5b", forbidden: null, required: '"Szyfrowanie wyłączone — wiadomości do "'},
  {id: "W25-F5c", forbidden: null, required: '"Znikające wiadomości włączone"'},
  // W25-F6: znaczniki kanalu w meta wpisu (dg L3362-3376)
  {id: "W25-F6a", forbidden: null, required: '"Wiadomość szyfrowana"'},
  // W25-F7: galaz niezweryfikowanego parowania (dg renderBanner L3956-3959)
  {id: "W25-F7a", forbidden: null, required: '"Kod bezpieczeństwa do sprawdzenia — porównaj go z rozmówcą poza grą."'},
  {id: "W25-F7b", forbidden: null, required: '"Otwiera widok kodu bezpieczeństwa"'},
  // W25-D1: licznik linii telepatii (dg L4837)
  {id: "W25-D1a", forbidden: 'linesCounter.textContent = n + "/2"', required: '"linie: " + '},
  // W25-D2: aria-labels (dg L7571/L7725/L7647)
  {id: "W25-D2a", forbidden: null, required: 'setAttribute("aria-label", "Nagraj wiadomość głosową")'},
  {id: "W25-D2b", forbidden: null, required: 'setAttribute("aria-label", "Menu akcji")'},
  {id: "W25-D2c", forbidden: null, required: 'setAttribute("aria-label", "Lista kontaktów")'},
  // W25-D3: status unpair 1:1 dg L4530 (www wymyslilo wlasny)
  {id: "W25-D3a", forbidden: '"Usunięto parowanie: " + c.name', required: '"Parowanie usunięte"'},
  {id: "W25-D3b", forbidden: null, required: '"Parowanie usunięte — klucze sesji skasowane"'},
  // W25-D4: status repair 1:1 dg L4561 (www wymyslilo wlasny)
  {id: "W25-D4a", forbidden: '"Naprawiono szyfrowanie — sparuj ponownie: " + c.name', required: '"Wysłano żądanie naprawy"'},
  {id: "W25-D4b", forbidden: null, required: '"Wysłano żądanie naprawy — sparuj ponownie"'},
  // W25-D5: bramka mic disabled (dg voiceBindStart L2196-2198)
  {id: "W25-D5a", forbidden: null, required: '"Nagrywanie niedostępne"'},
  // W25-D6: drabinka skali w podglądzie obrazu (dg iosReencodeGray L7182)
  {id: "W25-D6a", forbidden: null, required: '"W tej skali obraz nie mieści się w limicie linii"'},
  // W25-F6b: znacznik (jawnie) przy wpisach jawnych (dg L3404)
  {id: "W25-F6b", forbidden: null, required: '"(jawnie)"'},
  // W22: audyt odwrotny — wyparte wynalazki www (dg = prawda, www = port
  // 1:1 co do literki; wyjątek legalny tylko dla konstrukcji klienta).
  // W22a: placeholder kompozera (dg L7780)
  {id: "W22a", forbidden: 'textarea.placeholder = "Szepcz… (Enter = wyślij)"', required: 'textarea.placeholder = "Treść szeptu"'},
  // W22b: szukaj kontaktu (dg L7643-7644)
  {id: "W22b", forbidden: 'search.placeholder = "szukaj…"', required: 'search.placeholder = "Szukaj"'},
  {id: "W22c", forbidden: null, required: 'search.setAttribute("aria-label", "Szukaj kontaktu")'},
  // W22d: etykieta tworzenia doBtn (dg L7847 — ▾ dokłada renderDoBtn)
  {id: "W22d", forbidden: 'doBtn.textContent = "Odbiorcy: — ▾"', required: 'doBtn.textContent = "Odbiorcy: —"'},
  // W22e: tooltip pozycji Ustawienia w menu (dg L7662)
  // www 1.3.0 (port dg 4.0.11): pozycja Ustawienia w menu zablokowana na
  // czas nagrywania — guard pilnuje galezi recMenu z tooltip-em blokady
  {id: "W22e", forbidden: '"Automatyczne odtwarzanie, bind nagrywania, tryb PTT"', required: 'recMenu ? "Ustawienia — dostępne po zakończeniu nagrywania" : "Ustawienia"'},
  // W22f: aria-label imgBtn (dg L7581; kolizję W15 rozwiązuje exact w e2e)
  {id: "W22f", forbidden: 'imgBtn.setAttribute("aria-label", "Dodaj obraz")', required: 'imgBtn.setAttribute("aria-label", "Wyślij obraz")'},
  // W22g: wynalazek hintu pustej historii — dg renderuje nic (brak gałęzi
  // !c); www ma już dg UX: [+ Dodaj kontakt] + status (dg L7652/L4591)
  {id: "W22g", forbidden: '"Wybierz kontakt z listy — albo dodaj: /arkszept w grze."', required: null},
  // W20: busy notice wyparty (nie istnieje w dg — pełna analiza UX w fali);
  // www pokazuje gałąź busy tylko w tooltipu emoji, bez pokrycia reszty
  // kontrolek, redundantny z linią statusu operacji
  {id: "W20", forbidden: '"Poczekaj na zakończenie operacji…"', required: null},
  // P1-P3: menu WIPE 1:1 z dg renderMenu (L4163-4165, L4203-4207)
  {id: "P1", forbidden: '"Wyczyść u obu stron"', required: '"Wyczyść rozmowę"'},
  {id: "P2", forbidden: '"Wyczyścić rozmowę u obu stron?"', required: '"Na pewno?"'},
  // P3 1.5.3: confirm menu-only 1:1 dg pendingConfirm — przycisk "Nie"
  // żyje w bloku pendingMenuConfirm (zmienna no), nie w starym wipeConfirm
  {id: "P3", forbidden: 'back.setAttribute("data-action", "wipe-cancel");\n        back.textContent = "Anuluj"', required: 'no.textContent = "Nie"'},
  // P4-P6: meta wiersza historii (dg renderHistory L3388-3414)
  {id: "P4", forbidden: '"(niedostarczono)"', required: '"(nie wysłano)"'},
  {id: "P4-legacy", forbidden: '" ✗ niedoręczono"', required: null},
  {id: "P5", forbidden: 'm += " ✓"', required: 'del.title = "Usuń wiadomość"'},
  {id: "P6", forbidden: '" ⏳ " + e.ttlSec + "s"', required: '"zniknie za "'},
  // P7: kasowanie per noga (dg L3604)
  {id: "P7", forbidden: '"Usuń u odbiorcy"', required: '"Wyślij żądanie usunięcia"'},
  {id: "P7b", forbidden: '"Usuwa wiadomość u Ciebie i u wszystkich odbiorców"', required: '"Wysyła żądanie usunięcia do wszystkich odbiorców i usuwa wpis lokalnie"'},
  // P8-P15: strefa parowania (dg renderBanner/renderShield L3903-3996)
  {id: "P8", forbidden: '"✓ Sparowano — porównaj kod bezpieczeństwa"', required: '"Sparowano z " + c.name + " — porównaj kod bezpieczeństwa"'},
  {id: "P9", forbidden: '"⚠ Klucze się rozminęły"', required: '"Nie można odszyfrować wiadomości — klucze obu stron się rozminęły. Kliknij „Napraw szyfrowanie” i sparuj ponownie."'},
  {id: "P10", forbidden: '"Wyślij RESET_NOTIFY"', required: '"Wysyła do rozmówcy sygnał naprawy i kasuje parowanie po Twojej stronie"'},
  // 3.8: aktualny dg rozróżnia zdalne UNPAIR od usuwania lokalnego.
  {id: "P11", forbidden: '"Rozłącz sesję szyfrowaną"', required: '"Wysyła UNPAIR i kasuje klucze dopiero po pomyślnej wysyłce"'},
  {id: "P12", forbidden: '"Zaakceptuj ofertę parowania"', required: '"Akceptuj otrzymaną ofertę parowania"'},
  {id: "P13a", forbidden: '"Wysłano ofertę — czekam na akceptację…"', required: '"Obie strony wysłały ofertę naraz — poczekaj, aż rozmówca zaakceptuje Twoją."'},
  {id: "P14", forbidden: '"Brak szyfrowanego połączenia"', required: '"Rozmowa niesparowana"'},
  {id: "P15", forbidden: '"Ustal szyfrowane połączenie"', required: '"Ustal szyfrowane połączenie z tym kontaktem"'},
  // P16: status przełącznika szyfrowania (dg L2948/L8064)
  {id: "P16", forbidden: '"Szyfrowanie włączone: " + c.name', required: '"Szyfrowanie szeptów włączone"'},
  // P17-P19: gate obrazu (dg renderIosButton L7035-7055)
  {id: "P17", forbidden: '"Obraz — sparuj najpierw"', required: '"Obrazy — sparuj najpierw"'},
  {id: "P18", forbidden: '"Obraz — wyślij"', required: '"Wyślij obraz"'},
  // P19a: tekst www już był zgodny (audyt) — tylko required (dg L7044)
  {id: "P19a", forbidden: null, required: '"Obrazy wymagają szyfrowania — włącz „Szyfruj szepty”"'},
  // P19b: nowa gałąź tele w gate obrazu (dg L7048)
  {id: "P19b", forbidden: null, required: '"Przez telepatię: max 2 linie"'},
  // P20-P26: podgląd obrazu (dg renderIosPreview L7212-7300)
  {id: "P20", forbidden: 'img.alt = "podgląd obrazu"', required: 'img.alt = "Podgląd obrazu po kompresji"'},
  // fala B4: meta przez imagePreviewLabel z ios_state.js (kontrakt:
  // final «AVIF · W×H · jakość Q»; stara konstrukcja «px q» wykarczowana)
  {id: "P21", forbidden: 'preview.maxDim + " px q" + preview.quality', required: 'imagePreviewLabel(preview, preview.lines, iosEta(preview.lines))'},
  {id: "P22", forbidden: '"Skala szarości — mniejszy rozmiar"', required: 'Wyślij w skali szarości (mniej linii)'},
  {id: "P23a", forbidden: 'capInput.placeholder = "podpis obrazu (opcjonalny)"', required: '"Podpis (opcjonalny):"'},
  // P23b: VOS zachowuje placeholder (dg L6704); wymagana etykieta VOS
  {id: "P23b", forbidden: null, required: 'className = "vos-caplabel"'},
  {id: "P24", forbidden: null, required: 'rec.textContent = "Do: " + c.name'},
  {id: "P25", forbidden: '"Obraz zawsze leci 1:1 — tylko do bieżącego kontaktu; wybór odbiorców z pickera multicastu jest ignorowany."', required: '"Obrazy wysyłasz zawsze do jednej osoby — do bieżącego kontaktu"'},
  {id: "P26", forbidden: '"Wyślij obraz do " + c.name', required: '"Wyślij obraz do rozmówcy"'},
  // P27-P28: zoom (dg iosOpenOverlay L7393-7413)
  {id: "P27", forbidden: '"Zamknij powiększenie"', required: 'ov.addEventListener("click"'},
  {id: "P28", forbidden: '"Kliknij, aby powiększyć"', required: null},
  // P29-P31: ustawienia (dg renderSettingsView L5109-5144, L7871)
  {id: "P29", forbidden: 'sub.textContent = "Bind nagrywania — klawisz szybkiego nagrywania wiadomości głosowej"', required: 'bindHead.textContent = "Bind nagrywania"'},
  {id: "P30", forbidden: null, required: 'apLabel.title = "Automatyczne odtwarzanie przychodzących wiadomości głosowych"'},
  {id: "P31", forbidden: null, required: '"Wyłącza tylko szyfrowanie wychodzące; ustawienie chwilowe'},
  // P32: przycisk Odbiorcy (dg L7847)
  {id: "P32", forbidden: '"Wybierz odbiorców wiadomości"', required: '"Odbiorcy — kliknij, aby zmienić"'},
  // P33: humanizacja powodów Pominięto (dg L2932-2944, L6746)
  {id: "P33", forbidden: '"Pominięto: " + plan.skipped.map((s) => s.name + " (" + s.reason + ")"', required: "humanizeSealReason"},
  // P35: status anulowania obrazu (dg L7300)
  {id: "P35", forbidden: null, required: '"Obraz anulowany"'},
  // --- W26-5: audyt ścieżka-po-ścieżce (luki z inwentarza stringów) ---
  // A: bramka głosowa 7+ linii (dg dispatchInner L1389-1398, V1 v1.8) —
  //    port bramki obrazu I1 na głos; dotąd www renderował głos 7+ linii
  {id: "W26A", forbidden: null,
    required: '"Wiadomość głosowa nie dotarła poprawnie — poproś o ponowne wysłanie"'},
  // B: checkbox "Enter wysyła" (dg buildContent L7883-7890) + pref globalny
  //    (dg L89/104/2130); www miało Enter=wysyłka na sztywno, bez wyboru
  {id: "W26B", forbidden: null,
    required: 'doc.createTextNode(" Enter wysyła")'},
  // C: title "Potwierdź akcję" na Tak menu wipe (dg renderMenu L4164)
  {id: "W26C", forbidden: null, required: 'yes.title = "Potwierdź akcję"'},
  // E: lokalny błąd multicastu "Nie wysłano do X" (dg 4.1.1), bez modelu dostarczenia.
  {id: "W26E", forbidden: '"Niedoręczono: "',
    required: 'parts.push("Nie wysłano do " + failed.map'},
  {id: "W26E2", forbidden: '"Niedoręczono do "', required: null},
  // F: sukces multicast = czysty pasek statusu (dg L6183-6184), potwierdzenie
  //    = mcStatus "✓ wysłano:" w historii (dg 4.1.1); www dopisywał
  //    własny "Wysłano do: ..." — odchylenie wyrównane
  {id: "W26F", forbidden: '"Wysłano do: " + targets.map', required: null},
  // G: menu ⋮ — sekcja sparowana 1:1 dg renderMenu L4190-4240: "Zweryfikuj"
  //    (SAS) + "Wyczyść rozmowę" widoczne TYLKO sparowanemu; www pokazywało
  //    wipe każdemu (bez sekcji paired) i nie miało verify wcale
  {id: "W26G", forbidden: null,
    required: 'mk("verify", "Zweryfikuj", "Otwiera widok kodu bezpieczeństwa", false'},
  // H: strefa parowania 1:1 dg renderPairZone L4018-4023: TARCZA+baner+menu;
  //    www miało dodatkowy tekstowy przycisk sas-toggle (port W13) — wyparty
  {id: "W26H", forbidden: 'mkBtn("ok sas-toggle"', required: null},
  // I: bramka form wysyłki tekstu — label aktywności 1:1 dg L5851; www miało
  //    skrót "(wysyłka)." (status widoczny dla użytkownika)
  {id: "W26I", forbidden: '"wysyłka")', required: '"wysyłka wiadomości")'},
  // --- W28: port ikon SVG 1:1 z dg (ARKSZEPT_ICON_PATHS L2507-2545 +
  //    swIcon L2547-2554) — emoji wyparte ze wszystkich miejsc panelu;
  //    tips/aria/bezwzgledna kolejnosc bez zmian (podmiana samego glifu)
  // W28a: SAS — strzałka tekstowa -> swIcon(arrow-back) (dg L3201)
  {id: "W28a", forbidden: '"← Wróć"', required: 'swIcon("arrow-back")'},
  // W28b: placeholder znikającej bańki — 🕐 -> swIcon(clock) (dg L3468)
  {id: "W28b", forbidden: '"🕐 Znikająca wiadomość — kliknij, aby odczytać"',
    required: 'bub.appendChild(swIcon("clock"))'},
  // W28c: wyciszenie głosu w wierszu — 🔇/🔊 -> speaker-off/speaker (dg L3109)
  {id: "W28c", forbidden: 'mt.textContent = c.voiceMuted ? "🔇" : "🔊"',
    required: 'swIcon(c.voiceMuted ? "speaker-off" : "speaker")'},
  // W28d: znacznik kanału — 🔒 -> lock-closed (dg L3365)
  {id: "W28d", forbidden: 'chan.textContent = "🔒"', required: 'swIcon("lock-closed")'},
  // W28e: nośnik telepatia — 🔮 -> telepathy (dg L3374)
  {id: "W28e", forbidden: 'chan.textContent = "🔮"', required: 'swIcon("telepathy")'},
  // W28f: tarcza — emoji 4 stanów -> lock-slashed/lock-open/shield-exclaim/
  //       shield-check + klasy kolorów (dg L3813-3835)
  {id: "W28f", forbidden: 'icon = "🛡⚠️"', required: 'swIcon("shield-exclaim")'},
  // W28g: gear — ⚙ -> swIcon(gear) (dg L7648)
  {id: "W28g", forbidden: 'gearBtn.textContent = "⚙"', required: 'swIcon("gear")'},
  // W28h: menu ⋮ -> swIcon(dots) (dg L7730)
  {id: "W28h", forbidden: 'menuBtn.textContent = "⋮"', required: 'swIcon("dots")'},
  // W28i: zegarek TTL w wierszu kontaktu — 🕐 -> swIcon(clock) (dg L3123)
  {id: "W28i", forbidden: 'i.textContent = "🕐"', required: 'i.appendChild(swIcon("clock"))'},
  // W28j: onboarding niesparowanego — 🔓 -> lock-open (dg L3250)
  {id: "W28j", forbidden: 'icon.textContent = "🔓"', required: 'icon.appendChild(swIcon("lock-open"))'},
  // W28k: toolbar kompozera — 🎤/🎵/🖼/😊 -> mic/file/image/smile
  //       (dg L7570-7587); ttl-btn ⏱ -> clock (dg L7595)
  {id: "W28k1", forbidden: 'micBtn.textContent = "🎤"', required: 'micBtn.appendChild(swIcon("mic"))'},
  {id: "W28k2", forbidden: 'fileBtn.textContent = "🎵"', required: 'fileBtn.appendChild(swIcon("file"))'},
  {id: "W28k3", forbidden: 'imgBtn.textContent = "🖼"', required: 'imgBtn.appendChild(swIcon("image"))'},
  {id: "W28k4", forbidden: 'emojiBtn.textContent = "😊"', required: 'emojiBtn.appendChild(swIcon("smile"))'},
  {id: "W28k5", forbidden: 'ttlBtn.textContent = "⏱"', required: 'ttlBtn.appendChild(swIcon("clock"))'},
  // W28l: tarcza — init 🔓 -> lock-open + klasa dim (dg L3816-3818)
  {id: "W28l", forbidden: 'shieldBtn.textContent = "🔓"', required: 'swIcon("lock-open")'},
  // W28m: podwidoki TTL/Pomoc — "←" -> swIcon(arrow-back) (dg L4265/4321)
  {id: "W28m", forbidden: 'back.textContent = "←"', required: 'back.appendChild(swIcon("arrow-back"))'},
  // W28n: baner weryfikacji — shield-exclaim jako SVG (dg L3974)
  {id: "W28n", forbidden: null, required: 'banner.appendChild(swIcon("shield-exclaim"))'},
];

// ---------------------------------------------------------------------------
// ALLOWLIST — wyjątki świadome (klient www / rodzaj klienta / ikony zamiast
// SVG swIcon). Każdy wpis MUSI wystąpić w źródle (pilnuje też przed
// przypadkową utratą przy poprawkach).
// ---------------------------------------------------------------------------
const ALLOWLIST = [
  // T1 W22: wyparte — placeholder 1:1 z dg L7780 ("Treść szeptu"), wpis
  // przeniesiony do forbidden (W22a)
  // T2 W20: wyparte — busy notice nie istnieje w dg (ground truth), www
  // usunęła gałąź busy z tooltipu emoji; napis przeniesiony do forbidden
  {id: "T3", why: "KONSTRUKCJA: własny × zamiast chrome popupu klienta dg (wzorzec w dg nie istnieje)", must: 'closeBtn.title = "Zamknij"'},
  // T4 W22: wyparte — hint wynalazkiem; dg nie renderuje nic przy braku
  // kontaktu (wpis przeniesiony do forbidden W22g)
  // T5/T6 W28: WYPARTE — port ikon SVG 1:1 z dg (swIcon); wpisy
  // przeniesione do forbidden (W28a/W28b)
  {id: "T7", why: "węzeł tekstowy zamiast span+gap CSS (dg L7876)", must: 'createTextNode(" Szyfruj szepty")'},
  {id: "T8", why: "węzeł tekstowy zamiast span+gap CSS (dg L5119)", must: 'createTextNode(" Automatyczne odtwarzanie")'},
  {id: "T9", why: "picker emoji: dg nie ma etykiet sekcji w nagłówku widoku — www ma (decyzja W18)", must: '"Szukaj emoji…"'},
];

test("W19: żaden stary tekst www nie przetrwał (forbidden)", () => {
  const stale = POPRAWKI.filter((p) => p.forbidden && src.includes(p.forbidden));
  assert.deepEqual(stale.map((p) => p.id + ": " + JSON.stringify(p.forbidden.slice(0, 60))), [],
    "stare teksty www nadal obecne: " + stale.map((p) => p.id).join(", "));
});

test("W19: wszystkie teksty dg obecne (required)", () => {
  const missing = POPRAWKI.filter((p) => p.required && !src.includes(p.required));
  assert.deepEqual(missing.map((p) => p.id), [], "brakujące teksty dg: " + missing.map((p) => p.id).join(", "));
});

test("W19: allowlist wyjątków-TECH nietknięta", () => {
  const gone = ALLOWLIST.filter((a) => !src.includes(a.must));
  assert.deepEqual(gone.map((a) => a.id + " (" + a.why + ")"), [],
    "wyjątki nadpisane poprawkami: " + gone.map((a) => a.id).join(", "));
});
