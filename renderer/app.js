(function () {
  'use strict';

  const api = window.invoiceForge;
  if (!api) {
    console.error('invoiceForge API nicht verfügbar (Preload).');
    return;
  }
  // Rechnungsregeln (core/invoice/rules.js) und PDF-Layout (modules/invoice-pdf) – hier nur Ansicht.
  const core = window.InvoiceCore;
  const pdf = window.InvoicePdf;

  const ids = {
    companyName: 'companyName',
    companyAddress: 'companyAddress',
    companyVatId: 'companyVatId',
    taxRate: 'taxRate',
    companyBank: 'companyBank',
    customerName: 'customerName',
    customerAddress: 'customerAddress',
    invoiceNumber: 'invoiceNumber',
    invoiceDate: 'invoiceDate',
    dueDate: 'dueDate',
    positionsBody: 'positionsBody',
    subtotal: 'subtotal',
    taxAmount: 'taxAmount',
    grandTotal: 'grandTotal',
  };

  const btnSaveCompany = document.getElementById('btnSaveCompany');
  const btnAddPosition = document.getElementById('btnAddPosition');
  const btnCreatePdf = document.getElementById('btnCreatePdf');

  let rowIndex = 0;

  let messageTimeoutId = null;

  function showMessage(text, type) {
    const bar = document.getElementById('messageBar');
    if (!bar) {
      // Fallback, falls das Element nicht existiert
      alert(text);
      return;
    }

    if (messageTimeoutId) {
      clearTimeout(messageTimeoutId);
      messageTimeoutId = null;
    }

    bar.textContent = text;
    bar.className = 'message' + (type ? ' ' + type : '');
    bar.classList.remove('hidden');

    messageTimeoutId = setTimeout(() => {
      bar.classList.add('hidden');
    }, 8000);
  }

  function getEl(id) {
    return document.getElementById(id);
  }

  function addPositionRow(desc = '', qty = 1, price = 0) {
    const tbody = getEl(ids.positionsBody);
    const tr = document.createElement('tr');
    tr.dataset.rowIndex = String(rowIndex++);
    tr.innerHTML =
      '<td><input type="text" class="input-desc" placeholder="Beschreibung" value="' + escapeHtml(desc) + '"></td>' +
      '<td><input type="number" class="input-qty" min="0" step="1" value="' + Number(qty) + '"></td>' +
      '<td><input type="number" class="input-price" min="0" step="0.01" value="' + Number(price) + '"></td>' +
      '<td class="cell-total">0,00</td>' +
      '<td><button type="button" class="btn-remove" title="Entfernen">×</button></td>';
    tbody.appendChild(tr);

    tr.querySelector('.input-qty').addEventListener('input', recalc);
    tr.querySelector('.input-price').addEventListener('input', recalc);
    tr.querySelector('.btn-remove').addEventListener('click', () => {
      tr.remove();
      recalc();
    });
    recalc();
  }

  function escapeHtml(s) {
    const div = document.createElement('div');
    div.textContent = s;
    return div.innerHTML;
  }

  function recalc() {
    const rows = getEl(ids.positionsBody).querySelectorAll('tr');
    const positions = [];
    rows.forEach((tr) => {
      const position = {
        qty: core.parseAmount(tr.querySelector('.input-qty').value),
        price: core.parseAmount(tr.querySelector('.input-price').value),
      };
      positions.push(position);
      tr.querySelector('.cell-total').textContent = formatMoney(core.lineTotal(position));
    });

    const totals = core.computeTotals(positions, core.parseAmount(getEl(ids.taxRate).value));

    getEl(ids.subtotal).textContent = formatMoney(totals.subtotal);
    getEl(ids.taxAmount).textContent = formatMoney(totals.tax);
    getEl(ids.grandTotal).textContent = formatMoney(totals.grand);
  }

  function formatMoney(n) {
    return core.formatMoney(n);
  }

  function getFormData() {
    const rows = [];
    getEl(ids.positionsBody).querySelectorAll('tr').forEach((tr) => {
      rows.push({
        description: tr.querySelector('.input-desc').value.trim(),
        qty: core.parseAmount(tr.querySelector('.input-qty').value),
        price: core.parseAmount(tr.querySelector('.input-price').value),
      });
    });
    return {
      company: {
        name: getEl(ids.companyName).value.trim(),
        address: getEl(ids.companyAddress).value.trim(),
        vatId: getEl(ids.companyVatId).value.trim(),
        taxRate: core.parseAmount(getEl(ids.taxRate).value),
        bank: getEl(ids.companyBank).value.trim(),
      },
      customer: {
        name: getEl(ids.customerName).value.trim(),
        address: getEl(ids.customerAddress).value.trim(),
      },
      invoice: {
        number: getEl(ids.invoiceNumber).value.trim(),
        date: getEl(ids.invoiceDate).value,
        dueDate: getEl(ids.dueDate).value,
      },
      positions: rows,
    };
  }

  async function createPdf() {
    const data = getFormData();
    const err = core.validateDraft(data);
    if (err) {
      showMessage(err, 'error');
      return;
    }
    const doc = pdf.buildInvoicePdf(data, pdf.resolveJsPDF(window.jspdf), core);
    const pdfBase64 = pdf.toBase64(doc);

    const defaultName = core.pdfFileName(data);
    const result = await api.saveFile({ content: pdfBase64, defaultName });
    if (result.ok) {
      const num = core.numberToRemember(data.invoice.number);
      if (num !== null) await api.saveLastInvoiceNumber(num);
      showMessage('PDF gespeichert: ' + result.filePath, 'success');
    }
  }

  function initDates() {
    const dates = core.defaultDates(new Date());
    getEl(ids.invoiceDate).value = dates.invoiceDate;
    getEl(ids.dueDate).value = dates.dueDate;
  }

  async function loadStored() {
    try {
      const company = await api.getCompanyData();
      if (company.name !== undefined) getEl(ids.companyName).value = company.name;
      if (company.address !== undefined) getEl(ids.companyAddress).value = company.address;
      if (company.vatId !== undefined) getEl(ids.companyVatId).value = company.vatId;
      if (company.taxRate !== undefined) getEl(ids.taxRate).value = company.taxRate;
      if (company.bank !== undefined) getEl(ids.companyBank).value = company.bank;

      const lastNum = await api.getLastInvoiceNumber();
      const next = core.nextInvoiceNumber(lastNum);
      if (next !== null) getEl(ids.invoiceNumber).value = next;
    } catch (e) {
      console.error('Laden der gespeicherten Daten:', e);
    }
  }

  getEl(ids.taxRate).addEventListener('input', recalc);

  btnSaveCompany.addEventListener('click', async () => {
    const data = getFormData();
    await api.saveCompanyData(data.company);
    showMessage('Firmendaten gespeichert.', 'success');
  });

  btnAddPosition.addEventListener('click', () => addPositionRow());
  btnCreatePdf.addEventListener('click', createPdf);

  addPositionRow();
  initDates();
  loadStored();
  recalc();
})();
