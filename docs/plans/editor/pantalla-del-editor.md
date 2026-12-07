# La pantalla del editor: medios, línea de tiempo y encuadre

## Dolor de hoy

La pantalla solo conoce un vídeo. `Workspace.tsx:41-52` parte el cuerpo en escenario e inspector; el
estado del editor es un archivo abierto (`workspace.slice.ts:17-37`); el transporte es una barra
sobre el vídeo entero (`viewer/TransportSeek.tsx`); y al soltar varios vídeos solo entra el primero
(`hooks/use-video-drop.ts:59`). `docs/DESIGN.md` lo manda así en su regla dura 5: «Sin barra lateral».

## Ganancia

La pantalla estándar de un editor: Medios a la izquierda, escenario al centro, inspector a la
derecha y línea de tiempo abajo. Abrir vídeos crea un proyecto que se guarda solo. En la línea de
tiempo: zoom hasta el fotograma, cabezal, reproducir, dividir, recortar, borrar y reordenar, con
deshacer. El lienzo cambia de relación de aspecto y cada clip se ajusta y se mueve dentro.

## Decisiones

- **Un proyecto abierto a la vez.**
- **Pista magnética**: sin huecos; la posición de cada clip sale de su orden y su duración.
- **El reproductor es `<video>` nativo, en capas.** El original manda: lleva el sonido y el reloj.
  Cada capa usa dos elementos precargados para cruzar un corte sin tropiezo.
- **Los cortes viven en fotogramas de la fuente.** El tiempo solo es para mostrar.
- **El encuadre de la previsualización es una transformación del navegador con la misma cuenta que
  el backend** (`framing.ts`): lo que se ve es lo que sale.
- **Deshacer y rehacer son de la sesión**, con tope de 100 pasos; un arrastre continuo cuenta como
  uno.
- **Exportar bloquea el editor** mientras dura.

| Tecla                 | Acción                     |
| --------------------- | -------------------------- |
| Espacio               | reproducir, parar          |
| ← / →                 | un fotograma               |
| Mayús + ← / →         | un segundo                 |
| S                     | dividir en el cabezal      |
| Supr                  | borrar el clip elegido     |
| Ctrl Z / Ctrl Mayús Z | deshacer, rehacer          |
| + / −                 | zoom                       |
| Ctrl O                | abrir vídeos               |
| Ctrl ↵                | exportar                   |

## Fuera

- El resultado de la IA a la vista: `procesado-visible`. El diálogo de exportar, la pantalla de
  proyectos y fuera la cola: `exportar-y-proyectos`.
- Varias pistas, texto, efectos, velocidad y forma de onda.
- La tira de miniaturas por clip: cada `<video>` decodifica un fotograma y una tira a 4K lo cuesta.
  Un clip lleva una miniatura, su nombre y su duración.
- Rotación de imagen y medios de distinto tamaño o cadencia en un proyecto: se rechazan con el
  motivo.

## Librerías antes que código

| Pieza            | Candidata                    | Versión | Licencia    | Publicada  | Decisión | Motivo                                                                                              |
| ---------------- | ---------------------------- | ------- | ----------- | ---------- | -------- | --------------------------------------------------------------------------------------------------- |
| Línea de tiempo  | `@xzdarcy/react-timeline-editor` | 1.0.0 | MIT         | 2026-01-25 | no entra | Pensada para animación multipista, en segundos y no en fotogramas, y pinta con funciones por prop.   |
| Línea de tiempo  | `@designcombo/timeline`      | 5.5.8   | sin declarar | 2025-12-05 | no entra | Más de doce meses sin publicar y sin licencia en el registro.                                      |
| Solo lo visible  | `@tanstack/react-virtual`    | 3.14.32 | MIT         | 2026-12-03 | no entra | En pantalla hay decenas de elementos; se pintan los que intersectan, sin más maquinaria.            |
| Deshacer         | `zundo`                       | 2.3.0   | MIT         | 2024-11-17 | no entra | Más de doce meses sin publicar; el historial de un documento es una pila con tope.                  |
| Forma de onda    | `wavesurfer.js`              | 8.1.1   | BSD-3-Clause | 2026-11-24 | no entra todavía | Decodifica todo el audio en el renderer. Si se quiere, picos calculados en el backend, en otro plan. |
| Reproductor      | —                            | —       | —           | —          | no entra | `<video>` y `requestVideoFrameCallback`. Un motor con WebCodecs no entra sin una medida que lo pida: se anota en `validacion-y-medidas`. |

## Dónde vive cada pieza

