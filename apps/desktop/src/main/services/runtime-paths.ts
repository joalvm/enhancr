import fs from 'node:fs';
import path from 'node:path';
import type { AppSettings } from '@contracts';

export type RuntimePaths = {
  /** Root of bin/, plugins/, models/, engines/ — the backend's ENHANCR_HOME. */
  home: string | null;
  /** The interpreter that runs the backend package. */
  pythonEnv: string | null;
};

type Roots = {
  /** Where the app's own files live when it is packaged. */
  resources: string | null;
};

/**
 * Where the runtime is. Interface: `resolveRuntimePaths(settings, appRoot, roots)`.
 * Deep module: the user's override wins; otherwise the runtime that ships
 * next to the app, or the repository's own `runtime/` and backend venv while
 * developing — no machine's absolute path is ever written in a default.
 */
export function resolveRuntimePaths(
  settings: AppSettings,
  appRoot: string,
  roots: Roots,
): RuntimePaths {
  const bases = roots.resources === null ? [path.resolve(appRoot, '..', '..')] : [roots.resources];

  return {
    home: settings.paths.home ?? firstThatExists(bases.map((base) => path.join(base, 'runtime'))),
    pythonEnv:
      settings.paths.pythonEnv ??
      firstThatExists(
        bases.map((base) => path.join(base, 'backend', '.venv', 'Scripts', 'python.exe')),
      ),
  };
}

function firstThatExists(candidates: string[]): string | null {
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}
