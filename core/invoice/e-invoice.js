'use strict';
// E-Rechnung (UBL / CII): Format erkennen und Felder auslesen – reiner Kern, liest keine Dateien.
// Datei-Zugriff: main/e-invoice.js (Adapter).
function inspectEInvoice(xml){
 if(typeof xml!=='string'||xml.length>5_000_000)throw Error('XML zu groß oder ungültig');
 if(/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(xml))throw Error('Externe XML-Entitäten/Stylesheets nicht erlaubt');
 const root=xml.match(/<([A-Za-z][\w.-]*:)?(Invoice|CreditNote|CrossIndustryInvoice)\b/);
 if(!root)throw Error('Keine unterstützte UBL- oder CII-Rechnung erkannt');
 const format=root[2]==='CrossIndustryInvoice'?'CII / ZUGFeRD-XML':'UBL';
 const first=tag=>{
  const match=xml.match(new RegExp('<(?:[\\w.-]+:)?'+tag+'(?:\\s[^>]*)?>([^<]{1,500})<\\/(?:[\\w.-]+:)?'+tag+'>','i'));
  return match?match[1].trim():'';
 };
 return {format,invoiceNumber:first(root[2]==='CrossIndustryInvoice'?'ID':'ID'),issueDate:first('IssueDate'),currency:first('DocumentCurrencyCode'),payableAmount:first('PayableAmount'),valid:false,validation:'Nur lokale Format-Erkennung und unverbindliche Feldauslese. Keine XRechnung-/EN16931-Schemaprüfung, keine Signaturprüfung und kein ZUGFeRD-PDF-Extraktor.'};
}
module.exports={inspectEInvoice};