- La primitiva `Timeline`, sin dominio, en `packages/ui`; la escala en `packages/ui/src/lib/timeline-scale.ts`.
- El proyecto abierto y su historial, en `features/project/`; lo puro en su `lib/`.
- Medios en `features/library/`; la línea de tiempo en `features/timeline/`. Escenario, reproductor
  e inspector siguen en `features/workspace/`. Las features se hablan por `shell/` y por los contratos.
- Textos en el namespace `editor`.

## Fases

### [ ] Fase 1: un proyecto abierto y el panel de Medios

**Objetivo.** Abrir o soltar vídeos crea un proyecto —o los añade al abierto— con un clip por vídeo
que cubre todo su metraje, y el lienzo al tamaño y la cadencia del primero. Medios los lista. El
proyecto se guarda solo. La pantalla tiene sus tres columnas.

**Cambios.**

- `features/project/` (nuevo): `index.ts`, `project.slice.ts` (`project`, `probes`, `selectedClipId`,
  `dirty`), `project-store.ts`, `project-selectors.ts` y `store/project-actions.ts` (`create`, `open`,
  `addMedia`, `close`, `replace`); el autoguardado espera `AUTOSAVE_MS = 800`.
- `features/library/` (nuevo): `index.ts`, `MediaPanel.tsx`, `MediaRow.tsx` y
  `hooks/use-import-media.ts`.
- `packages/contracts/src/ipc.ts`: `files:pickVideo` admite varios y devuelve la lista;
  `apps/desktop/src/main/ipc.ts` abre con `multiSelections`.
- `features/workspace/Editor.tsx` (nuevo) sustituye a `Workspace.tsx`: Medios, escenario e
  inspector; `app/App.tsx` lo monta. La tira de la cola sigue debajo hasta `exportar-y-proyectos`.
- `features/workspace/hooks/use-video-drop.ts`: toma todos los archivos de vídeo.
- `features/workspace/workspace.slice.ts`: se queda con la vista; los pasos viven en el proyecto y
  `inspector/options/*`, `hooks/use-step.ts` y el preajuste los leen de allí; `PRESET_IDS` pasa a
  `lib/presets.ts`. Fuera `store/chain-actions.ts` y `store/run-actions.ts`: abrir un vídeo es crear
  proyecto, y la acción «Editar» de la cola se retira.
- `features/workspace/SourceFacts.tsx`: nombre del proyecto y cifras del lienzo.
- Mientras no haya cortes (fase 4), los botones de enviar de hoy usan el primer clip y se bloquean
  con su motivo si hay más de uno.
- `packages/ui`: `--spacing-library` en `styles/scales.css` y su utilidad en `styles/index.css`.
- `packages/i18n`: namespace `editor` en `resources.ts` y `lang/{en,es}/editor.json`.
- Tests: `apps/desktop/tests/unit-node/renderer/project-store.test.ts` y
  `unit-dom/renderer/MediaPanel.test.tsx`.

**No hacer.** No pintar clips todavía: llegan con la línea de tiempo.

**Cierre.** `pnpm verify`. Con `pnpm dev`: soltar tres vídeos, los tres aparecen en Medios, y
`Documents/enhancr/projects` trae su carpeta.

```check
file apps/desktop/src/renderer/features/project/project.slice.ts
file apps/desktop/src/renderer/features/project/store/project-actions.ts
file apps/desktop/src/renderer/features/library/MediaPanel.tsx
file apps/desktop/src/renderer/features/workspace/Editor.tsx
no-file apps/desktop/src/renderer/features/workspace/Workspace.tsx
contains packages/i18n/src/resources.ts "editor"
file packages/i18n/src/lang/es/editor.json
contains apps/desktop/src/main/ipc.ts "multiSelections"
absent apps/desktop/src/renderer/features/workspace/hooks/use-video-drop.ts "files[0]"
file apps/desktop/tests/unit-node/renderer/project-store.test.ts
```

### [ ] Fase 2: la línea de tiempo

**Objetivo.** Bajo el escenario, una línea de tiempo con regla, la pista y sus clips, cabezal y zoom.
El zoom va de «todo cabe» a 24 px por fotograma: Ctrl + rueda centrado en el puntero, `+` / `−` o un
deslizador.

**Cambios.**

- `packages/ui/src/lib/timeline-scale.ts` (nuevo): píxeles por fotograma, fotograma bajo un píxel,
  marcas de la regla (horas y minutos lejos, segundos, y cada fotograma con su número cuando caben
  12 px por fotograma).
- `packages/ui/src/components/media/` (nuevos): `Timeline.tsx`, `TimelineRuler.tsx`,
  `TimelineTrack.tsx`, `TimelineClip.tsx` y `TimelinePlayhead.tsx`. Composición en árbol y solo
  tokens: clip sobre `surface-raised`, elegido `surface-selected`, cabezal `accent-solid`.
