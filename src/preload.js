'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('launcher', {
  initial: () => ipcRenderer.invoke('get-initial'),
  state: () => ipcRenderer.invoke('get-state'),

  launch: (game, indices) => ipcRenderer.invoke('launch', { game, indices }),
  launchProfile: id => ipcRenderer.invoke('launch-profile', id),
  listRunning: () => ipcRenderer.invoke('list-running'),
  closeLaunched: ids => ipcRenderer.invoke('close-launched', ids),

  setTheme: value => ipcRenderer.invoke('set-theme', value),
  setTransitions: value => ipcRenderer.invoke('set-transitions', value),
  setLanguage: value => ipcRenderer.invoke('set-language', value),
  setScale: value => ipcRenderer.invoke('set-scale', value),
  setTray: value => ipcRenderer.invoke('set-tray', value),
  setAutostart: value => ipcRenderer.invoke('set-autostart', value),
  setSort: value => ipcRenderer.invoke('set-sort', value),
  resetSettings: () => ipcRenderer.invoke('reset-settings'),
  scanApps: () => ipcRenderer.invoke('scan-apps'),
  importExecutables: paths => ipcRenderer.invoke('import-executables', paths),
  finishWizard: payload => ipcRenderer.invoke('wizard-finish', payload),

  addGame: data => ipcRenderer.invoke('add-game', data),
  addItem: data => ipcRenderer.invoke('add-item', data),
  updateGame: (name, data) => ipcRenderer.invoke('update-game', { name, data }),
  updateItem: (game, index, data) => ipcRenderer.invoke('update-item', { game, index, data }),
  deleteItem: (game, index) => ipcRenderer.invoke('delete-item', { game, index }),
  deleteGame: name => ipcRenderer.invoke('delete-game', name),
  moveItem: (game, from, to) => ipcRenderer.invoke('move-item', { game, from, to }),

  saveProfile: profile => ipcRenderer.invoke('save-profile', profile),
  deleteProfile: id => ipcRenderer.invoke('delete-profile', id),

  importSteam: names => ipcRenderer.invoke('import-steam', names),
  steamScan: () => ipcRenderer.invoke('steam-scan'),
  runSetup: () => ipcRenderer.invoke('run-setup'),

  exportData: () => ipcRenderer.invoke('export-data'),
  importData: () => ipcRenderer.invoke('import-data'),

  pickFile: () => ipcRenderer.invoke('pick-file'),
  pickFiles: () => ipcRenderer.invoke('pick-files'),
  openConfigFolder: () => ipcRenderer.invoke('open-config-folder'),
  copyText: text => ipcRenderer.invoke('copy-text', text),
  pinTaskbar: () => ipcRenderer.invoke('pin-taskbar'),
  openExternal: url => ipcRenderer.invoke('open-external', url),
  checkUpdates: () => ipcRenderer.invoke('check-updates'),
  lastUpdate: () => ipcRenderer.invoke('get-last-update'),

  onLog: callback => ipcRenderer.on('launch-log', (_event, line) => callback(line)),
  onRunning: callback => ipcRenderer.on('running-state', (_event, payload) => callback(payload)),
  onWindowState: callback => ipcRenderer.on('win-state', (_event, maximized) => callback(maximized)),
  onTrayLaunch: callback => ipcRenderer.on('tray-launch', () => callback()),
  onUpdateResult: callback => ipcRenderer.on('update-result', (_event, payload) => callback(payload)),
  minimize: () => ipcRenderer.send('win-min'),
  maximize: () => ipcRenderer.send('win-max'),
  close: () => ipcRenderer.send('win-close')
});
