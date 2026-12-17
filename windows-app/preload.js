// Pont minimal entre les fenêtres de l'appli et le programme Windows.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('SIMVELO_APP', process.platform === 'darwin' ? 'mac' : 'windows');
contextBridge.exposeInMainWorld('brikoWin', {
  choisirBT: (id) => ipcRenderer.send('bt-choix', id || ''),
  surListeBT: (f) => ipcRenderer.on('bt-liste', (_e, l) => f(l)),
  surEtat: (f) => ipcRenderer.on('etat', (_e, s) => f(s)),
});
