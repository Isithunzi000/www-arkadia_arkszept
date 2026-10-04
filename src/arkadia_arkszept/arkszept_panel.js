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
    /* picker odbiorcow (W4-krok 5, port rp 4.0.2 U3) */
    .do-btn { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .picker { padding: 6px 8px; border-top: 1px solid #2c313c; background: #171a21; }
    .picker-head { font-size: 11px; color: #8d94a3; text-transform: uppercase; letter-spacing: .06em; margin-bottom: 4px; }
    .picker-radio { display: block; width: 100%; text-align: left; background: none; border: none;
      color: #d7dae0; font: 12px/1.6 monospace; cursor: pointer; padding: 2px 4px; border-radius: 4px; }
    .picker-radio:hover:not(:disabled) { background: #1f2430; }
    .picker-radio:disabled { opacity: .55; cursor: default; }
    .pick-list { max-height: 120px; overflow-y: auto; margin: 4px 0; }
    .pick-item { display: flex; align-items: center; gap: 6px; font: 12px/1.8 monospace; padding: 0 4px; cursor: pointer; }
    .pick-item input { accent-color: #6a5bc0; }
    .pick-item input:disabled { cursor: not-allowed; }
    .pick-auto { display: flex; gap: 6px; margin: 4px 0; }
    .pick-auto button { flex: 1; background: #232838; border: 1px solid #3a4152; color: #c9cedb;
      font: 11px monospace; padding: 3px 6px; border-radius: 4px; cursor: pointer; }
    .pick-auto button:hover { background: #2b3247; }
    .pick-count { font-size: 11px; color: #8d94a3; }
    .picker-note { font-size: 11px; color: #d8a04a; margin-top: 4px; }
    .kontrolki { display: flex; gap: 8px; align-items: center; flex-wrap: wrap;
      padding: 4px 8px; border-top: 1px solid #2c313c; font: 11px monospace;
      color: #9aa2b1; position: relative; }
    .enc-label { display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }
    .ttl-menu, .menu-list { position: absolute; right: 8px; bottom: 100%;
      background: #1a1d24; border: 1px solid #2c313c; border-radius: 5px;
      display: flex; flex-direction: column; min-width: 160px; z-index: 5;
      box-shadow: 0 -2px 8px rgba(0,0,0,.4); }
    .ttl-item, .menu-item { background: none; border: none; color: #d7dae0;
      font: 11px monospace; text-align: left; padding: 5px 10px; cursor: pointer; }
    .ttl-item:hover:not(:disabled), .menu-item:hover:not(:disabled) { background: #232733; }
    .ttl-item.current { color: #a08ef0; }
    .ttl-item:disabled, .menu-item:disabled { opacity: .45; cursor: default; }
    .edit-form { display: flex; gap: 6px; align-items: center; flex-wrap: wrap;
      width: 100%; padding-top: 4px; }
    .edit-form input, .edit-form select { background: #0e1015; border: 1px solid #2c313c;
      border-radius: 4px; color: #d7dae0; font: 11px monospace; padding: 3px 6px; }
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

  // --- kontrolki per-contact (W4-krok 3, port rp 4.0.2): szyfruj /
  // TTL z presetami / menu ⋮ (WIPE, Edytuj kontakt, Usuń kontakt,
  // Usuń parowanie) ---
  const kontrolki = doc.createElement("div");
  kontrolki.className = "kontrolki";

  // --- picker odbiorcow (W4-krok 5, port rp 4.0.2 U3 / UI-v3 pkt 7.2):
  // etykieta Do: + checklista Wybranych + auto-select druzyna/lokacja ---
  let pickerOpen = false;
  let mcMode = "current";
  let mcPicked = new Set();
  // 1d: trwala notka po auto-zaznaczeniu z 0 dopasowaniami; kasowana
  // przy kazdej recznej zmianie
  let mcAutoNote = null;

  const doBtn = doc.createElement("button");
  doBtn.type = "button";
  doBtn.className = "pbtn do-btn";
  doBtn.textContent = "Odbiorcy: — ▾";
  kontrolki.appendChild(doBtn);

  const encLabel = doc.createElement("label");
  encLabel.className = "enc-label";
  const encCheck = doc.createElement("input");
  encCheck.type = "checkbox";
  encCheck.className = "enc-check";
  encCheck.checked = true;
  encLabel.appendChild(encCheck);
  encLabel.appendChild(doc.createTextNode(" Szyfruj szepty"));
  kontrolki.appendChild(encLabel);

  const ttlBtn = doc.createElement("button");
  ttlBtn.type = "button";
  ttlBtn.className = "pbtn ttl-btn";
  ttlBtn.textContent = "⏱ Wyłączone";
  kontrolki.appendChild(ttlBtn);

  const ttlMenu = doc.createElement("div");
  ttlMenu.className = "ttl-menu";
  ttlMenu.style.display = "none";
  kontrolki.appendChild(ttlMenu);

  const menuBtn = doc.createElement("button");
  menuBtn.type = "button";
  menuBtn.className = "pbtn menu-btn";
  menuBtn.textContent = "⋮";
  kontrolki.appendChild(menuBtn);

  const menuList = doc.createElement("div");
  menuList.className = "menu-list";
  menuList.style.display = "none";
  kontrolki.appendChild(menuList);

  const editForm = doc.createElement("div");
  editForm.className = "edit-form";
  editForm.style.display = "none";
  kontrolki.appendChild(editForm);
  main.appendChild(kontrolki);

  let ttlOpen = false;
  let menuOpen = false;
  let editOpen = false;

  const TTL_PRESETS = [0, 30, 120, 600, 3600];
  const TTL_LABELS = (logic.TTL_LABELS) || {
    0: "Wyłączone", 30: "30 sekund", 120: "2 minuty", 600: "10 minut", 3600: "1 godzina",
  };

  function renderTtlMenu() {
    ttlMenu.textContent = "";
    const cur = activeName ? logic.ttlSec(activeName) : null;
    for (const p of TTL_PRESETS) {
      const b = doc.createElement("button");
      b.type = "button";
      b.className = "ttl-item" + ((cur === null && p === 0) || cur === p ? " current" : "");
      b.setAttribute("data-ttl", String(p));
      b.textContent = TTL_LABELS[p] || (p + " s");
      b.addEventListener("click", () => {
        ttlOpen = false;
        ttlMenu.style.display = "none";
        if (activeName) {
          logic.setDisappearing(activeName, p === 0 ? null : p);
          setStatus(p === 0 ? "Znikające wiadomości wyłączone"
            : "Znikające wiadomości: " + (TTL_LABELS[p] || p + " s"), "info");
          renderAll();
        }
      });
      ttlMenu.appendChild(b);
    }
  }

  function renderMenu() {
    menuList.textContent = "";
    const c = activeContact();
    const encOn = c ? c.encryptOut !== false : true;
    const paired = !!(c && c.machine && c.machine.session.active);
    const mk = (action, label, title, disabled, fn, cls) => {
      const b = doc.createElement("button");
      b.type = "button";
      b.className = "menu-item" + (cls ? " " + cls : "");
      b.setAttribute("data-action", action);
      b.textContent = label;
      b.title = title;
      b.disabled = !!disabled;
      b.addEventListener("click", () => {
        menuOpen = false;
        menuList.style.display = "none";
        if (fn) fn();
      });
      menuList.appendChild(b);
    };
    if (c) {
      // WIPE = szyfrowana ramka: zablokowane bez szyfrowania (U7a, rp)
      mk("wipe", "Wyczyść u obu stron",
        encOn ? "Czyści historię rozmowy u Ciebie i u rozmówcy"
          : "Wymaga włączonego szyfrowania — włącz „Szyfruj szepty”",
        !encOn, () => { void runBusy(() => logic.wipe(c.name)); });
      mk("edit", "Edytuj kontakt",
        "Zmień dopełniacz, celownik lub nośnik (szept/telepatia)", false,
        () => { editOpen = true; renderEditForm(); });
      mk("remove", "Usuń kontakt", "Usuń kontakt z listy", false, () => {
        logic.removeContact(c.name);
        selectContact(null);
      });
      if (paired || c.desync) {
        mk("unpair", "Usuń parowanie", "Kasuje klucze szyfrowania po obu stronach",
          false, () => { void runBusy(() => logic.unpair(c.name)); }, "danger");
      }
    }
  }

  function renderEditForm() {
    editForm.textContent = "";
    if (!editOpen) { editForm.style.display = "none"; return; }
    const c = activeContact();
    if (!c) { editOpen = false; editForm.style.display = "none"; return; }
    editForm.style.display = "";
    const mkField = (field, value, kind) => {
      let el;
      if (kind === "select") {
        el = doc.createElement("select");
        for (const [v, lab] of [["szept", "szept"], ["telepatia", "telepatia"]]) {
          const o = doc.createElement("option");
          o.value = v; o.textContent = lab;
          if (v === value) o.selected = true;
          el.appendChild(o);
        }
      } else {
        el = doc.createElement("input");
        el.type = "text";
        el.value = value || "";
        el.placeholder = field;
      }
      el.setAttribute("data-field", field);
      editForm.appendChild(el);
      return el;
    };
    const g = mkField("genitive", c.genitive);
    const d = mkField("dative", c.dative);
    const b = mkField("bearer", c.bearer || "szept", "select");
    const save = doc.createElement("button");
    save.type = "button";
    save.className = "pbtn primary edit-save";
    save.textContent = "Zapisz";
    save.addEventListener("click", () => {
      logic.addContact(c.name, g.value, d.value);
      logic.setBearer(c.name, b.value);
      editOpen = false;
      editForm.style.display = "none";
      setStatus("Zapisano kontakt: " + c.name, "success");
      renderAll();
    });
    editForm.appendChild(save);
    const cancel = doc.createElement("button");
    cancel.type = "button";
    cancel.className = "pbtn edit-cancel";
    cancel.textContent = "Anuluj";
    cancel.addEventListener("click", () => {
      editOpen = false;
      editForm.style.display = "none";
    });
    editForm.appendChild(cancel);
  }

  encCheck.addEventListener("change", () => {
    const c = activeContact();
    if (!c) return;
    logic.setEncryptOut(c.name, encCheck.checked);
    setStatus(encCheck.checked ? "Szyfrowanie włączone: " + c.name
      : "Szyfrowanie wyłączone — szepty wychodzą jawnie", encCheck.checked ? "success" : "info");
    renderAll();
  });
  ttlBtn.addEventListener("click", () => {
    ttlOpen = !ttlOpen;
    ttlMenu.style.display = ttlOpen ? "" : "none";
    if (ttlOpen) renderTtlMenu();
  });
  menuBtn.addEventListener("click", () => {
    menuOpen = !menuOpen;
    menuList.style.display = menuOpen ? "" : "none";
    if (menuOpen) renderMenu();
  });

  const pickerHost = doc.createElement("div");
  pickerHost.className = "picker-host";
  main.appendChild(pickerHost);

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
    // kontrolki (W4-krok 3): stan z kontaktu, jak updateControlsEnabled rp
    encCheck.checked = encOn;
    encCheck.disabled = !c || busy;
    ttlBtn.disabled = !c || !encOn || busy;
    const sec = c && activeName ? logic.ttlSec(activeName) : null;
    ttlBtn.textContent = "⏱ " + (sec ? (TTL_LABELS[sec] || sec + " s") : "Wyłączone");
    ttlBtn.title = sec ? "Znikające wiadomości: " + (TTL_LABELS[sec] || sec + " s") + " — kliknij, aby zmienić"
      : "Znikające wiadomości wyłączone — kliknij, aby włączyć";
    menuBtn.disabled = !c || busy;
    // otwarte menu odzwierciedla bieżący stan (rp: renderMenu reaktywnie)
    if (menuOpen) renderMenu();
    if (ttlOpen) renderTtlMenu();
    renderDoBtn();
    // renderPicker zawsze czysci host (rp: replaceChildren przed early
    // return) — zamkniety picker znika z DOM, otwarty re-renderuje sie
    renderPicker();
  }

  doBtn.addEventListener("click", () => { togglePicker(); });

  function setStatus(text, kind) {
    statusLine.textContent = text || "";
    statusLine.className = "status" + (kind === "error" ? " err" : kind === "success" ? " ok" : "");
  }

  async function runBusy(fn) {
    busy = true;
    updateControls();
    renderPairZone();
    try { await fn(); } catch { /* logika raportuje przez status */ }
    busy = false;
    renderAll();
  }

  // --- picker odbiorcow (W4-krok 5, port rp 4.0.2 U3) ---
  // kontakty w kolejnosci alfabetycznej (stabilna, przewidywalna - lista
  // rozmow sortuje po aktywnosci, checklista ma sie nie ruszac pod rekami)
  function mcSortedContacts() {
    return logic.listContacts()
      .map((n) => logic.getContact(n))
      .filter(Boolean)
      .sort((a, b) => a.name.localeCompare(b.name, "pl"));
  }

  function isPaired(c) {
    return !!(c && c.machine && c.machine.state === "sparowany" && c.machine.session.active);
  }

  // 1d: GMCP desc to pelny opis postaci (MUD anonimowy), nigdy czyste
  // imie — dopasowanie po normalizacji (lowercase + strip diakrytykow,
  // obie strony) i imieniu jako SLOWIE w opisie (word-boundary)
  function mcNorm(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  }
  function mcWordRe(name) {
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp("(?:^|\\W)" + esc + "(?:$|\\W)");
  }

  // auto-zaznaczenie: NIGDY nie wysyla (UI-v3 pkt 7.2) — tylko ustawia
  // zaznaczenie; wysylka zawsze swiadomym [Wyslij]
  function mcAutoSelect(names, emptyNote) {
    const wanted = (names || []).map((n) => mcNorm(n));
    mcPicked = new Set(
      mcSortedContacts()
        .filter((c) => isPaired(c) && wanted.some((w) => w.length > 0 && mcWordRe(mcNorm(c.name)).test(w)))
        .map((c) => c.name)
    );
    if (mcPicked.size === 0) {
      // brak imienia w opisie = brak oficjalnego poznania — 0 jest
      // POPRAWNE; wracamy na Biezacy kontakt i pokazujemy notke
      mcMode = "current";
      mcAutoNote = emptyNote.replace(/^(.)/, (m) => m.toUpperCase()) + " — wybrano: 0 (opisy z gry ≠ imiona kontaktów)";
    } else {
      mcMode = "picked";
      mcAutoNote = null;
    }
    renderPicker();
    renderDoBtn();
  }

  // U3 (pkt 7.2): etykieta Do: — biezacy kontakt albo zestaw Wybranych
  // (pierwsze dwa nazwiska alfabetycznie + "+K"); przy nosniku telepatia
  // zawsze biezacy kontakt (multicast zakazany — ARKSZEPT-v1 v1.4)
  function mcLabel() {
    const c = activeContact();
    if (!c) return "—";
    if (mcMode !== "picked" || c.bearer === "telepatia") return c.name;
    const names = [...mcPicked].sort((a, b) => a.localeCompare(b, "pl"));
    if (names.length === 0) return c.name;
    const head = names.slice(0, 2).join(", ");
    return names.length > 2 ? head + " +" + (names.length - 2) : head;
  }

  function renderDoBtn() {
    const c = activeContact();
    doBtn.textContent = "Odbiorcy: " + mcLabel() + " ▾";
    doBtn.disabled = !c;
    doBtn.title = "Wybierz odbiorców wiadomości";
  }

  function togglePicker() {
    if (!pickerOpen && !activeContact()) return;
    pickerOpen = !pickerOpen;
    if (pickerOpen) {
      // wzajemnie rozlaczny z menu TTL i menu ⋮ (port rp)
      ttlOpen = false;
      ttlMenu.style.display = "none";
      menuOpen = false;
      menuList.style.display = "none";
      editOpen = false;
      editForm.style.display = "none";
    }
    renderPicker();
    renderDoBtn();
  }

  function renderPicker() {
    pickerHost.replaceChildren();
    const c = activeContact();
    if (!pickerOpen || !c) return;

    const panel = doc.createElement("div");
    panel.className = "picker";

    const tele = c.bearer === "telepatia";
    if (tele) {
      // multicast zakazany na telepatii (ARKSZEPT-v1 v1.4): picker
      // pokazuje tylko Biezacy kontakt z notka
      const r = doc.createElement("button");
      r.type = "button";
      r.className = "picker-radio";
      r.textContent = "● Bieżący kontakt (" + c.name + ")";
      r.title = "Telepatia jest 1:1";
      r.setAttribute("role", "radio");
      r.setAttribute("aria-checked", "true");
      r.disabled = true;
      panel.appendChild(r);
      const note = doc.createElement("div");
      note.className = "picker-note";
      note.textContent = "Telepatia jest 1:1 — wysyłka do wielu odbiorców działa tylko szeptem";
      panel.appendChild(note);
      pickerHost.appendChild(panel);
      return;
    }

    const head = doc.createElement("div");
    head.className = "picker-head";
    head.textContent = "Odbiorcy";
    panel.appendChild(head);

    const radioCurrent = doc.createElement("button");
    radioCurrent.type = "button";
    radioCurrent.className = "picker-radio";
    radioCurrent.textContent = (mcMode === "current" ? "● " : "○ ") + "Bieżący kontakt (" + c.name + ")";
    radioCurrent.title = "Wysyłka tylko do rozmowy, którą widzisz";
    radioCurrent.setAttribute("role", "radio");
    radioCurrent.setAttribute("aria-checked", mcMode === "current" ? "true" : "false");
    radioCurrent.addEventListener("click", () => {
      mcMode = "current";
      mcAutoNote = null; // 1d: reczna zmiana kasuje notke auto-zaznaczenia
      renderPicker();
      renderDoBtn();
    });
    panel.appendChild(radioCurrent);

    const radioPicked = doc.createElement("button");
    radioPicked.type = "button";
    radioPicked.className = "picker-radio";
    radioPicked.textContent = (mcMode === "picked" ? "● " : "○ ") + "Wybrani:";
    radioPicked.title = "Wysyłka do zaznaczonych sparowanych kontaktów";
    radioPicked.setAttribute("role", "radio");
    radioPicked.setAttribute("aria-checked", mcMode === "picked" ? "true" : "false");
    radioPicked.addEventListener("click", () => {
      mcMode = "picked";
      mcAutoNote = null;
      renderPicker();
      renderDoBtn();
    });
    panel.appendChild(radioPicked);

    const list = doc.createElement("div");
    list.className = "pick-list";
    for (const k of mcSortedContacts()) {
      const paired = isPaired(k);
      const item = doc.createElement("label");
      item.className = "pick-item";
      if (!paired) item.title = "Sparuj najpierw";
      const cb = doc.createElement("input");
      cb.type = "checkbox";
      cb.checked = mcPicked.has(k.name);
      cb.disabled = !paired;
      cb.addEventListener("change", () => {
        if (cb.checked) mcPicked.add(k.name);
        else mcPicked.delete(k.name);
        mcMode = "picked";
        mcAutoNote = null; // 1d
        renderPicker();
        renderDoBtn();
      });
      item.appendChild(cb);
      item.appendChild(doc.createTextNode(k.name));
      list.appendChild(item);
    }
    panel.appendChild(list);

    const auto = doc.createElement("div");
    auto.className = "pick-auto";
    const teamBtn = doc.createElement("button");
    teamBtn.type = "button";
    teamBtn.className = "pick-team";
    teamBtn.textContent = "Cała drużyna";
    teamBtn.title = "Zaznacz sparowane kontakty z aktualnej drużyny";
    teamBtn.addEventListener("click", () => {
      const names = typeof logic.teamMembers === "function" ? logic.teamMembers() : [];
      mcAutoSelect(names, "Drużyna: brak sparowanych kontaktów do zaznaczenia");
    });
    const locBtn = doc.createElement("button");
    locBtn.type = "button";
    locBtn.className = "pick-location";
    locBtn.textContent = "Wszyscy na lokacji";
    locBtn.title = "Zaznacz sparowane kontakty obecne na lokacji";
    locBtn.addEventListener("click", () => {
      const objs = typeof logic.locationPlayers === "function" ? logic.locationPlayers() : [];
      const names = objs
        .filter((o) => o.__category === "player" || o.__category === "team")
        .map((o) => o.desc || "");
      mcAutoSelect(names, "Lokacja: brak sparowanych kontaktów do zaznaczenia");
    });
    auto.appendChild(teamBtn);
    auto.appendChild(locBtn);
    panel.appendChild(auto);

    const count = doc.createElement("div");
    count.className = "pick-count";
    count.textContent = "wybrano: " + mcPicked.size + " — sparowani";
    panel.appendChild(count);

    // 1d: trwala notka po auto-zaznaczeniu z 0 dopasowaniami
    if (mcAutoNote) {
      const note = doc.createElement("div");
      note.className = "picker-note";
      note.textContent = mcAutoNote;
      panel.appendChild(note);
    }

    pickerHost.appendChild(panel);
  }

  async function sendNow() {
    const c = activeContact();
    const text = textarea.value;
    if (!c || !text.trim()) return;
    textarea.value = "";
    // U3 (UI-v3 pkt 7.2): jawny wybor "Wybrani" przy nosniku szept =
    // multicast szeregowy; telepatia zawsze 1:1 (picker zablokowany)
    if (mcMode === "picked" && c.bearer !== "telepatia") {
      const targets = [...mcPicked].sort((a, b) => a.localeCompare(b, "pl"));
      if (targets.length === 0) {
        setStatus("Zaznacz co najmniej jednego odbiorcę", "error");
        return;
      }
      await runBusy(() => logic.sendMulticast(c.name, text, targets));
      return;
    }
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
    ttlOpen = false; menuOpen = false; editOpen = false;
    ttlMenu.style.display = "none";
    menuList.style.display = "none";
    editForm.style.display = "none";
    // U3: zaznaczenie multicastu resetuje sie przy przelaczeniu rozmowy —
    // wysylka zawsze do zestawu widocznego na etykiecie Do:
    pickerOpen = false;
    mcMode = "current";
    mcPicked = new Set();
    mcAutoNote = null; // 1d: notka auto-zaznaczenia ginie z pickerem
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
