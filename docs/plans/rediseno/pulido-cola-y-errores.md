# Pulido de la cola y de los errores tras el rediseño

## Dolor de hoy

Con la app abierta, el rediseño destapó cuatro fallos de conducta y una deuda visual:

1. **La cola no retoma al reabrir.** `apps/desktop/src/main/index.ts` llama a `pipeline.start()`
   y en seguida a `await jobs.load()`. `JobStore.load()` (`services/jobs.ts`) deja la cola en
   `running` si había trabajos en espera (`job-queue-disk.ts` devuelve a `queued` lo que estaba
   corriendo), y `pump()` (línea ~158) solo mira `disposed`, `activeId` y `control.mayStart()`:
   manda `job.run` antes de que el backend anuncie el protocolo, `PipelineClient.call` rechaza con
   `disconnected` y el trabajo queda fallido con «The backend is not connected». Los tests no lo
   ven porque `tests/unit-node/support/jobs-harness.ts` crea `new ScriptedBackend({ announce: true })`:
   el backend ya está conectado antes de `load()`.
2. **La memoria de GPU agotada no tiene nombre.** Interpolar a 4K en 8 GB hace que VSPipe muera con
   «CUDA out of memory» en su stderr. `backend/src/pipeline/jobs/stream.py` (`_await_clip`) y
   `render_check.py` (`check_render`) lo convierten en `PIPELINE_FAILED` («the cause is in the
   log»), y la cola dice «El proceso se detuvo antes de terminar el video». La persona no sabe que
   el arreglo es bajar la resolución, cambiar de modelo o procesar por bloques.
3. **La vista previa no dice por qué falló.** `PreviewState` (`packages/contracts/src/job.ts`,
   `previewStateSchema`) solo lleva `error: string`; `PreviewService.finish` guarda
   `event.error?.message` y `viewer/PreviewStatus.tsx` muestra siempre `t('preview.failed')`, con
   el texto crudo en inglés solo al pasar el puntero.
4. **No hay salida al quedarse sin memoria.** `upscaleStepSchema` ya tiene `tiling` y el backend ya
   trocea (`render/tiling.py`), pero reintentar (`jobs:retry` en `packages/contracts/src/ipc.ts`,
   `retryJob` en `apps/desktop/src/main/ipc-jobs.ts`) repite el mismo spec y vuelve a fallar.
5. **Las cifras cambian de fuente según la máquina.** `packages/ui/src/styles/scales.css` pide
   `"JetBrains Mono"` y cae a Cascadia Mono («Cascadia ships with Windows, so nothing to bundle»).
   Los boards del diseño están dibujados con JetBrains Mono; sin empaquetarla, tiempos, fps y
   tamaños se ven con otra fuente en casi todos los equipos.

## Ganancia

Reabrir la app con trabajo pendiente lo procesa solo. Quedarse sin memoria de GPU se dice con
nombre, en la cola y en la vista previa, y un trabajo con ampliación se reintenta por bloques con
un clic. Las cifras se ven igual que en los boards en cualquier equipo.

## Fuera

- Trocear RIFE para que la interpolación quepa en cualquier tarjeta: no trocea. Con un flujo cabe
  en 8 GB a 4K, que es como corre tras `pasadas-en-disco-y-flujos.md`.
- Que las pasadas del modelo no convivan en la tarjeta y que cada modelo reciba los flujos que
  caben: `pasadas-en-disco-y-flujos.md`, que toma las deudas 2 y 5 de este plan.
- El texto «Vacía» de la tira de la cola y la revisión de las pantallas nuevas en claro, alto
  contraste y densidad compacta: van en otro plan.
- Cambiar `@fontsource-variable/inter` de rango a versión exacta.
- 120 fps como tope, e interpolar a factores que no sean 2, 3 o 4 (de 24 a 60 fps pediría ×2,5).

## Deudas

- Al reabrir con un trabajo a medias, la tira de la cola muestra unos diez segundos el avance del
  intento interrumpido («28 % · 10,2 fps» y su tiempo restante) hasta que el intento nuevo informa
  su primer fotograma: `pump()` vuelve a poner el trabajo en `running` sin reiniciar `progress`,
  `fps`, `etaSeconds` ni `currentFrame`. Visto al revisar la fase 1 con la app abierta.
- Interpolar ×2 un video 4K con los 4 flujos por defecto ya no agota la memoria en la RTX 3060 Ti
  de 8 GB (2026-12-04): termina en unos 4 minutos a 0,5 fps. El fallo se reprodujo con 16 flujos,
  el máximo de Ajustes, y ahí VSPipe muere con `cudaMallocHost … failed: out of memory`. Sin
  revisar: por qué el caso por defecto va tan lento.
- En el pie del inspector, a 1280 px de ancho, el tamaño estimado («≈ 2,5 MB») se dibuja encima
  de «Formato y códec ›». Visto al revisar la fase 3 con la app abierta.
- Ampliar un 4K acaba en `unavailable` («no encoder on this machine can write 7680×4320», lo mismo
  con 15360×8640), después de 3–4 minutos preparando motores: `execute.py` prepara los motores
  antes y el codificador se elige dentro de `render_stream`. Sin revisar: la misma sonda de
  `encoders.works` pasada a mano con el ffmpeg del runtime pasa en menos de 1 s. Visto al revisar la
  fase 4.
