# Exportar, Inicio completo y fuera la cola

## Problema y alcance

Exportar no pregunta nada: `services/export.ts:45` recibe el proyecto y escribe, sin nombre,
tamaño, fps ni aviso de lo que pesa o tarda, y el registro del motor se pierde
(`services/export.ts:151-168`). Eliminar un proyecto es definitivo (`services/projects.ts:95-97`),
uno dañado desaparece de la lista (`services/projects.ts:100-122`) y no hay portada, búsqueda, copia
ni cambio de nombre. La cola ocupa el sitio del editor (`app/App.tsx:52-63`, 30 archivos en
`features/queue/`) y al arrancar reanuda sola lo que quedó a medias
(`apps/desktop/src/main/index.ts:117`).

Se gana saber qué sale, cuánto pesa y cuánto tarda antes de empezar, y una orden que prueba cada
corte. Fuera: guardado solo, copias y archivos perdidos (`proyecto-a-salvo.md`); tiempo y material
de la IA (`procesado-visible.md`); avisos (`escritorio-nativo.md`); pintor, códecs y registro de
archivos a medias (`compositor.md`). Nadie hace: exportar un tramo, pausar ni abrir dos proyectos a
la vez.

## Librerías antes que código

No entra ninguna. `@enhancr/ui` tiene diálogo, campos y menús; el ffmpeg incluido escribe MP3, WAV y
la portada; Electron envía a la papelera y `services/when-done.ts:8-12` ya cierra, suspende y apaga.
La fase 3 usa el puerto de depuración y el `WebSocket` de Node 22 (`package.json:9-11`);
`@playwright/test` 1.66.1 (Apache-2.0, 2026-12-22) traería su corredor para cuatro órdenes. Lo que
cruza procesos vive en `packages/contracts/src/`; las cuentas, puras, en
`features/{export,home}/lib/`.

## Fases

### [ ] Fase 1: el modal de exportar y sus números

**Objetivo.** «Exportar» (Ctrl Enter) abre un modal y cada cifra que enseña sale de una regla.

**Cambios.**
- Contrato. `project.ts`: `cover`, fotograma del montaje (`null`, el primero), y en la salida
  `video` y `audio` (`'mp3' | 'wav' | null`), con su `schemaVersion` y su migración. `export.ts`:
  `fileStemSchema`. `settings.ts`: `lastOutput`, con lo que nace un proyecto; de fábrica, 1080p,
  Media y Vídeos/enhancr, o la carpeta que ya se hubiera elegido.
- `features/export/`: `ExportDialog.tsx`, `ExportForm.tsx`, `lib/export-form.ts` y
  `lib/export-estimate.ts`. Al abrir, el visor se detiene, el editor queda `inert` y se congela la
  versión que sale.

| Qué | Regla | Caso |
| --- | ----- | ---- |
| Campos | Portada (deslizador) · Nombre · Guardar en · ☑ Video: Resolución 720p, 1080p, 1440p, 4K; Fps 24, 25, 30, 50, 60 · «Calidad y formato», plegado: Ligera, Media, Alta; MP4, MKV, WebM; H.264, HEVC, AV1 · ☐ Audio aparte: MP3, WAV · peso y tiempo · «Cancelar», «Exportar» | En WebM, solo AV1 |
| Carpeta | `services/export-check.ts` (`export:check`) la prueba creando y borrando un archivo propio | Solo lectura; unidad que se quitó |
| Medidas | Las de `canvasSize`. Si un lado pasa de 4096, H.264 cambia a HEVC y lo dice | 21:9 en 4K, 5040 × 2160 |
| Fps | Los del montaje, exactos. Su botón es el que difiere 0,11 % o menos; si ninguno, uno propio delante | «24» sobre 23,976 es 24000/1001; un montaje a 48 enseña «48» |
| Aviso | Si un clip sin esa mejora tiene menos fps que el archivo: «Los clips sin «Suavizar movimiento» repiten fotogramas.» | Montaje a 30, archivo a 60 |
| Peso | Techo × segundos / 8. El techo, con sonido, lo respeta el codificador: 6, 12 o 24 Mbit/s (`quality` 28, 23, 18) × píxeles / 2 073 600 × √(fps / 30) × 1, 0,6 o 0,45 por códec | 24 s a 1080p30 en Media, 36 MB |
| Tiempo | `aiSeconds` + cuadros × (5,9 + 3,6 × megapíxeles) ms: la recta por 74,7 fps a 1080p y 27,9 a 4K. Si `docs/decisions/pruebas-previas.md` mide otra cosa, manda | 24 s a 1080p30, 9,6 s: «≈ 10 s» |
| Corrección | × la mediana de real / estimado de las diez últimas exportaciones con ese códec, entre 0,25 y 8; guarda cifras, no nombres. Los códecs por software se miden aquí, 300 cuadros por tamaño | Primera vez, × 1 |
| Mejoras | `aiSeconds` nace en 0 y lo conecta `procesado-visible.md`; `null` es que no se sabe | `null`: «≈ 3 min + mejoras» |
| «≈» | A 5 s bajo 55 s, a minutos bajo 90 min, a décimas de hora después | 0,3 s: «≈ 5 s» |
| Nombre | El del proyecto. 1 a 120 caracteres sin los que Windows prohíbe, punto o espacio final ni reservados; ruta de hasta 259. Usado: «noche 2» o «Reemplazar», que guarda el viejo hasta tener el nuevo | `CON`, `a/b` y `noche.` no valen |
| Restos | «Un corte dejó fotogramas de otra toma», con «Revisar»: lo conecta por `shell/` el segundo plan en integrarse, este o `corte-al-fotograma.md` | No apaga nada |
| Apagado | Dice el motivo: nada elegido, nombre inválido, carpeta que falta o no deja escribir, o no caben 1,1 × peso + 500 MB | Sin sonido se apaga «Audio aparte» |

