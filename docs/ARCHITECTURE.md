# Arquitectura

Tres capas y la app de escritorio encima; dependencias siempre hacia abajo o dentro de la misma
capa, sin ciclos (verificado por `dependency-cruiser` en TS e `import-linter` en Python). El
estándar completo vive en `skills/architecture/`.

## Capas y paquetes

| Capa       | Contenido                                                              | Ubicación                                              |
| ---------- | ---------------------------------------------------------------------- | ------------------------------------------------------ |
| Núcleo     | contratos zod, pipeline Python, engines TensorRT, protocolo JSONL      | `packages/contracts`, `backend/`                       |
| Plataforma | tokens y primitivas UI, preferencias/tema, i18n (`en`/`es`), main IPC  | `packages/ui`, `packages/prefs`, `packages/i18n`, `apps/desktop/src/main` |
| Superficie | cromo de ventana y features por dominio                                | `apps/desktop/src/renderer`                            |

## Seams entre procesos

Un solo paquete (`packages/contracts`) define los seams; ningún tipo se duplica:

```
renderer ──(IpcCommand/IpcEvent, zod)──► main ──(BackendRequest/BackendEvent, JSONL)──► python
        ◄────────── job:updated ──────        ◄──── job.progress / job.log / job.done ──
```

- `packages/contracts/src/ipc.ts` — único canal de comandos (`ipcMain.handle('command')`) validado
  en preload y main; eventos por un único canal `event` discriminado.
- `packages/contracts/src/backend-protocol.ts` — una línea JSON por mensaje; requests con `id`
  correlacionado, eventos sin `id`, con `jobId` o con `blockId`.
- Los esquemas zod son la fuente única de verdad: los tipos TS se derivan con `z.infer` y Python
  los refleja en `backend/src/pipeline/protocol.py`.

## Módulos profundos (interfaz pequeña, implementación grande)

| Módulo            | Interfaz                                   | Implementación que esconde                                               |
| ----------------- | ------------------------------------------ | ------------------------------------------------------------------------ |
| `PipelineClient`  | `call(cmd)`, `on('event')`, `start/stop`   | spawn, framing JSONL, correlación, timeout, reconexión                   |
| `JobStore`        | `create/cancel/remove/retry/list/pump`     | transiciones, persistencia atómica, dispatch serial, `powerSaveBlocker`  |
| `SettingsStore`   | `get/set`                                  | defaults zod, escritura atómica tmp+rename                               |
| `engines.builder` | `engine_path`, `build_engine`, `fit`       | `tensorrt_rtx`/`trtexec`, dynamic shapes (múltiplos de 64), escalera VRAM |
| `jobs.execute`    | `run(plan, channel, cancel)`               | preparación de engines, la cadena por tramos con un streaming `VSPipe → ffmpeg` cada uno (las pasadas entre modelos, en `ffv1` dentro de la carpeta temporal), muxing final |
| `jobs.block`      | `build_block(request)`, `run_block(plan, channel, cancel)` | el corte de un medio en bloques con contexto, el máster `ffv1` y su copia escritos del mismo pipe, la ficha escrita la última, la limpieza cuando el bloque no termina |

## Renderer por dominios

```
apps/desktop/src/renderer/
  index.html / main.tsx
  app/            raíz: App.tsx, ErrorBoundary, CrashScreen, event-pump
  bridge/         lo único que toca window.enhancr
  chrome/         barra de título y controles de ventana
  shell/          stores vanilla de zustand compartidos y helpers transversales
  media/          formato de datos de vídeo y URLs de media://
  styles/         hoja de estilos de la app (importa tokens de @ui)
  features/
    workspace/    barril index.ts, store de la cadena, lib/, inspector/, viewer/
    queue/        barril index.ts, cola persistente, filas y log
    models/       barril index.ts, catálogo de modelos y compilación de engines
    settings/     barril index.ts, apariencia (tema, densidad, idioma) y sistema
```

Las features no se importan entre sí: comparten estado por los stores de `shell/`, primitivas por
`@ui`, traducciones por `@i18n` y preferencias por `@prefs`. Toda lógica pura vive en `lib/` sin
React, probada en Node por `apps/desktop/tests/unit-node/`.

## Pipeline de vídeo (invariantes)

1. `LWLibavSource` lee el vídeo directo, sin caché (`cache=0`) — **ningún fotograma suelto va a
   disco**. A disco van dos cosas: lo que un modelo le pasa al siguiente (punto 4) y el material
   procesado del proyecto (punto 5).
2. `vstrt_rtx.dll` (vs-mlrt TensorRT, o `vsov.dll` OpenVINO como respaldo) infiere con relleno a
   múltiplo de 64 px, `num_streams` y tiling automático según techo de VRAM.
3. `SCDetect` marca cortes de escena para que RIFE no mezcle dos tomas distintas.
4. La cadena se corta donde está cada modelo (`render/legs.py`) y cada tramo corre en su propio
   `VSPipe -c y4m … - | ffmpeg -i pipe:0` — inferencia y codificación superpuestas, un solo modelo
   en la tarjeta a la vez. El último tramo escribe el archivo final —o, en un bloque, su máster y
   su copia del mismo pipe (punto 5)—. Los tramos que no son el último se guardan sin pérdida
   (`ffv1`, todo
   fotogramas clave, Matroska) en la carpeta temporal del trabajo; el siguiente lo lee con
   `LWLibavSource` (`steps.resume`) y la carpeta se borra al terminar. Su nombre lleva el id del
   proceso que la abrió (`jobs/workspaces.py`): si un backend muere y la deja, el que arranca
   después toma las carpetas de los procesos que ya no existen y respeta las de los vivos.
5. **El material procesado del proyecto son bloques** (`jobs/block.py`): unos segundos de un medio
   por la misma cadena, con dos fotogramas de contexto a cada lado que se recortan al escribir
   (`render/blocks.py`, espejo de `blocks.ts`). Cada bloque deja en la carpeta de su receta un
   máster `ffv1` (`block-<n>.mkv`), una copia H.264 8-bit 4:2:0 que el navegador reproduce
   (`block-<n>.copy.mkv`) y su ficha (`block-<n>.json`), escrita la última y de una vez: un bloque
   está hecho exactamente cuando su ficha existe. Un bloque y un trabajo de la cola comparten la
   tarjeta (`GpuClaim`): nunca la tienen a la vez. Lo que un bloque cuenta de su marcha va al log
   del backend; al cable solo llegan `block.progress` y `block.done`.
6. `ffmpeg` muxea audio, subtítulos y capítulos del original sin recodificarlos.

Reglas completas y presupuestos: `skills/performance/`.

## Backend Python

- `src` layout (`backend/src/pipeline`), stdlib pura, Python ≥ 3.11. Solo los módulos que corre el
  Python embebido de VSPipe (`render/chain.py`, `render/steps.py`, `render/upscale.py`,
  `render/inference.py`, `render/restore.py`, `render/faces.py`, `render/color.py`) importan
  `vapoursynth` o `numpy`.
- Loop JSONL en `__main__.py` y despacho de comandos en `app.py`.
- `render/plan.py` convierte un spec en un plan resuelto antes de pedir un solo fotograma;
  `render/chain.py` es la entrada de VSPipe que compone cada paso en orden.
- `engines/` compila y cachea engines TensorRT por GPU ajustando el techo a la VRAM disponible.
- `encode/` selecciona codificador hardware o software según el `ffmpeg` instalado y construye el
  plan de muxing.
- `models/catalog.py` expone los modelos curados y cualquier `.onnx` añadido por el usuario en la
  carpeta de modelos.
