# Arquitectura

Tres capas y las apps encima; dependencias hacia abajo o dentro de la misma capa,
sin ciclos. El lenguaje (módulo, interfaz, seam, adapter) es el de la skill
`architecture`; el estándar completo vive ahí.

## Capas

| Capa       | Contenido                                                | Ubicación                        |
| ---------- | -------------------------------------------------------- | -------------------------------- |
| Núcleo     | contratos, dominio de jobs, pipeline, engines, protocolo | `packages/contracts`, `backend/` |
| Plataforma | ventana, cola, cliente del pipeline, persistencia        | `apps/desktop/src/main`          |
| Superficie | primitivas UI → cromo → features                         | `apps/desktop/src/renderer`      |

## Seams entre procesos

Un solo paquete define los tres seams; ningún tipo se duplica:

```
renderer ──(IpcCommand/IpcEvent, zod)──► main ──(BackendRequest/BackendEvent, JSONL)──► python
        ◄────────── job:updated ──────        ◄──── job.progress / job.log / job.done ──
```

- `packages/contracts/src/ipc.ts` — el único canal de comandos (`ipcMain.handle('command')`)
  validado en preload y main; eventos por un único canal `event` discriminado.
- `packages/contracts/src/backend-protocol.ts` — una línea JSON por mensaje; requests con
  `id` correlacionado, eventos sin id con `jobId`.
- Los esquemas son autoritativos: los tipos se derivan con `z.infer`, python los refleja
  como dataclasses (`backend/src/enhancr_pipeline/protocol.py`).

## Módulos profundos (interfaz pequeña, implementación grande)

| Módulo            | Interfaz                                    | Implementación que esconde                        |
| ----------------- | ------------------------------------------- | ------------------------------------------------- |
| `PipelineClient`  | `call(cmd)`, `on('event')`, `start/stop`    | spawn, framing JSONL, correlación, timeout, reconexión |
| `JobStore`        | `create/cancel/remove/retry/list/pump`      | transiciones, persistencia atómica, dispatch serial, powerSaveBlocker |
| `SettingsStore`   | `get/set`                                   | defaults zod, escritura atómica tmp+rename        |
| `engines.builder` | `engine_path`, `build_engine`, `is_cached`  | trtexec, dynamic shapes, tácticas, cache por GPU  |
| `jobs.runner`     | `run(spec, emit)`, `cancel(id)`             | scripts VapourSynth, engine resolution, stream y4m→ffmpeg, parseo de progreso |

## Renderer por features

```
src/renderer/src/
  app/            raíz: App.tsx compone cromo + features (tabla tipada de vistas)
  runtime/        módulos por tema: bridge, eventos, stores (nav, jobs, settings, system)
  components/     primitivas ui/ + cromo (TitleBar, Sidebar, StatusBar)
  features/<f>/   slice: index.ts (barril) + vista + componentes propios
```

Las features no se importan entre sí: hablan por stores del `runtime/`. La app importa
la feature por su `index.ts`.

## Pipeline de video (lo que NO se puede romper)

1. `LWLibavSource` lee el video directo — **cero fotogramas a disco**.
2. `vstrt.dll` (vs-mlrt) infiere: fp16 (`RGBH`), `num_streams`, `tilesize` opcional.
3. Guarda VMAF + `FrameEval` lazy: frames casi idénticos reusan el resultado previo.
4. `SCDetect` evita interpolar cortes de escena.
5. `vspipe -c y4m … - | ffmpeg -i pipe:` — inferencia y encode superpuestos.
6. `mkvmerge` muxea audio/subs/adjuntos del original sin re-encode.

Reglas completas y presupuestos: skill `performance`.

## Backend python

- src layout (`backend/src/enhancr_pipeline`), stdlib pura, python ≥3.11.
- Un loop JSONL en `__main__.py`; tabla de comandos en `handle()`.
- Plantillas de script VapourSynth en `pipeline/{upscale,interpolate}/trt.py` — heredadas
  del enhancr original y adaptadas (config JSON, fp16, streams, tiling, VMAF, SCDetect).
