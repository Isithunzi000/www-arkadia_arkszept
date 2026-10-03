// Strażnik dokumentu referencyjnego GMCP — pinezkuje kompletność
// transkrypcji specyfikacji serwerowej (forum t=740) w docs/GMCP-ARKADIA.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DOC = join(ROOT, 'docs', 'GMCP-ARKADIA.md');

test('dokument GMCP istnieje w docs/', () => {
  assert.ok(existsSync(DOC), 'docs/GMCP-ARKADIA.md musi istnieć');
});

const doc = existsSync(DOC) ? readFileSync(DOC, 'utf8') : '';

test('źródło dokumentu pinezkowane (wątek forum t=740)', () => {
  assert.ok(
    doc.includes('arkadia.rpg.pl/forum/viewtopic.php?t=740'),
    'dokument musi cytować źródło (oficjalny wątek forum)'
  );
});

test('wszystkie sześć modułów serwerowych opisanych', () => {
  for (const mod of ['Core', 'Char', 'Room', 'Objects', 'Gmcp_msgs', 'Mail']) {
    assert.ok(
      new RegExp(`## ${mod}`).test(doc),
      `brak sekcji modułu ${mod}`
    );
  }
});

test('komunikaty kluczowe dla portu obecne', () => {
  for (const phrase of [
    'Core.Ping',
    'Core.Supports.Set',
    'Core.Options',
    'base64_gmcp_msgs',
    'Char.Info',
    'Char.State',
    'Char.Colors',
    'Char.Options',
    'Room.Info',
    'Room.Time',
    'Objects.Nums',
    'Objects.Data',
    'Gmcp_msgs',
    'Mail.State',
  ]) {
    assert.ok(doc.includes(phrase), `brak komunikatu ${phrase}`);
  }
});

test('pełna lista typów gmcp_msgs zachowana', () => {
  for (const t of [
    'combat.avatar', 'combat.team', 'combat.others', 'emotes', 'comm',
    'room.combat', 'room.long', 'room.short', 'room.item', 'room.exits',
    'room.contents.living', 'room.contents.object', 'room.contents',
    'living.long', 'object.long', 'system.login', 'mail', 'editor.mail',
    'editor', 'notification.mail', 'notification.common',
    'notification.knowledge', 'notification.relations',
    'notification.boards', 'notification', 'prompt', 'other',
  ]) {
    assert.ok(doc.includes(`\`${t}\``), `brak typu gmcp_msgs ${t}`);
  }
});

test('parametry Char.State kompletne (11 pól)', () => {
  for (const p of ['hp', 'mana', 'fatigue', 'improve', 'form', 'intox',
    'headache', 'stuffed', 'soaked', 'encumbrance', 'panic']) {
    assert.ok(doc.includes(`- \`${p}\``), `brak parametru Char.State ${p}`);
  }
});

// Pole `desc` NIE jest wymienione w spec forum t=740, ale jest na drucie —
// konsumują je oba klienty (interfejs ObjectData w Dargothu, Game.data.
// objects.descs w www). Dokument referencyjny musi to uzupełniać.
test('Objects.Data: pole `desc` udokumentowane (luka specu forum)', () => {
  assert.ok(
    doc.includes('- `desc`'),
    'brak parametru Objects.Data `desc` — obecny na drucie, nieudokumentowany w spec forum'
  );
});
