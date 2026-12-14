/* MaintenX v0.3.0 — executa a mesma suíte de tests/index.html no Node (CI).
 * Sem dependências: carrega os módulos de domínio com um window mínimo. */
'use strict';
const fs = require('fs');
const path = require('path');

global.window = global;
global.localStorage = {
  _: {},
  getItem(k) { return Object.prototype.hasOwnProperty.call(this._, k) ? this._[k] : null; },
  setItem(k, v) { this._[k] = String(v); },
  removeItem(k) { delete this._[k]; }
};

const root = path.join(__dirname, '..');
for (const f of ['core', 'validation', 'storage', 'metrics', 'menya', 'alerts', 'preventive', 'inventory', 'importer']) {
  eval(fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8'));
}
eval(fs.readFileSync(path.join(__dirname, 'test-runner.js'), 'utf8'));

const results = global.MXTest.results;
let failed = 0;
for (const r of results) {
  console.log((r.ok ? '✓ ' : '✗ ') + r.name + (r.ok ? '' : ' — ' + r.error));
  if (!r.ok) failed++;
}
console.log(`${results.length - failed} aprovados · ${failed} falharam · ${results.length} total`);
process.exit(failed ? 1 : 0);
