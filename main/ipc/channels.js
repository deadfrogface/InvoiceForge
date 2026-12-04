'use strict';
// Vertrag Renderer ↔ Main: jeder erlaubte IPC-Kanal steht genau einmal hier.
// preload/preload.js muss dieselben Kanäle nutzen (Test: test/architecture.test.js),
// kann diese Datei aber im Sandbox-Preload nicht laden.
const CHANNELS = Object.freeze({
  invoice: ['getCompanyData', 'saveCompanyData', 'getLastInvoiceNumber', 'saveLastInvoiceNumber', 'saveFile',
    'invoices:list', 'invoices:add', 'invoices:status', 'einvoice:inspect'],
  ledger: ['ledger:add', 'ledger:list', 'ledger:void', 'ledger:summary', 'ledger:export', 'ledger:year',
    'ledger:receipt:add', 'ledger:receipt:open', 'ledger:backup', 'ledger:bank:preview'],
  music: ['music:license:generate', 'music:license:save', 'music:archive:list', 'music:archive:add', 'music:archive:status'],
  accounting: ['accounting:accounts', 'accounting:post', 'accounting:list', 'accounting:statements', 'accounting:tax-closing',
    'assistant:propose-document', 'assistant:recurring', 'closing:month', 'closing:tax-bridge', 'closing:depreciation',
    'closing:annual', 'assets:list', 'assets:add', 'tax:transmission-readiness'],
  documents: ['documents:capabilities', 'documents:extract'],
});
const ALL_CHANNELS = Object.freeze([].concat(...Object.values(CHANNELS)));
module.exports = { CHANNELS, ALL_CHANNELS };
