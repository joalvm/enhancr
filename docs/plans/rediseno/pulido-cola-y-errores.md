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

- Hacer que la interpolación a 4K quepa en 8 GB: RIFE no trocea; es un límite del hardware. Solo se
  nombra el error.
- El texto «Vacía» de la tira de la cola y la revisión de las pantallas nuevas en claro, alto
  contraste y densidad compacta: van en otro plan.
- Cambiar `@fontsource-variable/inter` de rango a versión exacta.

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

## Librerías antes que código

| Pieza                         | Candidata                                   | Decisión  | Motivo                                                                                                                                         |
| ----------------------------- | ------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Esperar al backend            | —                                           | no entra  | `PipelineClient.connected` y el oyente `status` ya existen; es una guarda de una línea.                                                       |
| Reconocer memoria agotada     | —                                           | no entra  | Buscar cuatro marcas en las líneas de stderr que el backend ya lee; stdlib.                                                                    |
| Reintentar por bloques        | —                                           | no entra  | `upscaleStepSchema.tiling` y `render/tiling.py` ya trocean; falta pedirlo al reintentar.                                                      |
| Fuente monoespaciada          | `@fontsource-variable/jetbrains-mono`       | **entra** | 5.3.0 exacta, licencia OFL-1.1, publicada 2026-07-19 (`npm view`). Misma vía que Inter: archivo local, sin red, sin CSP nueva.                  |
| Fuente monoespaciada (alt.)   | Cascadia Mono del sistema                   | no entra  | Solo en Windows 11 reciente; en el resto las cifras salen en otra fuente y no cuadran con los boards.                                          |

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

### [ ] Fase 4: reintentar por bloques tras quedarse sin memoria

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

**Cierre.** `pnpm verify` en verde. Con `pnpm dev`: forzar `gpu-memory` en una ampliación ×4 de un
4K, pulsar «Reintentar por bloques»; el trabajo vuelve a la cola y el log del backend muestra el
tamaño de bloque.

**Sin cerrar (2026-12-04).** El botón está y se ve bien en todos los temas, densidades e inglés; al
pulsarlo el trabajo vuelve a la cola con `tiling: true` y termina por bloques (720p ×2 a 16 flujos:
56 s a 5,1 fps; sin bloques iba a 0,3 fps). Faltan dos cosas del cierre: forzar el fallo con una
ampliación ×4 de un 4K no llega a la GPU en este equipo (el estado fallido se forzó sembrando el
trabajo en la cola), y el registro del trabajo no dice el tamaño de bloque porque ningún módulo del
backend lo escribe.

```check
contains packages/contracts/src/ipc.ts "tiled"
contains apps/desktop/src/main/services/job-transitions.ts "tiling: true"
contains packages/i18n/src/lang/es/queue.json "retryTiled"
contains apps/desktop/src/renderer/features/queue/detail/QueueDetailError.tsx "gpu-memory"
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
