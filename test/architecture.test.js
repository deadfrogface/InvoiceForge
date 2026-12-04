'use strict';
// Abhängigkeits-Test („Systeme trennen“): meldet verbotene Importe und Zugriffe zwischen den Schichten.
// Regeln: ARCHITECTURE.md. Kommentare werden vor der Prüfung entfernt.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname, '..');

function files(dir) {
  const out = [];
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...files(rel));
    else if (entry.name.endsWith('.js')) out.push(rel);
  }
  return out;
}
function code(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');
}
function requires(src) {
  return [...src.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]);
}
function violations(list, check) {
  const bad = [];
  for (const rel of list) for (const problem of check(code(rel), rel)) bad.push(rel + ': ' + problem);
  return bad;
}

const NODE_IO = /^(node:)?(fs|path|os|child_process|net|http|https|http2|dgram|tls|worker_threads|crypto)$/;
const NETWORK = /\b(fetch|XMLHttpRequest|WebSocket|EventSource)\s*\(|\bnew\s+(XMLHttpRequest|WebSocket|EventSource)\b/;

test('core/: reine Regeln – kein Electron, keine Dateien, kein Netz, kein DOM', () => {
  const bad = violations(files('core'), (src) => {
    const p = [];
    for (const r of requires(src)) {
      if (r === 'electron' || NODE_IO.test(r)) p.push('verbotener Import ' + r);
      else if (!r.startsWith('./')) p.push('Import außerhalb des Kerns ' + r);
    }
    if (/\b(document|window|ipcRenderer|localStorage)\b/.test(src)) p.push('DOM/Renderer-Zugriff');
    if (NETWORK.test(src)) p.push('Netzwerkzugriff');
    return p;
  });
  assert.deepEqual(bad, []);
});

test('modules/: Adapter ohne DOM, ohne Electron, ohne Dateien – Abhängigkeiten werden übergeben', () => {
  const bad = violations(files('modules'), (src) => {
    const p = [];
    for (const r of requires(src)) p.push('Import ' + r + ' (bitte übergeben statt laden)');
    if (/\b(document|ipcRenderer|localStorage)\b/.test(src)) p.push('DOM/Renderer-Zugriff');
    if (NETWORK.test(src)) p.push('Netzwerkzugriff');
    return p;
  });
  assert.deepEqual(bad, []);
});

test('renderer/: nur Ansicht – kein require, kein Electron, kein Netz, Main nur über window.invoiceForge', () => {
  const bad = violations(files('renderer'), (src) => {
    const p = [];
    if (requires(src).length) p.push('require im Renderer');
    if (/\b(ipcRenderer|electron)\b/.test(src)) p.push('direkter Electron-Zugriff');
    if (NETWORK.test(src)) p.push('Netzwerkzugriff (Rechnungsdaten bleiben lokal)');
    return p;
  });
  assert.deepEqual(bad, []);
});

test('main/: Kern nur über core/invoice; IPC-Schicht ohne Dateizugriff; Adapter ohne IPC', () => {
  const bad = [];
  for (const rel of files('main')) {
    const src = code(rel);
    for (const r of requires(src)) {
      if (/renderer|preload|modules\//.test(r)) bad.push(rel + ': greift in Renderer/Preload/Module ' + r);
      if (r.includes('core/') && !/^\.\.\/(\.\.\/)?core\/invoice(\/(index|e-invoice|register|rules))?$/.test(r)) bad.push(rel + ': Kern-Innereien ' + r);
      if (rel.startsWith('main/ipc/') && (NODE_IO.test(r) || r === 'electron')) bad.push(rel + ': IPC-Schicht lädt ' + r);
      if (rel.startsWith('main/adapters/') && (r.includes('ipc') || r === 'electron')) bad.push(rel + ': Adapter lädt ' + r);
    }
    if (rel !== 'main/ipc/guard.js' && /ipcMain\.handle\(/.test(src)) bad.push(rel + ': ipcMain.handle außerhalb von main/ipc/guard.js');
    if (/\b(document|window)\./.test(src)) bad.push(rel + ': DOM im Main-Prozess');
  }
  assert.deepEqual(bad, []);
});

test('preload/: nur contextBridge + ipcRenderer, keine weiteren Module', () => {
  const bad = violations(files('preload'), (src) => requires(src).filter((r) => r !== 'electron').map((r) => 'Import ' + r));
  assert.deepEqual(bad, []);
});

test('Kern und PDF-Modul laufen als Script-Tag im Renderer (ohne module/require)', () => {
  const context = vm.createContext({ Intl });
  context.globalThis = context;
  for (const rel of ['core/invoice/rules.js', 'modules/invoice-pdf/index.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, rel), 'utf8'), context, { filename: rel });
  }
  assert.equal(typeof context.InvoiceCore.computeTotals, 'function');
  assert.equal(typeof context.InvoicePdf.buildInvoicePdf, 'function');
  const html = fs.readFileSync(path.join(root, 'renderer/index.html'), 'utf8');
  const order = ['../core/invoice/rules.js', '../modules/invoice-pdf/index.js', 'app.js'].map((s) => html.indexOf('src="' + s + '"'));
  assert.ok(order.every((i) => i > 0) && order[0] < order[1] && order[1] < order[2], 'Script-Reihenfolge');
});

test('Dateien deutlich unter 60 KB', () => {
  const big = ['core', 'modules', 'main', 'preload', 'renderer'].flatMap(files)
    .filter((rel) => fs.statSync(path.join(root, rel)).size > 60 * 1024);
  assert.deepEqual(big, []);
});
