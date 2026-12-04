'use strict';
// Adapter: Datei-Dialoge und Schreiben/Lesen auf dem Datenträger (PDF, Text, CSV, Belege, Sicherung).
// Electron-Dialog, Shell und fs werden übergeben – so bleibt das Modul ohne Fenster testbar.
const MAX_PDF_BASE64 = 40 * 1024 * 1024;
const MAX_TEXT = 100000;
const RECEIPT_EXTENSIONS = ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'xml'];
const DOCUMENT_EXTENSIONS = ['pdf', 'png', 'jpg', 'jpeg', 'tif', 'tiff', 'webp', 'txt', 'xml'];

function createFileAdapter({ dialog, shell, fs, path, bookkeepingDir }) {
  async function savePdf({ content, defaultName }) {
    const { canceled, filePath } = await dialog.showSaveDialog({
      defaultPath: defaultName,
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });
    if (canceled || !filePath) return { ok: false };
    if (typeof content !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(content) || content.length > MAX_PDF_BASE64) throw Error('Ungültiger PDF-Inhalt');
    const buf = Buffer.from(content, 'base64');
    if (buf.subarray(0, 5).toString('ascii') !== '%PDF-') throw Error('Keine gültige PDF-Datei');
    fs.writeFileSync(filePath, buf);
    return { ok: true, filePath };
  }

  async function saveCsv(defaultName, makeContent) {
    const result = await dialog.showSaveDialog({ defaultPath: defaultName, filters: [{ name: 'CSV', extensions: ['csv'] }] });
    if (result.canceled || !result.filePath) return { ok: false };
    fs.writeFileSync(result.filePath, makeContent(), 'utf8');
    return { ok: true, filePath: result.filePath };
  }

  async function saveContractText(content) {
    if (typeof content !== 'string' || content.length > MAX_TEXT) throw Error('Ungültiger Vertragsinhalt');
    const result = await dialog.showSaveDialog({ defaultPath: 'Musiklizenzvertrag.txt', filters: [{ name: 'Textdokument', extensions: ['txt'] }] });
    if (result.canceled || !result.filePath) return { ok: false };
    fs.writeFileSync(result.filePath, content, 'utf8'); return { ok: true, filePath: result.filePath };
  }

  /** Datei wählen; gibt den Pfad zurück oder null. */
  async function pickReceipt() {
    const result = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Belege', extensions: RECEIPT_EXTENSIONS }] });
    if (result.canceled || !result.filePaths.length) return null;
    return result.filePaths[0];
  }

  async function pickDocument() {
    const selected = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Belege', extensions: DOCUMENT_EXTENSIONS }] });
    if (selected.canceled || !selected.filePaths.length) return null;
    return selected.filePaths[0];
  }

  async function pickEInvoiceXml() {
    const selection = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'E-Rechnung XML', extensions: ['xml'] }] });
    if (selection.canceled || !selection.filePaths.length) return null;
    return selection.filePaths[0];
  }

  /** Bankauszug wählen und als Text lesen (null bei Abbruch). */
  async function readBankCsv() {
    const selected = await dialog.showOpenDialog({ properties: ['openFile'] });
    if (selected.canceled) return null;
    return fs.readFileSync(selected.filePaths[0], 'utf8');
  }

  function openFile(file) {
    if (!file || !fs.existsSync(file)) return false;
    return shell.openPath(file).then((message) => !message);
  }

  async function backupBookkeeping(today) { // today(): Datum erst nach dem Dialog bestimmen (wie vorher)
    const result = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
    if (result.canceled || !result.filePaths.length) return { ok: false };
    const destination = path.join(result.filePaths[0], 'InvoiceForge-Backup-' + today());
    if (fs.existsSync(destination)) throw Error('Backup folder already exists; choose another folder');
    const source = bookkeepingDir;
    if (destination === source || destination.startsWith(source + path.sep)) throw Error('Choose a folder outside bookkeeping data');
    fs.cpSync(source, destination, { recursive: true, errorOnExist: true, force: false });
    return { ok: true, folder: destination };
  }

  return { savePdf, saveCsv, saveContractText, pickReceipt, pickDocument, pickEInvoiceXml, readBankCsv, openFile, backupBookkeeping };
}

module.exports = { createFileAdapter };
