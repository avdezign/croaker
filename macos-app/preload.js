'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronBridge', {
  isDesktopApp: true,
  onToggleMute: (callback) => {
    if (typeof callback === 'function') {
      ipcRenderer.on('croaker:toggle-mute', () => callback());
    }
  },
  onToggleMusic: (callback) => {
    if (typeof callback === 'function') {
      ipcRenderer.on('croaker:toggle-music', () => callback());
    }
  },
  onTogglePause: (callback) => {
    if (typeof callback === 'function') {
      ipcRenderer.on('croaker:toggle-pause', () => callback());
    }
  },
  onRestart: (callback) => {
    if (typeof callback === 'function') {
      ipcRenderer.on('croaker:restart', () => callback());
    }
  },
  notifyMuteChanged: (muted) => {
    ipcRenderer.send('croaker:mute-changed', !!muted);
  },
  quitApp: () => {
    ipcRenderer.send('croaker:quit');
  }
});
