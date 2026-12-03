import type { KnipConfig } from 'knip';

const config: KnipConfig = {
  workspaces: {
    '.': {
      entry: ['scripts/*.mjs', 'tools/**/*.mjs'],
    },
    'packages/contracts': {
      entry: ['tests/**/*.test.ts'],
    },
    'packages/ui': {
      entry: ['tests/**/*.test.{ts,tsx}'],
    },
    'packages/i18n': {
      entry: ['tests/**/*.test.{ts,tsx}'],
    },
    'packages/prefs': {
      entry: ['tests/**/*.test.{ts,tsx}'],
      paths: {
        '@i18n': ['../i18n/src/index.ts'],
      },
    },
    'apps/desktop': {
      entry: ['src/renderer/main.tsx', 'tests/**/*.test.{ts,tsx}'],
      ignoreDependencies: ['@enhancr/contracts', '@enhancr/i18n', '@enhancr/prefs'],
      paths: {
        '@contracts': ['../../packages/contracts/src/index.ts'],
        '@i18n': ['../../packages/i18n/src/index.ts'],
        '@prefs': ['../../packages/prefs/src/index.ts'],
        '@ui': ['../../packages/ui/src/index.ts'],
      },
    },
  },
};

export default config;
