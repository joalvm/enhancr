import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

/**
 * Test projects mirror the packages. `node` runs pure logic; `desktop-node`
 * runs the main-process services against a scripted backend; `desktop-dom`
 * mounts renderer components.
 */
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'contracts',
          include: ['packages/contracts/tests/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        esbuild: { jsx: 'automatic' },
        test: {
          name: 'ui',
          include: ['packages/ui/tests/**/*.test.{ts,tsx}'],
          environment: 'jsdom',
        },
      },
      {
        resolve: {
          alias: {
            '@contracts': resolve(import.meta.dirname, 'packages/contracts/src/index.ts'),
          },
        },
        test: {
          name: 'i18n',
          include: ['packages/i18n/tests/**/*.test.{ts,tsx}'],
          environment: 'jsdom',
        },
      },
      {
        resolve: {
          alias: {
            '@contracts': resolve(import.meta.dirname, 'packages/contracts/src/index.ts'),
            '@i18n': resolve(import.meta.dirname, 'packages/i18n/src/index.ts'),
          },
        },
        test: {
          name: 'prefs',
          include: ['packages/prefs/tests/**/*.test.{ts,tsx}'],
          environment: 'jsdom',
        },
      },
      {
        resolve: {
          alias: {
            '@contracts': resolve(import.meta.dirname, 'packages/contracts/src/index.ts'),
            '@i18n': resolve(import.meta.dirname, 'packages/i18n/src/index.ts'),
            '@ui': resolve(import.meta.dirname, 'packages/ui/src/index.ts'),
          },
        },
        test: {
          name: 'desktop-node',
          include: ['apps/desktop/tests/unit-node/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        // Same JSX runtime the renderer builds with (`react-jsx`): components carry no `React` in scope.
        esbuild: { jsx: 'automatic' },
        resolve: {
          alias: {
            '@contracts': resolve(import.meta.dirname, 'packages/contracts/src/index.ts'),
            '@i18n': resolve(import.meta.dirname, 'packages/i18n/src/index.ts'),
            '@ui': resolve(import.meta.dirname, 'packages/ui/src/index.ts'),
          },
        },
        test: {
          name: 'desktop-dom',
          include: ['apps/desktop/tests/unit-dom/**/*.test.{ts,tsx}'],
          environment: 'jsdom',
        },
      },
    ],
  },
});
