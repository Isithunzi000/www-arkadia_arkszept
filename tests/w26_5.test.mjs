// Fala W26-5: audyt ścieżka-po-ścieżce dg→www — luki behawioralne.
// A: bramka głosowa 7+ linii (dg dispatchInner L1389-1398, V1 v1.8)
// B: checkbox "Enter wysyła" + pref globalny (dg buildContent L7883-7890,
//    loadEnterSends L2130, keydown L8046-8059)
// C: title "Potwierdź akcję" na Tak menu wipe (dg renderMenu L4164)
// E: status multicast "Nie wysłano do X" (dg L6183/6565/7375), www miało
//    "Nie wysłano: X"
// dg = prawda (repo/testy/engines/arkadia-dargoth-arkszept/index.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createArkszeptLogic } from "../src/arkadia_arkszept/arkszept_logic.js";
import { createArkszeptPanel } from "../src/arkadia_arkszept/arkszept_panel.js";
import { enc2 } from "../src/arkadia_arkszept/wire.js";

const tick = () => new Promise((r) => setTimeout(r, 20));

// --- logika (A/E/B-logika) ------------------------------------------------
function makeLogic(charName, sharedStorage, opts = {}) {
  const storage = sharedStorage || new Map();
  const sent = [];
  const statuses = [];
  const logic = createArkszeptLogic({
    sendCommand: async (cmd) => { sent.push(cmd); },
    printLine: () => {},
    storageGet: (k) => (storage.has(k) ? storage.get(k) : null),
    storageSet: (k, v) => { storage.set(k, String(v)); return true; },
    storageRemove: (k) => { storage.delete(k); },
    currentChar: () => charName,
    setTimeoutFn: (cb, ms) => ({ cb, ms, dead: false }),
    clearTimeoutFn: (t) => { if (t) t.dead = true; },
    randomBytes: (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)),
    cryptoSubtle: globalThis.crypto.subtle,
    onEvent: (name, payload) => { if (name === "status") statuses.push(payload); },
    ...opts,
  });
  logic.init();
  return { logic, storage, sent, statuses };
}
const lastStatus = (s) => (s.length ? s[s.length - 1].text : "");
const payloadOf = (cmd) => cmd.slice(cmd.lastIndexOf(" ") + 1);

// czekaj na realny wzrost listy komend (nie na zegar) — seal async
async function waitSent(sent, before, tries = 100) {
  for (let i = 0; i < tries; i++) {
    if (sent.length > before) return;
    await tick();
  }
  throw new Error("wysyłka nie wyemitowała komendy na drut w czasie (seal?)");
}

async function waitFor(predicate, message, tries = 250) {
  for (let i = 0; i < tries; i++) {
    if (predicate()) return;
    await tick();
  }
  throw new Error(message);
}

// fake deps.audio — wzorowane na voice_send.test.mjs (stop() zwraca
// {pcm, sampleRate, webm}; encodeCodec2 o realnych rozmiarach C2)
function makeFakeAudio(opts = {}) {
  const bpf = { 0: 8, 1: 6, 2: 7, 3: 4 };
  return {
    started: 0,
    stopped: 0,
    encoded: [],
    silence: false,
    durationMs: opts.durationMs ?? 1500,
    async start() { this.started += 1; },
    async stop() {
      this.stopped += 1;
      const sr = 8000;
      const n = Math.round((this.durationMs * sr) / 1000);
      const pcm = new Int16Array(n);
      if (!this.silence) {
        for (let i = 0; i < n; i++) pcm[i] = Math.round(8000 * Math.sin((2 * Math.PI * 440 * i) / sr));
      }
      return { pcm, sampleRate: sr, webm: null };
    },
    async encodeCodec2(pcm, codecId) {
      const frame = codecId === 2 ? 320 : 160;
      const frames = Math.floor(pcm.length / frame);
      const out = new Uint8Array(frames * bpf[codecId]);
      for (let i = 0; i < out.length; i++) out[i] = (i * 7 + codecId) & 0xff;
      this.encoded.push({ codecId, len: out.length });
      return out;
    },
    async decodeCodec2(bits, codecId) {
      const frame = codecId === 2 ? 320 : 160;
      return new Int16Array(frame * Math.floor(bits.length / bpf[codecId]));
    },
    async playPcm() {},
    async playWebm() {},
    async encodeOpusWebm() { throw new Error("brak opus w fake"); },
    async decodeAudioFile() { throw new Error("nie uzywane w tym tescie"); },
  };
}