**No hacer.** Filas apagadas para lo que aún no existe, ni tocar el lienzo al elegir tamaño.

**Cierre.** `pnpm exec vitest run apps/desktop/tests/unit-node/renderer/export-estimate.test.ts`.
Con `pnpm dev`: montaje vertical, sin sonido, de un fotograma y con carpeta de solo lectura.

```check
tested apps/desktop/src/renderer/features/export/ExportDialog.tsx
tested apps/desktop/src/renderer/features/export/ExportForm.tsx
tested apps/desktop/src/renderer/features/export/lib/export-form.ts
tested apps/desktop/src/renderer/features/export/lib/export-estimate.ts
tested apps/desktop/src/main/services/export-check.ts
matches packages/contracts/src/project.ts /cover:/
```

### [ ] Fase 2: escribir, avanzar, cancelar y terminar

**Objetivo.** Se ve qué hace y cuánto falta, y ningún final deja restos ni un archivo roto.

**Cambios.** El estado de `packages/contracts/src/export.ts` lleva etapa (`improving`, `writing`),
archivo, clip, `secondsLeft`, 200 líneas de registro y código de fallo. `services/export.ts` hace
antes las mejoras encendidas y sin hacer (`services/processing.ts:70-86`) y luego escribe
`services/export-window.ts`. `ipc.ts`: `export:reveal` y `export:open` por id, nunca por ruta, y
`export:closeRequested`. Pantallas: `ExportProgress.tsx` y `ExportResult.tsx`.

| Momento | Qué pasa |
| ------- | -------- |
| Avance | «58 %», «≈ 1 min», «Mejorando noche.mp4» o «Escribiendo el archivo». Pondera por segundos, nunca retrocede; lo que falta sale a los 3 s con la velocidad de los últimos 10 |
| Cancelar | Antes de 10 s, sin preguntar; después, «¿Cancelar la exportación?» con foco en «Seguir exportando». En 2 s no quedan procesos ni archivo a medias. Lo mejorado se queda |
| Cerrar la app | Siempre pregunta; si la pantalla no contesta en 5 s, pregunta main. Tras un cierre a la fuerza, al abrir se borra solo lo registrado: un `.part.mkv` ajeno se queda |
| Comprobar | Antes del nombre final, ffprobe confirma cuadros exactos, duración ± 1 fotograma y sonido |
| Aparte | MP3 a 256 kbit/s o WAV de 16 bits, a 48 kHz y de la misma mezcla. La portada va dentro del MP4 o MKV |
| Equipo | `powerSaveBlocker` se suelta en éxito, fallo, cancelación y caída. Cada 2 s mira el disco y para con menos de 200 MB. «Al terminar», una vez y solo con éxito |
| Listo | «Abrir carpeta», «Reproducir» y «Cerrar»; si el archivo ya no está, lo dice |
| Fallo | Motivo propio: sin sitio, carpeta o medio que faltan, tarjeta sin memoria, motor caído. «Ver detalles» y «Volver». Si falla el codificador de la tarjeta, un reintento por software |

**No hacer.** Guardar una lista de exportaciones, ni enseñar 100 % antes de renombrar.

**Cierre.** `pnpm exec vitest run apps/desktop/tests/unit-node/services/export-close.test.ts`, con
dobles para suspender y apagar. Con `pnpm dev`: cancelar a los 3 y a los 20 s, cerrar a mitad y
quitar la carpeta.

