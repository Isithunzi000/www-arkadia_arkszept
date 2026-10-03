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
