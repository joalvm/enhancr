# Ajustes y Modelos: un dato en un sitio, cuatro grupos y la preparación explicada

## Dolor de hoy

El editor y sus diálogos siguen el diseño, pero Ajustes y Modelos no cuentan lo que hay:

1. **Dos controles para una decisión.** `features/settings/AppearanceSection.tsx` pide «Modo de
   tema» (Sistema / Manual) y después «Tema», o «Tema de día» y «Tema de noche». El contrato
   (`packages/contracts/src/settings.ts`, `appearanceSettingsSchema`) guarda `themeMode`, `theme`,
   `dayTheme` y `nightTheme`, y `packages/prefs/src/theme/resolve-theme.ts` los combina. La persona
   quiere elegir «oscuro, claro o como el sistema» y, aparte, si quiere alto contraste.
2. **El mismo dato en dos sitios.** La carpeta de salida se cambia en el diálogo de exportar y en
   Ajustes (`SettingsDialog.tsx`, `PathField` con `use-output-folder`). «Abrir carpeta de modelos»
   está en Modelos (`ModelsHeader.tsx`) y en Ajustes (`RuntimeFacts.tsx`).
3. **Ajustes en una sola columna sin orden.** Apariencia, carpeta, «Nuevas mejoras» y «Detalles
   técnicos» van seguidos; las rutas de Python y VSPipe pesan lo mismo que el idioma.
4. **«Optimizar» no se entiende.** `models.json` dice «Optimizar», «Aún sin optimizar» y la fase
   «Compilando». No se ve cuánto falta ni que tarda minutos, y la fila no muestra progreso aunque
   el backend emite `engine.progress` (`parsing`, `building`, `refitting`, `done`).
5. **El primer procesado con un modelo sin preparar tarda sin aviso.** `modelInfoSchema.engineReady`
   ya dice si el motor existe, pero las opciones no lo usan: la persona enciende una mejora y el
   proyecto se queda minutos sin que llegue el primer segmento.

## Ganancia

Un control para el tema y un interruptor para el contraste; cada dato en un solo sitio; Ajustes en
cuatro grupos; Modelos explica qué hace preparar un modelo y muestra su avance; la opción avisa
antes de procesar si su modelo se preparará la primera vez.

## Fuera

- Navegación por pestañas en Ajustes: con cuatro grupos basta el desplazamiento.
- Medir y mostrar la duración real de cada preparación: «unos minutos» basta hasta tener datos.

## Librerías antes que código

| Pieza                          | Candidata | Versión | Licencia | Publicada | Decisión | Motivo                                                                   |
| ------------------------------ | --------- | ------- | -------- | --------- | -------- | ------------------------------------------------------------------------ |
| Migrar ajustes guardados       | —         | —       | —        | —         | no entra | `z.preprocess` de zod, ya en el repo, traduce el formato viejo al leer.  |
| Grupos y plegado de Ajustes    | —         | —       | —        | —         | no entra | `FieldGroup` y `Advanced` de `@enhancr/ui` ya existen.                    |
| Avance de la preparación       | —         | —       | —        | —         | no entra | `Meter` existe y `engine.progress` ya llega al renderer.                  |

## Dónde vive cada pieza

- La forma nueva de la apariencia cruza main, prefs y renderer: `packages/contracts/src/settings.ts`.
- Resolver el tema efectivo es de `packages/prefs` (lo usan el anti-FOUC y main).
- Saber si una opción usa un modelo sin preparar es lógica del inspector:
  `apps/desktop/src/renderer/features/workspace/lib/`.
- La carpeta de salida ya solo se toca en el diálogo de exportar (`features/export/`).

## Fases

### [ ] Fase 1: un control para el tema y un interruptor para el contraste

**Objetivo.** Ajustes ofrece *Sistema · Oscuro · Claro* en un `SegmentedControl` y un
`SwitchField` «Alto contraste». Los ajustes guardados con el formato viejo siguen funcionando.

**Cambios.**

- `packages/contracts/src/settings.ts`: `appearanceSettingsSchema` pasa a `theme: 'system' | 'dark'
  | 'light'` y `highContrast: boolean`, más `density` y `language`. Desaparecen `themeModeSchema`,
  `dayThemeSchema` y `nightThemeSchema`. Un `z.preprocess` traduce lo viejo: `themeMode: 'system'`
  → `theme: 'system'` y contraste si el tema de noche lo tenía; `manual` con `dark-contrast` →
  `dark` con contraste.
- `packages/contracts/tests/settings.test.ts` (nuevo): la migración, caso por caso.
- `packages/prefs/src/theme/resolve-theme.ts`: `resolveTheme` deriva el `ThemeId` de `theme`,
  `highContrast` y el modo del sistema; sus tests se ajustan.
- `apps/desktop/src/main/window/appearance.ts` y `features/settings/AppearanceSection.tsx`: leen la
  forma nueva; `settings.json` en/es pierde `themeMode*`, `dayTheme`, `nightTheme` y gana
  `highContrast` y su ayuda.

**No hacer.** No tocar los cuatro temas de CSS: `ThemeId` sigue siendo el mismo.

**Cierre.** `pnpm verify`. Con `pnpm dev`: cambiar entre los tres temas y el contraste; reabrir la
app conserva la elección; un `settings.json` viejo abre con el tema que tenía.

```check
contains packages/contracts/src/settings.ts "highContrast"
absent packages/contracts/src/settings.ts "dayThemeSchema"
file packages/contracts/tests/settings.test.ts
contains packages/prefs/src/theme/resolve-theme.ts "highContrast"
```

