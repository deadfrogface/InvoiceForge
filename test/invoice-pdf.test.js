'use strict';
// Vergleichstest PDF: neues Layout-Modul (modules/invoice-pdf) gegen die wörtliche Kopie der alten Renderer-Funktion.
// 1) Immer: jeder jsPDF-Aufruf (Text, Position, Schrift, Tabelle) wird aufgezeichnet und muss gleich sein.
// 2) Wenn jsPDF installiert ist (npm install): erzeugte PDF-Bytes mit festem Datum/ID müssen identisch sein.
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../core/invoice');
const pdf = require('../modules/invoice-pdf');
const legacyInvoiceApp = require('./fixtures/legacy/invoice-app-f20ed6b');

function recorder() {
  const calls = [];
  class FakePdf {
    constructor(options) { calls.push(['new', options]); }
    setFontSize(...a) { calls.push(['setFontSize', ...a]); }
    setFont(...a) { calls.push(['setFont', ...a]); }
    text(...a) { calls.push(['text', ...a]); }
    autoTable(options) { calls.push(['autoTable', options]); this.lastAutoTable = { finalY: options.startY + 8 * (options.body.length + 1) }; }
  }
  return { FakePdf, calls };
}

const CASES = [
  {
    company: { name: 'Dead Frog Face Studios', address: 'Teststraße 1\n12345 Musterstadt', vatId: 'DE123456789', taxRate: 19, bank: 'IBAN DE00 0000\nBIC TESTDEFF' },
    customer: { name: 'Müller & Söhne', address: 'Weg 2\n54321 Ort' },
    invoice: { number: '2026-017', date: '2026-12-04', dueDate: '2026-12-18' },
    positions: [{ description: 'Musiklizenz', qty: 1, price: 249.99 }, { description: 'Stunden', qty: 3, price: 0.1 }, { description: 'Rest', qty: 1.5, price: 2.675 }],
  },
  {
    company: { name: 'Kleinunternehmer', address: '', vatId: '', taxRate: 0, bank: '' },
    customer: { name: 'K', address: '' },
    invoice: { number: '1', date: '2026-01-01', dueDate: '' },
    positions: [{ description: 'A', qty: 1, price: 0 }],
  },
  {
    company: { name: 'Firma', address: 'A\nB\nC', vatId: '', taxRate: 7, bank: 'Bank' },
    customer: { name: 'Kunde', address: 'X' },
    invoice: { number: 'RE-9', date: '2026-06-30', dueDate: '2026-07-14' },
    positions: Array.from({ length: 12 }, (_, i) => ({ description: 'Pos ' + i, qty: i + 1, price: 1234567.891 / (i + 1) })),
  },
];

test('PDF-Aufrufe identisch zur alten Oberfläche', () => {
  for (const data of CASES) {
    const before = recorder();
    legacyInvoiceApp({ jspdf: { jsPDF: before.FakePdf } }, () => null, new Date()).buildPdf(data);
    const after = recorder();
    pdf.buildInvoicePdf(structuredClone(data), pdf.resolveJsPDF({ jsPDF: after.FakePdf }), core);
    assert.deepEqual(after.calls, before.calls);
  }
});

test('ohne jsPDF gleiche Fehlermeldung wie vorher', () => {
  assert.throws(() => legacyInvoiceApp({}, () => null, new Date()).buildPdf(CASES[0]), /jsPDF nicht geladen/);
  assert.throws(() => pdf.buildInvoicePdf(CASES[0], pdf.resolveJsPDF(undefined), core), /jsPDF nicht geladen/);
});

function loadRealJsPdf() {
  try {
    const { jsPDF } = require('jspdf');
    const plugin = require('jspdf-autotable');
    (plugin.applyPlugin || plugin.default.applyPlugin)(jsPDF);
    return jsPDF;
  } catch { return null; }
}

test('erzeugte PDF-Datei byte-identisch (mit jsPDF)', (t) => {
  const jsPDF = loadRealJsPdf();
  if (!jsPDF) return t.skip('jsPDF nicht installiert (npm install), nur Aufruf-Vergleich');
  class Fixed extends jsPDF {
    constructor(o) { super(o); this.setCreationDate(new Date(Date.UTC(2026, 11, 4))); this.setFileId('00000000000000000000000000000000'); }
  }
  for (const data of CASES) {
    const before = legacyInvoiceApp({ jspdf: { jsPDF: Fixed } }, () => null, new Date()).buildPdf(data).output();
    const after = pdf.toBase64(pdf.buildInvoicePdf(data, Fixed, core));
    assert.equal(after, Buffer.from(before, 'binary').toString('base64'));
  }
});