- Ampliar ×2 un video 720p con 16 flujos y sin bloques no se agota: avanza a 0,3 fps, y por bloques
  va a 5,1 fps. Sin revisar: por qué sin bloques cae tan lento en vez de fallar.
- Con JetBrains Mono empaquetada, en densidad compacta a 1280 px los datos de la tarjeta «Entrada»
  parten en dos líneas a partir de 21 caracteres («720p · 24 fps · 9,2 MB»): la línea tiene 142 px
  y la fuente pide 145 (Cascadia Mono, 142). Visto al revisar la fase 5; la revisión de pantallas
  en compacta va en otro plan.
- En tema claro, la etiqueta del escenario («Original 1080p») es ilegible: `PictureLabel` escribe
  con el color de texto del tema sobre una píldora oscura que es la misma en los dos temas
  (`--label`). De antes de este plan; visto al revisar la fase 7 en claro. En claro se pierde igual
  la etiqueta «Original» de la miniatura del detalle de la cola (visto al cerrar la fase 2 de
  `pasadas-en-disco-y-flujos.md`).
- El nombre de un paso se recorta cuando el paso lleva ficha de cifra y el inspector tiene barra
  de desplazamiento: en cómoda a 1280 px «Suavizar movimiento» tiene 128,8 px y pide 129,6 (sale
  «Suavizar movimie…»); en compacta tiene 96,8 px, y «Aumentar resolución» 103,4 de 129,2. De antes
  de este plan: la fila del paso no cambia aquí. Visto al revisar la fase 7. Cambiar dónde va la
  ficha (a la línea del resumen, con el interruptor solo en la del nombre) es decisión de diseño.
- «Reintentar por bloques» no sabe qué paso agotó la memoria: pone bloques en las ampliaciones y
  nada más. Si el culpable es un paso que no trocea, el reintento muere igual —interpolación ×2 en
  4K a 16 flujos detrás de una ampliación, visto al cerrar la fase 4—. Lo resuelve repartir los
  flujos por lo que cabe en la tarjeta: `pasadas-en-disco-y-flujos.md`, fase 3.

## Librerías antes que código

| Pieza                         | Candidata                                   | Decisión  | Motivo                                                                                                                                         |
| ----------------------------- | ------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Esperar al backend            | —                                           | no entra  | `PipelineClient.connected` y el oyente `status` ya existen; es una guarda de una línea.                                                       |
| Reconocer memoria agotada     | —                                           | no entra  | Buscar cuatro marcas en las líneas de stderr que el backend ya lee; stdlib.                                                                    |
| Reintentar por bloques        | —                                           | no entra  | `upscaleStepSchema.tiling` y `render/tiling.py` ya trocean; falta pedirlo al reintentar.                                                      |
| Fuente monoespaciada          | `@fontsource-variable/jetbrains-mono`       | **entra** | 5.3.0 exacta, licencia OFL-1.1, publicada 2026-07-19 (`npm view`). Misma vía que Inter: archivo local, sin red, sin CSP nueva.                  |
| Fuente monoespaciada (alt.)   | Cascadia Mono del sistema                   | no entra  | Solo en Windows 11 reciente; en el resto las cifras salen en otra fuente y no cuadran con los boards.                                          |
| Ajustar al tamaño elegido     | `resize.Bicubic`, `resize.Lanczos` del core | no entra  | Ya vienen con el runtime de VapourSynth: no hay dependencia nueva que fijar.                                                                  |
| Tamaños y tope de cadencia    | —                                           | no entra  | Dos constantes en el contrato (`OUTPUT_SIZES`, `MAX_FRAME_RATE`); el backend guarda la misma lista, como hace con `MULTIPLIERS`.               |

## Dónde vive cada pieza

- El código `gpu-memory` cruza backend → main → renderer: va en `backendErrorCodeSchema`
  (`packages/contracts/src/backend-protocol.ts`) y en `backend/src/pipeline/errors.py`, que lo
  refleja. `jobErrorCodeSchema` lo hereda solo.
- `errorCode` de la vista previa cruza main → renderer: va en `previewStateSchema`.
- `tiled` de `jobs:retry` cruza renderer → main: va en `packages/contracts/src/ipc.ts`.
- Pasar los pasos de ampliación a bloques es una regla del estado de un trabajo en main: vive en
  `apps/desktop/src/main/services/job-transitions.ts`, junto a las demás transiciones.
- La fuente es de la app de escritorio (es quien empaqueta): dependencia de `apps/desktop`; el
  token `--font-mono` sigue en `packages/ui`.
- `size` de un paso de ampliación cruza renderer → backend: va en `upscaleStepSchema`
  (`packages/contracts/src/job.ts`), con la lista de tamaños al lado. Cómo llegar hasta ese tamaño
  (pasadas del modelo y ajustes) solo lo necesita el backend: `backend/src/pipeline/render/sizing.py`.
  Qué tamaños se ofrecen solo lo decide la interfaz:
  `apps/desktop/src/renderer/features/workspace/lib/output-size.ts`.
