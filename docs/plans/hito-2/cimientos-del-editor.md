# Cimientos del editor: proyecto, material procesado y composición

## Dolor de hoy

enhancr procesa un vídeo entero por trabajo. `jobSpecSchema` (`packages/contracts/src/job.ts:168`)
lleva un `inputPath` y una cadena, y nada más existe: no hay proyecto guardable, ni clips, ni
lienzo. El motor solo sabe hacer una cosa de punta a punta: `jobs/execute.py` renderiza el vídeo
completo tramo a tramo y `encode/mux.py:82-92` copia el audio del original tal cual. Un corte, un
reencuadre o cambiar la relación de aspecto obligan a otro programa.

## Ganancia

Sin tocar la interfaz, la app gana la espalda que el editor necesita:

- un **proyecto**: medios, lienzo, una pista de vídeo con clips (tramo de origen y encuadre),
  mejoras y salida;
- **material procesado por bloques**: unos segundos de un medio pasan por toda la cadena con
  contexto y quedan en la carpeta del proyecto, con un máster sin pérdida y una copia que el
  navegador reproduce;
- **composición**: unir los tramos, encuadrarlos en el lienzo y cortar el audio, en una sola
  codificación;
- un **planificador de la GPU** en main que procesa los bloques que faltan y después exporta.

## Decisiones

- **Bloque**: un tramo de un medio, de tamaño creciente (2, 4, 8, 16 y 30 s). El primer resultado
  llega pronto y los cambios de fuente al reproducir son raros. Cada bloque se renderiza con
  contexto —dos fotogramas antes y después— y se recorta: los modelos temporales necesitan vecinos.
- **El bloque pertenece al medio y a la receta**, no al clip. Recortar, dividir o reordenar no
  reprocesa nada; solo un cambio en la cadena, o un tramo nunca visto.
- **Dos archivos por bloque, de una misma pasada de GPU**: el máster en `ffv1`, para exportar con
  una sola generación de compresión, y una copia en H.264, porque el navegador no reproduce `ffv1`.
- **El encuadre va después de la cadena**: mover zoom o posición no reprocesa.
- **Una sola pista, magnética**: sin huecos; la posición de cada clip sale de su orden y su
  duración. El contrato la guarda como lista para que audio, efectos y texto entren sin reescribirla.
- **Solo cadencia constante**, y el sondeo la entrega como fracción exacta.
- **Audio decodificado, cortado en el borde de cada clip, unido y codificado una sola vez.**
  Subtítulos, capítulos y adjuntos no viajan: el registro lo dice.
- **El material vive en el proyecto**: `Documents/enhancr/projects/<id>/processed/`. Se borra con
  él. Esto cambia un mandato del repo («ni PNG ni caché»): la fase 3 lo reescribe donde está escrito.

## Fuera

- Toda la interfaz: `pantalla-del-editor` y `procesado-visible`.
- Qué se procesa primero: el renderer decide la lista; aquí main solo la ejecuta.
- Varias pistas, audio con IA, texto y efectos.
- Unir medios de distinto tamaño o cadencia: el backend lo rechaza con el motivo.

## Librerías antes que código

| Pieza               | Candidata | Versión | Licencia | Publicada | Decisión | Motivo                                                                                            |
| ------------------- | --------- | ------- | -------- | --------- | -------- | ------------------------------------------------------------------------------------------------- |
| Guardar proyectos   | —         | —       | —        | —         | no entra | Escritura atómica como `services/settings.ts:55-62`, pero con `fs/promises`, como manda `skills/performance`: en eso el de hoy es síncrono y no se copia. |
| Manifiesto de bloques | —       | —       | —        | —         | no entra | Una ficha JSON por bloque, escrita la última: el bloque está hecho cuando ella existe.           |
| Hash de la receta   | —         | —       | —        | —         | no entra | Web Crypto del runtime; lo usa el renderer en `procesado-visible`.                                |
| Códec de la copia   | ffmpeg    | ya está | —        | —         | ya está | `h264_nvenc` si la sonda lo acepta y si no `libx264`, elegidos por `jobs/encoder_select.py`.      |

