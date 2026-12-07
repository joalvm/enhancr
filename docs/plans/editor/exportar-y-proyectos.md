# Exportar y proyectos: la cola sale y entra Proyectos

## Dolor de hoy

La cola sigue siendo el centro de la app y ya no tiene trabajo que darle:

- `app/App.tsx:60-62` monta el editor con la tira de la cola debajo; `features/queue/` ocupa
  veintiocho archivos del renderer.
- main guarda la cola en `queue.json` (`services/jobs.ts:35`) y reanuda al arrancar lo que quedó a
  medias (`services/job-queue-disk.ts`, `apps/desktop/src/main/index.ts:50-62`).
- No hay lista de proyectos: la app abre sobre el editor y cada vídeo es un trabajo suelto.
- La salida se decide en *Salida* del inspector (`inspector/footer/Output*.tsx`) y se envía con
  «Procesar ahora». No hay diálogo de exportar: no se elige el nombre del archivo, no se cancela
  sabiendo qué se pierde y no se dice al terminar.

## Ganancia

La app arranca en **Proyectos**: abrir uno, crear uno, borrarlo. En el editor, «Exportar» abre un
diálogo con el nombre, la carpeta y el formato. Mientras exporta, el editor está bloqueado y el
diálogo muestra su avance; cancelar pide confirmación y dice que el archivo a medias se pierde. Al
terminar puede no hacer nada, cerrar la app, suspender o apagar. La cola sale entera: pantalla,
contrato, main, backend, `queue.json` y sus textos.

## Decisiones

- **Proyectos al arrancar y al cerrar un proyecto.** Un proyecto abierto a la vez: abrir otro
  guarda el actual y lo cierra.
- **Borrar pide confirmación** y dice las dos cosas que pasan: salen el proyecto y su material
  procesado; los vídeos originales no se tocan.
- **El formato se decide al exportar** y el proyecto lo recuerda (`output`): *Salida* sale del
  inspector.
- **El archivo se llama como el proyecto** y va a la última carpeta usada (`paths.outputDir`).
- **Exportar bloquea el editor.** Cerrar la ventana con una exportación en marcha pide la misma
  confirmación que cancelar.
- **Cancelar pierde el archivo a medias y nada más**: el material procesado se queda.
- **«Al terminar»** se aplica cuando no queda nada en marcha.
- **Soltar vídeos sobre Proyectos crea un proyecto con ellos**, tras pedir el nombre.
- **El paquete `jobs/` de Python se queda con su nombre**: un bloque y una exportación siguen siendo
  trabajos del backend. `packages/contracts/src/job.ts` pierde lo que era de la cola y cambia de
  nombre al cerrar el hito (deudas del índice).

## Fuera

- Dos proyectos abiertos a la vez.
- Exportar un tramo de la línea de tiempo: sale entera.
- Pausar y reintentar: quien corta una exportación la vuelve a lanzar, y los bloques hechos no se
  repiten.
- Renombrar, duplicar o mover un proyecto: el nombre se pone al crearlo.

## Librerías antes que código

| Pieza                       | Candidata | Versión | Licencia | Publicada | Decisión | Motivo                                                           |
| --------------------------- | --------- | ------- | -------- | --------- | -------- | ---------------------------------------------------------------- |
| Diálogo, campos y formato   | —         | —       | —        | —         | no entra | `Dialog`, `Field`, `PathField` y `Select` de `@enhancr/ui`.       |
| Acciones al terminar        | —         | —       | —        | —         | no entra | `services/when-done.ts` ya suspende y apaga.                     |
| Confirmación al cerrar      | —         | —       | —        | —         | no entra | El evento `close` de la ventana, en main.                         |

## Dónde vive cada pieza

- Lo que cruza procesos ya está en `packages/contracts/src/project.ts`, `export.ts` e `ipc.ts` (de
  `cimientos-del-editor`); aquí solo se añade el nombre al crear y dos comandos para el archivo
  terminado.
- La pantalla de Proyectos es el arranque de la app: `features/home/`. El proyecto abierto sigue en
  `features/project/`.
- El diálogo y sus cuentas puras: `features/export/`.
- La decisión de cerrar con una exportación en marcha es de main, que es quien recibe el cierre.

## Fases

### [ ] Fase 1: la pantalla de Proyectos

**Objetivo.** La app arranca en Proyectos: una tarjeta por proyecto con su nombre, su fecha, su
lienzo y su duración, la más reciente primero. «Nuevo proyecto» pide un nombre y abre el editor;
abrir una tarjeta abre el proyecto; borrar pide confirmación. Soltar vídeos sobre esta pantalla crea
un proyecto con ellos.

**Cambios.**

- `packages/contracts/src/project.ts`: `project:create` recibe el nombre (1 a 60 caracteres).
- `apps/desktop/src/main/services/projects.ts`: `create(name)`; `remove` se lleva la carpeta entera
  del proyecto, material procesado incluido.