```check
tested apps/desktop/src/renderer/features/export/ExportProgress.tsx
tested apps/desktop/src/renderer/features/export/ExportResult.tsx
contains packages/contracts/src/export.ts "secondsLeft"
contains packages/contracts/src/ipc.ts "export:closeRequested"
file apps/desktop/tests/unit-node/services/export-close.test.ts
```

### [ ] Fase 3: cada corte sale como se veía, con prueba

**Objetivo.** Una orden compara el primer y el último fotograma de cada corte: visor contra archivo.

**Cambios.**
- `packages/contracts/src/export.ts`: el cuadro `n` pregunta por
  `montageAt(n) = n·fpsMontaje/fpsSalida`, con enteros antes de dividir. Qué clip, texto y capas se
  ven lo dice su parte entera (+ `1e-6`); qué fotograma de la fuente, `sourceFrameAt` con los
  decimales. Salen `ceil(N·fpsSalida/fpsMontaje − 1e-6)` cuadros.
- `tools/cuts/frame-code.mjs` pinta y lee un código por fotograma: 16 bloques de 1/8 × 1/2 del
  cuadro, 4 bits de medio y 12 de fotograma.
- `tools/cuts/check-cuts.mjs`, con su orden en `package.json`: crea los medios y un perfil temporal,
  abre la app compilada con puerto de depuración, recorre el montaje con → leyendo el visor,
  exporta, decodifica y compara.
- Son 40 cortes: clips de 1, 2 y 3 fotogramas; medios a 23,976, 25, 29,97 y 60 fps; uno repetido y
  contiguo, uno vertical, uno sin sonido y uno hasta su último fotograma. Sale a la cadencia del
  montaje y a 60; a 60 se comparan los cuadros que caen en un fotograma entero, y ninguno trae
  imagen de fuera de su clip. Tolerancia: 0 fotogramas, y ± 10 ms en el pitido de cada corte.

**No hacer.** Comparar contra un fotograma calculado, no leído del visor. Usar el perfil real.

**Cierre.** `pnpm build` y `node tools/cuts/check-cuts.mjs`: 0 diferencias en menos de 5 min. Mover
un corte un fotograma a propósito la pone en rojo y dice cuál.

```check
file tools/cuts/check-cuts.mjs
file tools/cuts/frame-code.mjs
contains package.json "tools/cuts/check-cuts.mjs"
contains packages/contracts/src/export.ts "montageAt"
```

### [ ] Fase 4: Inicio completo

**Objetivo.** Encontrar, nombrar, copiar y quitar proyectos. Uno dañado se ve y no rompe la lista.

**Cambios.** El resumen de `project.ts:111-118` pasa a ser `ok`, `damaged` o `newer` (de una versión
posterior); uno malo sale como «Proyecto dañado» y los demás se abren igual. `services/projects.ts`
suma `rename`, `duplicate` y la papelera; `settings.ts`, `projectView`. En `features/home/`:
`lib/project-list.ts`, `ProjectRow.tsx` y `ProjectMenu.tsx`, con «Abrir», «Cambiar nombre»,
«Duplicar», «Mostrar en la carpeta» y «Eliminar…».

| Acción | Regla |
| ------ | ----- |
| Portada | El visor pinta `cover.jpg`, 640 px de lado largo, al cerrar el proyecto y al cambiarla. La tarjeta es siempre 16:9: un proyecto con otra forma se ve entero, centrado sobre su propia imagen difusa |
| Buscar y ordenar | Sin tildes ni mayúsculas. Cuadrícula o Lista; Última edición, Nombre o Duración, y el id desempata. 200 proyectos en menos de 300 ms |
| Cambiar nombre | En su sitio, hasta 120 caracteres. Enter guarda; Escape o vacío lo dejan como estaba. Puede repetirse |
| Duplicar | «noche (copia)», con id nuevo y sin copiar vídeos ni material |
| Eliminar… | «El proyecto va a la papelera de Windows, con su material mejorado. Tus videos originales no se tocan.» y `shell.trashItem`. Sin papelera en la unidad, Electron lo rechaza sin borrar nada: ofrece «Eliminar para siempre» y vuelve a confirmar. Si hay archivos ajenos a la app (un original, una exportación), va solo lo de la app y dice qué quedó |
| Soltar vídeos | Crea el proyecto y lo abre; si ninguno vale, no queda carpeta |

**No hacer.** Exportar desde la tarjeta, ni «Liberar espacio», que es de `procesado-visible.md`.