## Dónde vive cada pieza

- Lo que cruza procesos, en `packages/contracts`: el proyecto (`project.ts`), el pedido de bloque
  (`processing.ts`), el de exportación (`export.ts`) y tres cuentas que main, renderer y Python
  necesitan igual: `playhead.ts` (de fotograma de la línea de tiempo a fotograma de origen),
  `blocks.ts` (cómo se parte un medio) y `framing.ts` (dónde cae un clip en el lienzo). Sus casos
  fijos viven en `packages/contracts/tests/fixtures/timeline-cases.json` y Python los ejecuta en
  sus propios tests: una definición, dos lenguajes, la misma prueba.
- En main: `services/projects*.ts` para el disco; `services/processing*.ts` y `services/export.ts`
  para el orden de la GPU.
- En el backend: lo puro en `render/blocks.py` y `render/timeline.py`; lo que corre dentro de
  VSPipe en `render/framing.py` y `render/canvas.py`; la orquestación en `jobs/block.py`,
  `jobs/compose.py` y `jobs/export.py`; el audio en `encode/cut.py`.

## Criterios de entrada

- `ProjectStore` y el planificador nacen con su llamador en `pantalla-del-editor` y
  `exportar-y-proyectos`; hasta entonces solo los tests los ejercitan.
- Los módulos de Python nuevos entran porque `jobs/execute.py` no cabe el bloque y la exportación
  sin pasarse del techo de 200 líneas.

## Fases

### [x] Fase 1: el contrato del proyecto

**Objetivo.** Existe `projectSchema`: medios, lienzo (tamaño y cadencia exacta), una pista de vídeo
con clips y salida. Tres funciones puras dicen lo mismo en TypeScript y en Python: a qué clip y a
qué fotograma de origen corresponde cada fotograma de la línea de tiempo, cómo se parte un medio en
bloques y dónde cae un clip sobre el lienzo. Sus casos fijos quedan escritos.

**Cambios.**

- `packages/contracts/src/media.ts`: `fpsNum` y `fpsDen` (enteros o nulo) en `videoProbeSchema`.
- `packages/contracts/src/project.ts` (nuevo): `ASPECT_RATIOS`, `canvasSchema`, `mediaItemSchema`,
  `framingSchema` (`zoom`, `x`, `y`: 1 ajusta el clip dentro del lienzo), `clipSchema`
  (`mediaId`, `sourceStart` incluido, `sourceEnd` excluido, `framing`), `trackSchema`
  (`kind: 'video'`), `projectSchema` (`steps` puede ir vacío: solo cortar) y
  `projectSummarySchema` para la lista de proyectos.
- `packages/contracts/src/playhead.ts` (nuevo): `clipStarts`, `atFrame`.
- `packages/contracts/src/blocks.ts` (nuevo): `BLOCK_SECONDS`, `HANDLE_FRAMES = 2`, `blockLayout`,
  `blocksBetween`.
- `packages/contracts/src/framing.ts` (nuevo): `framed` (rectángulo en píxeles del lienzo) y
  `visibleRect` (la parte que se ve, en enteros).
- `packages/contracts/src/index.ts`: exporta las cuatro piezas nuevas.
- `packages/contracts/tests/project.test.ts`, `playhead.test.ts`, `blocks.test.ts`,
  `framing.test.ts` y `tests/fixtures/timeline-cases.json` (nuevos).
- `backend/src/pipeline/system/probe.py`: `_rate` deja de redondear a tres decimales para lo nuevo;
  `describe` entrega `fpsNum` y `fpsDen` desde `r_frame_rate`. `backend/tests/system/test_probe.py`.

**No hacer.** No tocar `jobSpecSchema`: la cola vieja lo sigue usando hasta `exportar-y-proyectos`.

**Cierre.** `pnpm verify`.