// parowanie A<->Boria i A<->Celia (jak voice_send.setupThree)
async function setupThree(optsA = {}) {
  const audioA = optsA.audio || makeFakeAudio();
  const A = makeLogic("adal", null, { audio: audioA });
  const B = makeLogic("boria");
  const C = makeLogic("celia");
  await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  await B.logic.addContact("Adal", "adala", "adalowi");
  await A.logic.addContact("Celia", "celii", "celii");
  await C.logic.addContact("Adal", "adala", "adalowi");
  const pairOne = async (peer, other, gen) => {
    const offered = await A.logic.pair(peer);
    assert.equal(offered.ok, true, "oferta parowania A");
    const offer = payloadOf(A.sent[A.sent.length - 1]);
    await A.logic.onLine("Szepczesz do " + peer + ": " + offer);
    await other.logic.onLine("Adal szepcze do ciebie: " + offer);
    await waitFor(() => other.logic.getContact("Adal").machine.incoming !== null,
      "oferta parowania przetworzona przez odbiorce");
    const accepted = await other.logic.accept("Adal");
    assert.equal(accepted.ok, true, "akceptacja parowania odbiorcy");
    const acc = payloadOf(other.sent[other.sent.length - 1]);
    await other.logic.onLine("Szepczesz do Adal: " + acc);
    await A.logic.onLine(gen + " szepcze do ciebie: " + acc);
    await waitFor(() => A.logic.getContact(peer).machine.state === "sparowany" &&
      other.logic.getContact("Adal").machine.state === "sparowany",
    "obie strony maja aktywna sesje");
  };
  await pairOne("Boria", B, "Boria");
  await pairOne("Celia", C, "Celia");
  // drabinka 1.1.0: bez caps 0x20 plan bierze Codec2 analitycznie (fake
  // Opusa rzuca) — wysylki w tych testach jada twardym torem Codec2
  A.logic.getContact("Boria").machine.peerCaps = 0x17;
  A.logic.getContact("Celia").machine.peerCaps = 0x17;
  return { A, B, C, audioA };
}

// --- A: bramka głosowa 7+ linii ------------------------------------------
test("W26-5 A: głos na 7+ linii = wpis błędu, zero renderu (dg L1389-1398)", async () => {
  const { A, B } = await setupThree();
  await A.logic.startVoice("Boria", ["Boria"]);
  await A.logic.finishVoice();
  const sentBefore = A.sent.length;
  const p = A.logic.sendVoice("Boria", ["Boria"]);
  await waitSent(A.sent, sentBefore);
  const wire = payloadOf(A.sent[A.sent.length - 1]);
  await A.logic.onLine("Szepczesz do Boria: " + wire);
  await p;
  // re-chunk tej samej ramki na 7 linii (nagłówek v2 13 B, te same bajty)
  const hdr = wire.slice(0, 6);
  const msgId = wire.slice(6, 9);
  const frag = wire.slice(13);
  const step = Math.ceil(frag.length / 7);
  for (let i = 1; i <= 7; i++) {
    const piece = frag.slice((i - 1) * step, i * step);
    B.logic.onLine("Adal szepcze do ciebie: " + hdr + msgId + enc2(i) + enc2(7) + piece);
  }
  await waitFor(() => B.logic.getContact("Adal").history.at(-1)?.kind === "error",
    "wpis bledu po odrzuceniu glosu na 7 liniach");
  const e = B.logic.getContact("Adal").history.at(-1);
  assert.equal(e.dir, "info", "RED na starym kodzie: brak bramki -> wpis glosowy");
  assert.equal(e.kind, "error");
  assert.match(e.text, /Wiadomość głosowa nie dotarła poprawnie — poproś o ponowne wysłanie/);
  assert.equal(
    B.logic.getContact("Adal").history.filter((x) => x.voice).length,
    0, "zero wpisów głosowych (port 1:1 bramki obrazu I1)"
  );
});

// --- E: status multicast "Nie wysłano do X" ------------------------------
test("W26-5 E: multicast z nogą failed -> status 'Nie wysłano do Celia' (dg L6183)", async () => {
  const { A } = await setupThree();
  A.logic.getContact("Celia").dative = ""; // noga failed 'zła forma'
  await A.logic.startVoice("Boria", ["Boria", "Celia"]);
  await A.logic.finishVoice();
  const sentBefore = A.sent.length;
  const p = A.logic.sendVoice("Boria", ["Boria", "Celia"]);
  await waitSent(A.sent, sentBefore);
  await A.logic.onLine("Szepczesz do Boria: " + payloadOf(A.sent[A.sent.length - 1]));
  await p;
  assert.match(lastStatus(A.statuses), /Nie wysłano do Celia/,
    "RED na starym kodzie: www dawało 'Niedoręczono do Celia' (dwukropek)");
  assert.doesNotMatch(lastStatus(A.statuses), /Niedoręczono/,
    "zero odchylenia dwukropka (1:1 dg 'do')");
});

