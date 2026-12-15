// arkadia_arkszept v1.7.6 | 14-12-2026
(function () {
  'use strict';

  if (window.__arkadia_arkszept_loaded__) return;
  window.__arkadia_arkszept_loaded__ = true;

  if (typeof Input === 'undefined') return;

  function isFirefox() {
    try { return /firefox/i.test(navigator.userAgent); } catch (e) { return false; }
  }

  var EXT_VERSION  = '1.7.6';
  var EXT_DATE     = '14-12-2026';
  var UPDATE_URL   = 'https://isithunzi000.github.io/www-arkadia_arkszept/index.json';

  var Z_UPDATE = 99999;

  // =========================================================================
  // SHIM DRUTU (W1 akumulacja + W2 bramkowanie) — adapter IO www,
  // zero logiki pluginu. Akumulacja per type = port semantyki
  // flushMessageBuffer/pendingMsgTails Dargotha; bramkowane sa ramki
  // gmcp_msgs type 'comm' I 'other' — 'other' to na zywym drucie klasa
  // odpowiedzi-bledow komend ('Szepnij komu co?' itd., logi 2026-12-14);
  // bez niego www nie widzial bledow wysylki, ktore dg widzi przez
  // triggery typ-agnostic. Bramka = ramka NIE trafia do oryginalnego
  // parsera — shim sklebia ja sam i drukuje werdykty logiki:
  // pass = do Output.buffer z typem ramki (identycznie jak klient www),
  // mask = zjedzona, replace = podmiana tresci. Bez handlera logiki
  // (modul ESM laduje chwile po skrypcie klasycznym) ramki sa
  // buforowane i puszczane fail-open z wierzkiem 200 ramek.
  // =========================================================================

  var ANSI_RX = /\x1B\[[0-9;?]*[ -\/]*[@-~]/g;

  function stripAnsi(s) {
    return String(s == null ? '' : s).replace(ANSI_RX, '');
  }

  // Typy bramkowane: pelny pipeline jak w dg (triggery dg odpalaja na
  // kazdej linii). 'other' = klasa odpowiedzi-bledow komend na zywym
  // drucie — wyrzucenie jej poza bramke = www nie raportuje bledow
  // wysylki (wada zywego testu 2026-12-14).
  var GATED = { comm: true, other: true };

  var pendingMsgTails = {};   // type bramkowany -> resztka niepelnej linii (raw)
  var completedLines = [];    // diagnostyka: linie pass (stripped)
  var outputPushed = [];      // diagnostyka: raw wpuszczone do Output.buffer
  var lineHandler = null;     // werdyktownik z arkszept_logic (W2)
  var preModuleBuffer = [];   // surowe ramki bramkowane zanim logika wstala
  var PRE_MODULE_CAP = 200;

  // Stan team/objects (W4-krok 2): port ~80 linii TeamManager/ObjectManager
  // Dargotha. Semantyka 1:1 z klientem www (Game.data.objects w
  // client.min.js): Nums = replace (id spoza listy wypada ze stanu),
  // Data = merge per id. Ramki zawsze idą dalej do oryginalnego parsera —
  // shim tylko podgląda. Źródło danych domknięte analizą 2026-10-03.
  var objNums = [];       // ostatnia lista id z Objects.Nums
  var objData = {};       // id (string) -> scalone pola Objects.Data
  var preModuleOpen = false;  // cap przekroczony: juz nigdy nie bramkujemy

  // Druk do outputu gry: dokladnie sciezka klienta www dla gmcp_msgs
  // (client.min.js: push {text, type} z klejeniem do ostatniego
  // wpisu tego samego typu — kolorowanie per typ z Char.Colors).
  function pushToOutput(raw, type) {
    try {
      if (typeof Output !== 'undefined' && Output && Array.isArray(Output.buffer)) {
        var n = Output.buffer.length;
        if (n && Output.buffer[n - 1].type === type) {
          Output.buffer[n - 1].text += raw;
        } else {
          Output.buffer.push({ text: raw, type: type });
        }
        outputPushed.push(raw);
        return true;
      }
    } catch (e) { /* shim nigdy nie wolno przerwac klienta */ }
    return false;
  }

  function applyVerdict(raw, stripped, verdict, type) {
    if (!verdict || verdict.action === 'pass') {
      completedLines.push(stripped);
      pushToOutput(raw, type);
      return;
    }
    if (verdict.action === 'mask') return;
    if (verdict.action === 'replace') {
      // W3: werdykt foreign (obce echo z markerem) kolorujemy pomaranczowo
      // — port colorWhole z index.ts; reszta replace idzie bez koloru
      var repl = String(verdict.text == null ? '' : verdict.text);
      if (verdict.foreign) repl = '\x1B[38;5;208m' + repl + '\x1B[0m';
      // terminator jak w pass: podmiana nie wolna skleic linii
      pushToOutput(repl + '\n', type);
      return;
    }
    completedLines.push(stripped);
    pushToOutput(raw, type);
  }

  // Kompletna linia ramki bramkowanej: strip ANSI do matche'a, werdykt
  // logiki, raw (z ANSI) wpuszczany dalej dla pass. Werdykt liczony z
  // linii bez terminatora (matche wzorcow jak dotychczas); terminator
  // zostaje w raw idacym do druku.
  function deliverLine(raw, type) {
    var stripped = stripAnsi(raw).replace(/\n$/, '');
    if (lineHandler) {
      var verdict = null;
      try { verdict = lineHandler(stripped); } catch (e) { verdict = null; }
      applyVerdict(raw, stripped, verdict, type);
    } else {
      completedLines.push(stripped);
      pushToOutput(raw, type);
    }
  }

  function flushType(type) {
    var tail = pendingMsgTails[type];
    if (tail) deliverLine(tail, type);
    delete pendingMsgTails[type];
  }

  function flushAllTails() {
    Object.keys(pendingMsgTails).forEach(flushType);
  }

  // Granica paczki: przy ramce typu `type` spuszczamy taili wszystkich
  // POZOSTALYCH typow bramkowanych (port semantyki grupowania po typie
  // z flushMessageBuffer Dargotha).
  function flushGatedTailsExcept(type) {
    Object.keys(pendingMsgTails).forEach(function (t) {
      if (t !== type) flushType(t);
    });
  }

  function accumulate(type, decoded) {
    var parts = ((pendingMsgTails[type] || '') + decoded).split('\n');
    var rest = parts.pop();
    // Koniec linii dokladany z powrotem: oryginalny klient przepuszcza
    // ramke verbatim (z '\n'), a wpisy klei per typ — linia bez
    // terminatora skleilaby sie z nastepna ramka w jeden wiersz
    // (blad live 2026-12-15: cala gra drukowana bez koncow linii).
    for (var i = 0; i < parts.length; i++) deliverLine(parts[i] + '\n', type);
    if (rest === '') delete pendingMsgTails[type];
    else pendingMsgTails[type] = rest;
  }

  // Objects.Nums: nowa lista id = pełny opis lokacji; id spadające z listy
  // przestają być aktualne (replace, jak w Game.data.objects klienta).
  function handleObjectsNums(payload) {
    if (!Array.isArray(payload)) return;
    objNums = payload.map(function (n) { return parseInt(n, 10); });
    var keep = {};
    for (var i = 0; i < objNums.length; i++) keep[objNums[i]] = true;
    Object.keys(objData).forEach(function (id) {
      if (!keep[id]) delete objData[id];
    });
  }

  // Objects.Data: pola per id scalane przyrostowo (merge per id).
  function handleObjectsData(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return;
    Object.keys(payload).forEach(function (id) {
      var cur = objData[id] || {};
      var add = payload[id] && typeof payload[id] === 'object' ? payload[id] : {};
      objData[id] = Object.assign({}, cur, add);
    });
  }

  function objectsOnLocation() {
    var out = [];
    Object.keys(objData).forEach(function (id) {
      var o = objData[id];
      var entry = Object.assign({}, o);
      entry.id = id;
      // __category jak w ObjectManager Dargotha: avatar→player,
      // sam team→team; konsument (picker multicastu) filtruje obie.
      entry.__category = o.avatar === true ? 'player'
        : (o.team === true ? 'team' : '');
      out.push(entry);
    });
    return out;
  }

  function teamMembers() {
    var seen = {};
    var out = [];
    Object.keys(objData).forEach(function (id) {
      var o = objData[id];
      if (o.team === true && typeof o.desc === 'string' && !seen[o.desc]) {
        seen[o.desc] = true;
        out.push(o.desc);
      }
    });
    return out;
  }

  function handleGmcpMsgs(payload) {
    var type = payload && payload.type;
    var text = payload && payload.text;
    if (typeof type !== 'string' || typeof text !== 'string') return;
    var decoded;
    try { decoded = atob(text); } catch (e) { return; }
    if (type === 'prompt') { flushAllTails(); return; }
    if (!GATED[type]) return; // inne typy: granica paczki + do oryginalu
    if (preModuleOpen || !lineHandler) {
      if (preModuleBuffer.length >= PRE_MODULE_CAP) {
        // fail-open: nigdy nie wolno zgubic tekstu gry
        preModuleOpen = true;
        for (var i = 0; i < preModuleBuffer.length; i++) {
          accumulate(preModuleBuffer[i].t, preModuleBuffer[i].d);
        }
        preModuleBuffer.length = 0;
        accumulate(type, decoded);
      } else {
        preModuleBuffer.push({ t: type, d: decoded });
      }
      return;
    }
    accumulate(type, decoded);
  }

  // Hook GMCP (wzór cal.js): widzi surowa ramke IAC SB GMCP ... IAC SE.
  // Ramki gmcp_msgs bramkowanych typow ('comm', 'other') nie trafiaja
  // do oryginalnego parsera; wszystko inne — w tym prompt — przechodzi
  // do oryginalu zawsze.
  var _origGmcp = null;
  if (typeof Gmcp !== 'undefined' && Gmcp &&
      typeof Gmcp.parse_option_subnegotiation === 'function') {
    _origGmcp = Gmcp.parse_option_subnegotiation;
    Gmcp.parse_option_subnegotiation = function (match) {
      var gated = false;
      try {
        var message = match.substring(2, match.length - 2);
        if (message.charCodeAt(0) === 0xC9) {
          var spaceIdx = message.indexOf(' ');
          var pkg = spaceIdx > 0 ? message.substring(1, spaceIdx) : '';
          // Drut Arkadii: nazwy pakietów lecą małymi literami
          // (objects.nums / objects.data) — match case-insensitive.
          var pkgNorm = pkg.toLowerCase();
          if (pkgNorm === 'objects.nums' || pkgNorm === 'objects.data') {
            // podgląd dla celowania multicastu; ramka idzie dalej zawsze
            var objPayload = null;
            try { objPayload = JSON.parse(message.substring(spaceIdx + 1)); }
            catch (e) { objPayload = null; }
            if (objPayload !== null) {
              if (pkgNorm === 'objects.nums') handleObjectsNums(objPayload);
              else handleObjectsData(objPayload);
            }
          } else if (pkg === 'gmcp_msgs') {
            var payload = null;
            try { payload = JSON.parse(message.substring(spaceIdx + 1)); }
            catch (e) { payload = null; }
            if (payload) {
              // granica paczki: cokolwiek innego spuszcza taili
              // bramkowanych typów (prompt robi to we własnym handlerze)
              if (payload.type !== 'prompt') flushGatedTailsExcept(payload.type);
              handleGmcpMsgs(payload);
              if (GATED[payload.type]) gated = true;
            }
          }
        }
      } catch (e) { /* shim nigdy nie wolno przerwac klienta */ }
      if (gated) return; // zjedzona przez bramke
      return _origGmcp(match);
    };
  }

  // Hook Input.send: brama komend pluginu. Handler logiki (W2) zjada
  // komende = zero echa, zero wysylki; nieznane = do oryginalu.
  var _origInput = null;
  if (typeof Input !== 'undefined' && Input && typeof Input.send === 'function') {
    _origInput = Input.send;
    Input.send = function (cmd) {
      var h = null;
      try { h = window.__arkszept_on_command__ || null; } catch (e) { h = null; }
      if (h) {
        var eaten = false;
        try { eaten = !!h(cmd); } catch (e) { eaten = false; }
        if (eaten) return;
      }
      return _origInput(cmd);
    };
  }

  // Rejestracja werdyktownika (wołana z arkszept_main po zaladowaniu
  // modulow ESM): odtworzenie zbuforowanych ramek comm w kolejnosci.
  function setLineHandler(fn) {
    lineHandler = fn;
    if (preModuleBuffer.length) {
      for (var i = 0; i < preModuleBuffer.length; i++) {
        accumulate(preModuleBuffer[i].t, preModuleBuffer[i].d);
      }
      preModuleBuffer.length = 0;
    }
  }

  // Wysylka z tlumionym echem: preferowany window.client
  // (wzór truwera; w obecnym buildzie klienta nie istnieje), zywy build =
  // Client.send (surowy zapis do socketu + CRLF — echo z warstwy klienta
  // w ogole nie jest ruszane), fallback = Input.send (z echem, degraded).
  function sendQuiet(cmd) {
    if (typeof window !== 'undefined' && window.client &&
        typeof window.client.sendCommand === 'function') {
      var _ec = window.client.echoCommand;
      window.client.echoCommand = function () {};
      try { window.client.sendCommand(cmd, false); }
      finally { window.client.echoCommand = _ec; }
      return;
    }
    if (typeof Client !== 'undefined' && Client &&
        typeof Client.send === 'function') {
      Client.send(cmd + '\r\n');
      return;
    }
    if (_origInput) _origInput(cmd);
  }

  // Powierzchnia diagnostyczno-testowa (analog adapterow testowych rp):
  // widoczna tylko jako global, UI jej nie pokazuje.
  window.__arkszept_shim = {
    pendingCount: function () { return Object.keys(pendingMsgTails).length; },
    drainLines: function () { var l = completedLines; completedLines = []; return l; },
    drainOutput: function () { var l = outputPushed; outputPushed = []; return l; },
    preModuleCount: function () { return preModuleBuffer.length; },
    setLineHandler: setLineHandler,
    flushAll: flushAllTails,
    stripAnsi: stripAnsi,
    sendQuiet: sendQuiet,
    getTeamMembers: teamMembers,
    getObjectsOnLocation: objectsOnLocation,
    // W30: wersja/dla stopki panelu (main.js -> createArkszeptPanel)
    version: function () { return EXT_VERSION; },
    buildDate: function () { return EXT_DATE; }
  };

  // =========================================================================
  // MODULY ESM: od fali W0 laduje je osobny skrypt tresci w swiecie
  // IZOLOWANYM (arkszept_loader.js) — MV3 nie daje chrome.runtime w
  // world MAIN, a document.currentScript jest tam zawsze null (stary
  // loader extensionBaseUrl zwracal null = plugin cicho martwy).
  // =========================================================================

  // =========================================================================
  // UPDATE CHECK (infra wzorzec cal/truwer — 1:1 mechanizm, nie logika pluginu)
  // =========================================================================

  function versionNewer(remote, local) {
    var r = String(remote).split('.').map(Number);
    var l = String(local).split('.').map(Number);
    var len = Math.max(r.length, l.length);
    for (var i = 0; i < len; i++) {
      var a = r[i] || 0, b = l[i] || 0;
      if (a > b) return true;
      if (a < b) return false;
    }
    return false;
  }

  function showUpdateNotification(version, zipUrl) {
    if (window.__arkadia_update_active__) {
      document.addEventListener('arkadia_update_dismissed', function handler() {
        document.removeEventListener('arkadia_update_dismissed', handler);
        showUpdateNotification(version, zipUrl);
      }, { once: true });
      return;
    }
    if (document.getElementById('arkadia-arkszept-update')) return;
    window.__arkadia_update_active__ = true;
    var previousFocus = document.activeElement;
    var dismissed = false;

    function dismiss() {
      if (dismissed) return;
      dismissed = true;
      overlay.remove();
      window.__arkadia_update_active__ = false;
      if (previousFocus && typeof previousFocus.focus === 'function' && previousFocus.isConnected) {
        previousFocus.focus();
      }
      document.dispatchEvent(new CustomEvent('arkadia_update_dismissed'));
    }

    function onKeydown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        dismiss();
        return;
      }
      if (e.key !== 'Tab') return;
      var first = link;
      var last = dismissBtn;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    var overlay = document.createElement('div');
    overlay.id = 'arkadia-arkszept-update';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'arkadia-arkszept-update-title');
    overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;' +
      'z-index:' + Z_UPDATE + ';display:flex;align-items:center;justify-content:center;' +
      'background:rgba(0,0,0,0.6);';

    var box = document.createElement('div');
    box.style.cssText = 'background:#1a1a1a;border:2px solid #555;border-radius:8px;' +
      'padding:28px 36px;font-family:monospace;color:#e0e0e0;text-align:center;' +
      'box-shadow:0 8px 32px rgba(0,0,0,0.8);max-width:420px;width:90%;';

    var title = document.createElement('div');
    title.textContent = 'arkadia_arkszept';
    title.style.cssText = 'font-size:20px;font-weight:bold;color:#fff;margin-bottom:10px;';

    var msg = document.createElement('div');
    msg.id = 'arkadia-arkszept-update-title';
    msg.textContent = 'Dostępna nowa wersja ' + version;
    msg.style.cssText = 'font-size:16px;color:#bbb;margin-bottom:6px;';

    var sub = document.createElement('div');
    sub.textContent = 'Pobierz ZIP, rozpakuj do tego samego folderu, odśwież rozszerzenie.';
    sub.style.cssText = 'font-size:12px;color:#888;margin-bottom:24px;';

    var row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:12px;justify-content:center;';

    var link = document.createElement('a');
    link.href = '#';
    link.textContent = 'Pobierz';
    link.style.cssText = 'background:#2a6496;color:#fff;padding:10px 28px;' +
      'border-radius:4px;text-decoration:none;font-size:15px;cursor:pointer;';
    link.addEventListener('click', function (e) {
      e.preventDefault();
      fetch(zipUrl)
        .then(function (r) { return r.blob(); })
        .then(function (blob) {
          var blobUrl = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = blobUrl;
          a.download = 'arkadia_arkszept.zip';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(function () { URL.revokeObjectURL(blobUrl); }, 1000);
          setTimeout(function () { dismiss(); }, 300);
        })
        .catch(function () {
          window.open(zipUrl);
          setTimeout(function () { dismiss(); }, 300);
        });
    });

    var dismissBtn = document.createElement('button');
    dismissBtn.textContent = 'Później';
    dismissBtn.style.cssText = 'background:#333;border:1px solid #555;color:#aaa;' +
      'padding:10px 20px;border-radius:4px;font-size:15px;cursor:pointer;font-family:monospace;';
    dismissBtn.onclick = function () { dismiss(); };

    row.appendChild(link);
    row.appendChild(dismissBtn);
    box.appendChild(title);
    box.appendChild(msg);
    box.appendChild(sub);
    box.appendChild(row);
    overlay.appendChild(box);

    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) dismiss();
    });
    overlay.addEventListener('keydown', onKeydown);

    document.body.appendChild(overlay);
    link.focus();
  }

  setTimeout(function () {
    if (isFirefox()) return; // natywna aktualizacja FF z updates.json
    fetch(UPDATE_URL, { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data && data.version && versionNewer(data.version, EXT_VERSION)) {
          var zipFile = data.zip || ('arkadia_arkszept_' + String(data.version).replace(/\./g, '_') + '.zip');
          showUpdateNotification(data.version, 'https://isithunzi000.github.io/www-arkadia_arkszept/' + zipFile);
        }
      })
      .catch(function () {});
  }, 1000);

})();