- Lo que la memoria de la tarjeta cuesta al correr no vive aquí: el corte por modelos, las pasadas
  en disco y el reparto de flujos están en `pasadas-en-disco-y-flujos.md`.

## Fases

### [x] Fase 1: la cola retoma al reabrir la app

**Objetivo.** Cerrar la app con trabajos en espera y reabrirla los procesa en cuanto el backend
anuncia el protocolo, sin marcar ninguno como fallido.

**Cambios.**

- `apps/desktop/src/main/services/jobs.ts`: `pump()` vuelve sin hacer nada mientras
  `!this.pipeline.connected`. `onStatus(true)` ya llama a `pump()`: no se toca. Con el backend
  caído, lo que espera sigue en `queued`.
- `apps/desktop/tests/unit-node/support/jobs-harness.ts`: opción para arrancar con el backend sin
  anunciar (por defecto, como hoy, anunciado).
- `apps/desktop/tests/unit-node/services/jobs-persistence.test.ts` (o `jobs.test.ts`): test en rojo
  primero. Archivo de cola con un trabajo `queued` y la cola en `running`; harness con
  `{ announce: false }`; tras `load()` el trabajo sigue `queued` y el backend no recibió `job.run`;
  tras `announce()` recibe `job.run` y el trabajo pasa a `running`.

**No hacer.** No reordenar `pipeline.start()` y `jobs.load()` en `index.ts`: la guarda cubre
también un backend que se reinicia. No tocar la vista previa (`preview.ts` ya espera a
`jobs.busy`).

**Cierre.** `pnpm verify` en verde. Con `pnpm dev`: encolar dos videos, «Procesar ahora», cerrar la
app a mitad del primero, reabrir; el primero vuelve a empezar y el segundo espera, sin «The
backend is not connected».

```check
contains apps/desktop/src/main/services/jobs.ts "!this.pipeline.connected"
matches apps/desktop/tests/unit-node/services /announce: false/
```

### [x] Fase 2: la memoria de GPU agotada tiene nombre

**Objetivo.** Un trabajo que muere porque la GPU se quedó sin memoria falla con el código
`gpu-memory`, y la cola lo explica en palabras que dicen qué probar.

**Cambios.**

- `backend/src/pipeline/errors.py`: `GPU_MEMORY = "gpu-memory"`.
- `backend/src/pipeline/jobs/memory_watch.py` (nuevo, stdlib): reconoce una línea de stderr de VSPipe
  que avisa de memoria agotada. Marcas, sin distinguir mayúsculas: `out of memory`,
  `OutOfMemory`, `cudaErrorMemoryAllocation`, `CUDA_ERROR_OUT_OF_MEMORY`. Una clase pequeña que
  se alimenta línea a línea y recuerda si vio alguna.
- `backend/src/pipeline/jobs/stream.py`: `_await_clip` y `_read_vspipe` alimentan ese vigía con cada
  línea. Si VSPipe sale con código distinto de 0 y el vigía vio memoria agotada, el error es
  `BackendError(GPU_MEMORY, "the GPU ran out of memory — …")` en vez de `PIPELINE_FAILED`. El resto
  de fallos no cambia. Si el archivo pasa del techo de líneas del guard, la decisión del código
  final sale a una función de `render_check.py`.
- `packages/contracts/src/backend-protocol.ts`: `'gpu-memory'` en `backendErrorCodeSchema`, con su
  comentario.
- `packages/i18n/src/lang/en/errors.json` y `es/errors.json`: clave `gpu-memory`. Español: «La
  tarjeta gráfica se quedó sin memoria con este video. Prueba una resolución de salida menor u
  otro modelo.» El test de paridad de i18n obliga a las dos.
- `backend/tests/jobs/test_memory_watch.py` (nuevo): cada marca se reconoce, una línea normal de
  progreso no; y el código final es `GPU_MEMORY` solo con VSPipe fallido y marca vista.

**No hacer.** No ofrecer todavía el reintento por bloques (fase 4). No tocar la vista previa
(fase 3). No buscar marcas en el stderr de ffmpeg: no usa la GPU para inferir.

**Cierre.** `pnpm verify` en verde (incluye `py:test`, `py:typecheck`, `py:boundaries`). Con
`pnpm dev`, en una GPU de 8 GB: interpolar ×2 un video 4K; la cola muestra el mensaje nuevo en el
detalle del trabajo.

```check
contains backend/src/pipeline/errors.py "GPU_MEMORY"
contains packages/contracts/src/backend-protocol.ts "'gpu-memory'"
contains packages/i18n/src/lang/es/errors.json "gpu-memory"
file backend/src/pipeline/jobs/memory_watch.py
tested backend/src/pipeline/jobs/memory_watch.py
matches backend/tests /GPU_MEMORY/
```

### [x] Fase 3: la vista previa dice por qué falló

**Objetivo.** Una vista previa fallida muestra el motivo en la tira del visor con el mismo texto
que la cola, no solo «La vista previa falló».

**Cambios.**

- `packages/contracts/src/job.ts`: `previewStateSchema` gana
  `errorCode: jobErrorCodeSchema.nullable()` junto a `error`.
