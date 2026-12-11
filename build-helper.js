const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

if (process.platform === 'win32') {
  const nativeDir = path.join(__dirname, 'native');
  const source = path.join(nativeDir, 'MethaPromptHelper.cs');
  const output = path.join(nativeDir, 'MethaPromptHelper.exe');
  const manifest = path.join(nativeDir, 'MethaPromptHelper.build.json');
  const hash = data => crypto.createHash('sha256').update(data).digest('hex');
  const inputHash = hash(Buffer.concat([fs.readFileSync(source), fs.readFileSync(__filename)]));
  let current = false;
  try {
    const previous = JSON.parse(fs.readFileSync(manifest, 'utf8'));
    current = previous.inputHash === inputHash && previous.outputHash === hash(fs.readFileSync(output));
  } catch { /* Missing or invalid cache: compile the helper. */ }
  if (!current) {
    const framework = path.join(process.env.SystemRoot || 'C:\\Windows', 'Microsoft.NET');
    const compiler = ['Framework64', 'Framework'].map(dir => path.join(framework, dir, 'v4.0.30319', 'csc.exe')).find(fs.existsSync);
    if (!compiler) throw new Error('Compilador do .NET Framework não encontrado. Instale o .NET Framework 4.x.');
    const temp = path.join(nativeDir, `MethaPromptHelper.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp.exe`);
    try {
      execFileSync(compiler, ['/nologo', '/optimize+', '/target:exe', `/out:${temp}`, source], { stdio: 'inherit' });
      const outputHash = hash(fs.readFileSync(temp));
      try { fs.renameSync(temp, output); }
      catch (error) {
        if (['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw new Error('Não foi possível atualizar o auxiliar nativo. Encerre o MethaPrompt e tente novamente.');
        throw error;
      }
      fs.writeFileSync(manifest, JSON.stringify({ inputHash, outputHash }) + '\n');
    } finally {
      try { fs.unlinkSync(temp); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
  }
}