- `packages/ui/src/index.ts`: los exporta.
- `features/timeline/` (nuevo): `index.ts`, `Timeline.tsx` (conectada al proyecto),
  `TimelineToolbar.tsx` y `lib/zoom.ts`.
- `features/workspace/workspace.slice.ts`: `timelineZoom`; `Editor.tsx` la monta.
- `packages/i18n`: textos en `editor.json`.
- Tests: `packages/ui/tests/lib/timeline-scale.test.ts`, `packages/ui/tests/media/Timeline.test.tsx`
  y `apps/desktop/tests/unit-node/renderer/timeline-zoom.test.ts`.

**No hacer.** No leer el store desde la primitiva: todo entra por props. No forma de onda.

**Cierre.** `pnpm verify`. Con `pnpm dev` y un vídeo de 24 fps: llegar con zoom a ver cada fotograma.

```check
file packages/ui/src/lib/timeline-scale.ts
tested packages/ui/src/lib/timeline-scale.ts
file apps/desktop/src/renderer/features/timeline/lib/zoom.ts
tested apps/desktop/src/renderer/features/timeline/lib/zoom.ts
file packages/ui/tests/lib/timeline-scale.test.ts
file packages/ui/src/components/media/Timeline.tsx
file packages/ui/tests/media/Timeline.test.tsx
contains packages/ui/src/index.ts "TimelineRuler"
file apps/desktop/src/renderer/features/timeline/Timeline.tsx
file apps/desktop/tests/unit-node/renderer/timeline-zoom.test.ts
```

### [ ] Fase 3: cabezal y reproducción

**Objetivo.** La línea de tiempo manda en el reproductor: un clic sitúa el cabezal, Espacio reproduce
y para, ← y → avanzan un fotograma. Reproducir pasa de un clip al siguiente sin tropiezo y salta lo
borrado.

**Cambios.**

- `features/workspace/lib/playback.ts` (nuevo, puro): dado el proyecto y el fotograma, qué medio y
  qué tiempo carga cada elemento y cuándo se intercambian.
- `features/workspace/hooks/player-context.ts`: el reproductor habla en fotogramas (`frame`,
  `seekToFrame`, `step`, `toggle`, `playing`).
- `features/workspace/hooks/use-timeline-player.ts` (nuevo) sustituye a `use-video-player.ts`: dos
  `<video>` por capa y `requestVideoFrameCallback` para confirmar el fotograma pintado.
- `features/workspace/viewer/ViewerStage.tsx`: los elementos del reproductor. Fuera
  `viewer/Transport*.tsx` y `hooks/use-player-keys.ts`: los controles viven en la barra de la línea
  de tiempo.
- `features/timeline/TimelineToolbar.tsx` y `hooks/use-timeline-keys.ts`.
- Tests: `apps/desktop/tests/unit-node/renderer/playback.test.ts` (los casos fijos) y
  `unit-dom/renderer/TimelineToolbar.test.tsx`.

**No hacer.** No mostrar aquí el material procesado: `procesado-visible`.

**Cierre.** `pnpm verify`. Con `pnpm dev`, 24 fps: ir al fotograma 412 con ←, reproducir y cruzar un
corte sin que se vea el cambio de fuente.

```check
file apps/desktop/src/renderer/features/workspace/hooks/use-timeline-player.ts
file apps/desktop/src/renderer/features/workspace/lib/playback.ts
tested apps/desktop/src/renderer/features/workspace/lib/playback.ts
file apps/desktop/tests/unit-node/renderer/playback.test.ts
no-file apps/desktop/src/renderer/features/workspace/hooks/use-video-player.ts
no-file apps/desktop/src/renderer/features/workspace/viewer/TransportSeek.tsx
```

### [ ] Fase 4: cortes, deshacer y exportar

**Objetivo.** Dividir en el cabezal, recortar un borde arrastrando o con flechas, borrar, reordenar y
añadir un medio al final. Deshacer y rehacer con tope de 100 pasos. «Exportar» envía el proyecto y,
mientras dura, el editor queda bloqueado con su avance.

**Cambios.**

- `features/project/lib/edits.ts` (nuevo, puro): `splitAt`, `trimEdge`, `removeClip`, `moveClip`,
  `appendClip`.
- `features/project/lib/history.ts` (nuevo, puro): la pila (`HISTORY_STEPS = 100`) y la agrupación
  de un arrastre en un paso.
- `features/project/store/clip-actions.ts` (nuevo).
- `features/timeline/TimelineClip.tsx`: asas en los bordes que saltan de fotograma en fotograma;
  `hooks/use-clip-drag.ts`.
