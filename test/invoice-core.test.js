'use strict';
// Vergleichstest: neuer Rechnungskern (core/invoice) gegen die wörtliche Kopie der alten Renderer-Logik.
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../core/invoice');
const legacyInvoiceApp = require('./fixtures/legacy/invoice-app-f20ed6b');

// Fester Zufall, damit jeder Lauf dieselben Fälle prüft.
function rng(seed) {
  let x = seed >>> 0;
  return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
}
const RAW = ['', '0', '1', '2', '3', '0.1', '0.2', '0.3', '1.005', '2.675', '19.99', '99.995', '1e3', '-1', 'abc', '7', '19', '12.5', '1234567.891', '0.333333'];
function sample(r) { return RAW[Math.floor(r() * RAW.length)]; }

function fakeDom(rows, taxRate) {
  const els = { positionsBody: null, taxRate: { value: taxRate }, subtotal: {}, taxAmount: {}, grandTotal: {} };
  const trs = rows.map(([qty, price]) => {
    const cells = { '.input-qty': { value: qty }, '.input-price': { value: price }, '.cell-total': {} };
    return { cells, querySelector: (s) => cells[s] };
  });
  els.positionsBody = { querySelectorAll: () => trs };
  return { getEl: (id) => els[id], els, trs };
}

function newRecalc(rows, taxRate) {
  const positions = rows.map(([qty, price]) => ({ qty: core.parseAmount(qty), price: core.parseAmount(price) }));
  const totals = core.computeTotals(positions, core.parseAmount(taxRate));
  return {
    lines: positions.map((p) => core.formatMoney(core.lineTotal(p))),
    subtotal: core.formatMoney(totals.subtotal),
    tax: core.formatMoney(totals.tax),
    grand: core.formatMoney(totals.grand),
  };
}

test('Beträge und Steuer: Anzeige identisch zur alten Oberfläche (500 Zufallsfälle)', () => {
  const r = rng(20261204);
  for (let i = 0; i < 500; i++) {
    const rows = Array.from({ length: 1 + Math.floor(r() * 6) }, () => [sample(r), sample(r)]);
    const taxRate = ['19', '7', '0', '', '16', '19.5'][Math.floor(r() * 6)];
    const dom = fakeDom(rows, taxRate);
    legacyInvoiceApp({}, dom.getEl, new Date()).recalc();
    const now = newRecalc(rows, taxRate);
    assert.deepEqual(dom.trs.map((t) => t.cells['.cell-total'].textContent), now.lines);
    assert.equal(dom.els.subtotal.textContent, now.subtotal);
    assert.equal(dom.els.taxAmount.textContent, now.tax);
    assert.equal(dom.els.grandTotal.textContent, now.grand);
  }
});

test('Summen sind bitgenau die alten Gleitkommawerte', () => {
  const r = rng(7);
  for (let i = 0; i < 500; i++) {
    const positions = Array.from({ length: 1 + Math.floor(r() * 8) }, () => ({ qty: core.parseAmount(sample(r)), price: core.parseAmount(sample(r)) }));
    const taxRate = core.parseAmount(sample(r));
    let sub = 0;
    positions.forEach((p) => { sub += p.qty * p.price; });
    const totals = core.computeTotals(positions, taxRate);
    assert.ok(Object.is(totals.subtotal, sub));
    assert.ok(Object.is(totals.tax, sub * (taxRate / 100)));
    assert.ok(Object.is(totals.grand, sub + sub * (taxRate / 100)));
  }
});

test('Pflichtfelder: gleiche Meldungen wie vorher', () => {
  const legacy = legacyInvoiceApp({}, () => null, new Date());
  const base = () => ({
    company: { name: 'Firma', address: '', vatId: '', taxRate: 19, bank: '' },
    customer: { name: 'Kunde', address: '' },
    invoice: { number: '1', date: '2026-12-04', dueDate: '' },
    positions: [{ description: 'A', qty: 1, price: 0 }],
  });
  const variants = [
    (d) => d, (d) => { d.company.name = ''; }, (d) => { d.customer.name = ''; }, (d) => { d.invoice.number = ''; },
    (d) => { d.invoice.date = ''; }, (d) => { d.positions = []; }, (d) => { d.positions[0].description = ''; },
    (d) => { d.positions[0].qty = 0; }, (d) => { d.positions[0].price = -0.01; }, (d) => { d.positions.push({ description: 'B', qty: -1, price: 1 }); },
  ];
  for (const change of variants) {
    const d = base(); change(d);
    assert.equal(core.validateDraft(d), legacy.validate(d));
  }
});

test('Nummernkreis, Dateiname und Datumsvorgabe wie vorher', () => {
  const now = new Date(Date.UTC(2026, 11, 25, 23, 30));
  const legacy = legacyInvoiceApp({}, () => null, now);
  for (const last of [0, -3, 1, 41, 2026001, undefined, null]) assert.equal(core.nextInvoiceNumber(last), legacy.nextNumber(last));
  for (const n of ['1', '0042', '2026-17', 'RE-5', '', ' 12 ', '12abc', '-3']) assert.equal(core.numberToRemember(n), legacy.numberToSave(n));
  for (const [number, name] of [['17', 'Müller & Söhne GmbH'], ['', ''], ['RE/2026/1', 'A.B. <x>']]) {
    const d = { invoice: { number }, customer: { name } };
    assert.equal(core.pdfFileName(d), legacy.defaultName(d));
  }
  assert.deepEqual(core.defaultDates(now), legacy.initDates());
});

test('Kern-Einstieg bündelt Regeln, E-Rechnung und Rechnungsbuch', () => {
  for (const name of ['computeTotals', 'validateDraft', 'inspectEInvoice', 'validateInvoice', 'foldInvoiceEvents', 'isDuplicateNumber']) {
    assert.equal(typeof core[name], 'function', name);
  }
});