- `features/home/` (nuevo): `index.ts`, `HomeScreen.tsx`, `ProjectCard.tsx`,
  `NewProjectDialog.tsx`, `DeleteProjectDialog.tsx` y `hooks/use-projects.ts`, que también atiende
  el soltar: crea el proyecto y le añade los vídeos con las acciones de `features/project`.
- `app/App.tsx`: sin proyecto abierto muestra `HomeScreen`; con uno, el editor.
- `features/workspace/viewer/FirstUse.tsx` sale: su explicación pasa al vacío de Proyectos (icono en
  marco, título y una frase).
- `packages/i18n`: textos en `editor.json`.
- Tests: `apps/desktop/tests/unit-node/services/projects.test.ts` crece (borrar se lleva la carpeta
  y no toca los originales) y `unit-dom/renderer/HomeScreen.test.tsx`.

**No hacer.** No exportar desde la tarjeta: se entra al proyecto. No ordenar ni buscar: la lista es
corta.

**Cierre.** `pnpm verify`. Con `pnpm dev`: crear un proyecto, cerrarlo y volver a Proyectos;
borrarlo y comprobar que su carpeta de `Documents/enhancr/projects` desaparece y el vídeo original
sigue en su sitio.

```check
file apps/desktop/src/renderer/features/home/HomeScreen.tsx
file apps/desktop/tests/unit-dom/renderer/HomeScreen.test.tsx
no-file apps/desktop/src/renderer/features/workspace/viewer/FirstUse.tsx
matches apps/desktop/src/main/services/projects.ts /create\(name/
```

### [ ] Fase 2: el diálogo de exportar

**Objetivo.** «Exportar» (Ctrl ↵) abre un diálogo: nombre del archivo, carpeta, formato y calidad, y
la duración de la línea de tiempo. Mientras exporta: avance por etapas —bloques que faltan y
composición—, «Al terminar» y «Cancelar». Cancelar pide confirmación: «Se pierde el archivo a medias;
lo ya procesado se queda». Al terminar: «Abrir carpeta» y «Abrir vídeo». Cerrar la ventana con una
exportación en marcha pide la misma confirmación.

**Cambios.**

- `features/export/` (nuevos): `ExportDialog.tsx`, `ExportForm.tsx`, `ExportProgress.tsx`,
  `ExportCancelDialog.tsx`, `ExportDone.tsx` y `lib/export-form.ts` (puro: proyecto y formulario →
  lo que recibe `export:start`, con el nombre por defecto). `ExportOverlay.tsx` queda como el marco
  que bloquea el editor y abre el diálogo.
- `features/export/lib/estimate.ts`: llega desde `features/workspace/lib/estimate.ts` y cuenta los
  fotogramas de la línea de tiempo. `shell/hooks/use-output-folder.ts` se queda: lo usa el diálogo.
- `features/workspace/inspector/footer/`: fuera `OutputDetails.tsx`, `OutputEstimate.tsx`,
  `OutputFolder.tsx`, `OutputFormat.tsx`, `OutputSummary.tsx` y `SubmitHint.tsx`. El proyecto
  recuerda el formato (`output`).
- `features/workspace/lib/options.ts`: lo del códec y del contenedor pasa a `export-form.ts`.
- `packages/contracts/src/ipc.ts`: `export:reveal`, `export:open` y el evento
  `export:closeRequested`.
- `apps/desktop/src/main/services/export.ts`: `reveal` y `open`.
- `apps/desktop/src/main/window/create-window.ts`: con una exportación en marcha, el cierre de la
  ventana se detiene y se avisa al renderer; este enseña la confirmación y, si se confirma, llama a
  `export:cancel` y el cierre sigue.
- `packages/i18n`: textos en `editor.json`.
- Tests: `apps/desktop/tests/unit-node/renderer/export-form.test.ts` y
  `unit-dom/renderer/ExportDialog.test.tsx`.

**No hacer.** No exportar un tramo: sale la línea de tiempo entera. No volver a preguntar el formato:
se propone el del proyecto.

**Cierre.** `pnpm verify`. Con `pnpm dev`, un proyecto con dos cortes: exportar y comprobar que el
editor no responde mientras dura y que el avance pasa por sus etapas; cancelar, confirmar y ver que
no queda ningún `.part.mkv` y que los bloques siguen; exportar de nuevo y abrir la carpeta.

```check
file apps/desktop/src/renderer/features/export/ExportDialog.tsx
file apps/desktop/src/renderer/features/export/lib/export-form.ts
tested apps/desktop/src/renderer/features/export/lib/export-form.ts
no-file apps/desktop/src/renderer/features/workspace/inspector/footer/OutputFormat.tsx
contains packages/contracts/src/ipc.ts "export:reveal"
contains apps/desktop/src/main/window/create-window.ts "export:closeRequested"
```

### [ ] Fase 3: fuera la cola del renderer

**Objetivo.** Nada en el renderer habla de trabajos ni de cola: la tira, la vista abierta y su
detalle salen. La barra de título muestra la píldora del procesado. El contrato pierde `jobs:*` y
`queue:*`.

