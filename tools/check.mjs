/**
 * Fast inner-loop gate over changed or explicitly named files (TS + Python).
 * Usage: `pnpm check -- <path>...` or `pnpm check` (uses git status).
 */

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const TS_EXT = /\.(?:ts|tsx|css|mjs|cjs|json)$/;
const PY_EXT = /\.py$/;

function pythonBin(name) {
  const win = join(ROOT, 'backend/.venv/Scripts', `${name}.exe`);

  if (existsSync(win)) {
    return win;
  }

  return join(ROOT, 'backend/.venv/bin', name);
}

function changedFiles() {
  const status = execFileSync('git', ['status', '--porcelain=v1'], { encoding: 'utf8' });

  return status
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => line.slice(3).trim())
    .filter((file) => existsSync(join(ROOT, file)));
}

function runCommand(cmd, args, cwd = ROOT) {
  execFileSync(cmd, args, { cwd, stdio: 'inherit' });
}

function runNode(args) {
  runCommand(process.execPath, args);
}

function run() {
  const named = process.argv.slice(2);
  const files = named.length > 0 ? named : changedFiles();
  const tsFiles = files.filter((file) => TS_EXT.test(file) && !file.startsWith('backend/'));
  const pyFiles = files.filter((file) => PY_EXT.test(file) && file.startsWith('backend/'));

  if (tsFiles.length === 0 && pyFiles.length === 0) {
    console.log('check: no TS or Python files to check.');
    return;
  }

  console.log(
    `check: ${String(tsFiles.length)} TS file(s), ${String(pyFiles.length)} Python file(s).`,
  );

  if (tsFiles.length > 0) {
    runNode(['node_modules/@biomejs/biome/bin/biome', 'check', '--write', ...tsFiles]);
    runNode(['tools/design/check-design.mjs']);
  }

  if (pyFiles.length > 0) {
    const relPy = pyFiles.map((file) => file.replace(/^backend\//, ''));

    runCommand(pythonBin('ruff'), ['format', ...relPy], join(ROOT, 'backend'));
    runCommand(pythonBin('ruff'), ['check', '--fix', ...relPy], join(ROOT, 'backend'));
    runCommand(pythonBin('pyright'), relPy, join(ROOT, 'backend'));
  }

  runNode(['tools/guards/check-guards.mjs']);
  console.log('check: loop is clean. Run `pnpm verify` before closing.');
}

run();
