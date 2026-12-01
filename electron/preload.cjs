const { contextBridge, ipcRenderer } = require('electron');

// Expose safe desktop metadata and actions to the renderer window
contextBridge.exposeInMainWorld('desktopApp', {
  isDesktop: true,
  platform: process.platform,
  version: process.env.npm_package_version || '0.0.0',
  openConfig: () => ipcRenderer.invoke('gitpulse:open-config')
});
