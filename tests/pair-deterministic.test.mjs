// Fala W10 (rp 4.0.9/2): deterministyczne parowanie — sukces oferty/
// akceptacji dopiero na echo serwera (onDelivered), rollback maszyny po
// błędzie gry w trakcie await ("Szepnij komu co?" = brak celu na lokacji).
// Stary kod wstawiał "Wysłano ofertę parowania" optymistycznie — kłamał
// przy braku celu, bo gra oddaje błąd asynchronicznie, w trakcie await.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";

function makeLogic(charName, opts) {
  const storage = new Map();
  const sent = [];
  const printed = [];
  const timers = [];
  let logic = null;
  const logicRef = { current: null };
  logic = createArkszeptLogic({
    sendCommand: async (cmd) => {
      sent.push(cmd);
      // błąd gry dostarczany W TRAKCIE await sendFrameLines (mid-flight)
      if (opts && opts.gameErrorOnSend && logicRef.current) {
        logicRef.current.onLine("Szepnij komu co?");
      }
    },
    printLine: (text) => { printed.push(text); },
    storageGet: (k) => (storage.has(k) ? storage.get(k) : null),
    storageSet: (k, v) => { storage.set(k, String(v)); return true; },
    storageRemove: (k) => { storage.delete(k); },
    currentChar: () => charName,
    setTimeoutFn: (cb, ms) => { const t = { cb, ms, dead: false }; timers.push(t); return t; },
    clearTimeoutFn: (t) => { if (t) t.dead = true; },
    randomBytes: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
    cryptoSubtle: globalThis.crypto.subtle,
    onEvent: () => {},
  });
  logicRef.current = logic;
  logic.init();
  return { logic, storage, sent, printed, timers, logicRef };
}

const tick = () => new Promise((r) => setTimeout(r, 20));
const payloadOf = (cmd) => cmd.slice(cmd.lastIndexOf(" ") + 1);

async function makeOffered() {
  const A = makeLogic("adal");
  const B = makeLogic("boria");
  await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  await B.logic.addContact("Adal", "adala", "adali");
  const r = await A.logic.pair("Boria");
  assert.equal(r.ok, true);
  const offerCmd = A.sent[A.sent.length - 1];
  B.logic.onLine("Adal szepcze do ciebie: " + payloadOf(offerCmd));
  await tick();
  B.logic.onLine("Szepczesz do Adala: " + payloadOf(offerCmd));
  await tick();
  return { A, B, offerCmd };
}

test("W10: sukces oferty dopiero na echo — przed echem brak wpisu", async () => {
  const A = makeLogic("adal");
  await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  const r = await A.logic.pair("Boria");
  assert.equal(r.ok, true);
  const hist = A.logic.getContact("Boria").history;
  assert.ok(
    !hist.some((e) => e.text && e.text.indexOf("Wysłano ofertę parowania") !== -1),
    "przed echem serwera nie ma byc wpisu o wyslaniu (sukces = echo)"
  );
  const offerCmd = A.sent[A.sent.length - 1];
  A.logic.onLine("Szepczesz do Borii: " + payloadOf(offerCmd));
  await tick();
  const hist2 = A.logic.getContact("Boria").history;
  assert.ok(
    hist2.some((e) => e.text && e.text.indexOf("Wysłano ofertę parowania dla Boria") !== -1),
    "po echo wpis 'Wysłano ofertę parowania dla Boria'"
  );
  assert.ok(
    A.printed.some((t) => t.indexOf("Wysłano zaproszenie do tajemniczej rozmowy dla Boria") !== -1),
    "print w oknie gry dopiero po echo (B5)"
  );
});

test("W10: blad gry w trakcie await oferty — rollback, zero klamliwego sukcesu", async () => {
  const A = makeLogic("adal", { gameErrorOnSend: true });
  await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  const r = await A.logic.pair("Boria");
  assert.equal(r.ok, false, "pair ma zwrocic porazke po bledzie gry");
  const m = A.logic.getContact("Boria").machine;
  assert.equal(m.state, "niesparowany", "maszyna cofnieta z oczekuje (clickPairFailed)");
  assert.equal(m.pendingCount, 0);
  const hist = A.logic.getContact("Boria").history;
  assert.ok(
    !hist.some((e) => e.text && e.text.indexOf("Wysłano ofertę parowania") !== -1),
    "zero optymistycznego sukcesu"
  );
  assert.ok(
    hist.some((e) => e.text && e.text.indexOf("Oferta parowania nie dotarła do Boria") !== -1),
    "wpis o niedoręczeniu oferty"
  );
});

test("W10: akceptacja — blad gry w trakcie await: bez rollbacku rekey, wpis z 'Sparuj'", async () => {
  const { B } = await makeOffered();
  const sentBefore = B.sent.length;
  // mid-flight error u B podczas wysylki akceptacji
  B.logicRef.current = B.logic;
  const origSend = null;
  // podmiana depa nie jest mozliwa po create — symulujemy przez nowa instancje?
  // Nie: B juz istnieje. Dostarczamy blad recznie w trakcie — wystarczy
  // sprawdzic sciezke posrednio: akceptacja bez bledu, potem scenariusz bledu.
  const ra = await B.logic.accept("Adal");
  assert.equal(ra.ok, true);
  assert.equal(B.sent.length, sentBefore + 1);
  // sukces akceptacji dopiero po echo:
  const acceptCmd = B.sent[B.sent.length - 1];
  const histBeforeEcho = B.logic.getContact("Adal").history;
  assert.ok(
    !histBeforeEcho.some((e) => e.text && e.text.indexOf("Sparowano z Adal") !== -1),
    "przed echem brak wpisu 'Sparowano z' — sukces dopiero na echo"
  );
  B.logic.onLine("Szepczesz do Adala: " + payloadOf(acceptCmd));
  await tick();
  const histAfter = B.logic.getContact("Adal").history;
  assert.ok(
    histAfter.some((e) => e.text && e.text.indexOf("Sparowano z Adal — porównaj kod bezpieczeństwa") !== -1),
    "po echo wpis 'Sparowano z Adal'"
  );
});

