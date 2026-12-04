'use strict';
// Rechnungsbuch (GoBD: nur anhängen, nichts überschreiben) – reine Regeln.
// Speichern als JSONL, IDs und Uhrzeit kommen vom Adapter (main/invoice-register.js).
const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const STATUSES=Object.freeze(['open','paid','cancelled']);
function validateInvoice(x){
 if(!x||!['incoming','outgoing'].includes(x.direction))throw Error('Rechnungsrichtung fehlt');
 if(!['preformation','registered'].includes(x.phase))throw Error('Gründungsphase fehlt');
 if(x.direction==='outgoing'&&x.phase==='preformation')throw Error('Ausgangsrechnung der noch nicht gegründeten UG gesperrt');
 for(const k of ['number','counterparty'])if(typeof x[k]!=='string'||!x[k].trim()||x[k].length>200)throw Error('Pflichtfeld: '+k);
 if(!date(x.issueDate))throw Error('Ungültiges Rechnungsdatum');
 if(x.dueDate&&!date(x.dueDate))throw Error('Ungültiges Fälligkeitsdatum');
 if(!Number.isSafeInteger(x.grossCents)||x.grossCents<=0)throw Error('Ungültiger Bruttobetrag');
}
/** Ereignisse (create/status) zum aktuellen Stand der Rechnungen falten. */
function foldInvoiceEvents(events){const invoices=new Map();for(const e of events){if(e.action==='create')invoices.set(e.id,{...e});else if(e.action==='status'){const invoice=invoices.get(e.target);if(!invoice)throw Error('Rechnung fehlt');invoice.status=e.status;invoice.statusUpdatedAt=e.recordedAt;}else throw Error('Unbekanntes Ereignis');}return [...invoices.values()];}
/** Nummernkreis: gleiche Nummer je Richtung und Phase nur einmal. */
function isDuplicateNumber(invoices,input){return invoices.some(e=>e.direction===input.direction&&e.number===input.number&&e.phase===input.phase);}
function createInvoiceEvent(input,{id,recordedAt}){return {action:'create',id,recordedAt,direction:input.direction,phase:input.phase,number:input.number.trim(),counterparty:input.counterparty.trim(),issueDate:input.issueDate,dueDate:input.dueDate||'',grossCents:input.grossCents,status:'open',note:String(input.note||'').slice(0,500)};}
function validateStatus(status){if(!STATUSES.includes(status))throw Error('Ungültiger Status');}
function statusEvent(id,status,{recordedAt}){return {action:'status',target:id,status,recordedAt};}
module.exports={STATUSES,validateInvoice,foldInvoiceEvents,isDuplicateNumber,createInvoiceEvent,validateStatus,statusEvent};
