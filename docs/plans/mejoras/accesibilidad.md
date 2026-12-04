# Accesibilidad de las piezas nuevas: contraste, vacíos, anuncios y atajos

## Dolor de hoy

El rediseño trajo piezas que el control de calidad todavía no cubre:

1. **Contraste sin medir en las piezas nuevas.** `packages/ui/tests/styles/contrast-themes.test.ts`
   mide texto sobre `--surface`, `--surface-raised` y `--canvas`, el acento y los estados sobre
   panel. No mide `StatusPill` (texto de estado sobre `--*-soft`), `Chip` (`--text-secondary` sobre
   `--surface-hover`), una tarjeta elegida (texto sobre `--surface-selected`) ni el relleno del
   `Meter` contra su pista (`--track`). Un cambio de tono puede dejarlos ilegibles sin que nada se
   ponga rojo.
2. **Vacíos a medias.** La tira de la cola dice «Vacía. Lo que proceses aparecerá aquí con su
   progreso.» (`queue.json`, `empty`): dos ideas en una banda de una línea. La cola abierta vacía
   no lleva el icono en marco que pide `docs/DESIGN.md`.
3. **Anuncios que hablan de más o de menos.** La píldora de la titlebar (`QueueProgress.tsx`) tiene
   `aria-live` sobre su etiqueta; nada anuncia que un trabajo terminó o falló.
4. **Atajos escondidos.** P (vista previa), Ctrl O (abrir) y Ctrl ↵ (procesar) viven sueltos en
   `useShortcut` de tres componentes; solo Ctrl ↵ se ve en su botón y no hay lista de atajos.

## Ganancia

Cada pieza nueva tiene su par de contraste en el test, en los cuatro temas; los vacíos dicen una
cosa; un lector de pantalla oye «Terminado» o «Error» una vez por trabajo; los atajos se ven en sus
botones y en una lista.

## Fuera

- Auditoría completa con lector de pantalla de toda la app.
- Atajos configurables.

## Librerías antes que código

| Pieza                 | Decisión | Motivo                                                                           |
| --------------------- | -------- | -------------------------------------------------------------------------------- |
| Medir contraste       | no entra | El test ya calcula la razón WCAG con sus propias funciones.                      |
| Anuncios              | no entra | Una región `role="status"` del DOM.                                              |
| Tabla de atajos       | no entra | Un módulo de datos; `isChord` y `useShortcut` ya existen.                         |

## Dónde vive cada pieza

- Los pares de contraste, en el test de `packages/ui` (los tokens son del paquete).
- Qué cambio de la cola merece un anuncio es lógica de la cola: `features/queue/lib/`.
- La tabla de atajos la leen el editor y Ajustes: `apps/desktop/src/renderer/shell/shortcuts.ts`.

## Fases

### [ ] Fase 1: las piezas nuevas tienen su par de contraste

**Objetivo.** El test de contraste falla si una píldora de estado, un chip, una tarjeta elegida o
una barra de progreso bajan del mínimo en cualquiera de los cuatro temas.

**Cambios.**

- `packages/ui/tests/styles/contrast-themes.test.ts`, en estándar (4.5:1 texto, 3:1 gráficos) y en
  alto contraste (7:1 y 4.5:1): `--accent-strong` sobre `--accent-soft`; `--success`, `--warning` y
  `--danger` sobre su `-soft`; `--text-secondary` sobre `--surface-hover`; `--text-primary` y
  `--text-secondary` sobre `--surface-selected`; `--accent-solid`, `--success` y `--danger-solid`
  contra `--track`.
- `semantic*.css`: corregir los tokens que el test ponga rojos, en la capa semántica.

**No hacer.** No cambiar la rampa grafito: solo los tokens semánticos que fallen.

**Cierre.** `pnpm verify`. Si algún token cambió, mirar con `pnpm dev` la cola en los cuatro temas.

```check
contains packages/ui/tests/styles/contrast-themes.test.ts "--success-soft"
contains packages/ui/tests/styles/contrast-themes.test.ts "--surface-selected"
contains packages/ui/tests/styles/contrast-themes.test.ts "--track"
```

### [ ] Fase 2: los vacíos dicen una cosa

**Objetivo.** La tira de la cola sin trabajos dice «Nada en la cola», en una línea. La cola
abierta vacía sigue la regla de `docs/DESIGN.md`: icono en marco, título y una frase (hoy
`QueueList.tsx` pone solo los dos textos, `listEmpty` y `listEmptyHint`).

**Cambios.**

- `queue.json` en/es: `empty` pasa a «Nada en la cola» / «Nothing queued».
- `features/queue/list/QueueList.tsx`: el vacío lleva `IconTile` con el glifo de la cola sobre
  los dos textos, como el vacío del primer uso.

**No hacer.** No cambiar el primer uso: ya sigue su board.

**Cierre.** `pnpm verify`. Con `pnpm dev`: la tira vacía cabe en una línea en cómoda y compacta; la
cola vacía muestra icono, título y frase.

```check
absent packages/i18n/src/lang/es/queue.json "Vacía."
contains apps/desktop/src/renderer/features/queue/list/QueueList.tsx "IconTile"
```

### [ ] Fase 3: un anuncio por trabajo terminado o fallido

**Objetivo.** Un lector de pantalla oye «Terminado: video.mp4» o «Error: video.mp4 — <motivo>» una
vez, cuando pasa; el progreso no se anuncia.

**Cambios.**

- `features/queue/lib/live-message.ts` (nuevo): función pura que, del estado anterior y el nuevo de
  la cola, devuelve el mensaje a anunciar o nada; test en `tests/unit-node/renderer/`.
- Una región `role="status"` (visualmente oculta) montada una vez en el cromo, que muestra ese
  mensaje.
- `features/queue/QueueProgress.tsx`: fuera el `aria-live` de la etiqueta.
- `queue.json` en/es: `liveDone`, `liveFailed`.

**No hacer.** No anunciar pausas ni reordenaciones.

**Cierre.** `pnpm verify`. Con Narrador de Windows y `pnpm dev`: terminar un trabajo se oye una vez.

```check
file apps/desktop/src/renderer/features/queue/lib/live-message.ts
tested apps/desktop/src/renderer/features/queue/lib/live-message.ts
absent apps/desktop/src/renderer/features/queue/QueueProgress.tsx "aria-live"
```

### [ ] Fase 4: atajos a la vista

**Objetivo.** Cada botón con atajo lo muestra en su ayuda con `Kbd`, y Ajustes lista todos los
atajos. Hay una sola tabla de atajos: la que leen `useShortcut` y la lista.

**Cambios.**

- `apps/desktop/src/renderer/shell/shortcuts.ts` (nuevo): tabla con id, combinación y clave de
  texto; `isChord` y los tres `useShortcut` (`SubmitButtons.tsx`, `PreviewButton.tsx`,
  `Workspace.tsx`) leen de ella.
- Los botones de Previsualizar y Elegir video muestran su atajo como hoy lo hace Procesar ahora.
- Ajustes: grupo «Atajos de teclado» con la tabla (lista de solo lectura); `settings.json` en/es:
  `shortcuts`.
- Test de la tabla (sin combinaciones repetidas) en `tests/unit-node/renderer/`.

**No hacer.** No añadir atajos nuevos aquí (los trae cada plan, en la tabla).

**Cierre.** `pnpm verify`. Con `pnpm dev`: los tres atajos funcionan y aparecen en Ajustes.

```check
file apps/desktop/src/renderer/shell/shortcuts.ts
tested apps/desktop/src/renderer/shell/shortcuts.ts
contains packages/i18n/src/lang/es/settings.json "shortcuts"
```
