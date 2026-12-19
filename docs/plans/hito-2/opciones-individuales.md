# Mejoras de IA como opciones individuales

## Dolor de hoy

Las mejoras son tres tarjetas que se añaden y se ordenan a mano, y una de ellas es una caja
cerrada: «Limpiar imagen» guarda seis arreglos, tres de ellos plegados bajo *Avanzado*
(`features/workspace/inspector/editors/RestoreEditor.tsx:12-25`). Quien quiere solo «Enfocar» tiene
que encender una tarjeta, abrir *Avanzado* y apagar lo demás. El contrato lo refleja:
`jobStepKindSchema` (`packages/contracts/src/job.ts:27`) conoce `restore`, `upscale` e
`interpolate`, y `restoreStepSchema` lleva siete modos dentro, entre ellos `faces`, que no tiene
modelo instalado ni interfaz desde el 2026-12-02.

## Ganancia

Ocho opciones a la vista, siempre en el mismo orden, como en CapCut: cada fila con su casilla junto
al nombre y un chevron al extremo derecho que despliega sus ajustes. Lo técnico va plegado bajo su
propia opción. Por dentro cada opción es un paso de la cadena, aunque compartan modelo.

## Decisiones

- **Orden fijo, decidido por la app, sin arrastrar.** La lista se lee en el orden en que el vídeo
  pasa por ellas: primero limpiar, luego ampliar, luego rematar y al final el movimiento. Las cuatro
  de limpieza conservan el orden que Restore ya aplicaba por dentro:
  1. Suavizar bandas de color
  2. Reducir parpadeo
  3. Quitar ruido
  4. Suavizar ruido residual
  5. Aumentar resolución
  6. Enfocar
  7. Añadir grano de cine
  8. Suavizar movimiento
- **Encendida es estar en la cadena.** Desaparece el «apagado pero guardado» (`off` en
  `workspace.slice.ts:26`).
- **`faces` sale del contrato y del backend.** No tiene modelos ni interfaz: lo que no existe no
  se ofrece.
- **El backend ordena igual**: recibe la lista y la ordena por el mismo criterio antes de planear.

## Fuera

- Encadenar mejoras por clip o por medio.
- Opciones nuevas. Audio con IA y quitar fondo entran cada una con su modelo y su plan.
- Guardar preajustes propios: `preajustes-propios`.

## Librerías antes que código

| Pieza          | Candidata | Versión | Licencia | Publicada | Decisión | Motivo                                                   |
| -------------- | --------- | ------- | -------- | --------- | -------- | -------------------------------------------------------- |
| Fila desplegable | —       | —       | —        | —         | no entra | `DisclosureButton` y `Advanced` de `@enhancr/ui` ya existen. |
| Casilla        | —         | —       | —        | —         | no entra | Un `Switch` pequeño en la fila: no hay `Checkbox` en el paquete y no se inventa uno para esto. |

## Dónde vive cada pieza

- El orden y las ocho clases de paso cruzan renderer, main y Python: `packages/contracts/src/job.ts`.
- Las funciones que cada opción aplica, una por archivo, junto a las que ya corren en VSPipe:
  `backend/src/pipeline/render/`.
- La lista y sus paneles son del inspector: `features/workspace/inspector/options/`.

## Fases

### [x] Fase 1: ocho clases de paso en el contrato y en el backend

**Objetivo.** El contrato admite `deband`, `temporal`, `denoise`, `spatial`, `sharpen` y `grain` como
pasos propios, además de los dos que ya estaban. El backend aplica cada uno. `restore` sigue
existiendo por ahora y se expande a los seis: nada cambia en lo que produce.

**Cambios.**

- `packages/contracts/src/job.ts`: `OPTION_ORDER`, las seis clases nuevas con sus parámetros (los
  mismos números que hoy llevan los modos) y `jobStepKindSchema` ampliado. `faces` desaparece.
- `packages/contracts/tests/job.test.ts`: cada clase se valida y la lista se ordena por
  `OPTION_ORDER`.
- `backend/src/pipeline/render/restore.py` se parte en `deband.py`, `temporal.py`, `denoise.py`,
  `spatial.py`, `sharpen.py` y `grain.py` (nuevos, corren en VSPipe); `steps.py` los registra en
  `_STEPS`. `render/faces.py` y lo que solo lo servía salen.
