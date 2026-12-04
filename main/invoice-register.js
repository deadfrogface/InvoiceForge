'use strict';
// Adapter: Rechnungsbuch als JSONL-Datei (nur anhängen). Regeln: core/invoice/register.js.
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const {validateInvoice,foldInvoiceEvents,isDuplicateNumber,createInvoiceEvent,validateStatus,statusEvent}=require('../core/invoice/register');
class InvoiceRegister{
 constructor(directory){fs.mkdirSync(directory,{recursive:true,mode:0o700});this.file=path.join(directory,'invoices.jsonl');}
 events(){return fs.existsSync(this.file)?fs.readFileSync(this.file,'utf8').split('\n').filter(Boolean).map(JSON.parse):[];}
 list(){return foldInvoiceEvents(this.events());}
 add(input){validateInvoice(input);if(isDuplicateNumber(this.list(),input))throw Error('Rechnungsnummer bereits vorhanden');const event=createInvoiceEvent(input,{id:crypto.randomUUID(),recordedAt:new Date().toISOString()});fs.appendFileSync(this.file,JSON.stringify(event)+'\n',{mode:0o600});return event;}
 setStatus(id,status){validateStatus(status);if(!this.list().some(e=>e.id===id))throw Error('Rechnung fehlt');const event=statusEvent(id,status,{recordedAt:new Date().toISOString()});fs.appendFileSync(this.file,JSON.stringify(event)+'\n');return event;}
}
module.exports={InvoiceRegister,validateInvoice};