- `apps/desktop/src/main/services/preview.ts`: `start()` crea el estado con `errorCode: null`;
  `finish()` recibe el código: de `job.done` toma `event.error?.code`; del rechazo de `job.run`,
  el `code` de un `PipelineError` o `'unknown'`.
- `apps/desktop/src/renderer/features/workspace/viewer/PreviewStatus.tsx`: con `failed` y
  `preview.errorCode` no nulo, el texto es el del namespace `errors`; sin código, el de hoy. Una
  línea con `truncate`; el mensaje entero y el detalle crudo van en `title`.
- `apps/desktop/tests/unit-node/services/preview.test.ts` (nuevo): con `ScriptedBackend`, una vista
  previa cuyo `job.done` trae `{ code: 'gpu-memory' }` queda `failed` con `errorCode: 'gpu-memory'`;
  y un `job.run` rechazado con `busy` queda con `errorCode: 'busy'`.

**No hacer.** No añadir botón de reintento en la tira del visor: «Vista previa» ya vuelve a
lanzarla.

**Cierre.** `pnpm verify` en verde. Con `pnpm dev`: vista previa de interpolación ×2 sobre un 4K en
8 GB; la tira dice que la tarjeta gráfica se quedó sin memoria.

```check
matches packages/contracts/src/job.ts /previewStateSchema[^}]*errorCode/
contains apps/desktop/src/main/services/preview.ts "errorCode"
contains apps/desktop/src/renderer/features/workspace/viewer/PreviewStatus.tsx "preview.errorCode"
file apps/desktop/tests/unit-node/services/preview.test.ts
```

### [x] Fase 4: reintentar por bloques tras quedarse sin memoria

**Objetivo.** Un trabajo fallido con `gpu-memory` que tiene algún paso de ampliación sin bloques
ofrece «Reintentar por bloques»: vuelve a la cola con `tiling` encendido en esos pasos.

**Cambios.**

- `packages/contracts/src/ipc.ts`: `jobs:retry` gana `tiled: z.boolean().default(false)`.
- `apps/desktop/src/main/services/job-transitions.ts`: función pura que devuelve el spec con
  `tiling: true` en cada paso `upscale`; el resto de pasos no cambia.
- `apps/desktop/src/main/services/jobs.ts`: `retry(id, tiled = false)`; con `tiled`, el parche
  incluye el spec troceado.
- `apps/desktop/src/main/ipc-jobs.ts`: `retryJob` pasa `tiled` del comando.
- `apps/desktop/src/renderer/features/queue/queue-store.ts`: `retry(id, tiled = false)`.
- `apps/desktop/src/renderer/features/queue/detail/QueueDetailError.tsx`: con
  `job.errorCode === 'gpu-memory'` y algún paso `upscale` con `tiling: false`, un botón secundario
  de `@enhancr/ui` bajo el mensaje que llama a `retry(id, true)`. El componente lee la acción del
  store.
- `packages/i18n/src/lang/en/queue.json` y `es/queue.json`: `retryTiled` («Reintentar por
  bloques») y su ayuda («Más lento, usa menos memoria de vídeo.»).
- Tests: la función pura en `jobs.test.ts` o en el test de transiciones; el IPC con `tiled` en el
  test de `ipc-jobs`; el botón en un test de jsdom de `QueueDetailError` (aparece solo con
  `gpu-memory` y ampliación sin bloques).

**No hacer.** No encender bloques solo en el siguiente intento automático: lo pide la persona. No
tocar interpolación ni restauración: no trocean.

**Cierre.** `pnpm verify` en verde. Con la app compilada: un trabajo con un paso de ampliación muere
con `gpu-memory` de verdad, la cola ofrece «Reintentar por bloques», y al pulsarlo el trabajo vuelve
a la cola con bloques en ese paso y su registro dice el tamaño de bloque.

**Cerrada (2026-12-05).** Un trabajo con un paso de ampliación muere con `gpu-memory` de verdad:
ampliación de 1080p a 4K a 4 flujos seguida de interpolación ×2 en 4K a 16 flujos; VSPipe sale con
`'cudaMalloc(&d_context_allocation.data, buffer_size)' failed: out of memory`. La cola dice «La
tarjeta gráfica se quedó sin memoria con este video…» y ofrece «Reintentar por bloques». Pulsado, el
trabajo vuelve a la cola con `tiling: true` en la ampliación y nada más cambia; su registro dice
`Upscale to 3840×2160 · ×2 once` y `Tiling 1920×1088 · 512×512 · 32 px overlap · 4 × 3`. El reintento
vuelve a morir con `gpu-memory`: quien agota la memoria aquí es la interpolación, que no trocea y
conserva sus 16 flujos (deuda de abajo). Una ampliación sola no se deja matar en este equipo: 1080p y
1440p a 4K con 16 flujos y sin bloques siguen por memoria compartida a 0,1 y 0,06 fps (40 % en 300 s
y 33 % en 420 s) sin fallar.

