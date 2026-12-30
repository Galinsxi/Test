// Tetra — Electron test bench. Loads the same www/ the Android app will ship,
// inside a landscape phone frame, driven from the desktop keyboard.
const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');

// Let the instrument make sound without waiting for a click.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

function createWindow() {
  const win = new BrowserWindow({
    width: 1240,
    height: 760,
    minWidth: 760,
    minHeight: 480,
    backgroundColor: '#07080b',
    title: 'Tetra - phone simulator',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false
    }
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, '..', 'www', 'index.html'), { query: { sim: '1' } });
  win.once('ready-to-show', () => { win.show(); win.focus(); });

  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i')) {
      win.webContents.toggleDevTools(); event.preventDefault();
    } else if (input.control && input.key.toLowerCase() === 'r') {
      win.webContents.reload(); event.preventDefault();
    } else if (input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen()); event.preventDefault();
    }
  });

  // Never navigate away inside the app window.
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) e.preventDefault(); });

  win.webContents.on('console-message', (e, level, message, line, sourceId) => {
    if (level >= 2) console.log('[page]', message, sourceId ? `(${path.basename(sourceId)}:${line})` : '');
  });
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
