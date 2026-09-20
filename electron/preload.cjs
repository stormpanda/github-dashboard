const { contextBridge } = require('electron');

// Expose safe desktop metadata to the renderer window
contextBridge.exposeInMainWorld('desktopApp', {
  isDesktop: true,
  platform: process.platform,
  version: process.env.npm_package_version || '0.0.0'
});
