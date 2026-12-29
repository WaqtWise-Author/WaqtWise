'use strict';

// The only bridge between the window and the rest of the app.
// The window can call a fixed list of planner actions and listen for a few events; nothing else.

const { contextBridge, ipcRenderer } = require('electron');

// The saved theme, light or dark, language and the zone of the day, passed by the main process when it makes the window (webPreferences.additionalArguments),
// so the splash can be drawn in them from its first frame (1.7.1). Anything unexpected is ignored.
function bootInfo() {
  const read = (name, allowed) => {
    const found = process.argv.find((arg) => typeof arg === 'string' && arg.startsWith(`--ww-${name}=`));
    const value = found ? found.slice(name.length + 6) : '';
    return allowed.test(value) ? value : '';
  };
  return { theme: read('theme', /^(light|dark|system)$/), language: read('lang', /^[a-z]{2}$/), look: read('look', /^[a-z]{2,20}$/), zone: read('zone', /^[1-5]$/) };
}

const EVENTS = ['data-changed', 'theme-changed', 'missed', 'open-task', 'show-daily', 'show-routines', 'show-settings', 'pause-changed', 'update-changed'];

contextBridge.exposeInMainWorld('api', {
  boot: bootInfo(),
  call: (method, ...args) => ipcRenderer.invoke('svc', method, args),
  exportData: () => ipcRenderer.invoke('export-data'),
  importData: () => ipcRenderer.invoke('import-data'), // a file is chosen and checked; the answer says what is in it
  applyImport: () => ipcRenderer.invoke('apply-import'), // everything is replaced with that file
  testNotification: () => ipcRenderer.invoke('test-notification'),
  previewAlert: () => ipcRenderer.invoke('preview-alert'),
  // The pictures behind the full-screen alert (Settings): add (a file dialog opens in the main process), remove.
  getAlertImages: () => ipcRenderer.invoke('alert-images'),
  addAlertImages: () => ipcRenderer.invoke('add-alert-images'),
  removeAlertImage: (id) => ipcRenderer.invoke('remove-alert-image', String(id)),
  getAlertPreviewPicture: () => ipcRenderer.invoke('alert-preview-picture'),
  // The person's own alert sounds (Settings -> Sounds): list, add (a file dialog opens in the main process), remove, and the bytes for Preview.
  addCustomSounds: () => ipcRenderer.invoke('add-custom-sounds'),
  removeCustomSound: (id) => ipcRenderer.invoke('remove-custom-sound', String(id)),
  getCustomSoundData: (id) => ipcRenderer.invoke('custom-sound-data', String(id)),
  openLogsFolder: () => ipcRenderer.invoke('open-logs-folder'),
  // Updates (Settings -> Updates): each step is a button of its own; every answer is the state (see src/main/updater.js).
  getUpdateState: () => ipcRenderer.invoke('update-state'),
  checkForUpdates: () => ipcRenderer.invoke('update-check'),
  downloadUpdate: () => ipcRenderer.invoke('update-download'),
  installUpdate: () => ipcRenderer.invoke('update-install'),
  getPauseState: () => ipcRenderer.invoke('pause-state'),
  resumePause: (kind) => ipcRenderer.invoke('resume-pause', kind),
  // How many dialogs are open: the main process darkens the window buttons like the page behind them.
  pageDimmed: (dialogs) => ipcRenderer.send('page-dimmed', Number(dialogs)),
  // The zone whose sky is on the page (Sky theme): the title bar takes the color at its top.
  skyZone: (zone) => ipcRenderer.send('sky-zone', Number(zone)),
  on: (channel, callback) => {
    if (!EVENTS.includes(channel)) return;
    ipcRenderer.on(channel, (event, payload) => callback(payload));
  },
  ready: () => ipcRenderer.send('renderer-ready'),
});
