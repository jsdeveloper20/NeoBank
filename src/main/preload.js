const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getState: () => ipcRenderer.invoke('bank:getState'),
  refreshRates: () => ipcRenderer.invoke('bank:refreshRates'),
  previewTransfer: (payload) => ipcRenderer.invoke('bank:previewTransfer', payload),
  sendTransfer: (payload) => ipcRenderer.invoke('bank:sendTransfer', payload),
  internalTransfer: (payload) => ipcRenderer.invoke('bank:internalTransfer', payload),
  deposit: (payload) => ipcRenderer.invoke('bank:deposit', payload),
  cancelTransfer: (txId) => ipcRenderer.invoke('bank:cancelTransfer', txId),
  getLimits: () => ipcRenderer.invoke('bank:getLimits'),
  setLimitTier: (tier) => ipcRenderer.invoke('bank:setLimitTier', tier),
  setCustomLimits: (payload) => ipcRenderer.invoke('bank:setCustomLimits', payload),
  openExplorer: (payload) => ipcRenderer.invoke('bank:openExplorer', payload),
  onTxUpdate: (cb) => ipcRenderer.on('bank:txUpdate', (_e, data) => cb(data)),
});
