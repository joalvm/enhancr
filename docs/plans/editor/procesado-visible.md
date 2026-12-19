# El procesado de la IA, a la vista

## Dolor de hoy

La IA solo se ve en el archivo final, o en una vista previa de unos segundos: `services/preview.ts`
renderiza un tramo con `preview` (`packages/contracts/src/job.ts:178`) y el resto del vídeo queda
como estaba. El inspector no dice qué está hecho, qué falta ni qué falló.

## Ganancia

Al encender una mejora, los clips se procesan solos en segundo plano, bloque a bloque, sobre el
material de `cimientos-del-editor`. El escenario muestra lo ya hecho mientras llega; la línea de
tiempo marca pendiente, en curso, hecho y fallido; cada opción lleva su estado. Deshacer recupera
al instante lo que ya estaba hecho.

## Decisiones

- **Se procesa todo, sin pedirlo.** Cada cambio en la cadena marca los clips y arranca tras una
  pausa corta (`SETTLE_MS = 1500`), para no reprocesar por cada deslizador.
- **Orden**: primero el clip bajo el cabezal —desde su bloque hasta el final del clip, y luego desde
  el principio—; después el resto en orden de línea de tiempo. Se fija al encolar: mover el cabezal
  no reordena.
- **Ningún bloque se interrumpe.** Al cambiar, el bloque en curso termina y sigue el nuevo estado.
- **Una receta por medio**: la huella de los pasos (`recipe.ts`). El material de otra receta no se
  toca mientras el proyecto está abierto: deshacer lo encuentra hecho.
- **La capa procesada sigue el reloj del original**, como hoy la vista previa
  (`hooks/use-result-sync.ts`): no lleva sonido propio.
- **La cadena nunca se bloquea mientras procesa.** «Detener» parado donde está.
- **En la interfaz, «segmento».** El código dice bloque (`blocks`); los textos dicen «segmento»
  («Procesando 3 de 12 segmentos»), porque la app ya llama «bloques» a las teselas.
- **Al cerrar el proyecto** se suelta el material de las recetas que el estado actual no usa.
- **Sin disco, se para y se dice**: si el backend responde `disk-space`, el procesado se detiene
  con su motivo. Nada se borra solo.

## Fuera

- Reordenar en curso según el cabezal.
- Avisos del sistema y progreso en la barra de tareas: `escritorio-nativo`.
- Audio procesado: la IA de audio entra con su modelo y su plan.
- Una cifra de espacio en disco por proyecto: se mide en `validacion-y-medidas`.

## Librerías antes que código

| Pieza      | Candidata | Versión | Licencia | Publicada | Decisión | Motivo                                     |
| ---------- | --------- | ------- | -------- | --------- | -------- | ------------------------------------------ |
| Huella     | —         | —       | —        | —         | no entra | Web Crypto del runtime, en `recipe.ts`.    |
| Capa de vídeo | —      | —       | —        | —         | no entra | Dos `<video>` y el reloj del original.     |

## Dónde vive cada pieza

- Qué bloques pide el proyecto y en qué orden: `features/project/lib/wanted.ts` (puro).
- El estado del procesado, compartido por título, línea de tiempo e inspector: `shell/processing-store.ts`.
- La píldora de la barra de título y el efecto que pide el procesado: `features/processing/`.
- La capa procesada y su sincronía: `features/workspace/viewer/` y `features/workspace/hooks/`.

## Fases

### [ ] Fase 1: qué necesita el proyecto

**Objetivo.** Al cambiar la cadena, el renderer calcula los bloques que pide el proyecto, en orden,
y se los pasa a main; tras la pausa se procesan solos. La barra de título dice cuántos llevan.

**Cambios.**

- `features/project/lib/wanted.ts` (nuevo, puro): los bloques de cada clip y el orden decidido.
- `shell/processing-store.ts` (nuevo): el estado que llega en `processing:state` y lo hecho
  (`processing:inventory`).
- `features/processing/` (nuevo): `index.ts`, `ProcessingStatus.tsx` (la píldora del título) y
  `hooks/use-processing-target.ts` (pide el procesado con la pausa).
- `app/App.tsx` y `chrome/titlebar/TitleBar.tsx`: la píldora del procesado entra donde hoy está la
  de la cola, que sale con ella (`exportar-y-proyectos`).
- `packages/i18n`: textos en `editor.json`.
- Tests: `unit-node/renderer/wanted.test.ts` y `unit-dom/renderer/ProcessingStatus.test.tsx`.

**No hacer.** No pintar todavía el resultado: fase 2.

**Cierre.** `pnpm verify`. Con `pnpm dev`: encender «Enfocar» y ver la píldora contar bloques.

```check
file apps/desktop/src/renderer/features/project/lib/wanted.ts
tested apps/desktop/src/renderer/features/project/lib/wanted.ts
file apps/desktop/src/renderer/shell/processing-store.ts
file apps/desktop/src/renderer/features/processing/ProcessingStatus.tsx
file apps/desktop/tests/unit-node/renderer/wanted.test.ts
```

### [ ] Fase 2: lo hecho se ve en el escenario

**Objetivo.** Sobre el original, una capa reproduce los bloques ya hechos: cambia al siguiente con
el elemento precargado y sigue el reloj del original. Donde no hay bloque hecho se ve el original.
*Resultado* y *Comparar* se encienden cuando el bloque bajo el cabezal está hecho.

