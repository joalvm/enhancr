import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

/**
 * Test projects mirror the packages. `node` runs pure logic; `desktop-node`
 * runs the main-process services against a scripted backend.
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
        resolve: {
          alias: { '@contracts': resolve(import.meta.dirname, 'packages/contracts/src/index.ts') },
        },
        test: {
          name: 'desktop-node',
          include: ['apps/desktop/tests/node/**/*.test.ts'],
          environment: 'node',
        },
      },
    ],
  },
});
