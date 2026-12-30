// Tells the page it is running in the desktop simulator.
const { contextBridge } = require('electron');
contextBridge.exposeInMainWorld('TETRA_HOST', {
  kind: 'electron',
  electron: process.versions.electron,
  chrome: process.versions.chrome
});
