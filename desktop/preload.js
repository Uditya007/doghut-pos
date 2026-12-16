const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('doghutDesktop', {
  isDesktop: true,
  platform: process.platform,
  printHtml: (html, options = {}) => ipcRenderer.invoke('doghut:print-html', { html, options }),
  getPrinters: () => ipcRenderer.invoke('doghut:get-printers'),
  getConfig: () => ipcRenderer.invoke('doghut:get-config'),
  updateConfig: (patch) => ipcRenderer.invoke('doghut:update-config', patch),
  retryMainUrl: () => ipcRenderer.invoke('doghut:retry-main'),
  switchTargetMode: (mode, customUrl) => ipcRenderer.invoke('doghut:switch-mode', { mode, customUrl }),
});
