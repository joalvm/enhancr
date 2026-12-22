# Accesibilidad: teclado, contraste y anuncios

## Problema y alcance

El editor se hace por piezas y cada una trae su teclado y sus colores. Hoy:

- El foco no se ve en «Exportar»: su anillo es del mismo color que el botón. Con los colores
  forzados de Windows desaparece en toda la app, porque se pinta con `box-shadow` y `outline: none`
  (`packages/ui/src/styles/index.css:128-132`).
- `packages/ui/tests/styles/contrast-themes.test.ts:129-193` mide texto sobre panel, pero no lo
  elegido, los estados ni las barras de avance. Varios pares no llegan al mínimo.
- Los atajos viven repartidos (`features/workspace/hooks/use-player-keys.ts:5-22`,
  `features/workspace/Workspace.tsx:16-18`), no hay una lista y una letra no hace nada si el foco se
  quedó en un botón (`features/workspace/lib/keys.ts:2-7`).
- Nada anuncia que una mejora o una exportación terminó o falló.

Al terminar se monta y se exporta un vídeo sin ratón, con el foco siempre a la vista, y Ajustes
enseña todos los atajos. Fuera: atajos configurables, una auditoría completa con lector de pantalla
y los avisos de Windows (`escritorio-nativo.md`).

## Librerías antes que código

Registro leído el 22 de diciembre de 2026. Entra `axe-core` 4.14.1 (MPL-2.0, 2026-11-16), exacta y
solo en `devDependencies`: comprueba nombres, roles y relaciones que a mano se olvidan. `vitest-axe`
0.1.0 no: envuelve una llamada. Contraste, anuncios y atajos no piden nada: la prueba ya calcula la
razón WCAG, el anuncio es una región del DOM y `isChord` y `useShortcut` ya existen. Una librería de
atajos traería un segundo sitio donde declararlos.

## Fases

### [ ] Fase 1: contraste, foco y colores de Windows

**Objetivo.** La prueba falla si un estado, algo elegido, una barra o el foco bajan del mínimo en
cualquiera de los cuatro temas.

**Cambios.**
- `contrast-themes.test.ts`: texto 4,5:1 y gráficos 3:1; con alto contraste, 7:1 y 4,5:1. Pares
  nuevos: `--accent-strong`, `--success`, `--warning` y `--danger` sobre su `-soft`; los tres textos
  sobre `--surface-hover` y `--surface-selected`; `--accent-solid`, `--success` y `--danger-solid`
  sobre `--track`; `--border-selected` y `--focus-ring` sobre cada superficie donde aparecen.
- Se corrigen en `semantic*.css`. Medidos el 22 de diciembre, no llegan estos:

| Par | Hoy |
| --- | --- |
| `--focus-ring` sobre `--accent-solid` | 1,00 en claro, con y sin contraste; 2,20 en oscuro |
| `--accent-solid` sobre `--track` | 2,98 en oscuro; 1,18 en oscuro con contraste |
| `--danger-solid` sobre `--track` | 4,09 en claro con contraste |
| `--text-muted` sobre `--surface-selected` | 3,54 en oscuro; 5,30 en oscuro con contraste |
| `--border-selected` sobre `--surface-raised` | 1,85 en claro; 1,43 en oscuro |

- `packages/ui/src/styles/index.css`: el foco suma `outline: 2px solid transparent`, que Windows
  pinta con su color. Sobre un botón relleno, el anillo toma el color de su texto.
- Con `forced-colors`, la línea de tiempo, los medidores y las muestras de color conservan el suyo
  con `forced-color-adjust: none`; el resto usa los del sistema.
- Mejorado, pendiente, fallido, apagado y oculto se distinguen también por icono o trama y por su
  nombre.

**No hacer.** Tocar la rampa grafito. Bajar un mínimo.

**Cierre.** `pnpm exec vitest run contrast-themes`. Con `pnpm dev`, en los cuatro temas y con un
tema de contraste de Windows: tabular hasta «Exportar» y ver el foco en cada parada.

```check
contains packages/ui/tests/styles/contrast-themes.test.ts "--success-soft"
contains packages/ui/tests/styles/contrast-themes.test.ts "--surface-selected"
contains packages/ui/tests/styles/contrast-themes.test.ts "--track"
matches packages/ui/src/styles/index.css /forced-colors/
```

### [ ] Fase 2: una tabla de atajos

