# enhancr — instrucciones de proyecto

App de escritorio para mejora de video con IA (upscale, interpolación, restauración).
Monorepo pnpm: `apps/desktop` (Electron + React 19 + Tailwind 4), `packages/contracts`
(esquemas zod, fuente única de los seams), `backend` (python, VapourSynth + vs-mlrt),
`skills/` (estándares).

## Skills

Estándares agnósticos en `skills/`; `.claude/skills` y `.agents/skills` son enlaces que
crea `npm run skills:link`. Tabla completa de cuándo cargar cada una: `skills/README.md`.

| Skill              | Cargar cuando                                                |
| ------------------ | ------------------------------------------------------------ |
| `code-style`       | Escribir, revisar o refactorizar código TypeScript o Python  |
| `architecture`     | Crear o mover archivos, paquetes o capas; main, IPC, backend |
| `react-components` | Componentes, hooks, stores, selectores                       |
| `ui-design`        | Tokens, temas, densidad, layouts, estados visuales o foco    |
| `testing`          | Tests en Vitest, jsdom, pytest o Playwright                  |
| `performance`      | Renderer, main, IPC, progreso de jobs, pipeline de video     |
| `plan-writing`     | Escribir, partir o revisar planes con bloques `check`        |
| `plan-execution`   | Ejecutar una fase de un plan con la escalera de gates        |
| `git-workflow`     | Rama, commit o PR                                            |

## Stack y mandatos

- Node ≥22, pnpm. Linter y formateador TS/CSS: **Biome** (`pnpm lint`, `pnpm lint:ci`). No
  introducir ESLint ni Prettier.
- Calidad TS adicional: **dependency-cruiser** (fronteras), **knip** (código/deps muertos),
  **jscpd** (duplicación 0 % TS + Python) y guards propios en `tools/`.
- Calidad Python (`backend/`): **Ruff** (formato + lint con complejidad/args/sentencias),
  **Pyright** (`strict`), **pytest** con `filterwarnings = ["error"]` y cobertura en núcleo puro.
- TypeScript estricto (`@enhancr/tsconfig`): `strict`, `noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`, `verbatimModuleSyntax`.
- Todo seam entre procesos (`renderer ⇄ main ⇄ backend`) pasa por
  `packages/contracts`: esquema zod validado en los dos lados. Ningún tipo duplicado.
- Resolver proyectos del workspace con alias `@contracts` (ya configurado en
  `electron.vite.config.ts`). Añadir uno nuevo por carpeta solo si el bundler lo necesita.
- Electron siempre con `contextIsolation`, `sandbox`, sin `nodeIntegration`; el renderer
  no importa nada de node.
- A disco no van fotogramas sueltos: ni PNG ni caché. Van dos cosas y ninguna más. Lo que un
  modelo le pasa al siguiente (`ffv1` en la carpeta temporal del trabajo, borrada al terminar) y
  el material procesado del proyecto: sus bloques, con un máster `ffv1` y una copia H.264 para el
  navegador, en la carpeta del proyecto. La cadena corre por tramos, un modelo en la tarjeta a la
  vez; cada tramo es un streaming `vspipe → ffmpeg` (ver `skills/performance`).

## Comandos

```bash
pnpm dev          # app de escritorio en desarrollo
pnpm build        # build de todos los paquetes
pnpm check        # loop rápido sobre archivos tocados (Biome + Ruff + guards + tests)
pnpm verify       # gate completo TS + Python (lint, guards, design, depcruise, knip, jscpd, typecheck, tests, build)
pnpm test         # Vitest + pytest
pnpm typecheck    # tsc en todo el monorepo
pnpm lint         # biome check --write
pnpm lint:ci      # biome check
pnpm skills:link  # recrear enlaces de skills (por checkout/worktree)
```

## Backend python

- Python embebido/reproducible; paquete `pipeline` (en `backend/src/pipeline/`, src layout
  de packaging), protocolo JSONL por stdio (contrato en
  `packages/contracts/src/backend-protocol.ts`).
- El plan y el grafo de VapourSynth viven en `backend/src/pipeline/render/`.
- Solo los módulos ejecutados por VSPipe importan `vapoursynth` o `numpy`; el resto es stdlib.
- Ejecutar python siempre con `-I` cuando se lee del repo clonado de referencia.

## Git

Commits en español, Conventional Commits (`feat(desktop): …`), cuerpo con qué y por qué.
Reglas completas: skill `git-workflow`.
