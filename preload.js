const { contextBridge, ipcRenderer } = require('electron');
const request = async (action, payload) => {
  const result = await ipcRenderer.invoke('request', action, payload);
  if (!result.ok) throw new Error(result.error);
  return result.value;
};
contextBridge.exposeInMainWorld('metha', {
  open: () => request('open'), close: () => request('close'),
  move: position => request('move', position), quit: () => request('quit'),
  themes: () => request('themes'), saveTheme: theme => request('saveTheme', theme), deleteTheme: id => request('deleteTheme', id),
  prompts: query => request('prompts', query), savePrompt: prompt => request('savePrompt', prompt), deletePrompt: id => request('deletePrompt', id),
  usePrompt: id => request('usePrompt', id), onView: callback => ipcRenderer.on('view', (_event, view) => callback(view))
});
