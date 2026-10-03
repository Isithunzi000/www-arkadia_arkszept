// arkadia_arkszept v1.0.0 | 03-10-2026
(function () {
  'use strict';

  if (window.__arkadia_arkszept_loaded__) return;
  window.__arkadia_arkszept_loaded__ = true;

  if (typeof Input === 'undefined') return;

  var EXT_VERSION  = '1.0.0';
  var EXT_DATE     = '03-10-2026';
  var UPDATE_URL   = 'https://isithunzi000.github.io/www-arkadia_arkszept/index.json';

  var Z_UPDATE = 99999;

  // =========================================================================
  // SHIM DRUTU (W1) — adapter IO www, zero logiki pluginu
  // Akumulacja ramek gmcp_msgs per type: port semantyki
  // flushMessageBuffer/pendingMsgTails Dargotha (src/web/MudClient.ts) —
  // ciagle ramki tego samego typu sklejane do '\n'; granica paczki =
  // zmiana typu albo prompt. Bez tego marker rozciety miedzy ramkami
  // bylby niewykryty (PLAN.md §2.2/§3.3, ryzyko 3 domkniete 2026-10-03).
  // =========================================================================

  var ANSI_RX = /\x1B\[[0-9;?]*[ -\/]*[@-~]/g;

  function stripAnsi(s) {
    return String(s == null ? '' : s).replace(ANSI_RX, '');
  }

  var pendingMsgTails = {};   // type -> resztka niepelnej linii (raw)
  var lastMsgType = null;     // typ ostatniej ramki gmcp_msgs (granica paczki)
  var completedLines = [];    // kompletne linie (stripped); W1: bufor konsumowany przez fale W2

  function deliverLine(raw) {
    completedLines.push(stripAnsi(raw));
  }

  function flushType(type) {
    var tail = pendingMsgTails[type];
    if (tail) deliverLine(tail);
    delete pendingMsgTails[type];
  }

  function flushAllTails() {
    Object.keys(pendingMsgTails).forEach(flushType);
    lastMsgType = null;
  }

  function handleGmcpMsgs(payload) {
    var type = payload && payload.type;
    var text = payload && payload.text;
    if (typeof type !== 'string' || typeof text !== 'string') return;
    var decoded;
    try { decoded = atob(text); } catch (e) { return; }
    if (type === 'prompt') { flushAllTails(); return; }
    if (lastMsgType !== null && type !== lastMsgType) flushType(lastMsgType);
    lastMsgType = type;
    var parts = ((pendingMsgTails[type] || '') + decoded).split('\n');
    var rest = parts.pop();
    for (var i = 0; i < parts.length; i++) deliverLine(parts[i]);
    if (rest === '') delete pendingMsgTails[type];
    else pendingMsgTails[type] = rest;
  }

  // Hook GMCP (wzór cal.js): widzi surowa ramke IAC SB GMCP ... IAC SE.
  // Ramki gmcp_msgs akumulujemy; ORYGINAL ZAWSZE DOSTAJE RAMKE (nawet
  // uszkodzona — nigdy nie wolno zerwac wyswietlania gry).
  var _origGmcp = null;
  if (typeof Gmcp !== 'undefined' && Gmcp &&
      typeof Gmcp.parse_option_subnegotiation === 'function') {
    _origGmcp = Gmcp.parse_option_subnegotiation;
    Gmcp.parse_option_subnegotiation = function (match) {
      try {
        var message = match.substring(2, match.length - 2);
        if (message.charCodeAt(0) === 0xC9) {
          var spaceIdx = message.indexOf(' ');
          if (spaceIdx > 0 && message.substring(1, spaceIdx) === 'gmcp_msgs') {
            var payload = null;
            try { payload = JSON.parse(message.substring(spaceIdx + 1)); }
            catch (e) { payload = null; }
            if (payload) handleGmcpMsgs(payload);
          }
        }
      } catch (e) { /* shim nigdy nie wolno przerwac klienta */ }
      return _origGmcp(match);
    };
  }

  // Hook Input.send: brama komend pluginu. W1: sama podatnosc lancuchowa —
  // fale W2+ rejestruja tu komendy (/arkszept ...). Nieznane = do oryginalu.
  var _origInput = null;
  if (typeof Input !== 'undefined' && Input && typeof Input.send === 'function') {
    _origInput = Input.send;
    Input.send = function (cmd) {
      return _origInput(cmd);
    };
  }

  // Wysylka z tlumionym echem (PLAN.md §3.3): preferowany window.client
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
    flushAll: flushAllTails,
    stripAnsi: stripAnsi,
    sendQuiet: sendQuiet
  };

  // =========================================================================
  // LOADER MODULOW ESM (W2)
  // Skrypt tresci MV3 jest klasyczny — modulow ESM (wire/vos/...) nie zaladuje
  // bezposrednio. Wstrzykujemy <script type="module"> z URL rozszerzenia;
  // manifest udostepnia pliki stronie przez web_accessible_resources, a
  // arkadia.rpg.pl nie wysyla naglowka CSP (curl zweryfikowano 2026-10-03).
  // =========================================================================
  function extensionBaseUrl() {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) {
        return chrome.runtime.getURL('arkadia_arkszept/');
      }
    } catch (e) {}
    // Fallback: chrome.runtime bywa niedostepny w world MAIN — wyprowadzamy
    // baze z URL biezacego skryptu (chrome-extension://<id>/arkadia_arkszept/).
    try {
      var cs = document.currentScript;
      if (cs && typeof cs.src === 'string' && cs.src.indexOf('chrome-extension://') === 0) {
        return cs.src.substring(0, cs.src.lastIndexOf('/') + 1);
      }
    } catch (e) {}
    return null;
  }

  function loadModules() {
    var base = extensionBaseUrl();
    if (!base || !document.documentElement) return;
    var s = document.createElement('script');
    s.type = 'module';
    s.src = base + 'arkszept_main.js';
    document.documentElement.appendChild(s);
  }

  loadModules();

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

    function dismiss() {
      overlay.remove();
      window.__arkadia_update_active__ = false;
      document.dispatchEvent(new CustomEvent('arkadia_update_dismissed'));
    }

    var overlay = document.createElement('div');
    overlay.id = 'arkadia-arkszept-update';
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

    document.body.appendChild(overlay);
  }

  setTimeout(function () {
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
