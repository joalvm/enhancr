# enhancr

App de escritorio para mejora de video con IA: **interpolación de frames**, **upscale**
y **restauración** — streaming completo, sin extraer fotogramas a disco, con engines
TensorRT cacheados por GPU. Fork moderno del pipeline que hizo famoso al enhancr
original ([investigación completa](../enhancr-src) — GPL-3.0 heredada).

## Estado

- [x] Monorepo pnpm + TypeScript estricto + Biome
- [x] Contratos zod compartidos (renderer ⇄ main ⇄ backend)
- [x] Lugar de trabajo único: visor + cadena de mejoras + Result, con design system de tokens (3 capas, ver `docs/DESIGN.md`)
- [x] Cola persistente, backends TensorRT/NCNN/DirectML/PyTorch en UI
- [x] Backend python (`pipeline`) con protocolo JSONL por stdio
- [x] Pipeline de restauración, upscale e interpolación ejecutable end-to-end desde la UI
- [x] Compilación/caché de engines TRT desde la UI (Models → Optimize)
- [ ] Preview HLS + realtime mpv

## Estructura

```
apps/desktop          Electron 34 + React 19 + Tailwind 4 (electron-vite/Vite)
  src/main            proceso principal: ventana, IPC, cola, cliente del pipeline
  src/preload         puente tipado (contextBridge, sandbox)
  src/renderer        UI por dominios: workspace (visor + cadena), queue, models, settings
packages/contracts    esquemas zod — fuente única de los seams entre procesos
backend               paquete python `pipeline` (src layout)
  src/…/pipeline      plan de render, engines TensorRT, encode/mux, catálogo de modelos
skills                estándares agnósticos (arquitectura, estilo, rendimiento, git)
docs                  DESIGN.md (sistema visual) y ARCHITECTURE.md
```

## Comandos

```bash
pnpm dev          # app en desarrollo (Electron + HMR)
pnpm build        # build de todos los paquetes
pnpm typecheck    # tsc en todo el monorepo
pnpm lint         # Biome check + fix
pnpm lint:ci      # Biome check sin escribir
pnpm skills:link  # enlaces de skills (.claude/skills, .agents/skills)

cd backend && pip install -e .   # backend como paquete
python -m pipeline       # loop JSONL por stdio
```

## Cómo funciona (el truco de velocidad, preservado)

1. **VapourSynth** decodifica el video en memoria a demanda (`LWLibavSource`).
2. **vs-mlrt** infiere con TensorRT (engine compilado para TU GPU, cacheado), fp16,
   N streams CUDA y tiling opcional.
3. `VSPipe` emite y4m por stdout → **ffmpeg codifica en paralelo** en el mismo pipe.
4. **mkvmerge** muxea audio/subs/fuentes del original sin re-encode.
5. Los frames casi duplicados **no se inferencian** (guarda VMAF + evaluación lazy).

## Licencia

GPL-3.0 — heredada del enhancr original (mafiosnik777), ver `LICENSE`. Los modelos
tienen licencias propias por repositorio (MIT/BSD/Apache).