**Cambios.**

- `features/workspace/lib/playback.ts`: del fotograma al archivo de bloque y al instante dentro de
  él.
- `features/workspace/viewer/ProcessedLayer.tsx` (nuevo) y `hooks/use-block-sync.ts` (nuevo, nace de
  `use-result-sync.ts`).
- `features/workspace/viewer/ViewerStage.tsx`, `ViewModes.tsx` y `StageLabels.tsx`.
- `apps/desktop/tests/unit-node/renderer/playback.test.ts` crece con bloques.

**No hacer.** No pintar el estado en la línea de tiempo: fase 3.

**Cierre.** `pnpm verify`. Con `pnpm dev`: encender «Aumentar resolución» y reproducir: la parte
hecha se ve ampliada y el resto todavía no.

```check
file apps/desktop/src/renderer/features/workspace/viewer/ProcessedLayer.tsx
file apps/desktop/src/renderer/features/workspace/hooks/use-block-sync.ts
no-file apps/desktop/src/renderer/features/workspace/hooks/use-result-sync.ts
```

### [ ] Fase 3: el estado en la línea de tiempo y en la opción

**Objetivo.** Cada clip muestra cuánto tiene hecho, en curso o fallido, y una etiqueta corta
(«Pendiente», «Procesando», «Hecho», «Error»). La opción encendida lleva su estado, y «Detener»
para el procesado en curso.

**Cambios.**

- `features/timeline/TimelineClip.tsx`: la franja de avance y la etiqueta.
- `features/processing/` (nuevos): `ProcessingStop.tsx`, `lib/clip-state.ts` y
  `hooks/use-processing-keys.ts`.
- `features/workspace/inspector/options/OptionRow.tsx`: el estado de la opción.
- `packages/i18n`: textos en `editor.json`.
- Tests: `unit-node/renderer/clip-state.test.ts`.

**No hacer.** No bloquear la opción: se edita siempre.

**Cierre.** `pnpm verify`. Con `pnpm dev`: el clip bajo el cabezal se llena de adelante hacia atrás
del cabezal y la etiqueta pasa por los cuatro estados.

```check
file apps/desktop/src/renderer/features/processing/ProcessingStop.tsx
file apps/desktop/src/renderer/features/processing/lib/clip-state.ts
tested apps/desktop/src/renderer/features/processing/lib/clip-state.ts
file apps/desktop/tests/unit-node/renderer/clip-state.test.ts
contains apps/desktop/src/renderer/features/workspace/inspector/options/OptionRow.tsx "processing"
```

### [ ] Fase 4: al cerrar, se suelta lo que no se usa

**Objetivo.** Al cerrar el proyecto (o la app), el historial se pierde y el material de las recetas
que el estado actual no usa se borra. Al reabrir, deshacer no tiene nada atrás y lo hecho sigue
ahí. Sin disco, el procesado se para y se dice.

**Cambios.**

- `packages/contracts/src/ipc.ts`: `project:prune`.
- `apps/desktop/src/main/services/projects.ts`: `prune`, que conserva la receta del proyecto.
- `apps/desktop/src/main/ipc-projects.ts`: el comando.
- `features/project/store/project-actions.ts`: `close` vacía el historial y pide la limpieza; al
  abrir, el historial nace vacío.
- `features/processing/hooks/use-processing-target.ts`: `disk-space` detiene y deja el motivo.
- `packages/i18n`: textos en `editor.json`.
- Tests: `apps/desktop/tests/unit-node/services/projects.test.ts` crece; `project-store.test.ts`.

**No hacer.** No borrar al cambiar la cadena con el proyecto abierto: deshacer tiene que encontrar
lo hecho.

**Cierre.** `pnpm verify`. Con `pnpm dev`: encender una mejora, cambiarla, cerrar y abrir el
proyecto: Ctrl Z no hace nada y la carpeta del proyecto solo trae la receta actual.

```check
contains packages/contracts/src/ipc.ts "project:prune"
contains apps/desktop/src/main/ipc-projects.ts "prune"
```

### [ ] Fase 5: fuera la vista previa por tramo

**Objetivo.** Ya no hace falta pedir una vista previa: lo hecho se ve solo. *Comparar* enfrenta el
original con el resultado donde esté hecho.

**Cambios.**

- Se retiran `apps/desktop/src/main/services/preview.ts`, `apps/desktop/tests/unit-node/services/preview.test.ts`
  y `preview-folder.test.ts`, los comandos `preview:start` y `preview:cancel` y el evento
  `preview:state`, `features/workspace/viewer/PreviewButton.tsx` y `PreviewStatus.tsx`,
  `hooks/use-preview-loop.ts`, `lib/preview.ts` y `preview` en `jobSpecSchema`.
- `packages/i18n`: fuera sus textos; `apps/desktop/tests/unit-dom/renderer/PreviewStatus.test.tsx`.
- `docs/DESIGN.md` y `skills/ui-design/references/interaction.md`: *Vista previa y comparar* pasa a
  decir lo que hay.

**Cierre.** `pnpm verify`. Con `pnpm dev`: *Comparar* funciona sin pedir nada.

```check
no-file apps/desktop/src/main/services/preview.ts
no-file apps/desktop/src/renderer/features/workspace/viewer/PreviewButton.tsx
absent packages/contracts/src/ipc.ts "preview:start"
absent docs/DESIGN.md "Previsualizar"
```