- `backend/src/pipeline/render/plan.py`: `_step` despacha las ocho clases y ordena por
  `OPTION_ORDER`; `restore` se expande a los seis pasos que tenga encendidos.
- `backend/src/pipeline/render/legs.py`: `_runs` cuenta el modelo de `denoise`.
- `backend/tests/render/test_plan.py`, `test_legs.py`; en `backend/tests/test_job.py` el caso de
  `faces` se retira.

**No hacer.** No tocar la interfaz: sigue enviando `restore`.

**Cierre.** `pnpm verify` y `pnpm py:test:gpu`.

```check
contains packages/contracts/src/job.ts "OPTION_ORDER"
contains packages/contracts/src/job.ts "denoiseStepSchema"
absent packages/contracts/src/job.ts "facesModeSchema"
file backend/src/pipeline/render/deband.py
file backend/src/pipeline/render/temporal.py
file backend/src/pipeline/render/denoise.py
file backend/src/pipeline/render/spatial.py
file backend/src/pipeline/render/sharpen.py
file backend/src/pipeline/render/grain.py
contains backend/src/pipeline/render/steps.py "import deband"
no-file backend/src/pipeline/render/restore.py
no-file backend/src/pipeline/render/faces.py
absent backend/src/pipeline/render/legs.py "restore"
```

### [x] Fase 2: la lista de ocho opciones

**Objetivo.** El inspector muestra las ocho opciones siempre, en orden, con la frase de para qué
sirven. La casilla junto al nombre las enciende; el chevron al extremo derecho de la fila despliega
sus ajustes. El ajuste principal queda a la vista y lo técnico plegado bajo la propia opción. Los
preajustes de serie encienden varias a la vez.

**Cambios.**

- `features/workspace/lib/option-list.ts` (nuevo): `toggleOption`, `patchOption`, `optionOf`.
- `features/workspace/workspace.slice.ts` y `store/chain-actions.ts`: fuera `off`, `add`, `remove`,
  `move` y `order`; entra `setOption`. `store/run-actions.ts` y `view-actions.ts` envían `steps`
  tal cual. `workspace-selectors.ts` pierde `selectOff` y `selectIsOn`.
- `features/workspace/inspector/options/` (nuevo): `OptionsList.tsx`, `OptionRow.tsx` y un panel
  por opción (`DebandPanel`, `TemporalPanel`, `DenoisePanel`, `SpatialPanel`, `SharpenPanel`,
  `GrainPanel`, `UpscalePanel`, `InterpolatePanel`), nacidos de los editores de hoy.
- Se retiran `inspector/body/AddStep.tsx`, `body/StepCards.tsx`, `step/*`, `editors/Restore*.tsx`,
  `editors/restore/*`, `editors/Upscale*.tsx`, `editors/Interpolate*.tsx` y `editors/StrengthSlider.tsx`
  pasa a `options/`.
- `features/workspace/lib/steps.ts` y `lib/presets.ts`: construyen pasos sueltos en orden.
- `shell/job-summary.ts` se parte: `modelFor` y `stepSummary` pasan a
  `features/workspace/lib/summary.ts`, que ya dice lo que hace un paso; `recipeOf` y `recipeSteps`
  solo sirven a la cola y salen con ella.
- `packages/i18n/src/lang/{en,es}/workspace.json`: `option.*`; fuera las claves de la caja cerrada.
- Tests: `apps/desktop/tests/unit-node/renderer/option-list.test.ts` (nuevo), y se ajustan
  `steps.test.ts`, `presets.test.ts`, `workspace-store.test.ts` y `summary.test.ts`.

**No hacer.** No mostrar aún el estado de procesado de cada opción: llega con `procesado-visible`.

**Cierre.** `pnpm verify`. Con `pnpm dev`, en oscuro y claro: las ocho filas en orden, el chevron al
extremo de la fila, y un preajuste enciende las suyas.

