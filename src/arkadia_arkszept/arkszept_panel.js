// arkszept_panel.js — panel UI pluginu ArkSzept dla klienta www (fala W3).
//
// Port wycinka UI index.ts (repo A @ 6f9d75e): lista kontaktów
// (renderContactList), historia rozmowy (renderHistory), kompozer
// (Enter = wyślij, Shift+Enter = nowa linia), strefa parowania
// (Sparuj/Akceptuj/Napraw/Usuń — klikami 1:1 z index.ts). Zakres W3
// świadomie bez kontrolek per-kontakt (szyfruj/TTL/nośnik = W4), głosu
// i obrazu (W5/W6), reakcji/delete (W7) — protokół bez zmian.
//
// Izolacja: shadow DOM na host-cie w body — style strony ani inne
// pluginy nie wchodzą w interakcję (decyzja W3 2026-10-04). Wszystko
// przez textContent — zero innerHTML, zero injekcji. Panel nie zna
// drutu: zna wyłącznie API logiki (logic.*) i zdarzenia deps.onEvent
// kierowane tu z arkszept_main.js (handleEvent).

const AVATAR_COLORS = [
  "#7c5cff", "#00a8a8", "#c86dd7", "#4f9dde",
  "#e0a03c", "#67b26f", "#d95f76", "#8d9db6",
];

