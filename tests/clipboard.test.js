const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');

async function createApp(writeText) {
  const windows = [];
  class FakeWindow extends EventEmitter {
    constructor() {
      super();
      this.webContents = new EventEmitter();
      this.webContents.mainFrame = {};
      this.webContents.setWindowOpenHandler = () => {};
      this.webContents.send = () => {};
      windows.push(this);
    }
    setMenuBarVisibility() {}
    loadFile() {}
    isDestroyed() { return false; }
    isMinimized() { return false; }
    minimize() {}
    showInactive() {}
    getBounds() { return { x: 0, y: 0 }; }
    getNativeWindowHandle() { return Buffer.from([1, 0, 0, 0]); }
  }
  let handler, pasteCount = 0;
  const app = new EventEmitter();
  Object.assign(app, { setName() {}, setAppUserModelId() {}, requestSingleInstanceLock: () => true, whenReady: () => Promise.resolve(), getPath: () => '.', quit() {} });
  const platform = {
    startWatching() {}, stopWatching() {}, getTarget: () => ({ handle: 2, pid: 3 }),
    sendPaste: async (_target, _panel, onReady) => { pasteCount++; onReady(); }
  };
  const electron = { app, BrowserWindow: FakeWindow, ipcMain: { handle: (_name, fn) => { handler = fn; } }, clipboard: { writeText }, screen: { getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1000, height: 1000 } }), getDisplayNearestPoint: () => ({ workArea: { x: 0, y: 0, width: 1000, height: 1000 } }) }, dialog: { showMessageBox() {}, showErrorBox() {} } };
  const fakeRequire = name => name === 'electron' ? electron : name === './windows-helper' ? platform : name === './database' ? { openDatabase: () => ({ getPrompt: () => 'prompt de teste' }) } : require(name);
  const filename = path.join(__dirname, '..', 'main.js');
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), { require: fakeRequire, __dirname: path.dirname(filename), process: { platform: 'win32' }, Buffer, console });
  await new Promise(resolve => setImmediate(resolve));
  const panel = windows[1];
  return { invoke: () => handler({ sender: panel.webContents, senderFrame: panel.webContents.mainFrame }, 'usePrompt', 1), getPasteCount: () => pasteCount };
}

test('aguarda a conclusão da escrita antes de tentar colar', async () => {
  let resolveWrite;
  const app = await createApp(() => new Promise(resolve => { resolveWrite = resolve; }));
  const request = app.invoke();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(app.getPasteCount(), 0, 'a colagem não pode ocorrer antes de a área de transferência estar pronta');
  resolveWrite();
  const result = await request;
  assert.equal(result.ok, true);
  assert.equal(app.getPasteCount(), 1);
});

test('não tenta colar quando a escrita da área de transferência falha', async () => {
  const app = await createApp(() => Promise.reject(new Error('Falha ao copiar')));
  const result = await app.invoke();
  assert.equal(result.ok, false);
  assert.equal(app.getPasteCount(), 0);
});
