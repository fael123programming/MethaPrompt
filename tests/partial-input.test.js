const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.join(__dirname, '..');

test('uma injeção parcial libera as teclas virtuais que puderam ficar pressionadas', { skip: process.platform !== 'win32', timeout: 30000 }, t => {
  const tempRoot = fs.realpathSync(os.tmpdir());
  const dir = fs.mkdtempSync(path.join(tempRoot, 'metha-input-test-'));
  if (path.dirname(fs.realpathSync(dir)) !== tempRoot) throw new Error('Diretório de teste fora da pasta temporária.');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let source = fs.readFileSync(path.join(root, 'native', 'MethaPromptHelper.cs'), 'utf8');
  function replaceOnce(before, after) {
    assert.ok(source.includes(before), 'ponto de substituição do teste ausente');
    source = source.replace(before, after);
  }
  replaceOnce('[DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();', 'private static IntPtr GetForegroundWindow() { return new IntPtr(Environment.GetEnvironmentVariable(\"WRONG_FOCUS\") == \"1\" ? 999 : 123); }');
  replaceOnce('[DllImport("user32.dll")] private static extern bool IsIconic(IntPtr window);', 'private static bool IsIconic(IntPtr window) { return false; }');
  replaceOnce('[DllImport("user32.dll")] private static extern short GetAsyncKeyState(int key);', 'private static short GetAsyncKeyState(int key) { return Environment.GetEnvironmentVariable(\"MODIFIER_HELD\") == \"1\" ? unchecked((short)0x8000) : (short)0; }');
  replaceOnce('[DllImport("user32.dll", SetLastError = true)] private static extern uint SendInput(uint count, INPUT[] inputs, int size);', `private static uint calls;
    private static uint SendInput(uint count, INPUT[] inputs, int size) {
      calls++;
      Console.WriteLine("CALL " + String.Join(",", Array.ConvertAll(inputs, x => x.data.keyboard.vk + ":" + x.data.keyboard.flags)));
      return calls == 1 ? UInt32.Parse(Environment.GetEnvironmentVariable("SIMULATED_COUNT")) : count;
    }`);
  const begin = source.indexOf('    private static bool ValidTarget(');
  const end = source.indexOf('    private static bool ModifiersReleased()', begin);
  assert.ok(begin >= 0 && end > begin);
  source = source.slice(0, begin) + '    private static bool ValidTarget(IntPtr target, uint pid) { return true; }\n' + source.slice(end);
  const cs = path.join(dir, 'helper.cs');
  const exe = path.join(dir, 'helper.exe');
  fs.writeFileSync(cs, source);
  const framework = path.join(process.env.SystemRoot || 'C:\\Windows', 'Microsoft.NET');
  const csc = ['Framework64', 'Framework'].map(x => path.join(framework, x, 'v4.0.30319', 'csc.exe')).find(fs.existsSync);
  assert.ok(csc, 'compilador .NET Framework ausente');
  const build = spawnSync(csc, ['/nologo', '/target:exe', `/out:${exe}`, cs], { encoding: 'utf8', timeout: 30000 });
  assert.equal(build.status, 0, build.stderr || build.stdout);
  for (const count of [0, 1, 2, 3, 4]) {
    const result = spawnSync(exe, ['paste', '123', '1', '456'], { input: 'GO\n', encoding: 'utf8', windowsHide: true, timeout: 5000, env: { ...process.env, SIMULATED_COUNT: String(count) } });
    assert.equal(result.status, count === 4 ? 0 : 6, `status para ${count} eventos`);
    const calls = result.stdout.split(/\r?\n/).filter(line => line.startsWith('CALL '));
    assert.equal(calls[0], 'CALL 17:0,86:0,86:2,17:2');
    if (count > 0 && count < 4) assert.equal(calls[1], count === 2 ? 'CALL 86:2,17:2' : 'CALL 17:2', `deve liberar teclas após ${count} eventos`);
    else assert.equal(calls.length, 1);
  }
  const wrongFocus = spawnSync(exe, ['paste', '123', '1', '456'], { input: 'GO\n', encoding: 'utf8', windowsHide: true, timeout: 5000, env: { ...process.env, SIMULATED_COUNT: '4', WRONG_FOCUS: '1' } });
  assert.equal(wrongFocus.status, 4, 'deve abortar se outra janela estiver em primeiro plano');
  assert.doesNotMatch(wrongFocus.stdout, /CALL /);
  const held = spawnSync(exe, ['paste', '123', '1', '456'], { input: 'GO\n', encoding: 'utf8', windowsHide: true, timeout: 5000, env: { ...process.env, SIMULATED_COUNT: '4', MODIFIER_HELD: '1' } });
  assert.equal(held.status, 5, 'deve abortar quando uma tecla modificadora permanecer pressionada');
  assert.doesNotMatch(held.stdout, /CALL /);
});
