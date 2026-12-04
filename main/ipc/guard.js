'use strict';
// Schmale, geprüfte IPC-Kanäle: nur Kanäle aus channels.js, nur aus der eigenen lokalen Seite,
// Argumente optional vorab geprüft. Handler bekommen nur die Argumente, nie das Event.
const { ALL_CHANNELS } = require('./channels');

function isOwnPage(event) {
  const frame = event && event.senderFrame;
  return Boolean(frame && typeof frame.url === 'string' && frame.url.startsWith('file:'));
}

function createHandle(ipcMain) {
  const registered = new Set();
  return function handle(channel, fn, check) {
    if (!ALL_CHANNELS.includes(channel)) throw Error('IPC-Kanal nicht im Vertrag: ' + channel);
    if (registered.has(channel)) throw Error('IPC-Kanal doppelt: ' + channel);
    registered.add(channel);
    ipcMain.handle(channel, (event, ...args) => {
      if (!isOwnPage(event)) throw Error('IPC nur aus der App-Oberfläche');
      if (check) check(...args);
      return fn(...args);
    });
  };
}

// Prüfungen für die Rechnungs-Kanäle (gleiche Daten wie bisher, nur Typen).
const checks = {
  plainObject(value, label) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Ungültige Daten: ' + label);
  },
  // Rechnungsnummer kommt aus parseInt (nie NaN) – jede andere Zahl bleibt wie bisher erlaubt.
  number(value, label) {
    if (typeof value !== 'number' || Number.isNaN(value)) throw Error('Ungültige Zahl: ' + label);
  },
};

module.exports = { createHandle, isOwnPage, checks };
