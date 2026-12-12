#!/usr/bin/env node
'use strict';

const fs   = require('fs');
const path = require('path');

const RELEASES = path.join(__dirname, '..', 'releases');
const DIST     = path.join(__dirname, '..', 'dist');

fs.mkdirSync(DIST, { recursive: true });

const allZips = fs.readdirSync(RELEASES).filter(function (f) { return f.endsWith('.zip'); });
if (!allZips.length) {
  console.error('BLAD: brak zipow w releases/ — pustego dist/ nie wolno publikowac');
  process.exit(1);
}

function parseVersion(filename) {
  var m = filename.match(/_(\d+)_(\d+)_(\d+)\.zip$/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

var zips = allZips.filter(function (f) {
  if (!parseVersion(f)) {
    console.error('POMINIETY (nieparsowalna nazwa): ' + f);
    return false;
  }
  return true;
});
if (!zips.length) {
  console.error('BLAD: zaden zip w releases/ nie ma parsowalnej wersji');
  process.exit(1);
}

function versionCmp(a, b) {
  var pa = parseVersion(a), pb = parseVersion(b);
  for (var i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pb[i] - pa[i];
  }
  return 0;
}

zips.sort(versionCmp);
var latestZip = zips[0];
var vParts    = parseVersion(latestZip);
var version   = vParts.join('.');

// Guard spojnosci wersji (B2): nazwa zipa == EXT_VERSION w zrodle ==
// version w manifest.json. Zle nazwany zip nie moze wdrozyc sie po cichu
// pod blednym numerem - mismatch przerywa build.
function unzipText(zipFile, entry) {
  return require('child_process').execSync(
    'unzip -p "' + path.join(RELEASES, zipFile) + '" "' + entry + '"',
    { encoding: 'utf8' });
}

var pkgDir  = 'arkadia_arkszept';
var srcText = unzipText(latestZip, pkgDir + '/arkszept.js');
var mExt    = srcText.match(/var EXT_VERSION\s*=\s*'([^']+)'/);
var manVer  = JSON.parse(unzipText(latestZip, pkgDir + '/manifest.json')).version;
var extVer  = mExt && mExt[1];
if (extVer !== version || manVer !== version) {
  console.error('BLAD: niespojnosc wersji w ' + latestZip +
    ': nazwa=' + version + ' EXT_VERSION=' + extVer + ' manifest=' + manVer);
  process.exit(1);
}
console.log('Guard wersji OK: ' + version);

fs.copyFileSync(path.join(RELEASES, latestZip), path.join(DIST, latestZip));
fs.copyFileSync(path.join(RELEASES, latestZip), path.join(DIST, 'arkadia_arkszept.zip'));

// Kanal Firefoksa: do dist/ trafia PODPISANY XPI (artefakt z joba podpisujacego;
// AMO dopisuje sygnature, wiec nie jest bajtowo identyczny z zipa w releases/).
// Bez XPI build pada — publikacja dist/ bez kanalu aktualizacji FF jest bledem.
var crypto = require('crypto');
var pkgName = 'arkadia_arkszept';
var geckoId = (function () {
  var m = unzipText(latestZip, pkgDir + '/manifest.json')
    .match(/"id"\s*:\s*"([^"]+)"/);
  return m && m[1];
})();
if (!geckoId) {
  console.error('BLAD: brak browser_specific_settings.gecko.id w manifest.json');
  process.exit(1);
}

var signedXpiArg = process.argv[2];
if (!signedXpiArg) {
  console.error('BLAD: brak sciezki podpisanego XPI (argv[2]) — dist/ bez kanalu FF nie wolno publikowac');
  process.exit(1);
}
var signedXpi = path.resolve(process.cwd(), signedXpiArg);
if (!fs.existsSync(signedXpi)) {
  console.error('BLAD: podpisany XPI nie istnieje: ' + signedXpi);
  process.exit(1);
}

var xpiVersioned = pkgName + '_' + vParts.join('_') + '.xpi';
fs.copyFileSync(signedXpi, path.join(DIST, xpiVersioned));
fs.copyFileSync(signedXpi, path.join(DIST, pkgName + '.xpi'));
var xpiHash = crypto.createHash('sha256').update(fs.readFileSync(signedXpi)).digest('hex');

// updates.json w formacie Mozilli dla self-hosted (id z manifestu):
// https://extensionworkshop.com/documentation/manage/updating-your-extension/
var updates = {
  addons: {}
};
updates.addons[geckoId] = {
  updates: [{
    version: version,
    update_link: 'https://isithunzi000.github.io/www-' + pkgName + '/' + xpiVersioned,
    update_hash: 'sha256:' + xpiHash
  }]
};
fs.writeFileSync(path.join(DIST, 'updates.json'), JSON.stringify(updates, null, 2));
console.log('updates.json: ' + geckoId + ' -> ' + xpiVersioned + ' sha256:' + xpiHash.slice(0, 12) + '...');

var index = {
  built:   new Date().toISOString(),
  version: version,
  zip:     latestZip,
};

fs.writeFileSync(path.join(DIST, 'index.json'), JSON.stringify(index, null, 2));

console.log('Gotowe: ' + latestZip + ' -> dist/' + latestZip + ' + dist/arkadia_arkszept.zip');
console.log('index.json: version=' + version);
fs.readdirSync(DIST).forEach(function (f) { console.log('  dist/' + f); });