### [ ] Fase 2: cada dato en un solo sitio

**Objetivo.** Ajustes ya no repite lo que se decide en otra pantalla: la carpeta de salida vive solo
en el diálogo de exportar y la carpeta de modelos solo se abre desde Modelos.

**Cambios.**

- `features/settings/SettingsDialog.tsx`: fuera el `PathField` de la carpeta y su uso de
  `shell/hooks/use-output-folder.ts` (el hook se queda: lo usa `features/export/`).
- `features/settings/RuntimeFacts.tsx`: fuera el botón «Abrir carpeta de modelos»; la fila de la
  ruta se queda como dato.
- `settings.json` en/es: fuera `folder` y `openModels`.

**No hacer.** No cambiar `paths.outputDir` del contrato: el diálogo de exportar lo propone.

**Cierre.** `pnpm verify` (knip señala lo que quede huérfano). Con `pnpm dev`: Ajustes ya no
muestra la carpeta; el diálogo de exportar la cambia y el cambio dura al reabrir.

```check
absent apps/desktop/src/renderer/features/settings/SettingsDialog.tsx "PathField"
absent apps/desktop/src/renderer/features/settings/RuntimeFacts.tsx "openFolder"
absent packages/i18n/src/lang/es/settings.json "openModels"
```

### [ ] Fase 3: Ajustes en cuatro grupos

**Objetivo.** Ajustes se lee en cuatro grupos con título: **General** (idioma), **Apariencia**
(tema, contraste, densidad), **Rendimiento** (flujos paralelos, bloques por defecto —las teselas—,
cortes de escena) y **Avanzado** (detalles técnicos, plegado con `Advanced`).

**Cambios.**

- `features/settings/SettingsDialog.tsx`: un `FieldGroup` por grupo, en ese orden; el idioma sale
  de `AppearanceSection` a General; «Detalles técnicos» va dentro de `Advanced`.
- `settings.json` en/es: claves `general`, `performance`, `advanced`; `defaults` desaparece.
- Si `SettingsDialog.tsx` pasa del techo del guard, cada grupo sale a su archivo.

**No hacer.** No añadir ajustes nuevos aquí; los traen sus planes.

**Cierre.** `pnpm verify`. Con `pnpm dev`: el diálogo cabe sin desplazar en cómoda a 1080 p.

```check
contains packages/i18n/src/lang/es/settings.json "performance"
contains apps/desktop/src/renderer/features/settings/SettingsDialog.tsx "Advanced"
absent packages/i18n/src/lang/es/settings.json "defaults"
```

### [ ] Fase 4: Modelos explica la preparación y muestra su avance

**Objetivo.** Cada modelo sin preparar ofrece «Preparar para esta GPU» con la frase «Una sola vez ·
unos minutos». Mientras se prepara, su fila muestra un `Meter` y la fase en palabras.

**Cambios.**

- `models.json` en/es: `build` → «Preparar para esta GPU»; `engineReady` → «Listo para esta GPU»;
  `engineMissing` → «Sin preparar»; `engineHint` con «Una sola vez · unos minutos»; fases en
  palabras: `parsing` «Leyendo el modelo», `building` «Preparando», `refitting` «Ajustando»,
  `done` «Listo».
- `features/models/ModelEngine.tsx`: durante la preparación, `Meter` `bar` del tono `preparing`
  (indeterminado hasta `done`) y la fase al lado; al fallar, el texto de `errors` por su código.

**No hacer.** No estimar la duración por modelo (fuera del plan).

**Cierre.** `pnpm verify`. Con `pnpm dev`: preparar un modelo; la fila avanza por las fases y
termina en «Listo para esta GPU».

```check
absent packages/i18n/src/lang/es/models.json "Optimizar"
absent packages/i18n/src/lang/es/models.json "Compilando"
contains apps/desktop/src/renderer/features/models/ModelEngine.tsx "Meter"
```

### [ ] Fase 5: una opción avisa si su modelo se preparará la primera vez

**Objetivo.** Una opción cuyo modelo no tiene motor para esta GPU dice en su panel «La primera vez
se prepara para esta GPU (unos minutos)», con enlace a Modelos.

**Cambios.**

- `features/workspace/lib/engine-ready.ts` (nuevo): función pura que, dada una opción y la lista de
  modelos, dice si su modelo tiene `engineReady: false`.
- El panel de cada opción con modelo (`inspector/options/*Panel.tsx`, de
  `opciones-individuales`): la frase bajo el selector de modelo, en `text-xs text-secondary` con
  icono, y un `LinkButton` que abre Modelos.
- `workspace.json` en/es: `engineFirstRun` y `openModels`.
- Test: `apps/desktop/tests/unit-node/renderer/engine-ready.test.ts`.

**No hacer.** No bloquear la opción ni el procesado: preparar en el primer segmento sigue siendo
válido.

**Cierre.** `pnpm verify`. Con `pnpm dev`: elegir un modelo sin motor muestra el aviso; prepararlo
en Modelos lo quita.

```check
file apps/desktop/src/renderer/features/workspace/lib/engine-ready.ts
tested apps/desktop/src/renderer/features/workspace/lib/engine-ready.ts
file apps/desktop/tests/unit-node/renderer/engine-ready.test.ts
contains packages/i18n/src/lang/es/workspace.json "engineFirstRun"
```