function avatarColor(name) {
  let h = 5381;
  for (let i = 0; i < name.length; i++) h = ((h << 5) + h + name.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

function escName(name) {
  return String(name == null ? "" : name);
}

function formatTs(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, "0");
  return p(d.getHours()) + ":" + p(d.getMinutes());
}

export function createArkszeptPanel(opts) {
  const { logic } = opts;
  const doc = (opts && opts.doc) || (typeof document !== "undefined" ? document : null);
  if (!doc) throw new Error("arkszept_panel: brak document");

  let isOpen = false;
  let activeName = null;
  let busy = false;
  let listSearch = "";

  // --- host + shadow ---
  const host = doc.createElement("div");
  host.id = "arkadia-arkszept-panel";
  host.style.cssText = "all:initial;position:fixed;top:60px;right:16px;z-index:99990;";
  host.style.display = "none";
  const root = host.attachShadow({ mode: "open" });

  const style = doc.createElement("style");
  style.textContent = `
    :host { all: initial; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    .wrap {
      width: 340px; height: 480px; display: flex; flex-direction: column;
      background: #14161c; color: #d7dae0; border: 1px solid #2c313c;
      border-radius: 10px; font: 13px/1.45 monospace; overflow: hidden;
      box-shadow: 0 10px 40px rgba(0,0,0,.7);
    }
    .hd { display: flex; align-items: center; gap: 8px; padding: 8px 10px;
      background: #1b1f27; border-bottom: 1px solid #2c313c; cursor: move;
      user-select: none; }
    .hd b { flex: 1; color: #e8ebf0; font-size: 13px; }
    .hd button { background: none; border: none; color: #8d94a3;
      font: 14px monospace; cursor: pointer; padding: 2px 6px; }
    .hd button:hover { color: #fff; }
    .body { flex: 1; display: flex; min-height: 0; }
    .side { width: 128px; border-right: 1px solid #2c313c; display: flex;
      flex-direction: column; min-height: 0; }
    .search { margin: 6px; padding: 4px 6px; background: #0e1015;
      border: 1px solid #2c313c; border-radius: 5px; color: #d7dae0;
      font: 12px monospace; outline: none; }
    .clist { flex: 1; overflow-y: auto; }
    .crow { display: flex; gap: 6px; align-items: center; padding: 6px 8px;
      cursor: pointer; border-left: 3px solid transparent; }
    .crow:hover { background: #1b1f27; }
    .crow.on { background: #20242e; border-left-color: #7c5cff; }
    .avatar { width: 22px; height: 22px; border-radius: 50%; flex: none;
      display: flex; align-items: center; justify-content: center;
      color: #fff; font-size: 11px; font-weight: bold; }
    .cmeta { min-width: 0; flex: 1; }
    .cname { color: #e8ebf0; font-size: 12px; }
    .cprev { color: #6b7280; font-size: 10px; white-space: nowrap;
      overflow: hidden; text-overflow: ellipsis; }
    .badge { background: #d95f76; color: #fff; border-radius: 8px;
      font-size: 10px; padding: 0 5px; flex: none; }
    .main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
    .peer { padding: 6px 10px; border-bottom: 1px solid #2c313c;
      display: flex; align-items: center; gap: 8px; }
    .peer b { flex: 1; color: #e8ebf0; }
    .pbtn { background: #2a2f3a; border: 1px solid #3a4150; color: #c9cfda;
      border-radius: 5px; padding: 3px 8px; font: 11px monospace; cursor: pointer; }
    .pbtn:hover:not(:disabled) { background: #343b48; }
    .pbtn:disabled { opacity: .45; cursor: default; }
    .pbtn.primary { background: #4b3f8f; border-color: #6a5bc0; color: #fff; }
    .pbtn.primary:hover:not(:disabled) { background: #5a4ba8; }
    .pbtn.danger { border-color: #7a3a48; color: #e08a99; }
    .pairzone { padding: 6px 10px; color: #9aa2b1; font-size: 11px;
      border-bottom: 1px solid #2c313c; display: flex; gap: 6px;
      align-items: center; flex-wrap: wrap; }
    .pairzone .ok { color: #67b26f; }
    .pairzone .warn { color: #e0a03c; }
    .hist { flex: 1; overflow-y: auto; padding: 8px; display: flex;
      flex-direction: column; gap: 4px; }
    .row { display: flex; }
    .row.out { justify-content: flex-end; }
    .bubble { max-width: 85%; padding: 5px 8px; border-radius: 8px;
      white-space: pre-wrap; word-break: break-word; font-size: 12px; }
    .row.in .bubble { background: #22262f; border: 1px solid #2c313c; }
    .row.out .bubble { background: #2b2650; border: 1px solid #453a7a; }
    .meta { color: #6b7280; font-size: 10px; margin-top: 2px; }
    .meta .fail { color: #e08a99; }
    .meta .pend { color: #e0a03c; }
    .info { text-align: center; color: #6b7280; font-size: 11px; padding: 2px 0; }
    .info.error { color: #e08a99; }
    .info.success { color: #67b26f; }
    .status { padding: 3px 10px; color: #9aa2b1; font-size: 11px;
      border-top: 1px solid #2c313c; min-height: 18px; }
    .composer { display: flex; gap: 6px; padding: 8px; border-top: 1px solid #2c313c; }
    .composer textarea { flex: 1; resize: none; height: 44px; background: #0e1015;
      border: 1px solid #2c313c; border-radius: 5px; color: #d7dae0;
      font: 12px monospace; padding: 5px 7px; outline: none; }
    .composer button { background: #4b3f8f; border: 1px solid #6a5bc0; color: #fff;
      border-radius: 5px; padding: 0 14px; font: 12px monospace; cursor: pointer; }
    .composer button:hover:not(:disabled) { background: #5a4ba8; }
    .composer button:disabled, .composer textarea:disabled { opacity: .45; cursor: default; }
  `;
  root.appendChild(style);

  const wrap = doc.createElement("div");
  wrap.className = "wrap";
  root.appendChild(wrap);

  const hd = doc.createElement("div");
  hd.className = "hd";
  const title = doc.createElement("b");
  title.textContent = "ArkSzept";
  const closeBtn = doc.createElement("button");
  closeBtn.type = "button";
  closeBtn.title = "Zamknij";
  closeBtn.textContent = "×";
  hd.appendChild(title);
  hd.appendChild(closeBtn);
  wrap.appendChild(hd);

  const body = doc.createElement("div");
  body.className = "body";
  wrap.appendChild(body);

  // --- lewa kolumna: szukajka + lista ---
  const side = doc.createElement("div");
  side.className = "side";
  const search = doc.createElement("input");
  search.className = "search";
  search.type = "text";
  search.placeholder = "szukaj…";
  search.addEventListener("input", () => { listSearch = search.value; renderList(); });
  const clist = doc.createElement("div");
  clist.className = "clist";
  side.appendChild(search);
  side.appendChild(clist);
  body.appendChild(side);

  // --- prawa kolumna: peer + strefa parowania + historia + kompozer ---
  const main = doc.createElement("div");
  main.className = "main";

  const peer = doc.createElement("div");
  peer.className = "peer";
  const peerName = doc.createElement("b");
  peerName.textContent = "";
  peer.appendChild(peerName);
  main.appendChild(peer);

  const pairzone = doc.createElement("div");
  pairzone.className = "pairzone";
  main.appendChild(pairzone);

  const hist = doc.createElement("div");
  hist.className = "hist";
  main.appendChild(hist);

  const statusLine = doc.createElement("div");
  statusLine.className = "status";
  main.appendChild(statusLine);

  const composer = doc.createElement("div");
  composer.className = "composer";
  const textarea = doc.createElement("textarea");
  textarea.placeholder = "Szepcz… (Enter = wyślij)";
  const sendBtn = doc.createElement("button");
  sendBtn.type = "button";
  sendBtn.textContent = "Wyślij";
  composer.appendChild(textarea);
  composer.appendChild(sendBtn);
  main.appendChild(composer);

  body.appendChild(main);
  doc.body.appendChild(host);

  // --- pomocnicze renderowe (port index.ts) ---
  function lastActivity(c) {
    const last = c.history[c.history.length - 1];
    return last ? last.ts : 0;
  }
  function sortedContacts() {
    return logic.listContacts()
      .map((n) => logic.getContact(n))
      .filter(Boolean)
      .sort((a, b) => lastActivity(b) - lastActivity(a));
  }
  function contactPreview(c) {
    const last = c.history[c.history.length - 1];
    if (!last) return "—";
    if (!last.text) return "• • •";
    return String(last.text).split("\n")[0];
  }
  function canAcceptOffer(c) {
    const m = c.machine;
    if (!m || !m.incoming) return false;
    if (m.state === "oczekuje" && m.pendingCount > 0) {
      const own = m.pending[m.pending.length - 1].pub;
      const inc = m.incoming;
      for (let i = 0; i < 32; i++) {
        const a = own[i] || 0, b = inc[i] || 0;
        if (a !== b) return a > b;
      }
      return false;
    }
    return true;
  }

  function mkBtn(cls, label, title, onClick) {
    const b = doc.createElement("button");
    b.type = "button";
    b.className = "pbtn" + (cls ? " " + cls : "");
    b.textContent = label;
    if (title) b.title = title;
    b.addEventListener("click", onClick);
    return b;
  }

  function activeContact() {
    return activeName ? logic.getContact(activeName) : null;
  }

  // --- lista kontaktow ---
  function renderList() {
    clist.replaceChildren();
    const q = listSearch.trim().toLowerCase();
    for (const c of sortedContacts()) {
      if (q && !c.name.toLowerCase().includes(q)) continue;
      const row = doc.createElement("div");
      row.className = "crow" + (c.name === activeName ? " on" : "");
      const av = doc.createElement("div");
      av.className = "avatar";
      av.style.background = avatarColor(c.name);
      av.textContent = escName(c.name).charAt(0).toUpperCase();
      const meta = doc.createElement("div");
      meta.className = "cmeta";
      const nm = doc.createElement("div");
      nm.className = "cname";
      nm.textContent = escName(c.name);
      const pv = doc.createElement("div");
      pv.className = "cprev";
      pv.textContent = contactPreview(c);
      meta.appendChild(nm);
      meta.appendChild(pv);
      row.appendChild(av);
      row.appendChild(meta);
      if (c.unseenCount > 0 && c.name !== activeName) {
        const badge = doc.createElement("span");
        badge.className = "badge";
        badge.textContent = String(c.unseenCount);
        row.appendChild(badge);
      }
      row.addEventListener("click", () => selectContact(c.name));
      clist.appendChild(row);
    }
  }

  // --- historia ---
  function renderHistory() {
    hist.replaceChildren();
    const c = activeContact();
    if (!c) {
      const d = doc.createElement("div");
      d.className = "info";
      d.textContent = "Wybierz kontakt z listy — albo dodaj: /arkszept w grze.";
      hist.appendChild(d);
      return;
    }
    for (const e of c.history) {
      if (e.dir === "info") {
        const d = doc.createElement("div");
        d.className = "info" + (e.kind === "error" ? " error" : e.kind === "success" ? " success" : "");
        d.textContent = String(e.text || "");
        hist.appendChild(d);
        continue;
      }
      const row = doc.createElement("div");
      row.className = "row " + (e.dir === "out" ? "out" : "in");
      const bub = doc.createElement("div");
      bub.className = "bubble";
      bub.textContent = String(e.text || "");
      const meta = doc.createElement("div");
      meta.className = "meta";
      let m = formatTs(e.ts || 0);
      if (e.dir === "out") {
        if (e.status === "delivered") m += " ✓";
        else if (e.status === "failed") m += " ✗ niedoręczono";
        else if (e.status === "pending") m += " …";
      }
      if (e.ttlSec != null && e.revealed) m += " ⏳ " + e.ttlSec + "s";
      meta.textContent = m;
      bub.appendChild(meta);
      row.appendChild(bub);
      hist.appendChild(row);
    }
    hist.scrollTop = hist.scrollHeight;
  }

  // --- strefa parowania ---
  function renderPairZone() {
    pairzone.replaceChildren();
    const c = activeContact();
    if (!c) { pairzone.style.display = "none"; return; }
    pairzone.style.display = "";
    const m = c.machine;
    const state = m ? m.state : "niesparowany";
    if (state === "sparowany") {
      const ok = doc.createElement("span");
      ok.className = "ok";
      ok.textContent = c.desync
        ? "⚠ Klucze się rozminęły"
        : "✓ Sparowano — porównaj kod bezpieczeństwa";
      pairzone.appendChild(ok);
      if (c.desync) {
        pairzone.appendChild(mkBtn("primary", "Napraw szyfrowanie", "Wyślij RESET_NOTIFY", () => {
          void runBusy(() => logic.repair(c.name));
        }));
      }
      pairzone.appendChild(mkBtn("danger", "Usuń parowanie", "Rozłącz sesję szyfrowaną", () => {
        void runBusy(() => logic.unpair(c.name));
      }));
      return;
    }
    if (canAcceptOffer(c)) {
      pairzone.appendChild(mkBtn("primary", "Akceptuj", "Zaakceptuj ofertę parowania", () => {
        void runBusy(() => logic.accept(c.name));
      }));
      const note = doc.createElement("span");
      note.textContent = "Otrzymano ofertę parowania";
      pairzone.appendChild(note);
      return;
    }
    if (state === "oczekuje") {
      const note = doc.createElement("span");
      note.textContent = "Wysłano ofertę — czekam na akceptację…";
      pairzone.appendChild(note);
      return;
    }
    pairzone.appendChild(mkBtn("primary", "Sparuj", "Ustal szyfrowane połączenie", () => {
      void runBusy(() => logic.pair(c.name));
    }));
    const note = doc.createElement("span");
    note.textContent = "Brak szyfrowanego połączenia";
    pairzone.appendChild(note);
  }

  // --- kompozer ---
  function updateControls() {
    const c = activeContact();
    const paired = !!(c && c.machine && c.machine.session.active);
    const encOn = c ? c.encryptOut !== false : true;
    const canSend = !!c && !busy && (paired || !encOn);
    sendBtn.disabled = !canSend;
    textarea.disabled = !canSend;
  }

  async function runBusy(fn) {
    busy = true;
    updateControls();
    renderPairZone();
    try { await fn(); } catch { /* logika raportuje przez status */ }
    busy = false;
    renderAll();
  }

  async function sendNow() {
    const c = activeContact();
    const text = textarea.value;
    if (!c || !text.trim()) return;
    textarea.value = "";
    await runBusy(() => logic.sendText(c.name, text));
  }

  sendBtn.addEventListener("click", () => { void sendNow(); });
  textarea.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && !ev.shiftKey) {
      ev.preventDefault();
      void sendNow();
    }
  });

  // --- naglowek peer + wybor kontaktu ---
  function selectContact(name) {
    activeName = name;
    const c = logic.getContact(name);
    if (c) { c.unseenCount = 0; }
    peerName.textContent = escName(name || "");
    renderAll();
  }

  function renderAll() {
    renderList();
    renderHistory();
    renderPairZone();
    updateControls();
  }

  // --- zdarzenia z logiki (deps.onEvent -> main.js -> tu) ---
  function handleEvent(name, payload) {
    if (!isOpen) return;
    if (name === "contacts") { renderList(); return; }
    if (name === "status") {
      statusLine.textContent = (payload && payload.text) || "";
      return;
    }
    if (name === "pair") {
      if (payload && payload.name === activeName) renderPairZone();
      renderList();
      return;
    }
    if (name === "history") {
      if (payload && payload.name === activeName) renderHistory();
      renderList(); // podglad ostatniej wiadomosci + sortowanie
    }
  }

  // --- otwarcie / zamkniecie / drag ---
  function open() {
    if (isOpen) return;
    isOpen = true;
    host.style.display = "";
    renderAll();
  }
  function close() {
    isOpen = false;
    host.style.display = "none";
  }

  let drag = null;
  hd.addEventListener("pointerdown", (ev) => {
    if (ev.target === closeBtn) return;
    drag = { x: ev.clientX, y: ev.clientY, left: host.offsetLeft, top: host.offsetTop };
    hd.setPointerCapture(ev.pointerId);
  });
  hd.addEventListener("pointermove", (ev) => {
    if (!drag) return;
    host.style.left = Math.max(0, drag.left + ev.clientX - drag.x) + "px";
    host.style.top = Math.max(0, drag.top + ev.clientY - drag.y) + "px";
    host.style.right = "auto";
  });
  hd.addEventListener("pointerup", () => { drag = null; });
  closeBtn.addEventListener("click", close);

  return {
    open: open,
    close: close,
    toggle: function () { if (isOpen) close(); else open(); },
    isOpen: function () { return isOpen; },
    handleEvent: handleEvent,
    selectContact: selectContact,
    activeName: function () { return activeName; },
    _root: root, // powierzchnia testowa
  };
}