// --- B: enterSends pref (logika) ------------------------------------------
test("W26-5 B: enterSends domyślnie true, setEnterSends persistuje (globalnie)", async () => {
  const shared = new Map();
  const A = makeLogic("adal", shared);
  assert.equal(A.logic.enterSends(), true, "dg ENTER_SENDS_DEFAULT = true");
  A.logic.setEnterSends(false);
  assert.equal(A.logic.enterSends(), false);
  // ten sam storage = globalny pref (bez charPrefix), nowa instancja czyta
  const A2 = makeLogic("adal", shared);
  assert.equal(A2.logic.enterSends(), false, "persist globalny odtworzony po restarcie");
});

// --- panel (B-panel, C) ---------------------------------------------------
function makeDom() {
  return new JSDOM("<!doctype html><html><body></body></html>", { url: "https://arkadia.local/" });
}
const $ = (root, sel) => root.querySelector(sel);

async function makePanelPlain() {
  const dom = makeDom();
  const { logic, sent } = makeLogic("adal");
  await logic.addContact("Boria", "borii", "borii");
  logic.setEncryptOut("Boria", false);
  const panel = createArkszeptPanel({ logic, doc: dom.window.document });
  panel.open();
  panel.selectContact("Boria");
  return { dom, logic, panel, sent, root: panel._root };
}

function pressEnter(textarea, init) {
  const win = textarea.ownerDocument.defaultView;
  textarea.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Enter", bubbles: true, ...init }));
}

// panel z kontaktem SPAROWANYM (potrzebne do auditów menu — dg renderMenu
// L4190-4240: sekcja sparowana widoczna tylko przy paired)
async function makePanelPaired() {
  const dom = makeDom();
  const A = makeLogic("adal");
  const B = makeLogic("boria");
  await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  await B.logic.addContact("Adal", "adala", "adali");
  const offered = await A.logic.pair("Boria");
  assert.equal(offered.ok, true, "oferta parowania A");
  B.logic.onLine("Adal szepcze do ciebie: " + payloadOf(A.sent[A.sent.length - 1]));
  await waitFor(() => B.logic.getContact("Adal").machine.incoming !== null,
    "oferta parowania przetworzona przez B");
  const accepted = await B.logic.accept("Adal");
  assert.equal(accepted.ok, true, "akceptacja parowania B");
  A.logic.onLine("Boria szepcze do ciebie: " + payloadOf(B.sent[B.sent.length - 1]));
  await waitFor(() => A.logic.getContact("Boria").machine.state === "sparowany" &&
    B.logic.getContact("Adal").machine.state === "sparowany",
  "obie strony maja aktywna sesje");
  const panel = createArkszeptPanel({ logic: A.logic, doc: dom.window.document });
  panel.open();
  panel.selectContact("Boria");
  return { dom, A, B, panel, root: panel._root };
}

async function openMenu(dom, root) {
  $(root, ".menu-btn").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  return [...root.querySelectorAll(".menu-list [data-action]")];
}

