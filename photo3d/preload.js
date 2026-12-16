'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('briko', {
  etat: () => ipcRenderer.invoke('etat'),
  enregistrerCle: (cle) => ipcRenderer.invoke('cle:enregistrer', cle),
  solde: () => ipcRenderer.invoke('solde'),
  generer: (opts) => ipcRenderer.invoke('generer', opts),
  ouvrir: () => ipcRenderer.invoke('ouvrir'),
  enregistrer: (nom, octets) => ipcRenderer.invoke('enregistrer', { nom, octets }),
  montrer: (fichier) => ipcRenderer.invoke('montrer', fichier),
  lien: (url) => ipcRenderer.invoke('lien', url),
  surProgression: (fn) => ipcRenderer.on('progression', (_e, p) => fn(p)),
});