**Objetivo.** Lo que hace una tecla, lo que dice el botón y lo que lista Ajustes salen del mismo
sitio.

**Cambios.** `apps/desktop/src/renderer/shell/shortcuts.ts` (nuevo): identificador, teclas, grupo y
texto. `useShortcut` recibe el identificador. Entran los que ya están y tres nuevos, con ★:

| Grupo | Teclas |
| ----- | ------ |
| Reproducir | Espacio; ← → un fotograma; Mayús ← → un segundo; ↑ ↓ corte o cambio de imagen; Inicio y Fin |
| Cortar | S o Ctrl B dividir; Q y W quitar antes y después; Supr o Retroceso eliminar; V desactivar |
| Elegir y mover | Ctrl A todo; ★ Alt ← → elemento anterior y siguiente; ★ Ctrl ← → mover un fotograma y ★ Ctrl Mayús ← → diez; Alt ↑ ↓ cambiar de pista; N imán |
| Marcar | K fotograma clave; M marcador |
| Editar | Ctrl Z; Ctrl Mayús Z o Ctrl Y; Ctrl C, X, V y D; Ctrl Mayús C y V, opciones |
| Ver | + y −, Ctrl rueda, zoom; Mayús Z ver todo |
| Proyecto | Ctrl O abrir vídeos; Ctrl Enter exportar |

- **Cuándo no actúan.** En un campo de texto o un selector, con un diálogo abierto, mientras se
  compone un carácter (`isComposing`) o si alguien ya atendió la tecla. En un deslizador las flechas
  son suyas. Un botón con el foco solo se queda con Espacio y Enter, y un clip, con Enter. Con la
  tecla mantenida solo se repiten mover y zoom. Ctrl C con texto elegido copia el texto.
- Se compara `event.key`, no la posición: «Q» es la Q en cualquier teclado.
- El botón con atajo lo enseña con `Kbd` y lo lleva en `aria-keyshortcuts`.
- `features/settings/ShortcutsSection.tsx` (nuevo): la sección «Atajos» de `ajustes-y-modelos.md`,
  agrupada como la tabla y de solo lectura.
- La prueba falla si dos comparten teclas, si uno no tiene quien lo atienda o si un componente
  compara teclas por su cuenta.

**No hacer.** Repetir la lista en un texto o en una ayuda aparte.

**Cierre.** `pnpm exec vitest run shortcuts ShortcutsSection`. Con `pnpm dev`, cada fila de Ajustes
hace lo que dice, y escribir «skmvnqw» en un texto no toca el montaje.

```check
file apps/desktop/src/renderer/shell/shortcuts.ts
tested apps/desktop/src/renderer/shell/shortcuts.ts
file apps/desktop/src/renderer/features/settings/ShortcutsSection.tsx
tested apps/desktop/src/renderer/features/settings/ShortcutsSection.tsx
matches apps/desktop/src/renderer /aria-keyshortcuts/
```

### [ ] Fase 3: la línea de tiempo sin ratón

**Objetivo.** Elegir, mover, recortar, animar y borrar con teclado, en la principal y en las capas.

**Cambios.**
- `features/timeline/lib/focus-order.ts` (nuevo, puro): el orden de los elementos, transiciones
  incluidas, por comienzo y, a igual comienzo, de abajo arriba; y a quién pasa el foco tras borrar:
  el siguiente, el anterior o «Importar» si no queda ninguno.
- La línea de tiempo es una sola parada de tabulador: entra en lo elegido o en lo que está bajo el
  cabezal. Cada elemento es un botón con `aria-pressed` que dice «noche.mp4, clip 3 de 12, de 0:04 a
  0:07, mejorado»; cada pista, un grupo con nombre.
- Dentro del elemento con foco, tabular recorre su borde izquierdo, sus marcas de clave
  (`KeyMarks.tsx` ya las mueve con flechas) y su borde derecho. Los bordes son `role="slider"` con
  el fotograma en `aria-valuetext`: ← → mueve uno y Mayús, diez. Los de los demás elementos no se
  tabulan: 200 clips no son 600 paradas.
- Escape devuelve el valor que había al empezar el gesto y después el foco al elemento. Un gesto es
  un paso de historial.
- En la principal, Ctrl ← → cambia el clip con su vecino, porque no hay huecos. En una capa lo mueve
  en el tiempo y se para en el vecino.
- Enter lleva el foco al panel de opciones, o abre un texto para escribir en él. Escape vuelve al
  elemento.

