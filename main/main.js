// Main-Prozess: nur Fenster und Verdrahtung. Regeln liegen in core/, Speicher/Dateien in main/adapters/
// und den Datei-Modulen (bookkeeping, invoice-register …), IPC-Kanäle in main/ipc/.
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const Store = require('electron-store');
const { createSettingsStore } = require('./adapters/settings-store');
const { createFileAdapter } = require('./adapters/files');
const { createHandle } = require('./ipc/guard');
const { registerAll } = require('./ipc/register');

function createWindow() {
  const win = new BrowserWindow({
    width: 900,
    height: 1000,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true, // Standard seit Electron 20, hier ausdrücklich
      preload: path.join(__dirname, '../preload/preload.js'),
    },
    show: false,
  });

  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, '../renderer/index.html'));

  // Vereinfachtes Menü (optional: win.setMenu(null) für kein Menü)
  win.setMenuBarVisibility(true);
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// --- Dienste (alle Daten bleiben auf diesem Gerät) ---
const bookkeepingDir = path.join(app.getPath('userData'), 'bookkeeping');
const settings = createSettingsStore(new Store({ cwd: app.getPath('userData') }));
const files = createFileAdapter({ dialog, shell, fs, path, bookkeepingDir });

const { Ledger } = require('./bookkeeping');
const ledger = new Ledger(bookkeepingDir);
const { yearlyReport } = require('./yearly-report');
const bankCsv = require('./bank-csv');
const { InvoiceRegister } = require('./invoice-register');
const invoiceRegister = new InvoiceRegister(bookkeepingDir);
const { buildMusicLicense } = require('./music-license');
const { MusicLicenseArchive } = require('./music-license-archive');
const musicArchive = new MusicLicenseArchive(bookkeepingDir);
const { DoubleEntryLedger, ACCOUNTS } = require('./double-entry');
const doubleEntry = new DoubleEntryLedger(bookkeepingDir);
const bookingAssistant = require('./booking-assistant');
const closingAssistant = require('./closing-assistant');
const { AssetRegister } = require('./asset-register');
const assetRegister = new AssetRegister(bookkeepingDir);
const documentExtraction = require('./document-extraction');
const taxTransmission = require('./tax-transmission');
const { annualCloseChecklist } = require('./annual-close');

// --- IPC: nur Kanäle aus main/ipc/channels.js ---
registerAll(createHandle(ipcMain), {
  settings, files, invoiceRegister,
  eInvoice: { inspectEInvoiceFile: (file) => require('./e-invoice').inspectEInvoiceFile(file) },
  ledger, yearlyReport, bankCsv,
  buildMusicLicense, musicArchive,
  doubleEntry, accounts: ACCOUNTS, bookingAssistant, closingAssistant, assetRegister, taxTransmission, annualCloseChecklist,
  documentExtraction,
});
