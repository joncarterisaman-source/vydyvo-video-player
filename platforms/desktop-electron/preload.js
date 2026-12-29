'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('__VYDYVO_NATIVE__', 'electron');

contextBridge.exposeInMainWorld('vydyvoDesktop', Object.freeze({
  isDesktop: true,
  platform: process.platform,
  openFileDialog: () => ipcRenderer.invoke('vydyvo:open-file-dialog'),
}));

function whenDomReady(fn) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', fn, { once: true });
  } else {
    fn();
  }
}

ipcRenderer.on('vydyvo:trigger-ui', (_event, elementId) => {
  if (typeof elementId !== 'string') return;
  whenDomReady(() => {
    const el = document.getElementById(elementId);
    if (el && typeof el.click === 'function') {
      el.click();
    }
  });
});