```check
file packages/contracts/src/project.ts
file packages/contracts/tests/project.test.ts
file packages/contracts/src/playhead.ts
tested packages/contracts/src/playhead.ts
file packages/contracts/tests/playhead.test.ts
file packages/contracts/src/blocks.ts
file packages/contracts/tests/blocks.test.ts
file packages/contracts/src/framing.ts
file packages/contracts/tests/framing.test.ts
file packages/contracts/tests/fixtures/timeline-cases.json
contains packages/contracts/src/index.ts "project.js"
contains backend/src/pipeline/system/probe.py "fpsDen"
```

### [x] Fase 2: los proyectos viven en disco

**Objetivo.** main crea, guarda, lista, abre y borra proyectos en `Documents/enhancr/projects`,
con escritura atómica, por cinco comandos IPC.

**Cambios.**

- `packages/contracts/src/settings.ts`: `paths.projectsDir` (nulo: la carpeta por defecto).
- `apps/desktop/src/main/services/projects-folder.ts` (nuevo): `defaultProjectsDir`,
  `projectDir` y `projectFile`; el id se valida por segmento, sin separadores ni `..`.
- `apps/desktop/src/main/services/projects.ts` (nuevo): `ProjectStore` con `create`, `open`,
  `save`, `list` y `remove`; `list` salta los proyectos corruptos.
- `packages/contracts/src/ipc.ts`: `project:create`, `project:open`, `project:save`,
  `project:list`, `project:delete`.
- `apps/desktop/src/main/ipc-projects.ts` (nuevo): `runProjectCommand`; `ipc-deps.ts` lleva
  `projects`; `ipc.ts` enruta `project:*`.
- `apps/desktop/src/main/index.ts`: construye el almacén y lo pasa a `registerIpc`.
- `apps/desktop/tests/unit-node/services/projects.test.ts` e `ipc-projects.test.ts` (nuevos), con
  carpetas temporales de verdad.

**No hacer.** No guardar nada en `%APPDATA%`: el proyecto es del usuario y se ve en su carpeta.

**Cierre.** `pnpm verify`.

```check
file apps/desktop/src/main/services/projects.ts
file apps/desktop/src/main/services/projects-folder.ts
file apps/desktop/src/main/ipc-projects.ts
file apps/desktop/tests/unit-node/services/projects.test.ts
contains packages/contracts/src/ipc.ts "project:create"
contains packages/contracts/src/settings.ts "projectsDir"
contains apps/desktop/src/main/ipc-deps.ts "projects"
```

### [x] Fase 3: un bloque procesado

**Objetivo.** `blocks.process` recibe un medio, un índice de bloque y la cadena; renderiza el tramo
con contexto a través de los tramos actuales (`render/legs.py`), recorta el contexto y deja en la
carpeta de la receta `block-<n>.mkv` (máster `ffv1`), `block-<n>.copy.mkv` (H.264) y
`block-<n>.json`, escrita la última. Cancelar no deja ficha.

**Cambios.**

- `packages/contracts/src/processing.ts` (nuevo): `blockRequestSchema` (id, origen, fotogramas y
  cadencia del medio, índice, `steps`, `recipe`, `folder`) y `blockDoneSchema`.
- `packages/contracts/src/backend-protocol.ts`: comando `blocks.process` y eventos `block.progress`
  y `block.done`.
- `backend/src/pipeline/protocol.py`: `BlockProgress` y `BlockDone`, con su codificación.
- `backend/src/pipeline/render/blocks.py` (nuevo, puro): `layout` y `range_of`, espejo de
  `blocks.ts`; el rango devuelto trae el contexto real que cupo a cada lado.
- `backend/src/pipeline/jobs/stream.py`: `RenderContext` lleva `copy` y `trim`; el último tramo
  escribe máster y copia del mismo pipe y recorta con el filtro `trim` de ffmpeg.
- `backend/src/pipeline/jobs/pipe_run.py` y `jobs/render_check.py`: la comprobación de fin cubre
  los dos archivos.
- `backend/src/pipeline/jobs/block.py` (nuevo): `run_block`; la ficha se escribe al final, atómica.
- `backend/src/pipeline/jobs/service.py`, `app.py` y `__main__.py`: despachan `blocks.process` con
  la misma exclusión de GPU que `job.run`.
