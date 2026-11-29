const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getState: () => ipcRenderer.invoke('bank:getState'),
  internalTransfer: (payload) => ipcRenderer.invoke('bank:internalTransfer', payload),
  sendTransfer: (payload) => ipcRenderer.invoke('bank:sendTransfer', payload),
  deposit: (payload) => ipcRenderer.invoke('bank:deposit', payload),
  refreshRates: () => ipcRenderer.invoke('bank:refreshRates'),
});