```check
contains packages/contracts/src/ipc.ts "tiled"
contains apps/desktop/src/main/services/job-transitions.ts "tiling: true"
contains packages/i18n/src/lang/es/queue.json "retryTiled"
contains apps/desktop/src/renderer/features/queue/detail/QueueDetailError.tsx "gpu-memory"
contains backend/src/pipeline/render/inference.py "tile_line"
```

### [x] Fase 5: JetBrains Mono empaquetada para las cifras

**Objetivo.** Tiempos, fps, tamaños y contadores se ven en JetBrains Mono en cualquier equipo,
como en los boards.

**Cambios.**

- `apps/desktop/package.json`: `pnpm --filter @enhancr/desktop add -E
  @fontsource-variable/jetbrains-mono@5.3.0` (versión exacta, sin `^`).
- `apps/desktop/src/renderer/styles/app.css`: `@import "@fontsource-variable/jetbrains-mono";`
  tras el de Inter.
- `packages/ui/src/styles/scales.css`: `--font-mono` empieza por `"JetBrains Mono Variable"` (el
  nombre de familia que declara Fontsource) y conserva Cascadia Mono y `ui-monospace` detrás. El
  comentario dice que la fuente viene empaquetada por la app.
- `docs/DESIGN.md` (*Sistema visual* → Tipografía): «mono (Cascadia)» pasa a «mono (JetBrains Mono
  empaquetada; Cascadia de respaldo)».

**No hacer.** No cambiar la versión de Inter ni la escala tipográfica. No aplicar la mono a texto
que no sea cifra.

**Cierre.** `pnpm verify` en verde (`knip` no debe marcar la dependencia). Con `pnpm dev`: en
DevTools, la fuente calculada de la velocidad en la cola es «JetBrains Mono Variable».

**De la revisión (2026-12-04).** La tabla de arriba decía «sin CSP nueva» y no fue así: el build
incrusta como `data:` la variante cirílica extendida (2 KB, por debajo del umbral de Vite) y la CSP
la rechazaba en la app compilada. `font-src 'self' data:` en `index.html` lo arregla; las cifras
las pinta la variante latina, que va en un archivo del build.

```check
contains apps/desktop/package.json "@fontsource-variable/jetbrains-mono"
contains apps/desktop/src/renderer/styles/app.css "@fontsource-variable/jetbrains-mono"
contains packages/ui/src/styles/scales.css "JetBrains Mono Variable"
absent packages/ui/src/styles/scales.css "nothing to bundle"
```

### [x] Fase 6: el backend deja la imagen en el tamaño elegido

**Objetivo.** Un paso de ampliación lleva un tamaño de salida de la lista estándar — 720p, 1080p,
2K, 4K, medidos por el lado corto — y el backend entrega ese tamaño sea cual sea el factor del
modelo: lo pasa las veces que hagan falta y ajusta con el escalador normal lo que falte o sobre.

**Cambios.**

- `packages/contracts/src/job.ts`: `OUTPUT_SIZES` (`720`, `1080`, `1440`, `2160`) y
  `MAX_FRAME_RATE` (`60`). `upscaleStepSchema` gana `size: outputSizeSchema.optional()`: ausente
  solo en cadenas guardadas antes de existir los tamaños; entonces manda el factor del modelo,
  como hasta ahora.
- `backend/src/pipeline/render/sizing.py` (nuevo, stdlib): `target_size(width, height,
  short_side)`, la imagen con ese lado corto y la misma forma con ambos lados pares; `route(width,
  height, scale, short_side)`, que dice cuántas pasadas del modelo lleva y qué ajuste va entre las
  pasadas y al final; y `asked`, la ruta que corre un paso:
  - el tamaño cabe en una pasada del modelo (con un 5 % de holgura en el lado corto, para que unos
    píxeles no fuercen otra pasada): una pasada y, si el resultado no es el elegido, se reduce o se
    estira al final;
  - no cabe: modelo, ajuste a «tamaño elegido ÷ factor del modelo» y modelo otra vez, que cae
    exacto. Nunca más de dos pasadas, y ninguna imagen mayor que el mayor entre «vídeo × factor» y
    el tamaño elegido.
  - sin tamaño (una cadena guardada antes de que existieran): el modelo solo, si con eso no pasa de
    4K por el lado corto; si pasa, una pasada y una reducción a 4K (`LARGEST`, la misma cifra del
    contrato). Nunca sale un archivo de más de 4K.
- `backend/src/pipeline/render/upscale.py` (nuevo, dentro de VSPipe): el paso de ampliación,
  sacado de `steps.py`: relleno → modelo → recorte en cada pasada; `resize.Bicubic` al estirar y
  `resize.Lanczos` al reducir. Escribe en stderr el camino que toma (`Upscale to 3840×2160 · ×2
  twice, via 1920×1080`), que llega al registro del trabajo.
- `backend/src/pipeline/render/plan_inputs.py` y `plan.py`: `size` se valida contra la lista
  (`BAD_REQUEST`, con el tamaño recibido) y entra al plan como `target`.
- `backend/src/pipeline/render/inference.py`: cuando el modelo trocea, escribe en stderr lo que
  recibe y en qué trozos (`Tiling 1920×1088 · 512×512 · 32 px overlap · 4 × 3`: un 1080p
  completado a la rejilla, por bloques), que llega al registro del trabajo. Saldar la fase 4.