- Mandatos al día, en el mismo commit: `AGENTS.md` (el mandato del pipeline),
  `docs/ARCHITECTURE.md` (invariantes 1 y 4), `skills/performance/SKILL.md` y
  `skills/architecture/references/python-backend.md`. Regla nueva: a disco van solo el paso entre
  modelos y el material procesado del proyecto.
- `backend/tests/render/test_blocks.py` (los casos fijos) y `backend/tests/jobs/test_block.py`.

**No hacer.** No decidir qué bloque va primero ni leer la ficha desde main: eso es la fase 5.

**Cierre.** `pnpm verify` y `pnpm py:test:gpu`. A mano, con un clip sintético y un `blocks.process`
por stdio: quedan los tres archivos y la ficha es la última en aparecer.

```check
file packages/contracts/src/processing.ts
contains packages/contracts/src/backend-protocol.ts "blocks.process"
file backend/src/pipeline/jobs/block.py
file backend/src/pipeline/render/blocks.py
file backend/tests/jobs/test_block.py
contains backend/src/pipeline/jobs/stream.py "copy"
# contains AGENTS.md "material procesado" — ese archivo es local y no se versiona
absent skills/performance/SKILL.md "ni PNG ni caché"
```

### [x] Fase 4: componer la línea de tiempo y cortar el audio

**Objetivo.** `export.run` recibe una foto del proyecto y escribe el archivo: por cada clip toma su
tramo del máster procesado —o del original si no hay mejoras—, lo encuadra en el lienzo, une los
clips y codifica una vez. El audio se corta en cada borde de clip y se codifica una sola vez.
Python ejecuta los mismos casos fijos que TypeScript.

**Cambios.**

- `packages/contracts/src/export.ts` (nuevo): `exportRequestSchema` (id, `project` y, por medio,
  la carpeta de su material procesado).
- `packages/contracts/src/backend-protocol.ts`: comandos `export.run` y `export.cancel`, y los
  eventos `export.stage`, `export.progress`, `export.log` y `export.done`.
- `backend/src/pipeline/render/timeline.py` (nuevo, puro): espejo de `playhead.ts`, `blocks.ts` y
  `framing.ts`, y la lista de tramos de archivo que cada clip necesita.
- `backend/src/pipeline/render/framing.py` (nuevo, corre en VSPipe): `place`, que recorta lo
  visible, escala y pinta sobre un lienzo en negro.
- `backend/src/pipeline/render/canvas.py` (nuevo, entrada de VSPipe): compone los clips y los une.
- `backend/src/pipeline/jobs/pipe_run.py`: `PipeRun` lleva el script que corre, no solo `chain.py`.
- `backend/src/pipeline/jobs/compose.py` y `jobs/export.py` (nuevos): el render a `.part.mkv`, el
  audio, el nombre final y la limpieza al cancelar, con las reglas de `jobs/execute.py`.
- `backend/src/pipeline/encode/cut.py` (nuevo, puro): el grafo de audio (`atrim` por clip,
  silencio para el clip cuyo medio no tiene sonido, `concat`) y el códec.
- `backend/src/pipeline/jobs/service.py`, `app.py` y `__main__.py`: despachan `export.run`.
- `backend/tests/render/test_timeline.py` (casos fijos), `tests/encode/test_cut.py` y
  `tests/jobs/test_export.py`.

**No hacer.** No procesar bloques dentro de la exportación: si falta uno, falla con `not-found` y
nombra cuál. No copiar subtítulos ni capítulos.

**Cierre.** `pnpm verify` y `pnpm py:test:gpu`. Con dos clips de un clip sintético: el archivo dura
la suma exacta de fotogramas y el sonido va en su sitio en el corte.

```check
file backend/src/pipeline/render/timeline.py
file backend/tests/render/test_timeline.py
contains backend/tests/support/cases.py "timeline-cases.json"
contains backend/pyproject.toml "pipeline.render.timeline"
file backend/src/pipeline/render/framing.py
file backend/src/pipeline/render/canvas.py
file backend/src/pipeline/jobs/compose.py
file backend/src/pipeline/jobs/export.py
file backend/src/pipeline/encode/cut.py
file backend/tests/encode/test_cut.py
file backend/tests/jobs/test_export.py
contains packages/contracts/src/backend-protocol.ts "export.run"
```

