# Accesibilidad de las piezas del editor: contraste, anuncios y atajos

## Dolor de hoy

El rediseño y el editor trajeron piezas que el control de calidad todavía no cubre:

1. **Contraste sin medir en las piezas nuevas.** `packages/ui/tests/styles/contrast-themes.test.ts`
   mide texto sobre `--surface`, `--surface-raised` y `--canvas`, el acento y los estados sobre
   panel. No mide `StatusPill` (texto de estado sobre `--*-soft`), `Chip` (`--text-secondary` sobre
   `--surface-hover`), una tarjeta o un clip elegido (texto sobre `--surface-selected`) ni el relleno
   del `Meter` contra su pista (`--track`). Un cambio de tono puede dejarlos ilegibles sin que nada
   se ponga rojo.
2. **Anuncios que hablan de más o de menos.** La píldora de la titlebar lleva `aria-live` sobre su
   etiqueta de avance; nada anuncia que el proyecto quedó procesado, que algo falló o que la
   exportación terminó.
3. **Atajos escondidos.** El editor suma casi una decena (`pantalla-del-editor`) repartidos en
   cuatro hooks; solo exportar muestra el suyo en el botón y no hay lista.

## Ganancia

Cada pieza nueva tiene su par de contraste en el test, en los cuatro temas; un lector de pantalla
oye una vez que el proyecto quedó procesado, que algo falló o que la exportación terminó; y los
atajos se ven en sus botones y en una lista en Ajustes.

## Fuera

- Auditoría completa con lector de pantalla de toda la app.
- Atajos configurables.
- Los vacíos: los de Medios y de Proyectos nacen con la regla del diseño (icono en marco, título y
  una frase) en sus planes, y los de la cola salieron con ella.

## Librerías antes que código

| Pieza                 | Candidata | Versión | Licencia | Publicada | Decisión | Motivo                                                      |
| --------------------- | --------- | ------- | -------- | --------- | -------- | ----------------------------------------------------------- |
| Medir contraste       | —         | —       | —        | —         | no entra | El test ya calcula la razón WCAG con sus propias funciones. |
| Anuncios              | —         | —       | —        | —         | no entra | Una región `role="status"` del DOM.                         |
| Tabla de atajos       | —         | —       | —        | —         | no entra | Un módulo de datos; `isChord` y `useShortcut` ya existen.   |

## Dónde vive cada pieza

- Los pares de contraste, en el test de `packages/ui` (los tokens son del paquete).
- Qué cambio del procesado o de la exportación merece anuncio es lógica suya:
  `features/processing/lib/`.
- La tabla de atajos la leen los hooks del editor y Ajustes:
  `apps/desktop/src/renderer/shell/shortcuts.ts`.

## Fases

### [ ] Fase 1: las piezas nuevas tienen su par de contraste

**Objetivo.** El test de contraste falla si una píldora de estado, un chip, un clip o una tarjeta
elegidos o una barra de progreso bajan del mínimo en cualquiera de los cuatro temas.

**Cambios.**

- `packages/ui/tests/styles/contrast-themes.test.ts`, en estándar (4.5:1 texto, 3:1 gráficos) y en
  alto contraste (7:1 y 4.5:1): `--accent-strong` sobre `--accent-soft`; `--success`, `--warning` y
  `--danger` sobre su `-soft`; `--text-secondary` sobre `--surface-hover`; `--text-primary` y
  `--text-secondary` sobre `--surface-selected`; `--accent-solid`, `--success` y `--danger-solid`
  contra `--track`.
- `semantic*.css`: corregir los tokens que el test ponga rojos, en la capa semántica.

**No hacer.** No cambiar la rampa grafito: solo los tokens semánticos que fallen.

**Cierre.** `pnpm verify`. Si algún token cambió, mirar con `pnpm dev` la línea de tiempo, las
opciones y la píldora de la titlebar en los cuatro temas.

```check
contains packages/ui/tests/styles/contrast-themes.test.ts "--success-soft"
contains packages/ui/tests/styles/contrast-themes.test.ts "--surface-selected"
contains packages/ui/tests/styles/contrast-themes.test.ts "--track"
```

### [ ] Fase 2: un anuncio por cosa que termina o falla

**Objetivo.** Un lector de pantalla oye una vez, cuando pasa: «Proyecto procesado», «No se pudo
procesar *video.mp4* — <motivo>» (una vez por proyecto, no por segmento), «Exportación terminada» o
«No se pudo exportar — <motivo>». El avance no se anuncia.

**Cambios.**

- `features/processing/lib/live-message.ts` (nuevo): función pura que, del estado anterior y el
  nuevo del procesado y de la exportación, devuelve el mensaje a anunciar o nada.
- Una región `role="status"` (visualmente oculta) montada una vez en el cromo (`app/App.tsx`), que
  muestra ese mensaje.
- `features/processing/ProcessingStatus.tsx`: la etiqueta de avance deja de ser una región viva.
- `editor.json` en/es: `liveProcessed`, `liveProcessingFailed`, `liveExported`, `liveExportFailed`.
- Test: `apps/desktop/tests/unit-node/renderer/live-message.test.ts`.

**No hacer.** No anunciar cada segmento ni el avance.

**Cierre.** `pnpm verify`. Con Narrador de Windows y `pnpm dev`: terminar una exportación se oye
una vez.

```check
file apps/desktop/src/renderer/features/processing/lib/live-message.ts
tested apps/desktop/src/renderer/features/processing/lib/live-message.ts
contains apps/desktop/src/renderer/app/App.tsx "live-message"
```

### [ ] Fase 3: atajos a la vista

**Objetivo.** Cada botón con atajo lo muestra en su ayuda con `Kbd`, y Ajustes lista todos los
atajos del editor. Hay una sola tabla de atajos: la que leen los hooks y la lista.

**Cambios.**

- `apps/desktop/src/renderer/shell/shortcuts.ts` (nuevo): tabla con id, combinación y clave de
  texto, con los atajos de `pantalla-del-editor`. `isChord` y los hooks que hoy registran atajos a
  su manera (`features/workspace/hooks/use-open-video.ts`,
  `features/workspace/inspector/footer/ExportButton.tsx`,
  `features/timeline/hooks/use-timeline-keys.ts` y
  `features/processing/hooks/use-processing-keys.ts`) leen de ella.
- Dividir (S), borrar (Supr), deshacer y rehacer muestran su atajo en los botones de la barra de la
  línea de tiempo; exportar y abrir vídeos, en los suyos.
- Ajustes: grupo «Atajos de teclado» dentro de General, con la tabla (lista de solo lectura);
  `settings.json` en/es: `shortcuts`.
- `apps/desktop/tests/unit-node/renderer/shortcuts.test.ts` (nuevo): sin combinaciones repetidas y
  sin atajos sin dueño.

**No hacer.** No añadir atajos nuevos aquí (los trae cada plan, en la tabla).

**Cierre.** `pnpm verify`. Con `pnpm dev`: todos los atajos del editor funcionan y aparecen en
Ajustes.

```check
file apps/desktop/src/renderer/shell/shortcuts.ts
tested apps/desktop/src/renderer/shell/shortcuts.ts
file apps/desktop/tests/unit-node/renderer/shortcuts.test.ts
contains packages/i18n/src/lang/es/settings.json "shortcuts"
```
