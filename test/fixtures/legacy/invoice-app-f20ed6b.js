'use strict';
// Referenz für Vergleichstests: Rechnungslogik WÖRTLICH aus renderer/app.js, Stand origin/main f20ed6b
// (vor dem Umbau „Systeme trennen“). Nicht ändern – der neue Kern muss genau das Gleiche liefern.
// Inline-Stücke aus createPdf/initDates/loadStored sind als kleine Funktionen herausgezogen, sonst unverändert.
module.exports = function legacyInvoiceApp(window, getEl, now) {
  const ids = { positionsBody: 'positionsBody', subtotal: 'subtotal', taxAmount: 'taxAmount', grandTotal: 'grandTotal', taxRate: 'taxRate', invoiceDate: 'invoiceDate', dueDate: 'dueDate' };
  function recalc() {
    const rows = getEl(ids.positionsBody).querySelectorAll('tr');
    let sub = 0;
    rows.forEach((tr) => {
      const qty = parseFloat(tr.querySelector('.input-qty').value) || 0;
      const price = parseFloat(tr.querySelector('.input-price').value) || 0;
      const total = qty * price;
      sub += total;
      tr.querySelector('.cell-total').textContent = formatMoney(total);
    });

    const taxRate = parseFloat(getEl(ids.taxRate).value) || 0;
    const tax = sub * (taxRate / 100);
    const grand = sub + tax;

    getEl(ids.subtotal).textContent = formatMoney(sub);
    getEl(ids.taxAmount).textContent = formatMoney(tax);
    getEl(ids.grandTotal).textContent = formatMoney(grand);
  }

  function formatMoney(n) {
    return new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n) + ' €';
  }

  function validate(data) {
    if (!data.company.name) return 'Bitte Firmennamen angeben.';
    if (!data.customer.name) return 'Bitte Kundennamen angeben.';
    if (!data.invoice.number) return 'Bitte Rechnungsnummer angeben.';
    if (!data.invoice.date) return 'Bitte Rechnungsdatum angeben.';
    if (data.positions.length === 0) return 'Mindestens eine Position erforderlich.';
    const invalid = data.positions.some((p) => !p.description || p.qty <= 0 || p.price < 0);
    if (invalid) return 'Alle Positionen müssen Beschreibung, Menge > 0 und Einzelpreis haben.';
    return null;
  }

  function buildPdf(data) {
    const JsPDF = (window.jspdf && (window.jspdf.jsPDF || window.jspdf.default || window.jspdf)) || window.jspdf;
    if (!JsPDF) throw new Error('jsPDF nicht geladen.');
    const doc = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const margin = 20;
    let y = margin;

    doc.setFontSize(14);
    doc.text(data.company.name, margin, y);
    y += 6;
    doc.setFontSize(10);
    doc.text(data.company.address.split('\n').join(' | '), margin, y);
    y += 5;
    if (data.company.vatId) {
      doc.text('USt-ID: ' + data.company.vatId, margin, y);
      y += 6;
    }
    y += 5;

    doc.setFontSize(10);
    doc.text('Kunde: ' + data.customer.name, 110, margin);
    doc.text(data.customer.address.split('\n').join(' | '), 110, margin + 5);

    y += 5;
    doc.text('Rechnung Nr. ' + data.invoice.number + '  |  Datum: ' + data.invoice.date + (data.invoice.dueDate ? '  |  Fällig: ' + data.invoice.dueDate : ''), margin, y);
    y += 12;

    const tableBody = data.positions.map((p) => [
      p.description,
      String(p.qty),
      formatMoney(p.price),
      formatMoney(p.qty * p.price),
    ]);
    const headers = ['Beschreibung', 'Menge', 'Einzelpreis (€)', 'Gesamt (€)'];

    doc.autoTable({
      startY: y,
      head: [headers],
      body: tableBody,
      theme: 'grid',
      margin: { left: margin },
      columnStyles: { 0: { cellWidth: 75 }, 1: { cellWidth: 22 }, 2: { cellWidth: 35 }, 3: { cellWidth: 35 } },
    });
    y = doc.lastAutoTable.finalY + 10;

    const sub = data.positions.reduce((s, p) => s + p.qty * p.price, 0);
    const tax = sub * (data.company.taxRate / 100);
    const grand = sub + tax;

    doc.setFontSize(10);
    doc.text('Zwischensumme (netto): ' + formatMoney(sub), margin, y);
    y += 6;
    doc.text('Steuer (' + data.company.taxRate + '%): ' + formatMoney(tax), margin, y);
    y += 6;
    doc.setFont('helvetica', 'bold');
    doc.text('Gesamtbetrag (brutto): ' + formatMoney(grand), margin, y);

    if (data.company.bank) {
      y += 12;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text('Bankverbindung: ' + data.company.bank.replace(/\n/g, ' | '), margin, y);
    }

    return doc;
  }

  function defaultName(data) {
    return 'Rechnung_' + (data.invoice.number || 'Nr') + '_' + (data.customer.name || 'Kunde').replace(/[^a-zA-Z0-9äöüÄÖÜß\-]/g, '_') + '.pdf';
  }
  function numberToSave(number) {
    const num = parseInt(number, 10);
    return !isNaN(num) ? num : null;
  }
  function nextNumber(lastNum) {
    return lastNum > 0 ? String(lastNum + 1) : null;
  }
  function initDates() {
    const today = new Date(now.getTime()).toISOString().slice(0, 10);
    const due = new Date(now.getTime());
    due.setDate(due.getDate() + 14);
    return { invoiceDate: today, dueDate: due.toISOString().slice(0, 10) };
  }
  return { recalc, formatMoney, validate, buildPdf, defaultName, numberToSave, nextNumber, initDates };
};