### [x] Fase 5: el planificador de la GPU

**Objetivo.** main recibe la lista de bloques que el proyecto necesita, tira los que ya tienen
ficha en disco y procesa el resto de uno en uno. Si el backend responde `busy` —la cola vieja o una
preparación de motor tienen la GPU—, reintenta cada dos segundos (`BUSY_RETRY_MS = 2000`): no depende
de cómo se llame el aviso del otro. El estado llega al renderer en instantáneas pequeñas.

**Cambios.**

- `packages/contracts/src/recipe.ts` (nuevo): `canonicalSteps` y `recipeId` (huella digital de los
  pasos, con Web Crypto): una receta por medio y por cadena.
- `packages/contracts/src/processing.ts`: `blockWantedSchema`, `processingTargetSchema` y
  `processingStateSchema` (pendientes, hechos, activo, progreso).
- `packages/contracts/src/ipc.ts`: `processing:setTarget`, `processing:stop`,
  `processing:inventory` y el evento `processing:state`.
- `apps/desktop/src/main/services/processing-order.ts` (nuevo, puro): qué unidades faltan, cómo se
  cuenta y qué bloques pide un proyecto entero.
- `apps/desktop/src/main/services/processing.ts` (nuevo): `ProcessingScheduler` (`setTarget`,
  `stop`, `inventory`, `state`).
- `apps/desktop/src/main/ipc-processing.ts` (nuevo); `ipc-deps.ts` e `ipc.ts` lo enchufan.
- `apps/desktop/tests/unit-node/services/processing.test.ts`, con el doble
  `support/scripted-backend.ts`.

**No hacer.** No ordenar por el cabezal: la lista ya llega ordenada. No borrar material.

**Cierre.** `pnpm verify`.

```check
file packages/contracts/src/recipe.ts
file apps/desktop/src/main/services/processing.ts
file apps/desktop/src/main/services/processing-order.ts
tested apps/desktop/src/main/services/processing-order.ts
file apps/desktop/src/main/ipc-processing.ts
file apps/desktop/tests/unit-node/services/processing.test.ts
contains packages/contracts/src/ipc.ts "processing:setTarget"
```

### [x] Fase 6: exportar desde main

**Objetivo.** `export:start` deduce del proyecto los bloques que necesita, los encola delante de la
exportación, le pasa al backend su foto y emite su avance: no depende de que el renderer haya pedido
procesar nada. `export:cancel` lo detiene y el archivo a medias desaparece. «Al terminar» vuelve a
servir: nada, cerrar, suspender o apagar.

**Cambios.**

- `packages/contracts/src/export.ts`: `exportStateSchema` (estado, etapa, bloques hechos y totales,
  salida).
- `packages/contracts/src/ipc.ts`: `export:start`, `export:cancel`, `export:setWhenDone` y el evento
  `export:state`.
- `apps/desktop/src/main/services/export.ts` (nuevo): una exportación a la vez; al terminar sin
  trabajo en marcha aplica «Al terminar».
- `apps/desktop/src/main/services/processing.ts`: la unidad de exportación entra en la misma fila.
- `apps/desktop/src/main/services/when-done.ts`: se nombra igual, sin la cola.
- `apps/desktop/src/main/ipc-export.ts` (nuevo); `ipc-deps.ts`, `ipc.ts` e `index.ts` lo enchufan.
- `apps/desktop/tests/unit-node/services/export.test.ts`.

**No hacer.** No bloquear el editor ni diálogo: llegan con `exportar-y-proyectos`.

**Cierre.** `pnpm verify`.

```check
file apps/desktop/src/main/services/export.ts
file apps/desktop/src/main/ipc-export.ts
file apps/desktop/tests/unit-node/services/export.test.ts
contains packages/contracts/src/ipc.ts "export:start"
contains packages/contracts/src/export.ts "exportStateSchema"
```