**No hacer.** Un modo de teclado aparte: las mismas acciones que con el ratón, con sus mismos
límites.

**Cierre.** `pnpm exec vitest run focus-order TimelineKeyboard`: clip de un fotograma, borrar el
último, capas que empiezan a la vez y borde contra el vecino.

```check
file apps/desktop/src/renderer/features/timeline/lib/focus-order.ts
tested apps/desktop/src/renderer/features/timeline/lib/focus-order.ts
file apps/desktop/tests/unit-dom/renderer/TimelineKeyboard.test.tsx
```

### [ ] Fase 4: panel, visor y modales

**Objetivo.** Ninguna pantalla tiene un control sin nombre, un foco perdido o algo que no cabe.

**Cambios.**
- `apps/desktop/tests/unit-dom/renderer/ScreensAxe.test.tsx` (nuevo) pasa `axe-core` por Inicio, el
  editor vacío, cada pestaña con cada tipo de elemento, Exportar en sus tres estados, las siete
  secciones de Ajustes y cada confirmación: cero faltas de WCAG 2.2 A y AA. Contraste y tamaño los
  mide la fase 5 en la ventana de verdad: jsdom no pinta.
- Una opción que no se puede usar sigue recibiendo el foco, con `aria-disabled` y su motivo en
  `aria-describedby`. La casilla de un grupo dice si está encendido y si está desplegado, por
  separado. Las cifras dicen su unidad.
- Modales: el foco entra en el primer control útil, no sale con Tab y vuelve a quien lo abrió o, si
  ya no existe, al elemento elegido. Escape cierra solo lo de encima.
- Todo objetivo mide 24 × 24 px o más. Bordes y claves quedan exentos: tienen teclado y cifra.
- A 1040 × 640, en las dos densidades y con Windows al 200 %, nada se corta: panel y modales se
  desplazan por dentro y sus botones siguen a la vista.

**No hacer.** Silenciar una regla de `axe-core`. Poner `aria-label` donde ya hay texto visible.

**Cierre.** `pnpm exec vitest run ScreensAxe`. Con `pnpm dev` a 1040 × 640: abrir y cerrar cada
modal con teclado y comprobar adónde vuelve el foco.

```check
contains package.json "axe-core"
file apps/desktop/tests/unit-dom/renderer/ScreensAxe.test.tsx
```

### [ ] Fase 5: anuncios y un montaje entero con teclado

**Objetivo.** El lector de pantalla dice una vez lo que terminó, lo que falló y lo que cambió una
tecla.

**Cambios.**
- `apps/desktop/src/renderer/shell/live-message.ts` (nuevo, puro): del estado anterior y el nuevo de
  mejoras, preparación de modelos y exportación da un mensaje o ninguno. Uno por cosa pedida:
  «Mejora terminada: noche.mp4», «No se pudo mejorar noche.mp4: memoria insuficiente en la tarjeta»,
  «Exportación terminada», «Exportación cancelada». Vive en `shell/` porque también lo usa
  `escritorio-nativo.md`.
- `app/LiveRegion.tsx` (nuevo), una sola, fuera de lo que un modal deja `inert`: `role="status"`, y
  `role="alert"` para los fallos. Dos mensajes iguales seguidos se leen los dos.
- Dividir, eliminar, mover, deshacer y rehacer dicen qué hicieron: «Dividido en 0:04», «Deshecho:
  eliminar».
- `apps/desktop/tests/e2e/keyboard.test.ts` (nuevo), con el arnés de `validacion-y-medidas.md` y sin
  tocar el ratón: abrir un vídeo, dividir, borrar, mover una clave, escribir «S» en un texto, bajar
  el volumen, abrir y cancelar la exportación, volver al clip, provocar un fallo y reintentar. En
  ningún paso el foco cae en `body`, y en cada parada `axe-core` mide también contraste y tamaño de
  objetivo.

**No hacer.** Anunciar el avance, los bloques ni los fotogramas al reproducir.

**Cierre.** `pnpm build` y `pnpm exec vitest run --config vitest.e2e.config.ts keyboard`. El mismo
recorrido con `pnpm dev` y el Narrador de Windows: cada anuncio se oye una vez.

```check
file apps/desktop/src/renderer/shell/live-message.ts
tested apps/desktop/src/renderer/shell/live-message.ts
file apps/desktop/src/renderer/app/LiveRegion.tsx
file apps/desktop/tests/e2e/keyboard.test.ts
```
