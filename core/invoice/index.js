'use strict';
// Einstieg des Rechnungskerns für Node (Main-Prozess, Tests).
// Der Renderer lädt core/invoice/rules.js direkt per Script-Tag (window.InvoiceCore).
module.exports={...require('./rules'),...require('./e-invoice'),...require('./register')};