**Cierre.** `pnpm exec vitest run apps/desktop/tests/unit-node/services/projects.test.ts` con un
documento vacío, uno truncado y uno de versión 99. Con `pnpm dev`: portadas de 9:16, 4:3 y 21:9, y
restaurar un proyecto desde la papelera.

```check
tested apps/desktop/src/renderer/features/home/lib/project-list.ts
tested apps/desktop/src/renderer/features/home/ProjectMenu.tsx
tested apps/desktop/src/renderer/features/home/ProjectRow.tsx
contains packages/contracts/src/ipc.ts "project:duplicate"
matches apps/desktop/src/main /trashItem/
```

### [ ] Fase 5: fuera la cola de la pantalla

**Objetivo.** Nada en la interfaz habla de trabajos ni de cola, y arrancar no pone nada a procesar.

**Cambios.**
- `app/App.tsx` y `app/event-pump.ts` sueltan la tira, la vista y sus eventos;
  `shell/activity-store.ts` se alimenta de mejoras y exportación; main deja de llamar a
  `jobs.load()`.
- Salen `features/queue/` entero, `shell/{handoff-store,job-summary}.ts`,
  `shell/hooks/use-reorder.ts` y, de `features/workspace/`, `use-handoff.ts`, `submit-block.ts` y lo
  que quede de la vista previa por tramo (`PreviewButton.tsx`, `PreviewStatus.tsx`,
  `ResultLayer.tsx`, `use-preview-loop.ts`, `use-result-sync.ts`, `lib/preview.ts`). También los
  textos `queue` y los `--inspector-*` de `scales.css`; `pnpm unused` señala el resto. README,
  `docs/DESIGN.md` y `skills/ui-design/` cuentan lo que hay.

**No hacer.** Borrar órdenes de `packages/contracts/src/ipc.ts` que `ipc-jobs.ts` todavía atiende.

**Cierre.** `pnpm exec vitest run apps/desktop/tests/unit-node/queue-upgrade.test.ts`: con tres
trabajos pendientes en `queue.json`, el motor no recibe ninguna orden y el archivo no cambia.

```check
no-file apps/desktop/src/renderer/features/queue/QueueView.tsx
no-file packages/i18n/src/lang/es/queue.json
file apps/desktop/tests/unit-node/queue-upgrade.test.ts
absent README.md "A queue that persists"
absent docs/DESIGN.md "Añadir a la cola"
```

### [ ] Fase 6: fuera la cola de main, del backend y del contrato

**Objetivo.** Queda un solo camino en la tarjeta: bloques de mejora y exportación.

**Cambios.**
- Main: salen
  `services/{jobs,job-table,job-queue-disk,job-transitions,queue-file,queue-control,preview}.ts`,
  `ipc-jobs.ts` y lo que empieza por `jobs:`, `job:`, `queue:` y `preview:`. `pipeline:status` y
  `engine:progress` nacen dentro de `JobStore` (`apps/desktop/src/main/index.ts:68-69`): pasan a
  `PipelineClient`.
- Contrato: `job.ts` pierde los esquemas de trabajo, cola, vista previa y tramo, y
  `backend-protocol.ts` todo `job.*`; quedan pasos, salida y fallos.
- Backend: fuera `jobs/execute.py`, sus órdenes (`app.py:114-117`) y la familia `job`
  (`protocol.py:28-29`). Se quedan `jobs/control.py`, `jobs/pipe_run.py`, `render/chain.py` y, en
  main, `when-done.ts`: aún se usan.
- Lo vigente de `backend/tests/test_job*.py` pasa antes a pruebas de `blocks.process`, y el mismo
  commit corrige `docs/plans/hito-2/opciones-individuales.md:166`, que exige uno de esos archivos.
- `ipc-dispatch.test.ts` recorre los tipos de `ipcCommandSchema` y exige quién los atienda: hoy un
  prefijo mal escrito acaba en «Unhandled command» sin que nada falle. `docs/ARCHITECTURE.md`, al
  día.

**No hacer.** Renombrar `jobs/` ni módulos compartidos. Borrar `queue.json` del equipo de nadie.

**Cierre.** `pnpm py:test:gpu`. Con `pnpm dev` y un `queue.json` viejo: abre en Inicio con la
tarjeta libre, y después un bloque real y una exportación terminan bien.

```check
no-file apps/desktop/src/main/services/jobs.ts
no-file apps/desktop/src/main/services/preview.ts
no-file backend/src/pipeline/jobs/execute.py
absent packages/contracts/src/job.ts "jobSpecSchema"
absent packages/contracts/src/backend-protocol.ts "job.run"
absent docs/ARCHITECTURE.md "JobStore"
file apps/desktop/tests/unit-node/ipc-dispatch.test.ts
```
