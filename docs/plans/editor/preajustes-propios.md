# Preajustes propios: guardar una cadena y volver a ella

## Dolor de hoy

Los cuatro preajustes de serie arman la cadena de un clic (`presetSteps` en
`features/workspace/lib/presets.ts`, elegidos en `inspector/header/PresetSelect.tsx`), pero una
cadena afinada a mano —modelo concreto, intensidad, opciones sueltas— se pierde al cerrar el
proyecto. El selector solo ofrece los de serie y «Personalizado» deshabilitado. Quien mejora
siempre el mismo tipo de material rehace la misma cadena opción por opción.

## Ganancia

«Guardar como preajuste…» guarda las opciones encendidas y sus ajustes con un nombre; aparece en el
selector bajo «Tus preajustes», se aplica de un clic y se renombra o se borra desde ahí.

## Decisiones

- **Un preajuste es una cadena, nada más.** Guarda los pasos tal cual: no los cortes (son de un
  vídeo) ni el formato de exportación (lo recuerda el proyecto).
- **Vive en los ajustes de la app**, no en el proyecto: sirve para cualquier proyecto.
- **No se recalcula por vídeo.** Los de serie sí (`presetSteps`); los propios guardan pasos.
- **El preajuste activo se deduce**, no se guarda: el que coincide con las opciones del proyecto, o
  ninguno («Personalizado»).
- **Una opción cuyo modelo ya no está instalado se marca** como hoy se marca un modelo que falta.

## Fuera

- Compartir o importar preajustes entre equipos.
- Varios vídeos a la vez con la misma cadena: se abre otro proyecto y se elige el preajuste.

## Librerías antes que código

| Pieza            | Candidata | Versión | Licencia | Publicada | Decisión | Motivo                                                                                             |
| ---------------- | --------- | ------- | -------- | --------- | -------- | -------------------------------------------------------------------------------------------------- |
| Persistencia     | —         | —       | —        | —         | no entra | `SettingsStore` (`apps/desktop/src/main/services/settings.ts`) ya guarda de forma atómica, valida con zod y difunde `settings:set`. |
| Formulario       | —         | —       | —        | —         | no entra | `Dialog` y `Field` de `@enhancr/ui`.                                                               |

## Dónde vive cada pieza

- La forma de un preajuste cruza renderer → main → disco: `packages/contracts/src/settings.ts`
  (`userPresetSchema`, y `presets` en `appSettingsSchema`).
- Pasar de la cadena al preajuste y de vuelta es lógica del inspector:
  `features/workspace/lib/presets.ts`.
- Leer los preajustes guardados es un selector de `shell/settings-store.ts`, junto a los demás.
- El selector y su menú son de la cabecera del inspector: `features/workspace/inspector/header/`.

## Fases

### [ ] Fase 1: el contrato guarda preajustes propios

**Objetivo.** Los ajustes admiten una lista de preajustes propios validada en los dos lados.

**Cambios.**

- `packages/contracts/src/settings.ts`: `userPresetSchema` con `id` (uuid), `name` (1–40
  caracteres, recortados) y `steps` (las clases de paso de `jobStepSchema`, sin sus ids; al menos
  uno); `presets: z.array(userPresetSchema).max(50).default([])` en `appSettingsSchema`. Exportado
  por el barril.
- `packages/contracts/tests/user-presets.test.ts` (nuevo): un preajuste válido, nombre vacío, más
  de 50, y que unos ajustes sin `presets` siguen leyéndose.

**No hacer.** No tocar la interfaz.

**Cierre.** `pnpm verify`.

```check
contains packages/contracts/src/settings.ts "userPresetSchema"
file packages/contracts/tests/user-presets.test.ts
```

### [ ] Fase 2: guardar la cadena actual como preajuste

**Objetivo.** El menú de la cabecera del inspector ofrece «Guardar como preajuste…»; un diálogo
corto pide el nombre (propuesto: las opciones encendidas, «Enfocar · 2× · 60 fps») y lo guarda.
Con un nombre ya usado, pregunta si lo reemplaza.

**Cambios.**

- `features/workspace/lib/presets.ts`: `toUserPreset` (cadena → preajuste propio), `fromUserPreset`
  (preajuste → pasos) y el nombre propuesto; tests en
  `apps/desktop/tests/unit-node/renderer/presets.test.ts`.
- `features/workspace/inspector/header/`: la entrada del menú y el diálogo (`Dialog`, `Field`,
  primario «Guardar»), que escribe con la acción de ajustes que ya existe.
- `workspace.json` en/es: `savePreset`, `presetName`, `presetReplace`.

**No hacer.** No listar todavía los guardados en el selector (fase 3).

**Cierre.** `pnpm verify`. Con `pnpm dev`: guardar una cadena y ver en `settings.json` de
`userData` el preajuste.

```check
contains apps/desktop/src/renderer/features/workspace/lib/presets.ts "UserPreset"
contains packages/i18n/src/lang/es/workspace.json "savePreset"
```

### [ ] Fase 3: elegir un preajuste propio

**Objetivo.** El selector de preajustes muestra los de serie y, separados bajo «Tus preajustes»,
los propios. Elegir uno enciende sus opciones con sus ajustes; tocar una opción lo vuelve
«Personalizado», como con los de serie.

**Cambios.**

- `shell/settings-store.ts`: `selectUserPresets`.
- `features/workspace/lib/presets.ts`: `activePreset`, que deduce el preajuste activo de las
  opciones del proyecto.
- `features/workspace/inspector/header/PresetSelect.tsx`: opciones de los dos grupos.
- `workspace.json` en/es: `yourPresets`.

**No hacer.** No recalcular un preajuste propio según el vídeo.

**Cierre.** `pnpm verify`. Con `pnpm dev`: abrir otro proyecto, elegir el preajuste guardado; las
opciones quedan como se guardaron.

```check
contains apps/desktop/src/renderer/shell/settings-store.ts "selectUserPresets"
contains packages/i18n/src/lang/es/workspace.json "yourPresets"
```

### [ ] Fase 4: renombrar y borrar preajustes propios

**Objetivo.** Junto al selector, un menú «Tus preajustes» con «Renombrar…» y «Borrar…» para el
preajuste propio activo. Borrar pide confirmación (no se puede deshacer: no es un cambio del
proyecto); renombrar reutiliza el diálogo de la fase 2.

**Cambios.**

- `features/workspace/inspector/header/`: el menú y la confirmación (`Dialog` de alerta, foco
  inicial en «Cancelar»).
- `workspace.json` en/es: `renamePreset`, `deletePreset`, `deletePresetConfirm`.

**No hacer.** No permitir borrar los de serie. No entrar en el historial de deshacer.

**Cierre.** `pnpm verify`. Con `pnpm dev`: renombrar y borrar; el selector se actualiza y el
cambio dura al reabrir.

```check
contains packages/i18n/src/lang/es/workspace.json "renamePreset"
contains packages/i18n/src/lang/es/workspace.json "deletePreset"
```