- Tests: `backend/tests/render/test_sizing.py` (nuevo), `test_plan.py` (`target` y su rechazo),
  `test_tiling.py` (la línea de bloques).

**No hacer.** No aplicar el tope de 60 fps en el backend: el contrato ya solo trae 2, 3 y 4, y
elegir la cadencia es de la interfaz (fase 7). No un paso «redimensionar» aparte: el ajuste vive
dentro de la ampliación. No tocar el escalado de la restauración ni de los rostros.

**Cierre.** `pnpm verify` en verde. Con la app compilada: un 1080p ampliado a 2K termina en
2560×1440 y otro a 4K en 3840×2160 (ffprobe a la salida), y el registro de cada uno dice su camino.

**Cerrada (2026-12-05).** Los dos trabajos de 1080p terminaron en 2560×1440 y en 3840×2160 en 24 s
cada uno, y sus registros dicen `Upscale to 2560×1440 · ×2 once, then resized` y `Upscale to
3840×2160 · ×2 once`. Medidos el 2026-12-04 sobre esta misma fase.

La ruta de dos pasadas (720p a 4K) no se cierra aquí: con las dos pasadas en un mismo grafo la
tarjeta de 8 GB se desborda (7,8 GB de vídeo y unos 3 GB compartidas, 150 s sin pasar del 6 %,
2026-12-04). Se cierra en `pasadas-en-disco-y-flujos.md`, fase 1, donde cada pasada corre sola.

```check
contains packages/contracts/src/job.ts "OUTPUT_SIZES"
contains backend/src/pipeline/render/plan.py "target"
file backend/src/pipeline/render/sizing.py
tested backend/src/pipeline/render/sizing.py
file backend/tests/render/test_sizing.py
contains backend/src/pipeline/render/sizing.py "LARGEST"
file backend/src/pipeline/render/upscale.py
contains backend/src/pipeline/render/upscale.py "asked"
contains backend/src/pipeline/render/inference.py "sys.stderr.write"
```

### [x] Fase 7: se elige por tamaño y por fotogramas, con tope de 4K y 60 fps

**Objetivo.** La ampliación se elige por tamaño de salida (720p, 1080p, 2K, 4K) y la interpolación
por los fotogramas por segundo que deja. Solo se ofrecen los que el vídeo admite, los demás se ven
bloqueados con su motivo, y ningún resultado pasa de 4K ni de 60 fps.

**Cambios.**

- `apps/desktop/src/renderer/features/workspace/lib/facts.ts` (nuevo, sacado de `stages.ts`): qué es
  un clip en un punto de la cadena (`Facts`, `NO_FACTS`, `sourceFacts`, `dimensionsOf`), para que las
  reglas de tamaño y las etapas lo compartan sin depender la una de la otra.
- `lib/output-size.ts` (nuevo): `sizesOffered` — los tamaños al menos un quinto mayores que el lado
  corto del vídeo —, `sizeOf` (misma forma, lados pares), `sizeAllowed`, `defaultSize` (lo que el
  factor del modelo da, al tamaño estándar más cercano), `passes` (una o dos), `sizeOptions` (cada
  tamaño como opción; los que no sirven, bloqueados con su motivo; el que un paso ya tiene sigue a la
  mano) y `sizeLimit` (`already4k`, `past4k`).
- `lib/frame-rate.ts` (nuevo): `MULTIPLIERS`, `rateAllowed`, `smoothest` (el mayor factor que no pasa
  de 60) y `rateLimit` (`already60`, `past60`).
- `lib/submit-block.ts` (nuevo, sacado de `steps.ts`): `blockOfVideo`, con el bloque nuevo
  `needsSize` — un paso pide un tamaño o una cadencia que este vídeo no admite, por ejemplo después
  de abrir otro vídeo. Lo leen los botones, la vista previa y las acciones de encolar y previsualizar.
- `lib/stages.ts`: un paso con `size` deja la imagen en ese tamaño.
- `lib/steps.ts`: `newUpscale` lleva `size`; un paso nuevo pide el tamaño que su modelo hace del clip
  al que se añade (`newStep` lo recibe).
- `lib/presets.ts`: cada preajuste se arma de partes que caen solas cuando el vídeo no las necesita
  (un 4K no se amplía; un vídeo a 60 fps no se suaviza) y dice por qué no se puede cargar
  (`needsVideo`, `needsModel`, o el motivo del vídeo). «Ampliar a 4K» pide 2160 con un solo paso; los
  que ampliaban ×2 piden el tamaño más cercano a lo que da el modelo; «Movimiento más fluido» toma el
  mayor factor que no pasa de 60 (×2 para el cine, que ningún factor entero lleva a 60).
- `lib/options.ts` y `lib/summary.ts`: `smoothnessOptions` nombra la cadencia que deja («48 fps») y
  bloquea la que pasa de 60; el menú de modelos dice las pasadas que necesita cada uno.
  `shell/job-summary.ts`: un paso con tamaño se nombra por él («Lo deja en 4K»; «4K» en la receta).
