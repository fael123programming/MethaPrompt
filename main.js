const { app, BrowserWindow, ipcMain, clipboard, screen, dialog } = require('electron');
const windows = require('./windows-helper');
const path = require('node:path');
const { openDatabase } = require('./database');
app.setName('MethaPrompt');
if (process.platform === 'win32') app.setAppUserModelId('com.methaprompt.app');

let panel, orb, db, panelOpen = false, busy = false, pasting = false, quitting = false;
const ORB = 64, PANEL_WIDTH = 400, PANEL_HEIGHT = 580;
const icon = path.join(__dirname, 'assets', 'icon.ico');
function fit(x, y, width, height) {
  const area = screen.getDisplayNearestPoint({ x: Math.round(x), y: Math.round(y) }).workArea;
  return { x: Math.round(Math.max(area.x, Math.min(x, area.x + area.width - width))), y: Math.round(Math.max(area.y, Math.min(y, area.y + area.height - height))), width, height };
}
function positionPanel() {
  const { x, y } = orb.getBounds();
  const area = screen.getDisplayNearestPoint({ x, y }).workArea;
  const width = Math.min(PANEL_WIDTH, area.width), height = Math.min(PANEL_HEIGHT, area.height);
  panel.setBounds(fit(x + ORB - width, y, width, height));
}
function collapse() {
  if (!panel || panel.isDestroyed()) return;
  panelOpen = false;
  if (!panel.isMinimized()) panel.minimize();
  if (orb && !orb.isDestroyed()) orb.showInactive();
}
async function openPanel() {
  if (panelOpen || busy) return;
  busy = true;
  try {
    if (!panel || panel.isDestroyed() || !orb || orb.isDestroyed()) return;
    positionPanel();
    panelOpen = true;
    orb.hide();
    if (panel.isMinimized()) panel.restore();
    panel.webContents.send('view', 'panel');
    panel.show();
    panel.focus();
  } finally { busy = false; }
}
function createWindows() {
  const area = screen.getPrimaryDisplay().workArea;
  const initialOrb = fit(area.x + area.width - ORB - 24, area.y + 120, ORB, ORB);
  const webPreferences = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true };
  orb = new BrowserWindow({ ...initialOrb, frame: false, transparent: true, resizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, focusable: false, show: false, icon, title: 'MethaPrompt', webPreferences });
  panel = new BrowserWindow({ ...fit(initialOrb.x + ORB - PANEL_WIDTH, initialOrb.y, Math.min(PANEL_WIDTH, area.width), Math.min(PANEL_HEIGHT, area.height)), frame: false, transparent: true, resizable: false, fullscreenable: false, skipTaskbar: false, alwaysOnTop: true, show: false, icon, title: 'MethaPrompt', webPreferences });
  for (const window of [orb, panel]) {
    window.setMenuBarVisibility(false);
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', event => event.preventDefault());
  }
  panel.on('restore', () => {
    if (!panelOpen) {
      panelOpen = true;
      positionPanel();
      panel.webContents.send('view', 'panel');
    }
    orb.hide();
  });
  panel.on('minimize', () => {
    panelOpen = false;
    if (!quitting && orb && !orb.isDestroyed()) orb.showInactive();
  });
  panel.on('close', event => { if (!quitting) { event.preventDefault(); app.quit(); } });
  panel.loadFile('index.html');
  orb.loadFile('orb.html');
  panel.once('ready-to-show', () => {
    // A minimized window retains a stable taskbar button without taking focus.
    panel.showInactive();
    panel.minimize();
  });
  orb.once('ready-to-show', () => { if (!panelOpen) orb.showInactive(); });
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (!panel || panel.isDestroyed()) return;
    if (panel.isMinimized()) panel.restore();
    panel.show(); panel.focus();
  });
  app.whenReady().then(() => {
    db = openDatabase(path.join(app.getPath('userData'), 'methaprompt.sqlite'));
    windows.startWatching();
    ipcMain.handle('request', async (event, action, payload) => {
      const isPanel = panel && event.sender === panel.webContents && event.senderFrame === panel.webContents.mainFrame;
      const isOrb = orb && event.sender === orb.webContents && event.senderFrame === orb.webContents.mainFrame;
      if ((!isPanel && !isOrb) || (isOrb && !['open', 'move'].includes(action))) return { ok: false, error: 'Origem inválida.' };
      try {
        let value;
        switch (action) {
          case 'open': await openPanel(); break;
          case 'close': collapse(); break;
          case 'move':
            if (!panelOpen && Number.isFinite(payload?.x) && Number.isFinite(payload?.y)) orb.setBounds(fit(payload.x, payload.y, ORB, ORB));
            break;
          case 'themes': value = db.listThemes(); break;
          case 'saveTheme': value = db.saveTheme(payload); break;
          case 'deleteTheme': db.deleteTheme(payload); break;
          case 'prompts': value = db.listPrompts(payload); break;
          case 'savePrompt': value = db.savePrompt(payload); break;
          case 'deletePrompt': db.deletePrompt(payload); break;
          case 'usePrompt': {
            if (pasting) break;
            pasting = true;
            try {
              const content = db.getPrompt(payload);
              const target = windows.getTarget();
              await clipboard.writeText(content);
              const panelHandle = panel.getNativeWindowHandle().readUInt32LE(0);
              try {
                // Start the helper while the panel is focused, then minimize it once the helper is ready.
                await windows.sendPaste(target, panelHandle, collapse);
              } catch {
                collapse();
                dialog.showMessageBox({ type: 'info', title: 'Prompt copiado', message: 'O prompt foi copiado.', detail: 'Não foi possível inserir automaticamente. Volte ao aplicativo desejado e cole o conteúdo manualmente.' });
              }
            } finally { pasting = false; }
            break;
          }
          case 'quit': app.quit(); break;
          default: throw new Error('Operação inválida.');
        }
        return { ok: true, value };
      } catch (error) {
        const message = error.message.includes('UNIQUE constraint') ? 'Já existe um tema com esse nome.' : error.message;
        return { ok: false, error: message };
      }
    });
    createWindows();
  }).catch(error => { dialog.showErrorBox('MethaPrompt', `Não foi possível iniciar o aplicativo.\n${error.message}`); app.quit(); });
  app.on('before-quit', () => { quitting = true; windows.stopWatching(); if (db) { db.close(); db = null; } });
  app.on('window-all-closed', () => app.quit());
}
