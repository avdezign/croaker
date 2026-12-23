'use strict';

const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, Menu, ipcMain, nativeImage } = require('electron');

let mainWindow = null;
let isMuted = false;
let isQuitting = false;

function forceQuitApp() {
  if (isQuitting) return;
  isQuitting = true;

  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      try { win.removeAllListeners('close'); } catch (_) {}
      try { win.setClosable(true); } catch (_) {}
      try {
        if (win.isFullScreen()) win.setFullScreen(false);
      } catch (_) {}
      try { win.hide(); } catch (_) {}
      try { win.destroy(); } catch (_) {}
    }
  }

  app.quit();
  // Guarantee the macOS process exits cleanly even if macOS holds a window/audio handle
  setTimeout(() => app.exit(0), 120).unref();
}

function resolveGameHtml() {
  // Packaged .app bundles index.html inside Contents/Resources/app/index.html at build time.
  // In development, load the single source-of-truth ../index.html directly.
  const devPath = path.resolve(__dirname, '..', 'index.html');
  const packagedPath = path.join(__dirname, 'index.html');
  if (app.isPackaged && fs.existsSync(packagedPath)) {
    return packagedPath;
  }
  if (fs.existsSync(devPath)) {
    return devPath;
  }
  return packagedPath;
}

function resolveAppIcon() {
  const pngPath = path.join(__dirname, 'assets', 'icon.png');
  return fs.existsSync(pngPath) ? pngPath : null;
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function buildMenu() {
  const isMac = process.platform === 'darwin';

  const template = [
    ...(isMac ? [{
      label: app.name,
      submenu: [
        { role: 'about', label: 'About Croaker 16:9' },
        { type: 'separator' },
        { role: 'hide', label: 'Hide Croaker 16:9' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        {
          label: 'Quit Croaker 16:9',
          accelerator: 'Command+Q',
          click: () => forceQuitApp()
        }
      ]
    }] : []),
    {
      label: 'Game',
      submenu: [
        {
          label: 'Reload',
          accelerator: 'CmdOrCtrl+R',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.reload();
            }
          }
        },
        {
          label: 'Restart Run',
          accelerator: 'CmdOrCtrl+Shift+R',
          click: () => sendToRenderer('croaker:restart')
        },
        {
          label: 'Pause / Resume',
          accelerator: 'CmdOrCtrl+P',
          click: () => sendToRenderer('croaker:toggle-pause')
        },
        { type: 'separator' },
        {
          id: 'toggle-mute',
          label: 'Toggle Mute',
          type: 'checkbox',
          checked: isMuted,
          accelerator: 'CmdOrCtrl+Shift+M',
          click: () => sendToRenderer('croaker:toggle-mute')
        },
        {
          label: 'Toggle Background Music',
          accelerator: 'CmdOrCtrl+Shift+B',
          click: () => sendToRenderer('croaker:toggle-music')
        }
      ]
    },
    {
      label: 'View',
      submenu: [
        {
          label: 'Toggle Fullscreen',
          role: 'togglefullscreen'
        },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'toggleDevTools' }
      ]
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        ...(isMac ? [
          { type: 'separator' },
          { role: 'front' }
        ] : [
          { role: 'close' }
        ])
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

function updateMenuMuteState(muted) {
  isMuted = !!muted;
  const menu = Menu.getApplicationMenu();
  if (menu) {
    const muteItem = menu.getMenuItemById('toggle-mute');
    if (muteItem) {
      muteItem.checked = isMuted;
    }
  }
}

function createWindow() {
  const iconPath = resolveAppIcon();

  mainWindow = new BrowserWindow({
    width: 1340,
    height: 860,
    minWidth: 720,
    minHeight: 480,
    title: 'Croaker 16:9',
    backgroundColor: '#07121b',
    show: false,
    icon: iconPath || undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.meta && input.key.toLowerCase() === 'q') {
      event.preventDefault();
      forceQuitApp();
    }
  });

  const gameHtml = resolveGameHtml();
  mainWindow.loadFile(gameHtml);
}

ipcMain.on('croaker:mute-changed', (_event, muted) => {
  updateMenuMuteState(!!muted);
});

ipcMain.on('croaker:quit', () => {
  forceQuitApp();
});

ipcMain.handle('croaker:quit', () => {
  forceQuitApp();
  return true;
});

app.setName('Croaker 16x9');

app.whenReady().then(() => {
  if (process.platform === 'darwin' && app.dock) {
    const iconPath = resolveAppIcon();
    if (iconPath) {
      const img = nativeImage.createFromPath(iconPath);
      if (!img.isEmpty()) app.dock.setIcon(img);
    }
  }

  buildMenu();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  // Single-window arcade game: closing the window quits the macOS app cleanly
  forceQuitApp();
});