- Los preajustes dejan de ser tarjetas: se quitan `inspector/body/PresetPicker.tsx` y
  `PresetButton.tsx`, y `inspector/header/PresetSelect.tsx` queda siempre en la cabecera. Con la
  cadena vacía dice «Cargar un preajuste»; elegir uno carga sus mejoras en la cadena de abajo, y el
  que no sirve para el vídeo se ve bloqueado con su motivo. `inspector/body/InspectorBody.tsx` pone
  una línea mientras la cadena está vacía.
- `inspector/editors/UpscaleEditor.tsx`: «Tamaño de salida» arriba; el modelo pasa a *Avanzado*, sin
  el segmentado de escala. `inspector/editors/InterpolateEditor.tsx` usa las opciones nuevas.
- `inspector/body/AddStep.tsx`: «Aumentar resolución» y «Suavizar movimiento» bloqueados con su
  motivo cuando el vídeo no deja.
- `packages/ui`: `Select` y `Menu` pasan a respetar `disabled` en una opción — el foco y las flechas
  saltan las rehusadas (`overlay/Select.tsx`, `overlay/Menu.tsx`, `overlay/Popup.tsx`,
  `hooks/use-popup.ts`); `Select` gana `placeholder`.
- `packages/i18n/src/lang/en/workspace.json` y `es/workspace.json`: los textos nuevos;
  `preset.name.smooth` pasa a «Movimiento más fluido», que ya no promete 60.
- `docs/DESIGN.md` (*Pantallas* → inspector): el paso de ampliación elige tamaño; los preajustes son
  un selector.
- De la revisión a 1280 px (2026-12-05). El selector de la cabecera se salía de su contenedor y su
  lista, de la ventana:
  - `packages/ui/src/components/overlay/Select.tsx`: el disparador lleva `max-w-full`. Un
    `<button>` mide lo que su contenido por más que sea `flex`, y el texto que no parte cuenta
    entero: en compacta su contenedor se encogía a 196 px y el botón seguía en 232.
  - `inspector/header/PresetSelect.tsx`: sin «Preajuste» delante del nombre. Con la palabra, la fila
    no cabía en el inspector ni en cómoda (4 px) ni en compacta (22 px), y al enfocar lo que
    sobresalía el documento entero se desplazaba 21 px a la izquierda.
  - `packages/ui/src/styles/index.css` y `renderer/app/App.tsx`: la lista se acota a la ventana por
    sus dos lados (solo se daba la vuelta arriba/abajo, y un disparador pegado a la derecha con la
    cadena vacía la sacaba) y el marco de la app pasa a `overflow-clip`, que no es un contenedor de
    desplazamiento: con `overflow: hidden` el marco sigue desplazándose a lo que se enfoca dentro.
  - Tests: `packages/ui/tests/styles/popup.test.ts` y `packages/ui/tests/overlay/select-trigger.test.tsx`
    (nuevos) y un caso más en `apps/desktop/tests/unit-dom/renderer/PresetSelect.test.tsx`.

**No hacer.** No ofrecer 120 fps. No juzgar en la interfaz un paso guardado sin tamaño: va por su
modelo y el backend lo deja en 4K a lo sumo. No repetir en el backend lo que la interfaz ya no deja
pedir.

**Cierre.** `pnpm verify` en verde. Con la app: un 1080p ofrece 2K y 4K; un 4K muestra «Aumentar
resolución» bloqueado y dice que ya está en 4K; un vídeo de 24 fps solo deja 48 fps; el selector carga
«Restaurar video antiguo» y la cadena aparece debajo. En oscuro, claro y compacta a 1280 px.

**Cerrada (2026-12-05).** Con la app compilada en una ventana real de 1280×800, en oscuro, claro,
alto contraste y compacta: un 1080p ofrece 2K y 4K (720p y 1080p bloqueados: «El video ya tiene este
tamaño o más»); un 4K bloquea «Ampliar a 4K» y «Aumentar resolución» con «Este video ya está en 4K o
más»; un vídeo de 24 fps deja 48 fps y bloquea 72 y 96 («Pasa de 60 fps»). El selector carga
«Restaurar video antiguo» y la cadena aparece debajo (3 pasos en 1080p, 2 en 4K: no se amplía). Por
teclado, el foco salta las opciones rehusadas y vuelve al disparador al cerrar. Tras los arreglos de
arriba, las cinco listas quedan dentro de la ventana, la cabecera no desborda en ninguna densidad y
el documento no se desplaza. Quedan apuntadas arriba dos deudas vistas en esta revisión, las dos de
antes del plan.