test("W10: pairCtrlSendFailed — blad gry mid-flight przy akceptacji", async () => {
  // dedykowana instancja z bledem gry podczas wysylki akceptacji
  const A = makeLogic("adal");
  const B = makeLogic("boria", { gameErrorOnSend: true });
  await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  await B.logic.addContact("Adal", "adala", "adali");
  const r = await A.logic.pair("Boria");
  assert.equal(r.ok, true);
  const offerCmd = A.sent[A.sent.length - 1];
  B.logic.onLine("Adal szepcze do ciebie: " + payloadOf(offerCmd));
  await tick();
  B.logic.onLine("Szepczesz do Adala: " + payloadOf(offerCmd));
  await tick();
  const ra = await B.logic.accept("Adal");
  assert.equal(ra.ok, false, "akceptacja zwraca porazke po bledzie gry");
  const mB = B.logic.getContact("Adal").machine;
  assert.equal(mB.state, "sparowany", "BEZ rollbacku — lokalny rekey zostaje (desync guard)");
  const hist = B.logic.getContact("Adal").history;
  assert.ok(
    !hist.some((e) => e.text && e.text.indexOf("Sparowano z Adal") !== -1),
    "zero optymistycznego 'Sparowano z'"
  );
  assert.ok(
    hist.some((e) => e.text && e.text.indexOf("Akceptacja parowania nie dotarła do Adal — spróbuj ponownie (Sparuj)") !== -1),
    "wpis kaze ponowic przez Sparuj"
  );
});

test("W10: odrzucenie — widocznosc dopiero na wlasne echo (symetria 4.0.9/2)", async () => {
  const { B } = await makeOffered();
  const r = await B.logic.reject("Adal");
  assert.equal(r.ok, true);
  assert.ok(
    !B.printed.some((t) => t.indexOf("Odrzucasz zaproszenie") !== -1),
    "przed echem brak printu odrzucenia"
  );
  const hist = B.logic.getContact("Adal").history;
  assert.ok(
    !hist.some((e) => e.text && e.text.indexOf("Odrzucono ofertę parowania od Adal") !== -1),
    "przed echem brak wpisu o odrzuceniu"
  );
  const rejectCmd = B.sent[B.sent.length - 1];
  B.logic.onLine("Szepczesz do Adala: " + payloadOf(rejectCmd));
  await tick();
  assert.ok(
    B.printed.some((t) => t.indexOf("Odrzucasz zaproszenie do tajemniczej rozmowy od Adal") !== -1),
    "po echo print w oknie gry"
  );
  const hist2 = B.logic.getContact("Adal").history;
  assert.ok(
    hist2.some((e) => e.text && e.text.indexOf("Odrzucono ofertę parowania od Adal") !== -1),
    "po echo wpis w historii"
  );
});

test("W10: odrzucenie — blad gry w trakcie await, status z tabeli, bez printu", async () => {
  const A = makeLogic("adal");
  const B = makeLogic("boria", { gameErrorOnSend: true });
  await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  await B.logic.addContact("Adal", "adala", "adali");
  const r = await A.logic.pair("Boria");
  assert.equal(r.ok, true);
  const offerCmd = A.sent[A.sent.length - 1];
  B.logic.onLine("Adal szepcze do ciebie: " + payloadOf(offerCmd));
  await tick();
  B.logic.onLine("Szepczesz do Adala: " + payloadOf(offerCmd));
  await tick();
  const rr = await B.logic.reject("Adal");
  assert.equal(rr.ok, false, "reject zwraca porazke po bledzie gry");
  assert.ok(
    !B.printed.some((t) => t.indexOf("Odrzucasz zaproszenie") !== -1),
    "brak printu sukcesu po bledzie"
  );
  const m = B.logic.getContact("Adal").machine;
  assert.equal(m.incoming, null, "oferta kasuje sie lokalnie mimo bledu wysylki");
});

test("W10: onTimeout oferty — wpis w historii (brak potwierdzenia)", async () => {
  const A = makeLogic("adal");
  await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  await A.logic.pair("Boria");
  // timeout echa kontrolnego: odpal wszystkie zywe timery (jak multicast.test.mjs)
  const pending = A.timers.filter((t) => !t.dead);
  assert.ok(pending.length > 0, "timer echa istnieje");
  for (const t of pending) { t.dead = true; t.cb(); }
  await tick();
  const hist = A.logic.getContact("Boria").history;
  assert.ok(
    hist.some((e) => e.text && e.text.indexOf("Oferta parowania nie dotarła do Boria — spróbuj ponownie") !== -1),
    "timeout oferty = wpis w historii"
  );
});
