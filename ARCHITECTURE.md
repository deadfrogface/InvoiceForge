# InvoiceForge – Architektur

Electron-App, alles offline. Rechnungsdaten verlassen das Gerät nie (kein Netz, keine Cloud-KI).

## Systemkarte

```
renderer/ (Ansicht)  ──window.invoiceForge──▶  preload/preload.js  ──IPC──▶  main/ipc/ (Vertrag + Wächter)
   │ Script-Tags                                                              │
   ├─▶ core/invoice/rules.js   (window.InvoiceCore)                           ├─▶ main/adapters/ (electron-store, Datei-Dialoge)
   └─▶ modules/invoice-pdf/    (window.InvoicePdf, jsPDF übergeben)           └─▶ main/*.js Datei-Module (Ledger, Rechnungsbuch …)
                                                                                     └─▶ core/invoice (Regeln)
```

| System | Ordner / Einstieg | Aufgabe | Darf nutzen |
|---|---|---|---|
| Rechnungskern | `core/invoice/index.js` (Node), `core/invoice/rules.js` (Renderer) | Beträge, Steuer, Nummernkreis, Pflichtfelder, Dateiname, E-Rechnung lesen (UBL/CII), Rechnungsbuch-Regeln (nur anhängen, GoBD) | nur eigene Dateien |
| PDF-Adapter | `modules/invoice-pdf/index.js` | Layout der Rechnungs-PDF mit jsPDF | nichts laden – jsPDF und Kern werden übergeben |
| Einstellungen | `main/adapters/settings-store.js` | Firmendaten, letzte Rechnungsnummer (electron-store) | übergebener Store |
| Dateien | `main/adapters/files.js` | Speichern (PDF/CSV/Text), Auswahl-Dialoge, Belege öffnen, Sicherung | übergebene `dialog`, `shell`, `fs`, `path` |
| Rechnungsbuch / E-Rechnung | `main/invoice-register.js`, `main/e-invoice.js` | Datei-Adapter über dem Kern (JSONL / XML lesen) | `core/invoice` |
| IPC | `main/ipc/channels.js`, `guard.js`, `register.js` | Kanal-Vertrag, nur eigene `file://`-Seite, Typprüfung, Weiterleitung | Adapter/Dienste (übergeben) |
| Main | `main/main.js` | Fenster (contextIsolation, sandbox, kein nodeIntegration) und Verdrahtung | alles in `main/` |
| Buchhaltung u. a. | `main/bookkeeping.js`, `double-entry.js`, `closing-assistant.js` … | EÜR, doppelte Buchführung, Abschluss, E-Bilanz, Belege | wie bisher (noch nicht getrennt) |
| Ansicht | `renderer/*.js` | Formulare lesen/zeigen, ruft Kern/PDF/`window.invoiceForge` | keine Regeln, kein `require`, kein Netz |

## Abhängigkeitsregeln (Test: `test/architecture.test.js`)

1. `core/` lädt nur eigene Dateien: kein Electron, kein `fs`/`path`/`crypto`/Netz, kein DOM.
2. `modules/` lädt gar nichts – Abhängigkeiten werden übergeben.
3. `renderer/` hat kein `require`, kein Electron, kein Netz; Main nur über `window.invoiceForge`.
4. `main/` nutzt den Kern nur über `core/invoice` (Einstieg oder Teil-Einstiege), nie Renderer/Preload/Module.
5. `ipcMain.handle` steht nur in `main/ipc/guard.js`; jeder Kanal steht in `main/ipc/channels.js`.
   `preload/preload.js` nutzt nur Kanäle daraus (Test: `test/main-ipc.test.js`). `ledger:void` und `ledger:summary`
   haben wie vorher keinen Preload-Zugang.
6. Dateien unter 60 KB.

## Vergleichstests (Verhalten unverändert)

- `test/fixtures/legacy/invoice-app-f20ed6b.js`: wörtliche alte Renderer-Logik. Nicht ändern.
- `test/invoice-core.test.js`: Beträge/Steuer (bitgenau), Meldungen, Nummernkreis, Dateiname, Datum.
- `test/invoice-pdf.test.js`: jsPDF-Aufrufe gleich; mit installiertem jsPDF PDF-Bytes identisch (sonst übersprungen).
- `test/main-ipc.test.js`: Main ohne Fenster geladen, gleiche 40 Kanäle, Speichern/Prüfungen wie vorher.

## Offen

- PDF wird weiter im Renderer erzeugt (jsPDF-Browser-Bundle), gespeichert im Main. Umzug in den Main-Prozess erst mit Byte-Vergleich.
- Buchhaltungs-Module (`bookkeeping`, `double-entry`, `closing-*`, `e-balance*`) mischen noch Regeln und Dateizugriff.