test("W26-5 B: checkbox 'Enter wysyła' obok 'Szyfruj szepty', bramkuje Enter", async () => {
  const { logic, panel, sent, root } = await makePanelPlain();
  const enterCheck = $(root, ".enter-check");
  assert.ok(enterCheck, "checkbox istnieje (dg buildContent L7883-7890)");
  assert.equal(enterCheck.checked, true, "domyślnie zaznaczony (dg ENTER_SENDS_DEFAULT)");
  const enterLabel = enterCheck.closest("label");
  assert.match(enterLabel.textContent, /Enter wysyła/, "etykieta 1:1 dg");

  const ta = $(root, ".composer textarea");
  // domyślnie Enter wysyła
  let before = sent.length;
  ta.value = "aaa";
  pressEnter(ta, {});
  await tick();
  assert.equal(sent.length, before + 1, "Enter wysyła (def true)");

  // odznacz -> sam Enter NIE wysyła
  enterCheck.checked = false;
  enterCheck.dispatchEvent(new (ta.ownerDocument.defaultView.Event)("change", { bubbles: true }));
  await tick();
  assert.equal(logic.enterSends(), false, "pref zapisany");
  before = sent.length;
  ta.value = "bbb";
  pressEnter(ta, {});
  await tick();
  assert.equal(sent.length, before, "sam Enter = nowa linia (enterSends=false)");
  assert.equal(ta.value, "bbb", "tekst zostaje w kompozerze");

  // Ctrl+Enter ZAWSZE wysyła (dg L8047-8051)
  ta.value = "ccc";
  pressEnter(ta, { ctrlKey: true });
  await tick();
  assert.equal(sent.length, before + 1, "Ctrl+Enter zawsze wysyła 1:1 dg");
  assert.equal(ta.value, "", "kompozer wyczyszczony po Ctrl+Enter");

  // Shift+Enter = nowa linia (bez wysyłki)
  before = sent.length;
  ta.value = "ddd";
  pressEnter(ta, { shiftKey: true });
  await tick();
  assert.equal(sent.length, before, "Shift+Enter = nowa linia, zero wysyłki 1:1 dg");
  panel.close();
});

test("W26-5 C: przycisk Tak w potwierdzeniu wipe ma title 'Potwierdź akcję'", async () => {
  // W26-5 G: wipe żyje w sekcji sparowanej (dg L4202-4207) — fixture sparowany
  const { dom, panel, root } = await makePanelPaired();
  const items = await openMenu(dom, root);
  const wipeItem = items.find((b) => b.dataset.action === "wipe");
  assert.ok(wipeItem, "pozycja WIPE w menu (sparowane)");
  wipeItem.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  const yes = [...root.querySelectorAll("[data-action]")].find((b) => b.dataset.action === "wipe-yes");
  assert.ok(yes, "przycisk Tak w potwierdzeniu");
  assert.equal(yes.title, "Potwierdź akcję", "title 1:1 dg renderMenu L4164");
  assert.equal(yes.textContent, "Tak");
  panel.close();
});

test("W26-5 G: menu ⋮ — 'Zweryfikuj' otwiera SAS; verify+wipe tylko sparowane (dg L4190-4240)", async () => {
  // sparowane: verify z title SAS + wipe obok (dg: oba w if(paired))
  const { dom, panel, root } = await makePanelPaired();
  const items = await openMenu(dom, root);
  const verify = items.find((b) => b.dataset.action === "verify");
  assert.ok(verify, "RED na starym kodzie: brak pozycji 'Zweryfikuj' w menu (dg L4192)");
  assert.equal(verify.textContent, "Zweryfikuj", "etykieta 1:1 dg");
  assert.equal(verify.title, "Otwiera widok kodu bezpieczeństwa", "title 1:1 dg L4193");
  verify.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  assert.ok($(root, ".sasview"), "klik 'Zweryfikuj' otwiera widok SAS (jak tarcza dg onShieldClick)");
  panel.close();

  // niesparowane: ani verify, ani wipe (dg L4191/L4202 — sekcja paired)
  const plain = await makePanelPlain();
  const items2 = await openMenu(plain.dom, plain.root);
  const act2 = items2.map((b) => b.dataset.action);
  assert.ok(!act2.includes("verify"), "niesparowane: brak 'Zweryfikuj' 1:1 dg");
  assert.ok(!act2.includes("wipe"), "RED na starym kodzie: www pokazywało wipe niesparowanemu (dg ukrywa)");
  plain.panel.close();
});

test("W26-5 H: strefa parowania 1:1 dg renderPairZone L4018-4023 — tarcza+banner+menu, zero dodatkowego przycisku 'Sparowano z'", async () => {
  const { dom, panel, root } = await makePanelPaired();
  // dg renderPairZone = renderShield + renderBanner + renderMenu; www NIE
  // ma odpowiednika tekstowego przycisku sas-toggle (dodatek portu W13)
  assert.equal($(root, ".sas-toggle"), null,
    "RED na starym kodzie: przycisk .sas-toggle istnieje (dg nie ma — sasView tylko z tarczy/menu)");
  // kanoniczna sciezka dg (onShieldClick L3842-3873): tarcza otwiera SAS
  const shield = $(root, ".shield-btn");
  assert.ok(shield, "tarcza stanu w naglowku");
  shield.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  assert.ok($(root, ".sasview"), "klik w tarczę otwiera SAS 1:1 dg");
  // drugi klik zamyka (toggle)
  shield.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  assert.equal($(root, ".sasview"), null, "toggle: drugi klik zamyka SAS 1:1 dg");
  panel.close();
});

