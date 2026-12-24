'use strict';

const { contextBridge, ipcRenderer } = require('electron');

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

ipcRenderer.on('vydyvo:open-external-video', (_event, payload) => {
  if (!payload || typeof payload.url !== 'string') return;
  whenDomReady(() => {
    const urlInput = document.getElementById('input-video-url');
    const titleInput = document.getElementById('input-video-title');
    const urlForm = document.getElementById('url-form');
    if (!urlInput || !urlForm) return;

    urlInput.value = payload.url;
    if (titleInput && typeof payload.title === 'string') {
      titleInput.value = payload.title;
    }
    urlForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
});

ipcRenderer.on('vydyvo:trigger-ui', (_event, elementId) => {
  if (typeof elementId !== 'string') return;
  whenDomReady(() => {
    const el = document.getElementById(elementId);
    if (el && typeof el.click === 'function') {
      el.click();
    }
  });
});