```check
file apps/desktop/src/renderer/features/workspace/inspector/options/OptionsList.tsx
tested apps/desktop/src/renderer/features/workspace/inspector/options/OptionsList.tsx
file apps/desktop/src/renderer/features/workspace/inspector/options/OptionRow.tsx
tested apps/desktop/src/renderer/features/workspace/inspector/options/OptionRow.tsx
no-file apps/desktop/src/renderer/features/workspace/inspector/editors/RestoreEditor.tsx
no-file apps/desktop/src/renderer/features/workspace/inspector/body/AddStep.tsx
absent apps/desktop/src/renderer/features/workspace/workspace.slice.ts "off:"
matches packages/i18n/src/lang/es/workspace.json /"option": \{/
absent packages/i18n/src/lang/es/workspace.json "faces"
tested apps/desktop/src/renderer/features/workspace/lib/option-list.ts
```

### [x] Fase 3: fuera `restore`

**Objetivo.** El contrato y el backend ya solo conocen las ocho clases. Lo que queda en disco de la
cola vieja con un `restore` se descarta al leerse, como cualquier entrada que no valida.

**Cambios.**

- `packages/contracts/src/job.ts`: `restoreStepSchema` y los esquemas de sus modos se retiran del
  contrato; `packages/contracts/tests/job.test.ts` lo comprueba.
- `backend/src/pipeline/render/plan.py`: fuera la expansión de `restore`.
- `backend/tests/support/backend.py` y `tests/test_job*.py`: los pasos se escriben sueltos.

**No hacer.** No tocar `job.ts` más allá de los esquemas de `restore`: el archivo se queda con su
nombre hasta cerrar el hito.

**Cierre.** `pnpm verify` y `pnpm py:test:gpu`.

```check
absent packages/contracts/src/job.ts "restoreStepSchema"
absent backend/src/pipeline/render/plan.py "RESTORE_MODES"
matches backend/tests/test_job_chain.py /"kind": "denoise"/
```

### [x] Fase 4: una opción que no sirve se ve bloqueada con su motivo

**Objetivo.** «Aumentar resolución» y «Suavizar movimiento» se bloquean con su motivo cuando el
vídeo no las necesita o se pasaría de 4K o de 60 fps, como hoy se rechazaban en el menú de añadir.
La fila se ve igual, en gris, y explica.

**Cambios.**

- `features/workspace/lib/option-limits.ts` (nuevo): parte de `lib/submit-block.ts` y
  `lib/steps.ts` lo que decide si una opción sirve para este vídeo.
- `features/workspace/inspector/options/OptionRow.tsx`: estado bloqueado con su motivo.
- `apps/desktop/tests/unit-node/renderer/option-limits.test.ts` (nuevo).

**Cierre.** `pnpm verify`. Con `pnpm dev` y un vídeo en 4K: la fila de ampliar se ve bloqueada y
dice por qué.

```check
file apps/desktop/src/renderer/features/workspace/lib/option-limits.ts
tested apps/desktop/src/renderer/features/workspace/lib/option-limits.ts
contains apps/desktop/src/renderer/features/workspace/inspector/options/OptionRow.tsx "blocked"
```

## Deudas

- El import-linter solo vigila `plan.py` y `plan_inputs.py` frente a VapourSynth: `enhance.py`,
  `legs.py` y `sizing.py` pueden importarlo sin que ningún gate lo vea.
- El fixture `fake_runtime` vive dos veces (`test_plan.py` y `test_plan_classes.py`): un `conftest`
  lo tendría una vez.
- La categoría de modelo `restore` (`modelCategorySchema`, el catálogo del backend y la pantalla de
  modelos) nombra a la familia de denoisers, ya sin relación con el paso `restore`: renombrarla es un
  cambio de contrato y de catálogo que ningún plan pide.
- `shell/job-summary.ts` importa el barrel de `features/workspace` y reexporta `modelFor` a la cola
  vieja: transitorio hasta que la cola salga con su plan.
- A 1360×860 caben la tarjeta del vídeo y las ocho filas; en el tamaño mínimo de ventana (1024×640)
  el inspector se desplaza para enseñarlas todas.
- `packages/contracts/src/saved-chain.ts` solo existe para leer los proyectos que una versión
  anterior guardó con el paso agrupado: cada arreglo encendido vuelve como paso propio. Sale
  cuando ya no quede ninguno en disco. La cola vieja, en cambio, se descarta, como decidió esta
  fase: un trabajo se vuelve a lanzar y un proyecto no.
- Una opción encendida que dejó de servir al vídeo —se cargó otro, o su tamaño se pasó del tope—
  no se marca en su fila: solo lo dice el pie al mandar, como hasta ahora.
