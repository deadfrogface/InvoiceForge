/*
 * Rechnungsregeln (reiner Kern): Beträge, Steuer, Nummernkreis, Pflichtfelder, Dateiname.
 * Kein Electron, kein DOM, keine Dateien. Läuft im Renderer (Script-Tag → window.InvoiceCore)
 * und in Node (require). Rechenweg bewusst unverändert zur bisherigen Oberfläche
 * (Gleitkomma wie vorher; Vergleichstest: test/invoice-core.test.js).
 */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.InvoiceCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CONFIG = Object.freeze({
    locale: 'de-DE',
    currencySuffix: ' €',
    fractionDigits: 2,
    dueDays: 14,
    fileNamePrefix: 'Rechnung_',
    fileNameFallbackNumber: 'Nr',
    fileNameFallbackCustomer: 'Kunde',
  });

  const MESSAGES = Object.freeze({
    companyName: 'Bitte Firmennamen angeben.',
    customerName: 'Bitte Kundennamen angeben.',
    invoiceNumber: 'Bitte Rechnungsnummer angeben.',
    invoiceDate: 'Bitte Rechnungsdatum angeben.',
    noPositions: 'Mindestens eine Position erforderlich.',
    invalidPosition: 'Alle Positionen müssen Beschreibung, Menge > 0 und Einzelpreis haben.',
  });

  /** Eingabe aus einem Formularfeld wie bisher: parseFloat, sonst 0. */
  function parseAmount(value) {
    return parseFloat(value) || 0;
  }

  function lineTotal(position) {
    return position.qty * position.price;
  }

  /** Netto, Steuer, Brutto – gleiche Reihenfolge der Rechenschritte wie vorher. */
  function computeTotals(positions, taxRate) {
    const subtotal = positions.reduce((sum, p) => sum + lineTotal(p), 0);
    const tax = subtotal * (taxRate / 100);
    const grand = subtotal + tax;
    return { subtotal, tax, grand };
  }

  function formatMoney(n) {
    return new Intl.NumberFormat(CONFIG.locale, {
      minimumFractionDigits: CONFIG.fractionDigits,
      maximumFractionDigits: CONFIG.fractionDigits,
    }).format(n) + CONFIG.currencySuffix;
  }

  /** Pflichtfelder einer Rechnung; gibt die Meldung oder null zurück. */
  function validateDraft(data) {
    if (!data.company.name) return MESSAGES.companyName;
    if (!data.customer.name) return MESSAGES.customerName;
    if (!data.invoice.number) return MESSAGES.invoiceNumber;
    if (!data.invoice.date) return MESSAGES.invoiceDate;
    if (data.positions.length === 0) return MESSAGES.noPositions;
    const invalid = data.positions.some((p) => !p.description || p.qty <= 0 || p.price < 0);
    if (invalid) return MESSAGES.invalidPosition;
    return null;
  }

  /** Nummernkreis: Vorschlag für die nächste Nummer (oder null, wenn noch keine vergeben ist). */
  function nextInvoiceNumber(lastNumber) {
    return lastNumber > 0 ? String(lastNumber + 1) : null;
  }

  /** Nummernkreis: welche Nummer nach dem Speichern gemerkt wird (null = nichts merken). */
  function numberToRemember(invoiceNumber) {
    const num = parseInt(invoiceNumber, 10);
    return isNaN(num) ? null : num;
  }

  function pdfFileName(data) {
    return CONFIG.fileNamePrefix + (data.invoice.number || CONFIG.fileNameFallbackNumber) + '_' +
      (data.customer.name || CONFIG.fileNameFallbackCustomer).replace(/[^a-zA-Z0-9äöüÄÖÜß\-]/g, '_') + '.pdf';
  }

  /** Rechnungs- und Fälligkeitsdatum (ISO) ab einem Zeitpunkt. */
  function defaultDates(now) {
    const invoiceDate = new Date(now.getTime()).toISOString().slice(0, 10);
    const due = new Date(now.getTime());
    due.setDate(due.getDate() + CONFIG.dueDays);
    return { invoiceDate, dueDate: due.toISOString().slice(0, 10) };
  }

  return Object.freeze({
    CONFIG, MESSAGES, parseAmount, lineTotal, computeTotals, formatMoney,
    validateDraft, nextInvoiceNumber, numberToRemember, pdfFileName, defaultDates,
  });
});
