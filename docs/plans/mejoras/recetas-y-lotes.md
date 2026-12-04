# Reusar recetas: preajustes propios y varios vídeos a la vez

## Dolor de hoy

Los cuatro preajustes (`PRESET_IDS` en `features/workspace/workspace.slice.ts`: `vhs`, `uhd`,
`smooth`, `anime`) arman la cadena de un clic, pero una receta afinada a mano (modelo concreto,
intensidad, bloques, formato de salida) se pierde al cerrar la app o al abrir otro tipo de vídeo.
`PresetSelect.tsx` solo ofrece los de serie y «Personalizado» deshabilitado. Quien procesa siempre
el mismo tipo de material rehace la misma cadena paso a paso cada vez.

Además, **un vídeo cada vez**: `use-video-drop.ts` toma solo `dataTransfer.files[0]` y «Elegir video»
abre con `properties: ['openFile']` (`main/ipc.ts`, línea ~111). Aplicar la misma receta a una
carpeta de capítulos obliga a abrir, enviar y repetir.

## Ganancia

«Guardar como preajuste…» guarda la cadena y el formato de salida con un nombre; aparecen en el
selector de preajustes bajo «Tus preajustes», se aplican de un clic y se renombran o borran desde
ahí. Soltar o elegir varios vídeos los encola todos con la receta actual.

## Fuera

- Exportar o compartir preajustes entre equipos.
- Preajustes que se recalculan por vídeo como los de serie (`presetSteps`): los propios guardan
  pasos tal cual.

## Librerías antes que código

| Pieza            | Decisión | Motivo                                                                                          |
| ---------------- | -------- | ----------------------------------------------------------------------------------------------- |
| Persistencia     | no entra | `SettingsStore` (`apps/desktop/src/main/services/settings.ts`) ya guarda de forma atómica, valida con zod y difunde `settings:set`. Un archivo y un IPC propios no dan nada más. |
| Formulario       | no entra | `Dialog` (`short-config-form`) y `Field` de `@enhancr/ui`.                                      |
| Varios archivos  | no entra | `multiSelections` del diálogo de Electron y `DataTransfer.files`.                               |

## Dónde vive cada pieza

- La forma de un preajuste propio cruza renderer → main → disco: `packages/contracts/src/settings.ts`
  (`userPresetSchema`, y `presets` en `appSettingsSchema`).
- Pasar de la cadena del editor a un preajuste y de vuelta es lógica del editor:
  `features/workspace/lib/presets.ts`.
- Leer los preajustes guardados es un selector de `shell/settings-store.ts`, junto a los demás.
- Armar un `JobSpec` por vídeo del lote es una acción del editor (`store/run-actions.ts`), con el
  mismo sondeo (`media:probe`) que al abrir uno.

## Fases

### [ ] Fase 1: el contrato guarda preajustes propios

**Objetivo.** Los ajustes admiten una lista de preajustes propios validada en los dos lados.

**Cambios.**

- `packages/contracts/src/settings.ts`: `userPresetSchema` con `id` (uuid), `name` (1–40
  caracteres, recortado), `steps` (pasos de `jobStepSchema` sin depender de sus ids) y `output`
  (contenedor, códec y calidad, sin carpeta); `presets: z.array(userPresetSchema).max(50).default([])`
  en `appSettingsSchema`. Exportado por el barril.
- `packages/contracts/tests/`: un preajuste válido, nombre vacío, más de 50, y que unos ajustes sin
  `presets` siguen leyéndose.

**No hacer.** No tocar la interfaz.

**Cierre.** `pnpm verify`.

```check
contains packages/contracts/src/settings.ts "userPresetSchema"
matches packages/contracts/tests /userPreset/
```

### [ ] Fase 2: guardar la receta actual como preajuste

**Objetivo.** El menú de la cabecera del inspector ofrece «Guardar como preajuste…»; un diálogo
corto pide el nombre (propuesto: el resumen de la cadena, «Limpiar · 2× · 60 fps») y lo guarda.
Con un nombre ya usado, pregunta si lo reemplaza.

**Cambios.**

- `features/workspace/lib/presets.ts`: funciones puras cadena + salida → preajuste propio y
  preajuste propio → pasos con ids nuevos; tests en `apps/desktop/tests/unit-node/renderer/`.
- `features/workspace/inspector/header/`: la entrada del menú y el diálogo (`Dialog`, `Field`,
  primario «Guardar»), que escribe con la acción de ajustes que ya existe.
