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
  como dataclasses (`backend/src/pipeline/protocol.py`).

## Módulos profundos (interfaz pequeña, implementación grande)

| Módulo            | Interfaz                                    | Implementación que esconde                        |
| ----------------- | ------------------------------------------- | ------------------------------------------------- |
| `PipelineClient`  | `call(cmd)`, `on('event')`, `start/stop`    | spawn, framing JSONL, correlación, timeout, reconexión |
| `JobStore`        | `create/cancel/remove/retry/list/pump`      | transiciones, persistencia atómica, dispatch serial, powerSaveBlocker |
| `SettingsStore`   | `get/set`                                   | defaults zod, escritura atómica tmp+rename        |
| `engines.builder` | `engine_path`, `build_engine`, `is_cached`  | trtexec, dynamic shapes, tácticas, cache por GPU  |
| `jobs.runner`     | `run(spec, emit)`, `cancel(id)`             | scripts VapourSynth, engine resolution, stream y4m→ffmpeg, parseo de progreso |

## Renderer por dominios

```
src/renderer/src/
  app/            raíz: App.tsx (barra de título + Workspace + un diálogo), event-pump, messages.ts
  bridge/         lo único que toca window.enhancr
  chrome/         la barra de título
  components/ui/  primitivas sin texto propio (Button, Select, Field, Dialog…)
  shell/          stores vanilla de zustand compartidos: conexión, modelos, ajustes, sistema, ventana, overlay
  workspace/      el lugar de trabajo: store de la cadena, lib/ (lógica pura con tests), inspector/, viewer/
  queue/ models/ settings/   la cola y los dos diálogos
  media/ styles/  formato de datos de vídeo; tokens y estilos
```

Los dominios no se importan entre sí: comparten estado por los stores de `shell/` y
controles por `components/ui/`. `app/messages.ts` es el único sitio con texto de
interfaz. Toda decisión que se pueda probar vive en un `lib/` sin React, probada por
`tests/node/renderer`.

## Pipeline de video (lo que NO se puede romper)

1. `LWLibavSource` lee el video directo — **cero fotogramas a disco**.
2. `vstrt.dll` (vs-mlrt) infiere: fp16 (`RGBH`), `num_streams`, `tilesize` opcional.
3. Guarda VMAF + `FrameEval` lazy: frames casi idénticos reusan el resultado previo.
4. `SCDetect` evita interpolar cortes de escena.
5. `vspipe -c y4m … - | ffmpeg -i pipe:` — inferencia y encode superpuestos.
6. `mkvmerge` muxea audio/subs/adjuntos del original sin re-encode.

Reglas completas y presupuestos: skill `performance`.

## Backend python

- src layout (`backend/src/pipeline`), stdlib pura, python ≥3.11. Solo los módulos que
  corre el Python embebido de VSPipe (`render/inference.py`, `render/steps.py`) importan
  numpy y vapoursynth.
- Un loop JSONL en `__main__.py`; tabla de comandos en `handle()`.
- `render/plan.py` convierte un spec en plan de renderizado (rutas resueltas, requisitos
  comprobados) antes de pedir un fotograma; `render/chain.py` es la entrada de VSPipe y
  arma el clip: la fuente y cada paso en orden.
- `engines/` compila y cachea engines TensorRT por GPU; `jobs/` ejecuta un plan de
  principio a fin; `encode/` elige el encoder según lo que el ffmpeg de la máquina
  sabe escribir y hace el mux final.
- `models/catalog.py` lista los modelos curados y cualquier `.onnx` que el usuario
  deje en la carpeta de modelos; su categoría y factor se leen del nombre del archivo.
