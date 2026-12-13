// Builds the Windows app with one command:
//   npm run dist:win        -> release/win-unpacked/Whiteboard.exe
//   npm run dist:portable   -> release/Whiteboard-<version>-portable.exe (single file)
// It builds the web app into dist/, copies it into desktop/dist, then wraps
// desktop/ in Electron with electron-builder.
import { rmSync, cpSync, existsSync, readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const run = (cmd) => execSync(cmd, { cwd: root, stdio: 'inherit' });

run('npm run build');

const out = join(root, 'desktop', 'dist');
rmSync(out, { recursive: true, force: true });
cpSync(join(root, 'dist'), out, { recursive: true });

if (!existsSync(join(out, 'index.html'))) {
  console.error('desktop/dist/index.html is missing - the web build did not finish');
  process.exit(1);
}

const target = process.argv.includes('--portable') ? 'portable' : 'dir';
run('npx electron-builder --win ' + target);

const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
console.log(
  target === 'portable'
    ? '\ndone: release/Whiteboard-' + version + '-portable.exe'
    : '\ndone: release/win-unpacked/Whiteboard.exe  (npm run dist:portable for one file)',
);
