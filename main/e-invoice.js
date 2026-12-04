'use strict';
// Adapter: E-Rechnung aus Datei lesen. Die Regeln liegen im Kern (core/invoice/e-invoice.js).
const fs=require('node:fs');
const {inspectEInvoice}=require('../core/invoice/e-invoice');
function inspectEInvoiceFile(filename){
 if(typeof filename!=='string'||!filename.toLowerCase().endsWith('.xml'))throw Error('Nur XML-Dateien; PDF/A-3 ZUGFeRD noch nicht unterstützt');
 const stat=fs.statSync(filename);if(stat.size>5_000_000)throw Error('XML-Datei zu groß');
 return inspectEInvoice(fs.readFileSync(filename,'utf8'));
}
module.exports={inspectEInvoice,inspectEInvoiceFile};