test("W26-5 J: zdalne sparowanie odświeża TARCZĘ 1:1 dg refreshPairUi L4010-4013", async () => {
  // dg refreshPairUi = renderPairZone -> renderShield + renderBanner +
  // renderMenu; www handleEvent('pair') renderował pairzone+listę, ale
  // tarcza zostawała stara do następnego pełnego renderAll (ukryty bug,
  // zdemaskowany po wyparciu sas-toggle — wcześniej stan pokazywał
  // dodatkowy przycisk, który pairzone renderowało)
  const dom = makeDom();
  let panel = null;
  // events do panelu przez deps.onEvent logiki (jak w panel_w26 makePanelPair)
  const A = makeLogic("adal", null, {
    onEvent: (name, payload) => { if (panel) panel.handleEvent(name, payload); },
  });
  const B = makeLogic("boria");
  await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  await B.logic.addContact("Adal", "adala", "adali");
  const offered = await A.logic.pair("Boria");
  assert.equal(offered.ok, true, "oferta parowania A");
  B.logic.onLine("Adal szepcze do ciebie: " + payloadOf(A.sent[A.sent.length - 1]));
  await waitFor(() => B.logic.getContact("Adal").machine.incoming !== null,
    "oferta parowania przetworzona przez B");
  panel = createArkszeptPanel({ logic: A.logic, doc: dom.window.document });
  panel.open();
  panel.selectContact("Boria");
  const root = panel._root;
  assert.match($(root, ".shield-btn").getAttribute("aria-label"), /nie jest szyfrowana/,
    "przed akceptacją: tarcza niesparowana");
  // B akceptuje ofertę — A dopina parowanie ZE DRUTU (bez kliku w panel A)
  const accepted = await B.logic.accept("Adal");
  assert.equal(accepted.ok, true, "akceptacja parowania B");
  A.logic.onLine("Boria szepcze do ciebie: " + payloadOf(B.sent[B.sent.length - 1]));
  await waitFor(() => A.logic.getContact("Boria").machine.state === "sparowany" &&
    B.logic.getContact("Adal").machine.state === "sparowany",
  "obie strony maja aktywna sesje");
  assert.equal(A.logic.getContact("Boria").machine.state, "sparowany", "logika sparowana");
  assert.match($(root, ".shield-btn").getAttribute("aria-label"), /Sparowano — zweryfikuj kod bezpieczeństwa/,
    "RED na starym kodzie: tarcza nieodświeżona po zdarzeniu 'pair' (dg renderShield L3831)");
  panel.close();
});

test("W26-5 I: bramka form — label aktywności 'wysyłka wiadomości' 1:1 dg L5851", async () => {
  const A = makeLogic("adal");
  await tick();
  await A.logic.addContact("Boria", "borii", "borii");
  A.logic.getContact("Boria").dative = ""; // brak formy → gateForms
  const r = await A.logic.sendText("Boria", "abc");
  assert.equal(r.ok, false, "wysyłka odrzucona przez bramkę");
  assert.match(lastStatus(A.statuses), /Brakuje form dla Boria: celownik \(wysyłka wiadomości\)\./,
    "RED na starym kodzie: www miało '(wysyłka).' — dg L5851: '(wysyłka wiadomości).'");
});

// 1.5.3 (bug: confirm 'Usun kontakt' wplatal sie w liste menu jako golym
// tekstem — .remove-confirm bez CSS; dg renderuje pasek inline w
// contactInlineHost, a wipe/unpair przelacza menu w tryb TYLKO-pytanie
// z early return; www dodatkowo nie mialo confirmu dla unpair).
test("1.5.3: 'Usuń kontakt' — pasek inline w inline-guard-host 1:1 dg, menu zamknięte", async () => {
  const { dom, panel, root } = await makePanelPaired();
  const items = await openMenu(dom, root);
  const remove = items.find((b) => b.dataset.action === "remove");
  assert.ok(remove, "pozycja 'Usuń kontakt' w menu");
  remove.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  const bar = $(root, ".inline-guard-host .remove-bar");
  assert.ok(bar, "pasek potwierdzenia w inline-guard-host (1:1 dg buildConfirmDeleteInline L5609)");
  assert.match(bar.textContent, /Usunąć kontakt Boria\?/, "pytanie 1:1 dg");
  assert.ok(!$(root, ".menu-list .remove-confirm"), "pytanie NIE wplata się w listę menu");
  const menuList = $(root, ".menu-list");
  assert.equal(menuList.style.display, "none", "menu zamknięte po kliknięciu 'Usuń kontakt'");
  panel.close();
});

