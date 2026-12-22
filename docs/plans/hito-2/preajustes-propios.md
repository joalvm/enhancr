# Preajustes propios

## Problema y alcance

Hay cuatro combinaciones listas y son fijas
(`apps/desktop/src/renderer/features/workspace/lib/presets.ts`). Quien encuentra la suya («Quitar
ruido al 40 %, ampliar ×2, a 60 fps») la repite a mano en cada clip y en cada proyecto.

Se gana guardar una combinación con nombre y ponerla con un clic. Un preajuste son solo mejoras: ni
cortes, ni encuadre, ni formato de salida. Fuera: compartirlos en un archivo y sincronizarlos.

Requiere `procesado-visible.md` (la pestaña IA) y `ajustes-y-modelos.md` (qué modelo falta y cómo se
prepara).

## Librerías antes que código

No entra ninguna. `SettingsStore` (`apps/desktop/src/main/services/settings.ts`) ya escribe de forma
atómica, y zod valida.

## Fases

### [ ] Fase 1: un preajuste es un dato con reglas

**Objetivo.** Los preajustes se guardan en los ajustes de la app, y ninguno malo llega a un clip.

**Cambios.**

- `packages/contracts/src/settings.ts`: `userPresetSchema` con `id`, nombre de 1 a 40 letras sin
  espacios en los extremos y `steps`, de uno a ocho, sin repetir clase y sin ids. `presets`: hasta 50,
  vacía por defecto. Uno dañado se descarta y los demás se quedan.
- `packages/contracts/src/user-presets.ts` (nuevo, puro):

| Función | Regla |
| ------- | ----- |
| `withPreset(lista, nuevo)` | El mismo nombre, sin contar mayúsculas ni tildes, devuelve cuál reemplazaría; no escribe dos. Llena y con nombre nuevo, lo rechaza; reemplazar sí se puede |
| `renamed`, `without` | Por `id`. Quitar uno que ya no está no es un error |
| `presetOf(lista, steps)` | El que coincide con lo encendido, mirando clase y valores y no ids. Con dos iguales, el más antiguo |
| `stepsFrom(preset)` | Copia con ids nuevos |

**No hacer.** Guardar en el proyecto. Recalcular valores por vídeo: ×2 es ×2 en todos.

**Cierre.** `pnpm exec vitest run packages/contracts/tests/user-presets.test.ts`: nombre de 40 y de 41,
«Playa» y «PLAYA », lista de 50, dos iguales, ajustes de una versión anterior sin `presets`.

```check
contains packages/contracts/src/settings.ts "userPresetSchema"
file packages/contracts/src/user-presets.ts
file packages/contracts/tests/user-presets.test.ts
```

### [ ] Fase 2: guardar lo que está encendido

**Objetivo.** Lo que se probó en un clip queda con nombre en dos clics.

**Cambios.** `features/panel/ai/SavePreset.tsx` (nuevo), dentro de «Combinaciones listas»: «Guardar esta
combinación…».

- Propone un nombre con lo que hace: «Quitar ruido · 2× · 60 fps», cortado a 40 y ya elegido para
  escribir encima.
- Un nombre usado pregunta: «Ya hay uno llamado Playa», con «Reemplazar» y «Volver». Con 50, dice que
  hay que quitar uno.
- Sin nada encendido, o si ya hay uno igual, no aparece.
- Si no se pudo escribir, lo dice ahí y conserva el nombre.

**No hacer.** Guardar solo. Pedir icono, color o descripción.

**Cierre.** `pnpm exec vitest run SavePreset`: guardar con Enter, salir con Esc y que el foco vuelva,
nombre en blanco, fallo al escribir.

```check
file apps/desktop/src/renderer/features/panel/ai/SavePreset.tsx
tested apps/desktop/src/renderer/features/panel/ai/SavePreset.tsx
contains packages/i18n/src/lang/es/editor.json "Guardar esta combinación"
```

### [ ] Fase 3: ponerlo en un clip

**Objetivo.** Elegir un preajuste enciende sus mejoras, y dice si alguna no aplica a ese vídeo.

**Cambios.** `ReadyMixes.tsx` enseña los propios encima de los cuatro de la app.
`features/panel/ai/lib/apply-preset.ts` (nuevo, puro).

- Reemplaza lo encendido, en un paso de deshacer. No empieza a mejorar.
- Una mejora que no sirve en ese vídeo no se enciende y se dice: «No se puso Aumentar resolución: ya
  está en 4K». Si ninguna sirve, no cambia nada.
- Un modelo sin preparar se marca con su espera. Uno que ya no existe deja el preajuste a la vista,
  apagado y con el motivo.
- El que coincide con lo encendido sale marcado. Cambiar un valor quita la marca, no el preajuste.
- «Aplicar a todo» sigue igual: pasa lo encendido, venga de donde venga.

**No hacer.** Atar el clip al preajuste: cambiar uno después no toca ningún proyecto.

**Cierre.** `pnpm exec vitest run apply-preset ReadyMixes`: ×4 en un 4K, 60 fps en uno de 60, todo
bloqueado, modelo quitado. Con `pnpm dev`: guardar en un proyecto y usarlo en otro.

```check
file apps/desktop/src/renderer/features/panel/ai/lib/apply-preset.ts
tested apps/desktop/src/renderer/features/panel/ai/lib/apply-preset.ts
contains packages/i18n/src/lang/es/editor.json "No se puso"
```

### [ ] Fase 4: cambiar el nombre y quitar

**Objetivo.** La lista se mantiene sin salir de la pestaña.

**Cambios.** `features/panel/ai/PresetMenu.tsx` (nuevo): «…» en cada propio, con «Cambiar nombre»,
«Reemplazar con lo de este clip» y «Eliminar…». Los de la app no lo tienen.

- Eliminar pregunta con el nombre y el foco en «Cancelar». Ningún proyecto cambia.
- Ninguna de las tres pone el preajuste en el clip.
- El menú abre con la tecla de menú y con Mayús F10, y al cerrar el foco vuelve a su fila; si la fila ya
  no está, a la siguiente.

**No hacer.** Una ventana de administración. Ordenar a mano: van del más reciente al más antiguo.

**Cierre.** `pnpm exec vitest run PresetMenu`. Con `pnpm dev`: 50 preajustes, nombre de 40 letras
recortado sin tapar el menú, y todo con el teclado.

```check
file apps/desktop/src/renderer/features/panel/ai/PresetMenu.tsx
tested apps/desktop/src/renderer/features/panel/ai/PresetMenu.tsx
contains packages/i18n/src/lang/es/editor.json "Reemplazar con lo de este clip"
```
