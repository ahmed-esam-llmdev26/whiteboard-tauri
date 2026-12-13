const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('wbDesktop', {
    recognizeInk: (payload) => ipcRenderer.invoke('wb:recognize-ink', payload),
    copyImage: (dataUrl) => ipcRenderer.invoke('wb:copy-image', dataUrl),
});
