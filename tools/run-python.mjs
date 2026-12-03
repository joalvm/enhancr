/**
 * Runs a binary inside `backend/.venv` with `cwd = backend`.
 * Usage: `node tools/run-python.mjs <tool> [...args]`
 */

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const BACKEND = join(ROOT, 'backend');

function resolveBin(name) {
  const win = join(BACKEND, '.venv/Scripts', `${name}.exe`);

  if (existsSync(win)) {
    return win;
  }

  return join(BACKEND, '.venv/bin', name);
}

const [tool, ...args] = process.argv.slice(2);

if (tool === undefined) {
  console.error('Usage: node tools/run-python.mjs <tool> [...args]');
  process.exit(1);
}

try {
  execFileSync(resolveBin(tool), args, { cwd: BACKEND, stdio: 'inherit' });
} catch (error) {
  const code = typeof error === 'object' && error !== null && 'status' in error ? error.status : 1;

  process.exit(typeof code === 'number' ? code : 1);
}
