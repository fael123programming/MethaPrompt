const { spawn } = require('node:child_process');
const path = require('node:path');
const readline = require('node:readline');

const executable = path.join(__dirname, 'native', 'MethaPromptHelper.exe');
let watcher = null, restartTimer = null, stopped = true, lastTarget = null;

function startWatching() {
  if (process.platform !== 'win32') return;
  stopped = false;
  function start() {
    if (stopped) return;
    let child;
    try { child = spawn(executable, ['watch', String(process.pid)], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }); }
    catch { scheduleRestart(); return; }
    watcher = child;
    const lines = readline.createInterface({ input: child.stdout });
    lines.on('line', line => {
      if (line === 'CLEAR') lastTarget = null;
      const match = /^TARGET (\d+) (\d+)$/.exec(line);
      if (match) {
        const handle = Number(match[1]), pid = Number(match[2]);
        if (Number.isSafeInteger(handle) && handle > 0 && Number.isSafeInteger(pid) && pid > 0) lastTarget = { handle, pid };
      }
    });
    child.on('error', () => {});
    child.on('close', () => {
      lines.close();
      if (watcher === child) { watcher = null; lastTarget = null; }
      scheduleRestart();
    });
  }
  function scheduleRestart() {
    if (!stopped && !restartTimer) restartTimer = setTimeout(() => { restartTimer = null; start(); }, 2000);
  }
  start();
}
function stopWatching() {
  stopped = true;
  if (restartTimer) clearTimeout(restartTimer);
  restartTimer = null; lastTarget = null;
  if (watcher) watcher.kill();
  watcher = null;
}
function getTarget() { return lastTarget && { ...lastTarget }; }
function sendPaste(target, panelHandle, onReady) {
  if (process.platform !== 'win32' || !target || !panelHandle) return Promise.reject(new Error('Janela de destino indisponível.'));
  return new Promise((resolve, reject) => {
    let child, ready = false, done = false;
    let timer;
    const finish = error => {
      if (done) return;
      done = true; clearTimeout(timer);
      if (error && child && !child.killed) child.kill();
      if (error) reject(error); else resolve();
    };
    try {
      child = spawn(executable, ['paste', String(target.handle), String(target.pid), String(panelHandle)], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
      const lines = readline.createInterface({ input: child.stdout });
      lines.on('line', line => {
        if (line !== 'READY' || ready || done) return;
        ready = true;
        try { onReady(); child.stdin.end('GO\n'); } catch (error) { finish(error); }
      });
      child.stdin.on('error', () => finish(new Error('Não foi possível enviar o comando de colagem.')));
      child.on('error', error => finish(error));
      child.on('close', code => { lines.close(); finish(ready && code === 0 ? null : new Error(`Não foi possível inserir automaticamente (código ${code}).`)); });
      timer = setTimeout(() => finish(new Error('Tempo esgotado ao inserir o prompt.')), 8000);
    } catch (error) { finish(error); }
  });
}
module.exports = { startWatching, stopWatching, getTarget, sendPaste };
