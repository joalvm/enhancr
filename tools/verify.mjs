/**
 * Ordered full-repo verification gate with heartbeat logging across TS and Python.
 * Usage: `pnpm verify`, `pnpm verify:checks`, `pnpm verify:tests-build`.
 */

import { spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';

const CHECKS = [
  'lint:ci',
  'py:format:check',
  'py:lint',
  'py:typecheck',
  'py:boundaries',
  'guards',
  'design',
  'plans',
  'depcruise',
  'unused',
  'duplicates',
  'typecheck',
];

const TESTS_BUILD = ['test', 'build'];
const SCOPES = { all: [...CHECKS, ...TESTS_BUILD], checks: CHECKS, 'tests-build': TESTS_BUILD };

function elapsed(started) {
  return `${((performance.now() - started) / 1_000).toFixed(1)}s`;
}

function runStep(pnpmPath, script) {
  return new Promise((resolveExit, reject) => {
    const started = performance.now();
    const isJs = /\.(?:cjs|mjs|js)$/.test(pnpmPath);
    const command = isJs ? process.execPath : pnpmPath;
    const args = isJs ? [pnpmPath, 'run', script] : ['run', script];

    console.log(`[verify] start ${script}`);

    const heartbeat = setInterval(() => {
      console.log(`[verify] running ${script} (${elapsed(started)})`);
    }, 15_000);

    const child = spawn(command, args, {
      cwd: process.cwd(),
      stdio: 'inherit',
    });

    child.once('error', (error) => {
      clearInterval(heartbeat);
      reject(error);
    });

    child.once('close', (code) => {
      clearInterval(heartbeat);
      const exitCode = code ?? 1;
      const status = exitCode === 0 ? 'done' : `failed (exit ${String(exitCode)})`;

      console.log(`[verify] ${status} ${script} (${elapsed(started)})`);
      resolveExit(exitCode);
    });
  });
}

async function main() {
  const pnpmPath = process.env.npm_execpath;

  if (pnpmPath === undefined) {
    throw new Error(
      'Run verification with pnpm verify, pnpm verify:checks or pnpm verify:tests-build.',
    );
  }

  const scope = process.argv[2] ?? 'all';
  const steps = SCOPES[scope];

  if (steps === undefined) {
    throw new Error(`Unknown verify scope: ${scope}`);
  }

  for (const script of steps) {
    const code = await runStep(pnpmPath, script);

    if (code !== 0) {
      process.exitCode = code;
      return;
    }
  }
}

try {
  await main();
} catch (error) {
  console.error(String(error));
  process.exitCode = 1;
}
