// La page d'administration s'assemble, et tout ce que ses boutons appellent existe.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { adminPage, ASSETS } = require('../app/views/admin/page');
const html = adminPage();
const js = fs.readdirSync(ASSETS).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(ASSETS, f), 'utf8')).join('\n');

test('page complète : aucun repère restant, aucun id en double, fichiers présents', () => {
  assert.ok(!/__[A-Z]+__/.test(html));
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.deepStrictEqual(ids.filter((x, i) => ids.indexOf(x) !== i), []);
  const files = [...html.matchAll(/"\/api\/admin\/assets\/([^"?]+)/g)].map((m) => m[1]);
  assert.ok(files.length > 10);
  files.forEach((f) => assert.ok(fs.existsSync(path.join(ASSETS, f)), f));
});
test('chaque fonction appelée par un bouton existe', () => {
  const called = new Set([...(html + js).matchAll(/on(?:click|submit|change|input)="(?:event\.\w+\(\);)*([a-zA-Z_]\w*)\(/g)].map((m) => m[1]));
  const missing = [...called].filter((f) => !['if', 'document', 'event'].includes(f) && !new RegExp('function ' + f + '\\b|window\\.' + f + '\\s*=|var ' + f + '\\s*=').test(js));
  assert.deepStrictEqual(missing, []);
});
