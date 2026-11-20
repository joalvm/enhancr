# enhancr

App de escritorio para mejora de video con IA: **interpolación de frames**, **upscale**
y **restauración** — streaming completo, sin extraer fotogramas a disco, con engines
TensorRT cacheados por GPU. Fork moderno del pipeline que hizo famoso al enhancr
original ([investigación completa](../enhancr-src) — GPL-3.0 heredada).

## Estado

Fase 0 del roadmap — esqueleto completo y verificable:

- [x] Monorepo pnpm + TypeScript estricto + Biome
- [x] Contratos zod compartidos (renderer ⇄ main ⇄ backend)
- [x] Shell UI minimalista con design system de tokens (3 capas)
- [x] Cola persistente, backends TensorRT/NCNN/DirectML/PyTorch en UI
- [x] Backend python (`enhancr_pipeline`) con protocolo JSONL por stdio
- [x] Plantillas VapourSynth adaptadas del enhancr original (TRT upscale + RIFE)
- [ ] Pipelines ejecutables end-to-end (Fase 1: entorno python reproducible)
- [ ] Compilación/caché de engines TRT desde la UI (Fase 1)
- [ ] Preview HLS + realtime mpv (Fase 3)

## Estructura

```
apps/desktop          Electron 34 + React 19 + Tailwind 4 (electron-vite/Vite)
  src/main            proceso principal: ventana, IPC, cola, cliente del pipeline
  src/preload         puente tipado (contextBridge, sandbox)
  src/renderer        UI por features: queue, upscale, interpolate, restore, models, settings
packages/contracts    esquemas zod — fuente única de los seams entre procesos
backend               paquete python `enhancr_pipeline` (src layout)
  src/…/pipeline      plantillas VapourSynth + builder de engines TRT + encode/mux
skills                estándares agnósticos (arquitectura, estilo, rendimiento, git)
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
python -m enhancr_pipeline       # loop JSONL por stdio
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
