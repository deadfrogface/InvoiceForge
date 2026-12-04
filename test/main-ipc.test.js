'use strict';
// Main-Prozess ohne Fenster laden (Electron und electron-store werden ersetzt) und die IPC-Kanäle prüfen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const Module = require('node:module');
const { ALL_CHANNELS } = require('../main/ipc/channels');

// Kanäle von origin/main f20ed6b (vor dem Umbau) – keiner darf fehlen oder dazukommen.
const BEFORE = ['getCompanyData', 'saveCompanyData', 'getLastInvoiceNumber', 'saveLastInvoiceNumber', 'saveFile', 'ledger:add', 'ledger:list', 'ledger:void', 'ledger:summary', 'ledger:export', 'ledger:year', 'ledger:receipt:add', 'ledger:receipt:open', 'ledger:backup', 'ledger:bank:preview', 'invoices:list', 'invoices:add', 'invoices:status', 'music:license:generate', 'music:license:save', 'music:archive:list', 'music:archive:add', 'music:archive:status', 'accounting:accounts', 'accounting:post', 'accounting:list', 'accounting:statements', 'accounting:tax-closing', 'einvoice:inspect', 'assistant:propose-document', 'assistant:recurring', 'closing:month', 'closing:tax-bridge', 'closing:depreciation', 'assets:list', 'assets:add', 'documents:capabilities', 'documents:extract', 'tax:transmission-readiness', 'closing:annual'];

function loadMain() {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'invoiceforge-main-'));
  const handlers = new Map();
  const saveDialog = { next: { canceled: true } };
  const windows = [];
  const fakeElectron = {
    app: { getPath: () => userData, whenReady: () => new Promise(() => {}), on() {}, quit() {} },
    BrowserWindow: class { constructor(o) { windows.push(o); } static getAllWindows() { return windows; } },
    ipcMain: { handle: (channel, fn) => handlers.set(channel, fn) },
    dialog: { showSaveDialog: async () => saveDialog.next, showOpenDialog: async () => ({ canceled: true, filePaths: [] }) },
    shell: { openPath: async () => '' },
  };
  class FakeStore { constructor() { this.data = {}; } get(k, d) { return k in this.data ? this.data[k] : d; } set(k, v) { this.data[k] = v; } }
  const original = Module._load;
  Module._load = function (request, ...rest) {
    if (request === 'electron') return fakeElectron;
    if (request === 'electron-store') return FakeStore;
    return original.call(this, request, ...rest);
  };
  const mainFile = require.resolve('../main/main.js');
  try { delete require.cache[mainFile]; require(mainFile); } finally { Module._load = original; delete require.cache[mainFile]; }
  const own = { senderFrame: { url: 'file:///app/renderer/index.html' } };
  const call = (channel, ...args) => handlers.get(channel)(own, ...args);
  return { handlers, call, userData, saveDialog };
}

function preloadChannels() {
  const text = fs.readFileSync(path.join(__dirname, '..', 'preload', 'preload.js'), 'utf8');
  return [...text.matchAll(/ipcRenderer\.invoke\('([^']+)'/g)].map((m) => m[1]);
}

test('IPC-Vertrag: Main und alter Stand haben dieselben 40 Kanäle, Preload nur daraus', () => {
  const { handlers } = loadMain();
  const sorted = (a) => [...new Set(a)].sort();
  assert.equal(handlers.size, BEFORE.length);
  assert.deepEqual(sorted(handlers.keys()), sorted(BEFORE));
  assert.deepEqual(sorted(ALL_CHANNELS), sorted(BEFORE));
  // Preload nutzt jeden Kanal höchstens einmal und nur aus dem Vertrag.
  // ledger:void und ledger:summary haben (schon vorher) keinen Preload-Zugang – bewusst unverändert.
  const used = preloadChannels();
  assert.equal(new Set(used).size, used.length);
  assert.deepEqual(sorted(used), sorted(BEFORE.filter((c) => !['ledger:void', 'ledger:summary'].includes(c))));
});

test('Rechnungs-Kanäle: Firmendaten, Nummernkreis, Rechnungsbuch wie vorher', async () => {
  const { call } = loadMain();
  assert.deepEqual(await call('getCompanyData'), {});
  assert.equal(await call('saveCompanyData', { name: 'Firma', taxRate: 19 }), true);
  assert.deepEqual(await call('getCompanyData'), { name: 'Firma', taxRate: 19 });
  assert.equal(await call('getLastInvoiceNumber'), 0);
  assert.equal(await call('saveLastInvoiceNumber', 17), true);
  assert.equal(await call('getLastInvoiceNumber'), 17);
  const event = await call('invoices:add', { direction: 'incoming', phase: 'registered', number: 'R-1', counterparty: 'X', issueDate: '2026-12-01', grossCents: 1190 });
  assert.equal(event.status, 'open');
  await assert.rejects(async () => call('invoices:add', { direction: 'incoming', phase: 'registered', number: 'R-1', counterparty: 'Y', issueDate: '2026-12-02', grossCents: 1 }), /bereits vorhanden/);
  assert.equal((await call('invoices:status', event.id, 'paid')).status, 'paid');
  assert.deepEqual((await call('invoices:list')).map((i) => i.status), ['paid']);
  assert.equal(await call('einvoice:inspect'), null);
});

test('PDF speichern: gleiche Prüfungen, Datei unverändert geschrieben', async () => {
  const { call, userData, saveDialog } = loadMain();
  const bytes = Buffer.from('%PDF-1.3\nTest\n%%EOF');
  assert.deepEqual(await call('saveFile', { content: bytes.toString('base64'), defaultName: 'a.pdf' }), { ok: false });
  const target = path.join(userData, 'Rechnung_1.pdf');
  saveDialog.next = { canceled: false, filePath: target };
  assert.deepEqual(await call('saveFile', { content: bytes.toString('base64'), defaultName: 'a.pdf' }), { ok: true, filePath: target });
  assert.ok(fs.readFileSync(target).equals(bytes));
  await assert.rejects(async () => call('saveFile', { content: 'kein base64!', defaultName: 'a.pdf' }), /Ungültiger PDF-Inhalt/);
  await assert.rejects(async () => call('saveFile', { content: Buffer.from('nope').toString('base64'), defaultName: 'a.pdf' }), /Keine gültige PDF-Datei/);
});

test('IPC nur aus der eigenen Seite und mit passenden Daten', async () => {
  const { handlers } = loadMain();
  await assert.rejects(async () => handlers.get('getCompanyData')({ senderFrame: { url: 'https://example.com/' } }), /App-Oberfläche/);
  await assert.rejects(async () => handlers.get('getCompanyData')({}), /App-Oberfläche/);
  const own = { senderFrame: { url: 'file:///app/renderer/index.html' } };
  await assert.rejects(async () => handlers.get('saveCompanyData')(own, 'text'), /Ungültige Daten/);
  await assert.rejects(async () => handlers.get('saveLastInvoiceNumber')(own, '5'), /Ungültige Zahl/);
  await assert.rejects(async () => handlers.get('saveFile')(own, null), /Ungültige Daten/);
});

test('Fenster bleibt abgeschottet (contextIsolation, sandbox, kein nodeIntegration)', () => {
  const text = fs.readFileSync(path.join(__dirname, '..', 'main', 'main.js'), 'utf8');
  assert.match(text, /contextIsolation: true/);
  assert.match(text, /sandbox: true/);
  assert.match(text, /nodeIntegration: false/);
});
