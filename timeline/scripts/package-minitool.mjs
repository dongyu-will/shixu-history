import { execFileSync } from 'node:child_process';
import { copyFile, mkdtemp, readdir, rename, rm, stat } from 'node:fs/promises';
import { resolve } from 'node:path';

const dist = resolve('dist');
const bundle = resolve(dist, 'minitool');
const entryFiles = ['app.js', 'index.html', 'style.css'];
await copyFile('src/minitool/index.html', resolve(bundle, 'index.html'));

const outputFiles = (await readdir(bundle)).sort();
if (JSON.stringify(outputFiles) !== JSON.stringify(entryFiles)) {
  throw new Error(`Unexpected small-tool artifacts: ${outputFiles.join(', ')}`);
}

const temp = await mkdtemp(resolve(dist, '.minitool-'));
try {
  const archive = resolve(temp, 'shixu-minitool.zip');
  execFileSync('zip', ['-q', '-X', archive, ...entryFiles], { cwd: bundle });
  const { size } = await stat(archive);
  if (size > 10 * 1024 * 1024) throw new Error(`ZIP exceeds 10 MiB (${size} bytes)`);
  const destination = resolve(dist, 'shixu-minitool.zip');
  await rename(archive, destination);
  console.log(`${destination} (${size} bytes)`);
} finally {
  await rm(temp, { recursive: true, force: true });
}
