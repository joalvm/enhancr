/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Circular dependencies break layered architecture and hide ownership.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-orphans',
      severity: 'error',
      comment: 'Every source module must be reachable from an entry point or barrel.',
      from: {
        orphan: true,
        pathNot: [
          '(^|/)\\.[^/]+\\.(js|cjs|mjs|ts|json)$',
          '\\.d\\.ts$',
          '(^|/)index\\.(ts|tsx)$',
          '(^|/)main\\.(ts|tsx)$',
          '\\.config\\.(js|cjs|mjs|ts)$',
          'tests/',
          'tools/',
          'scripts/',
        ],
      },
      to: {},
    },
    {
      name: 'contracts-is-pure-core',
      severity: 'error',
      comment: 'packages/contracts is pure schema code: no Electron, React, Node or apps.',
      from: { path: '^packages/contracts/src/' },
      to: { path: '^(apps/|electron|react)' },
    },
    {
      name: 'renderer-no-node-or-main',
      severity: 'error',
      comment: 'Renderer runs sandboxed without Node or Electron main/preload imports.',
      from: { path: '^apps/desktop/src/renderer/' },
      to: {
        path: '^(node:|electron$|apps/desktop/src/(main|preload)/)',
      },
    },
    {
      name: 'main-no-renderer',
      severity: 'error',
      comment: 'Main process never imports renderer code.',
      from: { path: '^apps/desktop/src/main/' },
      to: { path: '^apps/desktop/src/renderer/' },
    },
    {
      name: 'preload-no-main-or-renderer',
      severity: 'error',
      comment: 'Preload only touches Electron preload APIs and shared contracts.',
      from: { path: '^apps/desktop/src/preload/' },
      to: { path: '^apps/desktop/src/(main|renderer)/' },
    },
    {
      name: 'ui-package-knows-no-domain',
      severity: 'error',
      comment: 'packages/ui is a pure design system: no apps, Electron, contracts or prefs.',
      from: { path: '^packages/ui/src/' },
      to: { path: '^(apps/|electron|packages/(contracts|prefs)/)' },
    },
    {
      name: 'i18n-package-knows-no-app',
      severity: 'error',
      comment: 'packages/i18n depends only on contracts, i18next and React.',
      from: { path: '^packages/i18n/src/' },
      to: { path: '^(apps/|electron|packages/(ui|prefs)/)' },
    },
    {
      name: 'prefs-package-knows-no-app',
      severity: 'error',
      comment:
        'packages/prefs depends only on contracts, i18n and React, never on apps or Electron.',
      from: { path: '^packages/prefs/src/' },
      to: { path: '^(apps/|electron|packages/ui/)' },
    },
    {
      name: 'chrome-knows-no-feature',
      severity: 'error',
      comment: 'Window chrome never imports features directly.',
      from: { path: '^apps/desktop/src/renderer/chrome/' },
      to: {
        path: '^apps/desktop/src/renderer/features/',
      },
    },
    {
      name: 'features-do-not-import-features',
      severity: 'error',
      comment: 'Features communicate through shell stores and UI primitives, never directly.',
      from: { path: '^apps/desktop/src/renderer/features/([^/]+)/' },
      to: {
        path: '^apps/desktop/src/renderer/features/',
        pathNot: '^apps/desktop/src/renderer/features/$1/',
      },
    },
    {
      name: 'feature-imports-go-through-barrel',
      severity: 'error',
      comment: 'Outside a feature, import its public index.ts barrel rather than internals.',
      from: {
        path: '^apps/desktop/src/renderer/',
        pathNot: '^apps/desktop/src/renderer/features/',
      },
      to: {
        path: '^apps/desktop/src/renderer/features/[^/]+/(?!index\\.ts$).+',
      },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'apps/desktop/tsconfig.web.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
      mainFields: ['module', 'main', 'types'],
    },
    reporterOptions: {
      text: { highlightFocused: true },
    },
  },
};