- `workspace.json` en/es: `savePreset`, `presetName`, `presetReplace`.

**No hacer.** No listar todavía los guardados en el selector (fase 3).

**Cierre.** `pnpm verify`. Con `pnpm dev`: guardar una receta y ver en `settings.json` de
`userData` el preajuste.

```check
contains apps/desktop/src/renderer/features/workspace/lib/presets.ts "UserPreset"
contains packages/i18n/src/lang/es/workspace.json "savePreset"
```

### [ ] Fase 3: elegir un preajuste propio

**Objetivo.** El selector de preajustes muestra los de serie y, separados bajo «Tus preajustes»,
los propios. Elegir uno arma su cadena y su formato de salida; tocar un paso lo vuelve
«Personalizado» como con los de serie. Un paso cuyo modelo ya no está instalado se marca como hoy
se marca un modelo que falta.

**Cambios.**

- `shell/settings-store.ts`: `selectUserPresets`.
- `features/workspace/inspector/header/PresetSelect.tsx`: opciones de los dos grupos; el valor
  elegido distingue de serie (`PresetId`) y propio (`id`).
- `features/workspace/workspace.slice.ts` y su acción de aplicar preajuste: el preajuste activo
  puede ser propio.
- `workspace.json` en/es: `yourPresets`.

**No hacer.** No recalcular un preajuste propio según el vídeo.

**Cierre.** `pnpm verify`. Con `pnpm dev`: abrir otro vídeo, elegir el preajuste guardado; la cadena
y la salida quedan como se guardaron.

```check
matches apps/desktop/src/renderer /selectUserPresets/
contains packages/i18n/src/lang/es/workspace.json "yourPresets"
```

### [ ] Fase 4: renombrar y borrar preajustes propios

**Objetivo.** Junto al selector, un menú «Tus preajustes» con «Renombrar…» y «Borrar…» para el
preajuste propio activo. Borrar pide confirmación (no se puede deshacer); renombrar reutiliza el
diálogo de la fase 2.

**Cambios.**

- `features/workspace/inspector/header/`: el menú y la confirmación (`Dialog` de alerta, foco
  inicial en «Cancelar»).
- `workspace.json` en/es: `renamePreset`, `deletePreset`, `deletePresetConfirm`.

**No hacer.** No permitir borrar los de serie.

**Cierre.** `pnpm verify`. Con `pnpm dev`: renombrar y borrar; el selector se actualiza y el
cambio dura al reabrir.

```check
contains packages/i18n/src/lang/es/workspace.json "renamePreset"
contains packages/i18n/src/lang/es/workspace.json "deletePreset"
```

### [ ] Fase 5: varios vídeos a la vez, con la misma receta

**Objetivo.** Soltar varios vídeos o elegir varios en «Elegir video» abre el primero en el editor
y ofrece «Añadir N vídeos a la cola» con la receta actual. Si la receta es un preajuste de serie, se calcula
para cada vídeo (Ampliar a 4K da pasadas distintas a 480p y a 1080p); si es propia o personalizada,
se aplica tal cual. Los cortes del editor de cortes no se aplican a los demás.

**Cambios.**

- `apps/desktop/src/main/ipc.ts`: el diálogo de abrir admite `multiSelections` y devuelve la lista.
- `features/workspace/hooks/use-video-drop.ts`: toma todos los archivos con extensión de vídeo.
- `features/workspace/store/run-actions.ts`: acción de lote que sondea cada vídeo (el mismo IPC de
  `probe` que al abrir), arma su `JobSpec` (con `presetSteps` si hay preajuste) y crea los trabajos
  en orden; los que no se pueden leer se cuentan y se dicen al final.
- Una barra en el inspector, sobre *Salida*: «N vídeos más · Añadir a la cola · Descartar».
- `workspace.json` en/es: `batch`, `batchAdd`, `batchSkipped`.
- Test de la acción de lote con preajuste y con receta personalizada.

**No hacer.** No abrir una lista de fuentes en el editor.

**Cierre.** `pnpm verify`. Con `pnpm dev`: soltar tres vídeos, «Añadir 3 vídeos a la cola»; la cola
muestra tres trabajos con la misma receta.

```check
contains apps/desktop/src/main/ipc.ts "multiSelections"
absent apps/desktop/src/renderer/features/workspace/hooks/use-video-drop.ts "files[0]"
contains packages/i18n/src/lang/es/workspace.json "batchAdd"
```