## Deudas

Abiertas por este plan, se anotan en el índice del hito al terminarlo:

- Mientras la cola vieja siga viva, ella y el planificador piden la misma GPU: el backend responde
  `busy` a uno y este reintenta. `exportar-y-proyectos` retira la cola y la trampa desaparece.
- `codec_family` (`jobs/encoder_select.py`) nombra `libx264` y `libx265` como `vp9`: busca `h264` en `libx264`. Con codificador de software, el mux no aplica las reglas de HEVC.
- El máster de un bloque no se vigila contra quedarse sin disco como las pasadas guardadas: solo el fallo propio de ffmpeg lo detiene.
- Un bloque en marcha no se puede cancelar desde la app: no hay `blocks.cancel`; solo lo detiene el cierre del backend.
- `pnpm check` pasa pyright estricto a los tests que toca y casi ninguno lo pasa (70 errores en 12 archivos, la mayoría anteriores a este plan): `pnpm verify` solo revisa `src`, así que el lazo rápido da rojo sin que el cierre lo vea. Pendiente una decisión de herramienta: tests bajo pyright `standard` en la configuración, o anotarlos.
- El audio de cada clip se corta con `atrim` sobre el medio leído desde su principio, sin saltar: en un medio largo con muchos clips es trabajo repetido. Medir antes de cambiarlo.
- `export.stage` reutiliza las etapas de un trabajo de la cola (`engine | render | mux`), aunque una exportación solo tiene `render`.
- Una exportación no comprueba que los bloques del disco sean de la receta vigente: el pedido no la lleva. Es el planificador de la fase 5 quien lo garantiza.
- El backend no valida que un clip acabe después de empezar (`sourceEnd > sourceStart`): lo impide el contrato en main; si llegara, VSPipe lo dice con un error poco claro.
- El lienzo de un proyecto tiene que ser del tamaño y la cadencia de sus medios: el backend rechaza el resto. No hay bandas negras entre medios distintos, solo por un `zoom` menor que 1.
- El planificador no impide la suspensión mientras hace bloques, ni mientras el backend compone una exportación: `powerSaveBlocker` solo escucha a la cola. Lo enchufa `procesado-visible`, que es quien le da llamador.
- `processing:state` no distingue el bloque que está en la tarjeta del que espera a que se libere: con la cola vieja viva puede esperar mucho. Si la píldora tiene que decirlo, el estado gana un campo.
- `processing:inventory` dice si cada bloque está hecho y nada más: el escenario necesita además el archivo de la copia para reproducirlo. La respuesta crece en `procesado-visible`.
- El despachante de `ipc.ts` (`run`) no tiene prueba porque importa `electron`: un prefijo mal escrito cae en «Unhandled command» y solo se ve a mano. Es igual para `jobs:`, `project:` y `queue:`.
- El estado del procesado se emite uno por cada evento de progreso, como hace la cola con sus trabajos. La foto pesa poco; si el timeline lo nota, el muestreo se hace en main.
- Para `procesado-visible`: el renderer no calcula receta ni carpeta. Nombra cada bloque por su medio y entrega la cadena; main resuelve la huella y la carpeta.
- Mientras hay una exportación en marcha la fila es suya: `processing:setTarget` se rechaza y `processing:stop` no cambia nada. Al terminar, la fila queda vacía: el renderer vuelve a pedir su objetivo cuando oye que la exportación terminó. Lo maneja `exportar-y-proyectos`.
- Con la cola vieja viva hay dos «Al terminar»: el de una exportación solo se aplica si la cola no tiene un trabajo en la tarjeta cuando acaba, y la cola conserva el suyo. Una previsualización en curso no cuenta: su servicio no dice si trabaja.
- Las líneas de registro de una exportación (`export.log`) no llegan al renderer: el estado no lleva registro. Llega con el diálogo de exportar.
- Un archivo a medias queda en el disco si se cierra la app mientras componía una exportación hacia una carpeta que el proyecto nombre: al arrancar solo se barre la carpeta de salida de la app.