- `features/export/` (nuevo): `index.ts`, `ExportOverlay.tsx` y `hooks/use-export.ts`;
  `shell/export-store.ts` recibe `export:state`.
- `features/workspace/inspector/footer/ExportButton.tsx` (nuevo) sustituye a `SubmitButtons.tsx` y
  `hooks/use-submit.ts`; `Editor.tsx` queda `inert` mientras exporta.
- Tests: `unit-node/renderer/edits.test.ts`, `history.test.ts` y
  `unit-dom/renderer/ExportButton.test.tsx`.

**No hacer.** No guardar el corte en un preajuste: es de un vídeo. Diálogo de exportar, cancelar,
«Al terminar» y la cola entera: `exportar-y-proyectos`. Hasta entonces la tira de la cola se queda
vacía: ya nadie crea trabajos.

**Cierre.** `pnpm verify`. Con `pnpm dev`, 24 fps: dividir en el 412, borrar lo anterior, mover el
borde a 413 con →, deshacer tres veces y volver al vídeo entero. Exportar tres momentos: el archivo
dura lo previsto y el sonido va en su sitio en los dos cortes.

```check
file apps/desktop/src/renderer/features/project/lib/edits.ts
file apps/desktop/src/renderer/features/project/lib/history.ts
file apps/desktop/src/renderer/features/project/store/clip-actions.ts
file apps/desktop/src/renderer/features/export/ExportOverlay.tsx
file apps/desktop/src/renderer/shell/export-store.ts
file apps/desktop/src/renderer/features/workspace/inspector/footer/ExportButton.tsx
no-file apps/desktop/src/renderer/features/workspace/inspector/footer/SubmitButtons.tsx
file apps/desktop/tests/unit-node/renderer/history.test.ts
tested apps/desktop/src/renderer/features/project/lib/edits.ts
tested apps/desktop/src/renderer/features/project/lib/history.ts
```

### [ ] Fase 5: lienzo y encuadre

**Objetivo.** El lienzo cambia de relación de aspecto y de resolución (por lado corto). Cada clip se
escala y se mueve dentro: a la vista al instante y en la exportación con la misma cuenta. El
inspector muestra el lienzo siempre y, con un clip elegido, su encuadre.

**Cambios.**

- `features/project/lib/canvas.ts` (nuevo, puro): tamaño por relación de aspecto y lado corto.
- `features/project/store/canvas-actions.ts` (nuevo): `setAspect`, `setSize`, `setFraming`.
- `packages/ui/src/components/media/Placement.tsx` (nuevo): zoom y posición por variables CSS;
  exportado por el barril.
- `features/workspace/inspector/canvas/CanvasPanel.tsx` y `inspector/clip/ClipPanel.tsx` (nuevos);
  `InspectorBody.tsx` los coloca según la elección.
- `features/workspace/viewer/ViewerStage.tsx`: el encuadre en la previsualización.
- `apps/desktop/tests/unit-node/renderer/canvas.test.ts`.

**No hacer.** Girar. Arrastrar el cuadro sobre el escenario: los ajustes van en el inspector.

**Cierre.** `pnpm verify`. Con un 16:9 de 1920×1080 pasado a 9:16: escalar hasta cubrir y centrar,
exportar, y el archivo mide 1080×1920 y encuadra igual que la vista.

```check
file apps/desktop/src/renderer/features/project/lib/canvas.ts
file apps/desktop/src/renderer/features/project/store/canvas-actions.ts
file packages/ui/src/components/media/Placement.tsx
file apps/desktop/src/renderer/features/workspace/inspector/canvas/CanvasPanel.tsx
file apps/desktop/src/renderer/features/workspace/inspector/clip/ClipPanel.tsx
file apps/desktop/tests/unit-node/renderer/canvas.test.ts
```

### [ ] Fase 6: el diseño, al día

**Objetivo.** `docs/DESIGN.md` y las referencias de `ui-design` describen la pantalla que existe.

**Cambios.**

- `docs/DESIGN.md`: *Pantallas* (el editor nuevo) y la regla dura 5.
- `skills/ui-design/references/layout.md`: el marco nuevo; `interaction.md`: la reproducción;
  `components.md`: el clip; `tokens.md`: los tamaños nuevos.

**Cierre.** `pnpm verify`. Con `pnpm dev`, en oscuro, claro, cómoda y compacta: la pantalla cuadra
con el documento.

```check
contains docs/DESIGN.md "Medios"
absent docs/DESIGN.md "Sin barra lateral"
absent skills/ui-design/references/layout.md "tira de la cola 48"
```