test("1.5.3: pasek remove — Anuluj zostawia kontakt, Usuń kasuje i przełącza na następny", async () => {
  const { dom, A, panel, root } = await makePanelPaired();
  await A.logic.addContact("Celia", "celii", "celii");
  panel.handleEvent("contacts", {});
  const openBar = async () => {
    const items = await openMenu(dom, root);
    items.find((b) => b.dataset.action === "remove")
      .dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
    await tick();
    return $(root, ".inline-guard-host .remove-bar");
  };
  // Anuluj: pasek znika, kontakt zostaje
  let bar = await openBar();
  assert.ok(bar, "pasek otwarty");
  $(bar, '[data-action="remove-cancel"]')
    .dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  assert.ok(!$(root, ".inline-guard-host .remove-bar"), "Anuluj zamyka pasek");
  assert.ok(A.logic.getContact("Boria"), "kontakt nietknięty po Anuluj");
  // Usuń: kasacja + przełączenie na następny kontakt (1:1 dargoth 13)
  bar = await openBar();
  $(bar, '[data-action="remove-yes"]')
    .dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  assert.ok(!A.logic.getContact("Boria"), "kontakt skasowany po Usuń");
  assert.ok(!$(root, ".inline-guard-host .remove-bar"), "pasek znika po kasacji");
  panel.close();
});

test("1.5.3: wipe — menu w trybie TYLKO-pytanie 1:1 dg (Na pewno? Tak/Nie, early return)", async () => {
  const { dom, panel, root } = await makePanelPaired();
  const items = await openMenu(dom, root);
  items.find((b) => b.dataset.action === "wipe")
    .dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  const actions = [...root.querySelectorAll(".menu-list [data-action]")].map((b) => b.dataset.action);
  assert.deepEqual(actions, ["wipe-yes", "wipe-cancel"],
    "menu pokazuje WYŁĄCZNIE potwierdzenie (dg L4184-4205 early return)");
  const q = $(root, ".menu-list .menu-q");
  assert.ok(q, "pytanie z klasą menu-q (1:1 dg .arkszept-menu-q)");
  assert.equal(q.textContent, "Na pewno?", "tekst pytania 1:1 dg");
  panel.close();
});

test("1.5.3: wipe — 'Nie' wraca do pełnej listy menu bez wykonania akcji", async () => {
  const { dom, A, panel, root } = await makePanelPaired();
  const sentBefore = A.sent.length;
  const items = await openMenu(dom, root);
  items.find((b) => b.dataset.action === "wipe")
    .dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  $(root, '.menu-list [data-action="wipe-cancel"]')
    .dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  const actions = [...root.querySelectorAll(".menu-list [data-action]")].map((b) => b.dataset.action);
  assert.ok(actions.includes("settings") && actions.includes("remove"),
    "'Nie' przywraca pełną listę menu (dg L4198-4201)");
  assert.ok(!actions.includes("wipe-yes") && !actions.includes("wipe-cancel"),
    "po 'Nie' potwierdzenie znika z DOM (przerender pełnej listy, nie ukrycie)");
  assert.equal(A.sent.length, sentBefore, "żadna ramka WIPE nie wyszła");
  panel.close();
});

test("1.5.3: 'Usuń parowanie' — confirm 'Na pewno?' przed wykonaniem (1:1 dg pendingConfirm)", async () => {
  const { dom, A, panel, root } = await makePanelPaired();
  const sentBefore = A.sent.length;
  const items = await openMenu(dom, root);
  const unpair = items.find((b) => b.dataset.action === "unpair");
  assert.ok(unpair, "pozycja 'Usuń parowanie' w menu (sparowane)");
  unpair.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await tick();
  const actions = [...root.querySelectorAll(".menu-list [data-action]")].map((b) => b.dataset.action);
  assert.deepEqual(actions, ["unpair-yes", "unpair-cancel"],
    "menu-only confirm też dla unpair (early return 1:1 dg)");
  assert.equal(A.sent.length, sentBefore, "bez 'Tak' unpair NIE wykonuje się");
  $(root, '.menu-list [data-action="unpair-yes"]')
    .dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await waitSent(A.sent, sentBefore);
  assert.ok(A.sent.length > sentBefore, "dopiero 'Tak' wysyła ramkę unpair");
  panel.close();
});
