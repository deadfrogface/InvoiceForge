'use strict';
// Alle IPC-Kanäle, nach System gruppiert. Hier nur Weiterleitung an Adapter/Dienste – keine Regeln.
const { checks } = require('./guard');

function registerInvoice(handle, { settings, files, invoiceRegister, eInvoice }) {
  handle('getCompanyData', () => settings.getCompanyData());
  handle('saveCompanyData', (data) => settings.saveCompanyData(data), (data) => checks.plainObject(data, 'Firmendaten'));
  handle('getLastInvoiceNumber', () => settings.getLastInvoiceNumber());
  handle('saveLastInvoiceNumber', (number) => settings.saveLastInvoiceNumber(number), (number) => checks.number(number, 'Rechnungsnummer'));
  handle('saveFile', (options) => files.savePdf(options), (options) => checks.plainObject(options, 'PDF'));
  handle('invoices:list', () => invoiceRegister.list());
  handle('invoices:add', (input) => invoiceRegister.add(input));
  handle('invoices:status', (id, status) => invoiceRegister.setStatus(id, status));
  handle('einvoice:inspect', async () => {
    const file = await files.pickEInvoiceXml();
    return file === null ? null : eInvoice.inspectEInvoiceFile(file);
  });
}

function registerLedger(handle, { ledger, files, yearlyReport, bankCsv }) {
  handle('ledger:add', (input) => ledger.add(input));
  handle('ledger:list', () => ledger.list());
  handle('ledger:void', (id, reason) => ledger.void(id, reason));
  handle('ledger:summary', (year) => ledger.summary(year));
  handle('ledger:export', (year) => files.saveCsv('invoiceforge-' + year + '.csv', () => ledger.csv(year)));
  handle('ledger:year', (year) => yearlyReport(ledger.list(), year));
  handle('ledger:receipt:add', async (id) => {
    const file = await files.pickReceipt();
    if (file === null) return { ok: false };
    return { ok: true, receipt: ledger.attachReceipt(id, file) };
  });
  handle('ledger:receipt:open', (id) => files.openFile(ledger.receiptPath(id)));
  handle('ledger:backup', () => files.backupBookkeeping(() => new Date().toISOString().slice(0, 10)));
  handle('ledger:bank:preview', async () => {
    const text = await files.readBankCsv();
    return text === null ? null : bankCsv.preview(text);
  });
}

function registerMusic(handle, { buildMusicLicense, files, musicArchive }) {
  handle('music:license:generate', (input) => buildMusicLicense(input));
  handle('music:license:save', (content) => files.saveContractText(content));
  handle('music:archive:list', () => musicArchive.list());
  handle('music:archive:add', (draft) => musicArchive.add(draft));
  handle('music:archive:status', (id, status) => musicArchive.setStatus(id, status));
}

function registerAccounting(handle, { doubleEntry, accounts, bookingAssistant, closingAssistant, assetRegister, taxTransmission, annualCloseChecklist }) {
  handle('accounting:accounts', () => accounts);
  handle('accounting:post', (input) => doubleEntry.post(input));
  handle('accounting:list', () => doubleEntry.list());
  handle('accounting:statements', (year) => doubleEntry.statements(year));
  handle('accounting:tax-closing', (year) => doubleEntry.taxClosing(year));
  handle('assistant:propose-document', (doc) => bookingAssistant.proposeDocument(doc));
  handle('assistant:recurring', () => bookingAssistant.recurringSuggestions(doubleEntry.list()));
  handle('closing:month', (year, month) => closingAssistant.monthClose(doubleEntry, year, month));
  handle('closing:tax-bridge', (year, adjustments) => closingAssistant.taxReconciliation(doubleEntry, year, adjustments));
  handle('closing:depreciation', (assets, year) => closingAssistant.depreciationSchedule(assets, year));
  handle('assets:list', () => assetRegister.list());
  handle('assets:add', (asset) => assetRegister.add(asset));
  handle('tax:transmission-readiness', (kind) => taxTransmission.transmissionReadiness(kind));
  handle('closing:annual', (year) => annualCloseChecklist(doubleEntry, assetRegister.list(), year));
}

function registerDocuments(handle, { documentExtraction, files }) {
  handle('documents:capabilities', () => documentExtraction.capabilities());
  handle('documents:extract', async () => {
    const file = await files.pickDocument();
    return file === null ? null : documentExtraction.readDocument(file);
  });
}

function registerAll(handle, services) {
  registerInvoice(handle, services);
  registerLedger(handle, services);
  registerMusic(handle, services);
  registerAccounting(handle, services);
  registerDocuments(handle, services);
}

module.exports = { registerAll, registerInvoice, registerLedger, registerMusic, registerAccounting, registerDocuments };