**Cambios.**

- `app/App.tsx` y `app/event-pump.ts`: fuera la tira y sus eventos (`job:updated`, `job:removed`,
  `job:log`, `jobs:ordered`, `queue:state`).
- `features/queue/` entero; `chrome/titlebar/TitleBar.tsx` monta `ProcessingStatus` en el sitio de
  `QueueProgress`.
- `shell/activity-store.ts`: su actividad sale del procesado y de la exportación, no de la cola
  (`BackendStatus.tsx` y la estimación siguen leyéndola).
- Fuera lo que solo la cola leía: `shell/handoff-store.ts`, `shell/job-summary.ts`,
  `shell/hooks/use-reorder.ts`, `features/workspace/hooks/use-handoff.ts`, `hooks/use-submit.ts` y
  `lib/submit-block.ts`; lo que quede huérfano en `workspace-selectors.ts` y `workspace.slice.ts`
  lo señala knip.
- `packages/contracts/src/ipc.ts`: fuera `jobs:list` a `jobs:clearFinished`, `queue:getState`,
  `queue:setPaused`, `queue:setWhenDone` y sus eventos.
- `packages/i18n/src/resources.ts` y `lang/{en,es}/queue.json`: fuera el namespace `queue`; fuera
  sus claves en `workspace.json`. Los tests de lo retirado salen con él.

**No hacer.** Main y backend siguen con la cola hasta la fase 4: por la interfaz ya no se le puede
pedir nada.

**Cierre.** `pnpm verify`; `git grep -i queue -- apps/desktop/src/renderer packages/i18n/src` no
devuelve nada.

```check
no-file apps/desktop/src/renderer/features/queue/QueueView.tsx
no-file apps/desktop/src/renderer/shell/handoff-store.ts
absent packages/contracts/src/ipc.ts "jobs:list"
absent packages/contracts/src/ipc.ts "queue:setPaused"
no-file packages/i18n/src/lang/es/queue.json
absent packages/i18n/src/resources.ts "queue"
```

### [ ] Fase 4: fuera la cola de main, del backend y de los papeles

**Objetivo.** main ya no tiene `JobStore` ni `queue.json`; el backend solo conoce `blocks.process`,
`export.run` y `export.cancel`; el contrato pierde lo que era de un trabajo en cola. README,
arquitectura y skills cuentan lo que hay.

**Cambios.**

- `apps/desktop/src/main/services/`: fuera `jobs.ts`, `job-table.ts`, `job-queue-disk.ts`,
  `job-transitions.ts`, `queue-file.ts`, `queue-control.ts` y `ipc-jobs.ts`; `ipc-deps.ts`,
  `ipc.ts` e `index.ts` quedan sin ellos. La limpieza de `*.part.mkv` al arrancar
  (`index.ts:153-168`) se queda y la hace `services/export.ts`; `when-done.ts` y
  `pipeline-listeners.ts` también. Un `queue.json` viejo se borra al arrancar.
- `packages/contracts/src/job.ts`: fuera `jobSpecSchema`, `jobStateSchema`, `queueStateSchema` y
  `frameRangeSchema`; se quedan las clases de paso y la salida.
- `packages/contracts/src/backend-protocol.ts`: fuera `job.run`, `job.cancel`, `job.pause`,
  `job.resume` y los eventos `job.stage`, `job.progress`, `job.log` y `job.done`.
- Backend: fuera `jobs/execute.py`, `jobs/control.py`, `render/chain.py` y lo que solo servía a
  `job.run` (los mensajes `JobStage`, `JobProgress`, `JobLog` y `JobDone` de `protocol.py`, y el
  despacho de `jobs/service.py`, `app.py` y `__main__.py`). De `backend/tests/test_job*.py` salen
  los del camino viejo; los que un plan anterior marca en su check se quedan.
- Los tests de lo retirado, en `apps/desktop/tests/unit-node/services/`.
- `docs/ARCHITECTURE.md` (el diagrama `:21-27`, la tabla de main `:36-39`, el árbol `:54`),
  `README.md:50-51`, `AGENTS.md:20` y lo de la cola que quede en `skills/performance/SKILL.md`,
  `skills/ui-design/SKILL.md` y `skills/ui-design/references/interaction.md`: dicen lo que hay.

**No hacer.** No renombrar el paquete `jobs/` de Python ni `job.ts`: cambian al cerrar el hito.

**Cierre.** `pnpm verify` y `pnpm py:test:gpu`. Con `pnpm dev` y un `queue.json` viejo en
`%APPDATA%\enhancr`: arranca en Proyectos, el archivo desaparece y nada se pone a procesar solo.

```check
no-file apps/desktop/src/main/services/jobs.ts
absent packages/contracts/src/job.ts "jobSpecSchema"
absent packages/contracts/src/backend-protocol.ts "job.run"
no-file backend/src/pipeline/jobs/execute.py
absent README.md "Cola de trabajos persistente"
absent docs/ARCHITECTURE.md "JobStore"
```
