import enCommon from './lang/en/common.json';
import enErrors from './lang/en/errors.json';
import enModels from './lang/en/models.json';
import enQueue from './lang/en/queue.json';
import enSettings from './lang/en/settings.json';
import enShell from './lang/en/shell.json';
import enWorkspace from './lang/en/workspace.json';
import esCommon from './lang/es/common.json';
import esErrors from './lang/es/errors.json';
import esModels from './lang/es/models.json';
import esQueue from './lang/es/queue.json';
import esSettings from './lang/es/settings.json';
import esShell from './lang/es/shell.json';
import esWorkspace from './lang/es/workspace.json';

export const NAMESPACES = [
  'common',
  'shell',
  'workspace',
  'queue',
  'models',
  'settings',
  'errors',
] as const;

export type Namespace = (typeof NAMESPACES)[number];
export type Locale = 'en' | 'es';

export const resources = {
  en: {
    common: enCommon,
    shell: enShell,
    workspace: enWorkspace,
    queue: enQueue,
    models: enModels,
    settings: enSettings,
    errors: enErrors,
  },
  es: {
    common: esCommon,
    shell: esShell,
    workspace: esWorkspace,
    queue: esQueue,
    models: esModels,
    settings: esSettings,
    errors: esErrors,
  },
} as const;
