'use strict';
// Adapter: Firmendaten und letzte Rechnungsnummer (electron-store, nur auf diesem Gerät).
function createSettingsStore(store) {
  return {
    getCompanyData: () => store.get('companyData', {}),
    saveCompanyData: (data) => { store.set('companyData', data); return true; },
    getLastInvoiceNumber: () => store.get('lastInvoiceNumber', 0),
    saveLastInvoiceNumber: (number) => { store.set('lastInvoiceNumber', number); return true; },
  };
}
module.exports = { createSettingsStore };
