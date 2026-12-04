/*
 * PDF-Adapter: legt die Rechnung mit jsPDF an. Kein DOM, keine Dateien –
 * jsPDF und der Rechnungskern werden übergeben. Gespeichert wird im Main-Prozess (main/adapters/files.js).
 * Layout und Aufrufe bewusst unverändert (Vergleichstest: test/invoice-pdf.test.js).
 */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.InvoicePdf = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const LAYOUT = Object.freeze({
    page: { orientation: 'portrait', unit: 'mm', format: 'a4' },
    margin: 20,
    customerX: 110,
    headers: ['Beschreibung', 'Menge', 'Einzelpreis (€)', 'Gesamt (€)'],
    columnWidths: [75, 22, 35, 35],
  });

  /** jsPDF aus dem geladenen UMD-Bundle holen (wie bisher im Renderer). */
  function resolveJsPDF(jspdfGlobal) {
    return (jspdfGlobal && (jspdfGlobal.jsPDF || jspdfGlobal.default || jspdfGlobal)) || jspdfGlobal;
  }

  function buildInvoicePdf(data, JsPDF, core) {
    if (!JsPDF) throw new Error('jsPDF nicht geladen.');
    const formatMoney = core.formatMoney;
    const doc = new JsPDF(Object.assign({}, LAYOUT.page));
    const margin = LAYOUT.margin;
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
    doc.text('Kunde: ' + data.customer.name, LAYOUT.customerX, margin);
    doc.text(data.customer.address.split('\n').join(' | '), LAYOUT.customerX, margin + 5);

    y += 5;
    doc.text('Rechnung Nr. ' + data.invoice.number + '  |  Datum: ' + data.invoice.date + (data.invoice.dueDate ? '  |  Fällig: ' + data.invoice.dueDate : ''), margin, y);
    y += 12;

    const tableBody = data.positions.map((p) => [
      p.description,
      String(p.qty),
      formatMoney(p.price),
      formatMoney(core.lineTotal(p)),
    ]);
    const columnStyles = {};
    LAYOUT.columnWidths.forEach((cellWidth, i) => { columnStyles[i] = { cellWidth }; });

    doc.autoTable({
      startY: y,
      head: [LAYOUT.headers.slice()],
      body: tableBody,
      theme: 'grid',
      margin: { left: margin },
      columnStyles,
    });
    y = doc.lastAutoTable.finalY + 10;

    const totals = core.computeTotals(data.positions, data.company.taxRate);

    doc.setFontSize(10);
    doc.text('Zwischensumme (netto): ' + formatMoney(totals.subtotal), margin, y);
    y += 6;
    doc.text('Steuer (' + data.company.taxRate + '%): ' + formatMoney(totals.tax), margin, y);
    y += 6;
    doc.setFont('helvetica', 'bold');
    doc.text('Gesamtbetrag (brutto): ' + formatMoney(totals.grand), margin, y);

    if (data.company.bank) {
      y += 12;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text('Bankverbindung: ' + data.company.bank.replace(/\n/g, ' | '), margin, y);
    }

    return doc;
  }

  /** PDF als Base64 für den Speicher-Kanal (ohne data:-Präfix). */
  function toBase64(doc) {
    return doc.output('datauristring').split(',')[1];
  }

  return Object.freeze({ LAYOUT, resolveJsPDF, buildInvoicePdf, toBase64 });
});
