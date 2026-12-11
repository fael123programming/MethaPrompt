const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const readline = require('node:readline');

const root = path.join(__dirname, '..');
function compile(dir) { return spawnSync(process.execPath, [path.join(dir, 'build-helper.js')], { cwd: dir, encoding: 'utf8', timeout: 30000 }); }

test('o auxiliar continua executável ao reconstruir com outra instância ativa', { skip: process.platform !== 'win32', timeout: 60000 }, async t => {
  const tempRoot = fs.realpathSync(os.tmpdir());
  const dir = fs.mkdtempSync(path.join(tempRoot, 'metha-build-test-'));
  if (path.dirname(fs.realpathSync(dir)) !== tempRoot) throw new Error('Diretório de teste fora da pasta temporária.');
  fs.mkdirSync(path.join(dir, 'native'));
  fs.copyFileSync(path.join(root, 'build-helper.js'), path.join(dir, 'build-helper.js'));
  fs.copyFileSync(path.join(root, 'native', 'MethaPromptHelper.cs'), path.join(dir, 'native', 'MethaPromptHelper.cs'));
  let watcher;
  t.after(async () => {
    if (watcher && watcher.exitCode === null) { watcher.kill(); await new Promise(resolve => watcher.once('exit', resolve)); }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  let build = compile(dir);
  assert.equal(build.status, 0, build.stderr || build.stdout);
  const exe = path.join(dir, 'native', 'MethaPromptHelper.exe');
  const original = fs.readFileSync(exe);
  const invalid = spawnSync(exe, ['paste', '0', '1', '0'], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
  assert.equal(invalid.status, 2, 'uma janela inválida deve ser rejeitada antes de enviar teclas');
  assert.doesNotMatch(invalid.stdout, /READY/);
  watcher = spawn(exe, ['watch', String(process.pid)], { windowsHide: true });
  const lines = readline.createInterface({ input: watcher.stdout });
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Observador não iniciou.')), 5000);
    lines.on('line', line => { if (line === 'READY') { clearTimeout(timeout); resolve(); } });
    watcher.on('error', reject);
    watcher.on('exit', code => { if (code !== null && code !== 0) { clearTimeout(timeout); reject(new Error(`Observador terminou: ${code}`)); } });
  });
  build = compile(dir);
  assert.equal(build.status, 0, build.stderr || build.stdout);
  assert.deepEqual(fs.readFileSync(exe), original, 'não deve sobrescrever o processo em execução');
  fs.appendFileSync(path.join(dir, 'native', 'MethaPromptHelper.cs'), '\n// Alteração de teste\n');
  build = compile(dir);
  assert.notEqual(build.status, 0, 'não pode usar um auxiliar obsoleto após alterar o código');
  assert.match(build.stderr, /Encerre o MethaPrompt/);
  assert.deepEqual(fs.readFileSync(exe), original, 'a compilação recusada deve preservar o executável atual');
  watcher.kill();
  await new Promise(resolve => watcher.once('exit', resolve));
  watcher = null;
  build = compile(dir);
  assert.equal(build.status, 0, build.stderr || build.stdout);
  assert.notDeepEqual(fs.readFileSync(exe), original, 'deve reconstruir após a alteração');
  lines.close();
});
