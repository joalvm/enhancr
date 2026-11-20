# enhancr — instrucciones de proyecto

App de escritorio para mejora de video con IA (upscale, interpolación, restauración).
Monorepo pnpm: `apps/desktop` (Electron + React 19 + Tailwind 4), `packages/contracts`
(esquemas zod, fuente única de los seams), `backend` (python, VapourSynth + vs-mlrt),
`skills/` (estándares).

## Skills

Estándares agnósticos en `skills/`; `.claude/skills` y `.agents/skills` son enlaces que
crea `npm run skills:link`. Tabla completa de cuándo cargar cada una: `skills/README.md`.

| Skill              | Cargar cuando                                              |
| ------------------ | ---------------------------------------------------------- |
| `code-style`       | Escribir, revisar o refactorizar cualquier código          |
| `architecture`     | Crear o mover archivos, paquetes o capas; main, IPC, disco |
| `react-components` | Componentes, hooks, stores, selectores                     |
| `performance`      | Renderer, main, IPC, progreso de jobs, pipeline de video   |
| `git-workflow`     | Rama, commit o PR                                          |

## Stack y mandatos

- Node ≥22, pnpm. Linter y formateador: **Biome** (`pnpm lint`, `pnpm lint:ci`). No
  introducir ESLint ni Prettier.
- TypeScript estricto (`@enhancr/tsconfig`): `strict`, `noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`, `verbatimModuleSyntax`.
- Todo seam entre procesos (`renderer ⇄ main ⇄ backend`) pasa por
  `packages/contracts`: esquema zod validado en los dos lados. Ningún tipo duplicado.
- Resolver proyectos del workspace con alias `@contracts` (ya configurado en
  `electron.vite.config.ts`). Añadir uno nuevo por capeta solo si el bundler lo necesita.
- Electron siempre con `contextIsolation`, `sandbox`, sin `nodeIntegration`; el renderer
  no importa nada de node.
- El pipeline de video nunca extrae fotogramas a disco: streaming
  `vspipe → ffmpeg` + muxing final (ver `skills/performance`).

## Comandos

```bash
pnpm dev          # app de escritorio en desarrollo
pnpm build        # build de todos los paquetes
pnpm typecheck    # tsc en todo el monorepo
pnpm lint         # biome check --write
pnpm skills:link  # recrear enlaces de skills (por checkout/worktree)
```

## Backend python

- Python embebido/reproducible; paquete `enhancr_pipeline` (en `backend/src/`, src layout
  de packaging), protocolo JSONL por stdio (contrato en
  `packages/contracts/src/backend-protocol.ts`).
- Los scripts de VapourSynth son plantillas en `backend/src/enhancr_pipeline/pipeline/`.
- Ejecutar python siempre con `-I` cuando se lee del repo clonado de referencia.

## Git

Commits en español, Conventional Commits (`feat(desktop): …`), cuerpo con qué y por qué.
Reglas completas: skill `git-workflow`.
