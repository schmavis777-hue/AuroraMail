'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const call = async (channel, ...args) => {
  const r = await ipcRenderer.invoke(channel, ...args);
  if (!r.ok) throw new Error(r.error);
  return r.data;
};

contextBridge.exposeInMainWorld('mail', {
  providers: () => call('providers'),
  accounts: () => call('accounts:list'),
  detect: (email) => call('accounts:detect', email),
  addAccount: (data) => call('accounts:add', data),
  removeAccount: (id) => call('accounts:remove', id),
  updateAccount: (id, patch) => call('accounts:update', id, patch),
  getSettings: () => call('settings:get'),
  setSettings: (patch) => call('settings:set', patch),
  folders: (acc) => call('folders', acc),
  messages: (acc, folder, opts) => call('messages', acc, folder, opts),
  message: (acc, folder, uid) => call('message', acc, folder, uid),
  flag: (acc, folder, uid, flag, on) => call('flag', acc, folder, uid, flag, on),
  remove: (acc, folder, uid) => call('delete', acc, folder, uid),
  archive: (acc, folder, uid) => call('archive', acc, folder, uid),
  send: (acc, mail) => call('send', acc, mail),
  pickFiles: () => call('pickFiles'),
  saveAttachment: (acc, folder, uid, i) => call('saveAttachment', acc, folder, uid, i),
  openExternal: (url) => call('openExternal', url),
  pollNow: () => call('pollNow'),
  on: (event, cb) => {
    const allowed = ['unread', 'new-mail'];
    if (allowed.includes(event)) ipcRenderer.on(event, (_e, data) => cb(data));
  }
});
