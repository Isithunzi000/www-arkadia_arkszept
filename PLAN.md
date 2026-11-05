# Plan fal B+C — ArkSzept (2026-11-05)

Zatwierdzony plan: fala B (pierwszeństwo błędu w mc-delete + bramka reakcji,
release'y 4.0.28 / 1.5.18) oraz fala C (pełne pokrycie nośnikowe kontrolek).
Plan wykonany w 100% usuwa się jako śmieć.

## Fala B — pierwszeństwo błędu w kasowaniu grupowym

### Semantyka docelowa

Operacja „Usuń u wszystkich odbiorców" kasuje nogi szeregowo. Pasek statusu:
- błędy nóg komunikowane tak jak dziś (bramka / szyfrowanie / odrzut / timeout),
- komunikat sukcesu „Usunięto u X — dostarczono do serwera" emitowany TYLKO gdy
  dane echo domyka kasowanie wszystkich dostarczonych nóg wpisu (warunek
  istniejący: legs.every(deleted || status !== "delivered")), ALBO gdy operacja
  szła z pojedynczego × na nodze (flaga announce w meta echa rejestrowanego
  przez ścieżkę ×; pętla mcDeleteAll rejestruje ciszę),
- efekt końcowy po częściowej porażce: pasek kończy na ostatnim błędzie nogi;
  po pełnym domknięciu (w tym przez retry) — na sukcesie.

Implementacja 1:1 w obu klientach: mcDelLegDelivered zwraca completed;
onDelivered mc-del-leg emituje sukces warunkowo; mcDeleteLeg przyjmuje flagę
announce (domyślnie true — ścieżka ×), mcDeleteAll przekazuje false.

### Bramka reakcji (z fali C, jedne release'y)

sendReaction nie ma dziś gateForms (jedyna kontrolka bez bramki); transport
bearerOf. Docelowo: gateForms(c, bearerOf(c), "reakcja") przed sealem,
1:1 obustronnie.

### Fale wykonania

1. RED testy: www arkszept-mc-delete-www (przepisany scenariusz częściowej
   porażki: finalny status = błąd, retry → sukces; nowy test × pojedynczego z
   komunikatem mimo niedomkniętego wpisu), dg arkszept-mc-delete (nowy
   scenariusz częściowej porażki przez UI + retry; rozszerzenie istniejącego
   retry o asercję sukcesu) + testy fali C poniżej. Dowód RED lokalnie na
   4.0.27 / 1.5.17.
2. GREEN kod: dg index.ts + www arkszept_logic.js (zmiana opisana wyżej +
   bramka reakcji). Pełne bramki lokalne (unittest dg; zestaw www).
3. Release dg 4.0.28: pieczęć (plugin.json, PLUGIN_VERSION, testy audytu,
   changelog), zip deterministyczny, tag v4.0.28, GitHub Release + SHA-256.
4. Release www 1.5.18: pieczęć (manifest, nagłówek EXT_VERSION/EXT_DATE,
   test publikacji), zip deterministyczny, tag v1.5.18, GitHub Release + SHA-256.
5. testy sync: re-sync mirrorów, piny 4.0.28 / commit www + hashe, bramka vitest.
6. CI zielone na trzech repo; usunięcie PLAN.md; handoff.

## Fala C — pełne pokrycie nośnikowe kontrolek

Macierz: 4 kontrolki (deleteRemote, noga mc-delete, unpair, repair) × 2
przypadki (ramka jedzie nośnikiem kontaktu / gate blokuje na braku wymaganej
formy, zero wysyłki) × 2 strony (dg UI, www API) = 16 scenariuszy
charakteryzacji (zielone na obecnym kodzie — zamykają zachowanie) + 2
scenariusze blokady reakcji (RED — bramka z fali B). Wipe pokryty wcześniej.

- dg UI: deleteRemote (.arkszept-msg-del + confirm „Usuń u obu stron"),
  unpair (menu „Usuń parowanie"), repair (CTA „Napraw szyfrowanie" po desync
  — setup: uszkodzony snapshot maszyny w storage, klucz
  <postac>:arkszept.v2.machine.<kontakt>), × nogi (testy mc-delete).
- www API: logic.deleteRemote / mcDeleteLeg / unpair / repair bezpośrednio.

Poza zakresem: e2e dg (istniejące zielone), VoS/IoS (pokryte W5/W6).