```check
file apps/desktop/src/renderer/features/workspace/lib/output-size.ts
tested apps/desktop/src/renderer/features/workspace/lib/output-size.ts
file apps/desktop/src/renderer/features/workspace/lib/frame-rate.ts
tested apps/desktop/src/renderer/features/workspace/lib/frame-rate.ts
file apps/desktop/src/renderer/features/workspace/lib/submit-block.ts
tested apps/desktop/src/renderer/features/workspace/lib/submit-block.ts
file apps/desktop/src/renderer/features/workspace/lib/facts.ts
contains apps/desktop/src/renderer/features/workspace/lib/steps.ts "defaultSize"
contains apps/desktop/src/renderer/features/workspace/inspector/editors/UpscaleEditor.tsx "sizeOptions"
matches packages/ui/src/components/overlay/Menu.tsx /disabled=\{option\.disabled\}/
matches packages/ui/src/components/overlay/Select.tsx /disabled=\{option\.disabled\}/
contains packages/i18n/src/lang/es/workspace.json "already4k"
no-file apps/desktop/src/renderer/features/workspace/inspector/body/PresetPicker.tsx
absent apps/desktop/src/renderer/features/workspace/inspector/editors/UpscaleEditor.tsx "SCALES"
contains packages/ui/src/components/overlay/Select.tsx "max-w-full"
absent apps/desktop/src/renderer/features/workspace/inspector/header/PresetSelect.tsx "caption"
contains packages/ui/src/styles/index.css "min(anchor(left)"
contains apps/desktop/src/renderer/app/App.tsx "overflow-clip"
```

### [x] Fase 8: las deudas de conducta y de dibujo

**Objetivo.** Pagadas las deudas que dejó la revisión con la app abierta: al reabrir con un trabajo
a medias la tira ya no muestra el avance del intento interrumpido, el pie del inspector no se tapa a
1280 px y los datos de «Entrada» no parten en dos líneas en densidad compacta. Las demás se
explican aquí, se pagan en otro plan o quedan apuntadas en «Deudas» con lo medido.

**Cambios.**

- Deuda 1 (código del 2026-12-05): `apps/desktop/src/main/services/job-transitions.ts` exporta
  `interruptedPatch()`: lo que un trabajo a medias vuelve al reabrir — a la cola, sin etapa, sin
  error y sin salida. `services/job-queue-disk.ts` lo aplica en vez de solo cambiar el estado, que
  dejaba `progress`, `fps`, `etaSeconds` y `currentFrame` del intento viejo hasta que el nuevo
  informaba su primer fotograma. `retryPatch` usa el mismo parche. Test en
  `apps/desktop/tests/unit-node/services/jobs-persistence.test.ts`.
- Deuda 3: `inspector/footer/OutputDetails.tsx`. Las cifras de la estimación no encogen
  (`whitespace-nowrap`) y su contenedor sí (`min-w-0`), así desbordan sobre «Formato y códec». La
  fila parte cuando no cabe: `flex-wrap`, y el enlace a la derecha con `ml-auto` en vez del relleno.
- Deuda 6: `inspector/body/SourceCard.tsx`. Los datos de «Entrada» van cada uno entero
  (`whitespace-nowrap`) y con menos aire entre ellos: `720p · 24 fps · 9,2 MB` entra en una línea en
  compacta a 1280 px; lo que no cabe parte entre datos, nunca dentro de uno.
- Deuda 4, sin código: la ampliación no pasa de 4K desde la fase 7, así que el 8K ya no se pide. Los
  3–4 minutos eran las dos sondas de codificador agotando su espera (60 s cada una) con la tarjeta
  ocupada por VSPipe; con la tarjeta libre la misma sonda pasa en menos de 1 s.
- Deudas 2 y 5, sin código aquí: la causa medida es la misma en las dos — cada flujo cuesta diez
  veces lo que `engines/fit.py` supone, y Windows deja seguir por memoria compartida en vez de
  fallar —. Se pagan en `pasadas-en-disco-y-flujos.md`, fase 3.
- Vistas al cerrar las fases 4 y 7, sin código aquí y apuntadas en «Deudas»: la etiqueta del
  escenario en tema claro, el nombre de un paso recortado por su ficha, y «Reintentar por bloques»
  cuando quien agota la memoria es un paso que no trocea (la resuelve la misma fase 3 del otro plan).

**No hacer.** No rehacer la revisión de pantallas en claro, alto contraste y compacta: va en otro
plan. No tocar el texto «Vacía» de la tira.

**Cierre.** `pnpm verify` en verde. Con la app compilada a 1280 px, en oscuro, claro y compacta: en
el pie ninguna cifra se monta sobre otra y la tarjeta «Entrada» pone sus datos en una línea.

**Cerrada (2026-12-05).** Con la app compilada en una ventana real de 1280×800 y un trabajo ya
corrido —el pie estima minutos y tamaño—, en oscuro y claro, en cómoda y en compacta: «≈ menos de 1
min en esta GPU · ≈ 3,8 MB» no se monta sobre «Formato y códec ›», que pasa a su propia línea, a la
derecha; y «720p · 24 fps · 0,1 MB» entra en una línea en las cuatro combinaciones (135 px en
compacta).

```check
contains apps/desktop/src/main/services/job-transitions.ts "interruptedPatch"
contains apps/desktop/src/main/services/job-queue-disk.ts "interruptedPatch"
contains apps/desktop/src/renderer/features/workspace/inspector/footer/OutputDetails.tsx "flex-wrap"
contains apps/desktop/src/renderer/features/workspace/inspector/footer/OutputDetails.tsx "ml-auto"
contains apps/desktop/src/renderer/features/workspace/inspector/body/SourceCard.tsx "whitespace-nowrap"
```
