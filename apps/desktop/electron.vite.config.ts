import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, externalizeDepsPlugin } from 'electron-vite';

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: {
        '@contracts': resolve(__dirname, '../../packages/contracts/src'),
      },
    },
    build: {
      lib: {
        entry: 'src/main/index.ts',
      },
    },
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: {
        '@contracts': resolve(__dirname, '../../packages/contracts/src'),
      },
    },
    build: {
      lib: {
        entry: 'src/preload/index.ts',
      },
      rollupOptions: {
        output: {
          // Sandboxed renderers only load CommonJS preloads — and with
          // "type": "module" the default output would be ESM (.mjs), which
          // the sandbox silently refuses. Emit CJS with an explicit .cjs
          // extension so Node still treats it as CommonJS.
          format: 'cjs',
          entryFileNames: '[name].cjs',
        },
      },
    },
  },
  renderer: {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@contracts': resolve(__dirname, '../../packages/contracts/src'),
        '@i18n': resolve(__dirname, '../../packages/i18n/src'),
        '@prefs': resolve(__dirname, '../../packages/prefs/src'),
        '@ui/styles': resolve(__dirname, '../../packages/ui/src/styles/index.css'),
        '@ui': resolve(__dirname, '../../packages/ui/src'),
        '@': resolve(__dirname, 'src/renderer'),
      },
    },
    build: {
      rollupOptions: {
        input: resolve(__dirname, 'src/renderer/index.html'),
      },
    },
  },
});
