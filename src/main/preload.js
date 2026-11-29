const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getElectronVersion: () => ipcRenderer.invoke('app-version'),
  platform: process.platform,
});
